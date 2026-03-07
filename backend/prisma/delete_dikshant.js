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
            console.log('Deleting sales data...');
            await prisma.$executeRawUnsafe(`DELETE FROM "SaleItem" WHERE "saleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PaymentSplit" WHERE "saleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "SaleRefundItem" WHERE "refundId" IN (SELECT id FROM "SaleRefund" WHERE "originalSaleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList})))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "SaleRefund" WHERE "originalSaleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`UPDATE "Sale" SET "originalSaleId" = NULL WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Sale" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "SaleDraft" WHERE "storeId" IN (${storeIdList})`);

            console.log('Deleting prescription data...');
            await prisma.$executeRawUnsafe(`DELETE FROM "DispenseItem" WHERE "dispenseEventId" IN (SELECT id FROM "DispenseEvent" WHERE "prescriptionId" IN (SELECT id FROM "Prescription" WHERE "storeId" IN (${storeIdList})))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "DispenseEvent" WHERE "prescriptionId" IN (SELECT id FROM "Prescription" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PrescriptionFile" WHERE "prescriptionId" IN (SELECT id FROM "Prescription" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PrescriptionItem" WHERE "prescriptionId" IN (SELECT id FROM "Prescription" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Prescription" WHERE "storeId" IN (${storeIdList})`);

            console.log('Deleting GRN and purchase orders...');
            // Skip GRNDiscrepancy if table doesn't exist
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

            console.log('Deleting supplier returns...');
            await prisma.$executeRawUnsafe(`DELETE FROM "SupplierReturnItem" WHERE "returnId" IN (SELECT id FROM "SupplierReturn" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "SupplierReturn" WHERE "storeId" IN (${storeIdList})`);

            console.log('Deleting inventory...');
            await prisma.$executeRawUnsafe(`DELETE FROM "StockMovement" WHERE "batchId" IN (SELECT id FROM "InventoryBatch" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "InventoryBatch" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Drug" WHERE "storeId" IN (${storeIdList})`);
            
            console.log('Deleting suppliers and patients...');
            await prisma.$executeRawUnsafe(`DELETE FROM "SupplierLicense" WHERE "supplierId" IN (SELECT id FROM "Supplier" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Supplier" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PatientConsent" WHERE "patientId" IN (SELECT id FROM "Patient" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PatientInsurance" WHERE "patientId" IN (SELECT id FROM "Patient" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PatientAdherence" WHERE "patientId" IN (SELECT id FROM "Patient" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PatientAudit" WHERE "patientId" IN (SELECT id FROM "Patient" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Patient" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Prescriber" WHERE "storeId" IN (${storeIdList})`);
            
            console.log('Deleting store settings and metadata...');
            await prisma.$executeRawUnsafe(`DELETE FROM "WhatsAppTemplate" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Message" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Conversation" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "WhatsAppAccount" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "UsageQuota" WHERE "subscriptionId" IN (SELECT id FROM "Subscription" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Subscription" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "StoreCreditPolicy" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "StoreSettings" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "StoreOperatingHours" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "StoreLicense" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Alert" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "AuditLog" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "AttendanceLog" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "PerformanceMetric" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Shift" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "HardwareDevice" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "UserRoleAssignment" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "RolePermission" WHERE "roleId" IN (SELECT id FROM "Role" WHERE "storeId" IN (${storeIdList}))`);
            await prisma.$executeRawUnsafe(`DELETE FROM "Role" WHERE "storeId" IN (${storeIdList})`);
            await prisma.$executeRawUnsafe(`DELETE FROM "StoreUser" WHERE "storeId" IN (${storeIdList})`);
            
            console.log('Deleting stores...');
            await prisma.$executeRawUnsafe(`DELETE FROM "Store" WHERE id IN (${storeIdList})`);
        }

        // Delete user data
        console.log('Deleting user data...');
        await prisma.accessLog.deleteMany({ where: { userId } });
        await prisma.onboardingProgress.deleteMany({ where: { userId } });
        await prisma.adminPin.deleteMany({ where: { userId } });
        await prisma.staffDocument.deleteMany({ where: { userId } });
        await prisma.userRoleAssignment.deleteMany({ where: { userId } });
        await prisma.creditNote.deleteMany({ where: { issuedById: userId } });
        await prisma.consolidatedInvoice.deleteMany({ where: { createdById: userId } });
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
