const { PAYMENT_STATUS } = require('../constants/payment.constants');
const logger = require('../config/logger');

/**
 * Activate or renew subscription (ATOMIC TRANSACTION)
 * @param {string} storeId - Store ID
 * @param {Object} metadata - Payment metadata (planId, billingCycle, etc.)
 * @param {number} amountPaise - Amount paid in paise
 * @param {Object} tx - Prisma transaction client (optional)
 * @returns {Promise<Object>} Activation result
 */
const activateSubscription = async (storeId, metadata, amountPaise, tx) => {
    logger.info(`Activating subscription for store ${storeId}`, { metadata, amountPaise });
    // Use transaction if provided, otherwise create new one
    const prismaClient = tx || require('../db/prisma');

    const executeActivation = async (client) => {
        // Destructure metadata and define required constants
        const { planId, billingCycle, vertical, planName } = metadata;
        logger.info(`Execution activation for ${planName} (${planId})`, { billingCycle, vertical });
        const status = 'ACTIVE';
        const now = new Date();
        const periodDates = calculatePeriodDates(billingCycle, now);

        // Resolve active verticals (modules like RETAIL, WHOLESALE)
        // 1. From metadata (payment selection)
        // 2. Fallback: current store business types mapping
        // 3. Final fallback: retail
        let activeVerticals = [];

        const normalizeVertical = (v) => {
            if (!v) return null;
            const t = v.toLowerCase();
            if (t.includes('retail') || t.includes('starter') || t.includes('growth') || t.includes('scale')) return 'RETAIL';
            if (t.includes('wholesale')) return 'WHOLESALE';
            if (t.includes('hospital')) return 'HOSPITAL';
            if (t.includes('multi') || t.includes('chain')) return 'MULTICHAIN';
            return v.toUpperCase();
        };

        if (vertical) {
            const rawVerticals = Array.isArray(vertical) ? vertical : [vertical];
            activeVerticals = rawVerticals.map(v => normalizeVertical(v)).filter(Boolean);

            // Scalability: If GROWTH or SCALE, and they didn't get MULTICHAIN, but plan might include it
            const hasMultiPath = rawVerticals.some(v => v.toLowerCase().includes('scale') || v.toLowerCase().includes('chain'));
            if (hasMultiPath) {
                if (!activeVerticals.includes('MULTICHAIN')) activeVerticals.push('MULTICHAIN');
            }
        }

        // If still empty or we want to merge with store types
        const store = await client.store.findUnique({ where: { id: storeId }, select: { businessType: true } });
        if (store?.businessType) {
            const types = store.businessType.split(',').map(s => s.trim());
            types.forEach(type => {
                const norm = normalizeVertical(type);
                if (norm && !activeVerticals.includes(norm)) {
                    activeVerticals.push(norm);
                }
            });
        }

        if (activeVerticals.length === 0) {
            activeVerticals = ['RETAIL'];
        }

        // Upsert subscription
        const subscription = await client.subscription.upsert({
            where: { storeId },
            update: {
                status,
                currentPeriodStart: periodDates.start,
                currentPeriodEnd: periodDates.end,
                trialEndsAt: null,
                autoRenew: true,
                planId,
                activeVerticals,
                billingCycle,
                monthlyAmount: calculateMonthlyAmount(amountPaise, billingCycle),
                updatedAt: now
            },
            create: {
                storeId,
                status,
                currentPeriodStart: periodDates.start,
                currentPeriodEnd: periodDates.end,
                trialEndsAt: null,
                autoRenew: true,
                planId,
                activeVerticals,
                billingCycle,
                monthlyAmount: calculateMonthlyAmount(amountPaise, billingCycle)
            }
        });

        // Create or update usage quota
        await client.usageQuota.upsert({
            where: { subscriptionId: subscription.id },
            update: {
                resetsAt: periodDates.end,
                updatedAt: now
            },
            create: {
                subscriptionId: subscription.id,
                patientCountUsed: 0,
                prescriptionCountUsed: 0,
                storageMbUsed: 0,
                resetsAt: periodDates.end
            }
        });

        console.log(`[Subscription] Activated ${planName} for store ${storeId}`);

        return {
            subscriptionId: subscription.id,
            status: subscription.status,
            currentPeriodEnd: subscription.currentPeriodEnd
        };
    };

    // Execute with or without transaction
    if (tx) {
        return await executeActivation(tx);
    } else {
        return await require('../db/prisma').$transaction(async (txClient) => {
            return await executeActivation(txClient);
        });
    }
};

/**
 * Calculate billing period dates
 * @param {string} billingCycle - 'monthly' or 'yearly'
 * @param {Date} startDate - Start date (default: now)
 * @returns {Object} { start, end }
 */
const calculatePeriodDates = (billingCycle, startDate = new Date()) => {
    const start = new Date(startDate);
    const end = new Date(startDate);

    if (billingCycle === 'yearly') {
        end.setFullYear(end.getFullYear() + 1);
    } else {
        // Default to monthly
        end.setMonth(end.getMonth() + 1);
    }

    return { start, end };
};

/**
 * Calculate monthly amount from total amount and billing cycle
 * @param {number} amountPaise - Total amount paid in paise
 * @param {string} billingCycle - 'monthly' or 'yearly'
 * @returns {number} Monthly amount in rupees (Decimal)
 */
const calculateMonthlyAmount = (amountPaise, billingCycle) => {
    const amountRupees = amountPaise / 100;

    if (billingCycle === 'yearly') {
        return amountRupees / 12;
    }

    return amountRupees;
};

/**
 * Deactivate subscription (for refunds or cancellations)
 * @param {string} storeId - Store ID
 * @param {string} reason - Reason for deactivation
 * @returns {Promise<Object>} Deactivation result
 */
const deactivateSubscription = async (storeId, reason) => {
    const prisma = require('../db/prisma');

    const subscription = await prisma.subscription.update({
        where: { storeId },
        data: {
            status: 'CANCELLED',
            autoRenew: false,
            updatedAt: new Date()
        }
    });

    console.log(`[Subscription] Deactivated for store ${storeId}: ${reason}`);

    return {
        subscriptionId: subscription.id,
        status: subscription.status
    };
};

/**
 * Get subscription details
 * @param {string} storeId - Store ID
 * @returns {Promise<Object>} Subscription details
 */
const getSubscription = async (storeId) => {
    const prisma = require('../db/prisma');

    const subscription = await prisma.subscription.findUnique({
        where: { storeId },
        include: {
            plan: true,
            usageQuota: true
        }
    });

    if (!subscription) {
        return null;
    }

    return {
        id: subscription.id,
        status: subscription.status,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
        autoRenew: subscription.autoRenew,
        plan: subscription.plan,
        usageQuota: subscription.usageQuota
    };
};

module.exports = {
    activateSubscription,
    deactivateSubscription,
    getSubscription,
    calculatePeriodDates,
    calculateMonthlyAmount
};
