/**
 * Store Gmail OAuth Service
 * Handles per-store Gmail OAuth flow for multi-tenant email sending
 */

const { google } = require('googleapis');
const prisma = require('../db/prisma');
const { encrypt: encryptSMTPPassword, decrypt: decryptSMTPPassword } = require('../utils/encryption');
const logger = require('../config/logger');

const SCOPES = [
    'https://www.googleapis.com/auth/gmail.send',
    'email'  // Required to get user's email address
];

class StoreGmailOAuthService {
    constructor() {
        this.oauth2Client = null;
        if (process.env.DISABLE_GMAIL_INIT !== 'true') {
            this.initializeClient();
        }
    }

    /**
     * Initialize OAuth2 client using existing Google OAuth credentials
     */
    initializeClient() {
        // Use GMAIL_ prefixed vars first, fallback to GOOGLE_ for shared credentials
        const clientId = process.env.GMAIL_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
        const clientSecret = process.env.GMAIL_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET;
        const redirectUri = process.env.GMAIL_STORE_REDIRECT_URI || process.env.GMAIL_REDIRECT_URI ||
            `${process.env.API_BASE_URL || 'http://localhost:8000'}/api/v1/email/gmail/callback`;

        if (!clientId || !clientSecret) {
            logger.warn('Gmail OAuth not configured. Set GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET (or GOOGLE_CLIENT_ID/SECRET).');
            return;
        }

        this.oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
        logger.info('Store Gmail OAuth service initialized with redirect URI:', redirectUri);
    }

    /**
     * Check if Gmail OAuth is configured
     */
    isConfigured() {
        return !!this.oauth2Client;
    }

    /**
     * Generate OAuth authorization URL for a store or user (onboarding)
     * @param {string} storeId - Store ID to include in state
     * @param {string} returnPath - Optional path to redirect to after callback
     * @param {string} userId - Optional user ID for onboarding early binding
     * @returns {string} Authorization URL
     */
    getAuthUrl(storeId, returnPath = null, userId = null) {
        if (!this.oauth2Client) {
            throw new Error('Gmail OAuth not configured. Contact administrator.');
        }

        // Include storeId, userId and returnPath in state to identify context on callback
        const state = Buffer.from(JSON.stringify({ storeId, userId, returnPath })).toString('base64');
        logger.info('[Gmail OAuth Service] Generating auth URL', { storeId, userId, returnPath });

        return this.oauth2Client.generateAuthUrl({
            access_type: 'offline',
            scope: SCOPES,
            prompt: 'consent', // Force consent to always get refresh token
            state
        });
    }

