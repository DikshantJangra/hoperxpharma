/**
 * WhatsApp RBAC Middleware
 * Role-based access control for WhatsApp endpoints
 * 
 * Permissions:
 *   owner:       whatsapp:connect, whatsapp:send, whatsapp:read, templates:manage
 *   pharmacist:  whatsapp:send, whatsapp:read
 *   technician:  whatsapp:read
 */

const logger = require('../config/logger');

const WHATSAPP_PERMISSIONS = {
    ADMIN: ['whatsapp:connect', 'whatsapp:send', 'whatsapp:read', 'templates:manage'],
    OWNER: ['whatsapp:connect', 'whatsapp:send', 'whatsapp:read', 'templates:manage'],
    MANAGER: ['whatsapp:send', 'whatsapp:read', 'templates:manage'],
    PHARMACIST: ['whatsapp:send', 'whatsapp:read'],
    TECHNICIAN: ['whatsapp:read'],
    CASHIER: ['whatsapp:read'],
};

/**
 * Middleware factory: checks if current user has the required WhatsApp permission
 * @param {string} permission - Required permission (e.g. 'whatsapp:send')
 * @returns {Function} Express middleware
 */
function requireWhatsAppPermission(permission) {
    return (req, res, next) => {
        const user = req.user;

        if (!user) {
            return res.status(401).json({ error: 'Unauthenticated' });
        }

        const role = (user.role || '').toUpperCase();
        const allowedPermissions = WHATSAPP_PERMISSIONS[role] || [];

        if (!allowedPermissions.includes(permission)) {
            logger.warn(`[WhatsApp RBAC] User ${user.id} (role: ${role}) denied '${permission}'`);
            return res.status(403).json({
                error: 'Forbidden',
                message: `Your role (${role}) does not have '${permission}' permission.`,
            });
        }

        next();
    };
}

module.exports = {
    requireWhatsAppPermission,
    WHATSAPP_PERMISSIONS,
};
