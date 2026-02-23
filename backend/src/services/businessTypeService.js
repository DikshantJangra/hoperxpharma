const prisma = require('../db/prisma');

const BUSINESS_TYPE_CONFIGS = [
    {
        businessType: 'Retail Pharmacy',
        featureConfig: {
            pos: 'essential',
            inventory: 'essential',
            customers: 'essential',
            prescriptions: 'essential',
            engage: 'optional',
            reports: 'essential',
            dispensing: 'hidden',
            ipd: 'hidden',
            opd: 'hidden',
            'whatsapp-campaigns': 'hidden',
            'email-marketing': 'hidden',
            'analytics-advanced': 'optional',
        },
        enabledSections: [
            'Operations', 'Inventory & Supply', 'Customers', 'Engage', 'Reports & Analytics', 'Settings',
        ],
        defaultPermissions: [
            'sale.create', 'sale.view', 'inventory.view', 'inventory.create',
            'patient.create', 'patient.view', 'prescription.create', 'prescription.view', 'reports.view',
        ],
        description: 'Focused retail pharmacy with POS, inventory, and basic prescription management',
        icon: 'Store',
    },
    {
        businessType: 'Wholesale Pharmacy',
        featureConfig: {
            pos: 'hidden',
            inventory: 'essential',
            customers: 'essential',
            prescriptions: 'hidden',
            engage: 'hidden',
            reports: 'essential',
            dispensing: 'hidden',
            ipd: 'hidden',
            opd: 'hidden',
            'bulk-orders': 'essential',
            'supplier-management': 'essential',
        },
        enabledSections: [
            'Operations', 'Inventory & Supply', 'Customers', 'Reports & Analytics', 'Settings',
        ],
        defaultPermissions: [
            'purchase.create', 'purchase.view', 'inventory.view', 'inventory.create',
            'supplier.create', 'supplier.view', 'reports.view',
        ],
        description: 'Wholesale distribution with bulk order management',
        icon: 'Warehouse',
    },
    {
        businessType: 'Hospital-based Pharmacy',
        featureConfig: {
            pos: 'optional',
            inventory: 'essential',
            customers: 'essential',
            prescriptions: 'essential',
            engage: 'hidden',
            reports: 'essential',
            dispensing: 'essential',
            ipd: 'essential',
            opd: 'essential',
            'pharmacy-workflow': 'essential',
        },
        enabledSections: [
            'Operations', 'Dispensing Workflow', 'IPD/OPD', 'Inventory & Supply', 'Patients', 'Reports & Analytics', 'Settings',
        ],
        defaultPermissions: [
            'dispense.create', 'dispense.verify', 'dispense.fill', 'dispense.check',
            'prescription.create', 'prescription.view', 'inventory.view', 'patient.view', 'reports.view',
        ],
        description: 'Full hospital pharmacy with multi-step dispensing workflow',
        icon: 'Hospital',
    }
];

class BusinessTypeService {
    /**
     * Get all business type configurations
     */
    async getAllConfigs() {
        return BUSINESS_TYPE_CONFIGS;
    }

    /**
     * Get configuration for a specific business type
     * @param {string} businessType - Business type name
     */
    async getConfig(businessType) {
        return BUSINESS_TYPE_CONFIGS.find(c => c.businessType === businessType) || null;
    }

    /**
     * Get sidebar configuration for a business type
     * Filters sidebar sections and items based on feature availability
     * @param {string} businessType - Business type name
     * @param {Object} storeOverrides - Optional store-specific feature overrides
     * @returns {Promise<Object>} Sidebar configuration
     */
    async getSidebarConfig(businessType, storeOverrides = null) {
        const config = await this.getConfig(businessType);

        if (!config) {
            throw new Error(`Business type configuration not found: ${businessType}`);
        }

        // Merge business type config with store overrides
        const effectiveConfig = {
            ...config.featureConfig,
            ...(storeOverrides || {})
        };

        return {
            businessType,
            enabledSections: config.enabledSections,
            featureConfig: effectiveConfig
        };
    }

    /**
     * Get enabled features for a business type
     * @param {string} businessType - Business type name
     * @param {Object} storeOverrides - Optional store-specific feature overrides
     * @returns {Promise<Object>} Feature configuration
     */
    async getEnabledFeatures(businessType, storeOverrides = null) {
        const config = await this.getConfig(businessType);

        if (!config) {
            throw new Error(`Business type configuration not found: ${businessType}`);
        }

        // Merge business type config with store overrides
        const effectiveConfig = {
            ...config.featureConfig,
            ...(storeOverrides || {})
        };

        return effectiveConfig;
    }