    /**
     * Handle OAuth callback - exchange code for tokens and save
     * @param {string} code - Authorization code from Google
     * @param {string} storeId - Store ID from state
     * @param {string} userId - User ID from state (onboarding)
     * @returns {Promise<Object>} Result with email
     */
    async handleCallback(code, storeId, userId = null) {
        if (!this.oauth2Client) {
            throw new Error('Gmail OAuth not configured');
        }

        try {
            logger.info('[Gmail OAuth Service] Starting handleCallback', { storeId, userId });
            
            // Exchange code for tokens
            const { tokens } = await this.oauth2Client.getToken(code);
            this.oauth2Client.setCredentials(tokens);
            logger.info('[Gmail OAuth Service] Tokens received', { hasRefreshToken: !!tokens.refresh_token });

            // Get user's email address from token info
            const oauth2 = google.oauth2({ version: 'v2', auth: this.oauth2Client });
            const userInfo = await oauth2.userinfo.get();
            const email = userInfo.data.email;
            logger.info('[Gmail OAuth Service] User email retrieved:', email);

            if (!email) {
                throw new Error('Could not retrieve email from Google account');
            }

            // Encrypt tokens for storage
            const encryptedRefreshToken = tokens.refresh_token
                ? encryptSMTPPassword(tokens.refresh_token)
                : null;
            const encryptedAccessToken = encryptSMTPPassword(tokens.access_token);
            const tokenExpiry = tokens.expiry_date ? new Date(tokens.expiry_date) : null;

            // Handle Onboarding Flow (No Store created yet)
            if (!storeId && userId) {
                logger.info(`[Gmail OAuth Service] Onboarding flow for userId: ${userId}`, { email });

                // Update OnboardingProgress data directly 
                const progress = await prisma.onboardingProgress.findUnique({
                    where: { userId }
                });

                if (progress) {
                    const existingData = progress.data || {};
                    const integrations = existingData.integrations || {};

                    const updatedData = {
                        ...existingData,
                        integrations: {
                            ...integrations,
                            email: {
                                connected: true,
                                provider: 'GMAIL',
                                email,
                                gmailRefreshToken: encryptedRefreshToken,
                                gmailAccessToken: encryptedAccessToken,
                                gmailTokenExpiry: tokenExpiry,
                                oauthConnectedAt: new Date()
                            }
                        }
                    };

                    await prisma.onboardingProgress.update({
                        where: { userId },
                        data: { data: updatedData }
                    });
                    logger.info('[Gmail OAuth Service] Onboarding progress updated');
                }

                return { success: true, email };
            }

            // Normal Flow (Store exists)
            logger.info('[Gmail OAuth Service] Store flow for storeId:', storeId);
            
            // Check if this email already exists for this store
            const existingAccount = await prisma.emailAccount.findFirst({
                where: { storeId, email }
            });

            if (existingAccount) {
                logger.info('[Gmail OAuth Service] Updating existing account:', existingAccount.id);
                // Update existing account with OAuth
                await prisma.emailAccount.update({
                    where: { id: existingAccount.id },
                    data: {
                        authMethod: 'OAUTH',
                        gmailRefreshToken: encryptedRefreshToken || existingAccount.gmailRefreshToken,
                        gmailAccessToken: encryptedAccessToken,
                        gmailTokenExpiry: tokenExpiry,
                        oauthConnectedAt: new Date(),
                        isVerified: true,
                        isActive: true
                    }
                });

                logger.info(`[Gmail OAuth Service] Updated account for store ${storeId}`, { email });
            } else {
                // Check if this is first account for store (make it primary)
                const accountCount = await prisma.emailAccount.count({ where: { storeId } });
                logger.info('[Gmail OAuth Service] Creating new account, existing count:', accountCount);

                // Create new OAuth email account
                await prisma.emailAccount.create({
                    data: {
                        storeId,
                        email,
                        provider: 'GMAIL',
                        authMethod: 'OAUTH',
                        gmailRefreshToken: encryptedRefreshToken,
                        gmailAccessToken: encryptedAccessToken,
                        gmailTokenExpiry: tokenExpiry,
                        oauthConnectedAt: new Date(),
                        isPrimary: accountCount === 0,
                        isVerified: true,
                        isActive: true
                    }
                });

                logger.info(`[Gmail OAuth Service] Created new account for store ${storeId}`, { email, isPrimary: accountCount === 0 });
            }

            return { success: true, email };
        } catch (error) {
            logger.error('[Gmail OAuth Service] handleCallback failed:', error);
            throw new Error(`OAuth failed: ${error.message}`);
        }
    }

    /**
     * Get authenticated OAuth client for a specific email account
     * @param {string} accountId - Email account ID
     * @returns {Promise<OAuth2Client|null>}
     */
    async getAuthenticatedClient(accountId) {
        if (!this.oauth2Client) {
            return null;
        }

        const account = await prisma.emailAccount.findUnique({
            where: { id: accountId }
        });

        if (!account || account.authMethod !== 'OAUTH' || !account.gmailRefreshToken) {
            return null;
        }

        return this.getAuthenticatedClientFromTokens({
            refreshToken: account.gmailRefreshToken,
            accessToken: account.gmailAccessToken,
            expiryDate: account.gmailTokenExpiry,
            accountId: account.id // Pass accountId to update DB if refreshed
        });
    }

