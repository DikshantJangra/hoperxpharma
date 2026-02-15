const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function createUserWithOnboarding() {
    console.log('🚀 Creating fully-featured user "Dikshant Jangra" at Step 9 (Imports)...\n');

    try {
        // Step 1: Create User
        console.log('Step 1: Creating user...');
        const passwordHash = await bcrypt.hash('@Dikshant1', 10);
        const email = 'dikshantjangra1@gmail.com';

        const user = await prisma.user.create({
            data: {
                email: email,
                phoneNumber: '+919812080390',
                passwordHash: passwordHash,
                firstName: 'Dikshant',
                lastName: 'Jangra',
                role: 'ADMIN',
                isActive: true,
                isEmailVerified: true
            }
        });
        console.log(`✅ Created user: ${user.firstName} ${user.lastName}\n`);

        // Step 2: Create Store
        console.log('Step 2: Creating store...');
        const store = await prisma.store.create({
            data: {
                name: "Jangra Medicos",
                displayName: "Jangra Medicos",
                email: email,
                phoneNumber: '+919812080390',
                whatsapp: '+919812080390',
                businessType: 'Retail Pharmacy',
                addressLine1: 'Shop No. 15, Main Market',
                city: 'Gurugram',
                state: 'Haryana',
                pinCode: '122001',
                gstin: '06ABCDE1234F1Z5',
                dlNumber: 'HR-GGN-20/21-12345',
                pan: 'ABCDE1234F'
            }
        });
        console.log(`✅ Created store: ${store.name}\n`);

        // Step 3: Link User to Store
        console.log('Step 3: Linking user to store...');
        await prisma.storeUser.create({
            data: {
                userId: user.id,
                storeId: store.id,
                isPrimary: true
            }
        });
        console.log('✅ User linked to store\n');

        // Step 4: Create Store Settings
        console.log('Step 4: Configuring store settings...');
        await prisma.storeSettings.create({
            data: {
                storeId: store.id,
                paymentMethods: 'Cash,Card,UPI',
                billingType: 'MRP-based',
                enableGSTBilling: true,
                batchTracking: true
            }
        });
        console.log('✅ Store settings configured\n');

        // Step 5: Add Licenses
        console.log('Step 5: Adding store licenses...');
        const licenses = [
            { type: 'DRUG_LICENSE', number: 'HR-GGN-20/21-12345', validFrom: new Date('2023-01-01'), validTo: new Date('2028-12-31') },
            { type: 'GST_CERTIFICATE', number: '06ABCDE1234F1Z5', validFrom: new Date('2023-01-01'), validTo: new Date('2030-12-31') }
        ];
        for (const log of licenses) {
            await prisma.storeLicense.create({
                data: { storeId: store.id, ...log, status: 'Active' }
            });
        }
        console.log('✅ Store licenses added\n');

        // Step 6: Operating Hours
        console.log('Step 6: Configuring operating hours...');
        for (let i = 1; i <= 6; i++) {
            await prisma.storeOperatingHours.create({
                data: { storeId: store.id, dayOfWeek: i, openTime: '09:00', closeTime: '21:00', isClosed: false }
            });
        }
        await prisma.storeOperatingHours.create({
            data: { storeId: store.id, dayOfWeek: 0, openTime: '00:00', closeTime: '00:00', isClosed: true }
        });
        console.log('✅ Operating hours configured\n');

        // Step 7: Add Default Supplier
        console.log('Step 7: Adding primary supplier...');
        await prisma.supplier.create({
            data: {
                storeId: store.id,
                name: 'Delhi Pharma Distributors',
                category: 'Distributor',
                status: 'Active',
                contactName: 'Rajesh Kumar',
                phoneNumber: '+919123456789',
                email: 'contact@delhipharma.com',
                addressLine1: 'Industrial Area Phase 2',
                city: 'New Delhi',
                state: 'Delhi',
                pinCode: '110020'
            }
        });
        console.log('✅ Primary supplier added\n');

        // Step 8: Mark Onboarding at Step 9
        console.log('Step 8: Finalizing onboarding at Step 9 (Imports)...');
        await prisma.onboardingProgress.create({
            data: {
                userId: user.id,
                currentStep: 9,
                completedSteps: [1, 2, 3, 4, 5, 6, 7, 8],
                data: {
                    businessType: 'Retail Pharmacy',
                    storeCreated: true,
                    settingsConfigured: true,
                    licensesAdded: true,
                    hoursConfigured: true,
                    supplierAdded: true
                },
                isComplete: false
            }
        });
        console.log('✅ Onboarding set to Step 9\n');

        console.log('═══════════════════════════════════════════════════════');
        console.log('✅ COMPLETE STORE SETUP DONE!');
        console.log('📧 Email: dikshantjangra1@gmail.com');
        console.log('🔑 Password: @Dikshant1');
        console.log('🏪 Licenses, Hours & Suppliers are all populated.');
        console.log('═══════════════════════════════════════════════════════\n');

    } catch (error) {
        console.error('\n❌ Setup failed:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

createUserWithOnboarding()
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
