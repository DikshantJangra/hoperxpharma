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
const { deriveEffectiveRole } = require('../../utils/rbac-utils');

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

        // Generate placeholder phone number for now (will be updated during onboarding)
        const phoneNumber = `TEMP-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

        // Check if user already exists
        const existingUser = await userRepository.existsByEmailOrPhone(normalizedEmail, phoneNumber);
        if (existingUser) {
            throw ApiError.conflict(MESSAGES.AUTH.USER_EXISTS);
        }

        // Check if this is the first user in the system
        const isFirstUser = (await userRepository.countActive()) === 0;

        // Generate robust sequential employee ID
        const employeeId = await userRepository.generateNextEmployeeId();

        // Hash password
        const passwordHash = await bcrypt.hash(password, 10);

        // SEND VERIFICATION EMAIL FIRST: Check if email is valid before creating user
        try {
            await magicLinkService.sendMagicLink(normalizedEmail, 'signup');
            logger.info(`Verification magic link sent to ${normalizedEmail} for new password account`);
        } catch (emailError) {
            logger.error(`Failed to send verification email to ${normalizedEmail}:`, emailError);
            throw ApiError.badRequest('Failed to send verification email. Please check your email address and try again.');
        }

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
            employeeId,
        });

        // Create initial RBAC role assignment (for future transition)
        try {
            const prisma = require('../../db/prisma');
            const roleRecord = await prisma.role.findFirst({
                where: { name: userRole, builtIn: true }
            });
            if (roleRecord) {
                await prisma.userRoleAssignment.create({
                    data: {
                        userId: user.id,
                        roleId: roleRecord.id,
                        storeId: null // Global assignment for owner
                    }
                });
            }
        } catch (rbacError) {
            logger.error(`Failed to create RBAC assignment during signup: ${rbacError.message}`);
        }

        // Generate tokens (dual-read)
        // We use the determined userRole directly here because deriveEffectiveRole
        // depends on the database relationship being populated, which the raw 'user' object might not have yet
        const effectiveRole = userRole;
        const tokens = generateTokens(user.id, effectiveRole);

        logger.info(`New user registered: ${user.email} (role: ${effectiveRole}, employeeId: ${user.employeeId}, firstUser: ${isFirstUser})`);

        // Return clean user object with role (never expose sensitive hashes)
        const { passwordHash: _passwordHash, pinHash: _pinHash, approvalPin: _approvalPin, ...userWithoutSecrets } = JSON.parse(JSON.stringify(user));
        return {
            user: {
                ...userWithoutSecrets,
                role: effectiveRole
            },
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

        // Generate tokens (dual-read)
        const effectiveRole = deriveEffectiveRole(user);
        const tokens = generateTokens(user.id, effectiveRole);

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
            user: {
                ...userWithoutPassword,
                role: effectiveRole
            },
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

            // Generate new tokens (dual-read)
            const effectiveRole = deriveEffectiveRole(user);
            const tokens = generateTokens(user.id, effectiveRole);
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
     * Instant Demo Login - creates an isolated verified demo user + demo store with seeded data
     * No email verification or onboarding wizard required.
     */
    async demoLogin() {
        const prisma = require('../../db/prisma');
        const demoDataService = require('../onboarding/demoDataService');
        const permissionService = require('../permissionService');

        const uniqueSuffix = crypto.randomBytes(6).toString('hex');
        const demoEmail = `demo-${uniqueSuffix}@demo.hoperx.local`;
        const demoPhone = `9${Math.floor(100000000 + Math.random() * 899999999)}`;
        const passwordHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
        const employeeId = await userRepository.generateNextEmployeeId();

        const user = await prisma.user.create({
            data: {
                email: demoEmail,
                phoneNumber: demoPhone,
                passwordHash,
                firstName: 'Demo',
                lastName: 'Pharmacist',
                role: 'ADMIN',
                isActive: true,
                isEmailVerified: true,
                employeeId,
            },
        });

        // Create seeded demo store (without activating any subscription)
        const store = await demoDataService.createDemoStore(user.id, 'Retail Pharmacy');

        // Mark onboarding complete so user goes straight to dashboard
        await prisma.onboardingProgress.create({
            data: {
                userId: user.id,
                currentStep: 10,
                completedSteps: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
                data: { mode: 'DEMO', businessType: 'Retail Pharmacy' },
                isComplete: true,
                mode: 'DEMO',
            },
        });

        // Assign built-in ADMIN RBAC role if available
        try {
            const roleRecord = await prisma.role.findFirst({
                where: { name: 'ADMIN', builtIn: true },
            });
            if (roleRecord) {
                await prisma.userRoleAssignment.create({
                    data: {
                        userId: user.id,
                        roleId: roleRecord.id,
                        storeId: store.id,
                    },
                });
            }
        } catch (rbacError) {
            logger.warn(`Demo login RBAC assignment skipped: ${rbacError.message}`);
        }

        const effectiveRole = 'ADMIN';
        const tokens = generateTokens(user.id, effectiveRole);
        const permissions = await permissionService.getUserPermissions(user.id).catch(() => []);

        logger.info(`Instant Demo session created: ${user.email} (store: ${store.id})`);

        const { passwordHash: _passwordHash, pinHash: _pinHash, approvalPin: _approvalPin, ...userWithoutSecrets } = user;

        return {
            user: {
                ...userWithoutSecrets,
                role: effectiveRole,
            },
            permissions,
            ...tokens,
        };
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
