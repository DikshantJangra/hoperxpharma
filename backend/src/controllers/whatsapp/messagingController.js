/**
 * Messaging Controller
 * Handles sending messages and managing conversations
 * 
 * Enforces:
 *   - 24-hour window (free-text only within 24hrs of last customer message)
 *   - Daily send cap (configurable per store)
 *   - Opt-in consent (must exist before first outbound)
 */

const whatsappAccountRepo = require('../../repositories/whatsappAccountRepository');
const logger = require('../../config/logger');
const conversationRepo = require('../../repositories/conversationRepository');
const messageRepo = require('../../repositories/messageRepository');
const templateRepo = require('../../repositories/templateRepository');
const consentRepo = require('../../repositories/consentRepository');
const whatsappQueueRepo = require('../../repositories/whatsappQueueRepository');
const whatsappService = require('../../services/whatsappService');
const ApiResponse = require('../../utils/ApiResponse');

const SESSION_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Get conversations for a store
 * GET /api/whatsapp/conversations/:storeId
 */
async function getConversations(req, res) {
    try {
        const { storeId } = req.params;
        const { status, search, skip = 0, take = 50 } = req.query;

        const conversations = await conversationRepo.findByStore(
            storeId,
            { status, search },
            parseInt(skip, 10),
            parseInt(take, 10)
        );

        res.json(ApiResponse.success({ conversations }));
    } catch (error) {
        logger.error('[Messaging] Get conversations error:', error);
        res.status(500).json({ error: error.message });
    }
}

/**
 * Get messages for a conversation
 * GET /api/whatsapp/messages/:conversationId
 */
async function getMessages(req, res) {
    try {
        const { conversationId } = req.params;
        const { skip = 0, take = 50 } = req.query;

        const messages = await messageRepo.findByConversation(
            conversationId,
            parseInt(skip, 10),
            parseInt(take, 10)
        );

        // Reset unread count when messages are viewed
        await conversationRepo.resetUnread(conversationId);

        res.json(ApiResponse.success({ messages }));
    } catch (error) {
        logger.error('[Messaging] Get messages error:', error);
        res.status(500).json({ error: error.message });
    }
}

/**
 * Send text message
 * POST /api/whatsapp/send
 * 
 * Enforces: 24-hour window, daily cap, opt-in consent
 */
async function sendMessage(req, res) {
    try {
        const { conversationId, body, type = 'text', isInternalNote = false } = req.body;

        if (!conversationId || !body) {
            return res.status(400).json({ error: 'Missing conversationId or body' });
        }

        // Get conversation
        const conversation = await conversationRepo.findById(conversationId);

        if (!conversation) {
            return res.status(404).json({ error: 'Conversation not found' });
        }

        // Get WhatsApp account with decrypted token
        const account = await whatsappAccountRepo.findByStoreId(conversation.storeId, true);

        if (!account || account.status !== 'ACTIVE') {
            return res.status(400).json({ error: 'WhatsApp not connected or suspended' });
        }

        // --- INTERNAL NOTE LOGIC ---
        if (isInternalNote) {
            // Internal notes bypass all WhatsApp enforcements and delivery
            const message = await messageRepo.createOutbound({
                conversationId,
                storeId: conversation.storeId,
                type: 'text',
                body,
                direction: 'outbound',
                isInternalNote: true,
                status: 'read', // Mark read immediately since it's an internal note
            });

            // Update conversation
            await conversationRepo.upsertByPhone(conversation.storeId, account.id, conversation.phoneNumber, {
                lastMessageBody: `[Note] ${body}`,
            });

            return res.json(ApiResponse.success({ success: true, message, isInternalNote: true }));
        }

        // --- SANDBOX BYPASS: 24-hour window & Consent ---
        // Only active in non-production environments for Meta test numbers (prefix 1555)
        const isTestNumber = account.phoneNumber?.startsWith('1555') || account.phoneNumberId === '967773033081568';
        const isDevelopment = process.env.NODE_ENV !== 'production';

        if (isDevelopment && isTestNumber) {
            logger.info(`[Messaging] Sandbox Bypass active for ${conversation.phoneNumber}. Skipping window/consent checks.`);
        } else {
            // --- ENFORCEMENT: 24-hour window ---
            const windowExpired = is24HourWindowExpired(conversation.lastCustomerMessageAt);
            if (windowExpired) {
                return res.status(422).json({
                    error: 'WINDOW_EXPIRED',
                    message: '24-hour messaging window has expired. Use a template to re-engage this patient.',
                    requiresTemplate: true,
                });
            }

            // --- ENFORCEMENT: Opt-in consent ---
            const hasConsent = await consentRepo.hasActiveConsent(conversation.storeId, conversation.phoneNumber);
            if (!hasConsent) {
                return res.status(422).json({
                    error: 'NO_OPT_IN',
                    message: 'Patient has not opted in to WhatsApp messaging. Record consent before sending.',
                });
            }
        }

        // --- ENFORCEMENT: Daily send cap ---
        const dailyCount = await whatsappQueueRepo.getDailySendCount(conversation.storeId);
        if (dailyCount >= (account.dailySendCap || 500)) {
            return res.status(429).json({
                error: 'DAILY_CAP_EXCEEDED',
                message: `Daily send limit of ${account.dailySendCap || 500} messages reached. Try again tomorrow.`,
            });
        }

        // Send via Meta API
        const result = await whatsappService.sendTextMessage(
            account.phoneNumberId,
            conversation.phoneNumber,
            body,
            account.accessToken
        );

        // Save to database
        const message = await messageRepo.createOutbound({
            conversationId,
            storeId: conversation.storeId,
            providerMessageId: result.messages[0].id,
            wabaPhoneNumberId: account.phoneNumberId,
            type,
            body,
            from: account.phoneNumber,
            to: conversation.phoneNumber,
            status: 'sent',
            sentAt: new Date(),
        });

        // Update conversation
        await conversationRepo.upsertByPhone(conversation.storeId, account.id, conversation.phoneNumber, {
            lastMessageBody: body,
        });

        res.json(ApiResponse.success({ success: true, message }));
    } catch (error) {
        logger.error('[Messaging] Send message error:', error);
        res.status(500).json({ error: error.message });
    }
}

