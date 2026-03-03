const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const logger = require('../config/logger');

const GST_BASE = 'https://services.gst.gov.in/services';

// In-memory session store (fine for low volume)
// For multi-instance deployments use Redis instead
const sessions = new Map();

// Clean up sessions older than 5 minutes
setInterval(() => {
    const now = Date.now();
    for (const [id, session] of sessions) {
        if (now - session.createdAt > 5 * 60 * 1000) {
            sessions.delete(id);
        }
    }
}, 60 * 1000);

/**
 * Step 1: Fetch captcha from GST portal
 * Returns: { sessionId, captchaImage (base64) }
 */
async function getCaptcha() {
    const sessionId = uuidv4();
    
    try {
        const response = await axios.get(`${GST_BASE}/captcha`, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Referer': 'https://services.gst.gov.in/services/searchtp',
                'Accept': 'application/json',
            },
            timeout: 10000,
        });

        const { data } = response;
        
        // Store the portal's session alongside our sessionId
        sessions.set(sessionId, {
            portalSessionId: data.sessionId || data.id,
            createdAt: Date.now(),
        });

        logger.info(`GSTIN captcha fetched successfully, sessionId: ${sessionId}`);

        return {
            sessionId,           // our ID, sent to frontend
            captchaImage: data.captchaBase64 || data.image,
        };
    } catch (error) {
        logger.error('Failed to fetch GSTIN captcha:', error.message);
        throw new Error('PORTAL_UNAVAILABLE');
    }
}

/**
 * Step 2: Submit GSTIN + captcha to GST portal
 * Returns: structured taxpayer details object
 */
async function verifyGSTIN(sessionId, gstin, captchaAnswer) {
    const session = sessions.get(sessionId);
    
    if (!session) {
        logger.warn(`GSTIN verification failed: session expired for ${sessionId}`);
        throw new Error('SESSION_EXPIRED');
    }

    try {
        const response = await axios.post(
            `${GST_BASE}/searchtp`,
            {
                gstin: gstin.toUpperCase(),
                captcha: captchaAnswer,
                sessionId: session.portalSessionId,
            },
            {
                headers: {
                    'Content-Type': 'application/json',
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                    'Referer': 'https://services.gst.gov.in/services/searchtp',
                    'Origin': 'https://services.gst.gov.in',
                },
                timeout: 15000,
            }
        );

        sessions.delete(sessionId); // single-use

        const d = response.data;
        
        if (!d || d.errorCode) {
            logger.warn(`GSTIN verification failed for ${gstin}: ${d.errorMessage || 'GSTIN_NOT_FOUND'}`);
            throw new Error(d.errorMessage || 'GSTIN_NOT_FOUND');
        }

        logger.info(`GSTIN verified successfully: ${gstin}`);

        // Normalize the response into a clean supplier object
        return {
            gstin: d.gstin,
            legalName: d.lgnm,
            tradeName: d.tradeNam || d.lgnm,
            status: d.sts,           // 'ACT', 'CNL', 'INA', 'PRO'
            registrationDate: d.rgdt,
            businessType: d.ctb,     // 'Proprietorship', 'Partnership', etc.
            gstType: d.dty,          // 'Regular', 'Composition'
            address: d.pradr?.adr || '',
            stateJurisdiction: d.stj,
            businessNature: d.nba || [],
            einvoiceEnabled: d.einvoiceStatus === 'Yes',
            raw: d,                  // keep full response for debugging
        };
    } catch (error) {
        sessions.delete(sessionId);
        
        if (error.message === 'SESSION_EXPIRED') {
            throw error;
        }
        
        if (error.response?.data?.errorCode) {
            throw new Error('GSTIN_NOT_FOUND');
        }
        
        logger.error('GSTIN verification error:', error.message);
        throw new Error('PORTAL_UNAVAILABLE');
    }
}

module.exports = { getCaptcha, verifyGSTIN };
