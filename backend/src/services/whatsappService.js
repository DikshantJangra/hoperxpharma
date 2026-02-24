const logger = require('../config/logger');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pipeline = require('util').promisify(require('stream').pipeline);

/**
 * WhatsApp Service - Meta Graph API Integration
 * Handles all interactions with Meta's WhatsApp Cloud API
 * Multi-tenant: Each store has their own access token
 */



const GRAPH_API_VERSION = process.env.WHATSAPP_API_VERSION || 'v21.0';
const GRAPH_BASE_URL = `https://graph.facebook.com/${GRAPH_API_VERSION}`;

/**
 * Subscribe webhook to a WABA
 * @param {string} wabaId - WhatsApp Business Account ID
 * @param {string} accessToken - Store's access token
 * @returns {Promise<Object>} Subscription result
 */
async function subscribeWebhook(wabaId, accessToken) {
    const url = `${GRAPH_BASE_URL}/${wabaId}/subscribed_apps`;

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            subscribed_fields: ['messages', 'message_statuses'],
        }),
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(`Failed to subscribe webhook: ${error.error?.message || response.statusText}`);
    }

    return await response.json();
}

/**
 * Get WABA information
 * Resilient discovery using multiple Graph API edges
 * @param {string} accessToken - Temporary or long-lived token
 * @returns {Promise<Object>} WABA info including phone numbers
 */
async function getWABAInfo(accessToken) {
    if (!accessToken) throw new Error('Access token is missing');
    const cleanToken = accessToken.trim();

    logger.info(`[WhatsApp] Starting Brute-Force Discovery. Token: ${cleanToken.substring(0, 10)}...`);

    // 1. Permission Audit
    try {
        const permsRes = await fetch(`${GRAPH_BASE_URL}/me/permissions?access_token=${cleanToken}`);
        const permsData = await permsRes.json();
        const scopes = (permsData.data || []).filter(p => p.status === 'granted').map(p => p.permission);
        logger.info(`[WhatsApp] Token Scopes: ${scopes.join(', ')}`);

        if (!scopes.includes('whatsapp_business_management')) {
            logger.error('[WhatsApp] CRITICAL: "whatsapp_business_management" permission is MISSING from token.');
        }
    } catch (err) {
        logger.warn('[WhatsApp] Could not audit permissions:', err.message);
    }

    // 2. Identity
    const meRes = await fetch(`${GRAPH_BASE_URL}/me?fields=id,name&access_token=${cleanToken}`);
    const meData = await meRes.json();
    logger.info(`[WhatsApp] Authenticated as: ${meData.name}`);

    // 3. Discovery Chain (Try every known Meta edge)
    // Edge A: Direct User Accounts
    try {
        logger.info('[WhatsApp] [Edge A] Probing /me/whatsapp_business_accounts...');
        const res = await fetch(`${GRAPH_BASE_URL}/me/whatsapp_business_accounts?access_token=${cleanToken}`);
        const data = await res.json();
        if (res.ok && data.data?.length > 0) return data.data[0];
    } catch (e) { }

    // Edge B: Business Node Traversal
    const bizRes = await fetch(`${GRAPH_BASE_URL}/me/businesses?access_token=${cleanToken}`);
    const bizData = await bizRes.json();
    const businesses = bizData.data || [];

    for (const biz of businesses) {
        logger.info(`[WhatsApp] Probing Business Account: ${biz.name} (${biz.id})`);

        // Edge B1: Standard Edge
        try {
            const r1 = await fetch(`${GRAPH_BASE_URL}/${biz.id}/whatsapp_business_accounts?access_token=${cleanToken}`);
            const d1 = await r1.json();
            if (r1.ok && d1.data?.length > 0) return d1.data[0];
        } catch (e) { }

        // Edge B2: Owned Accounts (Common for Meta Partners)
        try {
            const r2 = await fetch(`${GRAPH_BASE_URL}/${biz.id}/owned_whatsapp_business_accounts?access_token=${cleanToken}`);
            const d2 = await r2.json();
            if (r2.ok && d2.data?.length > 0) return d2.data[0];
        } catch (e) { }

        // Edge B3: Client Accounts (For agencies)
        try {
            const r3 = await fetch(`${GRAPH_BASE_URL}/${biz.id}/client_whatsapp_business_accounts?access_token=${cleanToken}`);
            const d3 = await r3.json();
            if (r3.ok && d3.data?.length > 0) return d3.data[0];
        } catch (e) { }

        // Edge B4: Property-based Fetch
        try {
            const r4 = await fetch(`${GRAPH_BASE_URL}/${biz.id}?fields=whatsapp_business_accounts&access_token=${cleanToken}`);
            const d4 = await r4.json();
            if (r4.ok && d4.whatsapp_business_accounts?.data?.length > 0) return d4.whatsapp_business_accounts.data[0];
        } catch (e) { }
    }

    throw new Error('Could not locate a WhatsApp Business Account. Please check your Meta Events Manager to ensure the WhatsApp number is fully registered and verified.');
}

