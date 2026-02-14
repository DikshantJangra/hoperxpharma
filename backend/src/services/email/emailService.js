const nodemailer = require('nodemailer');
const emailRepository = require('../../repositories/emailRepository');
const { encryptSMTPPassword, decryptSMTPPassword } = require('../../utils/encryption');
const ApiError = require('../../utils/ApiError');
const storeGmailOAuthService = require('../storeGmailOAuthService');
const logger = require('../../config/logger');
const prisma = require('../../db/prisma');

class EmailService {
    /**
     * Configure email account for a store (updated for multiple accounts)
     * @param {string} storeId - Store ID
     * @param {Object} emailConfig - Email configuration
     * @param {boolean} setAsPrimary - Set as primary account (default: true if first account)
     * @returns {Promise<Object>} Created email account (without password)
     */
    async configureEmailAccount(storeId, emailConfig, setAsPrimary = null) {
        const { email, provider, smtpHost, smtpPort, smtpUser, smtpPassword, useTLS = true } = emailConfig;

        // Check if this email already exists for this store
        const existingAccounts = await emailRepository.getAllEmailAccounts(storeId);
        const duplicateEmail = existingAccounts.find(acc => acc.email === email);
        if (duplicateEmail) {
            throw new ApiError(400, 'This email is already configured for this store');
        }

        // Determine if this should be primary
        const accountCount = await emailRepository.countEmailAccounts(storeId);
        const isPrimary = setAsPrimary !== null ? setAsPrimary : (accountCount === 0);

        // Encrypt the SMTP password
        const encryptedPassword = encryptSMTPPassword(smtpPassword);

        // If setting as primary, unset current primary first
        if (isPrimary && accountCount > 0) {
            const currentPrimary = await emailRepository.getPrimaryEmailAccount(storeId);
            if (currentPrimary) {
                await emailRepository.updateEmailAccountById(currentPrimary.id, { isPrimary: false });
            }
        }

        // Create email account config
        const emailAccount = await emailRepository.createEmailAccount({
            storeId,
            email,
            provider,
            smtpHost,
            smtpPort,
            smtpUser,
            smtpPasswordEncrypted: encryptedPassword,
            useTLS,
            isPrimary,
            isVerified: false,
        });

        // Return without password
        return this._maskPassword(emailAccount);
    }

    /**
     * Get all email accounts for a store
     * @param {string} storeId - Store ID
     * @returns {Promise<Array>} All email accounts (masked passwords, primary first)
     */
    async getAllEmailAccounts(storeId) {
        const accounts = await emailRepository.getAllEmailAccounts(storeId);
        return accounts.map(account => this._maskPassword(account));
    }

    /**
     * Get email account by ID
     * @param {string} accountId - Account ID
     * @param {string} storeId - Store ID (for permission check)
     * @returns {Promise<Object>} Email account (masked password)
     */
    async getEmailAccountById(accountId, storeId) {
        const account = await emailRepository.getEmailAccountById(accountId);
        if (!account) {
            throw new ApiError(404, 'Email account not found');
        }
        if (account.storeId !== storeId) {
            throw new ApiError(403, 'Access denied to this email account');
        }
        return this._maskPassword(account);
    }

    /**
     * Set an email account as primary
     * @param {string} accountId - Account ID
     * @param {string} storeId - Store ID (for permission check)
     * @returns {Promise<Object>} Updated email account
     */
    async setPrimaryAccount(accountId, storeId) {
        // Verify account exists and belongs to store
        const account = await emailRepository.getEmailAccountById(accountId);
        if (!account) {
            throw new ApiError(404, 'Email account not found');
        }
        if (account.storeId !== storeId) {
            throw new ApiError(403, 'Access denied to this email account');
        }

        const updatedAccount = await emailRepository.setPrimaryAccount(accountId, storeId);
        return this._maskPassword(updatedAccount);
    }

