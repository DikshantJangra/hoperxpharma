const userRepository = require('../../repositories/userRepository');
const ApiError = require('../../utils/ApiError');
const logger = require('../../config/logger');
const prisma = require('../../db/prisma');
const { storageService } = require('../StorageService');

/**
 * User Service - Business logic for user operations
 */
class UserService {
    /**
     * Get complete user profile with stores
     */
    async getUserProfile(userId) {
        const user = await userRepository.getUserWithStores(userId);

        if (!user) {
            throw ApiError.notFound('User not found');
        }


        // Remove sensitive data but KEEP approvalPin for client-side lock checking
        const { passwordHash, ...userProfile } = user;

        // Derive role (dual-read)
        const { deriveEffectiveRole } = require('../../utils/rbac-utils');
        userProfile.role = deriveEffectiveRole(user);

        // Add helper flag for frontend (checking if they have a real password)
        userProfile.hasPassword = !!passwordHash && passwordHash !== 'oauth_user' && passwordHash !== 'magic_link_user';

        // Map faceDataUrl to avatarUrl for frontend compatibility
        if (user.faceDataUrl) {
            userProfile.avatarUrl = user.faceDataUrl;
        }

        // Ensure onboarding status is synchronized with store existence
        // This prevents the frontend from thinking onboarding is complete when no store exists (corrupt state)
        if (userProfile.onboarding) {
            const hasStores = !!(user.storeUsers && user.storeUsers.length > 0);
            if (userProfile.onboarding.isComplete && !hasStores) {
                logger.warn(`User ${userId} profile shows onboarding complete but no stores found. Overriding isComplete to false.`);
                userProfile.onboarding.isComplete = false;
            }
        }

        return userProfile;
    }

    /**
     * Get user's primary store with complete details
     */
    async getPrimaryStore(userId) {
        const user = await userRepository.getUserWithStores(userId);

        if (!user) {
            throw ApiError.notFound('User not found');
        }

        // Find primary store
        const primaryStoreUser = user.storeUsers?.find(su => su.isPrimary);

        if (!primaryStoreUser) {
            throw ApiError.notFound('No primary store found for user');
        }

        return primaryStoreUser.store;
    }

    /**
     * Update user profile
     */
    async updateUserProfile(userId, updateData) {
        // Validate that only allowed fields are being updated
        const allowedFields = ['firstName', 'lastName', 'phoneNumber', 'approvalPin', 'faceDataUrl', 'avatarUrl'];
        const filteredData = {};

        for (const field of allowedFields) {
            if (updateData[field] !== undefined) {
                if (field === 'avatarUrl') {
                    filteredData['faceDataUrl'] = updateData[field];
                } else {
                    filteredData[field] = updateData[field];
                }
            }
        }

        if (Object.keys(filteredData).length === 0) {
            throw ApiError.badRequest('No valid fields to update');
        }

        const updatedUser = await userRepository.update(userId, filteredData);

        logger.info(`User profile updated: ${userId}`);

        return updatedUser;
    }

