const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

/**
 * BULK USER DELETION SCRIPT
 * 
 * Usage:
 *   DRY RUN: node scripts/bulk-delete-users.js
 *   EXECUTE: node scripts/bulk-delete-users.js --execute
 *   DELETE ALL (DANGER): node scripts/bulk-delete-users.js --execute --include-protected
 */

const PROTECTED_EMAILS = [
    'globalhopebiotech@gmail.com',
    'hoperxpharma@gmail.com',
    'dikshantjangra1@gmail.com'
];

async function main() {
    const isExecute = process.argv.includes('--execute');
    const includeProtected = process.argv.includes('--include-protected');

    console.log('\n🧹 Bulk User Deletion Script');
    console.log(`   Mode: ${isExecute ? '⚠️  EXECUTING' : '🔍 DRY RUN'}`);
    console.log(`   Include Protected: ${includeProtected ? '🔥 YES (DANGER)' : '🛡️  NO (Safe)'}\n`);

    try {
        // 1. Identify users to delete
        const where = {};
        if (!includeProtected) {
            where.email = { notIn: PROTECTED_EMAILS };
        }

        const users = await prisma.user.findMany({
            where,
            select: { id: true, email: true }
        });

        if (users.length === 0) {
            console.log('   ✓ No users found to delete.');
            return;
        }

        console.log(`   Found ${users.length} users to delete.`);
        users.forEach(u => console.log(`     - ${u.email}`));

        if (!isExecute) {
            console.log('\n   ℹ️  Pass --execute to perform the deletion.');
            return;
        }

        const userIds = users.map(u => u.id);
        const emails = users.map(u => u.email);

        // 2. Clear associated data first (dependency order)
        console.log('\n   Clearing associated data...');

        // Magic Links
        const links = await prisma.magicLink.deleteMany({
            where: { email: { in: emails } }
        });
        console.log(`   - Deleted ${links.count} magic links`);

        // Access Logs & Audit Logs
        await prisma.accessLog.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
        console.log(`   - Cleared system logs`);

        // Onboarding
        await prisma.onboardingProgress.deleteMany({ where: { userId: { in: userIds } } });
        console.log(`   - Cleared onboarding progress`);

        // Team/Store associations
        await prisma.storeUser.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.userRoleAssignment.deleteMany({ where: { userId: { in: userIds } } });
        console.log(`   - Cleared store & role associations`);

        // Staff Data
        await prisma.attendanceLog.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.staffDocument.deleteMany({ where: { userId: { in: userIds } } });
        console.log(`   - Cleared HR/Staff records`);

        // Admin Data
        await prisma.adminPin.deleteMany({ where: { userId: { in: userIds } } });
        console.log(`   - Cleared Admin PINs`);

        // 3. Delete Users
        const deleteCount = await prisma.user.deleteMany({
            where: { id: { in: userIds } }
        });

        console.log(`\n✅ Successfully deleted ${deleteCount.count} users.`);
        console.log('✨ Done!\n');

    } catch (error) {
        console.error('\n❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

main();
