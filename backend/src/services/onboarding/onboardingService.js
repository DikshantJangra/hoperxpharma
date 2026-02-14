const onboardingRepository = require('../../repositories/onboardingRepository');
const storeService = require('../stores/storeService');
const subscriptionService = require('../subscriptions/subscriptionService');
const ApiError = require('../../utils/ApiError');
const logger = require('../../config/logger');
const { copyObject, deleteObject, getPublicUrl } = require('../../config/r2');
const prisma = require('../../db/prisma');
const drugService = require('../drugService');
const inventoryService = require('../inventory/inventoryService');
const supplierService = require('../suppliers/supplierService');
const patientService = require('../patients/patientService');
const saleService = require('../sales/saleService');
const inventoryRepository = require('../../repositories/inventoryRepository');

/**
 * Onboarding Service - Business logic for onboarding process
 */
class OnboardingService {
    /**
     * Get onboarding progress
     */
    async getProgress(userId) {
        return await onboardingRepository.getProgress(userId);
    }

    /**
     * Create store (Step 1)
     */
    async createStore(storeData, userId) {
        return await storeService.createStore(storeData, userId);
    }

    /**
     * Add licenses (Step 2)
     */
    async addLicenses(storeId, licenses, userId) {
        const addedLicenses = await Promise.all(
            licenses.map((license) => storeService.addLicense(storeId, license, userId))
        );

        logger.info(`${addedLicenses.length} licenses added to store ${storeId}`);

        return addedLicenses;
    }

    /**
     * Set operating hours (Step 3)
     */
    async setOperatingHours(storeId, hours, userId) {
        return await storeService.setOperatingHours(storeId, hours, userId);
    }

    /**
     * Select subscription plan (Step 4)
     */
    async selectPlan(storeId, planId) {
        return await subscriptionService.updateSubscription(storeId, planId);
    }

