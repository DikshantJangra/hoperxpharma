const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    try {
        console.log('Testing Store query...');
        const stores = await prisma.store.findMany({
            take: 1,
            include: { settings: true }
        });
        console.log('Store query successful. Found:', stores.length);

        console.log('Testing InventoryBatch query...');
        const batches = await prisma.inventoryBatch.findMany({
            take: 1,
            where: { baseUnitQuantity: { gt: -1 } }
        });
        console.log('InventoryBatch query successful. Found:', batches.length);
    } catch (e) {
        console.error('Query failed:');
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}

main();