/**
 * Get phone numbers for a WABA
 * @param {string} wabaId - WABA ID
 * @param {string} accessToken - Access token
 * @returns {Promise<Array>} Phone numbers
 */
async function getPhoneNumbers(wabaId, accessToken) {
    const url = `${GRAPH_BASE_URL}/${wabaId}/phone_numbers?access_token=${accessToken}`;

    const response = await fetch(url);

    if (!response.ok) {
        const error = await response.json();
        throw new Error(`Failed to fetch phone numbers: ${error.error?.message || response.statusText}`);
    }

    const data = await response.json();
    return data.data || [];
}

/**
 * Send text message
 * @param {string} phoneNumberId - Sender phone number ID
 * @param {string} to - Recipient phone (E.164)
 * @param {string} text - Message text
 * @param {string} accessToken - Store's access token
 * @returns {Promise<Object>} Send result with message ID
 */
async function sendTextMessage(phoneNumberId, to, text, accessToken) {
    const url = `${GRAPH_BASE_URL}/${phoneNumberId}/messages`;
    const cleanTo = to.replace(/\D/g, ''); // Strip non-digits (E.164 digits only)

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: cleanTo,
            type: 'text',
            text: { body: text },
        }),
    });

    const data = await response.json();
    if (!response.ok) {
        throw new Error(`Failed to send message: ${data.error?.message || response.statusText}`);
    }

    return data;
}

/**
 * Send template message (for >24hr conversations)
 * @param {string} phoneNumberId - Sender phone number ID
 * @param {string} to - Recipient phone (E.164)
 * @param {Object} templateData - { name, language, components }
 * @param {string} accessToken - Store's access token
 * @returns {Promise<Object>} Send result
 */
async function sendTemplateMessage(phoneNumberId, to, templateData, accessToken) {
    const url = `${GRAPH_BASE_URL}/${phoneNumberId}/messages`;
    const cleanTo = to.replace(/\D/g, '');

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: cleanTo,
            type: 'template',
            template: {
                name: templateData.name,
                language: { code: templateData.language || 'en' },
                components: templateData.components || [],
            },
        }),
    });

    const data = await response.json();
    if (!response.ok) {
        throw new Error(`Failed to send template: ${data.error?.message || response.statusText}`);
    }

    return data;
}

/**
 * Get media URL (for downloading later)
 * Note: URLs expire in 5 minutes, store immediately if needed
 * @param {string} mediaId - Media ID from webhook
 * @param {string} accessToken - Store's access token
 * @returns {Promise<Object>} Media info including download URL
 */
async function getMediaUrl(mediaId, accessToken) {
    const url = `${GRAPH_BASE_URL}/${mediaId}?access_token=${accessToken}`;

    const response = await fetch(url);

    if (!response.ok) {
        const error = await response.json();
        throw new Error(`Failed to fetch media URL: ${error.error?.message || response.statusText}`);
    }

    return await response.json();
}

/**
 * Mark message as read
 * @param {string} phoneNumberId - Phone number ID
 * @param {string} messageId - Message ID to mark
 * @param {string} accessToken - Store's access token
 * @returns {Promise<Object>} Result
 */
async function markMessageRead(phoneNumberId, messageId, accessToken) {
    const url = `${GRAPH_BASE_URL}/${phoneNumberId}/messages`;

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            messaging_product: 'whatsapp',
            status: 'read',
            message_id: messageId,
        }),
    });

    if (!response.ok) {
        const error = await response.json();
        logger.warn('Failed to mark message as read:', error);
        return null; // Non-critical, don't throw
    }

    return await response.json();
}

/**
 * List approved templates for WABA
 * @param {string} wabaId - WABA ID
 * @param {string} accessToken - Access token
 * @returns {Promise<Array>} Templates
 */
async function getTemplates(wabaId, accessToken) {
    const url = `${GRAPH_BASE_URL}/${wabaId}/message_templates?access_token=${accessToken}`;

    const response = await fetch(url);

    if (!response.ok) {
        const error = await response.json();
        throw new Error(`Failed to fetch templates: ${error.error?.message || response.statusText}`);
    }

    const data = await response.json();
    return data.data || [];
}

