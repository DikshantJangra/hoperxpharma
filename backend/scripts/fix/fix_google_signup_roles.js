const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function fixGoogleSignupRoles() {
    console.log('\n🔧 Fixing Google OAuth Signup Role Assignment\n');
    
    try {
        // 1. Check if ADMIN role exists
        let adminRole = await prisma.role.findFirst({
            where: { name: 'ADMIN', builtIn: true }
        });

        if (!adminRole) {
            console.log('⚠️  ADMIN role not found. Creating...');
            adminRole = await prisma.role.create({
                data: {
                    name: 'ADMIN',
                    description: 'Full system administrator access',
                    builtIn: true,
                    category: 'SYSTEM'
                }
            });
            console.log('✅ ADMIN role created');
        } else {
            console.log('✅ ADMIN role exists');
        }

        // 2. Find users without role assignments
        const usersWithoutRoles = await prisma.user.findMany({
            where: {
                userRoles: {
                    none: {}
                }
            },
            include: {
                userRoles: true,
                storeUsers: true
            }
        });

        console.log(`\n📊 Found ${usersWithoutRoles.length} users without RBAC roles\n`);

        if (usersWithoutRoles.length === 0) {
            console.log('✅ All users have roles assigned!');
            return;
        }

        // 3. Assign ADMIN role to users without roles
        for (const user of usersWithoutRoles) {
            console.log(`\n👤 User: ${user.email}`);
            console.log(`   Name: ${user.firstName} ${user.lastName}`);
            console.log(`   Default Role (enum): ${user.role}`);
            
            // Check if already has assignment (shouldn't happen but safety check)
            const existing = await prisma.userRoleAssignment.findFirst({
                where: {
                    userId: user.id,
                    roleId: adminRole.id
                }
            });

            if (existing) {
                console.log('   ⏭️  Already has ADMIN role');
                continue;
            }

            // Assign ADMIN role
            await prisma.userRoleAssignment.create({
                data: {
                    userId: user.id,
                    roleId: adminRole.id,
                    storeId: null, // Global role
                    assignedBy: 'SYSTEM_FIX'
                }
            });

            console.log('   ✅ Assigned ADMIN role');
        }

        // 4. Verify the specific user
        const targetEmail = 'globalhopebiotech@gmail.com';
        const targetUser = await prisma.user.findUnique({
            where: { email: targetEmail },
            include: {
                userRoles: {
                    include: {
                        role: true
                    }
                }
            }
        });

        if (targetUser) {
            console.log(`\n\n✅ Verification for ${targetEmail}:`);
            console.log(`   Roles assigned: ${targetUser.userRoles.length}`);
            targetUser.userRoles.forEach(ur => {
                console.log(`   - ${ur.role.name} (${ur.storeId ? 'Store-specific' : 'Global'})`);
            });
        }

        console.log('\n✅ Fix completed!');

    } catch (error) {
        console.error('❌ Error:', error.message);
        console.error(error);
    } finally {
        await prisma.$disconnect();
    }
}

fixGoogleSignupRoles();
