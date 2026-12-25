const ApiError = require('../utils/ApiError');

const BLOCKED_PREFIX_PATHS = [
    '/subscriptions',
    '/payments',
    '/consolidated-invoices',
    '/email',
    '/whatsapp',
    '/rbac',
    '/gdpr',
    '/gst',
    '/gstin',
    '/audit',
    '/platform',
    '/cache',
    '/portal',
    '/reports/export',
];

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function normalizeApiPath(rawPath = '') {
    const withoutQuery = String(rawPath).split('?')[0];
    return withoutQuery.replace(/^\/api\/v\d+/, '') || '/';
}

/**
 * Evaluate whether an API request is permitted in Demo Sandbox mode.
 * @param {string} method
 * @param {string} rawPath
 * @returns {{ allowed: boolean, reason?: string }}
 */
function checkDemoAccess(method, rawPath) {
    const normalizedMethod = String(method || 'GET').toUpperCase();
    const path = normalizeApiPath(rawPath);

    for (const prefix of BLOCKED_PREFIX_PATHS) {
        if (path === prefix || path.startsWith(`${prefix}/`)) {
            return {
                allowed: false,
                reason: 'This feature is restricted in Demo Sandbox mode.',
            };
        }
    }

    if (/^\/purchase-orders\/[^/]+\/send-email\/?$/.test(path)) {
        return {
            allowed: false,
            reason: 'Sending supplier emails is restricted in Demo Sandbox mode.',
        };
    }

    if (/^\/reports\/[^/]+\/export\/?$/.test(path)) {
        return {
            allowed: false,
            reason: 'Report exports are restricted in Demo Sandbox mode.',
        };
    }

    if (path === '/users' || path.startsWith('/users/')) {
        const isSelfRead = normalizedMethod === 'GET' && (path === '/users/me' || path === '/users/profile');
        if (!isSelfRead) {
            return {
                allowed: false,
                reason: 'User administration is restricted in Demo Sandbox mode.',
            };
        }
    }

    if ((path === '/stores' || path.startsWith('/stores/')) && MUTATING_METHODS.has(normalizedMethod)) {
        return {
            allowed: false,
            reason: 'Store configuration changes are restricted in Demo Sandbox mode.',
        };
    }

    return { allowed: true };
}

/**
 * Express middleware enforcing Demo Sandbox route restrictions.
 */
function demoGuard(req, res, next) {
    if (!req.isDemoStore) {
        return next();
    }

    const access = checkDemoAccess(req.method, req.originalUrl || req.path);
    if (!access.allowed) {
        return next(ApiError.forbidden(access.reason));
    }

    return next();
}

module.exports = {
    demoGuard,
    checkDemoAccess,
    normalizeApiPath,
};
