const bcrypt = require('bcrypt');
const crypto = require('crypto');
const userRepository = require('../../repositories/userRepository');
const { generateTokens, verifyRefreshToken } = require('./tokenService');
const ApiError = require('../../utils/ApiError');
const { MESSAGES } = require('../../constants');
const logger = require('../../config/logger');
const eventBus = require('../../events/eventBus');
const { AUTH_EVENTS } = require('../../events/eventTypes');
const accessLogService = require('../audit/accessLogService');
const magicLinkService = require('./magicLinkService');

/**
 * Authentication Service - Business logic for authentication
 */
class AuthService {
    /**
     * Register a new user
     */
    async signup(userData) {
        const { email, password, firstName, role } = userData;
        const lastName = userData.lastName || '';

        // Normalize email to lowercase for case-insensitive comparison
        const normalizedEmail = email.toLowerCase().trim();

        // Enforce real phoneNumber - placeholder generation removed as frontend now collects it
        const phoneNumber = userData.phoneNumber;
        if (!phoneNumber) {
            throw ApiError.badRequest('Phone number is required');
        }

        // Check if user already exists
        const existingUser = await userRepository.existsByEmailOrPhone(normalizedEmail, phoneNumber);
        if (existingUser) {
            throw ApiError.conflict(MESSAGES.AUTH.USER_EXISTS);
        }

        // Check if this is the first user in the system
        const allUsers = await userRepository.findAll();
        const isFirstUser = allUsers.length === 0;

        // Hash password
        const passwordHash = await bcrypt.hash(password, 10);

        // Determine user role:
        // - If role is explicitly provided (e.g., when admin adds staff), use that
        // - Otherwise, default to ADMIN (new signups from /signup should be store owners)
        // - PHARMACIST, TECHNICIAN, CASHIER roles are only assigned when admin adds staff members
        const userRole = role || 'ADMIN';

        // Create user
        const user = await userRepository.create({
            email: normalizedEmail,
            phoneNumber,
            passwordHash,
            firstName,
            lastName,
            role: userRole,
        });

        // SEND VERIFICATION EMAIL: Essential for premium apps
        try {
            await magicLinkService.sendMagicLink(normalizedEmail, 'signup');
            logger.info(`Verification magic link sent to ${normalizedEmail} for new password account`);
        } catch (emailError) {
            // We log the error but don't fail the signup because the user is already created
            // They can requested another link from the login page later
            logger.error(`Failed to send verification email to ${normalizedEmail}:`, emailError);
        }

        // Generate tokens
        const tokens = generateTokens(user.id, user.role);

        logger.info(`New user registered: ${user.email} (role: ${user.role}, firstUser: ${isFirstUser})`);

        // Return clean user object
        return {
            user: JSON.parse(JSON.stringify(user)),
            ...tokens,
        };
    }

    /**
     * Login user
     * @param {string} email
     * @param {string} password
     * @param {object} loginContext - Optional context (userAgent, ipAddress)
     */
    async login(email, password, loginContext = {}) {
        // Normalize email to lowercase for case-insensitive comparison
        const normalizedEmail = email.toLowerCase().trim();

        // Find user by email
        const user = await userRepository.findByEmail(normalizedEmail);

        if (!user) {
            throw ApiError.notFound('Account not found. Please sign up first.');
        }

        // Check if user is active
        if (!user.isActive) {
            throw ApiError.forbidden('Account is inactive. Please contact support.');
        }

        // Enforce email verification for premium security
        if (!user.isEmailVerified) {
            throw ApiError.forbidden('Please verify your email address before logging in. Check your inbox for the verification link.');
        }

        // Verify password
        const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

        if (!isPasswordValid) {
            // Log failed attempt
            await accessLogService.logAccess({
                userId: user.id,
                eventType: 'login_failure',
                ipAddress: loginContext.ipAddress || '127.0.0.1',
                userAgent: loginContext.userAgent,
                loginMethod: 'Password'
            });

            throw ApiError.unauthorized(MESSAGES.AUTH.INVALID_CREDENTIALS);
        }

        // Generate tokens
        const tokens = generateTokens(user.id, user.role);

        // Fetch user permissions
        const permissionService = require('../permissionService');
        const permissions = await permissionService.getUserPermissions(user.id);

        // Get user's primary store for alert
        const primaryStore = user.storeUsers?.find(su => su.isPrimary);
        const storeId = primaryStore?.store?.id || user.storeUsers?.[0]?.store?.id;

        // Emit login event for alerts (only if user has a store)
        if (storeId) {
            eventBus.emitEvent(AUTH_EVENTS.NEW_DEVICE_LOGIN, {
                storeId,
                entityType: 'user',
                entityId: user.id,
                email: user.email,
                userName: `${user.firstName} ${user.lastName}`,
                deviceInfo: loginContext.userAgent || 'Unknown device',
                ipAddress: loginContext.ipAddress || 'Unknown',
                timestamp: new Date(),
            });
        }

        // NOTE: Access logging for successful login is handled in authController
        // to avoid duplicate entries

        logger.info(`User logged in: ${user.email}`);

        // Remove password from response
        const { passwordHash, pinHash, ...userWithoutPassword } = user;

        return {
            user: userWithoutPassword,
            permissions, // Include permissions array
            ...tokens,
        };
    }

    /**
     * Refresh access token
     */
    async refreshToken(refreshToken) {
        if (!refreshToken) {
            logger.warn('Refresh token missing in request');
            throw ApiError.unauthorized('Refresh token is required');
        }

        try {
            // Verify refresh token
            const decoded = verifyRefreshToken(refreshToken);
            logger.info(`Refresh token verified for user: ${decoded.userId}`);

            // Get user
            const user = await userRepository.findById(decoded.userId);

            if (!user) {
                logger.warn(`Refresh token used for non-existent user: ${decoded.userId}`);
                throw ApiError.unauthorized('User not found');
            }

            if (!user.isActive) {
                logger.warn(`Refresh token used for inactive user: ${user.email}`);
                throw ApiError.forbidden('Account is inactive. Please contact support.');
            }

            // Generate new tokens
            const tokens = generateTokens(user.id, user.role);
            logger.info(`New tokens generated for user: ${user.email}`);

            return tokens;
        } catch (error) {
            // Distinguish between different error types
            if (error.name === 'TokenExpiredError') {
                logger.warn('Refresh token expired');
                throw ApiError.unauthorized('Refresh token has expired. Please login again.');
            } else if (error.name === 'JsonWebTokenError') {
                logger.warn('Invalid refresh token');
                throw ApiError.unauthorized('Invalid refresh token. Please login again.');
            } else if (error instanceof ApiError) {
                // Re-throw ApiErrors as-is
                throw error;
            } else {
                logger.error('Unexpected error during token refresh:', error);
                throw ApiError.unauthorized(MESSAGES.AUTH.TOKEN_INVALID);
            }
        }
    }

    /**
     * Get user profile
     */
    async getProfile(userId) {
        const user = await userRepository.getUserWithStores(userId);

        if (!user) {
            throw ApiError.notFound('User not found');
        }

        // Remove sensitive data
        const { passwordHash, approvalPin, ...userProfile } = user;

        return userProfile;
    }
}

module.exports = new AuthService();
