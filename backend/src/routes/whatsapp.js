/**
 * WhatsApp Routes
 * API endpoints for WhatsApp Business integration
 * 
 * RBAC enforced at the route level:
 *   - whatsapp:connect — owner only
 *   - whatsapp:send    — owner, pharmacist
 *   - whatsapp:read    — owner, pharmacist, technician
 *   - templates:manage — owner, manager
 */

const express = require('express');
const router = express.Router();

const whatsappController = require('../controllers/whatsapp/whatsappController');
const webhookController = require('../controllers/whatsapp/webhookController');
const messagingController = require('../controllers/whatsapp/messagingController');
const templateController = require('../controllers/whatsapp/templateController');
const consentRepo = require('../repositories/consentRepository');
const logger = require('../config/logger');

const { requireWhatsAppPermission } = require('../middlewares/whatsappRbac');
const { authenticate } = require('../middlewares/auth');

// ──────────────────────────────────────────────────
// Webhook endpoints (NO auth — Meta validation via signature)
// ──────────────────────────────────────────────────
router.get('/webhook', webhookController.handleWebhookVerification);
router.post('/webhook', webhookController.handleWebhook);

// ──────────────────────────────────────────────────
// Connection management (owner only)
// ──────────────────────────────────────────────────
router.post('/connect', authenticate, requireWhatsAppPermission('whatsapp:connect'), whatsappController.handleEmbeddedSignup);
router.post('/finalize', authenticate, requireWhatsAppPermission('whatsapp:connect'), whatsappController.finalizeSetup);
router.post('/manual-token', authenticate, requireWhatsAppPermission('whatsapp:connect'), whatsappController.manualTokenSetup);
router.get('/status/:storeId', authenticate, requireWhatsAppPermission('whatsapp:read'), whatsappController.getStatus);
router.post('/verify-phone', authenticate, requireWhatsAppPermission('whatsapp:connect'), whatsappController.verifyPhone);
router.post('/request-code', authenticate, requireWhatsAppPermission('whatsapp:connect'), whatsappController.requestCode);
router.delete('/disconnect/:storeId', authenticate, requireWhatsAppPermission('whatsapp:connect'), whatsappController.disconnect);
router.post('/test-message/:storeId', authenticate, requireWhatsAppPermission('whatsapp:send'), whatsappController.sendTestMessage);

// ──────────────────────────────────────────────────
// Conversations & messaging
// ──────────────────────────────────────────────────
router.get('/conversations/:storeId', authenticate, requireWhatsAppPermission('whatsapp:read'), messagingController.getConversations);
router.get('/messages/:conversationId', authenticate, requireWhatsAppPermission('whatsapp:read'), messagingController.getMessages);
router.post('/send', authenticate, requireWhatsAppPermission('whatsapp:send'), messagingController.sendMessage);
router.post('/send-template', authenticate, requireWhatsAppPermission('whatsapp:send'), messagingController.sendTemplate);
router.patch('/conversations/:id/status', authenticate, requireWhatsAppPermission('whatsapp:send'), messagingController.updateConversationStatus);
router.patch('/conversations/:id/assign', authenticate, requireWhatsAppPermission('whatsapp:send'), messagingController.assignConversation);

// ──────────────────────────────────────────────────
// Templates (owner/manager)
// ──────────────────────────────────────────────────
router.get('/templates/:storeId', authenticate, requireWhatsAppPermission('whatsapp:read'), templateController.getTemplates);
router.post('/templates', authenticate, requireWhatsAppPermission('templates:manage'), templateController.createTemplate);
router.post('/templates/:storeId/sync', authenticate, requireWhatsAppPermission('templates:manage'), templateController.syncTemplates);
router.delete('/templates/:id', authenticate, requireWhatsAppPermission('templates:manage'), templateController.deleteTemplate);

// ──────────────────────────────────────────────────
// Opt-in Consent Management
// ──────────────────────────────────────────────────

/**
 * Grant consent for a patient
 * POST /api/whatsapp/consent
 */
router.post('/consent', authenticate, requireWhatsAppPermission('whatsapp:send'), async (req, res) => {
    try {
        const { storeId, patientId, phoneNumber, method, source, scope, status } = req.body;

        if (!storeId || (!patientId && !phoneNumber)) {
            return res.status(400).json({ error: 'Missing required fields: storeId and (patientId or phoneNumber)' });
        }

        let targetPatientId = patientId;

        // If no patientId but we have phoneNumber, try to find patient
        if (!targetPatientId && phoneNumber) {
            const pRepo = require('../repositories/patientRepository');
            const patient = await pRepo.findByPhoneNumber(storeId, phoneNumber);
            targetPatientId = patient ? patient.id : phoneNumber; // Fallback to phone number as ID
        }

        // Handle REVOKED status from some frontend calls
        if (status === 'REVOKED') {
            await consentRepo.revokeConsent(storeId, targetPatientId);
            return res.json({ success: true, message: 'Consent revoked' });
        }

        const consent = await consentRepo.grantConsent({
            storeId,
            patientId: targetPatientId,
            method: method || 'digital',
            source: source || 'whatsapp_inbox',
            scope: scope || 'all',
            ipAddress: req.ip,
        });

        res.json({ success: true, consent });
    } catch (error) {
        logger.error('[Consent] Grant consent error:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Check consent status for a patient
 * GET /api/whatsapp/consent/:storeId/:patientId
 */
router.get('/consent/:storeId/:patientId', authenticate, requireWhatsAppPermission('whatsapp:read'), async (req, res) => {
    try {
        const { storeId, patientId } = req.params;

        const hasConsent = await consentRepo.hasActiveConsent(storeId, patientId);
        const records = await consentRepo.getConsent(storeId, patientId);

        res.json({ hasConsent, records });
    } catch (error) {
        logger.error('[Consent] Check consent error:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Revoke consent for a patient
 * DELETE /api/whatsapp/consent/:storeId/:patientId
 */
router.delete('/consent/:storeId/:patientId', authenticate, requireWhatsAppPermission('whatsapp:send'), async (req, res) => {
    try {
        const { storeId, patientId } = req.params;

        await consentRepo.revokeConsent(storeId, patientId);

        res.json({ success: true, message: 'Consent revoked' });
    } catch (error) {
        logger.error('[Consent] Revoke consent error:', error);
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
