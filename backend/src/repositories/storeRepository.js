
const logger = require('../config/logger');
const prisma = require('../db/prisma');

/**
 * Store Repository - Data access layer for store operations
 */
class StoreRepository {
    /**
     * Find stores for a user
     */
    async findUserStores(userId) {
        const stores = await prisma.store.findMany({
            where: {
                users: {
                    some: {
                        userId,
                    },
                },
            },
            include: {
                licenses: true,
                operatingHours: true,
                devices: true,
                subscription: true,
                settings: true,
            },
            orderBy: { createdAt: 'desc' },
        });
        return stores;
    }

    /**
     * Find store by ID
     */
    async findById(id) {
        return await prisma.store.findUnique({
            where: { id },
            include: {
                licenses: true,
                operatingHours: true,
                devices: true,
                subscription: true,
                users: {
                    include: {
                        user: {
                            select: {
                                id: true,
                                email: true,
                                firstName: true,
                                lastName: true,
                                role: true,
                            },
                        },
                    },
                },
                settings: true,
            },
        });
    }

    /**
     * Create store with user association
     */
    async createStore(storeData, userId, role = 'OWNER') {
        return await prisma.$transaction(async (tx) => {
            const store = await tx.store.create({
                data: storeData,
            });

            // Associate user with store
            await tx.storeUser.create({
                data: {
                    storeId: store.id,
                    userId,
                    role,
                    isPrimary: true, // Creator is primary user by default
                },
            });

            return store;
        });
    }

    /**
     * Update store
     */
    async updateStore(id, storeData) {
        const { settings, ...rest } = storeData;

        // Handle settings separately
        if (settings) {
            try {
                await prisma.storeSettings.upsert({
                    where: { storeId: id },
                    create: {
                        ...settings,
                        storeId: id
                    },
                    update: settings
                });
            } catch (upsertError) {
                logger.error('Upsert settings failed:', upsertError);
                throw upsertError;
            }
        }

        // Update store fields (including bankDetails JSON field — deprecated, use StoreBankDetails model)
        await prisma.store.update({
            where: { id },
            data: rest
        });

        // Explicitly fetch the complete store with settings to ensure fresh data
        return await this.findById(id);
    }

    /**
     * Add license to store
     */
    async addLicense(licenseData) {
        return await prisma.storeLicense.create({
            data: licenseData,
        });
    }

    /**
     * Update license
     */
    async updateLicense(id, licenseData) {
        return await prisma.storeLicense.update({
            where: { id },
            data: licenseData,
        });
    }

    /**
     * Get store licenses
     */
    async getLicenses(storeId) {
        return await prisma.storeLicense.findMany({
            where: { storeId },
            orderBy: { createdAt: 'desc' },
        });
    }

    /**
     * Set operating hours (batch)
     */
    async setOperatingHours(storeId, hoursData) {
        return await prisma.$transaction(async (tx) => {
            // Delete existing hours
            await tx.storeOperatingHours.deleteMany({
                where: { storeId },
            });

            // Create new hours
            const hours = await Promise.all(
                hoursData.map((hour) =>
                    tx.storeOperatingHours.create({
                        data: {
                            ...hour,
                            storeId,
                        },
                    })
                )
            );

            return hours;
        });
    }

    /**
     * Add device
     */
    async addDevice(deviceData) {
        return await prisma.storeDevice.create({
            data: deviceData,
        });
    }

    async getStoreStats(storeId) {
        const [patients, sales, inventory, pos, verifiedPrescriptions, totalPrescriptions] = await Promise.all([
            prisma.patient.count({ where: { storeId } }),
            prisma.sale.count({ where: { storeId } }),
            prisma.inventoryBatch.count({ where: { storeId } }),
            prisma.purchaseOrder.count({ where: { storeId } }),
            prisma.prescription.count({ where: { storeId, status: 'VERIFIED' } }),
            prisma.prescription.count({ where: { storeId } }),
        ]);

        const accuracyRate = totalPrescriptions > 0
            ? Math.round((verifiedPrescriptions / totalPrescriptions) * 100)
            : 0;

        // Assuming 5 minutes saved per verified prescription
        const timeSavedHours = (verifiedPrescriptions * 5) / 60;

        return {
            totalPatients: patients,
            totalSales: sales,
            totalInventoryBatches: inventory,
            totalPurchaseOrders: pos,
            prescriptionsVerified: verifiedPrescriptions,
            accuracyRate: accuracyRate,
            timeSavedHours: parseFloat(timeSavedHours.toFixed(1))
        };
    }

    /**
     * Check if user has access to store
     */
    async checkUserAccess(userId, storeId) {
        const storeUser = await prisma.storeUser.findFirst({
            where: {
                userId,
                storeId,
            },
        });

        return !!storeUser;
    }
}

module.exports = new StoreRepository();
