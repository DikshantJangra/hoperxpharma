/**
 * Session Expiry Worker
 * Runs every 5 minutes to expire WhatsApp sessions older than 24 hours
 * 
 * Per Meta's policy: free-form (non-template) messages can only be sent
 * within 24 hours of the patient's last message. After that, only
 * pre-approved Message Templates can be sent.
 */

const prisma = require('../db/prisma');
const logger = require('../config/logger');

const SESSION_WINDOW_HOURS = 24;
const CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Expire sessions where lastCustomerMessageAt is older than 24 hours
 */
async function expireSessions() {
    try {
        const cutoff = new Date(Date.now() - SESSION_WINDOW_HOURS * 60 * 60 * 1000);

        const result = await prisma.conversation.updateMany({
            where: {
                sessionActive: true,
                lastCustomerMessageAt: {
                    lt: cutoff,
                },
            },
            data: {
                sessionActive: false,
            },
        });

        if (result.count > 0) {
            logger.info(`[SessionExpiry] Expired ${result.count} sessions (cutoff: ${cutoff.toISOString()})`);
        }
    } catch (error) {
        logger.error('[SessionExpiry] Error expiring sessions:', error);
    }
}

/**
 * Start the session expiry worker
 * @param {number} intervalMs - Check interval in milliseconds (default: 5 min)
 */
function startWorker(intervalMs = CHECK_INTERVAL_MS) {
    logger.info('[SessionExpiry] Starting session expiry worker...');
    setInterval(expireSessions, intervalMs);

    // Run immediately on startup
    expireSessions();
}

module.exports = {
    startWorker,
    expireSessions,
};