    /**
     * Delete an email account
     * @param {string} accountId - Account ID
     * @param {string} storeId - Store ID (for permission check)
     * @returns {Promise<Object>} Deletion result
     */
    async deleteEmailAccountById(accountId, storeId) {
        // Verify account exists and belongs to store
        const account = await emailRepository.getEmailAccountById(accountId);
        if (!account) {
            throw new ApiError(404, 'Email account not found');
        }
        if (account.storeId !== storeId) {
            throw new ApiError(403, 'Access denied to this email account');
        }

        // Prevent deleting the only account
        const accountCount = await emailRepository.countEmailAccounts(storeId);
        if (accountCount <= 1) {
            throw new ApiError(400, 'Cannot delete the only email account. Add another account first.');
        }

        // If deleting primary account, promote another one
        if (account.isPrimary) {
            const allAccounts = await emailRepository.getAllEmailAccounts(storeId);
            const nextAccount = allAccounts.find(acc => acc.id !== accountId);
            if (nextAccount) {
                await emailRepository.updateEmailAccountById(nextAccount.id, { isPrimary: true });
            }
        }

        await emailRepository.deleteEmailAccountById(accountId);
        return { success: true, message: 'Email account deleted successfully' };
    }

    /**
     * Update email account configuration by ID
     * @param {string} accountId - Account ID
     * @param {string} storeId - Store ID (for permission check)
     * @param {Object} updates - Update data
     * @returns {Promise<Object>} Updated email account
     */
    async updateEmailAccountById(accountId, storeId, updates) {
        // Verify account exists and belongs to store
        const account = await emailRepository.getEmailAccountById(accountId);
        if (!account) {
            throw new ApiError(404, 'Email account not found');
        }
        if (account.storeId !== storeId) {
            throw new ApiError(403, 'Access denied to this email account');
        }

        const updateData = { ...updates };

        // Encrypt password if provided
        if (updates.smtpPassword) {
            updateData.smtpPasswordEncrypted = encryptSMTPPassword(updates.smtpPassword);
            delete updateData.smtpPassword;
        }

        // Don't allow changing isPrimary through this endpoint (use setPrimaryAccount instead)
        delete updateData.isPrimary;

        const updatedAccount = await emailRepository.updateEmailAccountById(accountId, updateData);
        return this._maskPassword(updatedAccount);
    }

    /**
     * Update email account configuration (DEPRECATED - backward compatibility)
     * @param {string} storeId - Store ID
     * @param {Object} updates - Update data
     * @returns {Promise<Object>} Updated email account
     */
    async updateEmailAccount(storeId, updates) {
        const existingAccount = await emailRepository.getPrimaryEmailAccount(storeId);
        if (!existingAccount) {
            throw new ApiError(404, 'Email account not found for this store');
        }

        const updateData = { ...updates };

        // Encrypt password if provided
        if (updates.smtpPassword) {
            updateData.smtpPasswordEncrypted = encryptSMTPPassword(updates.smtpPassword);
            delete updateData.smtpPassword;
        }

        const updatedAccount = await emailRepository.updateEmailAccount(storeId, updateData);
        return this._maskPassword(updatedAccount);
    }

    /**
     * Get email account for a store (DEPRECATED - returns primary account for backward compatibility)
     * @param {string} storeId - Store ID
     * @returns {Promise<Object|null>} Email account (masked password)
     */
    async getEmailAccount(storeId) {
        const emailAccount = await emailRepository.getPrimaryEmailAccount(storeId);
        if (!emailAccount) {
            return null;
        }
        return this._maskPassword(emailAccount);
    }

    /**
     * Delete email account (DEPRECATED - backward compatibility)
     * @param {string} storeId - Store ID
     * @returns {Promise<Object>} Deleted account
     */
    async deleteEmailAccount(storeId) {
        const existingAccount = await emailRepository.getPrimaryEmailAccount(storeId);
        if (!existingAccount) {
            throw new ApiError(404, 'Email account not found');
        }

        return await emailRepository.deleteEmailAccount(storeId);
    }

    /**
     * Test connection for specific account (OAuth only)
     * @param {string} accountId - Account ID to test (optional)
     * @param {string} storeId - Store ID
     * @returns {Promise<boolean>} Connection success
     */
    async testConnection(accountId, storeId) {
        let emailAccount;

        if (accountId) {
            // Test specific account by ID
            emailAccount = await emailRepository.getEmailAccountById(accountId);
            if (!emailAccount || emailAccount.storeId !== storeId) {
                throw new ApiError(404, 'Email account not found');
            }
        } else {
            // Fallback to primary account
            emailAccount = await emailRepository.getEmailAccountByStoreId(storeId);
            if (!emailAccount) {
                throw new ApiError(404, 'Email account not found');
            }
        }

        // OAuth only - no SMTP support
        if (emailAccount.authMethod !== 'OAUTH') {
            throw new ApiError(400, 'Please reconnect your email via Gmail OAuth');
        }

        const result = await storeGmailOAuthService.testConnection(emailAccount.id);
        if (result.success) {
            return true;
        } else {
            throw new ApiError(500, result.message || 'Gmail connection failed');
        }
    }