/**
 * Create a new message template
 * @param {string} wabaId - WABA ID
 * @param {Object} templateData - Template definition
 * @param {string} accessToken - Access token
 * @returns {Promise<Object>} Created template
 */
async function createTemplate(wabaId, templateData, accessToken) {
    const url = `${GRAPH_BASE_URL}/${wabaId}/message_templates`;

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(templateData),
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(`Failed to create template: ${error.error?.message || response.statusText}`);
    }

    return await response.json();
}

/**
 * Verify phone OTP
 * @param {string} phoneNumberId - Phone number ID
 * @param {string} code - 6-digit OTP code
 * @param {string} accessToken - Access token
 * @returns {Promise<Object>} Verification result
 */
async function verifyPhoneOTP(phoneNumberId, code, accessToken) {
    const url = `${GRAPH_BASE_URL}/${phoneNumberId}/verify_code`;

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ code }),
    });

    if (!response.ok) {
        const error = await response.json();
        logger.error('[WhatsApp] Meta OTP Verification Error:', JSON.stringify(error, null, 2));
        throw new Error(`OTP verification failed: ${error.error?.message || response.statusText}`);
    }

    return await response.json();
}

/**
 * Get quality rating for a phone number
 * @param {string} phoneNumberId - Phone number ID
 * @param {string} accessToken - Store's access token
 * @returns {Promise<Object>} Quality data { quality_rating, messaging_limit_tier }
 */
async function getQualityRating(phoneNumberId, accessToken) {
    const url = `${GRAPH_BASE_URL}/${phoneNumberId}?fields=quality_rating,messaging_limit_tier&access_token=${accessToken}`;

    const response = await fetch(url);

    if (!response.ok) {
        const error = await response.json();
        throw new Error(`Failed to fetch quality rating: ${error.error?.message || response.statusText}`);
    }

    return await response.json();
}

/**
 * Download media from Meta and store it locally
 * @param {string} mediaId - Meta media ID
 * @param {string} accessToken - Store's access token
 * @returns {Promise<string>} Local relative URL of the stored file
 */
async function downloadAndStoreMedia(mediaId, accessToken) {
    try {
        // 1. Get media URL
        const mediaInfo = await getMediaUrl(mediaId, accessToken);
        const downloadUrl = mediaInfo.url;
        const mimeType = mediaInfo.mime_type;

        // Determine extension
        let ext = '.bin';
        if (mimeType.includes('jpeg') || mimeType.includes('jpg')) ext = '.jpg';
        else if (mimeType.includes('png')) ext = '.png';
        else if (mimeType.includes('pdf')) ext = '.pdf';
        else if (mimeType.includes('webp')) ext = '.webp';

        // 2. Setup storage path
        const fileName = `${crypto.randomBytes(16).toString('hex')}${ext}`;
        const relativePath = `uploads/whatsapp/${fileName}`;
        const absolutePath = path.join(process.cwd(), 'public', relativePath);

        // Ensure directory exists
        const dir = path.dirname(absolutePath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }

        // 3. Download and stream to file
        const response = await fetch(downloadUrl, {
            headers: { 'Authorization': `Bearer ${accessToken}` }
        });

        if (!response.ok) {
            throw new Error(`Failed to download media: ${response.statusText}`);
        }

        await pipeline(response.body, fs.createWriteStream(absolutePath));

        logger.info(`[WhatsApp] Media downloaded and stored at: ${relativePath}`);
        return `/${relativePath}`;
    } catch (error) {
        logger.error('[WhatsApp] downloadAndStoreMedia error:', error);
        throw error;
    }
}

/**
 * Request verification code (OTP) for a phone number
 * @param {string} phoneNumberId - Phone number ID
 * @param {string} accessToken - Access token
 * @param {string} method - 'SMS' or 'VOICE'
 * @returns {Promise<Object>} Request result
 */
async function requestCode(phoneNumberId, accessToken, method = 'SMS') {
    const url = `${GRAPH_BASE_URL}/${phoneNumberId}/request_code`;

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            code_method: method,
            language: 'en_US', // Standard
        }),
    });

    if (!response.ok) {
        const error = await response.json();
        logger.error('[WhatsApp] Meta Request Code Error:', JSON.stringify(error, null, 2));
        throw new Error(`Failed to request code: ${error.error?.message || response.statusText}`);
    }

    return await response.json();
}

module.exports = {
    subscribeWebhook,
    getWABAInfo,
    getPhoneNumbers,
    sendTextMessage,
    sendTemplateMessage,
    getMediaUrl,
    downloadAndStoreMedia,
    markMessageRead,
    getTemplates,
    createTemplate,
    verifyPhoneOTP,
    requestCode,
    getQualityRating,
};

