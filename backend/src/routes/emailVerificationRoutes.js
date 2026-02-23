const express = require('express');
const router = express.Router();
const emailVerificationService = require('../services/auth/emailVerificationService');
const logger = require('../config/logger');

router.get('/resend-eligibility', async (req, res) => {
    try {
        const { email } = req.query;

        if (!email) {
            return res.status(400).json({
                success: false,
                message: 'Email is required'
            });
        }

        let ipAddress = req.ip || req.connection.remoteAddress;
        if (req.headers['x-forwarded-for']) {
            const forwardedIps = req.headers['x-forwarded-for'].split(',');
            ipAddress = forwardedIps[0].trim();
        }
        if (ipAddress && ipAddress.startsWith('::ffff:')) {
            ipAddress = ipAddress.substring(7);
        }

        const eligibility = emailVerificationService.checkResendEligibility(email, ipAddress);

        return res.status(200).json({
            success: true,
            ...eligibility
        });
    } catch (error) {
        logger.error('Check eligibility error:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to check eligibility'
        });
    }
});

router.post('/resend-verification', async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                success: false,
                message: 'Email is required'
            });
        }

        let ipAddress = req.ip || req.connection.remoteAddress;
        if (req.headers['x-forwarded-for']) {
            const forwardedIps = req.headers['x-forwarded-for'].split(',');
            ipAddress = forwardedIps[0].trim();
        }
        if (ipAddress && ipAddress.startsWith('::ffff:')) {
            ipAddress = ipAddress.substring(7);
        }

        const result = await emailVerificationService.resendVerificationEmail(email, ipAddress);

        return res.status(200).json(result);
    } catch (error) {
        logger.error('Resend verification error:', error);

        if (error.statusCode === 404 || error.statusCode === 400 || error.statusCode === 429) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: 'Failed to send verification email'
        });
    }
});

module.exports = router;
