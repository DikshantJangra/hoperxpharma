const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function cleanup() {
    const userId = 'cmlmqqhma000aed2avdcfhkw5';

    // 1. Find all stores for this user
    const stores = await prisma.store.findMany({
        where: {
            users: {
                some: { userId }
            }
        },
        select: { id: true, name: true }
    });

    console.log(`Found ${stores.length} stores for user ${userId}:`, stores);

    // 2. Delete these stores (this will cascade delete most things)
    for (const store of stores) {
        console.log(`Deleting store ${store.name} (${store.id})...`);
        await prisma.store.delete({ where: { id: store.id } });
    }

    // 3. Reset onboarding progress
    console.log(`Resetting onboarding progress for user ${userId}...`);
    await prisma.onboardingProgress.update({
        where: { userId },
        data: {
            isComplete: false,
            currentStep: 10 // Let them review and click finish again
        }
    });

    console.log('Cleanup complete.');
    process.exit(0);
}

cleanup().catch(err => {
    console.error(err);
    process.exit(1);
});
