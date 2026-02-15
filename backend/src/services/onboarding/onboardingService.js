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
const supplierRepository = require('../../repositories/supplierRepository');
const patientRepository = require('../../repositories/patientRepository');
const emailService = require('../email/emailService');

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
        const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, preferences: true } });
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

        // Fetch saved progress for sensitive tokens established during wizard (e.g. Gmail OAuth tokens)
        // because we strip these tokens when sending progress to the frontend for security.
        const progress = await prisma.onboardingProgress.findUnique({ where: { userId } });
        const savedIntegrations = progress?.data?.integrations || {};

        // Merge integrations (prioritize saved sensitive tokens if connected)
        const finalIntegrations = integrations ? { ...integrations } : {};
        if (savedIntegrations.email && savedIntegrations.email.connected) {
            finalIntegrations.email = {
                ...(finalIntegrations.email || {}),
                ...savedIntegrations.email
            };
        }
        if (savedIntegrations.whatsapp && savedIntegrations.whatsapp.connected) {
            finalIntegrations.whatsapp = {
                ...(finalIntegrations.whatsapp || {}),
                ...savedIntegrations.whatsapp
            };
        }

        const { storeLogo, contactName, ...sanitizedStore } = store;

        const storeData = {
            ...sanitizedStore,
            displayName: store.displayName || store.name || 'My Pharmacy',
            businessType: Array.isArray(store.businessType) ? store.businessType.join(',') : store.businessType,
            logoUrl: storeLogo || null,
            email: storeEmail,
            phoneNumber: store.phoneNumber || '',
            contactName: contactName // Keep for user update logic in repository
        };

        // Create store with all data atomically
        const createdStore = await onboardingRepository.createCompleteStore(
            storeData,
            licenses,
            operatingHours,
            suppliers,
            users,
            userId,
            finalIntegrations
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
                const urlObj = new URL(logoUrl);
                const tempKey = urlObj.pathname.substring(1);

                if (tempKey && tempKey.includes('tmp/onboarding/')) {
                    const fileName = tempKey.split('/').pop();
                    const finalKey = `objects/store-assets/${createdStore.id}/logo/${fileName}`;

                    await copyObject(tempKey, finalKey);
                    const newPublicUrl = getPublicUrl(finalKey);

                    await prisma.store.update({
                        where: { id: createdStore.id },
                        data: { logoUrl: newPublicUrl }
                    });

                    createdStore.logoUrl = newPublicUrl;

                    deleteObject(tempKey).catch(err =>
                        logger.error('Failed to delete temp logo after migration', err)
                    );

                    logger.info(`Migrated logo from ${tempKey} to ${finalKey}`);
                }
            } catch (err) {
                logger.error('Failed to migrate onboarding logo to store assets', err);
            }
        }

        // Send welcome email to owner
        this.sendOwnerWelcomeEmail(createdStore.id, {
            email: storeEmail,
            name: `${store.ownerFirstName || ''} ${store.ownerLastName || ''}`.trim() || store.contactName
        }, userId).catch(err =>
            logger.error('Failed to send owner welcome email', err)
        );

        // Update User Profile (Always do this if data is provided)
        if (store.profilePic || store.profileBio || store.contactName) {
            try {
                let finalProfileUrl = store.profilePic;

                if (store.profilePic && store.profilePic.includes('/tmp/onboarding/')) {
                    const urlObj = new URL(store.profilePic);
                    const tempKey = urlObj.pathname.substring(1);

                    if (tempKey && tempKey.includes('tmp/onboarding/')) {
                        const fileName = tempKey.split('/').pop();
                        const finalKey = `objects/user-avatars/${userId}/${fileName}`;

                        await copyObject(tempKey, finalKey);
                        finalProfileUrl = getPublicUrl(finalKey);

                        deleteObject(tempKey).catch(err =>
                            logger.error('Failed to delete temp profile pic after migration', err)
                        );

                        logger.info(`Migrated profile pic from ${tempKey} to ${finalKey}`);
                    }
                }

                const firstName = store.contactName ? store.contactName.split(' ')[0] : undefined;
                const lastName = store.contactName ? store.contactName.split(' ').slice(1).join(' ') : undefined;

                await prisma.user.update({
                    where: { id: userId },
                    data: {
                        firstName: firstName || undefined,
                        lastName: lastName || undefined,
                        faceDataUrl: finalProfileUrl || undefined,
                        preferences: store.profileBio ? {
                            ...(user.preferences || {}),
                            bio: store.profileBio
                        } : undefined
                    }
                });
            } catch (err) {
                logger.error('Failed to update onboarding profile data', err);
            }
        }

        // Send welcome emails to team members if email integration is configured
        if (users && users.length > 0) {
            this.sendTeamWelcomeEmails(createdStore.id, users, userId).catch(err =>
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

    async sendOwnerWelcomeEmail(storeId, owner, adminUserId) {
        const store = await prisma.store.findUnique({ where: { id: storeId } });
        const storeName = store?.displayName || store?.name || 'Your Pharmacy';

        const emailData = {
            to: owner.email,
            subject: `Welcome to HopeRx Pharma - ${storeName} is Live!`,
            bodyHtml: `
                <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px; border: 1px solid #f0f0f0; border-radius: 16px; background-color: #ffffff; color: #1a1a1a;">
                    <div style="text-align: center; margin-bottom: 30px;">
                        <h1 style="color: #10b981; font-size: 28px; font-weight: 800; margin: 0;">HopeRx Pharma</h1>
                        <p style="color: #6b7280; font-size: 14px; margin-top: 5px;">Modern Pharmacy Management</p>
                    </div>
                    
                    <h2 style="color: #111827; font-size: 20px; font-weight: 700; border-bottom: 2px solid #f3f4f6; padding-bottom: 15px; margin-bottom: 20px;">Congratulations! Your Pharmacy is Live</h2>
                    
                    <p style="font-size: 16px; line-height: 1.6;">Hello <strong>${owner.name || 'Owner'}</strong>,</p>
                    <p style="font-size: 16px; line-height: 1.6;">Your store <strong>${storeName}</strong> has been successfully set up on HopeRx Pharma. You now have full access to your pharmacy management dashboard.</p>
                    
                    <div style="background-color: #f9fafb; padding: 25px; border-radius: 12px; margin: 30px 0; border: 1px solid #f3f4f6;">
                        <p style="margin: 0 0 15px 0; font-weight: 700; color: #374151; font-size: 14px; text-transform: uppercase;">Getting Started</p>
                        <ul style="padding-left: 20px; font-size: 15px; line-height: 1.8;">
                            <li>Manage your <strong>Inventory</strong> and Stocks</li>
                            <li>Start <strong>Billing</strong> with our fast POS</li>
                            <li>Track <strong>Sales</strong> and <strong>Revenue</strong></li>
                            <li>Manage <strong>Patients</strong> and <strong>Prescriptions</strong></li>
                        </ul>
                    </div>

                    <div style="text-align: center; margin-top: 40px;">
                        <a href="${process.env.FRONTEND_URL || 'https://app.hoperx.com'}/dashboard" 
                           style="display: inline-block; padding: 16px 36px; background-color: #10b981; color: #ffffff; text-decoration: none; border-radius: 12px; font-weight: 700; font-size: 16px; box-shadow: 0 4px 12px rgba(16, 185, 129, 0.25);">
                            Go to Dashboard
                        </a>
                    </div>

                    <div style="margin-top: 50px; padding-top: 20px; border-top: 1px solid #f3f4f6; font-size: 12px; color: #9ca3af; text-align: center;">
                        <p>This is an automated message from your HopeRx Pharma account.</p>
                        <p style="margin-top: 10px;">&copy; ${new Date().getFullYear()} HopeRx Pharma. All rights reserved.</p>
                    </div>
                </div>
            `,
        };

        await emailService.sendEmail(storeId, emailData, adminUserId, { type: 'OWNER_WELCOME', id: storeId });
        logger.info(`Owner welcome email sent to: ${owner.email}`);
    }

    /**
     * Send welcome emails to newly added team members using central emailService
     */
    async sendTeamWelcomeEmails(storeId, users, adminUserId) {
        const store = await prisma.store.findUnique({ where: { id: storeId } });
        const storeName = store?.displayName || store?.name || 'Your Pharmacy';

        for (const user of users) {
            try {
                const emailData = {
                    to: user.email,
                    subject: `Welcome to the team at ${storeName}`,
                    bodyHtml: `
                        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px; border: 1px solid #f0f0f0; border-radius: 16px; background-color: #ffffff; color: #1a1a1a;">
                            <div style="text-align: center; margin-bottom: 30px;">
                                <h1 style="color: #10b981; font-size: 28px; font-weight: 800; margin: 0;">HopeRx Pharma</h1>
                                <p style="color: #6b7280; font-size: 14px; margin-top: 5px;">Modern Pharmacy Management</p>
                            </div>
                            
                            <h2 style="color: #111827; font-size: 20px; font-weight: 700; border-bottom: 2px solid #f3f4f6; padding-bottom: 15px; margin-bottom: 20px;">Welcome to ${storeName}!</h2>
                            
                            <p style="font-size: 16px; line-height: 1.6;">Hello <strong>${user.name}</strong>,</p>
                            <p style="font-size: 16px; line-height: 1.6;">You have been successfully added as a <span style="background-color: #ecfdf5; color: #065f46; padding: 2px 8px; rounded: 4px; font-weight: 600;">${user.role}</span> to the pharmacy management portal.</p>
                            
                            <div style="background-color: #f9fafb; padding: 25px; border-radius: 12px; margin: 30px 0; border: 1px solid #f3f4f6;">
                                <p style="margin: 0 0 15px 0; font-weight: 700; color: #374151; font-size: 14px; text-transform: uppercase; tracking: 0.05em;">Your Login Credentials</p>
                                <table style="width: 100%; font-size: 15px;">
                                    <tr>
                                        <td style="padding: 5px 0; color: #6b7280;">Login Email:</td>
                                        <td style="padding: 5px 0; font-weight: 600;">${user.email}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 5px 0; color: #6b7280;">Security PIN:</td>
                                        <td style="padding: 5px 0;"><code style="background: #ffffff; padding: 4px 8px; border: 1px solid #e5e7eb; border-radius: 4px; font-family: monospace; font-weight: bold; font-size: 16px; color: #10b981;">${user.pin}</code></td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 5px 0; color: #6b7280;">Temporary Password:</td>
                                        <td style="padding: 5px 0; font-weight: 600;">${user.password || 'As set by Admin'}</td>
                                    </tr>
                                </table>
                            </div>

                            <p style="font-size: 14px; color: #4b5563; line-height: 1.6;">Please use these credentials to access the pharmacy's point of sale and back-office management system.</p>
                            
                            <div style="text-align: center; margin-top: 40px;">
                                <a href="${process.env.FRONTEND_URL || 'https://app.hoperx.com'}/login" 
                                   style="display: inline-block; padding: 16px 36px; background-color: #10b981; color: #ffffff; text-decoration: none; border-radius: 12px; font-weight: 700; font-size: 16px; box-shadow: 0 4px 12px rgba(16, 185, 129, 0.25);">
                                    Access Dashboard
                                </a>
                            </div>

                            <div style="margin-top: 50px; padding-top: 20px; border-top: 1px solid #f3f4f6; font-size: 12px; color: #9ca3af; text-align: center;">
                                <p>You received this because an administrator at <strong>${storeName}</strong> added you to their team.</p>
                                <p style="margin-top: 10px;">&copy; ${new Date().getFullYear()} HopeRx Pharma. All rights reserved.</p>
                            </div>
                        </div>
                    `,
                };

                // sendEmail automatically handles OAuth vs SMTP based on store's primary account
                await emailService.sendEmail(storeId, emailData, adminUserId, { type: 'TEAM_INVITATION', id: user.email });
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
        let successCount = 0;
        let failCount = 0;

        for (let i = 0; i < data.length; i += chunkSize) {
            const chunk = data.slice(i, i + chunkSize);
            await Promise.all(chunk.map(async (item) => {
                try {
                    const name = item['Supplier Name'] || item['Name'];
                    if (!name) return;

                    // Improved: Map all available fields
                    const supplierData = {
                        name: name,
                        phoneNumber: item['Phone Number'] || item['Phone'] || item['Mobile'] || '',
                        email: item['Email'] || item['Email Address'] || null,
                        gstin: item['GSTIN'] || item['GST Number'] || item['GST'] || null,
                        dlNumber: item['Drug License'] || item['DL Number'] || item['DL'] || null,
                        addressLine1: item['Address'] || item['Address Line 1'] || null,
                        city: item['City'] || null,
                        type: 'DISTRIBUTOR',
                        status: 'ACTIVE'
                    };

                    // Use repository directly or service method that supports update
                    // We'll try to find by name first
                    const existing = await supplierRepository.findByName(name, storeId);

                    if (existing) {
                        // Update if we have more info now
                        await supplierService.updateSupplier(existing.id, supplierData);
                    } else {
                        await supplierService.createSupplier(supplierData, storeId);
                    }
                    successCount++;
                } catch (e) {
                    logger.error(`Failed to import supplier ${item['Name']}`, e.message);
                    failCount++;
                }
            }));
        }
        logger.info(`[Import] Supplier import finished. Success: ${successCount}, Failed: ${failCount}`);
    }

    async processPatients(storeId, data) {
        logger.info(`[Import] Processing ${data.length} patients for store ${storeId}`);
        const chunkSize = 20;
        let successCount = 0;
        let failCount = 0;

        for (let i = 0; i < data.length; i += chunkSize) {
            const chunk = data.slice(i, i + chunkSize);
            await Promise.all(chunk.map(async (item, idx) => {
                try {
                    // Smart Import outputs 'Patient Name' (canonical)
                    const fullName = item['Patient Name'] || item['Name'] || item['First Name'] || 'Unknown Patient';
                    const nameParts = fullName.trim().split(/\s+/);
                    let firstName = nameParts[0] || 'Unknown';
                    let lastName = nameParts.slice(1).join(' '); // Allow empty string for last name if not present

                    // Fallback for empty last name if needed (Prisma might require it)
                    if (!lastName) lastName = '';

                    const phoneNumber = item['Phone Number'] || item['Phone'];

                    if (!phoneNumber) {
                        logger.warn(`[Import] Skipping patient row ${i + idx}: Missing phone number`);
                        failCount++;
                        return;
                    }

                    await patientService.createPatient({
                        storeId,
                        firstName,
                        lastName,
                        phoneNumber: phoneNumber,
                        email: item['Email'],
                        gender: item['Gender'],
                        age: item['Age'] ? parseInt(item['Age']) : undefined,
                        addressLine1: item['Address'],
                        city: item['City'],
                        state: item['State'],
                        pinCode: item['Pincode'],
                    }).then(() => {
                        successCount++;
                    }).catch(err => {
                        // Check for unique constraint violation (P2002) which is common for duplicates
                        if (err.code === 'P2002') {
                            logger.info(`[Import] Patient already exists: ${phoneNumber}`);
                        } else {
                            logger.error(`[Import] Patient creation failed for ${firstName} ${lastName}: ${err.message}`);
                        }
                        failCount++;
                    });
                } catch (e) {
                    logger.error(`[Import] Patient record processing error:`, e.message);
                    failCount++;
                }
            }));
        }
        logger.info(`[Import] Patient import finished. Success: ${successCount}, Failed: ${failCount}`);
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
        logger.info(`[Import] Processing ${data.length} sales rows for store ${storeId}`);

        // 1. Group by Invoice Number
        const invoices = {};
        data.forEach(row => {
            const invoiceNo = row['Invoice Number'] || row['Invoice No'] || `IMP-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
            if (!invoices[invoiceNo]) {
                invoices[invoiceNo] = {
                    invoiceNumber: invoiceNo,
                    date: row['Date'] || new Date(),
                    patientName: row['Patient Name'] || row['Customer Name'] || 'Walk-in Customer',
                    doctorName: row['Doctor Name'] || row['Doctor'] || null,
                    items: []
                };
            }
            invoices[invoiceNo].items.push(row);
        });

        logger.info(`[Import] Found ${Object.keys(invoices).length} unique invoices.`);

        let successCount = 0;
        let failCount = 0;

        // 2. Process each invoice
        for (const invoiceNo of Object.keys(invoices)) {
            const invoiceData = invoices[invoiceNo];

            try {
                // A. Find/Create Patient
                let patientId = null;
                if (invoiceData.patientName && invoiceData.patientName.toLowerCase() !== 'walk-in customer') {
                    // Try to find by name (fuzzy) or create simple record
                    // Ideally we should match by phone if provided in Sales row, but often it's just name
                    // We'll create a lightweight patient if not found
                    const patient = await patientRepository.searchPatients(storeId, invoiceData.patientName); // Simple search
                    if (patient && patient.length > 0) {
                        patientId = patient[0].id; // Best guess
                    } else {
                        // Create phantom patient? Or just leave null for walk-in
                        const newPatient = await patientService.createPatient({
                            storeId,
                            firstName: invoiceData.patientName.split(' ')[0],
                            lastName: invoiceData.patientName.split(' ').slice(1).join(' ') || '',
                            phoneNumber: '0000000000', // Dummy for import
                        }).catch(() => null); // Ignore if fails (e.g. phone dup)

                        if (newPatient) patientId = newPatient.id;
                    }
                }

                // B. Parse Date
                let saleDate = new Date();
                if (invoiceData.date) {
                    // Handle "DD/MM/YYYY" or valid date string
                    if (typeof invoiceData.date === 'string' && invoiceData.date.includes('/')) {
                        const [d, m, y] = invoiceData.date.split('/');
                        saleDate = new Date(`${y}-${m}-${d}`);
                    } else {
                        saleDate = new Date(invoiceData.date);
                    }
                    if (isNaN(saleDate.getTime())) saleDate = new Date();
                }

                // C. Prepare Items
                const saleItems = [];
                let totalAmount = 0;

                for (const item of invoiceData.items) {
                    const drugName = item['Product Name'] || item['Item Name'];
                    if (!drugName) continue;

                    // Find Drug
                    const drug = await inventoryRepository.findDrugByNameAndManufacturer(drugName, '', storeId);
                    if (!drug) {
                        logger.warn(`[Import] Drug not found for sale: ${drugName}. Skipping item.`);
                        continue;
                    }

                    // Handle Batch
                    let batchId = null;
                    const batchNo = item['Batch Number'] || item['Batch'];

                    if (batchNo) {
                        const batch = await prisma.inventoryBatch.findFirst({
                            where: { storeId, drugId: drug.id, batchNumber: batchNo }
                        });
                        if (batch) batchId = batch.id;
                    }

                    // Fallback Batch (Migration)
                    if (!batchId) {
                        // Find "MIGRATED" batch or create it
                        let migrationBatch = await prisma.inventoryBatch.findFirst({
                            where: { storeId, drugId: drug.id, batchNumber: 'MIGRATED' }
                        });

                        if (!migrationBatch) {
                            migrationBatch = await inventoryService.createBatch({
                                storeId,
                                drugId: drug.id,
                                batchNumber: 'MIGRATED',
                                expiryDate: new Date('2030-01-01'), // Far future
                                mrp: parseFloat(item['MRP'] || item['Amount'] || 0),
                                purchasePrice: 0,
                                quantity: 0, // No stock impact really
                                location: 'ARCHIVE'
                            }, userId);
                        }
                        batchId = migrationBatch.id;
                    }

                    const qty = parseInt(item['Quantity'] || 1);
                    const amount = parseFloat(item['Amount'] || 0);
                    const unitPrice = amount / qty || 0;

                    saleItems.push({
                        drugId: drug.id,
                        batchId: batchId,
                        quantity: qty,
                        mrp: parseFloat(item['MRP'] || unitPrice), // Fallback
                        unitPrice: unitPrice,
                        discount: 0,
                        gstRate: 0, // Simplified
                        lineTotal: amount
                    });

                    totalAmount += amount;
                }

                if (saleItems.length === 0) continue;

                // D. Create Sale
                await saleService.createSale({
                    storeId,
                    patientId,
                    items: saleItems,
                    paymentMethod: 'CASH', // Default
                    discount: 0,
                    subtotal: totalAmount,
                    taxAmount: 0,
                    totalAmount: totalAmount,
                    status: 'COMPLETED',
                    soldBy: userId,
                    createdAt: saleDate // Backdated
                });

                successCount++;
            } catch (err) {
                logger.error(`[Import] Failed to import invoice ${invoiceNo}:`, err.message);
                failCount++;
            }
        }

        logger.info(`[Import] Sales import finished. Success: ${successCount} invoices, Failed: ${failCount}`);
    }
}

module.exports = new OnboardingService();
