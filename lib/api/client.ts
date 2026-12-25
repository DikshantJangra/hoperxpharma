/**
 * API Client Configuration
 */
import { isNetworkError, isTimeoutError } from '@/lib/utils/network';
import { getApiBaseUrl } from '@/lib/config/env';
import { ApiRequestError, OfflineError } from './errors';

const API_BASE_URL = getApiBaseUrl();
const API_TIMEOUT = parseInt(process.env.NEXT_PUBLIC_API_TIMEOUT || '60000');

export const config = {
    baseURL: API_BASE_URL,
    timeout: API_TIMEOUT,
};

/**
 * Token management - SECURE COOKIE-ONLY APPROACH
 * 
 * SECURITY MODEL:
 * - Refresh tokens are stored in httpOnly cookies (set by backend) - not accessible to JavaScript
 * - Access tokens are stored in memory only (this variable) - cleared on page refresh
 * - On page load, if no access token in memory, we call /auth/refresh to get new tokens
 * - This prevents XSS attacks from stealing tokens from localStorage
 * 
 * IMPORTANT: localStorage is NO LONGER used for token storage
 */
let accessToken: string | null = null;

export const tokenManager = {
    getAccessToken: () => {
        return accessToken;
    },
    getRefreshToken: () => {
        // Refresh token is in httpOnly cookie - we can't read it from JS
        // This is intentional for security - the cookie is sent automatically with requests
        return null;
    },
    setAccessToken: (token: string | null) => {
        accessToken = token;
    },
    clearTokens: () => {
        accessToken = null;
        // Clear any legacy localStorage tokens that may exist
        if (typeof window !== 'undefined') {
            localStorage.removeItem('accessToken');
            localStorage.removeItem('refreshToken');
        }
    },
    loadTokens: () => {
        // No-op: We don't load from localStorage anymore
        // Access token is in memory, refresh token is in httpOnly cookie
    },
    saveTokens: (access: string, _refresh?: string) => {
        // Only store access token in memory
        // Refresh token is set as httpOnly cookie by the backend
        accessToken = access;
        // NOTE: We intentionally do NOT store in localStorage anymore
        // This prevents XSS attacks from stealing tokens
    },
};



/**
 * Base fetch wrapper with error handling
 */
function isTokenExpiringSoon(token: string): boolean {
    try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        const expiryTime = payload.exp * 1000;
        const timeUntilExpiry = expiryTime - Date.now();
        return timeUntilExpiry < 5 * 60 * 1000; // Less than 5 minutes
    } catch {
        return false;
    }
}

let isRefreshing = false;
let refreshPromise: Promise<void> | null = null;
let lastRefreshAttempt = 0;
let consecutiveFailures = 0;
let circuitBreakerOpen = false;
let isRateLimited = false;
let rateLimitedUntil = 0;
let refreshDebounceTimer: NodeJS.Timeout | null = null;
const REFRESH_COOLDOWN = 5000;
const MAX_CONSECUTIVE_FAILURES = 3;
const CIRCUIT_BREAKER_RESET = 60000;
const RATE_LIMIT_COOLDOWN = 15000;
const MAX_REFRESH_RETRIES = 3;
const REFRESH_RETRY_DELAY_BASE = 1000;

