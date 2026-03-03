const express = require('express');
const router = express.Router();
const { getCaptcha, verifyGSTIN } = require('../services/gstinService');
const validateGSTIN = require('../middlewares/gstinValidator');
const { authenticate } = require('../middlewares/auth');
const asyncHandler = require('../middlewares/asyncHandler');

/**
 * GET /api/v1/gstin/captcha
 * Returns a fresh captcha for the verification modal
 */
router.get('/captcha', authenticate, asyncHandler(async (req, res) => {
    try {
        const result = await getCaptcha();
        res.json({ 
            success: true,
            data: result 
        });
    } catch (err) {
        res.status(503).json({ 
            success: false,
            error: 'PORTAL_UNAVAILABLE', 
            message: 'GST portal is currently unavailable. Please try again later.' 
        });
    }
}));

/**
 * POST /api/v1/gstin/verify
 * Body: { gstin, sessionId, captcha }
 */
router.post('/verify', authenticate, validateGSTIN, asyncHandler(async (req, res) => {
    const { gstin, sessionId, captcha } = req.body;
    
    if (!sessionId || !captcha) {
        return res.status(400).json({
            success: false,
            error: 'MISSING_PARAMETERS',
            message: 'Session ID and captcha are required'
        });
    }
    
    try {
        const details = await verifyGSTIN(sessionId, gstin, captcha);
        res.json({ 
            success: true, 
            data: details 
        });
    } catch (err) {
        const code = err.message;
        
        if (code === 'SESSION_EXPIRED') {
            return res.status(400).json({ 
                success: false,
                error: 'SESSION_EXPIRED',
                message: 'Session expired. Please try again.'
            });
        }
        
        if (code === 'GSTIN_NOT_FOUND') {
            return res.status(404).json({ 
                success: false,
                error: 'GSTIN_NOT_FOUND',
                message: 'GSTIN not found on GST portal. Please check and retry.'
            });
        }
        
        res.status(503).json({ 
            success: false,
            error: 'PORTAL_UNAVAILABLE', 
            message: 'GST portal error. Please try again later.' 
        });
    }
}));

module.exports = router;
