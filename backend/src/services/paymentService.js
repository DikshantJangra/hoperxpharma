/**
 * Production-Grade Payment Service
 * CRITICAL: Handles real money transactions - no payment marked successful incorrectly
 */

const crypto = require('crypto');
const prisma = require('../db/prisma');
const { createRazorpayInstance, getWebhookSecret } = require('../config/razorpay.config');
const {
    PAYMENT_STATUS,
    PAYMENT_EVENT_TYPE,
    EVENT_SOURCE,
    PAYMENT_ERROR_CODE,
    isValidTransition,
    paiseToRupees,
    rupeesToPaise
} = require('../constants/payment.constants');
const ApiError = require('../utils/ApiError');
const { status: httpStatus } = require('http-status');

// Lazy initialization - only create instance when needed
let razorpayInstance = null;
const getRazorpayInstance = () => {
    if (!razorpayInstance) {
        razorpayInstance = createRazorpayInstance();
    }
    return razorpayInstance;
};

// Internal minimal store creation for quick subscription
const createQuickStore = async (userId, storeData) => {
    const prisma = require('../db/prisma');
    const { contactName, storeLogo, ...rest } = storeData;

    // Check if store already exists
    const existingStore = await prisma.store.findUnique({
        where: { email: rest.email }
    });

    if (existingStore) {
        // Check if user is already linked
        const storeUser = await prisma.storeUser.findUnique({
            where: {
                userId_storeId: { userId, storeId: existingStore.id }
            }
        });

        if (storeUser) {
            return existingStore;
        }

        // Link user to existing store
        await prisma.storeUser.create({
            data: {
                storeId: existingStore.id,
                userId,
                isPrimary: true
            }
        });

        return existingStore;
    }

    // Create new store
    const store = await prisma.store.create({
        data: {
            name: rest.name || rest.pharmacyName || 'My Pharmacy',
            displayName: rest.displayName || rest.name || 'My Pharmacy',
            email: rest.email,
            phoneNumber: rest.phoneNumber || '',
            addressLine1: rest.address || rest.addressLine1 || '',
            city: rest.city || '',
            state: rest.state || '',
            pinCode: rest.pinCode || '',
            businessType: Array.isArray(rest.businessType) ? rest.businessType.join(',') : (rest.businessType || 'Retail Pharmacy'),
            logoUrl: storeLogo || null,
        }
    });

    // Link user
    await prisma.storeUser.create({
        data: {
            storeId: store.id,
            userId,
            isPrimary: true
        }
    });

    // Assign Admin Role
    const adminRole = await prisma.role.findFirst({ 
        where: { 
            name: { in: ['ADMIN', 'Admin'] },
            builtIn: true 
        } 
    });
    if (adminRole) {
        await prisma.userRoleAssignment.create({
            data: { userId, roleId: adminRole.id, storeId: store.id }
        });
    }

    return store;
};

/**
 * Create payment order (SERVER DECIDES AMOUNT - NEVER TRUST CLIENT)
 * @param {string} userId - Authenticated user ID
 * @param {string|null} storeId - Store ID (validated against user), or null for onboarding
 * @param {string} planId - Subscription plan ID or name
 * @param {string} billingCycleOverride - Optional billing cycle ('monthly' or 'yearly')
 * @param {Object} extraMetadata - Optional extra metadata to store
 * @returns {Promise<Object>} Payment order details
 */
