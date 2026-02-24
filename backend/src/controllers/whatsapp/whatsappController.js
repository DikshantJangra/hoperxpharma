/**
 * WhatsApp Controller
 * Handles WhatsApp Business integration endpoints
 * Multi-tenant: Each store connects their own WABA
 */

const whatsappAccountRepo = require('../../repositories/whatsappAccountRepository');
const conversationRepo = require('../../repositories/conversationRepository');
const messageRepo = require('../../repositories/messageRepository');
const logger = require('../../config/logger');
const whatsappService = require('../../services/whatsappService');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../middlewares/asyncHandler');

/**
 * Store temporary token from Embedded Signup
 * POST /api/whatsapp/connect
 */
async function handleEmbeddedSignup(req, res) {
    try {
        const { tempToken, storeId } = req.body;

        if (!tempToken || !storeId) {
            return res.status(400).json({ error: 'Missing tempToken or storeId' });
        }

        logger.info(`[WhatsApp] Storing tempToken for ${storeId}. Length: ${tempToken.length}, Prefix: ${tempToken.substring(0, 10)}...`);

        // Store temporary token
        await whatsappAccountRepo.upsertWhatsAppAccount(storeId, {
            tempToken,
            status: 'TEMP_STORED',
        });

        res.json(ApiResponse.success({ success: true }, 'Temporary token stored'));
    } catch (error) {
        logger.error('[WhatsApp] Embedded signup error:', error);
        res.status(500).json({ error: error.message });
    }
}

/**
 * Finalize WhatsApp setup - fetch WABA, subscribe webhook
 * POST /api/whatsapp/finalize
 */
async function finalizeSetup(req, res) {
    try {
        const { storeId } = req.body;

        if (!storeId) {
            return res.status(400).json({ error: 'Missing storeId' });
        }

        // Get account with decrypted temp token
        const account = await whatsappAccountRepo.findByStoreId(storeId, true);

        if (!account || !account.tempToken) {
            return res.status(404).json({ error: 'No temporary token found. Please reconnect.' });
        }

        logger.info(`[WhatsApp] Finalizing setup for ${storeId}. Token Length: ${account.tempToken.length}, Prefix: ${account.tempToken.substring(0, 10)}...`);

        // Fetch WABA info from Meta
        const wabaInfo = await whatsappService.getWABAInfo(account.tempToken);
        const wabaId = wabaInfo.id;

        // Get phone numbers
        const phoneNumbers = await whatsappService.getPhoneNumbers(wabaId, account.tempToken);

        if (!phoneNumbers.length) {
            await whatsappAccountRepo.updateStatus(storeId, 'NO_PHONE');
            return res.status(400).json({
                error: 'No phone number registered. Please add and verify a phone number in Meta Business Manager.',
                status: 'NO_PHONE'
            });
        }

        const phone = phoneNumbers[0];
        const phoneNumberId = phone.id;
        const phoneNumber = phone.display_phone_number;

        // Check if phone needs verification
        if (phone.code_verification_status !== 'VERIFIED') {
            await whatsappAccountRepo.upsertWhatsAppAccount(storeId, {
                wabaId,
                phoneNumberId,
                phoneNumber,
                accessToken: account.tempToken,
                status: 'NEEDS_VERIFICATION',
            });

            return res.json(ApiResponse.success({
                status: 'NEEDS_VERIFICATION',
                phoneNumber,
                phoneNumberId,
            }, 'Phone verification required'));
        }

        // Subscribe webhook
        try {
            await whatsappService.subscribeWebhook(wabaId, account.tempToken);
        } catch (webhookError) {
            logger.error('[WhatsApp] Webhook subscription failed:', webhookError);
            // Continue anyway, can retry later
        }

        // Update account with full info
        await whatsappAccountRepo.upsertWhatsAppAccount(storeId, {
            wabaId,
            phoneNumberId,
            phoneNumber,
            accessToken: account.tempToken, // Will be encrypted
            tempToken: null,
            status: 'ACTIVE',
            businessDisplayName: wabaInfo.name || null,
        });

        res.json(ApiResponse.success({
            status: 'ACTIVE',
            wabaId,
            phoneNumberId,
            phoneNumber,
            businessName: wabaInfo.name,
        }));
    } catch (error) {
        logger.error('[WhatsApp] Finalize setup error:', error);
        res.status(500).json({ error: error.message });
    }
}

/**
 * Manual token setup (fallback)
 * POST /api/whatsapp/manual-token
 */