async function refreshWithRetry(retries = 0): Promise<void> {
    const now = Date.now();
    
    if (isRateLimited && now < rateLimitedUntil) {
        const waitTime = rateLimitedUntil - now;
        console.warn(`⏳ Rate limited, waiting ${waitTime}ms before retry...`);
        throw new Error(`Rate limited, retry after ${Math.ceil(waitTime / 1000)}s`);
    }

    console.log('🔄 Session refresh started...');
    const response = await fetch(`${config.baseURL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
    });

    if (!response.ok) {
        const status = response.status;
        
        if (status === 429) {
            isRateLimited = true;
            rateLimitedUntil = Date.now() + RATE_LIMIT_COOLDOWN;
            console.error('⚠️ 429 Rate limited during refresh', { retries, maxRetries: MAX_REFRESH_RETRIES });
            
            if (retries < MAX_REFRESH_RETRIES) {
                const delay = REFRESH_RETRY_DELAY_BASE * Math.pow(2, retries);
                console.log(`⏳ Retrying refresh in ${delay}ms (attempt ${retries + 1}/${MAX_REFRESH_RETRIES})`);
                await new Promise(resolve => setTimeout(resolve, delay));
                return refreshWithRetry(retries + 1);
            }
            
            throw new Error('Refresh rate limited - max retries exceeded');
        }

        consecutiveFailures++;

        if (status === 401 || status === 403) {
            throw new Error('Unauthorized');
        }

        const error: any = new Error(`Refresh failed: ${status}`);
        error.statusCode = status;
        throw error;
    }

    const data = await response.json();
    const newAccessToken = data?.data?.accessToken || data?.accessToken;

    if (newAccessToken) {
        tokenManager.saveTokens(newAccessToken);
        consecutiveFailures = 0;
        isRateLimited = false;
        console.log('✅ Session refresh successful');
    } else {
        throw new Error('No token in refresh response');
    }
}

export async function ensureValidToken(): Promise<void> {
    if (isRefreshing && refreshPromise) {
        return refreshPromise;
    }

    const now = Date.now();

    if (circuitBreakerOpen) {
        if (now - lastRefreshAttempt > CIRCUIT_BREAKER_RESET) {
            circuitBreakerOpen = false;
            consecutiveFailures = 0;
        } else {
            throw new Error('Circuit breaker open - too many refresh failures');
        }
    }

    if (isRateLimited && now < rateLimitedUntil) {
        throw new Error(`Rate limited until ${new Date(rateLimitedUntil).toISOString()}`);
    }

    const token = tokenManager.getAccessToken();
    const isExpiring = token && isTokenExpiringSoon(token);
    const hasNoToken = !token;

    if (!hasNoToken && !isExpiring) {
        return;
    }

    if (!hasNoToken && now - lastRefreshAttempt < REFRESH_COOLDOWN) {
        return;
    }

    isRefreshing = true;
    lastRefreshAttempt = now;

    refreshPromise = (async () => {
        try {
            await refreshWithRetry();
        } catch (error: any) {
            consecutiveFailures++;
            
            if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
                circuitBreakerOpen = true;
                console.error('🔴 Circuit breaker opened due to consecutive failures');
            }

            if (error.message === 'Unauthorized') {
                console.warn('📡 Session expired (Unauthorized)');
                handleRefreshError(error);
            } else if (error.message.includes('rate limited') || error.message.includes('Rate limited')) {
                console.warn('📡 Refresh rate limited - session may be invalid');
                handleRefreshError(error);
            } else {
                console.error('❌ Session refresh fatal error:', error.message);
            }
            throw error;
        } finally {
            isRefreshing = false;
            refreshPromise = null;
        }
    })();

    return refreshPromise;
}

// Helper to handle unauthorized errors during refresh
async function handleRefreshError(error: any) {
    tokenManager.clearTokens();

    // Don't redirect with session_expired if logout is already in progress
    const isLoggingOut = typeof sessionStorage !== 'undefined' && sessionStorage.getItem('isLoggingOut') === 'true';

    if (typeof window !== 'undefined' && !window.location.pathname.includes('/login') && !isLoggingOut) {
        console.log('🚪 Forcing redirect to login');
        // Use a slight delay to allow current state updates to complete
        setTimeout(() => {
            if (window.location.pathname !== '/login') {
                window.location.href = '/login?error=session_expired';
            }
        }, 100);
    }
}

async function debouncedEnsureValidToken(): Promise<void> {
    if (refreshDebounceTimer) {
        clearTimeout(refreshDebounceTimer);
    }

    return new Promise((resolve) => {
        refreshDebounceTimer = setTimeout(async () => {
            try {
                await ensureValidToken();
            } finally {
                refreshDebounceTimer = null;
            }
            resolve();
        }, 100);
    });
}

async function baseFetch(
    endpoint: string,
    options: RequestInit & { responseType?: 'json' | 'blob'; timeout?: number; _isRetry?: boolean } = {}
): Promise<any> {
    const hasToken = !!tokenManager.getAccessToken();
    const hasLoggedInCookie = typeof document !== 'undefined' && document.cookie.includes('logged_in=true');

    const publicAuthEndpoints = ['/auth/login', '/auth/signup', '/auth/demo-login', '/auth/refresh', '/auth/verify'];
    const isPublicAuth = publicAuthEndpoints.some(e => endpoint.includes(e));

    const shouldRefresh = !isPublicAuth && (hasToken || hasLoggedInCookie);

    if (shouldRefresh) {
        try {
            if (refreshDebounceTimer) {
                await new Promise<void>(resolve => {
                    const checkInterval = setInterval(() => {
                        if (!refreshDebounceTimer) {
                            clearInterval(checkInterval);
                            resolve();
                        }
                    }, 50);
                });
            }
            await debouncedEnsureValidToken();
        } catch (error) {
            console.warn('Token refresh failed, continuing with original request:', endpoint);
        }
    }

    const url = `${config.baseURL}${endpoint}`;

    const headers: Record<string, string> = {};

    // Only set Content-Type for non-FormData requests
    if (!(options.body instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
    }

    if (options.headers) {
        const customHeaders = options.headers as Record<string, string>;
        Object.assign(headers, customHeaders);
    }

    // Get token from memory (set during login)
    // The httpOnly cookie will be sent automatically with the request
    const token = tokenManager.getAccessToken();

    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    const controller = new AbortController();
    const requestTimeout = options.timeout || config.timeout;
    const timeoutId = setTimeout(() => controller.abort(), requestTimeout);

    try {
        const response = await fetch(url, {
            ...options,
            headers,
            credentials: 'include', // Send cookies with requests
            signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
            // SPECIAL HANDLING: If we get a 401 (Unauthorized) from a regular API call,
            // it means our token is invalid/expired and refresh failed or wasn't tried.
            // We must force a logout to prevent infinite error loops.
            if (response.status === 401 && !endpoint.includes('/auth/') && !endpoint.includes('/platform/setup/')) {
                // Determine if we should attempt a refresh and retry
                const canRetry = !options._isRetry;

                if (canRetry) {
                    console.log(`401 Received for ${endpoint} - attempting refresh and retry...`);
                    try {
                        // This will either use the existing refresh promise or start a new one
                        await ensureValidToken();

                        // Retry the request with a flag to prevent infinite loops
                        return baseFetch(endpoint, { ...options, _isRetry: true } as any);
                    } catch (refreshError) {
                        console.error('Refresh failed after 401:', refreshError);
                        // Fall through to logout
                    }
                }

                console.error('Received 401 from API - forcing logout');

                // Clear tokens immediately
                tokenManager.clearTokens();

                // Don't redirect with session_expired if logout is already in progress
                const isLoggingOut = typeof sessionStorage !== 'undefined' && sessionStorage.getItem('isLoggingOut') === 'true';

                // Redirect if not already on login page and not logging out
                if (typeof window !== 'undefined' && !window.location.pathname.includes('/login') && !isLoggingOut) {
                    // Use window.location for hard redirect to ensure state clean slate
                    window.location.href = '/login?error=session_expired';
                    // Return empty promise to halt execution chain
                    return new Promise(() => { });
                }
            }

            let data;
            try {
                const text = await response.text();
                data = text ? JSON.parse(text) : {};
            } catch {
                data = {};
            }
            throw new ApiRequestError(
                response.status,
                data.error?.message || data.message || 'Request failed',
                data
            );
        }

        if (options.responseType === 'blob') {
            return response.blob();
        }

        let data: any;
        try {
            const text = await response.text();
            data = text ? JSON.parse(text) : {};
        } catch (parseError) {
            data = {};
        }

        return data;
    } catch (error) {
        clearTimeout(timeoutId);

        if (error instanceof ApiRequestError) {
            throw error;
        }

        // Check for offline/network error
        const isNetError = isNetworkError(error);
        const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(options.method || 'GET');

        // CRITICAL: Never queue auth endpoints - they should fail immediately
        const isAuthEndpoint = endpoint.includes('/auth/');

        if (isNetError && isMutation && !isAuthEndpoint) {
            try {
                // Only queue mutations if we're in a browser environment
                if (typeof window !== 'undefined') {
                    const { syncManager } = await import('@/lib/offline/sync-manager');
                    const body = options.body ? JSON.parse(options.body as string) : undefined;
                    await syncManager.queueMutation(endpoint, options.method as any, body);
                    throw new OfflineError();
                }
            } catch (queueError) {
                console.error('Failed to queue offline mutation:', queueError);
                // Fall through to throw original error
            }
        }

        if (error instanceof Error) {
            if (error.name === 'AbortError' || isTimeoutError(error)) {
                throw new ApiRequestError(408, 'Request timeout');
            }
            if (isNetworkError(error)) {
                throw new ApiRequestError(503, 'Network connection failed');
            }
            throw new ApiRequestError(500, error.message);
        }

        throw new ApiRequestError(500, 'Unknown error occurred');
    }
}

/**
 * API client with automatic token refresh
 */
export const apiClient = {
    async get<T = any>(endpoint: string, options?: RequestInit & { params?: Record<string, any>; responseType?: 'json' | 'blob'; timeout?: number }): Promise<T> {
        let url = endpoint;

        // Append query parameters if provided
        if (options?.params) {
            const searchParams = new URLSearchParams();
            Object.entries(options.params).forEach(([key, value]) => {
                if (value !== null && value !== undefined) {
                    searchParams.append(key, String(value));
                }
            });
            const queryString = searchParams.toString();
            if (queryString) {
                url = `${endpoint}?${queryString}`;
            }
        }

        return baseFetch(url, { ...options, method: 'GET' });
    },

    async post<T = any>(endpoint: string, data?: any, options?: RequestInit & { responseType?: 'json' | 'blob'; timeout?: number }): Promise<T> {
        return baseFetch(endpoint, {
            ...options,
            method: 'POST',
            body: data instanceof FormData ? data : (data ? JSON.stringify(data) : undefined),
        });
    },

    async put<T = any>(endpoint: string, data?: any, options?: RequestInit & { responseType?: 'json' | 'blob'; timeout?: number }): Promise<T> {
        return baseFetch(endpoint, {
            ...options,
            method: 'PUT',
            body: data ? JSON.stringify(data) : undefined,
        });
    },

    async patch<T = any>(endpoint: string, data?: any, options?: RequestInit & { responseType?: 'json' | 'blob'; timeout?: number }): Promise<T> {
        return baseFetch(endpoint, {
            ...options,
            method: 'PATCH',
            body: data ? JSON.stringify(data) : undefined,
        });
    },

    async delete<T = any>(endpoint: string, options?: RequestInit & { data?: any; responseType?: 'json' | 'blob'; timeout?: number }): Promise<T> {
        const { data, ...rest } = options || {};
        return baseFetch(endpoint, {
            ...rest,
            method: 'DELETE',
            body: data !== undefined ? JSON.stringify(data) : rest.body,
        });
    },
};

// Export baseFetch for direct use in API modules
export { baseFetch };

// Note: Tokens are now managed via secure httpOnly cookies
// No need to load from localStorage on initialization
