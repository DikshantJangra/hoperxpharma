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
const platformEmailService = require('../emailService'); // Platform-wide email service (via ML Config)
const alertService = require('../alertService');

// Helper for throttling
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Onboarding Service - Business logic for onboarding process
 */
class OnboardingService {
    /**
     * Get onboarding progress
     */
    async getProgress(userId) {
        const progress = await onboardingRepository.getProgress(userId);

        // Auto-resume check: If import is stuck in IN_PROGRESS, kick it off again
        if (progress && progress.data && progress.data.importStatus) {
            const status = progress.data.importStatus;
            if (status.global && status.global.status === 'IN_PROGRESS' && status.isImporting === true) {
                const updatedAt = new Date(status.global.updatedAt || 0);
                const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

                if (updatedAt < fiveMinutesAgo) {
                    logger.info(`Detected stalled import for user ${userId}. Auto-resuming...`);
                    const storeUser = await prisma.storeUser.findFirst({ where: { userId } });
                    if (storeUser && progress.data.imports) {
                        this.processImportsAsync(storeUser.storeId, progress.data.imports, userId).catch(err => {
                            logger.error('Failed to auto-resume import:', err);
                        });
                    }
                }
            }
        }

        // Check if user has associated stores
        const storeUser = await prisma.storeUser.findFirst({ where: { userId } });
        const hasStores = !!storeUser;

        // If progress record says complete but no stores (corrupt state), override to false
        if (progress && progress.completed && !hasStores) {
            logger.warn(`Onboarding for user ${userId} marked as complete but no stores found. Overriding to false for frontend.`);
            progress.completed = false;
        }

        return progress;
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
        const { store, licensing, licenses, operatingHours, suppliers, users, pos, inventory, integrations, imports, idempotencyKey } = data;
        
        // Idempotency check: If same idempotency key was recently processed, return existing result
        if (idempotencyKey) {
            const progressRecord = await prisma.onboardingProgress.findUnique({ where: { userId } });
            const progressData = progressRecord?.data || {};

            if (progressData.lastIdempotencyKey === idempotencyKey) {
                const existingStoreUser = await prisma.storeUser.findFirst({
                    where: { userId },
                    include: { store: true }
                });
                if (existingStoreUser) {
                    return {
                        store: existingStoreUser.store,
                        message: 'Onboarding already processed with this idempotency key.',
                        alreadyCompleted: true
                    };
                }
            }
            
            // Check if currently processing this exact key (Race Condition Lock)
            if (progressData.processingKey === idempotencyKey) {
                throw ApiError.conflict('Store creation is already in progress. Please wait.');
            }

            // Lock this idempotency key
            await prisma.onboardingProgress.update({
                where: { userId },
                data: {
                    data: {
                        ...progressData,
                        processingKey: idempotencyKey
                    }
                }
            });
        }
        
        try {
        
        const normalizedStore = {
            ...(store || {}),
            ...(licensing || {})
        };

        // 1. First, check if this user already has ANY store associated with them
        const existingStoreUser = await prisma.storeUser.findFirst({
            where: { userId },
            include: { store: true }
        });

        if (existingStoreUser && !data.isPaidOnboarding) {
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
        const storeEmail = (normalizedStore && normalizedStore.email) || user.email;

        // CRITICAL: Check if store with this email already exists
        const existingStore = await prisma.store.findUnique({
            where: { email: storeEmail }
        });

        if (existingStore) {
            // Check if this store is already associated with this user
            const association = await prisma.storeUser.findFirst({
                where: { storeId: existingStore.id, userId }
            });

            if (association && !data.isPaidOnboarding) {
                logger.info(`Store already exists and associated with user: ${userId}.`);
                await onboardingRepository.markComplete(userId);
                return { store: existingStore, message: 'Store already exists and associated.' };
            } else if (!association) {
                // If it exists but NOT associated with THIS user, check if it's orphaned
                const userCount = await prisma.storeUser.count({
                    where: { storeId: existingStore.id }
                });

                if (userCount === 0) {
                    // Only delete if we are NOT in paid onboarding, OR if existingStoreId doesn't match
                    if (!data.isPaidOnboarding || data.existingStoreId !== existingStore.id) {
                        logger.warn(`Found orphaned store ${existingStore.id} (${existingStore.name}) with email ${storeEmail}. Deleting to allow fresh onboarding.`);
                        await prisma.store.delete({ where: { id: existingStore.id } });
                    }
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

        const { storeLogo, contactName, ...sanitizedStore } = (normalizedStore || {});

        const storeData = {
            ...sanitizedStore,
            displayName: (normalizedStore && normalizedStore.displayName) || (normalizedStore && normalizedStore.name) || 'My Pharmacy',
            businessType: Array.isArray(normalizedStore && normalizedStore.businessType) ? normalizedStore.businessType.join(',') : (normalizedStore && normalizedStore.businessType),
            logoUrl: storeLogo || null,
            email: storeEmail,
            phoneNumber: (normalizedStore && normalizedStore.phoneNumber) || '',
            contactName: contactName // Keep for user update logic in repository
        };

        // Create or Update store with all data atomically
        const createdStore = await onboardingRepository.createCompleteStore(
            storeData,
            licenses,
            operatingHours,
            suppliers,
            users,
            userId,
            finalIntegrations,
            pos,
            inventory,
            data.existingStoreId // Pass the existing store ID if it was created by the payment webhook
        );

        // Create initial free trial subscription automatically IF NO SUBSCRIPTION EXISTS
        // (Prevent overwriting paid subscriptions from Payment flow)
        try {
            const existingSub = await prisma.subscription.findFirst({
                where: { storeId: createdStore.id }
            });

            if (!existingSub) {
                const trialPlan = await subscriptionService.getPlanByName('free_trial');
                if (trialPlan) {
                    await subscriptionService.updateSubscription(createdStore.id, trialPlan.id);
                    logger.info(`Initial free trial created for store ${createdStore.id}`);
                } else {
                    logger.warn('Free trial plan not found during onboarding, skipping initial subscription');
                }
            } else {
                logger.info(`Subscription already exists for store ${createdStore.id} (${existingSub.status}). Skipping default trial.`);
            }
        } catch (err) {
            logger.error(`Failed to create initial trial for store ${createdStore.id}:`, err);
            // Don't fail the whole onboarding if only subscription fails
        }

        // Process Imports (Smart Import) - Fire and forget (Async)
        if (imports) {
            this.processImportsAsync(createdStore.id, imports, userId).catch(err => {
                logger.error('Failed to process imports asynchronously:', err);
            });
        }

        // Handle Logo Migration from Temp to Perm
        if (normalizedStore && normalizedStore.storeLogo && normalizedStore.storeLogo.includes('/tmp/onboarding/')) {
            try {
                const logoUrl = normalizedStore.storeLogo;
                const urlObj = new URL(logoUrl);

                let tempKey = urlObj.pathname.substring(1);
                const onboardingIndex = urlObj.pathname.indexOf('tmp/onboarding/');
                if (onboardingIndex !== -1) {
                    tempKey = urlObj.pathname.substring(onboardingIndex);
                }

                if (tempKey && tempKey.includes('tmp/onboarding/')) {
                    const fileName = tempKey.split('/').pop();
                    const finalKey = `objects/store-assets/${createdStore.id}/logo/${fileName}`;

                    logger.info(`[DEBUG] Attempting logo copyObject. tempKey: ${tempKey}, finalKey: ${finalKey}, original URL: ${store.storeLogo}`);
                    try {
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
                    } catch (err) {
                        if (err.name === 'NotFound' || err.name === 'NoSuchKey' || err.Code === 'NoSuchKey') {
                            logger.warn(`Failed to migrate onboarding logo: Temporary file expired or not found (${tempKey}). Proceeding without logo.`);
                        } else {
                            throw err; // Re-throw unexpected errors
                        }
                    }
                }
            } catch (err) {
                logger.error('Failed to migrate onboarding logo to store assets', err);
            }
        }

        // Send welcome email to owner
        this.sendOwnerWelcomeEmail(createdStore.id, {
            email: storeEmail,
            name: `${normalizedStore.ownerFirstName || ''} ${normalizedStore.ownerLastName || ''}`.trim() || normalizedStore.contactName
        }, userId).catch(err =>
            logger.error('Failed to send owner welcome email', err)
        );

        // Update User Profile (Always do this if data is provided)
        if (normalizedStore && (normalizedStore.profilePic || normalizedStore.profileBio || normalizedStore.contactName || normalizedStore.ownerFirstName || normalizedStore.ownerLastName)) {
            try {
                const firstName = normalizedStore.ownerFirstName || (normalizedStore.contactName ? normalizedStore.contactName.split(' ')[0] : undefined);
                const lastName = normalizedStore.ownerLastName || (normalizedStore.contactName ? normalizedStore.contactName.split(' ').slice(1).join(' ') : undefined);

                const updateData = {
                    firstName: firstName || undefined,
                    lastName: lastName || undefined,
                };

                // CRITICAL FIX: Migrate profile picture from temp onboarding location to permanent location
                if (normalizedStore.profilePic && normalizedStore.profilePic.includes('/tmp/onboarding/')) {
                    try {
                        const urlObj = new URL(normalizedStore.profilePic);
                        let tempKey = urlObj.pathname.substring(1);
                        const onboardingIndex = urlObj.pathname.indexOf('tmp/onboarding/');
                        if (onboardingIndex !== -1) {
                            tempKey = urlObj.pathname.substring(onboardingIndex);
                        }

                        if (tempKey && tempKey.includes('tmp/onboarding/')) {
                            const fileName = tempKey.split('/').pop();
                            const finalKey = `identity/users/${userId}/avatar/${fileName}`;

                            logger.info(`[DEBUG] Attempting profilePic copyObject. tempKey: ${tempKey}, finalKey: ${finalKey}, original URL: ${normalizedStore.profilePic}`);
                            try {
                                await copyObject(tempKey, finalKey);
                                const avatarUrl = getPublicUrl(finalKey);

                                // Store in faceDataUrl field (will be mapped to avatarUrl in API response)
                                updateData.faceDataUrl = avatarUrl;

                                deleteObject(tempKey).catch(err =>
                                    logger.error('Failed to delete temp profile pic after migration', err)
                                );

                                logger.info(`Migrated profile pic from ${tempKey} to ${finalKey}`);
                            } catch (err) {
                                if (err.name === 'NotFound' || err.name === 'NoSuchKey' || err.Code === 'NoSuchKey') {
                                    logger.warn(`Failed to migrate profile picture: Temporary file expired or not found (${tempKey}). Proceeding without profile picture.`);
                                } else {
                                    throw err;
                                }
                            }
                        }
                    } catch (err) {
                        logger.error('Failed to migrate onboarding profile pic', err);
                    }
                } else if (normalizedStore.profilePic && !normalizedStore.profilePic.includes('/tmp/')) {
                    // Already a permanent URL, just store it
                    updateData.faceDataUrl = normalizedStore.profilePic;
                }

                await prisma.user.update({
                    where: { id: userId },
                    data: updateData
                });

                logger.info(`User profile updated for ${userId}`);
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

        // Mark onboarding as complete in DB (and store idempotency key, clearing processingKey)
        await onboardingRepository.markComplete(userId, { idempotencyKey });

        return {
            store: createdStore,
            message: 'Onboarding completed successfully',
        };
        } finally {
            if (idempotencyKey) {
                // Read current to safely modify
                const currentProgress = await prisma.onboardingProgress.findUnique({ where: { userId } });
                if (currentProgress && currentProgress.data && currentProgress.data.processingKey === idempotencyKey) {
                    const { processingKey, ...cleanedData } = currentProgress.data;
                    await prisma.onboardingProgress.update({
                        where: { userId },
                        data: { data: cleanedData }
                    });
                }
            }
        }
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
                    
                    <p style="font-size: 16px; line-height: 1.6;">Hello <strong>${owner.firstName || owner.name || 'Owner'}</strong>,</p>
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


        // Use Platform Email Service (ML Config) instead of Store Email Service
        // This ensures email sends even if store has not configured their own email yet
        const result = await platformEmailService.sendPlatformEmail(owner.email, emailData.subject, emailData.bodyHtml);

        if (result.success) {
            logger.info(`Owner welcome email sent to: ${owner.email} via Platform`);
        } else {
            logger.warn(`Failed to send owner welcome email via Platform: ${result.error || result.message} `);
            // Fallback to store email if platform fails (though unlikely if platform is misconfigured)
            try {
                await emailService.sendEmail(storeId, emailData, adminUserId, { type: 'OWNER_WELCOME', id: storeId });
                logger.info(`Owner welcome email sent to: ${owner.email} via Store Email`);
            } catch (err) {
                logger.error('Both Platform and Store email failed for welcome message', err);
            }
        }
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
                    subject: `Welcome to the team at ${storeName} `,
                    bodyHtml: `
            < div style = "font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px; border: 1px solid #f0f0f0; border-radius: 16px; background-color: #ffffff; color: #1a1a1a;" >
                            <div style="text-align: center; margin-bottom: 30px;">
                                <h1 style="color: #10b981; font-size: 28px; font-weight: 800; margin: 0;">HopeRx Pharma</h1>
                                <p style="color: #6b7280; font-size: 14px; margin-top: 5px;">Modern Pharmacy Management</p>
                            </div>
                            
                            <h2 style="color: #111827; font-size: 20px; font-weight: 700; border-bottom: 2px solid #f3f4f6; padding-bottom: 15px; margin-bottom: 20px;">Welcome to ${storeName}!</h2>
                            
                            <p style="font-size: 16px; line-height: 1.6;">Hello <strong>${user.firstName || user.name || 'Team Member'}</strong>,</p>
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
                        </div >
            `,
                };

                // Use Platform Email Service for team accounts during onboarding
                const result = await platformEmailService.sendPlatformEmail(user.email, emailData.subject, emailData.bodyHtml);

                if (result.success) {
                    logger.info(`Welcome email sent to team member: ${user.email} via Platform`);
                } else {
                    logger.warn(`Failed to send welcome email to ${user.email} via Platform: ${result.error || result.message}`);
                }
            } catch (err) {
                logger.error(`Failed to send welcome email to ${user.email}: `, err);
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

        // Helper to update progress - store in OnboardingProgress JSON
        const updateProgress = async (stage, status, details = {}, currentSummary = null) => {
            try {
                // Fetch current progress first to merge deep properties if needed
                const current = await onboardingRepository.getProgress(userId);
                const currentData = current ? current.data : {};

                await prisma.onboardingProgress.update({
                    where: { userId },
                    data: {
                        data: {
                            ...currentData,
                            importStatus: {
                                ...(currentData.importStatus || {}),
                                [stage]: { status, ...details, updatedAt: new Date() },
                                global: {
                                    ...(currentData.importStatus?.global || {}),
                                    updatedAt: new Date()
                                },
                                isImporting: (stage === 'global') ? (status === 'IN_PROGRESS') : (currentData.importStatus?.isImporting !== false),
                                summary: currentSummary || currentData.importStatus?.summary || summary
                            }
                        }
                    }
                });
            } catch (err) {
                logger.warn(`Failed to update import progress for ${stage}: ${err.message}`);
            }
        };

        // Summary collector
        const summary = { suppliers: null, inventory: null, patients: null, sales: null };

        try {
            await updateProgress('global', 'IN_PROGRESS', { startTime });

            // Fire "Import Started" alert
            try {
                await alertService.createAlert(storeId, {
                    title: 'Data Import Started',
                    description: 'Your onboarding data import has started. Suppliers, inventory, patients, and sales are being processed in the background.',
                    category: 'SYSTEM',
                    severity: 'INFO',
                    priority: 'LOW',
                    source: 'onboarding-import',
                    channels: ['IN_APP'],
                });
            } catch (alertErr) {
                logger.warn('Failed to create import-started alert', alertErr.message);
            }

            // 1. Suppliers (Independent)
            const currentStatus = (await onboardingRepository.getProgress(userId))?.data?.importStatus || {};

            if (imports.suppliers && imports.suppliers.uploaded && Array.isArray(imports.suppliers.data) && currentStatus.suppliers?.status !== 'COMPLETED') {
                const count = imports.suppliers.data.length;
                logger.info(`Starting supplier import for store ${storeId} with ${count} records`);
                await updateProgress('suppliers', 'IN_PROGRESS', { count });

                const result = await this.processSuppliers(storeId, imports.suppliers.data);
                summary.suppliers = { total: count, ...result };

                await updateProgress('suppliers', 'COMPLETED', { count, ...result }, summary);
                logger.info(`Finished supplier import for store ${storeId}`);
            } else if (currentStatus.suppliers?.status === 'COMPLETED') {
                summary.suppliers = currentStatus.summary?.suppliers || { successCount: 0, total: 0 };
                logger.info(`Skipping completed supplier import for store ${storeId}`);
            } else {
                logger.info(`No supplier data provided for import(store: ${storeId})`);
            }

            // 2. Inventory (Depends on Suppliers)
            if (imports.inventory && imports.inventory.uploaded && Array.isArray(imports.inventory.data) && currentStatus.inventory?.status !== 'COMPLETED') {
                const count = imports.inventory.data.length;
                logger.info(`Starting inventory import for store ${storeId} with ${count} records`);
                await updateProgress('inventory', 'IN_PROGRESS', { count });

                const result = await this.processInventory(storeId, imports.inventory.data, userId);
                summary.inventory = { total: count, ...result };

                await updateProgress('inventory', 'COMPLETED', { count, ...result }, summary);
                logger.info(`Finished inventory import for store ${storeId}`);
            } else if (currentStatus.inventory?.status === 'COMPLETED') {
                summary.inventory = currentStatus.summary?.inventory || { successCount: 0, total: 0 };
                logger.info(`Skipping completed inventory import for store ${storeId}`);
            } else {
                logger.info(`No inventory data provided for import(store: ${storeId})`);
            }

            // 3. Patients (Independent)
            if (imports.patients && imports.patients.uploaded && Array.isArray(imports.patients.data) && currentStatus.patients?.status !== 'COMPLETED') {
                const count = imports.patients.data.length;
                logger.info(`Starting patient import for store ${storeId} with ${count} records`);
                await updateProgress('patients', 'IN_PROGRESS', { count });

                const result = await this.processPatients(storeId, imports.patients.data);
                summary.patients = { total: count, ...result };

                await updateProgress('patients', 'COMPLETED', { count, ...result }, summary);
                logger.info(`Finished patient import for store ${storeId}`);
            } else if (currentStatus.patients?.status === 'COMPLETED') {
                summary.patients = currentStatus.summary?.patients || { successCount: 0, total: 0 };
                logger.info(`Skipping completed patient import for store ${storeId}`);
            } else {
                logger.info(`No patient data provided for import(store: ${storeId})`);
            }

            // 4. Sales (Depends on Inventory and Patients)
            if (imports.sales && imports.sales.uploaded && Array.isArray(imports.sales.data) && currentStatus.sales?.status !== 'COMPLETED') {
                const count = imports.sales.data.length;
                logger.info(`Starting sales import for store ${storeId} with ${count} records`);
                await updateProgress('sales', 'IN_PROGRESS', { count });

                const result = await this.processSales(storeId, imports.sales.data, userId);
                summary.sales = { total: count, ...result };

                await updateProgress('sales', 'COMPLETED', { count, ...result }, summary);
                logger.info(`Finished sales import for store ${storeId}`);
            } else if (currentStatus.sales?.status === 'COMPLETED') {
                summary.sales = currentStatus.summary?.sales || { successCount: 0, total: 0 };
                logger.info(`Skipping completed sales import for store ${storeId}`);
            } else {
                logger.info(`No sales data provided for import(store: ${storeId})`);
            }

            const duration = (Date.now() - startTime) / 1000;

            // Build final summary
            const finalProgress = await onboardingRepository.getProgress(userId);
            const currentData = finalProgress ? finalProgress.data : {};
            await prisma.onboardingProgress.update({
                where: { userId },
                data: {
                    data: {
                        ...currentData,
                        importStatus: {
                            ...(currentData.importStatus || {}),
                            global: { status: 'COMPLETED', duration, updatedAt: new Date() },
                            isImporting: false,
                            summary
                        }
                    }
                }
            });

            // Fire "Import Completed" alert with summary
            try {
                const parts = [];
                if (summary.suppliers) parts.push(`Suppliers: ${summary.suppliers.successCount}/${summary.suppliers.total}`);
                if (summary.inventory) parts.push(`Inventory: ${summary.inventory.successCount}/${summary.inventory.total}`);
                if (summary.patients) parts.push(`Patients: ${summary.patients.successCount}/${summary.patients.total}`);
                if (summary.sales) parts.push(`Sales: ${summary.sales.successCount}/${summary.sales.total}`);

                const totalFailed = [summary.suppliers, summary.inventory, summary.patients, summary.sales]
                    .filter(Boolean).reduce((sum, s) => sum + (s.failCount || 0), 0);

                await alertService.createAlert(storeId, {
                    title: 'Data Import Completed',
                    description: `Import finished in ${Math.round(duration)}s. ${parts.join(' | ')}${totalFailed > 0 ? `. ${totalFailed} item(s) failed.` : '. All items imported successfully!'}`,
                    category: 'SYSTEM',
                    severity: totalFailed > 0 ? 'WARNING' : 'INFO',
                    priority: totalFailed > 0 ? 'MEDIUM' : 'LOW',
                    source: 'onboarding-import',
                    channels: ['IN_APP'],
                    metadata: { summary, duration },
                });
            } catch (alertErr) {
                logger.warn('Failed to create import-completed alert', alertErr.message);
            }

            logger.info(`Async import processing completed for store ${storeId} in ${duration}s`);
        } catch (err) {
            logger.error(`Async import processing failed for store ${storeId}`, err);
            // Update progress to FAILED
            try {
                const failedProgress = await onboardingRepository.getProgress(userId);
                const failedData = failedProgress ? failedProgress.data : {};
                await prisma.onboardingProgress.update({
                    where: { userId },
                    data: {
                        data: {
                            ...failedData,
                            importStatus: {
                                ...(failedData.importStatus || {}),
                                global: { status: 'FAILED', error: err.message, updatedAt: new Date() },
                                isImporting: false,
                                summary
                            }
                        }
                    }
                });
            } catch (e) {
                logger.warn('Failed to update error status', e);
            }

            // Fire "Import Failed" alert
            try {
                await alertService.createAlert(storeId, {
                    title: 'Data Import Failed',
                    description: `Import failed: ${err.message}`,
                    category: 'SYSTEM',
                    severity: 'CRITICAL',
                    priority: 'HIGH',
                    source: 'onboarding-import',
                    channels: ['IN_APP'],
                    metadata: { error: err.message, summary },
                });
            } catch (alertErr) {
                logger.warn('Failed to create import-failed alert', alertErr.message);
            }
        }
    }

    async processSuppliers(storeId, data) {
        let successCount = 0;
        let failCount = 0;

        for (const item of data) {
            try {
                const name = item['Supplier Name'] || item['Name'];
                if (!name) continue;

                const supplierData = {
                    name: name,
                    contactName: item['Contact Name'] || name,
                    phoneNumber: item['Phone Number'] || '0000000000',
                    email: item['Email'] || null,
                    gstin: item['GSTIN'] || null,
                    dlNumber: item['Drug License'] || null,
                    addressLine1: item['Address'] || 'Not Provided',
                    city: item['City'] || 'Unknown',
                    state: item['State'] || 'Unknown',
                    pinCode: item['Pincode'] || '000000',
                    category: 'DISTRIBUTOR',
                    status: 'Active',
                    storeId: storeId
                };

                const existing = await supplierRepository.findByName(name, storeId);

                if (existing) {
                    await supplierService.updateSupplier(existing.id, supplierData, storeId);
                } else {
                    await supplierService.createSupplier(supplierData);
                }
                successCount++;
            } catch (e) {
                logger.error(`Failed to import supplier ${item['Supplier Name'] || item['Name']} `, e.message);
                failCount++;
            }

            // Throttling: Substantial delay after each single supplier record
            await sleep(1000);
        }
        logger.info(`[Import] Supplier import finished. Success: ${successCount}, Failed: ${failCount}`);
        return { successCount, failCount };
    }

    async processPatients(storeId, data) {
        logger.info(`[Import] Processing ${data.length} patients for store ${storeId}`);
        let successCount = 0;
        let failCount = 0;

        for (const item of data) {
            try {
                const fullName = item['Patient Name'] || item['Name'] || item['First Name'] || 'Unknown Patient';
                const nameParts = fullName.trim().split(/\s+/);
                let firstName = nameParts[0] || 'Unknown';
                let lastName = nameParts.slice(1).join(' ');

                if (!lastName) lastName = '';

                const phoneNumber = item['Phone Number'] || item['Phone'];

                if (!phoneNumber) {
                    failCount++;
                    continue;
                }

                let dateOfBirth = undefined;
                const dobVal = item['Date of Birth'];
                if (dobVal instanceof Date) {
                    dateOfBirth = dobVal;
                } else if (dobVal) {
                    try {
                        dateOfBirth = new Date(dobVal);
                        if (isNaN(dateOfBirth.getTime())) dateOfBirth = undefined;
                    } catch (e) { dateOfBirth = undefined; }
                }

                if (!dateOfBirth) {
                    const ageVal = item['Age'];
                    if (ageVal) {
                        const age = parseInt(ageVal);
                        if (!isNaN(age) && age > 0 && age < 150) {
                            dateOfBirth = new Date();
                            dateOfBirth.setFullYear(dateOfBirth.getFullYear() - age);
                        }
                    }
                }

                await patientService.createPatient({
                    storeId,
                    firstName,
                    lastName,
                    phoneNumber: phoneNumber,
                    email: item['Email'],
                    gender: item['Gender'],
                    dateOfBirth: dateOfBirth,
                    addressLine1: item['Address'],
                    city: item['City'],
                    state: item['State'],
                    pinCode: item['Pincode'],
                }).then(() => {
                    successCount++;
                }).catch(err => {
                    if (err.code === 'P2002') {
                        logger.info(`[Import] Patient already exists: ${phoneNumber}`);
                    } else {
                        logger.error(`[Import] Patient creation failed: ${err.message}`);
                    }
                    failCount++;
                });
            } catch (e) {
                logger.error(`[Import] Patient processing error:`, e.message);
                failCount++;
            }

            // Throttling: Substantial delay after each single patient record
            await sleep(1000);
        }
        logger.info(`[Import] Patient import finished. Success: ${successCount}, Failed: ${failCount}`);
        return { successCount, failCount };
    }

    async processInventory(storeId, data, userId) {
        let successCount = 0;
        let failCount = 0;
        // Sequential validation needed for findOrCreateDrug race conditions
        for (const item of data) {
            try {
                // 1. Find or Create Supplier
                let supplierId = null;
                const supplierName = item['Supplier Name'] || item['Supplier'];
                if (supplierName) {
                    const existing = await supplierRepository.findByName(supplierName, storeId);
                    if (existing) {
                        supplierId = existing.id;
                    } else {
                        const newSupplier = await supplierService.createSupplier({
                            name: supplierName,
                            contactName: supplierName,
                            phoneNumber: '0000000000',
                            addressLine1: 'Not Provided',
                            city: 'Unknown',
                            state: 'Unknown',
                            pinCode: '000000',
                            category: 'DISTRIBUTOR',
                            status: 'Active',
                            storeId: storeId
                        });
                        supplierId = newSupplier.id;
                    }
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
                        manufacturer: item['Manufacturer'] || 'Unknown',
                        form: item['Form'] || 'Unknown',
                        hsnCode: item['HSN Code'] || item['HSN'],
                        baseUnit: item['Base Unit'] || 'Unit',
                        displayUnit: item['Display Unit'] || 'Strip',
                        unitsPerPack: parseInt(item['Units Per Pack'] || item['Tablets Per Strip'] || 1),
                        genericName: item['Generic Name'],
                        gstRate: parseFloat(item['GST'] || item['GST Rate'] || item['Tax'] || 12)
                    }, userId);
                    drugId = newDrug.id;
                }

                // 3. Create Inventory Batch
                if (item['Batch Number']) {
                    const receivedUnit = item['Display Unit'] || item['Unit'] || 'Strip';
                    const unitsPerPack = parseInt(item['Units Per Pack'] || item['Tablets Per Strip'] || 1);

                    await inventoryService.createBatch({
                        storeId,
                        drugId: drugId,
                        batchNumber: item['Batch Number'],
                        expiryDate: item['Expiry Date'], // Already a Date object from SmartImportService
                        mrp: item['MRP'] || 0,
                        purchasePrice: item['Purchase Rate'] || item['Purchase Price'] || 0,
                        quantity: item['Quantity'] || 0,
                        supplierId: supplierId,
                        location: item['Rack/Shelf'] || item['Rack'] || item['Shelf'],
                        receivedUnit: receivedUnit,
                        unitsPerPack: unitsPerPack
                    }, userId);
                }
                successCount++;

                // Throttling: INCREASED delay after each inventory record
                await sleep(500);
            } catch (err) {
                logger.error(`Failed to import inventory item ${item['Product Name'] || item['Name']}: `, err.message);
                failCount++;
            }
        }
        logger.info(`[Import] Inventory import finished.Success: ${successCount}, Failed: ${failCount} `);
        return { successCount, failCount };
    }

    async processSales(storeId, data, userId) {
        logger.info(`[Import] Processing ${data.length} sales rows for store ${storeId}`);

        // 1. Group by Invoice Number
        const invoices = {};
        data.forEach(row => {
            const invoiceNo = row['Invoice Number'] || row['Invoice No'] || `IMP - ${Date.now()} -${Math.random().toString(36).substr(2, 5)} `;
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
                            // Random 10-digit phone starting with 999 to avoid collisions but pass validation
                            phoneNumber: `999${Math.floor(1000000 + Math.random() * 9000000)} `,
                        }).catch(() => null); // Ignore if fails (e.g. phone dup)

                        if (newPatient) patientId = newPatient.id;
                    }
                }

                // B. Parse Date
                let saleDate = new Date();
                if (invoiceData.date) {
                    if (invoiceData.date instanceof Date) {
                        saleDate = invoiceData.date;
                    } else if (typeof invoiceData.date === 'string' && invoiceData.date.includes('/')) {
                        const [d, m, y] = invoiceData.date.split('/');
                        saleDate = new Date(`${y} -${m.padStart(2, '0')} -${d.padStart(2, '0')} `);
                    } else {
                        saleDate = new Date(invoiceData.date);
                    }
                    if (isNaN(saleDate.getTime())) {
                        logger.warn(`[Import] Invalid date for invoice ${invoiceNo}: ${invoiceData.date}. Using current date.`);
                        saleDate = new Date();
                    }
                }

                // C. Prepare Items
                const saleItems = [];
                let totalAmount = 0;

                for (const item of invoiceData.items) {
                    const drugName = item['Product Name'] || item['Item Name'];
                    if (!drugName) continue;

                    // Find Drug
                    // Improved lookup: Try exact match first, then fuzzy match by name
                    let drug = await inventoryRepository.findDrugByNameAndManufacturer(drugName, '', storeId);
                    if (!drug) {
                        // Try searching by name only if manufacturer match failed
                        const searchResults = await inventoryRepository.findDrugs({
                            storeId,
                            search: drugName,
                            limit: 1
                        });
                        if (searchResults.drugs && searchResults.drugs.length > 0) {
                            drug = searchResults.drugs[0];
                        }
                    }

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

                    let qty = parseInt(item['Quantity']);
                    if (isNaN(qty) || qty <= 0) qty = 1;

                    let amount = parseFloat(item['Amount']);
                    if (isNaN(amount)) amount = 0;

                    const unitPrice = amount / qty || 0;

                    let mrp = parseFloat(item['MRP'] || item['Amount']);
                    if (isNaN(mrp)) mrp = unitPrice;

                    saleItems.push({
                        drugId: drug.id,
                        batchId: batchId,
                        quantity: qty,
                        mrp: mrp,
                        unitPrice: unitPrice,
                        discount: 0,
                        gstRate: 0, // Simplified
                        lineTotal: amount
                    });

                    totalAmount += amount;
                }

                if (saleItems.length === 0) continue;

                // D. Data Integrity Check (Hard Catch)
                // This ensures we never send NaN or non-finite values to the sale service
                const isDataInvalid = saleItems.some(it => !isFinite(it.mrp) || !isFinite(it.quantity) || !isFinite(it.lineTotal)) || !isFinite(totalAmount);
                if (isDataInvalid) {
                    throw new Error(`Data Integrity Error: Invoice ${invoiceNo} contains invalid or non - finite numeric values.Please check source data.`);
                }

                // E. Create Sale Payload
                const salePayload = {
                    storeId,
                    items: saleItems.map(item => ({
                        drugId: item.drugId,
                        batchId: item.batchId,
                        quantity: item.quantity,
                        mrp: item.mrp || item.unitPrice, // Use prepared mrp
                        gstRate: item.gstRate || 0,
                        discount: item.discount || 0
                    })),
                    patientId: patientId,
                    subtotal: totalAmount, // Pre-calculate subtotal for Prisma safety
                    total: totalAmount,    // Pre-calculate total
                    paymentSplits: [{
                        method: 'CASH',
                        amount: totalAmount
                    }],
                    // Note: 'notes' field removed - not in Sale schema
                    // Invoice number is tracked via invoiceNumber field
                    createdAt: saleDate
                };

                await saleService.createQuickSale(salePayload, userId);

                successCount++;

                // Throttling: Substantial delay after each invoice (1.5 seconds)
                // Sale creation is VERY heavy (GST calculations, inventory updates, ledger entries)
                await sleep(1500);
            } catch (err) {
                logger.error(`[Import] Failed to import invoice ${invoiceNo}: `, err.message);
                failCount++;
            }
        }

        logger.info(`[Import] Sales import finished.Success: ${successCount} invoices, Failed: ${failCount} `);
        return { successCount, failCount };
    }
}

module.exports = new OnboardingService();