    /**
     * Get authenticated client from raw tokens (supports onboarding)
     */
    async getAuthenticatedClientFromTokens({ refreshToken, accessToken, expiryDate, accountId = null }) {
        if (!this.oauth2Client || !refreshToken) return null;

        try {
            const decRefreshToken = decryptSMTPPassword(refreshToken);
            let decAccessToken = accessToken ? decryptSMTPPassword(accessToken) : null;

            if (!decRefreshToken) {
                throw new Error('Gmail connection expired or corrupted. Please re-connect your Google account in the previous step.');
            }

            const isExpired = !expiryDate || new Date(expiryDate) < new Date();

            if (isExpired || !decAccessToken) {
                const client = new google.auth.OAuth2(
                    process.env.GMAIL_CLIENT_ID || process.env.GOOGLE_CLIENT_ID,
                    process.env.GMAIL_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET
                );
                client.setCredentials({ refresh_token: decRefreshToken });
                const { credentials } = await client.refreshAccessToken();

                decAccessToken = credentials.access_token;
                expiryDate = credentials.expiry_date;

                // Sync back to DB if account exists
                if (accountId) {
                    await prisma.emailAccount.update({
                        where: { id: accountId },
                        data: {
                            gmailAccessToken: encryptSMTPPassword(decAccessToken),
                            gmailTokenExpiry: expiryDate ? new Date(expiryDate) : new Date(Date.now() + 3600000)
                        }
                    });
                }
            }

            const client = new google.auth.OAuth2(
                process.env.GMAIL_CLIENT_ID || process.env.GOOGLE_CLIENT_ID,
                process.env.GMAIL_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET
            );
            client.setCredentials({
                access_token: decAccessToken,
                refresh_token: decRefreshToken
            });

            return client;
        } catch (error) {
            logger.error('Failed to get authenticated Gmail client from tokens:', error);
            return null;
        }
    }

    /**
     * Send email via Gmail API for a specific account
     * @param {string} accountId - Email account ID  
     * @param {Object} emailData - Email data
     * @returns {Promise<Object>} Send result
     */
    async sendEmail(accountId, { to, subject, html, cc, bcc }) {
        const auth = await this.getAuthenticatedClient(accountId);
        if (!auth) throw new Error('Gmail not connected or token expired');

        const account = await prisma.emailAccount.findUnique({ where: { id: accountId } });
        return this.sendEmailDirect(auth, account.email, { to, subject, html, cc, bcc });
    }

