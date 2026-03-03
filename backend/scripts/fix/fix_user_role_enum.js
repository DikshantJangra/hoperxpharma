const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function fixUserRoleAndListAdmins() {
    console.log('\n🔧 Fixing User Role Enum & Listing ADMIN Users\n');
    
    try {
        // 1. Fix globalhopebiotech@gmail.com role enum
        const targetEmail = 'globalhopebiotech@gmail.com';
        
        const user = await prisma.user.findUnique({
            where: { email: targetEmail }
        });

        if (user) {
            console.log(`✅ Found user: ${user.email}`);
            console.log(`   Current role enum: ${user.role}`);
            
            if (user.role !== 'ADMIN') {
                await prisma.user.update({
                    where: { email: targetEmail },
                    data: { role: 'ADMIN' }
                });
                console.log(`   ✅ Updated role enum to ADMIN\n`);
            } else {
                console.log(`   ✅ Already ADMIN\n`);
            }
        } else {
            console.log(`❌ User ${targetEmail} not found\n`);
        }

        // 2. List all users with ADMIN RBAC role
        console.log('👥 All Users with ADMIN RBAC Role:\n');
        
        const adminRole = await prisma.role.findFirst({
            where: { name: 'ADMIN', builtIn: true }
        });

        if (!adminRole) {
            console.log('❌ ADMIN role not found in system');
            return;
        }

        const adminUsers = await prisma.userRoleAssignment.findMany({
            where: { roleId: adminRole.id },
            include: {
                user: {
                    select: {
                        id: true,
                        email: true,
                        firstName: true,
                        lastName: true,
                        role: true,
                        createdAt: true,
                        isActive: true
                    }
                },
                store: {
                    select: {
                        name: true
                    }
                }
            },
            distinct: ['userId']
        });

        console.log(`Found ${adminUsers.length} unique users with ADMIN role:\n`);
        
        const uniqueUsers = new Map();
        adminUsers.forEach(assignment => {
            if (!uniqueUsers.has(assignment.user.email)) {
                uniqueUsers.set(assignment.user.email, {
                    user: assignment.user,
                    stores: []
                });
            }
            uniqueUsers.get(assignment.user.email).stores.push(
                assignment.store ? assignment.store.name : 'GLOBAL'
            );
        });

        let index = 1;
        uniqueUsers.forEach((data, email) => {
            const u = data.user;
            console.log(`${index}. ${u.firstName} ${u.lastName}`);
            console.log(`   Email: ${u.email}`);
            console.log(`   Role Enum: ${u.role}`);
            console.log(`   Active: ${u.isActive}`);
            console.log(`   Created: ${u.createdAt.toLocaleDateString()}`);
            console.log(`   ADMIN Access: ${data.stores.join(', ')}`);
            console.log('');
            index++;
        });

        // 3. Show summary
        console.log('\n📊 Summary:');
        console.log(`   Total unique ADMIN users: ${uniqueUsers.size}`);
        console.log(`   Total ADMIN role assignments: ${adminUsers.length}`);

    } catch (error) {
        console.error('❌ Error:', error.message);
        console.error(error);
    } finally {
        await prisma.$disconnect();
    }
}

fixUserRoleAndListAdmins();
