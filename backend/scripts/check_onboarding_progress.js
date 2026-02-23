const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function checkProgress() {
    const userId = 'cmlz5cntm0000141nvu0i6arr';
    const progress = await prisma.onboardingProgress.findUnique({
        where: { userId }
    });
    console.log(JSON.stringify(progress, null, 2));
    await prisma.$disconnect();
}

checkProgress();