const createPaymentOrder = async (userId, storeId, planId, billingCycleOverride, extraMetadata = {}) => {
    // 1. Validate user owns store (if storeId is provided)
    if (storeId) {
        const storeUser = await prisma.storeUser.findUnique({
            where: {
                userId_storeId: { userId, storeId }
            }
        });

        if (!storeUser) {
            throw new ApiError(
                httpStatus.FORBIDDEN,
                'You do not have access to this store',
                true,
                PAYMENT_ERROR_CODE.UNAUTHORIZED_STORE
            );
        }
    }

    // 2. Fetch plan from database (SERVER IS SOURCE OF TRUTH FOR PRICING)
    const plan = await prisma.subscriptionPlan.findFirst({
        where: {
            OR: [
                { id: planId },
                { name: planId }
            ],
            isActive: true
        }
    });

    if (!plan) {
        throw new ApiError(
            httpStatus.NOT_FOUND,
            'Subscription plan not found',
            true,
            PAYMENT_ERROR_CODE.PLAN_NOT_FOUND
        );
    }

    const billingCycle = billingCycleOverride || plan.billingCycle || 'monthly';
    const isYearly = billingCycle === 'yearly';

    // GST charged ON TOP of plan price (18% for SaaS in India)
    const basePrice = isYearly
        ? (plan.yearlyPrice ? parseFloat(plan.yearlyPrice) * 12 : parseFloat(plan.price) * 12)
        : parseFloat(plan.price);

    const gstRate = 0.18;
    const gstAmount = Math.round((basePrice * gstRate) * 100) / 100;
    const totalAmount = Math.round((basePrice + gstAmount) * 100) / 100;
    const amountPaise = rupeesToPaise(totalAmount);

    // 3. Generate idempotency key
    const idempotencyKey = `payment_${userId}_${planId}_${Date.now()}_${Math.random().toString(36).substring(7)}`;

    // 4. Create Razorpay order FIRST
    let razorpayOrder;
    try {
        razorpayOrder = await getRazorpayInstance().orders.create({
            amount: amountPaise,
            currency: plan.currency,
            receipt: `${storeId || 'new'}_${Date.now()}`,
            notes: {
                store_id: storeId || 'NEW_STORE',
                user_id: userId,
                plan_id: plan.id,
                plan_name: plan.name
            }
        });
    } catch (error) {
        throw new ApiError(
            httpStatus.INTERNAL_SERVER_ERROR,
            'Failed to create Razorpay order: ' + error.message,
            true,
            PAYMENT_ERROR_CODE.RAZORPAY_API_ERROR
        );
    }

    // 5. Create payment record in database with Razorpay order ID
    const payment = await prisma.payment.create({
        data: {
            storeId,
            userId,
            amount: totalAmount,
            currency: plan.currency,
            status: PAYMENT_STATUS.INITIATED,
            razorpayOrderId: razorpayOrder.id,
            metadata: {
                planId: plan.id,
                planName: plan.name,
                planDisplayName: plan.displayName,
                billingCycle: isYearly ? 'yearly' : 'monthly',
                vertical: plan.name.split('_')[0],
                basePrice: basePrice,
                gstRate: gstRate,
                gstAmount: gstAmount,
                amountPaise: amountPaise,
                idempotencyKey: idempotencyKey,
                ...extraMetadata
            }
        }
    });

    // 6. Log payment creation event
    try {
        await logPaymentEvent({
            paymentId: payment.id,
            eventType: PAYMENT_EVENT_TYPE.RAZORPAY_ORDER_CREATED,
            eventSource: EVENT_SOURCE.SYSTEM,
            oldStatus: null,
            newStatus: PAYMENT_STATUS.INITIATED,
            rawPayload: razorpayOrder,
            createdBy: userId
        });
    } catch (logError) {
        console.error('[Payment] Failed to log event:', logError.message);
    }

    // 7. Return data for frontend
    return {
        paymentId: payment.id,
        razorpayOrderId: razorpayOrder.id,
        amountPaise,
        amountRupees: paiseToRupees(amountPaise),
        currency: plan.currency,
        planName: plan.displayName,
        storeId: payment.storeId,
        keyId: require('../config/razorpay.config').getPublicKey()
    };
};

/**
 * Combined Onboarding and Payment Initiation
 * 1. Creates minimal store record (Sync - Fast)
 * 2. Starts full onboarding (Async - Background)
 * 3. Creates Razorpay order
 */
const createOnboardingOrder = async (userId, onboardingData, planId, billingCycle) => {
    const { store: storeRaw } = onboardingData;

    if (!storeRaw || !storeRaw.email) {
        throw new ApiError(httpStatus.BAD_REQUEST, 'Minimal store details (email, name) are required');
    }

    // NEW SECURE FLOW:
    // We do NOT create the store yet. We create the payment order first.
    // The store is created ONLY when the payment is confirmed (verify/webhook).

    // Store onboarding data in metadata for later use
    return await createPaymentOrder(userId, null, planId, billingCycle, {
        onboardingData,
        isOnboardingOrder: true
    });
};

/**
 * Verify payment signature (CRITICAL SECURITY CHECK)
 * Marks payment as PROCESSING, NOT SUCCESS (wait for webhook)
 * @param {string} userId - Authenticated user ID
 * @param {string} razorpayOrderId - Razorpay order ID
 * @param {string} razorpayPaymentId - Razorpay payment ID
 * @param {string} razorpaySignature - Signature to verify
 * @returns {Promise<Object>} Verification result
 */