    /**
     * Send a test email
     * @param {string} storeId - Store ID
     * @returns {Promise<Object>} Send result
     */
    async sendTestEmail(storeId, userId) {
        let emailAccount = null;
        if (storeId) {
            emailAccount = await emailRepository.getEmailAccountByStoreId(storeId);
        }

        let fromEmail = emailAccount?.email;
        let auth = null;

        if (emailAccount) {
            auth = await storeGmailOAuthService.getAuthenticatedClient(emailAccount.id);
        } else if (userId) {
            // Check onboarding progress
            const progress = await prisma.onboardingProgress.findUnique({ where: { userId } });
            const emailInt = progress?.data?.integrations?.email;
            if (emailInt && emailInt.connected && emailInt.gmailRefreshToken) {
                fromEmail = emailInt.email;
                auth = await storeGmailOAuthService.getAuthenticatedClientFromTokens({
                    refreshToken: emailInt.gmailRefreshToken,
                    accessToken: emailInt.gmailAccessToken,
                    expiryDate: emailInt.gmailTokenExpiry
                });
            }
        }

        if (!auth || !fromEmail) {
            throw new ApiError(404, 'Email connection not found. Please connect your Gmail account first.');
        }

        const emailData = {
            to: [fromEmail], // Send to self
            subject: '🚀 Boom! Your Pharmacy Just Got Superpowers ⚡️',
            html: `
                <!DOCTYPE html>
                <html>
                    <head>
                        <meta charset="utf-8">
                        <style>
                            @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;700&display=swap');
                        </style>
                    </head>
                    <body style="margin: 0; padding: 0; background-color: #f4f7f9; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
                        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f4f7f9; padding: 40px 20px;">
                            <tr>
                                <td align="center">
                                    <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 24px; overflow: hidden; box-shadow: 0 20px 40px rgba(0,0,0,0.05); border: 1px solid #eef2f6;">
                                        <!-- Header with Gradient -->
                                        <tr>
                                            <td style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 60px 40px; text-align: center;">
                                                <div style="background: rgba(255,255,255,0.2); width: 80px; height: 80px; border-radius: 20px; margin: 0 auto 24px; display: inline-block; line-height: 80px;">
                                                    <span style="font-size: 40px;">🚀</span>
                                                </div>
                                                <h1 style="color: #ffffff; margin: 0; font-size: 32px; font-weight: 800; letter-spacing: -1px; line-height: 1.2;">
                                                    Connection established.<br/>Power levels: Optimal.
                                                </h1>
                                            </td>
                                        </tr>

                                        <!-- Content Section -->
                                        <tr>
                                            <td style="padding: 40px 50px;">
                                                <h2 style="color: #1e293b; font-size: 24px; font-weight: 700; margin: 0 0 20px 0;">Hello there! 👋</h2>
                                                <p style="color: #475569; font-size: 16px; line-height: 1.7; margin: 0 0 24px 0;">
                                                    This isn't just another boring technical test. It's the sound of your pharmacy breaking the "efficiency barrier." 
                                                    By connecting your Gmail, you've just given your business a voice.
                                                </p>

                                                <!-- Features Card -->
                                                <div style="background-color: #f8fafc; border-radius: 20px; padding: 30px; margin-bottom: 30px; border: 1px solid #e2e8f0;">
                                                    <h3 style="color: #0f172a; font-size: 14px; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 20px 0; font-weight: 800;">Your store can now:</h3>
                                                    <table width="100%" border="0" cellspacing="0" cellpadding="0">
                                                        <tr>
                                                            <td width="32" style="padding-bottom: 12px; vertical-align: top;"><span style="font-size: 18px;">📦</span></td>
                                                            <td style="padding-bottom: 12px; color: #1e293b; font-size: 15px;"><strong>Blast out</strong> Purchase Orders to vendors in seconds.</td>
                                                        </tr>
                                                        <tr>
                                                            <td width="32" style="padding-bottom: 12px; vertical-align: top;"><span style="font-size: 18px;">🧾</span></td>
                                                            <td style="padding-bottom: 12px; color: #1e293b; font-size: 15px;"><strong>Beam</strong> digital invoices directly into patient hands.</td>
                                                        </tr>
                                                        <tr>
                                                            <td width="32" style="padding-bottom: 12px; vertical-align: top;"><span style="font-size: 18px;">📊</span></td>
                                                            <td style="padding-bottom: 12px; color: #1e293b; font-size: 15px;"><strong>Auto-dispatch</strong> daily reports while you sleep.</td>
                                                        </tr>
                                                    </table>
                                                </div>

                                                <!-- Humorous Note -->
                                                <div style="text-align: center; padding: 20px; border-top: 1px dashed #e2e8f0;">
                                                    <p style="color: #64748b; font-size: 14px; font-style: italic; margin: 0;">
                                                        "Fun fact: While you were reading this, our servers did 1,000 digital pushups just to make sure your email gets delivered. They're very ripped now. 💪"
                                                    </p>
                                                </div>
                                            </td>
                                        </tr>

                                        <!-- Signature/Team Note -->
                                        <tr>
                                            <td style="padding: 0 50px 50px;">
                                                <div style="border-radius: 16px; background: #111827; color: #ffffff; padding: 30px; text-align: center;">
                                                    <p style="margin: 0 0 8px 0; font-size: 16px; font-weight: 700;">We're thrilled to have you onboard!</p>
                                                    <p style="margin: 0; color: #94a3b8; font-size: 14px;">The HopeRx Team is dedicated to making your pharmacy life easier, better, and maybe even a little more fun.</p>
                                                    <div style="margin-top: 20px; font-weight: 700; color: #10b981;">Best, <br/>The HopeRx Team</div>
                                                </div>
                                            </td>
                                        </tr>

                                        <!-- Footer -->
                                        <tr>
                                            <td style="background-color: #f8fafc; padding: 30px 50px; text-align: center;">
                                                <p style="margin: 0 0 8px 0; font-size: 12px; color: #94a3b8; font-weight: 600;">
                                                    Sent from <strong>${fromEmail}</strong>
                                                </p>
                                                <p style="margin: 0; font-size: 12px; color: #cbd5e1;">
                                                    &copy; ${new Date().getFullYear()} HopeRx Pharma. Built for the modern pharmacy.
                                                </p>
                                            </td>
                                        </tr>
                                    </table>
                                </td>
                            </tr>
                        </table>
                    </body>
                </html>
            `,
        };

        return await storeGmailOAuthService.sendEmailDirect(auth, fromEmail, emailData);
    }