    /**
     * Complete onboarding (all steps at once)
     */
    async completeOnboarding(data, userId) {
        const { store, licenses, operatingHours, suppliers, users, pos, inventory, integrations, imports } = data;

        // 1. First, check if this user already has ANY store associated with them
        const existingStoreUser = await prisma.storeUser.findFirst({
            where: { userId },
            include: { store: true }
        });

        if (existingStoreUser) {
            logger.info(`User ${userId} already has an associated store ${existingStoreUser.storeId}. Marking onboarding as complete.`);
            await onboardingRepository.markComplete(userId);
            return {
                store: existingStoreUser.store,
                message: 'Onboarding already completed structure detected.',
                alreadyCompleted: true
            };
        }

        // Default to user email if store email is missing
        const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
        const storeEmail = store.email || user.email;

        // CRITICAL: Check if store with this email already exists
        const existingStore = await prisma.store.findUnique({
            where: { email: storeEmail }
        });

        if (existingStore) {
            // Check if this store is already associated with this user
            const association = await prisma.storeUser.findFirst({
                where: { storeId: existingStore.id, userId }
            });

            if (association) {
                logger.info(`Store already exists and associated with user: ${userId}.`);
                await onboardingRepository.markComplete(userId);
                return { store: existingStore, message: 'Store already exists and associated.' };
            } else {
                // If it exists but NOT associated with THIS user, check if it's orphaned
                const userCount = await prisma.storeUser.count({
                    where: { storeId: existingStore.id }
                });

                if (userCount === 0) {
                    logger.warn(`Found orphaned store ${existingStore.id} (${existingStore.name}) with email ${storeEmail}. Deleting to allow fresh onboarding.`);
                    await prisma.store.delete({ where: { id: existingStore.id } });
                    // No return here, let it fall through to create fresh
                } else {
                    throw ApiError.conflict(`A pharmacy with the email ${storeEmail} is already registered. Please use a different business email address.`);
                }
            }
        }

        const storeData = {
            ...store,
            displayName: store.displayName || store.name || 'My Pharmacy',
            businessType: Array.isArray(store.businessType) ? store.businessType.join(',') : store.businessType,
            email: storeEmail,
            phoneNumber: store.phoneNumber || '', // Empty string is allowed
            // gstin, dlNumber, and pan are now kept as they belong to Store table
        };

        // Create store with all data atomically
        const createdStore = await onboardingRepository.createCompleteStore(
            storeData,
            licenses,
            operatingHours,
            suppliers,
            users,
            userId,
            integrations || null
        );

        // Create store settings with POS and inventory configuration
        if (pos || inventory) {
            await onboardingRepository.createStoreSettings(createdStore.id, pos, inventory);
        }

        // Process Imports (Smart Import) - Fire and forget (Async)
        if (imports) {
            this.processImportsAsync(createdStore.id, imports, userId).catch(err => {
                logger.error('Failed to process imports asynchronously:', err);
            });
        }


        // Auto-create trial subscription
        const trialPlan = await subscriptionService.getPlans().then((plans) =>
            plans.find((p) => p.name === 'free_trial')
        );

        if (trialPlan) {
            await subscriptionService.updateSubscription(createdStore.id, trialPlan.id);
        }

        // Handle Logo Migration from Temp to Perm
        if (store.storeLogo && store.storeLogo.includes('/tmp/onboarding/')) {
            try {
                const logoUrl = store.storeLogo;
                // Extract key from URL
                // Assuming URL format: https://domain/key or similar
                // We rely on the fact that we know the key structure contains /tmp/onboarding/
                const urlObj = new URL(logoUrl);
                const tempKey = urlObj.pathname.substring(1); // Remove leading slash

                if (tempKey && tempKey.includes('tmp/onboarding/')) {
                    const fileName = tempKey.split('/').pop();
                    const finalKey = `objects/store-assets/${createdStore.id}/logo/${fileName}`;

                    // Copy object
                    await copyObject(tempKey, finalKey);

                    // Get new public URL
                    const newPublicUrl = getPublicUrl(finalKey);

                    // Update store
                    await prisma.store.update({
                        where: { id: createdStore.id },
                        data: { logoUrl: newPublicUrl }
                    });

                    // Update local object for return
                    createdStore.logoUrl = newPublicUrl;

                    // Delete temp object (async, don't wait)
                    deleteObject(tempKey).catch(err =>
                        logger.error('Failed to delete temp logo after migration', err)
                    );

                    logger.info(`Migrated logo from ${tempKey} to ${finalKey}`);
                }
            } catch (err) {
                logger.error('Failed to migrate onboarding logo to store assets', err);
                // Don't fail the request, just log it. The temp URL might still work for a while.
            }
        }

        // Send welcome emails to team members if email integration is configured
        if (users && users.length > 0 && integrations && integrations.email && integrations.email.connected) {
            this.sendTeamWelcomeEmails(createdStore, users, integrations.email).catch(err =>
                logger.error('Failed to send team welcome emails', err)
            );
        }

        logger.info(`Complete onboarding finished for user ${userId}, store ${createdStore.id}`);

        // Mark onboarding as complete in DB
        await onboardingRepository.markComplete(userId);

        return {
            store: createdStore,
            message: 'Onboarding completed successfully',
        };
    }

