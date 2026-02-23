#!/usr/bin/env node
/**
 * Backfill Dispense.saleId from Sale.dispenseId
 * 
 * Copies the Sale↔Dispense link from the deprecated Sale.dispenseId
 * to the new Dispense.saleId field.
 * 
 * Usage: DRY_RUN=true node scripts/migrations/migrate-dispense-sale-link.js
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const DRY_RUN = process.env.DRY_RUN !== 'false';

async function main() {
    console.log(`\n🔗 Dispense.saleId Backfill ${DRY_RUN ? '(DRY RUN)' : '(LIVE)'}\n`);

    // Find all Sales with a dispenseId (the old link)
    const sales = await prisma.sale.findMany({
        where: { dispenseId: { not: null } },
        select: { id: true, dispenseId: true, invoiceNumber: true },
    });

    console.log(`Sales with dispenseId: ${sales.length}`);

    // Check how many Dispenses already have saleId set
    const alreadySet = await prisma.dispense.count({
        where: { saleId: { not: null } },
    });
    console.log(`Dispenses already with saleId: ${alreadySet}`);

    const toMigrate = sales.filter(s => s.dispenseId);
    console.log(`To migrate: ${toMigrate.length}`);

    if (DRY_RUN) {
        console.log('\n⚠️  DRY RUN — no changes made. Set DRY_RUN=false to execute.\n');
        return;
    }

    let migrated = 0;
    let skipped = 0;
    let errors = 0;

    for (const sale of toMigrate) {
        try {
            // Check if Dispense already has saleId
            const dispense = await prisma.dispense.findUnique({
                where: { id: sale.dispenseId },
                select: { saleId: true },
            });

            if (!dispense) {
                console.log(`  ⚠️ Dispense ${sale.dispenseId} not found for sale ${sale.invoiceNumber}`);
                skipped++;
                continue;
            }

            if (dispense.saleId) {
                skipped++;
                continue;
            }

            await prisma.dispense.update({
                where: { id: sale.dispenseId },
                data: { saleId: sale.id },
            });
            migrated++;
        } catch (err) {
            console.error(`  ❌ Error for sale ${sale.invoiceNumber}: ${err.message}`);
            errors++;
        }
    }

    console.log(`\n✅ Done!`);
    console.log(`   Migrated: ${migrated}`);
    console.log(`   Skipped (already set or not found): ${skipped}`);
    if (errors > 0) console.log(`   ❌ Errors: ${errors}`);
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
