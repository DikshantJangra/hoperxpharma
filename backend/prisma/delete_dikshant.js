const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function deleteDikshant() {
    console.log('🗑️  Deleting dikshantjangra1@gmail.com and all related data...\n');

    try {
        const user = await prisma.user.findUnique({
            where: { email: 'dikshantjangra1@gmail.com' },
            include: { storeUsers: true }
        });

        if (!user) {
            console.log('❌ User not found');
            return;
        }

        const userId = user.id;
        const storeIds = user.storeUsers.map(su => su.storeId);

        console.log(`Found user: ${user.email}`);
        console.log(`Stores: ${storeIds.length}`);

        if (storeIds.length > 0) {
            const storeIdList = `'${storeIds.join("','")}'`;

            // Delete all store-related data
            await prisma.$executeRawUnsafe(`DELETE FROM "SaleItem" WHERE "saleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PaymentSplit" WHERE "saleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "SaleRefundItem" WHERE "refundId" IN (SELECT id FROM "SaleRefund" WHERE "originalSaleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList})))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "SaleRefund" WHERE "originalSaleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "InvoiceAllocation" WHERE "saleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "MarginLedger" WHERE "saleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList}))`);

            // Handle self-referencing Sale (Credit Notes)
            await prisma.$executeRawUnsafe(`UPDATE "Sale" SET "originalSaleId" = NULL WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Sale" WHERE "storeId" IN (${storeIdList})`);

            await prisma.$executeRawUnsafe(`DELETE FROM "ConsolidatedInvoiceItem" WHERE "invoiceId" IN (SELECT id FROM "ConsolidatedInvoice" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "ConsolidatedInvoice" WHERE "storeId" IN (${storeIdList})`);

            await prisma.$executeRawUnsafe(`DELETE FROM "DispenseItem" WHERE "dispenseId" IN (SELECT id FROM "Dispense" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Dispense" WHERE "storeId" IN (${storeIdList})`);

            await prisma.$executeRawUnsafe(`DELETE FROM "PrescriptionItem" WHERE "prescriptionId" IN (SELECT id FROM "Prescription" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Prescription" WHERE "storeId" IN (${storeIdList})`);

            await prisma.$executeRawUnsafe(`DELETE FROM "GRNItem" WHERE "grnId" IN (SELECT id FROM "GoodsReceivedNote" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "GoodsReceivedNote" WHERE "storeId" IN (${storeIdList})`);

            await prisma.$executeRawUnsafe(`DELETE FROM "PurchaseOrderItem" WHERE "poId" IN (SELECT id FROM "PurchaseOrder" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PurchaseOrder" WHERE "storeId" IN (${storeIdList})`);

            await prisma.$executeRawUnsafe(`DELETE FROM "SupplierReturnItem" WHERE "returnId" IN (SELECT id FROM "SupplierReturn" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "SupplierReturn" WHERE "storeId" IN (${storeIdList})`);

            await prisma.$executeRawUnsafe(`DELETE FROM "StockMovement" WHERE "batchId" IN (SELECT id FROM "InventoryBatch" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "InventoryBatch" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Drug" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Supplier" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Patient" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Prescriber" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "EmailAccount" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Subscription" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "StoreSettings" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "StoreOperatingHours" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "StoreLicense" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "StoreUser" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Store" WHERE id IN (${storeIdList})`);
        }

        // Delete user data
        await prisma.accessLog.deleteMany({ where: { userId } });
        await prisma.onboardingProgress.deleteMany({ where: { userId } });
        await prisma.userAvatar.deleteMany({ where: { userId } });
        await prisma.user.delete({ where: { id: userId } });

        console.log('✅ Deleted successfully!');
    } catch (error) {
        console.error('❌ Error:', error.message);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

deleteDikshant();