    /**
     * Send welcome emails to newly added team members
     */
    async sendTeamWelcomeEmails(store, users, emailConfig) {
        const nodemailer = require('nodemailer');

        // Create transporter using the credentials provided during onboarding
        const transporter = nodemailer.createTransport({
            host: emailConfig.host || (emailConfig.provider === 'GMAIL' ? 'smtp.gmail.com' : null),
            port: emailConfig.port || 465,
            secure: emailConfig.port == 465 || emailConfig.provider === 'GMAIL',
            auth: {
                user: emailConfig.email,
                pass: emailConfig.password
            }
        });

        const storeName = store.displayName || store.name;

        for (const user of users) {
            try {
                const subject = `Welcome to the team at ${storeName}`;
                const html = `
                    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
                        <h2 style="color: #10b981;">Welcome to ${storeName}!</h2>
                        <p>Hello ${user.name},</p>
                        <p>You have been added as a <strong>${user.role}</strong> to the HopeRxPharma dashboard for ${storeName}.</p>
                        
                        <div style="background-color: #f9fafb; padding: 15px; border-radius: 6px; margin: 20px 0;">
                            <p style="margin: 0; font-weight: bold; color: #374151;">Your Entry Details:</p>
                            <ul style="color: #4b5563; margin-top: 10px;">
                                <li><strong>Email:</strong> ${user.email}</li>
                                <li><strong>Role:</strong> ${user.role}</li>
                                <li><strong>Security PIN:</strong> ${user.pin}</li>
                            </ul>
                        </div>

                        <p>Please use your email and the password set during onboarding to log in. You will need your 4-digit PIN for high-security actions in the system.</p>
                        
                        <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/login" 
                           style="display: inline-block; padding: 12px 24px; background-color: #10b981; color: white; text-decoration: none; border-radius: 6px; font-weight: bold; margin-top: 10px;">
                            Go to Dashboard
                        </a>

                        <hr style="margin: 30px 0; border: 0; border-top: 1px solid #e5e7eb;" />
                        <p style="font-size: 12px; color: #6b7280; text-align: center;">
                            © ${new Date().getFullYear()} HopeRxPharma. All rights reserved.
                        </p>
                    </div>
                `;

                await transporter.sendMail({
                    from: `"${storeName}" <${emailConfig.email}>`,
                    to: user.email,
                    subject,
                    html
                });

                logger.info(`Welcome email sent to team member: ${user.email}`);
            } catch (err) {
                logger.error(`Failed to send welcome email to ${user.email}:`, err);
            }
        }
    }

    /**
     * Mark onboarding as complete
     */
    async markComplete(userId) {
        const isComplete = await onboardingRepository.markComplete(userId);

        if (!isComplete) {
            throw ApiError.badRequest('Cannot mark onboarding as complete. Some steps are missing.');
        }

        logger.info(`Onboarding marked complete for user ${userId}`);

        return { success: true, message: 'Onboarding completed' };
    }

    /**
     * Process stashed inventory data from Smart Import
     */
    /**
     * Process all imports asynchronously (background job)
     */
    async processImportsAsync(storeId, imports, userId) {
        logger.info(`Starting async import processing for store ${storeId}`);
        const startTime = Date.now();

        try {
            // 1. Suppliers (Independent)
            if (imports.suppliers && imports.suppliers.uploaded && Array.isArray(imports.suppliers.data)) {
                await this.processSuppliers(storeId, imports.suppliers.data);
                logger.info(`Processed suppliers for store ${storeId}`);
            }

            // 2. Inventory (Depends on Suppliers)
            if (imports.inventory && imports.inventory.uploaded && Array.isArray(imports.inventory.data)) {
                await this.processInventory(storeId, imports.inventory.data, userId);
                logger.info(`Processed inventory for store ${storeId}`);
            }

            // 3. Patients (Independent)
            if (imports.patients && imports.patients.uploaded && Array.isArray(imports.patients.data)) {
                await this.processPatients(storeId, imports.patients.data);
                logger.info(`Processed patients for store ${storeId}`);
            }

            // 4. Sales (Depends on Inventory and Patients)
            if (imports.sales && imports.sales.uploaded && Array.isArray(imports.sales.data)) {
                await this.processSales(storeId, imports.sales.data, userId);
                logger.info(`Processed sales for store ${storeId}`);
            }

            const duration = (Date.now() - startTime) / 1000;
            logger.info(`Async import processing completed for store ${storeId} in ${duration}s`);
        } catch (err) {
            logger.error(`Async import processing failed for store ${storeId}`, err);
        }
    }

    async processSuppliers(storeId, data) {
        const chunkSize = 20;
        for (let i = 0; i < data.length; i += chunkSize) {
            const chunk = data.slice(i, i + chunkSize);
            await Promise.all(chunk.map(async (item) => {
                try {
                    await inventoryService.findOrCreateSupplierByName(
                        item['Name'] || item['Supplier Name'],
                        storeId,
                        null // userId unknown in this context or pass userId if available
                    );
                } catch (e) {
                    logger.error(`Failed to import supplier ${item['Name']}`, e);
                }
            }));
        }
    }

