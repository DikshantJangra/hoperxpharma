#!/usr/bin/env node
/**
 * Orphan Record Cleanup
 * 
 * Identifies and deletes records that violate foreign key constraints
 * added in Phase 1 of the refactor.
 * 
 * Usage: DRY_RUN=true node scripts/maintenance/clean-orphans.js
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const DRY_RUN = process.env.DRY_RUN !== 'false';

async function main() {
    console.log(`\n🧹 Orphan Record Cleanup ${DRY_RUN ? '(DRY RUN)' : '(LIVE)'}\n`);

    const checks = [
        { table: 'StockAdjustment', columns: ['storeId', 'batchId', 'userId'], parentTables: ['Store', 'InventoryBatch', 'User'] },
        { table: 'StockAlert', columns: ['storeId', 'drugId'], parentTables: ['Store', 'Drug'] },
        { table: 'InventoryCount', columns: ['storeId', 'countedBy'], parentTables: ['Store', 'User'] },
        { table: 'InventoryForecast', columns: ['storeId', 'drugId'], parentTables: ['Store', 'Drug'] },
        { table: 'Claim', columns: ['storeId', 'createdBy'], parentTables: ['Store', 'User'] },
        { table: 'Reconciliation', columns: ['storeId', 'reconciledBy'], parentTables: ['Store', 'User'] },
        { table: 'InteractionCheckLog', columns: ['storeId', 'prescriptionId', 'checkedBy'], parentTables: ['Store', 'Prescription', 'User'] },
        { table: 'BankAccount', columns: ['storeId'], parentTables: ['Store'] },
        { table: 'EmployeeBehaviorMetric', columns: ['employeeId', 'storeId'], parentTables: ['User', 'Store'] },
        { table: 'ScanAudit', columns: ['storeId', 'employeeId', 'saleId'], parentTables: ['Store', 'User', 'Sale'] },
        { table: 'OperationOverride', columns: ['employeeId', 'storeId', 'approvedBy'], parentTables: ['User', 'Store', 'User'] },
        { table: 'PendingMedicine', columns: ['sourceStoreId'], parentTables: ['Store'] }
    ];

    for (const check of checks) {
        for (let i = 0; i < check.columns.length; i++) {
            const col = check.columns[i];
            const parentTable = check.parentTables[i];

            console.log(`Checking ${check.table}.${col} -> ${parentTable}.id...`);

            try {
                // Use raw SQL to find orphans because the relations might not be valid yet in Prisma
                const orphans = await prisma.$queryRawUnsafe(`
                    SELECT id FROM "${check.table}" 
                    WHERE "${col}" IS NOT NULL 
                    AND "${col}" NOT IN (SELECT id FROM "${parentTable}")
                `);

                if (orphans.length > 0) {
                    console.log(`  ⚠️ Found ${orphans.length} orphans in ${check.table} (invalid ${col})`);
                    if (!DRY_RUN) {
                        const ids = orphans.map(o => o.id);
                        await prisma.$executeRawUnsafe(`
                            DELETE FROM "${check.table}" 
                            WHERE id IN (${ids.map(id => `'${id}'`).join(',')})
                        `);
                        console.log(`  ✅ Deleted ${orphans.length} records.`);
                    }
                }
            } catch (err) {
                if (err.message.includes('does not exist')) {
                    console.log(`  ℹ️ Skipping ${check.table}: table does not exist yet.`);
                } else {
                    console.error(`  ❌ Error checking ${check.table}: ${err.message}`);
                }
            }
        }
    }

    console.log('\n✅ Orphan cleanup completed.');
    if (DRY_RUN) {
        console.log('⚠️  DRY RUN — no changes made. Set DRY_RUN=false to execute.\n');
    }
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
