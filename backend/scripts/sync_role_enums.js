const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function syncRoleEnums() {
    console.log('\n🔄 Syncing User Role Enums with RBAC Roles\n');
    
    try {
        // Get all users with their RBAC roles
        const users = await prisma.user.findMany({
            include: {
                userRoles: {
                    include: {
                        role: true
                    }
                }
            }
        });

        console.log(`Found ${users.length} users\n`);

        for (const user of users) {
            // Get highest priority role (ADMIN > PHARMACIST > TECHNICIAN > CASHIER)
            const hasAdmin = user.userRoles.some(ur => ur.role.name === 'ADMIN');
            const hasPharmacist = user.userRoles.some(ur => ur.role.name === 'PHARMACIST');
            const hasTechnician = user.userRoles.some(ur => ur.role.name === 'TECHNICIAN');
            
            let targetRole = 'CASHIER'; // Default
            if (hasAdmin) targetRole = 'ADMIN';
            else if (hasPharmacist) targetRole = 'PHARMACIST';
            else if (hasTechnician) targetRole = 'TECHNICIAN';

            if (user.role !== targetRole) {
                console.log(`👤 ${user.email}`);
                console.log(`   Current enum: ${user.role}`);
                console.log(`   RBAC roles: ${user.userRoles.map(ur => ur.role.name).join(', ')}`);
                console.log(`   → Updating to: ${targetRole}`);
                
                await prisma.user.update({
                    where: { id: user.id },
                    data: { role: targetRole }
                });
                
                console.log(`   ✅ Updated\n`);
            } else {
                console.log(`✅ ${user.email} - Already correct (${user.role})`);
            }
        }

        console.log('\n✅ All role enums synced!');

    } catch (error) {
        console.error('❌ Error:', error.message);
        console.error(error);
    } finally {
        await prisma.$disconnect();
    }
}

syncRoleEnums();
