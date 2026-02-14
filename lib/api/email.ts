import { apiClient } from './client';

export const emailApi = {
    /**
     * Check if Gmail OAuth is available on the platform
     */
    async getGmailStatus() {
        const response = await apiClient.get('/email/gmail/status');
        return response.data;
    },

    /**
     * Generate Gmail OAuth URL for the current store
     */
    async getGmailAuthUrl(returnPath?: string) {
        const response = await apiClient.get('/email/gmail/auth-url', {
            params: { returnPath }
        });
        return response.data;
    },

    /**
     * Get all connected Gmail accounts for the store
     */
    async getGmailAccounts() {
        const response = await apiClient.get('/email/gmail/accounts');
        return response.data;
    },

    /**
     * Disconnect a Gmail account
     */
    async disconnectGmail(accountId: string) {
        const response = await apiClient.post(`/email/gmail/disconnect/${accountId}`);
        return response.data;
    },

    /**
     * Test connection for a Gmail account
     */
    async testGmailConnection(accountId: string) {
        const response = await apiClient.post(`/email/gmail/test/${accountId}`);
        return response.data;
    },

    /**
     * Send a test email to the user
     */
    async sendTestEmail() {
        const response = await apiClient.post('/email/send-test');
        return response.data;
    }
};