    /**
     * Check if user has completed onboarding
     */
    async hasCompletedOnboarding(userId) {
        // Fetch onboarding progress
        const progress = await prisma.onboardingProgress.findUnique({
            where: { userId }
        });

        // Fetch store associations
        const user = await userRepository.getUserWithStores(userId);
        const hasStores = !!(user?.storeUsers && user.storeUsers.length > 0);

        // Core logic: To be 'complete', the user MUST have a progress record marked as complete 
        // AND at least one associated store (the real source of truth for dashboard access).
        if (progress && progress.isComplete && hasStores) {
            return true;
        }

        // If progress is complete but no stores (corrupt state), return false to force re-onboarding
        if (progress && progress.isComplete && !hasStores) {
            logger.warn(`User ${userId} has onboarding.isComplete but no associated stores. Returning false for safety.`);
            return false;
        }

        // Standard incomplete case
        if (progress) {
            return false;
        }

        // Legacy/Safety: No progress record? Depend strictly on store existence.
        return hasStores;
    }
    /**
     * Get all users (filtered by requesting user's stores)
     */
    async getAllUsers(requestingUserId) {


        // Get requesting user's stores
        const requestingUser = await userRepository.getUserWithStores(requestingUserId);

        if (!requestingUser) {
            throw ApiError.notFound('Requesting user not found');
        }

        // Get all store IDs the requesting user has access to
        const storeIds = requestingUser.storeUsers.map(su => su.storeId);

        // If user has no stores, return empty array
        if (storeIds.length === 0) {
            return [];
        }

        // Find all users who belong to any of these stores
        const users = await prisma.user.findMany({
            where: {
                deletedAt: null,
                storeUsers: {
                    some: {
                        storeId: {
                            in: storeIds
                        }
                    }
                }
            },
            include: {
                storeUsers: {
                    include: {
                        store: {
                            select: {
                                id: true,
                                name: true
                            }
                        }
                    }
                },

                userRoles: {
                    include: {
                        role: true
                    }
                }
            },
            orderBy: { createdAt: 'desc' }
        });

        // Remove sensitive data and map avatarUrl
        const { deriveEffectiveRole } = require('../../utils/rbac-utils');

        return users.map(user => {
            const { passwordHash, pinHash, approvalPin, ...safeUser } = user;

            // Derive role (dual-read)
            safeUser.role = deriveEffectiveRole(user);

            return safeUser;
        });
    }

    /**
     * Create new user with role and optional PIN (Team Hub one-shot creation)
     */
    async createUser(userData) {
        const { email, phoneNumber, password, roleId, pin, firstName, lastName, storeIds } = userData;

        // Validate required fields (lastName and phoneNumber are optional)
        if (!email || !firstName) {
            throw ApiError.badRequest('Missing required fields: email, firstName');
        }

        // Validate store assignment
        if (!storeIds || !Array.isArray(storeIds) || storeIds.length === 0) {
            throw ApiError.badRequest('At least one store must be assigned to the user');
        }

        // Check if user exists (only check email if no phone provided)
        if (phoneNumber) {
            const exists = await userRepository.existsByEmailOrPhone(email, phoneNumber);
            if (exists) {
                throw ApiError.conflict('User with this email or phone number already exists');
            }
        } else {
            const exists = await userRepository.findByEmail(email);
            if (exists) {
                throw ApiError.conflict('User with this email already exists');
            }
        }

        const bcrypt = require('bcryptjs');

        // Hash password (generate random if not provided)
        const passwordHash = await bcrypt.hash(password || this._generateTemporaryPassword(), 12);

        // Hash PIN if provided
        const pinHash = pin ? await bcrypt.hash(pin, 12) : null;

        // Generate robust sequential employee ID
        const employeeId = await userRepository.generateNextEmployeeId();

        // Create user with role assignment in transaction
        const db = require('../../config/database');
        const prisma = db.getClient();

        // Use first store for audit log
        const primaryStoreId = storeIds[0];

        const newUser = await prisma.$transaction(async (tx) => {
            // Create user
            const user = await tx.user.create({
                data: {
                    email,
                    phoneNumber: phoneNumber || null,
                    firstName,
                    lastName: lastName || null,
                    passwordHash,
                    pinHash,
                    employeeId,
                    isActive: true,
                },
            });


            // Assign role if roleId provided (new RBAC system)
            if (roleId) {
                await tx.userRoleAssignment.create({
                    data: {
                        userId: user.id,
                        roleId,
                        // assignedBy will be set by controller
                    },
                });
            }

            // Assign user to selected stores
            for (let i = 0; i < storeIds.length; i++) {
                await tx.storeUser.create({
                    data: {
                        userId: user.id,
                        storeId: storeIds[i],
                        isPrimary: i === 0, // First store is primary
                    },
                });
            }

            // Create audit log
            await tx.auditLog.create({
                data: {
                    storeId: primaryStoreId,
                    userId: userData.createdBy || user.id,
                    action: 'USER_CREATED',
                    entityType: 'User',
                    entityId: user.id,
                    changes: {
                        roleId,
                        hasPin: !!pin,
                        email,
                        assignedStores: storeIds,
                    },
                },
            });

            return user;
        });

        logger.info(`User created: ${newUser.id} (${email})`);

        // Remove sensitive data before returning
        const { passwordHash: _, pinHash: __, ...userProfile } = newUser;
        return userProfile;
    }

