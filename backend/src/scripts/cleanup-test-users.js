/**
 * One-time Cleanup Script for Test Users
 * 
 * Finds and deletes all @test.hoperx.com users and their associated data.
 * 
 * Usage:
 *   DRY RUN:  node src/scripts/cleanup-test-users.js
 *   EXECUTE:  node src/scripts/cleanup-test-users.js --execute
 */

const prisma = require('../db/prisma');

async function main() {
    const isDryRun = !process.argv.includes('--execute');

    console.log(`\n🧹 Test User Cleanup Script`);
    console.log(`   Mode: ${isDryRun ? '🔍 DRY RUN (pass --execute to delete)' : '⚠️  EXECUTING DELETES'}\n`);

    try {
        // Find all test users
        const testUsers = await prisma.user.findMany({
            where: {
                email: { endsWith: '@test.hoperx.com' }
            },
            select: { id: true, email: true, createdAt: true }
        });

        // Also find users with placeholder phoneNumbers (from magic link / password signup bugs)
        const placeholderPhoneUsers = await prisma.user.findMany({
            where: {
                OR: [
                    { phoneNumber: '' },
                    { phoneNumber: '0000000000' },
                    { phoneNumber: { startsWith: 'ML-' } },
                    { phoneNumber: { startsWith: 'PW-' } },
                ]
            },
            select: { id: true, email: true, phoneNumber: true, createdAt: true }
        });

        console.log(`   Found ${testUsers.length} test users (@test.hoperx.com)`);
        testUsers.forEach(u => console.log(`     - ${u.email} (created: ${u.createdAt.toISOString()})`));

        console.log(`\n   Found ${placeholderPhoneUsers.length} users with placeholder phoneNumbers`);
        placeholderPhoneUsers.forEach(u => console.log(`     - ${u.email} (phone: ${u.phoneNumber}, created: ${u.createdAt.toISOString()})`));

        if (isDryRun) {
            console.log(`\n   ℹ️  DRY RUN complete. No data was deleted.`);
            console.log(`   Run with --execute to delete these users and their associated data.\n`);
            process.exit(0);
        }

        // Only delete test users (not placeholder phone users — those might be real users)
        const userIds = testUsers.map(u => u.id);

        if (userIds.length === 0) {
            console.log('\n   ✓ No test users to clean up.\n');
            process.exit(0);
        }

        // Find associated stores (email OR name pattern)
        const testStores = await prisma.store.findMany({
            where: {
                OR: [
                    { email: { endsWith: '@test.hoperx.com' } },
                    { name: { startsWith: 'DPFV Test' } },
                    { name: { contains: 'Test Store' } },
                ]
            },
            select: { id: true, name: true }
        });
        const storeIds = testStores.map(s => s.id);

        console.log(`\n   Found ${storeIds.length} associated test stores`);
        testStores.forEach(s => console.log(`     - ${s.name}`));

        const userIdList = `'${userIds.join("','")}'`;
        const storeIdList = storeIds.length > 0 ? `'${storeIds.join("','")}'` : "''";

        // Execute deletion in dependency order (comprehensive — mirrors verifier cleanup.ts)
        const deleteQueries = [
            // Store-linked data
            ...(storeIds.length > 0 ? [
                // Sales chain
                `DELETE FROM "IRN" WHERE "saleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList}))`,
                `DELETE FROM "InvoiceAllocation" WHERE "saleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList}))`,
                `DELETE FROM "PaymentSplit" WHERE "saleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList}))`,
                `DELETE FROM "SaleItem" WHERE "saleId" IN (SELECT id FROM "Sale" WHERE "storeId" IN (${storeIdList}))`,
                `DELETE FROM "SaleRefundItem" WHERE "refundId" IN (SELECT id FROM "SaleRefund" WHERE "storeId" IN (${storeIdList}))`,
                `DELETE FROM "SaleRefund" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "SaleDraft" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "Sale" WHERE "storeId" IN (${storeIdList})`,
                // Prescriptions
                `DELETE FROM "PrescriptionFile" WHERE "prescriptionId" IN (SELECT id FROM "Prescription" WHERE "storeId" IN (${storeIdList}))`,
                `DELETE FROM "DispenseItem" WHERE "dispenseEventId" IN (SELECT id FROM "DispenseEvent" WHERE "prescriptionId" IN (SELECT id FROM "Prescription" WHERE "storeId" IN (${storeIdList})))`,
                `DELETE FROM "DispenseEvent" WHERE "prescriptionId" IN (SELECT id FROM "Prescription" WHERE "storeId" IN (${storeIdList}))`,
                `DELETE FROM "PrescriptionItem" WHERE "prescriptionId" IN (SELECT id FROM "Prescription" WHERE "storeId" IN (${storeIdList}))`,
                `DELETE FROM "Prescription" WHERE "storeId" IN (${storeIdList})`,
                // Procurement
                `DELETE FROM "GRNItem" WHERE "grnId" IN (SELECT id FROM "GoodsReceivedNote" WHERE "storeId" IN (${storeIdList}))`,
                `DELETE FROM "GoodsReceivedNote" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "PurchaseOrderItem" WHERE "poId" IN (SELECT id FROM "PurchaseOrder" WHERE "storeId" IN (${storeIdList}))`,
                `DELETE FROM "PurchaseOrder" WHERE "storeId" IN (${storeIdList})`,
                // Inventory
                `DELETE FROM "StockMovement" WHERE "batchId" IN (SELECT id FROM "InventoryBatch" WHERE "storeId" IN (${storeIdList}))`,
                `DELETE FROM "InventoryBatch" WHERE "storeId" IN (${storeIdList})`,
                // Parties
                `DELETE FROM "SupplierLicense" WHERE "supplierId" IN (SELECT id FROM "Supplier" WHERE "storeId" IN (${storeIdList}))`,
                `DELETE FROM "Supplier" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "Patient" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "Prescriber" WHERE "storeId" IN (${storeIdList})`,
                // Settings & config
                `DELETE FROM "AuditLog" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "Alert" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "AlertPreference" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "UsageQuota" WHERE "subscriptionId" IN (SELECT id FROM "Subscription" WHERE "storeId" IN (${storeIdList}))`,
                `DELETE FROM "Payment" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "Subscription" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "StoreSettings" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "StoreOperatingHours" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "StoreLicense" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "UserRoleAssignment" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "RolePermission" WHERE "roleId" IN (SELECT id FROM "Role" WHERE "storeId" IN (${storeIdList}))`,
                `DELETE FROM "Role" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "StoreUser" WHERE "storeId" IN (${storeIdList})`,
                `DELETE FROM "Store" WHERE id IN (${storeIdList})`,
            ] : []),

            // User-linked data
            `DELETE FROM "OnboardingProgress" WHERE "userId" IN (${userIdList})`,
            `DELETE FROM "AdminPin" WHERE "userId" IN (${userIdList})`,
            `DELETE FROM "AuditLog" WHERE "userId" IN (${userIdList})`,
            `DELETE FROM "AccessLog" WHERE "userId" IN (${userIdList})`,
            `DELETE FROM "SavedFilter" WHERE "userId" IN (${userIdList})`,
            `DELETE FROM "UserAvatar" WHERE "userId" IN (${userIdList})`,
            `DELETE FROM "UserRoleAssignment" WHERE "userId" IN (${userIdList})`,
            `DELETE FROM "StoreUser" WHERE "userId" IN (${userIdList})`,

            // Users
            `DELETE FROM "User" WHERE id IN (${userIdList})`,
        ];

        let count = 0;
        for (const query of deleteQueries) {
            try {
                await prisma.$executeRawUnsafe(query);
                count++;
            } catch (e) {
                if (!e.message.includes('does not exist') && !e.message.includes('P2021')) {
                    console.log(`   ⚠️  ${e.message.split('\n')[0]}`);
                }
            }
        }

        console.log(`\n   ✅ Cleaned up ${userIds.length} test users and ${storeIds.length} stores (${count} queries executed)`);
        console.log(`   ✨ Cleanup complete!\n`);

    } catch (error) {
        console.error('\n   ❌ Cleanup failed:', error.message);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();
