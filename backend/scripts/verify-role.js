const { PrismaClient } = require('@prisma/client');
const { deriveEffectiveRole } = require('../src/utils/rbac-utils');
const prisma = new PrismaClient();

async function main() {
    const userEmail = 'dikshantjangra1@gmail.com';
    const user = await prisma.user.findUnique({
        where: { email: userEmail },
        include: { storeUsers: { include: { store: true } }, userRoles: { include: { role: true } } }
    });

    if (!user) {
        console.error('User not found');
        return;
    }

    const role = deriveEffectiveRole(user);
    console.log(`User: ${user.email}`);
    console.log(`Enum Role: ${user.role}`);
    console.log(`Derived Role: ${role}`);
    console.log(`Store Count: ${user.storeUsers.length}`);
}

main().finally(() => prisma.$disconnect());