    async processPatients(storeId, data) {
        const chunkSize = 20;
        for (let i = 0; i < data.length; i += chunkSize) {
            const chunk = data.slice(i, i + chunkSize);
            await Promise.all(chunk.map(async (item) => {
                try {
                    // Smart Import outputs 'Patient Name' (canonical)
                    const fullName = item['Patient Name'] || item['Name'] || item['First Name'] || 'Unknown Patient';
                    const nameParts = fullName.trim().split(/\s+/);
                    const firstName = nameParts[0] || 'Unknown';
                    const lastName = nameParts.slice(1).join(' ') || '';

                    await patientService.createPatient({
                        storeId,
                        firstName,
                        lastName,
                        phoneNumber: item['Phone Number'] || item['Phone'],
                        email: item['Email'],
                        gender: item['Gender'],
                        age: item['Age'] ? parseInt(item['Age']) : undefined,
                        addressLine1: item['Address'],
                        city: item['City'],
                        state: item['State'],
                        pinCode: item['Pincode'],
                    }).catch(err => {
                        logger.error(`Patient detailed import failed for ${firstName} ${lastName}:`, err.message);
                    });
                } catch (e) {
                    logger.error(`Patient record processing failed:`, e.message);
                }
            }));
        }
    }

    async processInventory(storeId, data, userId) {
        // Sequential validation needed for findOrCreateDrug race conditions
        for (const item of data) {
            try {
                // 1. Find or Create Supplier
                let supplierId = null;
                const supplierName = item['Supplier Name'] || item['Supplier'];
                if (supplierName) {
                    const supplier = await supplierService.findOrCreateSupplier(storeId, {
                        name: supplierName,
                        type: 'DISTRIBUTOR',
                        status: 'ACTIVE'
                    });
                    supplierId = supplier.id;
                }

                // 2. Find or Create Drug
                const drugName = item['Product Name'] || item['Name'];
                if (!drugName) continue;

                // 2. Resolve Drug (using name/manufacturer to avoid duplicates)
                let drugId = null;
                const existingDrug = await inventoryRepository.findDrugByNameAndManufacturer(
                    drugName.trim(),
                    (item['Manufacturer'] || '').trim(),
                    storeId
                );

                if (existingDrug) {
                    drugId = existingDrug.id;
                } else {
                    const newDrug = await inventoryService.createDrug({
                        storeId,
                        name: drugName,
                        manufacturer: item['Manufacturer'],
                        form: item['Form'] || 'Tablet',
                        hsnCode: item['HSN'] || item['HSN Code'],
                        gstRate: item['GST Rate'] ? parseFloat(item['GST Rate']) : (item['GST'] ? parseFloat(item['GST']) : 12),
                        baseUnit: item['Base Unit'] || item['Unit'] || 'Tablet',
                        displayUnit: item['Display Unit'] || item['Unit'] || 'Strip',
                        tabletsPerStrip: parseInt(item['Tablets Per Strip'] || 1),
                    }, userId);
                    drugId = newDrug.id;
                }

                // 3. Create Inventory Batch
                if (item['Batch Number']) {
                    await inventoryService.createBatch({
                        storeId,
                        drugId: drugId,
                        batchNumber: item['Batch Number'],
                        expiryDate: item['Expiry Date'] ? new Date(item['Expiry Date']) : undefined,
                        mrp: parseFloat(item['MRP'] || 0),
                        purchasePrice: parseFloat(item['Purchase Rate'] || item['Purchase Price'] || 0),
                        quantity: parseInt(item['Quantity'] || 0),
                        supplierId: supplierId,
                        location: item['Rack/Shelf'],
                        receivedUnit: item['Purchase Unit'] || item['Unit'] || 'STRIP',
                        tabletsPerStrip: parseInt(item['Tablets Per Strip'] || 1)
                    }, userId);
                }
            } catch (err) {
                logger.error(`Failed to import inventory item ${item['Product Name'] || item['Name']}:`, err.message);
            }
        }
    }

    async processSales(storeId, data, userId) {
        // Complex logic, skipping strictly for now to avoid errors, or implement basic placeholder
        // Sales require linking to specific batches which is hard without batch IDs.
        logger.info(`Sales import skipped: requires complex batch matching.`);
    }
}

module.exports = new OnboardingService();
