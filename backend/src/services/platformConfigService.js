/**
 * Platform Configuration Service
 * Manages platform-wide settings for system emails (magic links, etc.)
 * OAuth-only — SMTP support removed.
 */

const prisma = require('../db/prisma');
const logger = require('../config/logger');
const { google } = require('googleapis');

const PLATFORM_EMAIL_CONFIG_ID = 'platform_email';

class PlatformConfigService {
    /**
     * Get platform email configuration
     * @returns {Promise<Object|null>} Email config or null if not configured
     */
    async getEmailConfig() {
        const config = await prisma.platformEmailConfig.findUnique({
            where: { id: PLATFORM_EMAIL_CONFIG_ID }
        });

        if (!config) {
            return null;
        }

        return {
            id: config.id,
            authMethod: config.authMethod,
            gmailEmail: config.gmailEmail,
            isActive: config.isActive,
            connectedAt: config.connectedAt,
            lastTestedAt: config.lastTestedAt,
            lastTestResult: config.lastTestResult,
            createdAt: config.createdAt,
            updatedAt: config.updatedAt,
        };
    }

    /**
     * Test Gmail OAuth connection
     * @returns {Promise<{success: boolean, message: string}>}
     */
    async testConnection() {
        const config = await prisma.platformEmailConfig.findUnique({
            where: { id: PLATFORM_EMAIL_CONFIG_ID }
        });

        if (!config) {
            return {
                success: false,
                message: 'Email not configured. Please connect your Gmail account first.'
            };
        }

        if (!config.gmailRefreshToken) {
            return {
                success: false,
                message: 'Gmail OAuth not connected. Please authorize your Gmail account.'
            };
        }

        try {
            // Test OAuth by refreshing token
            const oauth2Client = new google.auth.OAuth2(
                process.env.GMAIL_CLIENT_ID,
                process.env.GMAIL_CLIENT_SECRET,
                process.env.GMAIL_REDIRECT_URI
            );
            oauth2Client.setCredentials({
                refresh_token: config.gmailRefreshToken,
            });

            const { credentials } = await oauth2Client.refreshAccessToken();

            // Update config with test result and new tokens
            await prisma.platformEmailConfig.update({
                where: { id: PLATFORM_EMAIL_CONFIG_ID },
                data: {
                    lastTestedAt: new Date(),
                    lastTestResult: true,
                    isActive: true,
                    gmailAccessToken: credentials.access_token,
                    gmailTokenExpiry: credentials.expiry_date ? new Date(credentials.expiry_date) : null,
                }
            });

            logger.info('Platform email connection test successful (OAuth)');

            return {
                success: true,
                message: 'Gmail OAuth connection successful! Email is now active.'
            };
        } catch (error) {
            logger.error('Platform email connection test failed:', error);

            await prisma.platformEmailConfig.update({
                where: { id: PLATFORM_EMAIL_CONFIG_ID },
                data: {
                    lastTestedAt: new Date(),
                    lastTestResult: false,
                    isActive: false
                }
            });

            return {
                success: false,
                message: `Connection failed: ${error.message}`
            };
        }
    }

    /**
     * Get the "from" address for platform emails
     * @returns {Promise<string|null>}
     */
    async getFromAddress() {
        const config = await prisma.platformEmailConfig.findUnique({
            where: { id: PLATFORM_EMAIL_CONFIG_ID }
        });

        if (config && config.isActive && config.gmailEmail) {
            return config.gmailEmail;
        }

        return null;
    }

    /**
     * Check if email service is configured and active
     * @returns {Promise<boolean>}
     */
    async isEmailConfigured() {
        const config = await prisma.platformEmailConfig.findUnique({
            where: { id: PLATFORM_EMAIL_CONFIG_ID }
        });

        return !!(config && config.isActive && config.gmailRefreshToken);
    }

    /**
     * Delete platform email configuration
     * @returns {Promise<boolean>}
     */
    async deleteEmailConfig() {
        try {
            await prisma.platformEmailConfig.delete({
                where: { id: PLATFORM_EMAIL_CONFIG_ID }
            });
            logger.info('Platform email config deleted');
            return true;
        } catch (error) {
            if (error.code === 'P2025') {
                return false;
            }
            throw error;
        }
    }
}

module.exports = new PlatformConfigService();
