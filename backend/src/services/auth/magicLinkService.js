const crypto = require('crypto');
const prisma = require('../../db/prisma');
const emailService = require('../emailService');
const logger = require('../../config/logger');
const ApiError = require('../../utils/ApiError');
const userRepository = require('../../repositories/userRepository');

const MAGIC_LINK_EXPIRY = 15 * 60 * 1000; // 15 minutes in milliseconds
const RATE_LIMIT_WINDOW = 60 * 1000; // 60 seconds

/**
 * Magic Link Service
 * Handles passwordless authentication via email
 */
class MagicLinkService {
    /**
     * Generate a secure magic link token
     * @returns {string} Secure random token
     */
    generateToken() {
        return crypto.randomBytes(32).toString('hex');
    }

    /**
     * Send magic link to email
     * Handles both signup (new users) and login (existing users) transparently
     * @param {string} email - User's email address
     * @param {string} mode - 'login' or 'signup'
     * @returns {Promise<{success: boolean, message: string}>}
     */
    async sendMagicLink(email, mode = 'login') {
        const normalizedEmail = email.toLowerCase().trim();

        // STRICT LOGIN ENFORCEMENT: Check if user exists before sending login link
        const existingUser = await prisma.user.findUnique({
            where: { email: normalizedEmail },
            select: { id: true, firstName: true, isEmailVerified: true }
        });

        if (mode === 'login' && !existingUser) {
            throw ApiError.notFound('Account not found. Please sign up first.');
        }

        // Allow 'signup' mode (verification resend) only if user doesn't exist OR is not verified
        if (mode === 'signup' && existingUser && existingUser.isEmailVerified) {
            throw ApiError.conflict('An account already exists with this email. Please sign in instead.');
        }

        // Rate limiting: Check if a recent magic link was sent
        const recentLink = await prisma.magicLink.findFirst({
            where: {
                email: normalizedEmail,
                createdAt: {
                    gte: new Date(Date.now() - RATE_LIMIT_WINDOW)
                }
            },
            orderBy: { createdAt: 'desc' }
        });

        if (recentLink) {
            const timeLeft = Math.ceil((RATE_LIMIT_WINDOW - (Date.now() - recentLink.createdAt.getTime())) / 1000);
            throw ApiError.tooManyRequests(
                `Please wait ${timeLeft} seconds before requesting another magic link`
            );
        }

        // Generate token and expiry
        const token = this.generateToken();
        const expiresAt = new Date(Date.now() + MAGIC_LINK_EXPIRY);

        // Store magic link
        await prisma.magicLink.create({
            data: {
                email: normalizedEmail,
                token,
                expiresAt,
                used: false
            }
        });

        // Create magic link URL
        const magicLinkUrl = `${process.env.FRONTEND_URL}/verify-magic-link?token=${token}`;

        // Determine email mode based on whether user exists
        const isNewUser = !existingUser;
        const emailMode = isNewUser ? 'signup' : 'login';

        // Send email using existing email service (handles OAuth, templates, and transport)
        try {
            await emailService.sendMagicLinkEmail(normalizedEmail, magicLinkUrl, emailMode);

            logger.info(`Magic link sent to ${normalizedEmail}`);

            return {
                success: true,
                message: 'Magic link sent successfully',
                isNewUser
            };
        } catch (error) {
            logger.error('Failed to send magic link email:', error);
            // Clean up the magic link if email fails
            await prisma.magicLink.delete({
                where: { token }
            }).catch(() => { }); // Ignore cleanup errors

            throw ApiError.internal('Failed to send magic link. Please check your email configuration.');
        }
    }