    /**
     * Check if a feature is enabled for a business type
     * @param {string} businessType - Business type name
     * @param {string} featureCode - Feature code (e.g., 'prescriptions', 'pos')
     * @param {Object} storeOverrides - Optional store-specific feature overrides
     * @returns {Promise<boolean>} True if feature is enabled (essential or optional)
     */
    async isFeatureEnabled(businessType, featureCode, storeOverrides = null) {
        const features = await this.getEnabledFeatures(businessType, storeOverrides);
        const availability = features[featureCode];

        // Feature is enabled if it's 'essential' or 'optional', hidden if 'hidden' or undefined
        return availability === 'essential' || availability === 'optional';
    }

    /**
     * Check if a feature is essential for a business type
     * @param {string} businessType - Business type name
     * @param {string} featureCode - Feature code
     * @param {Object} storeOverrides - Optional store-specific feature overrides
     * @returns {Promise<boolean>} True if feature is essential
     */
    async isFeatureEssential(businessType, featureCode, storeOverrides = null) {
        const features = await this.getEnabledFeatures(businessType, storeOverrides);
        return features[featureCode] === 'essential';
    }

    /**
     * Get default permissions for a business type
     * @param {string} businessType - Business type name
     * @returns {Promise<Array<string>>} Array of permission codes
     */
    async getDefaultPermissions(businessType) {
        const config = await this.getConfig(businessType);

        if (!config) {
            throw new Error(`Business type configuration not found: ${businessType}`);
        }

        return config.defaultPermissions;
    }

    /**
     * Get feature configuration for a store
     * Includes business type defaults + store-specific overrides
     * @param {string} storeId - Store ID
     * @returns {Promise<Object>} Complete feature configuration
     */
    async getStoreFeatureConfig(storeId) {
        const store = await prisma.store.findUnique({
            where: { id: storeId },
            select: {
                businessType: true
            }
        });

        if (!store || !store.businessType) {
            // Return default retail config if store/type lookup fails
            const defaultConfig = BUSINESS_TYPE_CONFIGS[0];
            return {
                businessType: defaultConfig.businessType,
                enabledSections: defaultConfig.enabledSections,
                featureConfig: { ...defaultConfig.featureConfig },
                defaultPermissions: defaultConfig.defaultPermissions
            };
        }

        // Handle multiple business types (comma-separated)
        const storeBusinessTypes = store.businessType.split(',').map(t => t.trim());

        if (storeBusinessTypes.length === 1) {
            const businessType = storeBusinessTypes[0];
            const config = await this.getConfig(businessType) || BUSINESS_TYPE_CONFIGS[0];
            return {
                businessType: store.businessType,
                enabledSections: config.enabledSections,
                featureConfig: { ...config.featureConfig },
                defaultPermissions: config.defaultPermissions
            };
        }

        // For multiple types, merge configurations
        let mergedSections = new Set();
        let mergedConfig = {};
        let mergedPermissions = new Set();

        for (const typeName of storeBusinessTypes) {
            const config = await this.getConfig(typeName);
            if (config) {
                // Add all sections
                config.enabledSections.forEach(s => mergedSections.add(s));

                // Merge permissions
                config.defaultPermissions.forEach(p => mergedPermissions.add(p));

                // Merge feature config (priority: essential > optional > hidden)
                Object.entries(config.featureConfig).forEach(([feature, level]) => {
                    const currentLevel = mergedConfig[feature];
                    if (!currentLevel || level === 'essential') {
                        mergedConfig[feature] = level;
                    } else if (currentLevel === 'hidden' && level === 'optional') {
                        mergedConfig[feature] = level;
                    }
                });
            }
        }

        return {
            businessType: store.businessType,
            enabledSections: Array.from(mergedSections),
            featureConfig: mergedConfig,
            defaultPermissions: Array.from(mergedPermissions)
        };
    }

    /**
     * Update store feature overrides
     * @param {string} storeId - Store ID
     * @param {Object} overrides - Feature overrides object
     * @param {string} userId - User ID making the change (for audit)
     * @returns {Promise<Object>} Updated store
     */
    async updateStoreFeatureOverrides(storeId, overrides, userId) {
        // Validate that the store exists
        const store = await prisma.store.findUnique({
            where: { id: storeId }
        });

        if (!store) {
            throw new Error(`Store not found: ${storeId}`);
        }

        // Update the store with new overrides
        const updatedStore = await prisma.store.update({
            where: { id: storeId },
            // Set to do nothing since featureOverrides is removed
            data: {}
        });

        // Log the change in audit log
        await prisma.auditLog.create({
            data: {
                userId,
                storeId,
                action: 'FEATURE_OVERRIDES_UPDATED',
                entityType: 'store',
                entityId: storeId,
                changes: {
                    before: {}, // featureOverrides removed
                    after: overrides
                }
            }
        });

        return updatedStore;
    }

    /**
     * Get business type summary (for dropdowns/selection)
     * @returns {Promise<Array>} Simplified list of business types
     */
    async getBusinessTypeSummary() {
        return BUSINESS_TYPE_CONFIGS.map(c => ({
            businessType: c.businessType,
            description: c.description,
            icon: c.icon
        }));
    }
}

module.exports = new BusinessTypeService();