    /**
     * Send email using an already authenticated client and sender email
     */
    /**
     * Send email using an already authenticated client and sender email
     */
    async sendEmailDirect(auth, fromEmail, { to, subject, html, bodyHtml, cc, bcc }) {
        // Use html or bodyHtml (for compatibility)
        const content = html || bodyHtml || '';

        // Helper to encode headers according to RFC 2047 if they contain non-ASCII characters
        const encodeHeader = (str) => {
            if (!str) return '';
            // checking for non-ascii characters
            // eslint-disable-next-line no-control-regex
            if (/[^\x00-\x7F]/.test(str)) {
                return `=?utf-8?B?${Buffer.from(str, 'utf8').toString('base64')}?=`;
            }
            return str;
        };

        const toHeader = Array.isArray(to) ? to.join(', ') : to;
        const messageParts = [
            `From: ${encodeHeader(fromEmail)} <${fromEmail}>`, // Format as "Name <email>" if possible, but here we just have email often
            `To: ${toHeader}`,
            `Subject: ${encodeHeader(subject)}`,
            'MIME-Version: 1.0',
            'Content-Type: text/html; charset=utf-8'
        ];

        if (cc && cc.length) messageParts.splice(2, 0, `Cc: ${Array.isArray(cc) ? cc.join(', ') : cc}`);
        if (bcc && bcc.length) messageParts.splice(2, 0, `Bcc: ${Array.isArray(bcc) ? bcc.join(', ') : bcc}`);

        messageParts.push('', content);
        const message = messageParts.join('\n');

        // The entire message (headers + body) is then base64url encoded for the API payload
        const encodedMessage = Buffer.from(message)
            .toString('base64')
            .replace(/\+/g, '-')
            .replace(/\//g, '_')
            .replace(/=+$/, '');

        try {
            const gmail = google.gmail({ version: 'v1', auth });
            const result = await gmail.users.messages.send({
                userId: 'me',
                requestBody: { raw: encodedMessage }
            });

            return { success: true, messageId: result.data.id };
        } catch (error) {
            logger.error(`Failed to send email via Gmail API:`, error);
            throw new Error(`Failed to send email: ${error.message}`);
        }
    }

    /**
     * Test Gmail connection for an account
     * @param {string} accountId - Email account ID
     * @returns {Promise<Object>}
     */
    async testConnection(accountId) {
        const auth = await this.getAuthenticatedClient(accountId);

        if (!auth) {
            return {
                success: false,
                message: 'Gmail not connected. Please connect your Gmail account.'
            };
        }

        try {
            // Use oauth2 userinfo instead of gmail.users.getProfile
            // This doesn't require gmail.readonly scope
            const oauth2 = google.oauth2({ version: 'v2', auth });
            const userInfo = await oauth2.userinfo.get();

            await prisma.emailAccount.update({
                where: { id: accountId },
                data: {
                    lastTestedAt: new Date(),
                    isVerified: true,
                    isActive: true
                }
            });

            return {
                success: true,
                message: `Connected to ${userInfo.data.email}`
            };
        } catch (error) {
            await prisma.emailAccount.update({
                where: { id: accountId },
                data: {
                    lastTestedAt: new Date(),
                    isVerified: false,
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
     * Disconnect Gmail OAuth for an account
     * @param {string} accountId - Email account ID
     * @param {string} storeId - Store ID for permission check
     * @returns {Promise<Object>}
     */
    async disconnect(accountId, storeId) {
        const account = await prisma.emailAccount.findUnique({
            where: { id: accountId }
        });

        if (!account) {
            throw new Error('Email account not found');
        }

        if (account.storeId !== storeId) {
            throw new Error('Access denied');
        }

        try {
            // Try to revoke token
            if (account.gmailAccessToken) {
                try {
                    const accessToken = decryptSMTPPassword(account.gmailAccessToken);
                    const client = new google.auth.OAuth2();
                    await client.revokeToken(accessToken);
                } catch (e) {
                    // Token might already be revoked, continue
                    logger.warn('Token revocation failed (may already be revoked):', e.message);
                }
            }

            // Delete the account or convert back to unconfigured
            await prisma.emailAccount.delete({
                where: { id: accountId }
            });

            logger.info(`Gmail disconnected for account ${accountId}`);

            return { success: true, message: 'Gmail disconnected successfully' };
        } catch (error) {
            logger.error('Failed to disconnect Gmail:', error);
            throw new Error(`Failed to disconnect: ${error.message}`);
        }
    }

    /**
     * Get OAuth status for a store
     * @param {string} storeId - Store ID
     * @returns {Promise<Object>}
     */
    async getStoreOAuthStatus(storeId) {
        const oauthAccounts = await prisma.emailAccount.findMany({
            where: {
                storeId,
                authMethod: 'OAUTH'
            },
            select: {
                id: true,
                email: true,
                isPrimary: true,
                isActive: true,
                oauthConnectedAt: true,
                lastTestedAt: true
            }
        });

        return {
            hasOAuthAccounts: oauthAccounts.length > 0,
            accounts: oauthAccounts
        };
    }
}

module.exports = new StoreGmailOAuthService();
