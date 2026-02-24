/**
 * Consent Repository
 * Handles database operations for WhatsApp patient opt-in consent
 * 
 * Per Meta policy: Before sending any proactive message to a patient,
 * you must have their explicit consent. This is a Meta policy and a
 * healthcare communication standard.
 */

const prisma = require('../db/prisma');

/**
 * Grant consent for a patient
 * @param {Object} data - Consent data
 * @param {string} data.storeId - Store ID
 * @param {string} data.patientId - Patient ID
 * @param {string} data.method - How consent was obtained (e.g. 'verbal', 'written', 'digital')
 * @param {string} data.source - Where consent was captured (e.g. 'point_of_sale', 'registration')
 * @param {string} data.scope - Scope of consent (e.g. 'refill_reminders', 'all')
 * @param {string} [data.ipAddress] - IP address if digital consent
 * @returns {Promise<Object>} Created consent record
 */
async function grantConsent(data) {
    return await prisma.whatsAppConsent.create({
        data: {
            storeId: data.storeId,
            patientId: data.patientId,
            method: data.method,
            source: data.source,
            scope: data.scope || 'all',
            ipAddress: data.ipAddress || null,
        },
    });
}

/**
 * Check if patient has active (non-revoked) consent for a store
 * @param {string} storeId - Store ID
 * @param {string} patientId - Patient ID
 * @returns {Promise<boolean>} True if active consent exists
 */
async function hasActiveConsent(storeId, patientId) {
    const consent = await prisma.whatsAppConsent.findFirst({
        where: {
            storeId,
            patientId,
            revokedAt: null,
            OR: [
                { expiresAt: null },
                { expiresAt: { gt: new Date() } },
            ],
        },
    });

    return !!consent;
}

/**
 * Get all consent records for a patient at a store
 * @param {string} storeId - Store ID
 * @param {string} patientId - Patient ID
 * @returns {Promise<Array>} Consent records
 */
async function getConsent(storeId, patientId) {
    return await prisma.whatsAppConsent.findMany({
        where: { storeId, patientId },
        orderBy: { grantedAt: 'desc' },
    });
}

/**
 * Revoke all active consent for a patient at a store
 * @param {string} storeId - Store ID
 * @param {string} patientId - Patient ID
 * @returns {Promise<Object>} Update result
 */
async function revokeConsent(storeId, patientId) {
    return await prisma.whatsAppConsent.updateMany({
        where: {
            storeId,
            patientId,
            revokedAt: null,
        },
        data: {
            revokedAt: new Date(),
        },
    });
}

module.exports = {
    grantConsent,
    hasActiveConsent,
    getConsent,
    revokeConsent,
};
