/**
 * Subscription Plans Seed Data
 * Run this to populate SubscriptionPlan table with default plans
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const subscriptionPlans = [
    {
        name: 'starter',
        displayName: 'Starter',
        description: 'Complete solution for independent pharmacies',
        price: 999,
        currency: 'INR',
        billingCycle: 'monthly',
        patientLimit: null,
        prescriptionLimit: null,
        storageLimit: 5120,
        multiStore: false
    },
    {
        name: 'growth',
        displayName: 'Growth',
        description: 'Premium features for growing pharmacies',
        price: 1999,
        currency: 'INR',
        billingCycle: 'monthly',
        patientLimit: null,
        prescriptionLimit: null,
        storageLimit: 10240,
        multiStore: true
    },
    {
        name: 'scale',
        displayName: 'Scale',
        description: 'Enterprise features for pharmacy chains',
        price: 4999,
        currency: 'INR',
        billingCycle: 'monthly',
        patientLimit: null,
        prescriptionLimit: null,
        storageLimit: null,
        multiStore: true
    }
];

async function seedSubscriptionPlans() {
    console.log('🌱 Seeding subscription plans...');

    try {
        for (const plan of subscriptionPlans) {
            const result = await prisma.subscriptionPlan.upsert({
                where: { name: plan.name },
                update: plan,  // Update if exists
                create: plan
            });

            console.log(`   ✅ ${result.displayName} (₹${result.price}/${result.billingCycle})`);
        }

        console.log('✅ Subscription plans seeded successfully!');
    } catch (error) {
        console.error('❌ Error seeding subscription plans:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Run if called directly
if (require.main === module) {
    seedSubscriptionPlans()
        .then(() => process.exit(0))
        .catch((error) => {
            console.error(error);
            process.exit(1);
        });
}

module.exports = { seedSubscriptionPlans };
