const storeSettingsRepository = require('../../repositories/storeSettingsRepository');
const ApiError = require('../../utils/ApiError');
const logger = require('../../config/logger');

/**
 * Store Settings Service
 * Handles business logic for store configurations
 */
class StoreSettingsService {
    /**
     * Get settings for a store
     * @param {string} storeId 
     * @returns {Promise<Object>}
     */
    async getSettings(storeId) {
        if (!storeId) throw ApiError.badRequest('Store ID is required');

        const settings = await storeSettingsRepository.findByStoreId(storeId);

        if (!settings) {
            logger.warn(`Settings not found for store ${storeId}. Creating default settings.`);
            // Auto-create default settings if they don't exist
            return await storeSettingsRepository.create(storeId);
        }

        // Convert comma-separated payment methods to array for frontend
        if (settings.paymentMethods && typeof settings.paymentMethods === 'string') {
            settings.paymentMethods = settings.paymentMethods.split(',');
        } else if (!settings.paymentMethods) {
            settings.paymentMethods = ['Cash'];
        }

        return settings;
    }

    /**
     * Update settings for a store
     * @param {string} storeId 
     * @param {Object} updateData 
     * @returns {Promise<Object>}
     */
    async updateSettings(storeId, updateData) {
        if (!storeId) throw ApiError.badRequest('Store ID is required');

        // Only allow updating allowed fields to prevent accidental overwrites of IDs or internal fields
        const allowedFields = [
            'lowStockThreshold',
            'nearExpiryThreshold',
            'defaultUoM',
            'defaultGSTSlab',
            'enableLowStockAlerts',
            'showGenericSubstitutes',
            'purchaseRounding',
            'allowNegativeStock',
            'invoiceFormat',
            'paymentMethods',
            'billingType',
            'printFormat',
            'footerText',
            'autoRounding',
            'defaultCustomerType',
            'enableGSTBilling',
            'workbenchMode',
            'upiId'
        ];

        const cleanData = {};
        allowedFields.forEach(field => {
            if (updateData[field] !== undefined) {
                // Special handling for paymentMethods array
                if (field === 'paymentMethods' && Array.isArray(updateData[field])) {
                    cleanData[field] = updateData[field].join(',');
                } else {
                    cleanData[field] = updateData[field];
                }
            }
        });

        if (Object.keys(cleanData).length === 0) {
            throw ApiError.badRequest('No valid settings provided for update');
        }

        try {
            const updated = await storeSettingsRepository.update(storeId, cleanData);

            // Convert back to array for response
            if (updated.paymentMethods && typeof updated.paymentMethods === 'string') {
                updated.paymentMethods = updated.paymentMethods.split(',');
            }

            logger.info(`Settings updated for store ${storeId}`);
            return updated;
        } catch (error) {
            logger.error(`Error updating settings for store ${storeId}:`, error);
            throw ApiError.internal('Failed to update store settings');
        }
    }
}

module.exports = new StoreSettingsService();