async function manualTokenSetup(req, res) {
    try {
        const { storeId, systemToken } = req.body;

        if (!storeId || !systemToken) {
            return res.status(400).json({ error: 'Missing storeId or systemToken' });
        }

        // Validate token by fetching WABA info
        const wabaInfo = await whatsappService.getWABAInfo(systemToken);
        const wabaId = wabaInfo.id;

        const phoneNumbers = await whatsappService.getPhoneNumbers(wabaId, systemToken);

        if (!phoneNumbers.length) {
            return res.status(400).json({ error: 'No phone numbers found on this WABA' });
        }

        const phone = phoneNumbers[0];

        // Subscribe webhook
        await whatsappService.subscribeWebhook(wabaId, systemToken);

        // Store account
        await whatsappAccountRepo.upsertWhatsAppAccount(storeId, {
            wabaId,
            phoneNumberId: phone.id,
            phoneNumber: phone.display_phone_number,
            accessToken: systemToken,
            status: 'ACTIVE',
            businessDisplayName: wabaInfo.name,
        });

        res.json(ApiResponse.success({ success: true }, 'WhatsApp connected successfully'));
    } catch (error) {
        logger.error('[WhatsApp] Manual token setup error:', error);
        res.status(500).json({ error: error.message });
    }
}

/**
 * Get connection status for store
 * GET /api/whatsapp/status/:storeId
 */
