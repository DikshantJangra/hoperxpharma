// Quick orphan audit script - outputs counts to console
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function auditOrphans() {
    const checks = [
        { name: 'StockMovement → InventoryBatch', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "StockMovement" WHERE "batchId" NOT IN (SELECT id FROM "InventoryBatch")`) },
        { name: 'SaleItem → Sale', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "SaleItem" WHERE "saleId" NOT IN (SELECT id FROM "Sale")`) },
        { name: 'SaleItem → Drug', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "SaleItem" WHERE "drugId" NOT IN (SELECT id FROM "Drug")`) },
        { name: 'SaleItem → InventoryBatch', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "SaleItem" WHERE "batchId" NOT IN (SELECT id FROM "InventoryBatch")`) },
        { name: 'PrescriptionItem → Drug', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "PrescriptionItem" WHERE "drugId" NOT IN (SELECT id FROM "Drug")`) },
        { name: 'PrescriptionItem → Prescription', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "PrescriptionItem" WHERE "prescriptionId" NOT IN (SELECT id FROM "Prescription")`) },
        { name: 'InventoryBatch → Drug', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "InventoryBatch" WHERE "drugId" NOT IN (SELECT id FROM "Drug")`) },
        { name: 'InventoryBatch → Store', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "InventoryBatch" WHERE "storeId" NOT IN (SELECT id FROM "Store")`) },
        { name: 'Drug → Store', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "Drug" WHERE "storeId" NOT IN (SELECT id FROM "Store")`) },
        { name: 'Sale → Store', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "Sale" WHERE "storeId" NOT IN (SELECT id FROM "Store")`) },
        { name: 'Prescription → Store', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "Prescription" WHERE "storeId" NOT IN (SELECT id FROM "Store")`) },
        { name: 'Prescription → Patient', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "Prescription" WHERE "patientId" NOT IN (SELECT id FROM "Patient")`) },
        { name: 'Patient → Store', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "Patient" WHERE "storeId" NOT IN (SELECT id FROM "Store")`) },
        { name: 'StoreUser → User', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "StoreUser" WHERE "userId" NOT IN (SELECT id FROM "User")`) },
        { name: 'StoreUser → Store', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "StoreUser" WHERE "storeId" NOT IN (SELECT id FROM "Store")`) },
        { name: 'PurchaseOrderItem → PO', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "PurchaseOrderItem" WHERE "poId" NOT IN (SELECT id FROM "PurchaseOrder")`) },
        { name: 'PurchaseOrderItem → Drug', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "PurchaseOrderItem" WHERE "drugId" NOT IN (SELECT id FROM "Drug")`) },
        { name: 'GRNItem → GRN', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "GRNItem" WHERE "grnId" NOT IN (SELECT id FROM "GoodsReceivedNote")`) },
        { name: 'GRNItem → Drug', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "GRNItem" WHERE "drugId" NOT IN (SELECT id FROM "Drug")`) },
        { name: 'PaymentSplit → Sale', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "PaymentSplit" WHERE "saleId" NOT IN (SELECT id FROM "Sale")`) },
        { name: 'MarginLedger → Sale', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "MarginLedger" WHERE "saleId" NOT IN (SELECT id FROM "Sale")`) },
        { name: 'DrugSaltLink → Drug', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "DrugSaltLink" WHERE "drugId" NOT IN (SELECT id FROM "Drug")`) },
        { name: 'BarcodeRegistry → Batch', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "BarcodeRegistry" WHERE "batchId" NOT IN (SELECT id FROM "InventoryBatch")`) },
        { name: 'Refill → Prescription', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "Refill" WHERE "prescriptionId" NOT IN (SELECT id FROM "Prescription")`) },
        { name: 'DrugUnit → Drug', query: prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "DrugUnit" WHERE "drugId" NOT IN (SELECT id FROM "Drug")`) },
    ];

    console.log('\n=== ORPHAN DATA AUDIT ===\n');
    let totalOrphans = 0;
    for (const check of checks) {
        try {
            const [result] = await check.query;
            const count = result.c;
            totalOrphans += count;
            const status = count > 0 ? `⚠️  ${count}` : '✅ 0';
            console.log(`${status.padEnd(10)} ${check.name}`);
        } catch (e) {
            console.log(`❌ ERROR  ${check.name}: ${e.message.split('\n')[0]}`);
        }
    }
    console.log(`\nTotal orphan rows: ${totalOrphans}`);
    await prisma.$disconnect();
}

auditOrphans().catch(e => { console.error(e); process.exit(1); });