    /**
     * Send email using store's SMTP configuration
     * @param {string} storeId - Store ID
     * @param {Object} emailData - Email data (to, subject, bodyHtml, cc, bcc, attachments, accountId)
     * @param {string} sentBy - User ID
     * @param {Object} context - Optional context (type, id)
     * @returns {Promise<Object>} Send result
     */
    async sendEmail(storeId, emailData, sentBy, context = {}) {
        const { to, subject, bodyHtml, cc = [], bcc = [], attachments = [], accountId } = emailData;

        logger.info('[EmailService] Sending email request:', {
            storeId, accountId, to, subject,
            hasBody: !!bodyHtml,
            sentBy,
            data: emailData
        });

        // Get email account (specific one or primary)
        let emailAccount;
        if (accountId) {
            emailAccount = await emailRepository.getEmailAccountById(accountId);
            if (!emailAccount || emailAccount.storeId !== storeId) {
                throw new ApiError(404, 'Email account not found or access denied');
            }
        } else {
            emailAccount = await emailRepository.getPrimaryEmailAccount(storeId);

            // Onboarding Fallback: If no store account, check onboarding progress
            if (!emailAccount && !storeId && sentBy) {
                const progress = await prisma.onboardingProgress.findUnique({ where: { userId: sentBy } });
                const emailInt = progress?.data?.integrations?.email;
                if (emailInt && emailInt.connected && emailInt.gmailRefreshToken) {
                    emailAccount = {
                        id: 'onboarding-virtual-account',
                        email: emailInt.email,
                        authMethod: 'OAUTH',
                        isActive: true,
                        gmailRefreshToken: emailInt.gmailRefreshToken,
                        gmailAccessToken: emailInt.gmailAccessToken,
                        gmailTokenExpiry: emailInt.gmailTokenExpiry
                    };
                }
            }

            if (!emailAccount) {
                throw new ApiError(404, 'No email account configured for this store');
            }
        }

        if (!emailAccount.isActive) {
            throw new ApiError(403, 'Email account is inactive');
        }

        // Create log entry with PENDING status
        const logEntry = await emailRepository.createEmailLog({
            emailAccountId: emailAccount.id === 'onboarding-virtual-account' ? null : emailAccount.id,
            to: Array.isArray(to) ? to : [to],
            cc: Array.isArray(cc) ? cc : (cc ? [cc] : []),
            bcc: Array.isArray(bcc) ? bcc : (bcc ? [bcc] : []),
            subject,
            bodyHtml,
            attachments: attachments.length > 0 ? attachments : null,
            status: 'PENDING',
            sentBy,
            contextType: context.type || null,
            contextId: context.id || null,
        });

        try {
            // OAuth-only - no SMTP fallback (Render blocks SMTP)
            if (emailAccount.authMethod !== 'OAUTH') {
                throw new ApiError(400, 'Email account not connected via OAuth. Please connect your Gmail account.');
            }

            // Send via Gmail API (OAuth)
            logger.info(`Sending email via Gmail OAuth for account ${emailAccount.id}`);

            let auth;
            if (emailAccount.id === 'onboarding-virtual-account') {
                auth = await storeGmailOAuthService.getAuthenticatedClientFromTokens({
                    refreshToken: emailAccount.gmailRefreshToken,
                    accessToken: emailAccount.gmailAccessToken,
                    expiryDate: emailAccount.gmailTokenExpiry
                });
            } else {
                auth = await storeGmailOAuthService.getAuthenticatedClient(emailAccount.id);
            }

            if (!auth) throw new ApiError(401, 'Gmail authentication failed. Please reconnect.');

            const result = await storeGmailOAuthService.sendEmailDirect(auth, emailAccount.email, {
                to,
                subject,
                html: bodyHtml,
                cc,
                bcc
            });

            // Update log entry to SENT
            await prisma.emailLog.update({
                where: { id: logEntry.id },
                data: { status: 'SENT' },
            });

            return {
                success: true,
                messageId: result.messageId,
                logId: logEntry.id,
                sentFrom: emailAccount.email,
                method: 'gmail_api'
            };
        } catch (error) {
            // Update log entry to FAILED
            await prisma.emailLog.update({
                where: { id: logEntry.id },
                data: {
                    status: 'FAILED',
                    errorMessage: error.message,
                },
            });

            throw new ApiError(500, `Failed to send email: ${error.message}`);
        }
    }

