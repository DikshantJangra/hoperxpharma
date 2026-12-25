import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { authApi } from '@/lib/api/auth';
import { userApi, UserProfile, Store, getPrimaryStore } from '@/lib/api/user';
import { rbacApi } from '@/lib/api/rbac';
import { tokenManager, ensureValidToken } from '@/lib/api/client';
import { isNetworkError, isTimeoutError } from '@/lib/utils/network';

interface AuthState {
    user: UserProfile | null;
    primaryStore: Store | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    isLoggingOut: boolean;
    hasStore: boolean;
    isOnboardingComplete: boolean;
    permissions: string[];
    login: (data: any) => Promise<void>;
    demoLogin: () => Promise<void>;
    logout: () => Promise<void>;
    checkAuth: () => Promise<void>;
    updateUser: (user: UserProfile) => void;
    refreshUserData: () => Promise<void>;
    fetchPermissions: (storeId?: string) => Promise<void>;
}

export const useAuthStore = create<AuthState>()(
    persist(
        (set, get) => ({
            user: null,
            primaryStore: null,
            isAuthenticated: false,
            isLoading: true,
            isLoggingOut: false,
            hasStore: false,
            isOnboardingComplete: false,
            permissions: [],

            login: async (data) => {
                set({ isLoading: true });
                try {
                    const response = await authApi.login(data);
                    if (response.success && response.data) {
                        // After login, fetch complete user profile
                        try {
                            const userProfile = await userApi.getUserProfile();
                            const primaryStore = getPrimaryStore(userProfile);
                            const hasStore = !!(userProfile.storeUsers && userProfile.storeUsers.length > 0);
                            const isOnboardingComplete = userProfile.onboarding?.isComplete || false;

                            // Only set cookie AFTER successful profile fetch
                            authApi.setLoggedInCookie();

                            // Fetch permissions
                            let permissions: string[] = [];
                            try {
                                const permResponse = await rbacApi.getMyPermissions(primaryStore?.id);
                                if (permResponse.success) {
                                    permissions = permResponse.data;
                                }
                            } catch (e) {
                                console.error('Failed to fetch permissions', e);
                            }

                            set({
                                user: userProfile,
                                primaryStore,
                                isAuthenticated: true,
                                hasStore,
                                isOnboardingComplete,
                                permissions,
                                isLoading: false
                            });
                        } catch (profileError) {
                            // If profile fetch fails, clear everything including cookie
                            console.error('Failed to fetch user profile:', profileError);
                            tokenManager.clearTokens();
                            authApi.clearLoggedInCookie();
                            set({ isLoading: false });
                            throw new Error('Failed to load user profile. Please try again.');
                        }
                    } else {
                        set({ isLoading: false });
                        throw new Error(response.message || 'Login failed');
                    }
                } catch (error) {
                    set({ isLoading: false });
                    throw error;
                }
            },

            demoLogin: async () => {
                set({ isLoading: true });
                try {
                    const response = await authApi.demoLogin();
                    if (response.success && response.data) {
                        try {
                            const userProfile = await userApi.getUserProfile();
                            const primaryStore = getPrimaryStore(userProfile);

                            authApi.setLoggedInCookie();

                            let permissions: string[] = response.data.permissions || [];
                            if (permissions.length === 0) {
                                try {
                                    const permResponse = await rbacApi.getMyPermissions(primaryStore?.id);
                                    if (permResponse.success) {
                                        permissions = permResponse.data;
                                    }
                                } catch (e) {
                                    console.error('Failed to fetch demo permissions', e);
                                }
                            }

                            set({
                                user: userProfile,
                                primaryStore,
                                isAuthenticated: true,
                                hasStore: true,
                                isOnboardingComplete: true,
                                permissions,
                                isLoading: false
                            });
                        } catch (profileError) {
                            console.error('Failed to load demo user profile:', profileError);
                            tokenManager.clearTokens();
                            authApi.clearLoggedInCookie();
                            set({ isLoading: false });
                            throw new Error('Failed to load demo workspace. Please try again.');
                        }
                    } else {
                        set({ isLoading: false });
                        throw new Error(response.message || 'Demo launch failed');
                    }
                } catch (error) {
                    set({ isLoading: false });
                    throw error;
                }
            },

            logout: async () => {
                set({ isLoggingOut: true, isLoading: true });

                // Set flag to prevent session_expired redirect during logout
                if (typeof sessionStorage !== 'undefined') {
                    sessionStorage.setItem('isLoggingOut', 'true');
                }

                try {
                    await authApi.logout();
                } catch (error) {
                    console.error('Logout API error:', error);
                    // Continue with cleanup even if API call fails
                } finally {
                    // CRITICAL: Clear ALL storage FIRST before state updates
                    tokenManager.clearTokens();
                    authApi.clearLoggedInCookie();

                    // Clear Zustand persisted state
                    if (typeof window !== 'undefined') {
                        localStorage.removeItem('auth-storage');
                        // Clear any other auth-related items
                        localStorage.removeItem('accessToken');
                        localStorage.removeItem('refreshToken');
                        // Clear session storage
                        sessionStorage.clear();
                    }

                    // Reset state to initial values
                    set({
                        user: null,
                        primaryStore: null,
                        isAuthenticated: false,
                        hasStore: false,
                        isOnboardingComplete: false,
                        permissions: [],
                        isLoading: false,
                        isLoggingOut: false
                    });

                    console.log('Logout complete - redirecting to login');

                    // Force hard redirect with cache clear
                    if (typeof window !== 'undefined') {
                        // Use replace to prevent back button issues
                        window.location.replace('/login');
                    }
                }
            },

            checkAuth: async () => {
                // CRITICAL: Skip checkAuth if logout is in progress
                const isLoggingOut = typeof sessionStorage !== 'undefined' && sessionStorage.getItem('isLoggingOut') === 'true';
                if (isLoggingOut) {
                    console.log('[AUTH_STORE] Logout in progress - skipping checkAuth');
                    return;
                }

                console.log('[AUTH_STORE] checkAuth called');
                let token = tokenManager.getAccessToken();
                console.log('[AUTH_STORE] Initial token check:', { hasToken: !!token });

                if (!token) {
                    // Always try to refresh if we don't have a token.
                    // This will check httpOnly cookies on the backend.
                    console.log('[AUTH_STORE] No access token - attempting synchronized refresh...');
                    try {
                        // synchronized refresh (handles race conditions)
                        await ensureValidToken();
                        token = tokenManager.getAccessToken();
                        console.log('[AUTH_STORE] After refresh attempt:', { hasToken: !!token });
                    } catch (refreshError: any) {
                        const isNetError = isNetworkError(refreshError) || isTimeoutError(refreshError);
                        const isRateLimited = refreshError?.message?.includes('rate limited') || refreshError?.message?.includes('Rate limited');

                        if (isNetError) {
                            console.warn('Network error during auth check, will retry on next request');
                            set({ isLoading: false });
                            return;
                        } else if (isRateLimited) {
                            console.warn('Rate limited during auth check, preserving existing state');
                            set({ isLoading: false });
                            return;
                        } else {
                            console.log('Auth check failed - session invalid');
                            tokenManager.clearTokens();
                            authApi.clearLoggedInCookie();
                            
                            // Clear persisted state immediately
                            if (typeof window !== 'undefined') {
                                localStorage.removeItem('auth-storage');
                            }
                            
                            set({ isAuthenticated: false, user: null, primaryStore: null, hasStore: false, permissions: [], isLoading: false });
                            return;
                        }
                    }
                }

                if (!token) {
                    console.log('[AUTH_STORE] No token available after refresh - setting unauthenticated');
                    set({ isAuthenticated: false, user: null, primaryStore: null, hasStore: false, permissions: [], isLoading: false });
                    return;
                }

                try {
                    console.log('[AUTH_STORE] Fetching user profile...');
                    // Fetch complete user profile with store data
                    const userProfile = await userApi.getUserProfile();
                    const primaryStore = getPrimaryStore(userProfile);
                    const hasStore = !!(userProfile.storeUsers && userProfile.storeUsers.length > 0);
                    const isOnboardingComplete = userProfile.onboarding?.isComplete || false;
                    console.log('[AUTH_STORE] Profile fetched:', { hasStore, isOnboardingComplete, userId: userProfile.id });

                    // Ensure cookie is set
                    authApi.setLoggedInCookie();

                    // Fetch permissions
                    let permissions: string[] = [];
                    try {
                        const permResponse = await rbacApi.getMyPermissions(primaryStore?.id);
                        if (permResponse.success) {
                            permissions = permResponse.data;
                        }
                    } catch (e) {
                        console.error('Failed to fetch permissions', e);
                    }

                    set({
                        user: userProfile,
                        primaryStore,
                        isAuthenticated: true,
                        hasStore,
                        isOnboardingComplete,
                        permissions,
                        isLoading: false
                    });
                    console.log('[AUTH_STORE] Auth check successful - user authenticated');
                } catch (error: any) {
                    // If profile fetch fails, token might be invalid
                    const isNetError = isNetworkError(error) || isTimeoutError(error);
                    const isRateLimit = error?.status === 429;
                    console.error('[AUTH_STORE] Profile fetch error:', { isNetError, isRateLimit, error: error?.message });

                    if (isNetError) {
                        console.warn('Network error during profile fetch, will retry on next request');
                        set({ isLoading: false });
                    } else if (isRateLimit) {
                        console.warn('Rate limit exceeded during auth check, preserving existing state');
                        // Do NOT clear auth state, just stop loading. 
                        // This prevents the logout loop when 429s happen.
                        set({ isLoading: false });
                    } else {
                        console.error('Auth check failed - clearing auth state:', error?.message);
                        tokenManager.clearTokens();
                        authApi.clearLoggedInCookie();
                        set({ user: null, primaryStore: null, isAuthenticated: false, hasStore: false, permissions: [], isLoading: false });
                    }
                }
            },

            updateUser: (user) => {
                const primaryStore = getPrimaryStore(user);
                const hasStore = !!(user.storeUsers && user.storeUsers.length > 0);
                const isOnboardingComplete = user.onboarding?.isComplete || false;
                set({ user, primaryStore, hasStore, isOnboardingComplete });
            },

            refreshUserData: async () => {
                try {
                    const userProfile = await userApi.getUserProfile();
                    const primaryStore = getPrimaryStore(userProfile);
                    const hasStore = !!(userProfile.storeUsers && userProfile.storeUsers.length > 0);
                    const isOnboardingComplete = userProfile.onboarding?.isComplete || false;

                    // Fetch permissions
                    let permissions: string[] = [];
                    try {
                        const permResponse = await rbacApi.getMyPermissions(primaryStore?.id);
                        if (permResponse.success) {
                            permissions = permResponse.data;
                        }
                    } catch (e) {
                        console.error('Failed to fetch permissions', e);
                    }

                    set({
                        user: userProfile,
                        primaryStore,
                        hasStore,
                        isOnboardingComplete,
                        permissions
                    });
                } catch (error) {
                    console.error('Failed to refresh user data:', error);
                }
            },

            fetchPermissions: async (storeId) => {
                try {
                    const response = await rbacApi.getMyPermissions(storeId);
                    if (response.success) {
                        set({ permissions: response.data });
                    }
                } catch (error) {
                    console.error('Failed to fetch permissions:', error);
                }
            },
        }),
        {
            name: 'auth-storage',
            storage: createJSONStorage(() => localStorage),
            partialize: (state) => ({
                user: state.user,
                primaryStore: state.primaryStore,
                isAuthenticated: state.isAuthenticated,
                hasStore: state.hasStore,
                permissions: state.permissions,
                // Note: isLoggingOut is NOT persisted - should always start as false
            }),
        }
    )
);
