const prisma = require('../db/prisma');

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

            if (storeId) {
                const emailAccount = await prisma.emailAccount.findFirst({
                    where: { storeId, isPrimary: true },
                    select: { email: true, provider: true, authMethod: true, isActive: true }
                });
                if (emailAccount) {
                    connectedEmail = {
                        connected: emailAccount.isActive,
                        provider: emailAccount.provider,
                        email: emailAccount.email,
                        authMethod: emailAccount.authMethod
                    };
                }
            }

            // Also check if user has a store already associated (Step 1 might have finished)
            const storeUser = await prisma.storeUser.findFirst({
                where: { userId, isPrimary: true },
                include: { store: true }
            });

            if (storeUser && storeUser.store && !connectedEmail) {
                const emailAccount = await prisma.emailAccount.findFirst({
                    where: { storeId: storeUser.storeId, isPrimary: true },
                    select: { email: true, provider: true, authMethod: true, isActive: true }
                });
                if (emailAccount) {
                    connectedEmail = {
                        connected: emailAccount.isActive,
                        provider: emailAccount.provider,
                        email: emailAccount.email,
                        authMethod: emailAccount.authMethod
                    };
                }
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
     */
    async markComplete(userId) {
        // Could store this in a UserPreferences or UserSettings table
        // For now, we'll just verify all steps are complete
        const progress = await this.getProgress(userId);
        return progress.completed;
    }

    /**
     * Create complete store setup (atomic)
     */
    async createCompleteStore(storeData, licenses, hours, suppliers, users, userId, integrations = null) {
        return await prisma.$transaction(async (tx) => {
            // 1. Sanitize Store Data (Extract only fields present in schema)
            const { contactName, storeLogo, ...rest } = storeData;

            const validStoreFields = [
                'name', 'displayName', 'email', 'phoneNumber', 'businessType',
                'logoUrl', 'addressLine1', 'addressLine2', 'city', 'state',
                'pinCode', 'landmark', 'is24x7', 'homeDelivery', 'latitude',
                'longitude', 'geofenceRadius', 'dlNumber', 'gstin', 'whatsapp',
                'pan', 'featureOverrides', 'bankDetails', 'jurisdiction',
                'signatureUrl', 'termsAndConditions', 'whatsappMode', 'isDemo',
                'rxNumberCounter', 'rxNumberFormat', 'rxNumberPrefix'
            ];

            const dbStoreData = {};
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
                addressLine1: dbStoreData.addressLine1 || 'Not specified',
                city: dbStoreData.city || 'Not specified',
                state: dbStoreData.state || 'Not specified',
                pinCode: dbStoreData.pinCode || '000000',
                displayName: dbStoreData.displayName || dbStoreData.name || 'My Pharmacy'
            };

            // Create store
            const store = await tx.store.create({
                data: storeDataWithDefaults,
            });

            // 2. Associate user & Update profile
            if (storeData.contactName || storeData.phoneNumber) {
                await tx.user.update({
                    where: { id: userId },
                    data: {
                        firstName: storeData.contactName ? storeData.contactName.split(' ')[0] : undefined,
                        lastName: storeData.contactName ? storeData.contactName.split(' ').slice(1).join(' ') : undefined,
                        phoneNumber: storeData.phoneNumber || undefined
                    }
                });
            }

            await tx.storeUser.create({
                data: {
                    storeId: store.id,
                    userId,
                    isPrimary: true, // This is the owner/primary user
                },
            });

            // Save integrations (Email account)
            if (integrations && integrations.email && integrations.email.connected) {
                const { encryptSMTPPassword } = require('../utils/encryption');
                const {
                    email,
                    password,
                    provider,
                    host,
                    port,
                    authMethod,
                    gmailAccessToken,
                    gmailRefreshToken,
                    gmailTokenExpiry,
                    oauthConnectedAt
                } = integrations.email;

                await tx.emailAccount.create({
                    data: {
                        storeId: store.id,
                        email,
                        smtpPasswordEncrypted: password ? encryptSMTPPassword(password) : null,
                        smtpHost: host || (provider === 'GMAIL' ? 'smtp.gmail.com' : null),
                        smtpPort: port ? parseInt(port) : 587,
                        provider: provider || 'GMAIL',
                        authMethod: authMethod || (gmailAccessToken ? 'OAUTH' : 'PASSWORD'),
                        gmailAccessToken: gmailAccessToken || null,
                        gmailRefreshToken: gmailRefreshToken || null,
                        gmailTokenExpiry: gmailTokenExpiry ? new Date(gmailTokenExpiry) : null,
                        oauthConnectedAt: oauthConnectedAt ? new Date(oauthConnectedAt) : null,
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
                                number: license.licenseNumber || license.number,
                                validFrom: new Date(license.issuedDate || license.validFrom),
                                validTo: new Date(license.expiryDate || license.validTo),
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
                                storeId: store.id,
                                name: supplier.name,
                                category: supplier.category || 'Distributor',
                                status: 'Active',
                                contactName: supplier.name,
                                phoneNumber: supplier.phone,
                                email: supplier.email || null,
                                whatsapp: supplier.phone,
                                gstin: supplier.gstin || null,
                                dlNumber: supplier.dlNumber || null,
                                pan: supplier.pan || null,
                                addressLine1: supplier.deliveryArea || 'Not specified',
                                city: 'Not specified',
                                state: 'Not specified',
                                pinCode: '000000',
                                paymentTerms: supplier.creditTerms || 'COD',
                            },
                        })
                    )
                );
            }

            // Create user accounts for team members
            if (users && users.length > 0) {
                const bcrypt = require('bcrypt');
                const defaultPassword = await bcrypt.hash('Change@123', 10);

                await Promise.all(
                    users.map(async (user) => {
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
                        const userName = user.name || 'Staff Member';

                        // Check for existing user first
                        let newUser;
                        const existingUser = await tx.user.findUnique({
                            where: { email: user.email }
                        });

                        if (existingUser) {
                            newUser = existingUser;
                            // Update user details if needed, but be careful not to overwrite critical data
                            // Linking is the priority here
                        } else {
                            // Create new user account if not exists
                            newUser = await tx.user.create({
                                data: {
                                    email: user.email || `user-${Date.now()}-${Math.random().toString(36).substr(2, 9)}@temp.local`,
                                    phoneNumber: user.phone || '',
                                    passwordHash: user.password ? await bcrypt.hash(user.password, 10) : defaultPassword,
                                    firstName: userName.split(' ')[0] || userName,
                                    lastName: userName.split(' ').slice(1).join(' ') || '',
                                    role: mappedRole,
                                    approvalPin: user.pin,
                                    isActive: true,
                                },
                            });
                        }

                        // Associate user with store to avoid duplicates
                        const existingAssociation = await tx.storeUser.findUnique({
                            where: {
                                userId_storeId: {
                                    userId: newUser.id,
                                    storeId: store.id
                                }
                            }
                        });

                        if (!existingAssociation) {
                            await tx.storeUser.create({
                                data: {
                                    storeId: store.id,
                                    userId: newUser.id,
                                    isPrimary: false,
                                },
                            });
                        }
                    })
                );
            }

            return store;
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
            batchTracking: inventoryData?.batchTracking !== false,
            autoGenerateCodes: inventoryData?.autoGenerateCodes !== false,
            purchaseRounding: inventoryData?.purchaseRounding || false,
            allowNegativeStock: inventoryData?.allowNegativeStock || false,
            // POS settings
            invoiceFormat: posData?.invoiceFormat || 'INV-{YY}{MM}-{SEQ:4}',
            paymentMethods: Array.isArray(posData?.paymentMethods)
                ? posData.paymentMethods.join(',')
                : posData?.paymentMethods || 'Cash',
            upiId: posData?.upiId || null,
            billingType: posData?.billingMode || 'Regular',
            printFormat: posData?.receiptFormat || 'A5',
            footerText: posData?.footerText || 'Thank you for your business!',
            autoRounding: posData?.enableRounding !== false,
            defaultCustomerType: 'Retail',
            enableGSTBilling: true,
            workbenchMode: 'STANDARD'
        };

        const validSettingsFields = [
            'storeId', 'lowStockThreshold', 'nearExpiryThreshold', 'defaultUoM',
            'defaultGSTSlab', 'batchTracking', 'autoGenerateCodes', 'purchaseRounding',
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
            try {
                await prisma.storeCreditPolicy.create({
                    data: {
                        storeId,
                        maxCreditEstablished: posData.creditLimitPerCustomer || 5000,
                    }
                });
            } catch (err) {
                // Log but don't fail onboarding if policy creation fails
                console.warn('Failed to create store credit policy during onboarding:', err);
            }
        }

        return settings;
    }
}

module.exports = new OnboardingRepository();
