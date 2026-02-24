/**
 * Quality Monitor Worker
 * Runs every 6 hours to check WhatsApp quality ratings from Meta
 * 
 * Meta assigns quality ratings to each phone number:
 *   GREEN  — Good
 *   YELLOW — Medium (alert pharmacy owner)
 *   RED    — Poor (auto-suspend outbound messaging)
 */

const prisma = require('../db/prisma');
const logger = require('../config/logger');
const whatsappService = require('../services/whatsappService');
const whatsappAccountRepo = require('../repositories/whatsappAccountRepository');
const { decryptToken } = require('../utils/encryption');

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

/**
 * Check quality ratings for all active WhatsApp accounts
 */
async function checkQualityRatings() {
    try {
        const accounts = await whatsappAccountRepo.getAllActive();

        if (accounts.length === 0) {
            return;
        }

        logger.info(`[QualityMonitor] Checking quality for ${accounts.length} accounts`);

        for (const account of accounts) {
            try {
                await checkAccountQuality(account);
            } catch (error) {
                logger.error(`[QualityMonitor] Error checking store ${account.storeId}:`, error.message);
            }
        }
    } catch (error) {
        logger.error('[QualityMonitor] Error in quality check cycle:', error);
    }
}

/**
 * Check quality for a single account
 * @param {Object} account - WhatsAppAccount record 
 */
async function checkAccountQuality(account) {
    if (!account.phoneNumberId || !account.accessToken) {
        return;
    }

    const token = decryptToken(account.accessToken);

    try {
        // Fetch quality from Meta
        const qualityData = await whatsappService.getQualityRating(account.phoneNumberId, token);
        const newRating = (qualityData.quality_rating || 'unknown').toLowerCase();
        const newTier = qualityData.messaging_limit_tier || null;

        // Only update if changed
        if (newRating !== account.qualityRating || newTier !== account.messagingLimitTier) {
            await prisma.whatsAppAccount.update({
                where: { id: account.id },
                data: {
                    qualityRating: newRating,
                    messagingLimitTier: newTier,
                },
            });

            logger.info(`[QualityMonitor] Store ${account.storeId}: ${account.qualityRating} → ${newRating}`);

            // Alert on degradation
            if (newRating === 'yellow') {
                await handleYellowRating(account);
            } else if (newRating === 'red') {
                await handleRedRating(account);
            }
        }
    } catch (error) {
        // Handle token expiration
        if (error.message && (error.message.includes('Session has expired') || error.message.includes('access token') || error.message.includes('OAuthException'))) {
            logger.warn(`[QualityMonitor] Token expired for store ${account.storeId} - marking as DISCONNECTED`);
            
            await prisma.whatsAppAccount.update({
                where: { id: account.id },
                data: {
                    status: 'DISCONNECTED',
                },
            });
        } else {
            // Re-throw other errors
            throw error;
        }
    }
}

/**
 * Handle Yellow quality — warn pharmacy owner
 * @param {Object} account - WhatsAppAccount record
 */
async function handleYellowRating(account) {
    logger.warn(`[QualityMonitor] ⚠️ YELLOW quality for store ${account.storeId} (${account.phoneNumber})`);

    // TODO: Send email alert to pharmacy owner when email service is available
    // For now, log a warning that can be monitored
}

/**
 * Handle Red quality — suspend outbound messaging
 * @param {Object} account - WhatsAppAccount record
 */
async function handleRedRating(account) {
    logger.error(`[QualityMonitor] 🔴 RED quality for store ${account.storeId} — SUSPENDING outbound`);

    await prisma.whatsAppAccount.update({
        where: { id: account.id },
        data: {
            status: 'SUSPENDED',
        },
    });

    // TODO: Send urgent email alert to pharmacy owner when email service is available
}

/**
 * Start the quality monitor worker
 * @param {number} intervalMs - Check interval (default: 6 hours)
 */
function startWorker(intervalMs = CHECK_INTERVAL_MS) {
    logger.info('[QualityMonitor] Starting quality monitor worker...');
    setInterval(checkQualityRatings, intervalMs);

    // Delay initial run by 30 seconds to avoid startup congestion
    setTimeout(checkQualityRatings, 30000);
}

module.exports = {
    startWorker,
    checkQualityRatings,
};
