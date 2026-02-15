const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const ONBOARDING_DATA = {
    "currentStep": 10,
    "completedSteps": [1, 2, 3, 4, 5, 6, 7, 8, 9],
    "data": {
        "pos": {
            "upiId": "dikshantjangra1@okaxis",
            "footerText": "Thank you for your business!",
            "billingType": "MRP-based",
            "printFormat": "Thermal",
            "autoRounding": true,
            "invoiceFormat": "INV-{YY}{MM}-{SEQ:4}",
            "paymentMethods": ["Cash", "UPI", "Card", "Wallet"],
            "allowCreditSales": true,
            "defaultCustomerType": "Walk-in",
            "creditLimitPerCustomer": 5000
        },
        "users": [
            {
                "pin": "7342",
                "name": "Mafexib258",
                "role": "Pharmacist",
                "email": "mafexib258@2insp.com",
                "phone": "9898989898",
                "password": "Mafexib258",
                "confirmPassword": "Mafexib258"
            }
        ],
        "imports": {
            "sales": { "count": 0, "uploaded": false },
            "patients": {
                "data": [
                    {
                        "Age": 32, "City": "Delhi", "Email": "sandeep@example.com", "Gender": "Male",
                        "Address": "12 MG Road", "Pincode": "110001", "Patient Name": "Sandeep Kumar", "Phone Number": "9876543210"
                    },
                    {
                        "Age": 45, "City": "Jaipur", "Email": "krishan@example.com", "Gender": "Male",
                        "Address": "45 Station Road", "Pincode": "302001", "Patient Name": "Krishan Sharma", "Phone Number": "9123456789"
                    }
                ],
                "count": 2, "uploaded": true
            },
            "inventory": { "count": 0, "uploaded": false },
            "suppliers": { "count": 0, "uploaded": false }
        },
        "timings": {
            "is24x7": false,
            "holidays": [],
            "lunchEnd": "14:00",
            "openTime": "09:00",
            "closeTime": "22:00",
            "lunchBreak": true,
            "lunchStart": "13:00",
            "operatingDays": ["Monday", "Tuesday", "Friday", "Saturday", "Wednesday", "Thursday"],
            "deliveryAvailable": true
        },
        "inventory": {
            "defaultUoM": "Units",
            "batchTracking": true,
            "defaultGSTSlab": "5",
            "purchaseRounding": true,
            "autoGenerateCodes": true,
            "lowStockThreshold": 10,
            "allowNegativeStock": false,
            "nearExpiryThreshold": 50
        },
        "licensing": {
            "pan": "ABCDE1234F",
            "gstin": "27ABCDE1234F2Z5",
            "dlNumber": "DL-FROM-20-2026",
            "dlDocument": "https://pub-2270b227598a4bc0870d5a86a32be27c.r2.dev/tmp/onboarding/cmlnkf32u0000cb2b8udedz2z/license/drug-license-1771149295057.pdf",
            "dlValidityEnd": "2030-01-01",
            "dlNumberForm20": "DL-FROM-20-2026",
            "dlNumberForm21": "DL-TO-21-2030",
            "gstCertificate": "https://pub-2270b227598a4bc0870d5a86a32be27c.r2.dev/tmp/onboarding/cmlnkf32u0000cb2b8udedz2z/license/gst-certificate-1771149297772.pdf",
            "dlValidityStart": "2026-01-01"
        },
        "suppliers": [
            {
                "pan": "ABCDE1234F",
                "city": "Jangra Supplier City",
                "name": "Jangra Supplier",
                "email": "jangramail@mail.com",
                "gstin": "27ABCDE1234F2Z5",
                "phone": "9898989898",
                "state": "Haryana",
                "pinCode": "125001",
                "category": "Distributor",
                "dlNumber": "DL/124/JAN",
                "whatsapp": "9898989898",
                "contactName": "Jangra Supplier Contact",
                "creditLimit": "5000",
                "creditTerms": "Net 30",
                "addressLine1": "Jangra Address 1",
                "addressLine2": "Jangra Address 2",
                "deliveryArea": "JANGRA AREA"
            }
        ],
        "integrations": {
            "sms": { "provider": "", "connected": false },
            "email": {
                "email": "dikshantjangra1@gmail.com",
                "provider": "GMAIL",
                "connected": true,
                "gmailAccessToken": "blX38ajWcY/OP1qr78GyvdBSxdXnzgDZ+jKi2KEwoWjWasobnlpXcvOzClBn2M43vy1oRsinQwX9FJKb7M9HsZJSf96pjqHAkF13beYPHHU2YLYOiZwn031L54PgiwcAVlUAR8S1CPjdUgc7LWzNdN2ItogX8RpC7rusNSGEh6Bek4Ln1nBWS8LM8x+VlRO9GqAA1XigTnHTwOvuug+h+EiFLdKHdO+dXBWzknPfHE+gQ3I49l8PVwD9hXdOYpR+cQb8E/RaGHbK3FIQ4icZLn9v/W/JtLdxc+M3KiyPupkr2i98CjGP0V4OiNjHpGvCuA6SaK+dopNBAizYnB0giISnK4V8fTeeldv439+qVptl2TreqyAY/HXBSKh1/9ADJz6aeA9FQGyI6OpvVN+4ZreYGToyEUlc3gSsek5PPwfgwQ40mWqkI9pafrSltX9F5NjprrnPmNIY7mk6PA==",
                "gmailTokenExpiry": "2026-02-15T11:20:07.070Z",
                "oauthConnectedAt": "2026-02-15T10:20:09.371Z",
                "gmailRefreshToken": "rW59E0fAV34vga1Xo4gNoeelFjw8pdmdjwVwUJL1FNEVKBJz2BWmdxgrSgBCijXOjFZZROzw489D7cQeH4hAjLTDODp6POyrhuMzwwS5pE/dDjy9XUP2wxleacBKRFj6y/BMoDZtN9Z10Z5IUhFyrQFR7F4/QlHxNxBFMga6U51fYdSZOW3IvSUB1a8nl0LyG78YuldIT4J4jVM04pzJOHSYuWFLF/IPlSmInGhTJh7vMmvAQEklbif/nwWF5TotERdngwJMpQ=="
            },
            "payment": { "apiKey": "", "provider": "", "connected": false },
            "whatsapp": { "number": "", "verified": false, "connected": false }
        },
        "storeIdentity": {
            "city": "Jangra City",
            "email": "dikshantjangra1@gmail.com",
            "state": "Haryana",
            "address": "Jangra Address",
            "pinCode": "125005",
            "landmark": "Jangra Landmark",
            "storeLogo": "https://pub-2270b227598a4bc0870d5a86a32be27c.r2.dev/tmp/onboarding/cmlnkf32u0000cb2b8udedz2z/logo/logo-processed-1771149229482.webp",
            "profileBio": "Little about about Jangra guy",
            "profilePic": "https://pub-2270b227598a4bc0870d5a86a32be27c.r2.dev/tmp/onboarding/cmlnkf32u0000cb2b8udedz2z/profile/profile-1771149210169.webp",
            "displayName": "Jangra Pharmacy DN",
            "phoneNumber": "8950625090",
            "businessType": ["Retail Pharmacy"],
            "pharmacyName": "Jangra pharmacy ",
            "ownerLastName": "Jangra",
            "ownerFirstName": "Dikshant"
        }
    },
    "isComplete": false
};