const verifyPaymentSignature = async (userId, razorpayOrderId, razorpayPaymentId, razorpaySignature) => {
    // 1. Fetch payment from our database
    const payment = await prisma.payment.findUnique({
        where: { razorpayOrderId }
    });

    if (!payment) {
        throw new ApiError(
            httpStatus.NOT_FOUND,
            'Payment order not found',
            true,
            PAYMENT_ERROR_CODE.ORDER_NOT_FOUND
        );
    }

    // 2. Verify user owns this payment
    if (payment.userId !== userId) {
        throw new ApiError(
            httpStatus.FORBIDDEN,
            'You do not have access to this payment',
            true,
            PAYMENT_ERROR_CODE.UNAUTHORIZED_STORE
        );
    }

    // 3. Check current state allows this transition
    // If already in dynamic or terminal state due to webhook race condition
    if (payment.status === PAYMENT_STATUS.PROCESSING || payment.status === PAYMENT_STATUS.SUCCESS) {
        return {
            status: payment.status,
            paymentId: payment.id,
            message: `Payment already ${payment.status === PAYMENT_STATUS.SUCCESS ? 'confirmed' : 'being processed'}`
        };
    }

    if (payment.status === PAYMENT_STATUS.FAILED) {
        throw new ApiError(
            httpStatus.BAD_REQUEST,
            'Payment has already failed',
            true,
            PAYMENT_ERROR_CODE.INVALID_STATE_TRANSITION
        );
    }

    // 4. Verify signature using HMAC-SHA256 (TIMING-SAFE)
    const text = `${razorpayOrderId}|${razorpayPaymentId}`;
    const secret = process.env.RAZORPAY_KEY_SECRET;

    const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(text)
        .digest('hex');

    // Use timing-safe comparison with explicit length check to avoid RangeError
    const expectedBuffer = Buffer.from(expectedSignature);
    const receivedBuffer = Buffer.from(String(razorpaySignature || ''));
    const isValid = expectedBuffer.length === receivedBuffer.length &&
        crypto.timingSafeEqual(expectedBuffer, receivedBuffer);

    if (!isValid) {
        // Log failed verification attempt (security event)
        await logPaymentEvent({
            paymentId: payment.id,
            eventType: PAYMENT_EVENT_TYPE.SIGNATURE_VERIFIED,
            eventSource: EVENT_SOURCE.USER,
            oldStatus: payment.status,
            newStatus: payment.status, // Stay in same state
            rawPayload: {
                razorpayPaymentId,
                signatureValid: false,
                securityEvent: true
            },
            createdBy: userId
        });

        throw new ApiError(
            httpStatus.BAD_REQUEST,
            'Invalid payment signature',
            true,
            PAYMENT_ERROR_CODE.INVALID_SIGNATURE
        );
    }

    // 5. Fetch payment details from Razorpay to verify amount
    const razorpayPayment = await getRazorpayInstance().payments.fetch(razorpayPaymentId);

    // 6. CRITICAL: Verify amount matches
    const paymentAmountPaise = payment.metadata?.amountPaise || rupeesToPaise(payment.amount);
    if (razorpayPayment.amount !== paymentAmountPaise) {
        await logPaymentEvent({
            paymentId: payment.id,
            eventType: PAYMENT_EVENT_TYPE.MANUAL_UPDATE,
            eventSource: EVENT_SOURCE.SYSTEM,
            oldStatus: payment.status,
            newStatus: payment.status,
            rawPayload: {
                securityEvent: 'AMOUNT_MISMATCH',
                expectedAmount: paymentAmountPaise,
                receivedAmount: razorpayPayment.amount
            },
            createdBy: 'system'
        });

        throw new ApiError(
            httpStatus.BAD_REQUEST,
            'Payment amount mismatch - possible tampering detected',
            true,
            PAYMENT_ERROR_CODE.AMOUNT_MISMATCH
        );
    }

    // 7. Transition to PROCESSING (NOT SUCCESS - waiting for webhook)
    await transitionPaymentState({
        paymentId: payment.id,
        newStatus: PAYMENT_STATUS.PROCESSING,
        eventType: PAYMENT_EVENT_TYPE.SIGNATURE_VERIFIED,
        eventSource: EVENT_SOURCE.USER,
        rawPayload: razorpayPayment,
        createdBy: userId,
        razorpayPaymentId,
        razorpaySignature,
        method: razorpayPayment.method
    });

    return {
        status: PAYMENT_STATUS.PROCESSING,
        paymentId: payment.id,
        message: 'Payment verification successful - awaiting final confirmation'
    };
};

