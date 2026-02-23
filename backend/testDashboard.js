const prisma = require('./src/db/prisma');

async function test() {
    try {
        const storeId = "cmlwgnosm000014xy8q8ckj1l"; // From the user's error logs
        console.log('Testing Prescription logic for dashboard...');

        // Line 73
        const c1 = await prisma.prescription.count({
            where: {
                storeId,
                status: { in: ['IN_PROGRESS', 'AWAITING_AUTH', 'PARTIAL_FILLED', 'DRAFT'] },
                deletedAt: null
            }
        });
        console.log('Prescription count success:', c1);

        // Line 331
        const p1 = await prisma.prescription.findMany({
            where: {
                storeId,
                status: { in: ['DRAFT', 'IN_PROGRESS', 'AWAITING_AUTH'] }
            },
            take: 5
        });
        console.log('Prescription findMany success:', p1.length);

        console.log('Testing salt intelligence routes...');
        const unmappedCount = 0;
        const c2 = await prisma.drug.count({
            where: {
                storeId,
                createdAt: {
                    gte: new Date(Date.now() - 24 * 60 * 60 * 1000),
                },
            },
        });
        console.log('Recent drugs success:', c2);

        console.log('All tests passed!');
    } catch (e) {
        console.error('Test failed:', e);
    } finally {
        await prisma.$disconnect();
    }
}

test();
