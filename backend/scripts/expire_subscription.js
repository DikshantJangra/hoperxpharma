const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function expireSubscription() {
    const email = 'dikshantjangra1@gmail.com';

    try {
        // Find user by email
        const user = await prisma.user.findUnique({
            where: { email },
            include: { storeUsers: true }
        });

        if (!user) {
            console.error(`❌ User not found: ${email}`);
            return;
        }

        console.log(`✅ Found user: ${user.name} (${user.email})`);

        if (!user.storeUsers || user.storeUsers.length === 0) {
            console.error('❌ User has no store associated');
            return;
        }

        const storeId = user.storeUsers[0].storeId;
        console.log(`🏪 Store ID: ${storeId}`);

        // Find subscription
        const subscription = await prisma.subscription.findFirst({
            where: { storeId },
            include: { plan: true }
        });

        if (!subscription) {
            console.error('❌ No subscription found for this store');
            return;
        }

        console.log(`📋 Current subscription: ${subscription.plan.name}`);
        console.log(`📅 Status: ${subscription.status}`);
        console.log(`📅 End date: ${subscription.currentPeriodEnd}`);

        // Expire subscription
        const expiredSubscription = await prisma.subscription.update({
            where: { id: subscription.id },
            data: {
                status: 'EXPIRED',
                currentPeriodEnd: new Date() // Set to now
            }
        });

        console.log('\n✅ Subscription expired successfully!');
        console.log(`📋 New status: ${expiredSubscription.status}`);
        console.log(`📅 Expired at: ${expiredSubscription.currentPeriodEnd}`);

    } catch (error) {
        console.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

expireSubscription();