    /**
     * Get email logs for a store
     * @param {string} storeId - Store ID
     * @param {Object} filters - Filter options
     * @returns {Promise<Array>} Email logs
     */
    async getEmailLogs(storeId, filters = {}) {
        return await emailRepository.getEmailLogs(storeId, filters);
    }

    /**
     * Retry a failed email
     * @param {string} logId - Log ID
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Send result
     */
    async retryFailedEmail(logId, userId) {
        const log = await emailRepository.getEmailLogById(logId);
        if (!log) {
            throw new ApiError(404, 'Email log not found');
        }

        if (log.status !== 'FAILED') {
            throw new ApiError(400, 'Only failed emails can be retried');
        }

        const emailData = {
            to: log.to,
            cc: log.cc,
            bcc: log.bcc,
            subject: log.subject,
            bodyHtml: log.bodyHtml,
            attachments: log.attachments || [],
        };

        const context = {
            type: log.contextType,
            id: log.contextId,
        };

        return await this.sendEmail(log.emailAccount.storeId, emailData, userId, context);
    }

    /**
     * Create Nodemailer transporter
     * @private
     */
    _createTransporter(emailAccount, decryptedPassword) {
        return nodemailer.createTransport({
            host: emailAccount.smtpHost,
            port: emailAccount.smtpPort,
            secure: emailAccount.useTLS && emailAccount.smtpPort === 465,
            auth: {
                user: emailAccount.smtpUser,
                pass: decryptedPassword,
            },
            tls: {
                rejectUnauthorized: emailAccount.useTLS,
            },
        });
    }

    /**
     * Mask password in email account object
     * @private
     */
    _maskPassword(emailAccount) {
        if (!emailAccount) return null;

        const masked = { ...emailAccount };
        if (masked.smtpPasswordEncrypted) {
            masked.smtpPasswordEncrypted = '********';
        }
        return masked;
    }
}

module.exports = new EmailService();
