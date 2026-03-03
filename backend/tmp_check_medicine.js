const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    const query = process.argv[2] || 'RENOLZIN';
    console.log(`Searching for "${query}" in MedicineMaster...`);
    try {
        const results = await prisma.medicineMaster.findMany({
            where: {
                OR: [
                    { name: { contains: query, mode: 'insensitive' } },
                    { genericName: { contains: query, mode: 'insensitive' } }
                ]
            },
            take: 5,
            select: {
                id: true,
                name: true,
                manufacturerName: true,
                compositionText: true
            }
        });
        console.log(`Found ${results.length} results:`);
        console.log(JSON.stringify(results, null, 2));
    } catch (err) {
        console.error(err);
    } finally {
        await prisma.$disconnect();
    }
}

main();
