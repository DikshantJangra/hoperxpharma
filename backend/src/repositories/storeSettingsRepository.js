const prisma = require('../db/prisma');
const logger = require('../config/logger');

/**
 * Store Settings Repository
 * Handles data access for store-specific configurations
 */
class StoreSettingsRepository {
    /**
     * Get settings for a store
     * @param {string} storeId 
     * @returns {Promise<Object|null>}
     */
    async findByStoreId(storeId) {
        return await prisma.storeSettings.findUnique({
            where: { storeId }
        });
    }

    /**
     * Update settings for a store
     * @param {string} storeId 
     * @param {Object} data 
     * @returns {Promise<Object>}
     */
    async update(storeId, data) {
        return await prisma.storeSettings.update({
            where: { storeId },
            data
        });
    }

    /**
     * Create default settings for a store
     * @param {string} storeId 
     * @param {Object} initialSettings 
     * @returns {Promise<Object>}
     */
    async create(storeId, initialSettings = {}) {
        return await prisma.storeSettings.create({
            data: {
                storeId,
                ...initialSettings
            }
        });
    }

    /**
     * Upsert settings for a store
     * @param {string} storeId 
     * @param {Object} data 
     * @returns {Promise<Object>}
     */
    async upsert(storeId, data) {
        return await prisma.storeSettings.upsert({
            where: { storeId },
            update: data,
            create: {
                storeId,
                ...data
            }
        });
    }
}

module.exports = new StoreSettingsRepository();