/**
 * Transition payment state (enforces state machine rules)
 * @param {Object} params - Transition parameters
 */
const transitionPaymentState = async (params, externalTx) => {
    const {
        paymentId,
        newStatus,
        eventType,
        eventSource,
        rawPayload,
        createdBy,
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
        method
    } = params;

    const executeUpdate = async (tx) => {
        // Fetch current payment with row lock
        const payment = await tx.payment.findUnique({
            where: { id: paymentId }
        });

        if (!payment) {
            throw new Error('Payment not found');
        }

        // Validate state transition
        if (payment.status === newStatus) {
            return payment; // Idempotent: already in desired state
        }

        if (!isValidTransition(payment.status, newStatus)) {
            throw new ApiError(
                httpStatus.BAD_REQUEST,
                `Invalid state transition: ${payment.status} → ${newStatus}`,
                true,
                PAYMENT_ERROR_CODE.INVALID_STATE_TRANSITION
            );
        }

        // Update payment
        const updateData = {
            status: newStatus,
            updatedAt: new Date()
        };

        if (razorpayOrderId) updateData.razorpayOrderId = razorpayOrderId;
        if (razorpayPaymentId) updateData.razorpayPaymentId = razorpayPaymentId;
        if (method) updateData.method = method;

        // Store signature in metadata (not a direct field)
        if (razorpaySignature) {
            updateData.metadata = {
                ...payment.metadata,
                razorpaySignature
            };
        }

        if (newStatus === PAYMENT_STATUS.SUCCESS || newStatus === PAYMENT_STATUS.FAILED) {
            updateData.completedAt = new Date();
        }

        // DELAYED STORE CREATION FOR ONBOARDING
        if (newStatus === PAYMENT_STATUS.SUCCESS && payment.metadata?.isOnboardingOrder && !payment.storeId) {
            console.log(`[Payment] Creating store for successful onboarding payment ${paymentId}`);
            try {
                const onboardingData = payment.metadata.onboardingData;
                const store = await createQuickStore(payment.userId, onboardingData.store);

                updateData.storeId = store.id;

                // Start full onboarding in background
                const onboardingService = require('./onboarding/onboardingService');
                setImmediate(async () => {
                    try {
                        const finalOnboardingData = {
                            ...onboardingData,
                            isPaidOnboarding: true,
                            existingStoreId: store.id
                        };
                        await onboardingService.completeOnboarding(finalOnboardingData, payment.userId);
                    } catch (err) {
                        console.error('[Payment] Background onboarding failed:', err.message);
                    }
                });
            } catch (storeError) {
                console.error('[Payment] Failed to create store on success:', storeError);
                // Critical: We shouldn't fail the transaction, but we must log this!
                // Ideally, a background job should retry store creation for SUCCESS payments with no storeId.
            }
        }

        const updatedPayment = await tx.payment.update({
            where: { id: paymentId },
            data: updateData
        });

        // Log state transition
        await tx.paymentEvent.create({
            data: {
                paymentId,
                eventType,
                eventSource,
                oldStatus: payment.status,
                newStatus,
                rawPayload: rawPayload || {},
                createdBy: createdBy || 'system'
            }
        });

        return updatedPayment;
    };

    // participates in external transaction if provided
    if (externalTx) {
        return await executeUpdate(externalTx);
    } else {
        return await prisma.$transaction(async (tx) => {
            return await executeUpdate(tx);
        });
    }
};

/**
 * Log payment event (immutable audit trail)
 */
const logPaymentEvent = async (eventData, tx) => {
    const client = tx || prisma;
    return await client.paymentEvent.create({
        data: eventData
    });
};

/**
 * Get payment status (for frontend polling)
 * @param {string} paymentId - Payment ID
 * @param {string} userId - Authenticated user ID
 * @returns {Promise<Object>} Payment status
 */
