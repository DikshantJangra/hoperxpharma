const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    const count = await prisma.user.count();
    console.log(`User count: ${count}`);
    const users = await prisma.user.findMany({ select: { email: true } });
    console.log('Users:', users);
}

main().finally(() => prisma.$disconnect());
