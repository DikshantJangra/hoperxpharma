const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const prisma = require('../../db/prisma');
const emailService = require('../emailService');
const logger = require('../../config/logger');
const ApiError = require('../../utils/ApiError');

const RESET_TOKEN_EXPIRY = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_WINDOW = 60 * 1000; // 60 seconds between requests
const MAX_RESETS_PER_PERIOD = 3; // Maximum 3 resets
const RESET_PERIOD_WINDOW = 4 * 60 * 60 * 1000; // 4 hours

/**
 * Password Reset Service
 * Handles secure password reset via email with one-time tokens
 */
class PasswordResetService {
    /**
     * Generate a secure reset token
     * @returns {string} Secure random token
     */
    generateToken() {
        return crypto.randomBytes(32).toString('hex');
    }

    /**
     * Send password reset email
     * @param {string} email - User's email address
     * @returns {Promise<{success: boolean, message: string}>}
     */
    async sendPasswordResetEmail(email) {
        const normalizedEmail = email.toLowerCase().trim();

        // Rate limiting: Check if a recent reset was sent (60 seconds)
        const recentReset = await prisma.passwordReset.findFirst({
            where: {
                email: normalizedEmail,
                createdAt: {
                    gte: new Date(Date.now() - RATE_LIMIT_WINDOW)
                }
            },
            orderBy: { createdAt: 'desc' }
        });

        if (recentReset) {
            const timeLeft = Math.ceil((RATE_LIMIT_WINDOW - (Date.now() - recentReset.createdAt.getTime())) / 1000);
            throw ApiError.tooManyRequests(
                `Please wait ${timeLeft} seconds before requesting another reset link`
            );
        }

        // Check 4-hour limit: Maximum 3 reset requests per 4 hours
        // This check happens BEFORE user existence check to prevent email enumeration
        const resetsInPeriod = await prisma.passwordReset.count({
            where: {
                email: normalizedEmail,
                createdAt: {
                    gte: new Date(Date.now() - RESET_PERIOD_WINDOW)
                }
            }
        });

        if (resetsInPeriod >= MAX_RESETS_PER_PERIOD) {
            const oldestReset = await prisma.passwordReset.findFirst({
                where: {
                    email: normalizedEmail,
                    createdAt: {
                        gte: new Date(Date.now() - RESET_PERIOD_WINDOW)
                    }
                },
                orderBy: { createdAt: 'asc' }
            });

            if (oldestReset) {
                const timeUntilReset = Math.ceil((RESET_PERIOD_WINDOW - (Date.now() - oldestReset.createdAt.getTime())) / 1000 / 60);
                throw ApiError.tooManyRequests(
                    `You have reached the maximum of ${MAX_RESETS_PER_PERIOD} password reset requests. Please try again in ${timeUntilReset} minutes.`
                );
            }
        }

        // Check if user exists
        const user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
            select: { id: true, firstName: true, email: true }
        });

        // Generate token and expiry (always, even for non-existent users)
        const token = this.generateToken();
        const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRY);

        // Store reset token (for rate limiting tracking, even if user doesn't exist)
        await prisma.passwordReset.create({
            data: {
                email: normalizedEmail,
                token,
                expiresAt,
                used: false
            }
        });

        // For security, always return success even if user doesn't exist
        // This prevents email enumeration attacks
        if (!user) {
            logger.info(`Password reset requested for non-existent email: ${normalizedEmail} (${resetsInPeriod + 1}/${MAX_RESETS_PER_PERIOD} in 4 hours)`);
            return {
                success: true,
                message: 'If an account exists for this email, a reset link has been sent.'
            };
        }

        // Create reset URL - supports both direct reset and magic link login
        const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;

        // Send email (only for existing users)
        try {
            await emailService.sendPasswordResetEmail(normalizedEmail, resetUrl, user.firstName);

            logger.info(`Password reset email sent to ${normalizedEmail} (${resetsInPeriod + 1}/${MAX_RESETS_PER_PERIOD} in 4 hours)`);

            return {
                success: true,
                message: 'If an account exists for this email, a reset link has been sent.'
            };
        } catch (error) {
            logger.error('Failed to send password reset email:', error);
            
            // Clean up the reset token if email fails
            await prisma.passwordReset.delete({
                where: { token }
            }).catch(err => logger.error('Failed to clean up reset token:', err));

            throw ApiError.serviceUnavailable('Failed to send reset email. Please try again later.');
        }
    }

    /**
     * Verify reset token and return user info
     * @param {string} token - Reset token
     * @returns {Promise<{email: string, firstName: string}>}
     */
    async verifyResetToken(token) {
        const resetRecord = await prisma.passwordReset.findUnique({
            where: { token }
        });

        if (!resetRecord) {
            throw ApiError.badRequest('Invalid or expired reset link');
        }

        if (resetRecord.used) {
            throw ApiError.badRequest('This reset link has already been used');
        }

        if (new Date() > resetRecord.expiresAt) {
            throw ApiError.badRequest('This reset link has expired. Please request a new one.');
        }

        // Get user info
        const user = await prisma.user.findUnique({
            where: { email: resetRecord.email },
            select: { email: true, firstName: true }
        });

        if (!user) {
            throw ApiError.notFound('User account not found');
        }

        return {
            email: user.email,
            firstName: user.firstName
        };
    }

    /**
     * Reset password using token
     * @param {string} token - Reset token
     * @param {string} newPassword - New password
     * @returns {Promise<{success: boolean, message: string}>}
     */
    async resetPassword(token, newPassword) {
        // Verify token first
        const resetRecord = await prisma.passwordReset.findUnique({
            where: { token }
        });

        if (!resetRecord) {
            throw ApiError.badRequest('Invalid or expired reset link');
        }

        if (resetRecord.used) {
            throw ApiError.badRequest('This reset link has already been used');
        }

        if (new Date() > resetRecord.expiresAt) {
            throw ApiError.badRequest('This reset link has expired. Please request a new one.');
        }

        // Hash new password
        const passwordHash = await bcrypt.hash(newPassword, 12);

        // Update password and mark token as used in a transaction
        await prisma.$transaction([
            prisma.user.update({
                where: { email: resetRecord.email },
                data: { passwordHash }
            }),
            prisma.passwordReset.update({
                where: { token },
                data: { used: true }
            })
        ]);

        logger.info(`Password successfully reset for ${resetRecord.email}`);

        return {
            success: true,
            message: 'Password reset successful. You can now log in with your new password.'
        };
    }

    /**
     * Use reset token as magic link for direct login
     * @param {string} token - Reset token
     * @returns {Promise<{user: object, tokens: object}>}
     */
    async loginWithResetToken(token) {
        // Verify token
        const resetRecord = await prisma.passwordReset.findUnique({
            where: { token }
        });

        if (!resetRecord) {
            throw ApiError.badRequest('Invalid or expired reset link');
        }

        if (resetRecord.used) {
            throw ApiError.badRequest('This reset link has already been used');
        }

        if (new Date() > resetRecord.expiresAt) {
            throw ApiError.badRequest('This reset link has expired. Please request a new one.');
        }

        // Get user
        const user = await prisma.user.findUnique({
            where: { email: resetRecord.email },
            include: {
                userRoles: {
                    include: {
                        role: true
                    }
                }
            }
        });

        if (!user) {
            throw ApiError.notFound('User account not found');
        }

        if (!user.isActive) {
            throw ApiError.forbidden('Account is deactivated');
        }

        // Mark token as used
        await prisma.passwordReset.update({
            where: { token },
            data: { used: true }
        });

        // Generate auth tokens
        const { generateTokens } = require('./tokenService');
        const role = user.userRoles[0]?.role?.name || 'USER';
        const tokens = generateTokens(user.id, role);

        // Update last login
        await prisma.user.update({
            where: { id: user.id },
            data: { lastLoginAt: new Date() }
        });

        logger.info(`User logged in via reset token: ${user.email}`);

        return {
            user: {
                id: user.id,
                email: user.email,
                firstName: user.firstName,
                lastName: user.lastName,
                role
            },
            tokens
        };
    }

    /**
     * Clean up expired reset tokens (run periodically)
     */
    async cleanupExpiredTokens() {
        const result = await prisma.passwordReset.deleteMany({
            where: {
                expiresAt: {
                    lt: new Date()
                }
            }
        });

        logger.info(`Cleaned up ${result.count} expired password reset tokens`);
        return result.count;
    }
}

module.exports = new PasswordResetService();
