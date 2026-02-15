const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function deleteUserByEmail(email) {
    try {
        console.log(`\n🔍 Searching for user with email: ${email}`);
        const user = await prisma.user.findFirst({
            where: {
                email: {
                    equals: email,
                    mode: 'insensitive'
                }
            },
            include: {
                storeUsers: {
                    include: {
                        store: true
                    }
                }
            }
        });

        if (!user) {
            console.log(`❌ User ${email} not found.`);
            return;
        }

        console.log(`✅ User found: ${user.id} (${user.firstName} ${user.lastName})`);

        // 1. Delete Stores associated with this user
        for (const su of user.storeUsers) {
            if (su.store) {
                console.log(`🗑️  Deleting store: ${su.store.name} (${su.store.id})...`);
                // Prisma cascade will handle inventory, patients, sales, etc.
                await prisma.store.delete({
                    where: { id: su.store.id }
                });
                console.log(`✅ Store deleted.`);
            }
        }

        // 2. Delete Magic Links
        const links = await prisma.magicLink.deleteMany({
            where: { email: { equals: email, mode: 'insensitive' } }
        });
        console.log(`🗑️  Deleted ${links.count} magic links.`);

        // 3. Delete access logs & audits
        await prisma.accessLog.deleteMany({ where: { userId: user.id } });
        await prisma.auditLog.deleteMany({ where: { userId: user.id } });
        console.log(`🗑️  Deleted related logs.`);

        // 4. Delete onboarding progress
        await prisma.onboardingProgress.deleteMany({
            where: { userId: user.id }
        });
        console.log(`🗑️  Deleted onboarding progress.`);

        // 5. Delete the user
        await prisma.user.delete({
            where: { id: user.id }
        });
        console.log(`✅ User ${user.firstName} ${user.lastName} (${user.email}) deleted successfully.`);

    } catch (error) {
        console.error(`❌ Error deleting user ${email}:`, error);
    }
}

async function run() {
    console.log('🚀 Starting cleanup for Dikshant Jangra accounts...');

    const emails = [
        'dikshant.jangra2024@nst.rishihood.edu.in',
        'dikshantjangra1@gmail.com'
    ];

    for (const email of emails) {
        await deleteUserByEmail(email);
    }

    console.log('\n✨ Cleanup complete. You can now start onboarding fresh!\n');
    await prisma.$disconnect();
}

run();
