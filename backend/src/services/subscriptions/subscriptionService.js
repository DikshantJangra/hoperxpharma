const subscriptionRepository = require('../../repositories/subscriptionRepository');
const ApiError = require('../../utils/ApiError');
const logger = require('../../config/logger');

/**
 * Subscription Service - Business logic for subscription management
 */
class SubscriptionService {
    /**
     * Get all available plans
     */
    async getPlans() {
        return await subscriptionRepository.getPlans();
    }

    /**
     * Get plan by name
     */
    async getPlanByName(name) {
        return await subscriptionRepository.getPlanByName(name);
    }

    /**
     * Get store subscription
     */
    async getStoreSubscription(storeId) {
        const subscription = await subscriptionRepository.getStoreSubscription(storeId);

        if (!subscription) {
            throw ApiError.notFound('No subscription found for this store');
        }

        return subscription;
    }

    /**
     * Create or update subscription
     */
    async updateSubscription(storeId, planId) {
        const plan = await subscriptionRepository.getPlanById(planId);

        if (!plan) {
            throw ApiError.notFound('Subscription plan not found');
        }

        const existingSubscription = await subscriptionRepository.getStoreSubscription(storeId);

        const startDate = new Date();
        const endDate = new Date();

        const isTrial = plan.name === 'free_trial';
        const status = isTrial ? 'TRIAL' : 'ACTIVE';

        // Calculate end date
        if (isTrial) {
            endDate.setDate(endDate.getDate() + 14);
        } else if (plan.billingCycle === 'monthly') {
            endDate.setMonth(endDate.getMonth() + 1);
        } else if (plan.billingCycle === 'yearly') {
            endDate.setFullYear(endDate.getFullYear() + 1);
        }

        const subscriptionData = {
            storeId,
            planId,
            status,
            currentPeriodStart: startDate,
            currentPeriodEnd: endDate,
            trialEndsAt: isTrial ? endDate : null
        };

        let subscription;
        if (existingSubscription) {
            subscription = await subscriptionRepository.updateSubscription(existingSubscription.id, subscriptionData);
            logger.info(`Subscription updated for store ${storeId} to plan ${plan.name}`);
        } else {
            subscription = await subscriptionRepository.createSubscription(subscriptionData);
            logger.info(`Subscription created for store ${storeId}: ${plan.name}`);
        }

        return subscription;
    }

    /**
     * Get subscription usage
     */
    async getUsage(storeId) {
        const subscription = await subscriptionRepository.getStoreSubscription(storeId);

        if (!subscription) {
            throw ApiError.notFound('No subscription found');
        }

        const usage = await subscriptionRepository.getUsage(storeId);
        const plan = subscription.plan;

        return {
            usage,
            limits: {
                patients: plan.patientLimit,
                prescriptions: plan.prescriptionLimit,
                storageGB: plan.storageLimit,
            },
            percentages: {
                patients: (usage.patients / plan.patientLimit) * 100,
                prescriptions: (usage.prescriptions / plan.prescriptionLimit) * 100,
                storage: (usage.storageGB / plan.storageLimit) * 100,
            },
        };
    }

    /**
     * Check if feature is allowed
     */
    async checkFeatureAccess(storeId, feature) {
        const subscription = await subscriptionRepository.getStoreSubscription(storeId);

        if (!subscription) {
            return false;
        }

        const plan = subscription.plan;
        const featureMap = {
            whatsapp: plan.whatsappIntegration,
            analytics: plan.advancedAnalytics,
            multiStore: plan.multiStore,
            api: plan.apiAccess,
        };

        return featureMap[feature] || false;
    }

    /**
     * Check quota before action
     */
    async checkQuota(storeId, quotaType) {
        const quota = await subscriptionRepository.checkQuota(storeId, quotaType);

        if (!quota.allowed) {
            throw ApiError.forbidden(
                `${quotaType} quota exceeded. Limit: ${quota.limit}, Current: ${quota.current}`
            );
        }

        return quota;
    }
}

module.exports = new SubscriptionService();
