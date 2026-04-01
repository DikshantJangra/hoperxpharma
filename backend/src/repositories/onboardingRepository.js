const prisma = require('../db/prisma');
const logger = require('../config/logger');
const ApiError = require('../utils/ApiError');

// Map day names to numbers (0 = Sunday, 6 = Saturday)
const DAY_MAP = {
    'Sunday': 0,
    'Monday': 1,
    'Tuesday': 2,
    'Wednesday': 3,
    'Thursday': 4,
    'Friday': 5,
    'Saturday': 6
};

/**
 * Onboarding Repository - Data access layer for onboarding operations
 */
class OnboardingRepository {
    /**
     * Get onboarding progress for user
     */
    async getProgress(userId) {
        // 1. Check persistent progress first (Setup Wizard & Saved Steps)
        const progress = await prisma.onboardingProgress.findUnique({
            where: { userId }
        });

        if (progress) {
            // Fetch connected email accounts for this store if storeId exists in progress data
            // (During wizard, storeId might be in the data JSON)
            const storeId = progress.data?.storeId;
            let connectedEmail = null;

            // Note: EmailAccount has been removed from schema. Email integrations are not fetched anymore.
            const storeUser = await prisma.storeUser.findFirst({
                where: { userId, isPrimary: true },
                include: { store: true }
            });

            if (storeUser && storeUser.store && !connectedEmail) {
                // EmailAccount checking removed
            }

            const mergedData = { ...progress.data };
            if (connectedEmail) {
                mergedData.integrations = {
                    ...mergedData.integrations,
                    email: connectedEmail
                };
            }

            return {
                completed: progress.isComplete,
                steps: {},
                currentStep: progress.currentStep,
                completedSteps: progress.completedSteps || [],
                data: mergedData,
                mode: progress.mode,
                storeId: storeUser?.storeId || progress.data?.storeId || null
            };
        }

        // 2. Fallback: Check existing store (Legacy/Safety)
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
                subscription: true,
            },
        });

        if (stores.length === 0) {
            // Get user info to pre-fill step 1
            const user = await prisma.user.findUnique({
                where: { id: userId },
                select: { email: true, firstName: true, lastName: true, phoneNumber: true }
            });

            return {
                completed: false,
                steps: {
                    storeCreated: false,
                    licensesAdded: false,
                    hoursConfigured: false,
                    subscriptionActive: false,
                },
                currentStep: 1,
                data: {
                    storeIdentity: {
                        email: user?.email || '',
                        pharmacyName: user?.firstName ? `${user.firstName}'s Pharmacy` : '',
                        displayName: user?.firstName ? `${user.firstName}'s Pharmacy` : '',
                        phoneNumber: user?.phoneNumber || ''
                    }
                },
                mode: null
            };
        }

        const store = stores[0]; // Primary store
        const steps = {
            storeCreated: true,
            licensesAdded: store.licenses.length > 0,
            hoursConfigured: store.operatingHours.length > 0,
            subscriptionActive: !!store.subscription,
        };

        const completed = Object.values(steps).every((step) => step === true);

        let currentStep = 10; // Default to completed/last step if store exists
        if (!steps.licensesAdded) currentStep = 2; // Assuming Store is Step 1
        else if (!steps.hoursConfigured) currentStep = 3;
        else if (!steps.subscriptionActive) currentStep = 4;

        // This fallback mapping is rough, ideally we rely on OnboardingProgress table

        return {
            completed,
            steps,
            currentStep,
            storeId: store.id,
            mode: 'REAL' // If they have a store, they are in REAL mode
        };
    }

    /**
     * Mark onboarding as complete
     * @param {string} userId - The user ID
     * @param {Object} options - Optional parameters
     * @param {string} options.idempotencyKey - Key to prevent duplicate processing
     */
    async markComplete(userId, options = {}) {
        try {
            // Verify that the user has at least one associated store before marking as complete
            // This prevents orphaned 'complete' states that cause 403 errors on the dashboard
            const storeCount = await prisma.storeUser.count({
                where: { userId }
            });

            if (storeCount === 0) {
                console.error(`Cannot mark onboarding complete for user ${userId}: No associated stores found.`);
                return false;
            }

            const updateData = {
                isComplete: true,
                currentStep: 10,
                updatedAt: new Date()
            };

            // Store idempotency key if provided
            if (options?.idempotencyKey) {
                // Get existing data to merge
                const existingProgress = await prisma.onboardingProgress.findUnique({
                    where: { userId },
                    select: { data: true }
                });
                
                updateData.data = {
                    ...(existingProgress?.data || {}),
                    lastIdempotencyKey: options.idempotencyKey,
                    completedAt: new Date().toISOString()
                };
            }

            await prisma.onboardingProgress.update({
                where: { userId },
                data: updateData
            });
            return true;
        } catch (error) {
            console.error('Failed to mark onboarding complete:', error);
            // Fallback: If progress record doesn't exist, we can't mark it, 
            // but the fact they have a store (checked elsewhere) will suffice
            return false;
        }
    }

    /**
     * Create complete store setup (atomic)
     */
    async createCompleteStore(storeData, licenses, hours, suppliers, users, userId, integrations = null, posData = null, inventoryData = null, existingStoreId = null) {
        return await prisma.$transaction(async (tx) => {
            // 1. Sanitize Store Data (Extract only fields present in schema)
            const { contactName, storeLogo, ...rest } = storeData;

            const validStoreFields = [
                'name', 'displayName', 'email', 'phoneNumber', 'businessType',
                'logoUrl', 'addressLine1', 'addressLine2', 'city', 'state',
                'pinCode', 'landmark', 'is24x7', 'homeDelivery', 'latitude',
                'longitude', 'geofenceRadius', 'dlNumber', 'gstin', 'whatsapp',
                'pan', 'jurisdiction', 'whatsappMode'
            ];

            const dbStoreData = {};

            // Internal mapping for alternative keys coming from frontend
            const keyMap = {
                'storeName': 'name',
                'pharmacyName': 'name',
                'address': 'addressLine1',
                'gstNumber': 'gstin',
                'gstin': 'gstin',
                'dlNumber': 'dlNumber',
            };

            // Apply mapping for aliased fields
            Object.keys(keyMap).forEach(key => {
                if (rest[key] !== undefined && dbStoreData[keyMap[key]] === undefined) {
                    dbStoreData[keyMap[key]] = rest[key];
                }
            });

            // Map all standard fields
            validStoreFields.forEach(field => {
                if (rest[field] !== undefined) {
                    dbStoreData[field] = rest[field];
                }
            });

            // Map aliases if service layer missed them
            if (storeLogo && !dbStoreData.logoUrl) dbStoreData.logoUrl = storeLogo;

            // Ensure required fields are present with defaults
            const storeDataWithDefaults = {
                ...dbStoreData,
                addressLine1: dbStoreData.addressLine1,
                city: dbStoreData.city,
                state: dbStoreData.state,
                pinCode: dbStoreData.pinCode,
                displayName: dbStoreData.displayName || dbStoreData.name
            };

            // Create or update store
            let store;
            if (existingStoreId) {
                store = await tx.store.update({
                    where: { id: existingStoreId },
                    data: storeDataWithDefaults,
                });
                logger.info(`[OnboardingRepo] Updated existing store ${existingStoreId}`);
            } else {
                store = await tx.store.create({
                    data: storeDataWithDefaults,
                });
                logger.info(`[OnboardingRepo] Created new store ${store.id}`);
            }

            // 2. Associate user & Update profile
            logger.info(`[OnboardingRepo] Updating user ${userId} profile and role...`);
            if (storeData.ownerFirstName || storeData.contactName || storeData.phoneNumber || storeData.approvalPin || storeData.profilePic) {
                // Check if phoneNumber is already taken by ANOTHER user
                if (storeData.phoneNumber) {
                    const existingPhoneUser = await tx.user.findFirst({
                        where: { phoneNumber: storeData.phoneNumber, NOT: { id: userId } }
                    });
                    if (existingPhoneUser) {
                        logger.error(`[OnboardingRepo] Phone number collision: ${storeData.phoneNumber}`);
                        throw ApiError.conflict(`Phone number ${storeData.phoneNumber} is already associated with another account`);
                    }
                }

                const userUpdateData = {
                    firstName: storeData.ownerFirstName || (storeData.contactName ? storeData.contactName.split(' ')[0] : undefined),
                    lastName: storeData.ownerLastName || (storeData.contactName ? storeData.contactName.split(' ').slice(1).join(' ') : undefined),
                    phoneNumber: storeData.phoneNumber || undefined,
                    approvalPin: storeData.approvalPin || undefined,
                    faceDataUrl: storeData.profilePic || undefined,
                    role: 'ADMIN',  // Set role enum to ADMIN for store owner
                    ...(storeData.profileBio ? { preferences: { bio: storeData.profileBio } } : {})
                };

                logger.debug(`[OnboardingRepo] User update data: ${JSON.stringify(userUpdateData)}`);
                await tx.user.update({
                    where: { id: userId },
                    data: userUpdateData
                });
                logger.info(`[OnboardingRepo] User ${userId} successfully updated.`);

                // Save profile picture to UserAvatar table if provided
                if (storeData.profilePic) {
                    logger.info(`[OnboardingRepo] Creating avatar for user ${userId}...`);
                    const crypto = require('crypto');
                    const sha = crypto.createHash('sha256').update(storeData.profilePic).digest('hex');

                    await tx.userAvatar.create({
                        data: {
                            userId,
                            sha,
                            key: storeData.profilePic,
                            version: 1,
                            isActive: true,
                        }
                    });
                }
            }

            // Ensure primary store user association exists
            const existingAssociation = await tx.storeUser.findUnique({
                where: {
                    userId_storeId: { userId, storeId: store.id }
                }
            });

            if (!existingAssociation) {
                await tx.storeUser.create({
                    data: {
                        storeId: store.id,
                        userId,
                        isPrimary: true, // This is the owner/primary user
                    },
                });
            }

            // Ensure ADMIN role assignment exists
            const adminRole = await tx.role.findFirst({
                where: { 
                    name: { in: ['ADMIN', 'Admin'] },
                    builtIn: true 
                }
            });

            if (adminRole) {
                const existingRole = await tx.userRoleAssignment.findFirst({
                    where: { userId, roleId: adminRole.id, storeId: store.id }
                });

                if (!existingRole) {
                    await tx.userRoleAssignment.create({
                        data: {
                            userId,
                            roleId: adminRole.id,
                            storeId: store.id
                        }
                    });
                }
            }

            // Save email integration to EmailAccount
            if (integrations && integrations.email && integrations.email.connected) {
                await tx.emailAccount.create({
                    data: {
                        storeId: store.id,
                        email: integrations.email.email,
                        provider: 'GMAIL',
                        authMethod: 'OAUTH',
                        gmailRefreshToken: integrations.email.gmailRefreshToken,
                        gmailAccessToken: integrations.email.gmailAccessToken,
                        gmailTokenExpiry: integrations.email.gmailTokenExpiry,
                        oauthConnectedAt: integrations.email.oauthConnectedAt,
                        isPrimary: true,
                        isVerified: true,
                        isActive: true
                    }
                });
            }

            // Add licenses if provided
            if (licenses && licenses.length > 0) {
                await Promise.all(
                    licenses.map((license) =>
                        tx.storeLicense.create({
                            data: {
                                storeId: store.id,
                                type: license.type,
                                number: license.licenseNumber || license.number || license.gstin || license.dlNumber,
                                validFrom: new Date(license.issuedDate || license.validFrom || license.dlValidityStart || new Date()),
                                validTo: new Date(license.expiryDate || license.validTo || license.dlValidityEnd || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)),
                                documentUrl: license.documentUrl || null,
                                status: 'Active',
                            },
                        })
                    )
                );
            }

            // Add operating hours if provided
            if (hours && hours.length > 0) {
                await Promise.all(
                    hours.map((hour) => {
                        const dayOfWeek = typeof hour.dayOfWeek === 'string'
                            ? DAY_MAP[hour.dayOfWeek]
                            : hour.dayOfWeek;

                        return tx.storeOperatingHours.create({
                            data: {
                                ...hour,
                                dayOfWeek,
                                storeId: store.id,
                            },
                        });
                    })
                );
            }

            // Create suppliers
            if (suppliers && suppliers.length > 0) {
                await Promise.all(
                    suppliers.map((supplier) =>
                        tx.supplier.create({
                            data: {
                                store: {
                                    connect: { id: store.id }
                                },
                                name: supplier.name,
                                category: supplier.category,
                                status: 'Active',
                                contactName: supplier.name,
                                phoneNumber: supplier.phone,
                                email: supplier.email || null,
                                whatsapp: supplier.phone,
                                gstin: supplier.gstin || null,
                                dlNumber: supplier.dlNumber || null,
                                pan: supplier.pan || null,
                                addressLine1: supplier.addressLine1 || null,
                                addressLine2: supplier.deliveryArea ? (supplier.addressLine2 ? `${supplier.addressLine2}, ${supplier.deliveryArea}` : supplier.deliveryArea) : (supplier.addressLine2 || null),
                                city: supplier.city || null,
                                state: supplier.state || null,
                                pinCode: supplier.pinCode || null,
                                paymentTerms: supplier.creditTerms || null,
                                creditLimit: supplier.creditLimit ? parseFloat(supplier.creditLimit) : null,
                            },
                        })
                    )
                );
            }

            // Create user accounts for team members (only if they have valid email and phone)
            if (users && users.length > 0) {
                const bcrypt = require('bcrypt');
                const defaultPassword = await bcrypt.hash('Change@123', 10);

                await Promise.all(
                    users.map(async (user) => {
                        // Skip if no valid email or phone
                        if (!user.email || !user.phone) {
                            return;
                        }

                        // Map role to schema enum
                        const roleMap = {
                            'PHARMACIST': 'PHARMACIST',
                            'MANAGER': 'PHARMACIST',
                            'CASHIER': 'CASHIER',
                            'ASSISTANT': 'TECHNICIAN',
                            'TECHNICIAN': 'TECHNICIAN',
                        };
                        const userRole = user.role ? user.role.toUpperCase() : 'PHARMACIST';
                        const mappedRole = roleMap[userRole] || 'PHARMACIST';

                        // Check for existing user by email or phone
                        let teamUser = await tx.user.findFirst({
                            where: {
                                OR: [
                                    { email: user.email },
                                    { phoneNumber: user.phone }
                                ]
                            }
                        });

                        if (!teamUser) {
                            const timestamp = Date.now();
                            const random = Math.random().toString(36).substring(2, 5).toUpperCase();
                            const employeeId = `EMP-${timestamp}-${random}`;

                            teamUser = await tx.user.create({
                                data: {
                                    email: user.email,
                                    phoneNumber: user.phone,
                                    passwordHash: user.password ? await bcrypt.hash(user.password, 10) : defaultPassword,
                                    firstName: user.firstName,
                                    lastName: user.lastName,
                                    approvalPin: user.pin,
                                    employeeId,
                                    isActive: true,
                                },
                            });
                        }

                        // Associate user with store
                        const existingAssociation = await tx.storeUser.findUnique({
                            where: {
                                userId_storeId: {
                                    userId: teamUser.id,
                                    storeId: store.id
                                }
                            }
                        });

                        if (!existingAssociation) {
                            await tx.storeUser.create({
                                data: {
                                    storeId: store.id,
                                    userId: teamUser.id,
                                    isPrimary: false,
                                },
                            });

                            // Create RBAC assignment
                            const roleRecord = await tx.role.findFirst({
                                where: { name: mappedRole, builtIn: true }
                            });
                            if (roleRecord) {
                                await tx.userRoleAssignment.create({
                                    data: {
                                        userId: teamUser.id,
                                        roleId: roleRecord.id,
                                        storeId: store.id
                                    }
                                });
                            }
                        }
                    })
                );
            }

            // 3. Create Store Settings (ATOMIC)
            const rawSettings = {
                storeId: store.id,
                lowStockThreshold: inventoryData?.lowStockThreshold || 100,
                nearExpiryThreshold: inventoryData?.nearExpiryThreshold || 50,
                defaultUoM: inventoryData?.defaultUoM || 'Units',
                defaultGSTSlab: inventoryData?.defaultGSTSlab || '5',
                enableLowStockAlerts: inventoryData?.enableLowStockAlerts !== false,
                showGenericSubstitutes: inventoryData?.showGenericSubstitutes !== false,
                purchaseRounding: inventoryData?.purchaseRounding || false,
                allowNegativeStock: inventoryData?.allowNegativeStock || false,
                invoiceFormat: posData?.invoiceFormat || 'INV-{YY}{MM}-{SEQ:4}',
                paymentMethods: Array.isArray(posData?.paymentMethods)
                    ? posData.paymentMethods.join(',')
                    : posData?.paymentMethods || 'Cash',
                upiId: posData?.upiId || null,
                billingType: posData?.billingType || posData?.billingMode || 'Hybrid',
                printFormat: posData?.printFormat || posData?.receiptFormat || 'A5',
                footerText: posData?.footerText || 'Thank you for your business!',
                autoRounding: posData?.autoRounding !== undefined ? posData.autoRounding : posData?.enableRounding !== false,
                defaultCustomerType: posData?.defaultCustomerType || 'Retail',
                enableGSTBilling: true,
                workbenchMode: 'STANDARD'
            };

            await tx.storeSettings.create({
                data: rawSettings,
            });

            // 4. Create Initial Credit Policy if applicable
            if (posData?.allowCreditSales) {
                await tx.storeCreditPolicy.create({
                    data: {
                        storeId: store.id,
                        maxCreditEstablished: posData.creditLimitPerCustomer || 5000,
                    }
                });
            }

            return store;
        }, {
            maxWait: 20000, // Wait up to 20s for a connection
            timeout: 60000  // Allow up to 60s for the transaction to complete
        });
    }

    /**
     * Create store settings from onboarding data
     */
    async createStoreSettings(storeId, posData, inventoryData) {
        const rawSettings = {
            storeId,
            // Inventory settings
            lowStockThreshold: inventoryData?.lowStockThreshold || 100,
            nearExpiryThreshold: inventoryData?.nearExpiryThreshold || 50,
            defaultUoM: inventoryData?.defaultUoM || 'Units',
            defaultGSTSlab: inventoryData?.defaultGSTSlab || '5',
            enableLowStockAlerts: inventoryData?.enableLowStockAlerts !== false,
            showGenericSubstitutes: inventoryData?.showGenericSubstitutes !== false,
            purchaseRounding: inventoryData?.purchaseRounding || false,
            allowNegativeStock: inventoryData?.allowNegativeStock || false,
            // POS settings
            invoiceFormat: posData?.invoiceFormat || 'INV-{YY}{MM}-{SEQ:4}',
            paymentMethods: Array.isArray(posData?.paymentMethods)
                ? posData.paymentMethods.join(',')
                : posData?.paymentMethods || 'Cash',
            upiId: posData?.upiId || null,
            billingType: posData?.billingType || posData?.billingMode || 'Hybrid',
            printFormat: posData?.printFormat || posData?.receiptFormat || 'A5',
            footerText: posData?.footerText || 'Thank you for your business!',
            autoRounding: posData?.autoRounding !== undefined ? posData.autoRounding : posData?.enableRounding !== false,
            defaultCustomerType: posData?.defaultCustomerType || 'Retail',
            enableGSTBilling: true,
            workbenchMode: 'STANDARD'
        };

        const validSettingsFields = [
            'storeId', 'lowStockThreshold', 'nearExpiryThreshold', 'defaultUoM',
            'defaultGSTSlab', 'enableLowStockAlerts', 'showGenericSubstitutes', 'purchaseRounding',
            'allowNegativeStock', 'invoiceFormat', 'paymentMethods', 'billingType',
            'printFormat', 'footerText', 'autoRounding', 'defaultCustomerType',
            'enableGSTBilling', 'workbenchMode', 'upiId'
        ];

        const settingsData = {};
        validSettingsFields.forEach(field => {
            if (rawSettings[field] !== undefined) {
                settingsData[field] = rawSettings[field];
            }
        });

        const settings = await prisma.storeSettings.create({
            data: settingsData,
        });

        // Create initial credit policy if credit sales are enabled
        if (posData?.allowCreditSales) {
            await prisma.storeCreditPolicy.upsert({
                where: { storeId },
                update: {
                    maxCreditEstablished: posData.creditLimitPerCustomer || 5000,
                },
                create: {
                    storeId,
                    maxCreditEstablished: posData.creditLimitPerCustomer || 5000,
                }
            });
        }

        return settings;
    }
}

module.exports = new OnboardingRepository();