    /**
     * Generate a temporary password for new users
     * @private
     */
    _generateTemporaryPassword() {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%';
        let password = '';
        for (let i = 0; i < 12; i++) {
            password += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return password;
    }

    /**
     * Update user details (Admin) - supports role and PIN updates
     */
    async updateUser(userId, updateData, updatedBy) {
        const { firstName, lastName, phoneNumber, role, roleId, pin, approvalPin, isActive, storeIds } = updateData;

        const updates = {};
        if (firstName !== undefined) updates.firstName = firstName;
        if (lastName !== undefined) updates.lastName = lastName;
        if (phoneNumber !== undefined) updates.phoneNumber = phoneNumber;
        if (approvalPin !== undefined) updates.approvalPin = approvalPin;
        if (typeof isActive === 'boolean') updates.isActive = isActive;

        // Hash new PIN if provided
        if (pin) {
            const bcrypt = require('bcryptjs');
            updates.pinHash = await bcrypt.hash(pin, 12);
            updates.pinAttempts = 0; // Reset attempts
            updates.pinLockedUntil = null; // Clear lockout
        }

        const db = require('../../config/database');
        const prisma = db.getClient();

        // Get updater's store for audit log
        let storeId;
        if (updatedBy) {
            try {
                const store = await this.getPrimaryStore(updatedBy);
                storeId = store.id;
            } catch (e) {
                const user = await userRepository.getUserWithStores(updatedBy);
                storeId = user?.storeUsers?.[0]?.storeId;
            }
        }

        if (!storeId) {
            const firstStore = await prisma.store.findFirst();
            storeId = firstStore?.id;
        }

        const updatedUser = await prisma.$transaction(async (tx) => {
            // Update user
            const user = await tx.user.update({
                where: { id: userId },
                data: updates,
            });

            // Update role if roleId changed
            if (roleId) {
                // Remove existing role assignments
                await tx.userRoleAssignment.deleteMany({
                    where: { userId },
                });

                // Create new role assignment
                await tx.userRoleAssignment.create({
                    data: {
                        userId,
                        roleId,
                        assignedBy: updatedBy,
                    },
                });
            }

            // Update store assignments if storeIds provided
            if (storeIds && Array.isArray(storeIds)) {
                // Remove existing store assignments
                await tx.storeUser.deleteMany({
                    where: { userId },
                });

                // Create new store assignments
                for (let i = 0; i < storeIds.length; i++) {
                    await tx.storeUser.create({
                        data: {
                            userId,
                            storeId: storeIds[i],
                            isPrimary: i === 0, // First store is primary
                        },
                    });
                }
            }

            // Create audit log
            if (storeId) {
                await tx.auditLog.create({
                    data: {
                        storeId,
                        userId: updatedBy || userId,
                        action: 'USER_UPDATED',
                        entityType: 'User',
                        entityId: userId,
                        changes: {
                            updates: Object.keys(updates),
                            roleId,
                            hasNewPin: !!pin,
                        },
                    },
                });
            }

            return user;
        });

        logger.info(`User updated: ${userId}`);

        return updatedUser;
    }

    /**
     * Toggle user active status
     */
    async toggleUserStatus(userId) {
        const user = await userRepository.findById(userId);
        if (!user) {
            throw ApiError.notFound('User not found');
        }

        // Prevent deactivating self
        // Note: This check should ideally be in controller or have context passed here

        return await userRepository.update(userId, {
            isActive: !user.isActive
        });
    }

    /**
     * Soft delete user
     */
    async deleteUser(userId) {
        const user = await userRepository.findById(userId);
        if (!user) {
            throw ApiError.notFound('User not found');
        }

        return await userRepository.softDelete(userId);
    }

    /**
     * Reset user PIN
     */
    async resetUserPin(userId, newPin, resetBy) {
        const bcrypt = require('bcryptjs');
        const db = require('../../config/database');
        const prisma = db.getClient();

        const pinHash = await bcrypt.hash(newPin, 12);

        // Get resetter's store for audit log
        let storeId;
        if (resetBy) {
            try {
                const store = await this.getPrimaryStore(resetBy);
                storeId = store.id;
            } catch (e) {
                const user = await userRepository.getUserWithStores(resetBy);
                storeId = user?.storeUsers?.[0]?.storeId;
            }
        }

        if (!storeId) {
            const firstStore = await prisma.store.findFirst();
            storeId = firstStore?.id;
        }

        const updatedUser = await prisma.$transaction(async (tx) => {
            // Update PIN
            const user = await tx.user.update({
                where: { id: userId },
                data: {
                    pinHash,
                    pinAttempts: 0,
                    pinLockedUntil: null,
                },
            });

            // Audit log
            if (storeId) {
                await tx.auditLog.create({
                    data: {
                        storeId,
                        userId: resetBy,
                        action: 'USER_PIN_RESET',
                        entityType: 'User',
                        entityId: userId,
                        changes: {
                            resetBy,
                        },
                    },
                });
            }

            return user;
        });

        logger.info(`PIN reset for user: ${userId}`);
        return updatedUser;
    }

    /**
     * Get user activity (audit logs and access logs)
     */
    async getUserActivity(userId, limit = 20) {
        const db = require('../../config/database');
        const prisma = db.getClient();

        const [auditLogs, accessLogs] = await Promise.all([
            prisma.auditLog.findMany({
                where: {
                    OR: [
                        { userId },
                        { targetId: userId, targetType: 'User' },
                    ],
                },
                orderBy: { createdAt: 'desc' },
                take: limit,
            }),
            prisma.accessLog.findMany({
                where: { userId },
                orderBy: { createdAt: 'desc' },
                take: limit,
            }),
        ]);

        return {
            auditLogs,
            accessLogs,
        };
    }

    /**
     * Change user password
     * Supports standard change (requires old password) and 
     * initial password setting for OAuth/Magic Link users
     */
    async changePassword(userId, { currentPassword, newPassword }) {
        const user = await prisma.user.findUnique({
            where: { id: userId }
        });

        if (!user) {
            throw ApiError.notFound('User not found');
        }

        const isOAuthUser = !user.passwordHash || user.passwordHash === 'oauth_user' || user.passwordHash === 'magic_link_user';

        // If not an OAuth user, verify current password
        if (!isOAuthUser) {
            if (!currentPassword) {
                throw ApiError.badRequest('Current password is required to set a new one');
            }

            const bcrypt = require('bcrypt');
            try {
                const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
                if (!isMatch) {
                    throw ApiError.unauthorized('Current password incorrect');
                }
            } catch (err) {
                logger.error('Password comparison failed:', err);
                throw ApiError.internal('Failed to verify current password');
            }
        }

        // Hash new password
        const bcrypt = require('bcrypt');
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(newPassword, salt);

        // Update user
        await prisma.user.update({
            where: { id: userId },
            data: { passwordHash }
        });

        logger.info(`Password successfully updated for user: ${userId}`);
        return true;
    }

    /**
     * Get user statistics for profile dashboard
     */
    async getUserStats(userId) {
        const user = await userRepository.findById(userId);
        if (!user) {
            throw ApiError.notFound('User not found');
        }

        // Days since joining
        const diffTime = Math.abs(new Date() - new Date(user.createdAt));
        const daysSinceJoining = Math.floor(diffTime / (1000 * 60 * 60 * 24));

        // Get primary store stats
        let storeStats = {
            totalSales: 0,
            prescriptionsVerified: 0,
            accuracyRate: 0,
            timeSavedHours: 0
        };

        const primaryStoreUser = user.storeUsers?.find(su => su.isPrimary) || user.storeUsers?.[0];
        if (primaryStoreUser) {
            const storeRepository = require('../../repositories/storeRepository');
            storeStats = await storeRepository.getStoreStats(primaryStoreUser.storeId);
        }

        return {
            daysSinceJoining,
            ...storeStats
        };
    }
}

module.exports = new UserService();
