const ApiError = require('../utils/ApiError');
const { USER_ROLES, MESSAGES } = require('../constants');
const permissionService = require('../services/permissionService');
const { demoGuard } = require('./demoGuard');

/**
 * Role-based access control middleware
 * Checks if user has required role
 */
const requireRole = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user) {
            return next(ApiError.unauthorized(MESSAGES.AUTH.UNAUTHORIZED));
        }

        if (!allowedRoles.includes(req.user.role)) {
            return next(ApiError.forbidden(MESSAGES.AUTH.FORBIDDEN));
        }

        next();
    };
};

/**
 * Check if user is admin
 */
const requireAdmin = (req, res, next) => {
    if (!req.user) {
        return next(ApiError.unauthorized(MESSAGES.AUTH.UNAUTHORIZED));
    }

    console.log('requireAdmin check:', {
        userId: req.user.id,
        role: req.user.role,
        expectedRole: USER_ROLES.ADMIN,
        matches: req.user.role === USER_ROLES.ADMIN
    });

    if (req.user.role !== USER_ROLES.ADMIN) {
        return next(ApiError.forbidden(MESSAGES.AUTH.FORBIDDEN));
    }

    next();
};

/**
 * Check if user is pharmacist or admin
 */
const requirePharmacist = requireRole(USER_ROLES.ADMIN, USER_ROLES.PHARMACIST);

/**
 * Store access middleware
 * Checks if user has access to the specified store
 */
const requireStoreAccess = async (req, res, next) => {
    if (!req.user) {
        return next(ApiError.unauthorized(MESSAGES.AUTH.UNAUTHORIZED));
    }

    // Role check for debugging
    if (process.env.NODE_ENV === 'development') {
        // console.log('RBAC Store Access Check:', { userId: req.user.id, role: req.user.role });
    }

    // If stores not loaded, fetch them
    if (!req.user.stores || !Array.isArray(req.user.stores) || req.user.stores.length === 0) {
        try {
            const userRepository = require('../repositories/userRepository');
            const user = await userRepository.findById(req.user.id);

            if (user && user.storeUsers && user.storeUsers.length > 0) {
                req.user.stores = user.storeUsers.map(su => ({
                    id: su.store.id,
                    name: su.store.name,
                    isPrimary: su.isPrimary,
                    isDemo: Boolean(su.store?.isDemo),
                }));
            } else {
                req.user.stores = [];
            }
        } catch (error) {
            console.error('Failed to load store access in middleware:', error);
            // Don't fail here, let the logic below decide based on role
            req.user.stores = [];
        }
    }

    // Safely get storeId from params, body, or query
    let storeId = (req.params && req.params.storeId) ||
        (req.body && req.body.storeId) ||
        (req.query && req.query.storeId);

    // Patch for search terms ending up as storeId
    if (storeId && req.query && req.query.search && storeId === req.query.search) {
        storeId = null;
    }

    // Admin Bypass: If user is an Admin, they can access anything.
    // If no specific storeId is provided, they get the primary store, or null if no stores exist.
    if (req.user.role === USER_ROLES.ADMIN) {
        if (!storeId) {
            const primaryStore = req.user.stores.find(s => s.isPrimary) || req.user.stores[0];
            req.storeId = primaryStore ? primaryStore.id : null;
        } else {
            req.storeId = storeId;
        }
        const resolvedStore = req.user.stores.find(s => s.id === req.storeId);
        if (resolvedStore && typeof resolvedStore.isDemo === 'boolean') {
            req.isDemoStore = resolvedStore.isDemo;
        }
        return demoGuard(req, res, next);
    }

    // For Non-Admins:

    // 1. Must Have a Store Id (either provided or from primary)
    if (!storeId) {
        const primaryStore = req.user.stores.find(s => s.isPrimary) || req.user.stores[0];
        if (primaryStore) {
            storeId = primaryStore.id;
        } else {
            return next(ApiError.forbidden('You do not have access to any stores. Please complete onboarding first.'));
        }
    }

    // 2. Check list-access if not already authorized via primary
    const hasAccess = req.user.stores.some(store => store.id === storeId);

    if (!hasAccess) {
        return next(ApiError.forbidden('You do not have access to this store.'));
    }

    // Attach storeId to request
    req.storeId = storeId;
    const resolvedStore = req.user.stores.find(s => s.id === req.storeId);
    if (resolvedStore && typeof resolvedStore.isDemo === 'boolean') {
        req.isDemoStore = resolvedStore.isDemo;
    }
    return demoGuard(req, res, next);
};

/**
 * Permission-based access control
 * Checks if user has required permission(s) - ALL permissions required (AND logic)
 * ADMIN role bypasses all permission checks
 */
const requirePermission = (...permissions) => {
    return async (req, res, next) => {
        if (!req.user) {
            return next(ApiError.unauthorized(MESSAGES.AUTH.UNAUTHORIZED));
        }

        // ADMIN role bypasses all permission checks
        if (req.user.role === USER_ROLES.ADMIN) {
            return next();
        }

        const storeId = req.storeId ||
            (req.params && req.params.storeId) ||
            (req.body && req.body.storeId) ||
            (req.query && req.query.storeId) ||
            null;

        try {
            // Check each required permission
            for (const permission of permissions) {
                const hasPermission = await permissionService.hasPermission(
                    req.user.id,
                    permission,
                    storeId
                );

                if (!hasPermission) {
                    // Log permission denial for monitoring
                    console.warn('Permission denied:', {
                        userId: req.user.id,
                        permission,
                        storeId,
                        path: req.path,
                        method: req.method,
                    });

                    return next(ApiError.forbidden(
                        `You do not have permission: ${permission}`
                    ));
                }
            }

            next();
        } catch (error) {
            console.error('Permission check failed:', error);
            return next(ApiError.internal('Permission check failed'));
        }
    };
};

/**
 * Require ANY of the specified permissions (OR logic)
 * ADMIN role bypasses all permission checks
 */
const requireAnyPermission = (...permissions) => {
    return async (req, res, next) => {
        if (!req.user) {
            return next(ApiError.unauthorized(MESSAGES.AUTH.UNAUTHORIZED));
        }

        // ADMIN role bypasses all permission checks
        if (req.user.role === USER_ROLES.ADMIN) {
            return next();
        }

        const storeId = req.storeId ||
            (req.params && req.params.storeId) ||
            (req.body && req.body.storeId) ||
            (req.query && req.query.storeId) ||
            null;

        try {
            for (const permission of permissions) {
                const hasPermission = await permissionService.hasPermission(
                    req.user.id,
                    permission,
                    storeId
                );

                if (hasPermission) {
                    return next(); // User has at least one permission
                }
            }

            // None of the permissions matched
            console.warn('Permission denied (any):', {
                userId: req.user.id,
                permissions,
                storeId,
                path: req.path,
                method: req.method,
            });

            return next(ApiError.forbidden(
                `You need one of these permissions: ${permissions.join(', ')}`
            ));
        } catch (error) {
            console.error('Permission check failed:', error);
            return next(ApiError.internal('Permission check failed'));
        }
    };
};

module.exports = {
    requireRole,
    requireAdmin,
    requirePharmacist,
    requireStoreAccess,
    requirePermission,
    requireAnyPermission,
};