/**
 * Send template message
 * POST /api/whatsapp/send-template
 * 
 * Templates can be sent outside the 24-hour window (that's the point).
 * Still enforces: opt-in consent, daily cap, template must be approved.
 */
async function sendTemplate(req, res) {
    try {
        const { conversationId, templateName, templateLanguage = 'en', parameters = [] } = req.body;

        if (!conversationId || !templateName) {
            return res.status(400).json({ error: 'Missing conversationId or templateName' });
        }

        // Get conversation
        const conversation = await conversationRepo.findById(conversationId);

        if (!conversation) {
            return res.status(404).json({ error: 'Conversation not found' });
        }

        // Get WhatsApp account
        const account = await whatsappAccountRepo.findByStoreId(conversation.storeId, true);

        if (!account || account.status !== 'ACTIVE') {
            return res.status(400).json({ error: 'WhatsApp not connected or suspended' });
        }

        // --- ENFORCEMENT: Template must be approved ---
        const template = await templateRepo.findByNameAndLanguage(
            conversation.storeId,
            templateName,
            templateLanguage
        );

        if (!template || (template.status !== 'APPROVED' && template.status !== 'approved')) {
            return res.status(422).json({
                error: 'TEMPLATE_NOT_APPROVED',
                message: `Template '${templateName}' is not approved. Current status: ${template?.status || 'NOT_FOUND'}`,
            });
        }

        // --- ENFORCEMENT: Opt-in consent ---
        const hasConsent = await consentRepo.hasActiveConsent(conversation.storeId, conversation.phoneNumber);
        if (!hasConsent) {
            return res.status(422).json({
                error: 'NO_OPT_IN',
                message: 'Patient has not opted in to WhatsApp messaging.',
            });
        }

        // --- ENFORCEMENT: Daily send cap ---
        const dailyCount = await whatsappQueueRepo.getDailySendCount(conversation.storeId);
        if (dailyCount >= (account.dailySendCap || 500)) {
            return res.status(429).json({
                error: 'DAILY_CAP_EXCEEDED',
                message: `Daily send limit of ${account.dailySendCap || 500} messages reached.`,
            });
        }

        // Build template components
        const components = [];

        if (parameters.length > 0) {
            components.push({
                type: 'body',
                parameters: parameters.map(p => ({ type: 'text', text: p })),
            });
        }

        // Send template
        const result = await whatsappService.sendTemplateMessage(
            account.phoneNumberId,
            conversation.phoneNumber,
            {
                name: templateName,
                language: templateLanguage,
                components,
            },
            account.accessToken
        );

        // Increment template usage
        await templateRepo.incrementUsage(template.id);

        // Save to database
        const message = await messageRepo.createOutbound({
            conversationId,
            storeId: conversation.storeId,
            providerMessageId: result.messages[0].id,
            wabaPhoneNumberId: account.phoneNumberId,
            type: 'template',
            templateName,
            templateLanguage,
            templateParams: parameters,
            from: account.phoneNumber,
            to: conversation.phoneNumber,
            status: 'sent',
            sentAt: new Date(),
        });

        // Update conversation - template sending reopens the window
        await conversationRepo.upsertByPhone(conversation.storeId, account.id, conversation.phoneNumber, {
            lastMessageBody: `[Template: ${templateName}]`,
            sessionActive: true,
        });

        res.json(ApiResponse.success({ success: true, message }));
    } catch (error) {
        logger.error('[Messaging] Send template error:', error);
        res.status(500).json({ error: error.message });
    }
}

/**
 * Update conversation status
 * PATCH /api/whatsapp/conversations/:id/status
 */
async function updateConversationStatus(req, res) {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!status) {
            return res.status(400).json({ error: 'Missing status' });
        }

        const conversation = await conversationRepo.updateStatus(id, status);

        res.json(ApiResponse.success({ success: true, conversation }));
    } catch (error) {
        logger.error('[Messaging] Update status error:', error);
        res.status(500).json({ error: error.message });
    }
}

/**
 * Assign conversation to agent
 * PATCH /api/whatsapp/conversations/:id/assign
 */
async function assignConversation(req, res) {
    try {
        const { id } = req.params;
        const { agentId } = req.body;

        const conversation = await conversationRepo.assignAgent(id, agentId);

        res.json(ApiResponse.success({ success: true, conversation }));
    } catch (error) {
        logger.error('[Messaging] Assign conversation error:', error);
        res.status(500).json({ error: error.message });
    }
}

/**
 * Check if the 24-hour messaging window has expired
 * @param {Date|null} lastCustomerMessageAt - Timestamp of last customer message
 * @returns {boolean} True if window expired or no customer message exists
 */
function is24HourWindowExpired(lastCustomerMessageAt) {
    if (!lastCustomerMessageAt) {
        return true; // No customer message = window never opened
    }

    const elapsed = Date.now() - new Date(lastCustomerMessageAt).getTime();
    return elapsed > SESSION_WINDOW_MS;
}

module.exports = {
    getConversations,
    getMessages,
    sendMessage,
    sendTemplate,
    updateConversationStatus,
    assignConversation,
};