const getStatus = asyncHandler(async (req, res) => {
    try {
        const { storeId } = req.params;
        console.log(`[WhatsApp] Status check for store ${storeId}`);

        const account = await whatsappAccountRepo.findByStoreId(storeId, false);

        if (!account) {
            console.log(`[WhatsApp] No account found for store ${storeId}`);
            return res.json(ApiResponse.success({ connected: false, status: 'DISCONNECTED' }));
        }

        const responseData = {
            connected: account.status === 'ACTIVE',
            status: account.status,
            phoneNumber: account.phoneNumber,
            phoneNumberId: account.phoneNumberId,
            businessVerified: account.businessVerified,
            businessName: account.businessDisplayName,
            lastWebhookAt: account.lastWebhookReceivedAt,
            qualityRating: account.qualityRating || 'green',
            dailySendCap: account.dailySendCap || 500,
            messagingLimitTier: account.messagingLimitTier || null,
        };

        console.log(`[WhatsApp] Returning status ${account.status} for store ${storeId}`);
        res.json(ApiResponse.success(responseData));
    } catch (error) {
        logger.error('[WhatsApp] Get status error:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Request/Resend phone OTP
 * POST /api/whatsapp/request-code
 */
async function requestCode(req, res) {
    try {
        const { storeId, method = 'SMS' } = req.body;

        if (!storeId) {
            return res.status(400).json({ error: 'Missing storeId' });
        }

        const account = await whatsappAccountRepo.findByStoreId(storeId, true);

        if (!account || !account.phoneNumberId) {
            return res.status(404).json({ error: 'No phone number to verify' });
        }

        const token = account.accessToken || account.tempToken;
        if (!token) {
            return res.status(401).json({ error: 'WhatsApp authentication token is missing. Please reconnect.' });
        }

        // Sandbox Bypass: Meta Test Numbers don't receive SMS
        const isTestNumber = account.phoneNumber?.startsWith('1555') || account.phoneNumberId === '967773033081568';
        if (isTestNumber) {
            logger.info(`[WhatsApp] Bypassing requestCode for test number: ${account.phoneNumber}`);
            return res.json(ApiResponse.success({ success: true, isTestMode: true }, 'Test mode: No SMS sent, proceed with any code (e.g. 000000)'));
        }

        // Request OTP from Meta
        await whatsappService.requestCode(account.phoneNumberId, token, method);

        res.json(ApiResponse.success({ success: true }, `Verification code sent via ${method}`));
    } catch (error) {
        logger.error('[WhatsApp] Request code error:', error);
        res.status(400).json({
            error: error.message,
            debug: {
                storeId,
                hasAccount: !!account,
                hasPhoneId: !!account?.phoneNumberId,
                status: account?.status
            }
        });
    }
}

/**
 * Verify phone OTP
 * POST /api/whatsapp/verify-phone
 */
async function verifyPhone(req, res) {
    try {
        const { storeId, code } = req.body;

        if (!storeId || !code) {
            return res.status(400).json({ error: 'Missing storeId or code' });
        }

        const account = await whatsappAccountRepo.findByStoreId(storeId, true);

        if (!account || !account.phoneNumberId) {
            return res.status(404).json({ error: 'No phone number to verify' });
        }

        const token = account.accessToken || account.tempToken;
        if (!token) {
            return res.status(401).json({ error: 'WhatsApp authentication token is missing. Please reconnect.' });
        }

        // Sandbox Bypass: Meta Test Numbers don't receive SMS
        const isTestNumber = account.phoneNumber?.startsWith('1555') || account.phoneNumberId === '967773033081568';

        if (!isTestNumber) {
            // Verify OTP with Meta
            await whatsappService.verifyPhoneOTP(account.phoneNumberId, code, token);
        } else {
            logger.info(`[WhatsApp] Bypassing OTP verification for test number: ${account.phoneNumber}`);
        }

        // Update status to active
        await whatsappAccountRepo.updateStatus(storeId, 'ACTIVE');

        res.json(ApiResponse.success({ success: true }, 'Phone verified successfully'));
    } catch (error) {
        logger.error('[WhatsApp] Phone verification error:', error);
        res.status(400).json({ error: error.message });
    }
}

/**
 * Disconnect WhatsApp account
 * DELETE /api/whatsapp/disconnect/:storeId
 */
async function disconnect(req, res) {
    try {
        const { storeId } = req.params;

        await whatsappAccountRepo.deleteAccount(storeId);

        res.json(ApiResponse.success({ success: true }, 'WhatsApp disconnected'));
    } catch (error) {
        logger.error('[WhatsApp] Disconnect error:', error);
        res.status(500).json({ error: error.message });
    }
}

/**
 * Send test message to verify connection
 * POST /api/whatsapp/test-message/:storeId
 */
async function sendTestMessage(req, res) {
    try {
        const { storeId } = req.params;
        const { phoneNumber, type = 'text' } = req.body;

        if (!phoneNumber) {
            return res.status(400).json({ error: 'Phone number is required' });
        }

        const account = await whatsappAccountRepo.findByStoreId(storeId, true);

        if (!account || account.status !== 'ACTIVE') {
            return res.status(400).json({ error: 'WhatsApp not connected or not active' });
        }

        let result;
        let messageBody;
        logger.info(`[WhatsApp] Sending test message to ${phoneNumber} (Type: ${type}) for store ${storeId}`);

        if (type === 'template') {
            messageBody = '[Test Template: hello_world]';
            // Send standard Meta hello_world template
            result = await whatsappService.sendTemplateMessage(
                account.phoneNumberId,
                phoneNumber,
                { name: 'hello_world', language: 'en_US' },
                account.accessToken
            );
        } else {
            messageBody = 'HopeRx WhatsApp setup successful! Your connection is working.';
            // Send custom text message
            result = await whatsappService.sendTextMessage(
                account.phoneNumberId,
                phoneNumber,
                messageBody,
                account.accessToken
            );
        }

        // --- NEW: Record in DB so it shows up in Inbox ---
        try {
            const providerMessageId = result?.messages?.[0]?.id;
            if (providerMessageId) {
                // Upsert conversation
                const conversation = await conversationRepo.upsertByPhone(
                    storeId,
                    account.id,
                    phoneNumber,
                    {
                        lastMessageBody: messageBody,
                        sessionActive: true, // Test message often opens/re-opens windows in sandbox
                    }
                );

                // Save message
                await messageRepo.createOutbound({
                    conversationId: conversation.id,
                    storeId,
                    providerMessageId,
                    wabaPhoneNumberId: account.phoneNumberId,
                    type,
                    body: messageBody,
                    from: account.phoneNumber || 'TEST-SENDER',
                    to: phoneNumber,
                    status: 'sent',
                    sentAt: new Date(),
                });

                logger.info(`[WhatsApp] Recorded test message in DB for conversation ${conversation.id}`);
            }
        } catch (dbError) {
            logger.error('[WhatsApp] Failed to record test message in DB:', dbError);
            // Don't fail the response if just DB recording failed
        }

        logger.info(`[WhatsApp] Test message sent successfully. Meta Response ID: ${result?.messages?.[0]?.id || 'N/A'}`);

        res.json(ApiResponse.success({
            success: true,
            to: phoneNumber,
            type,
            whatsappResponse: result
        }, 'Test message sent successfully'));
    } catch (error) {
        logger.error('[WhatsApp] Test message error:', error);
        res.status(500).json({ error: error.message });
    }
}

module.exports = {
    handleEmbeddedSignup,
    finalizeSetup,
    manualTokenSetup,
    getStatus,
    verifyPhone,
    requestCode,
    disconnect,
    sendTestMessage,
};
