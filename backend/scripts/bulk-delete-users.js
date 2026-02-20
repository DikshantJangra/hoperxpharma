const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

/**
 * BULK USER DELETION SCRIPT
 * 
 * Usage:
 *   DRY RUN: node scripts/bulk-delete-users.js
 *   EXECUTE: node scripts/bulk-delete-users.js --execute
 *   DELETE ALL (DANGER): node scripts/bulk-delete-users.js --execute --include-protected
 */

const PROTECTED_EMAILS = [
    'globalhopebiotech@gmail.com',
    'hoperxpharma@gmail.com',
    'dikshantjangra1@gmail.com'
];

async function main() {
    const isExecute = process.argv.includes('--execute');
    const includeProtected = process.argv.includes('--include-protected');

    console.log('\n🧹 Bulk User Deletion Script');
    console.log(`   Mode: ${isExecute ? '⚠️  EXECUTING' : '🔍 DRY RUN'}`);
    console.log(`   Include Protected: ${includeProtected ? '🔥 YES (DANGER)' : '🛡️  NO (Safe)'}\n`);

    try {
        // 1. Identify users to delete
        const where = {};
        if (!includeProtected) {
            where.email = { notIn: PROTECTED_EMAILS };
        }

        const users = await prisma.user.findMany({
            where,
            select: { id: true, email: true }
        });

        if (users.length === 0) {
            console.log('   ✓ No users found to delete.');
            return;
        }

        console.log(`   Found ${users.length} users to delete.`);
        users.forEach(u => console.log(`     - ${u.email}`));

        if (!isExecute) {
            console.log('\n   ℹ️  Pass --execute to perform the deletion.');
            return;
        }

        const userIds = users.map(u => u.id);
        const emails = users.map(u => u.email);

        // 2. Identify Associated Stores (to completely wipe them)
        console.log('\n   Finding associated stores...');
        const storeUsers = await prisma.storeUser.findMany({
            where: { userId: { in: userIds } },
            select: { storeId: true }
        });

        const storeIds = [...new Set(storeUsers.map(su => su.storeId))];

        if (storeIds.length > 0) {
            console.log(`   Found ${storeIds.length} stores to delete: ${storeIds.join(', ')}`);

            // DELETE STORE DATA (Reverse Dependency Order)
            console.log('\n   ⚠️  Wiping ALL Store Data...');

            // 1. Financial & Sales Data (Reverse Dependency Order)
            console.log('   - Clearing Sales & Refunds...');
            await prisma.creditNote.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.saleRefund.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.invoiceAllocation.deleteMany({ where: { sale: { storeId: { in: storeIds } } } });
            await prisma.paymentSplit.deleteMany({ where: { sale: { storeId: { in: storeIds } } } });
            await prisma.marginLedger.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.saleItem.deleteMany({ where: { sale: { storeId: { in: storeIds } } } });

            // Delete credit note sales first (recursive FK constraint on originalSaleId)
            await prisma.sale.deleteMany({ where: { storeId: { in: storeIds }, originalSaleId: { not: null } } });
            await prisma.sale.deleteMany({ where: { storeId: { in: storeIds } } });

            await prisma.saleDraft.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.payment.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.customerLedger.deleteMany({ where: { storeId: { in: storeIds } } });
            console.log(`   - Cleared Sales, Drafts, Refunds & Financial Records`);

            // 2. Prescriptions & Dispensing (Reverse Dependency Order)
            console.log('   - Clearing Prescriptions & Dispenses...');
            await prisma.refillItem.deleteMany({ where: { refill: { prescription: { storeId: { in: storeIds } } } } });
            await prisma.refill.deleteMany({ where: { prescription: { storeId: { in: storeIds } } } });
            await prisma.dispenseItem.deleteMany({ where: { dispenseEvent: { prescription: { storeId: { in: storeIds } } } } });
            await prisma.dispenseEvent.deleteMany({ where: { prescription: { storeId: { in: storeIds } } } });
            await prisma.prescriptionItem.deleteMany({ where: { prescription: { storeId: { in: storeIds } } } });
            await prisma.prescription.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.interactionCheckLog.deleteMany({ where: { storeId: { in: storeIds } } });

            // 3. Procurement
            console.log('   - Clearing Purchase Orders & GRNs...');
            const poIds = (await prisma.purchaseOrder.findMany({ where: { storeId: { in: storeIds } }, select: { id: true } })).map(p => p.id);
            await prisma.purchaseOrderItem.deleteMany({ where: { poId: { in: poIds } } });
            await prisma.purchaseOrder.deleteMany({ where: { id: { in: poIds } } });
            await prisma.supplierReturn.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.expense.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.campaign.deleteMany({ where: { storeId: { in: storeIds } } });

            // 4. Inventory & Catalog
            console.log('   - Clearing Inventory Batches & Movements...');
            await prisma.stockMovement.deleteMany({ where: { batch: { storeId: { in: storeIds } } } });
            await prisma.inventoryBatch.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.drug.deleteMany({ where: { storeId: { in: storeIds } } });

            // 5. People & Relations
            await prisma.patient.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.prescriber.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.supplier.deleteMany({ where: { storeId: { in: storeIds } } });
            console.log(`   - Cleared Patients, Prescribers, Suppliers`);

            // 6. Operations & Settings
            await prisma.storeLicense.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.storeOperatingHours.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.storeSettings.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.storeCreditPolicy.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.hardwareDevice.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.emailAccount.deleteMany({ where: { storeId: { in: storeIds } } });
            // Check if WhatsAppAccount exists before deleting
            try {
                await prisma.whatsAppAccount.deleteMany({ where: { storeId: { in: storeIds } } });
            } catch (e) { }

            await prisma.alert.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.shift.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.performanceMetric.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.attendanceLog.deleteMany({ where: { storeId: { in: storeIds } } });

            await prisma.storeOverlay.deleteMany({ where: { storeId: { in: storeIds } } });

            try {
                await prisma.gSTLedgerEntry.deleteMany({ where: { storeId: { in: storeIds } } });
                await prisma.gSTPeriodSnapshot.deleteMany({ where: { storeId: { in: storeIds } } });
                await prisma.gSTErrorLog.deleteMany({ where: { storeId: { in: storeIds } } });
            } catch (e) { }

            await prisma.consolidatedInvoice.deleteMany({ where: { storeId: { in: storeIds } } });
            await prisma.subscription.deleteMany({ where: { storeId: { in: storeIds } } });
            console.log(`   - Cleared Licenses, Settings, Logs, GST & Subscription`);

        } // End Store Data Deletion

        // 3. Clear associated User data (dependency order)
        console.log('\n   Clearing associated User data...');

        // Magic Links
        const links = await prisma.magicLink.deleteMany({
            where: { email: { in: emails } }
        });
        console.log(`   - Deleted ${links.count} magic links`);

        // Access Logs & Audit Logs
        await prisma.accessLog.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
        console.log(`   - Cleared system logs`);

        // Onboarding
        await prisma.onboardingProgress.deleteMany({ where: { userId: { in: userIds } } });
        console.log(`   - Cleared onboarding progress`);

        // Team/Store associations (Delete the link so we can delete the Store next)
        await prisma.storeUser.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.userRoleAssignment.deleteMany({ where: { userId: { in: userIds } } });
        console.log(`   - Cleared store & role associations`);

        // NOW DELETE THE STORES THEMSELVES (After links are gone)
        if (storeIds.length > 0) {
            const deletedStores = await prisma.store.deleteMany({
                where: { id: { in: storeIds } }
            });
            console.log(`   ✅ Deleted ${deletedStores.count} Stores completely.`);
        }

        // Staff Data
        await prisma.attendanceLog.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.staffDocument.deleteMany({ where: { userId: { in: userIds } } });
        console.log(`   - Cleared HR/Staff records`);

        // Admin Data
        await prisma.adminPin.deleteMany({ where: { userId: { in: userIds } } });
        console.log(`   - Cleared Admin PINs`);

        // Transactional Data Linked to User (must be deleted to free up User)
        // 1. Supplier Returns (requestedBy/approvedBy)
        await prisma.supplierReturn.updateMany({
            where: { approvedBy: { in: userIds } },
            data: { approvedBy: null }
        });
        const returns = await prisma.supplierReturn.deleteMany({
            where: { requestedBy: { in: userIds } }
        });
        console.log(`   - Deleted ${returns.count} supplier returns`);

        // 2. Goods Received Notes (receivedBy)
        const grns = await prisma.goodsReceivedNote.deleteMany({
            where: { receivedBy: { in: userIds } }
        });
        console.log(`   - Deleted ${grns.count} GRNs`);

        // 3. Supplier Invoice Payments (createdBy)
        const payments = await prisma.supplierInvoicePayment.deleteMany({
            where: { createdBy: { in: userIds } }
        });
        console.log(`   - Deleted ${payments.count} supplier invoice payments`);

        // 4. Consolidated Invoices (createdBy) - already cleared by store, but double check user link
        const invoices = await prisma.consolidatedInvoice.deleteMany({
            where: { createdBy: { in: userIds } }
        });
        console.log(`   - Deleted ${invoices.count} consolidated invoices (user linked)`);

        // 5. User Avatars
        await prisma.userAvatar.deleteMany({ where: { userId: { in: userIds } } });
        console.log(`   - Cleared user avatars`);

        // 6. Alerts & Preferences
        await prisma.alertPreference.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.savedFilter.deleteMany({ where: { userId: { in: userIds } } });
        console.log(`   - Cleared alerts & filters`);

        // 7. Master Data Updates (prevent FK errors)
        // Salts created by user
        await prisma.salt.updateMany({
            where: { createdById: { in: userIds } },
            data: { createdById: null }
        });

        // Salt Mapping Audits (must delete)
        await prisma.saltMappingAudit.deleteMany({
            where: { userId: { in: userIds } }
        });

        // Drugs confirmed by user
        try {
            // Find drugs confirmed by these users
            const drugs = await prisma.drug.findMany({
                where: { confirmedBy: { in: userIds } },
                select: { id: true }
            });

            if (drugs.length > 0) {
                await prisma.drug.updateMany({
                    where: { id: { in: drugs.map(d => d.id) } },
                    data: { confirmedBy: null }
                });
            }
            console.log(`   - Cleared drug confirmation links`);
        } catch (e) {
            console.log(`   - Warning: Could not clear drug links (${e.message})`);
        }

        // 8. Delete Users
        const deleteCount = await prisma.user.deleteMany({
            where: { id: { in: userIds } }
        });

        console.log(`\n✅ Successfully deleted ${deleteCount.count} users.`);
        console.log('✨ Done!\n');

    } catch (error) {
        console.error('\n❌ Error:', error.message);
        if (error.code === 'P2003') {
            console.error('   Hint: A foreign key constraint failed. There are still related records linked to these users.');
            console.error('   Table involved: ' + error.meta?.field_name);
        }
    } finally {
        await prisma.$disconnect();
    }
}

main();
