const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function checkUserRole() {
    const email = 'globalhopebiotech@gmail.com';
    
    console.log(`\n🔍 Checking user: ${email}\n`);
    
    try {
        // Find user
        const user = await prisma.user.findUnique({
            where: { email },
            include: {
                userRoles: {
                    include: {
                        role: {
                            include: {
                                permissions: {
                                    include: {
                                        permission: true
                                    }
                                }
                            }
                        },
                        store: true
                    }
                },
                storeUsers: {
                    include: {
                        store: true
                    }
                },
                onboarding: true
            }
        });

        if (!user) {
            console.log('❌ User NOT FOUND');
            return;
        }

        console.log('✅ User Found:');
        console.log(`   ID: ${user.id}`);
        console.log(`   Name: ${user.firstName} ${user.lastName}`);
        console.log(`   Email: ${user.email}`);
        console.log(`   Phone: ${user.phoneNumber}`);
        console.log(`   Default Role (enum): ${user.role}`);
        console.log(`   Active: ${user.isActive}`);
        console.log(`   Email Verified: ${user.isEmailVerified}`);
        console.log(`   Created: ${user.createdAt}`);

        console.log(`\n📋 RBAC Role Assignments (${user.userRoles.length}):`);
        if (user.userRoles.length === 0) {
            console.log('   ⚠️  NO ROLES ASSIGNED!');
        } else {
            user.userRoles.forEach((assignment, i) => {
                console.log(`\n   ${i + 1}. Role: ${assignment.role.name}`);
                console.log(`      Store: ${assignment.store ? assignment.store.name : 'GLOBAL (no store)'}`);
                console.log(`      Built-in: ${assignment.role.builtIn}`);
                console.log(`      Assigned: ${assignment.assignedAt}`);
                console.log(`      Permissions (${assignment.role.permissions.length}):`);
                assignment.role.permissions.forEach(rp => {
                    console.log(`         - ${rp.permission.code} (${rp.permission.category})`);
                });
            });
        }

        console.log(`\n🏪 Store Assignments (${user.storeUsers.length}):`);
        if (user.storeUsers.length === 0) {
            console.log('   ⚠️  NO STORES ASSIGNED!');
        } else {
            user.storeUsers.forEach((su, i) => {
                console.log(`   ${i + 1}. ${su.store.name} (${su.isPrimary ? 'PRIMARY' : 'secondary'})`);
            });
        }

        console.log(`\n📝 Onboarding Status:`);
        if (user.onboarding) {
            console.log(`   Current Step: ${user.onboarding.currentStep}`);
            console.log(`   Complete: ${user.onboarding.isComplete}`);
            console.log(`   Mode: ${user.onboarding.mode || 'NOT SET'}`);
            console.log(`   Completed Steps: ${JSON.stringify(user.onboarding.completedSteps)}`);
        } else {
            console.log('   ⚠️  NO ONBOARDING RECORD!');
        }

        // Check all roles in system
        console.log(`\n\n🔐 All Available Roles in System:`);
        const allRoles = await prisma.role.findMany({
            include: {
                _count: {
                    select: { userRoles: true }
                }
            }
        });
        allRoles.forEach(role => {
            console.log(`   - ${role.name} (${role.builtIn ? 'built-in' : 'custom'}) - ${role._count.userRoles} users`);
        });

    } catch (error) {
        console.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

checkUserRole();