async function main() {
    const email = 'dikshantjangra1@gmail.com';
    console.log(`\n⏳ Restoring onboarding data for ${email}...`);

    try {
        // 1. Recreate User
        const user = await prisma.user.upsert({
            where: { email },
            update: {
                firstName: 'Dikshant',
                lastName: 'Jangra',
                phoneNumber: '8950625090',
                role: 'ADMIN',
                isActive: true,
            },
            create: {
                email,
                firstName: 'Dikshant',
                lastName: 'Jangra',
                phoneNumber: '8950625090',
                passwordHash: 'oauth_user',
                role: 'ADMIN',
                isActive: true,
            },
        });

        console.log(`✅ User ensured (ID: ${user.id})`);

        // 2. Clear then recreate OnboardingProgress
        await prisma.onboardingProgress.deleteMany({
            where: { userId: user.id }
        });

        const progress = await prisma.onboardingProgress.create({
            data: {
                userId: user.id,
                currentStep: ONBOARDING_DATA.currentStep,
                completedSteps: ONBOARDING_DATA.completedSteps,
                data: ONBOARDING_DATA.data,
                isComplete: ONBOARDING_DATA.isComplete,
            }
        });

        console.log(`✅ Onboarding progress restored (ID: ${progress.id})`);
        console.log('\n✨ Done!');

    } catch (error) {
        console.error('\n❌ Error restoring data:', error);
    } finally {
        await prisma.$disconnect();
    }
}

main();
