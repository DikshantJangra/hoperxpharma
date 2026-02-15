const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function createUserAtStep8() {
    console.log('🚀 Creating user at Step 8 (Integrations)...\n');

    try {
        const passwordHash = await bcrypt.hash('@Dikshant1', 10);
        const email = 'dikshantjangra1@gmail.com';

        const user = await prisma.user.create({
            data: {
                email,
                phoneNumber: '+919812080390',
                passwordHash,
                firstName: 'Dikshant',
                lastName: 'Jangra',
                role: 'ADMIN',
                isActive: true,
                isEmailVerified: true
            }
        });
        console.log(`✅ User created: ${user.email}\n`);

        // Create onboarding progress at step 8 with complete data
        await prisma.onboardingProgress.create({
            data: {
                userId: user.id,
                currentStep: 8,
                completedSteps: [1, 2, 3, 4, 5, 6, 7],
                data: {
                    storeIdentity: {
                        pharmacyName: 'Jangra Pharmacy',
                        displayName: 'Jangra Pharmacy DN',
                        businessType: ['Retail Pharmacy'],
                        address: 'Jangra Address',
                        city: 'Jangra City',
                        state: 'Haryana',
                        pinCode: '125005',
                        landmark: 'Jangra Landmark',
                        phoneNumber: '8950625090',
                        email,
                        ownerFirstName: 'Dikshant',
                        ownerLastName: 'Jangra',
                        profileBio: 'Little about Jangra guy',
                        storeLogo: '',
                        profilePic: ''
                    },
                    licensing: {
                        dlNumber: 'HR-GGN-20/21-12345',
                        dlNumberForm20: 'HR-GGN-20-12345',
                        dlNumberForm21: 'HR-GGN-21-12345',
                        dlValidityStart: '2023-01-01',
                        dlValidityEnd: '2028-12-31',
                        gstin: '06ABCDE1234F1Z5',
                        pan: 'ABCDE1234F',
                        dlDocument: '',
                        gstCertificate: ''
                    },
                    timings: {
                        operatingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
                        openTime: '09:00',
                        closeTime: '21:00',
                        lunchBreak: false,
                        lunchStart: '',
                        lunchEnd: '',
                        is24x7: false,
                        holidays: [],
                        deliveryAvailable: false
                    },
                    inventory: {
                        lowStockThreshold: 30,
                        nearExpiryThreshold: 50,
                        defaultUoM: 'Units',
                        purchaseRounding: true,
                        batchTracking: true,
                        autoGenerateCodes: true,
                        allowNegativeStock: false,
                        defaultGSTSlab: '5'
                    },
                    suppliers: [
                        {
                            name: 'Delhi Pharma Distributors',
                            contactName: 'Rajesh Kumar',
                            phoneNumber: '9123456789',
                            email: 'contact@delhipharma.com',
                            category: 'DISTRIBUTOR',
                            gstin: '07ABCDE1234F1Z5',
                            dlNumber: 'DL-DEL-20-12345',
                            addressLine1: 'Industrial Area Phase 2',
                            city: 'New Delhi',
                            state: 'Delhi',
                            pinCode: '110020',
                            creditTerms: 30,
                            creditLimit: 500000,
                            status: 'ACTIVE'
                        },
                        {
                            name: 'Mumbai Medical Supplies',
                            contactName: 'Priya Sharma',
                            phoneNumber: '9876543210',
                            email: 'info@mumbaimedical.com',
                            category: 'WHOLESALER',
                            gstin: '27XYZAB5678G1H9',
                            dlNumber: 'MH-MUM-21-67890',
                            addressLine1: 'Andheri East',
                            city: 'Mumbai',
                            state: 'Maharashtra',
                            pinCode: '400069',
                            creditTerms: 45,
                            creditLimit: 750000,
                            status: 'ACTIVE'
                        }
                    ],
                    pos: {
                        invoiceFormat: 'INV-{YY}{MM}-{SEQ:4}',
                        paymentMethods: ['Cash', 'UPI', 'Card', 'Wallet'],
                        billingType: 'Discount-based',
                        printFormat: 'Thermal',
                        footerText: 'Thank you for your business!',
                        autoRounding: true,
                        defaultCustomerType: 'Walk-in',
                        allowCreditSales: true,
                        creditLimitPerCustomer: 5000,
                        upiId: 'dikshantjangra1@okaxis'
                    },
                    users: [],
                    integrations: {
                        whatsapp: { connected: false, number: '', verified: false },
                        email: { connected: false, provider: 'GMAIL' },
                        sms: { connected: false, provider: '' },
                        payment: { connected: false, provider: '', apiKey: '' }
                    },
                    imports: {
                        inventory: { uploaded: false, count: 0 },
                        patients: { uploaded: false, count: 0 },
                        suppliers: { uploaded: false, count: 0 },
                        sales: { uploaded: false, count: 0 }
                    }
                },
                isComplete: false
            }
        });
        console.log('✅ Onboarding set to Step 8 (Integrations)\n');

        console.log('═══════════════════════════════════════════════════════');
        console.log('✅ User ready at Step 8!');
        console.log('📧 Email: dikshantjangra1@gmail.com');
        console.log('🔑 Password: @Dikshant1');
        console.log('📍 Current Step: 8 (Business Integrations)');
        console.log('═══════════════════════════════════════════════════════\n');

    } catch (error) {
        console.error('\n❌ Error:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

createUserAtStep8()
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
