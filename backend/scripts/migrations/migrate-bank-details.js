/**
 * Migration: Extract Store.bankDetails Json → StoreBankDetails model
 * 
 * Run AFTER the StoreBankDetails table is created via Prisma migration.
 * 
 * Usage: node scripts/migrations/migrate-bank-details.js
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    console.log('=== Migrating Store.bankDetails → StoreBankDetails ===\n');

    // Find all stores with non-null bankDetails
    const stores = await prisma.store.findMany({
        where: {
            bankDetails: { not: null }
        },
        select: {
            id: true,
            bankDetails: true,
            name: true,
        }
    });

    console.log(`Found ${stores.length} stores with bankDetails`);

    let created = 0;
    let skipped = 0;
    let errors = 0;

    for (const store of stores) {
        // Check if StoreBankDetails already exists
        const existing = await prisma.storeBankDetails.findUnique({
            where: { storeId: store.id }
        });

        if (existing) {
            console.log(`  SKIP: ${store.name} (${store.id}) — already migrated`);
            skipped++;
            continue;
        }

        try {
            const bd = typeof store.bankDetails === 'string'
                ? JSON.parse(store.bankDetails)
                : store.bankDetails;

            await prisma.storeBankDetails.create({
                data: {
                    storeId: store.id,
                    accountName: bd.accountName || bd.account_name || null,
                    accountNumber: bd.accountNumber || bd.account_number || null,
                    ifscCode: bd.ifscCode || bd.ifsc_code || bd.ifsc || null,
                    bankName: bd.bankName || bd.bank_name || null,
                    branchName: bd.branchName || bd.branch_name || null,
                    upiId: bd.upiId || bd.upi_id || null,
                }
            });

            console.log(`  OK: ${store.name} (${store.id})`);
            created++;
        } catch (err) {
            console.error(`  ERROR: ${store.name} (${store.id}): ${err.message}`);
            errors++;
        }
    }

    console.log(`\n=== Done: ${created} created, ${skipped} skipped, ${errors} errors ===`);
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
