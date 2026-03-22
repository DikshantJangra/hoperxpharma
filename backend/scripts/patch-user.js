const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    console.log('🔍 Starting manual user patch...');

    const userEmail = 'dikshantjangra1@gmail.com'; // Based on logs
    const user = await prisma.user.findUnique({
        where: { email: userEmail },
        include: { storeUsers: true }
    });

    if (!user) {
        console.error('❌ User not found!');
        return;
    }

    console.log(`👤 Found user: ${user.id} (${user.email})`);

    const adminRole = await prisma.role.findFirst({
        where: { name: 'ADMIN', builtIn: true }
    });

    if (!adminRole) {
        console.error('❌ ADMIN role not found! Seed failed?');
        return;
    }

    console.log(`🔐 Found ADMIN role ID: ${adminRole.id}`);

    // Assign ADMIN role if missing
    for (const su of user.storeUsers) {
        const assignment = await prisma.userRoleAssignment.upsert({
            where: {
                userId_roleId_storeId: {
                    userId: user.id,
                    roleId: adminRole.id,
                    storeId: su.storeId
                }
            },
            update: {},
            create: {
                userId: user.id,
                roleId: adminRole.id,
                storeId: su.storeId
            }
        });
        console.log(`✅ Assigned ADMIN role for store: ${su.storeId}`);
    }

    // Update user enum role and approvalPin (if missing)
    await prisma.user.update({
        where: { id: user.id },
        data: {
            role: 'ADMIN',
            approvalPin: user.approvalPin || '2005' // Fallback to provided PIN if missing
        }
    });
    console.log('✅ Updated User enum role and approvalPin.');

    console.log('🎉 Manual patch complete!');
}

main()
    .catch(e => console.error(e))
    .finally(() => prisma.$disconnect());