    /**
     * Verify magic link token and authenticate user
     * Creates new user if doesn't exist (signup flow)
     * @param {string} token - Magic link token
     * @param {Object} requestInfo - Request context (ipAddress, userAgent)
     * @returns {Promise<{user: Object, accessToken: string, refreshToken: string, isNewUser: boolean}>}
     */
    async verifyMagicLink(token, requestInfo = {}) {
        // Find the magic link
        const magicLink = await prisma.magicLink.findUnique({
            where: { token }
        });

        // Validate magic link
        if (!magicLink) {
            throw ApiError.badRequest('Invalid magic link');
        }

        if (magicLink.used) {
            throw ApiError.badRequest('This magic link has already been used');
        }

        if (new Date() > magicLink.expiresAt) {
            throw ApiError.badRequest('This magic link has expired');
        }

        // Mark as used
        await prisma.magicLink.update({
            where: { token },
            data: { used: true }
        });

        const email = magicLink.email;
        let user = await prisma.user.findUnique({
            where: { email },
            include: {
                storeUsers: {
                    include: {
                        store: true
                    }
                }
            }
        });

        let isNewUser = false;

        // Create user if doesn't exist (signup flow)
        if (!user) {
            isNewUser = true;

            // Extract name from email for initial setup
            const emailLocalPart = email.split('@')[0];
            const nameParts = emailLocalPart.split(/[._-]/);
            const firstName = nameParts[0].charAt(0).toUpperCase() + nameParts[0].slice(1);
            const lastName = nameParts.length > 1
                ? nameParts[nameParts.length - 1].charAt(0).toUpperCase() + nameParts[nameParts.length - 1].slice(1)
                : firstName;

            const employeeId = await userRepository.generateNextEmployeeId();

            user = await prisma.user.create({
                data: {
                    email,
                    phoneNumber: `ML-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
                    passwordHash: '',
                    firstName,
                    lastName,
                    employeeId,
                    isActive: true,
                    isEmailVerified: false
                },
                include: {
                    storeUsers: {
                        include: {
                            store: true
                        }
                    },
                    userRoles: {
                        include: {
                            role: true,
                        },
                    },
                }
            });

            // Create initial RBAC role assignment
            const roleRecord = await prisma.role.findFirst({
                where: { name: 'PHARMACIST', builtIn: true }
            });
            if (roleRecord) {
                await prisma.userRoleAssignment.create({
                    data: {
                        userId: user.id,
                        roleId: roleRecord.id,
                        storeId: null
                    }
                });
            }

            logger.info(`New user created via magic link: ${email}`);
        }

        // AUTO-VERIFICATION: Mark email as verified when magic link is used
        await prisma.user.update({
            where: { id: user.id },
            data: { isEmailVerified: true }
        });
        logger.info(`Email verified for user: ${email} (via magic link)`);

        // Update last login
        await prisma.user.update({
            where: { id: user.id },
            data: { lastLoginAt: new Date() }
        });

        // Generate auth tokens (dual-read)
        const { deriveEffectiveRole } = require('../../utils/rbac-utils');
        const effectiveRole = deriveEffectiveRole(user);
        const { generateTokens } = require('./tokenService');
        const tokens = generateTokens(user.id, effectiveRole);

        // Log successful magic link authentication
        const accessLogService = require('../audit/accessLogService');
        await accessLogService.logAccess({
            userId: user.id,
            eventType: 'login_success',
            ipAddress: requestInfo.ipAddress || '0.0.0.0',
            userAgent: requestInfo.userAgent || null,
            deviceInfo: requestInfo.userAgent || null,
            loginMethod: 'magic_link' // Track authentication method
        }).catch(err => {
            // Don't fail authentication if logging fails
            logger.error('Failed to log magic link access:', err);
        });

        // Clean up user object (remove sensitive data)
        const { passwordHash, pinHash, ...safeUser } = user;

        logger.info(`User authenticated via magic link: ${email}`);

        return {
            user: safeUser,
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            isNewUser
        };
    }

    /**
     * Clean up expired magic links
     * Should be run periodically (e.g., via cron job)
     */
    async cleanupExpiredLinks() {
        const result = await prisma.magicLink.deleteMany({
            where: {
                OR: [
                    { expiresAt: { lt: new Date() } },
                    {
                        used: true,
                        createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } // 24 hours old
                    }
                ]
            }
        });

        logger.info(`Cleaned up ${result.count} expired magic links`);
        return result.count;
    }
}

module.exports = new MagicLinkService();
