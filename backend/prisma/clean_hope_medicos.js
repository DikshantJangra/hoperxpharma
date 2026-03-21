const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function cleanHopeMedicosData() {
    console.log('🧹 Cleaning hope.medicos@gmail.com data while keeping user and suppliers...\n');

    try {
        const user = await prisma.user.findUnique({
            where: { email: 'hope.medicos@gmail.com' },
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

            // Delete sales data
            console.log('Deleting sales data...');
            await prisma.$executeRawUnsafe(`DELETE FROM "SaleItem" WHERE "saleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PaymentSplit" WHERE "saleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "SaleRefundItem" WHERE "refundId" IN (SELECT id FROM "SaleRefund" WHERE "originalSaleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList})))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "SaleRefund" WHERE "originalSaleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`UPDATE "Sale" SET "originalSaleId" = NULL WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Sale" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "SaleDraft" WHERE "storeId" IN (${storeIdList})`);

            // Delete prescription data
            console.log('Deleting prescription data...');
            await prisma.$executeRawUnsafe(`DELETE FROM "DispenseItem" WHERE "dispenseEventId" IN (SELECT id FROM "DispenseEvent" WHERE "prescriptionId" IN (SELECT id FROM "Prescription" WHERE "storeId" IN (${storeIdList})))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "DispenseEvent" WHERE "prescriptionId" IN (SELECT id FROM "Prescription" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PrescriptionFile" WHERE "prescriptionId" IN (SELECT id FROM "Prescription" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PrescriptionItem" WHERE "prescriptionId" IN (SELECT id FROM "Prescription" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Prescription" WHERE "storeId" IN (${storeIdList})`);

            // Delete GRN and purchase orders
            console.log('Deleting GRN and purchase orders...');
            try {
                await prisma.$executeRawUnsafe(`DELETE FROM "GRNDiscrepancy" WHERE "grnId" IN (SELECT id FROM "GoodsReceivedNote" WHERE "storeId" IN (${storeIdList}))`);
            } catch (e) {
                console.log('  ⚠️  GRNDiscrepancy table not found, skipping...');
            }
            await prisma.$executeRawUnsafe(`DELETE FROM "GRNItem" WHERE "grnId" IN (SELECT id FROM "GoodsReceivedNote" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "GoodsReceivedNote" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "POReceipt" WHERE "poId" IN (SELECT id FROM "PurchaseOrder" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PurchaseOrderItem" WHERE "poId" IN (SELECT id FROM "PurchaseOrder" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PurchaseOrder" WHERE "storeId" IN (${storeIdList})`);

            // Delete supplier returns
            console.log('Deleting supplier returns...');
            await prisma.$executeRawUnsafe(`DELETE FROM "SupplierReturnItem" WHERE "returnId" IN (SELECT id FROM "SupplierReturn" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "SupplierReturn" WHERE "storeId" IN (${storeIdList})`);

            // Delete inventory (but keep drugs/medicines)
            console.log('Deleting inventory batches and stock movements...');
            await prisma.$executeRawUnsafe(`DELETE FROM "StockMovement" WHERE "batchId" IN (SELECT id FROM "InventoryBatch" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "InventoryBatch" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Drug" WHERE "storeId" IN (${storeIdList})`);
            
            // Delete patients and prescribers (but keep suppliers)
            console.log('Deleting patients and prescribers...');
            await prisma.$executeRawUnsafe(`DELETE FROM "PatientConsent" WHERE "patientId" IN (SELECT id FROM "Patient" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PatientInsurance" WHERE "patientId" IN (SELECT id FROM "Patient" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PatientAdherence" WHERE "patientId" IN (SELECT id FROM "Patient" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PatientAudit" WHERE "patientId" IN (SELECT id FROM "Patient" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Patient" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Prescriber" WHERE "storeId" IN (${storeIdList})`);
            
            // Delete messaging and communication data
            console.log('Deleting messaging data...');
            await prisma.$executeRawUnsafe(`DELETE FROM "WhatsAppTemplate" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Message" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Conversation" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "WhatsAppAccount" WHERE "storeId" IN (${storeIdList})`);

            // Delete operational data
            console.log('Deleting operational data...');
            await prisma.$executeRawUnsafe(`DELETE FROM "Alert" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "AuditLog" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "AttendanceLog" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PerformanceMetric" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Shift" WHERE "storeId" IN (${storeIdList})`);
        }

        // Delete user-specific transactional data (but keep user account)
        console.log('Deleting user transactional data...');
        await prisma.accessLog.deleteMany({ where: { userId } });
        await prisma.creditNote.deleteMany({ where: { issuedById: userId } });
        await prisma.consolidatedInvoice.deleteMany({ where: { createdBy: userId } });

        console.log('✅ Data cleaned successfully!');
        console.log('\n📋 What was KEPT:');
        console.log('   • User account (hope.medicos@gmail.com)');
        console.log('   • Store configuration');
        console.log('   • Suppliers and their licenses');
        console.log('   • Store settings and licenses');
        console.log('   • Roles and permissions');
        console.log('   • Hardware devices');
        console.log('   • Subscriptions and quotas');
        console.log('\n🗑️  What was DELETED:');
        console.log('   • All sales and invoices');
        console.log('   • All inventory batches and stock');
        console.log('   • All prescriptions and dispensing');
        console.log('   • All purchase orders and GRNs');
        console.log('   • All patients and prescribers');
        console.log('   • All messaging and communication');
        console.log('   • All operational logs and metrics');

    } catch (error) {
        console.error('❌ Error:', error.message);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

cleanHopeMedicosData();