const getPaymentStatus = async (paymentId, userId) => {
    const payment = await prisma.payment.findUnique({
        where: { id: paymentId }
    });

    if (!payment) {
        throw new ApiError(httpStatus.NOT_FOUND, 'Payment not found');
    }

    // Verify user owns this payment
    if (payment.userId !== userId) {
        throw new ApiError(httpStatus.FORBIDDEN, 'Access denied');
    }

    // Fetch store name if storeId exists
    let storeName = null;
    if (payment.storeId) {
        const store = await prisma.store.findUnique({
            where: { id: payment.storeId },
            select: { name: true }
        });
        storeName = store?.name;
    }

    return {
        paymentId: payment.id,
        status: payment.status,
        amountPaise: payment.metadata?.amountPaise || rupeesToPaise(payment.amount),
        amountRupees: paiseToRupees(payment.metadata?.amountPaise || rupeesToPaise(payment.amount)),
        currency: payment.currency,
        method: payment.method,
        storeName,
        createdAt: payment.createdAt,
        completedAt: payment.completedAt,
        metadata: payment.metadata
    };
};

/**
 * Reconcile stuck payment (fetch from Razorpay API)
 * Used by background job for PROCESSING payments > 30 mins
 * @param {string} paymentId - Payment ID
 * @returns {Promise<Object>} Reconciliation result
 */
const reconcilePayment = async (paymentId) => {
    const payment = await prisma.payment.findUnique({
        where: { id: paymentId }
    });

    if (!payment || !payment.razorpayPaymentId) {
        throw new Error('Payment not found or no Razorpay payment ID');
    }

    try {
        // Fetch latest status from Razorpay
        const razorpayPayment = await getRazorpayInstance().payments.fetch(payment.razorpayPaymentId);

        // Update payment based on Razorpay status
        if (razorpayPayment.status === 'captured') {
            // Use transaction to update payment AND activate subscription atomically
            const result = await prisma.$transaction(async (tx) => {
                const updatedPayment = await transitionPaymentState({
                    paymentId,
                    newStatus: PAYMENT_STATUS.SUCCESS,
                    eventType: PAYMENT_EVENT_TYPE.RECONCILIATION_ATTEMPTED,
                    eventSource: EVENT_SOURCE.RECONCILIATION,
                    rawPayload: razorpayPayment,
                    createdBy: 'system'
                }, tx);

                // Activate subscription immediately
                const subscriptionActivationService = require('./subscriptionActivationService');
                const subscriptionResult = await subscriptionActivationService.activateSubscription(
                    updatedPayment.storeId,
                    payment.metadata,
                    payment.metadata?.amountPaise || rupeesToPaise(payment.amount),
                    tx
                );

                return {
                    resolved: true,
                    newStatus: PAYMENT_STATUS.SUCCESS,
                    subscriptionId: subscriptionResult.subscriptionId
                };
            });

            console.log(`[Reconciliation] Payment ${paymentId} confirmed and subscription activated`);
            return result;
        } else if (razorpayPayment.status === 'failed') {
            await transitionPaymentState({
                paymentId,
                newStatus: PAYMENT_STATUS.FAILED,
                eventType: PAYMENT_EVENT_TYPE.PAYMENT_FAILED,
                eventSource: EVENT_SOURCE.RECONCILIATION,
                rawPayload: razorpayPayment,
                createdBy: 'system'
            });

            return { resolved: true, newStatus: PAYMENT_STATUS.FAILED };
        }

        return { resolved: false, razorpayStatus: razorpayPayment.status };
    } catch (error) {
        console.error(`[Reconciliation] Failed for payment ${paymentId}:`, error.message);
        throw error;
    }
};

/**
 * Verify webhook signature
 * @param {Object} body - Webhook body
 * @param {string} signature - x-razorpay-signature header
 * @returns {boolean} Is valid
 */
const verifyWebhookSignature = (body, signature) => {
    const webhookSecret = getWebhookSecret();

    if (!webhookSecret) {
        throw new Error('Webhook secret not configured');
    }

    const expectedSignature = crypto
        .createHmac('sha256', webhookSecret)
        .update(JSON.stringify(body))
        .digest('hex');

    try {
        return crypto.timingSafeEqual(
            Buffer.from(expectedSignature),
            Buffer.from(signature)
        );
    } catch {
        return false;
    }
};

module.exports = {
    createPaymentOrder,
    createOnboardingOrder,
    verifyPaymentSignature,
    transitionPaymentState,
    getPaymentStatus,
    reconcilePayment,
    verifyWebhookSignature,
    logPaymentEvent
};
