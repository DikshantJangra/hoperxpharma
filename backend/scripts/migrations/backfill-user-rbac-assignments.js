const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    console.log('🔄 Starting RBAC backfill...');

    // 1. Get all roles
    const roles = await prisma.role.findMany({
        where: { builtIn: true }
    });

    const roleMap = {};
    roles.forEach(r => {
        roleMap[r.name] = r.id;
    });

    console.log(`Found roles: ${Object.keys(roleMap).join(', ')}`);

    // 2. Get all users
    const users = await prisma.user.findMany({
        include: {
            storeUsers: true
        }
    });

    console.log(`Processing ${users.length} users...`);

    let assignmentsCreated = 0;
    let usersProcessed = 0;

    for (const user of users) {
        const roleId = roleMap[user.role];

        if (!roleId) {
            console.warn(`⚠️ Role ${user.role} not found for user ${user.email}. Skipping.`);
            continue;
        }

        if (user.storeUsers.length > 0) {
            // Assign role for each store
            for (const storeUser of user.storeUsers) {
                const existing = await prisma.userRoleAssignment.findFirst({
                    where: {
                        userId: user.id,
                        roleId: roleId,
                        storeId: storeUser.storeId
                    }
                });

                if (!existing) {
                    await prisma.userRoleAssignment.create({
                        data: {
                            userId: user.id,
                            roleId: roleId,
                            storeId: storeUser.storeId
                        }
                    });
                    assignmentsCreated++;
                }
            }
        } else {
            // Global assignment
            const existing = await prisma.userRoleAssignment.findFirst({
                where: {
                    userId: user.id,
                    roleId: roleId,
                    storeId: null
                }
            });

            if (!existing) {
                await prisma.userRoleAssignment.create({
                    data: {
                        userId: user.id,
                        roleId: roleId,
                        storeId: null
                    }
                });
                assignmentsCreated++;
            }
        }
        usersProcessed++;
    }

    console.log(`✅ Backfill complete!`);
    console.log(`Processed: ${usersProcessed} users`);
    console.log(`Created/Ensured: ${assignmentsCreated} assignments`);
}

main()
    .catch(e => {
        console.error('❌ Backfill failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
