/**
 * Platform Configuration API Client
 * For Gmail OAuth email setup endpoints
 */

import { apiClient } from './client';

interface EmailConfig {
    authMethod: string;
    gmailEmail: string | null;
    isActive: boolean;
    connectedAt: string | null;
    lastTestedAt: string | null;
    lastTestResult: boolean | null;
}

interface OAuthStatus {
    configured: boolean;
    authMethod: 'OAUTH' | null;
    email: string | null;
    isActive: boolean;
    connectedAt: string | null;
    lastTestedAt: string | null;
    lastTestResult: boolean | null;
}

/**
 * Verify setup password
 */
export async function verifySetupPassword(secret: string, password: string): Promise<{
    success: boolean;
    message: string;
}> {
    try {
        const response = await apiClient.post(`/platform/setup/${secret}/verify-password`, { password }, {
            timeout: 10000
        });
        return response;
    } catch (error: any) {
        if (error?.data?.remainingAttempts !== undefined || error?.data?.retryAfter !== undefined) {
            const customError: any = new Error(error.message || 'Invalid password');
            customError.remainingAttempts = error.data.remainingAttempts;
            customError.retryAfter = error.data.retryAfter;
            throw customError;
        }
        throw error;
    }
}

/**
 * Get current email configuration (includes OAuth status)
 */
export async function getEmailConfig(secret: string): Promise<{
    success: boolean;
    data: EmailConfig | null;
    oauth: OAuthStatus;
    configured: boolean;
    active: boolean;
    oauthAvailable: boolean;
}> {
    try {
        const response = await apiClient.get(`/platform/setup/${secret}/email`, { timeout: 10000 });
        return response;
    } catch (error: any) {
        if (error.statusCode === 404) {
            throw new Error('Invalid setup URL');
        }
        throw new Error('Failed to get email configuration');
    }
}

/**
 * Test email connection (OAuth)
 */
export async function testEmailConnection(secret: string): Promise<{
    success: boolean;
    message: string;
    method?: 'oauth';
}> {
    try {
        const response = await apiClient.post(`/platform/setup/${secret}/email/test`);
        return response;
    } catch (error: any) {
        if (error.statusCode === 404) {
            throw new Error('Invalid setup URL');
        }
        throw new Error('Failed to test connection');
    }
}

/**
 * Get Gmail OAuth authorization URL
 */
export async function getGmailAuthUrl(secret: string): Promise<{
    success: boolean;
    authUrl: string;
}> {
    const response = await apiClient.get(`/platform/setup/${secret}/gmail/auth`);
    return response;
}

/**
 * Disconnect Gmail OAuth
 */
export async function disconnectGmail(secret: string): Promise<{
    success: boolean;
    message: string;
}> {
    const response = await apiClient.post(`/platform/setup/${secret}/gmail/disconnect`);
    return response;
}

/**
 * Check if email is configured (public endpoint for login page)
 */
export async function checkEmailStatus(): Promise<{
    success: boolean;
    configured: boolean;
    method?: 'oauth' | null;
}> {
    try {
        const response = await apiClient.get('/platform/email-status');
        return response;
    } catch {
        return { success: true, configured: false };
    }
}
