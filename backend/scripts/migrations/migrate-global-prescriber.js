#!/usr/bin/env node
/**
 * Prescriber Deduplication Script
 * 
 * Groups store-scoped Prescriber records by licenseNumber,
 * creates a GlobalPrescriber for each unique license,
 * and links all matching Prescriber records.
 * 
 * Usage: DRY_RUN=true node scripts/migrations/migrate-global-prescriber.js
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const DRY_RUN = process.env.DRY_RUN !== 'false'; // Default: dry run

async function main() {
    console.log(`\n🔗 Prescriber Deduplication ${DRY_RUN ? '(DRY RUN)' : '(LIVE)'}\n`);

    // 1. Find all prescribers grouped by licenseNumber
    const prescribers = await prisma.prescriber.findMany({
        where: { globalPrescriberId: null },
        orderBy: { licenseNumber: 'asc' },
    });

    console.log(`Total prescribers without globalPrescriberId: ${prescribers.length}`);

    // Group by normalized license number
    const groups = {};
    for (const p of prescribers) {
        const key = p.licenseNumber.trim().toUpperCase();
        if (!key) continue;
        if (!groups[key]) groups[key] = [];
        groups[key].push(p);
    }

    const uniqueLicenses = Object.keys(groups);
    const duplicated = uniqueLicenses.filter(k => groups[k].length > 1);

    console.log(`Unique license numbers: ${uniqueLicenses.length}`);
    console.log(`Duplicated across stores: ${duplicated.length}`);
    console.log(`Total prescribers that will be linked: ${prescribers.length}`);

    if (duplicated.length > 0) {
        console.log('\nTop duplicated prescribers:');
        duplicated
            .sort((a, b) => groups[b].length - groups[a].length)
            .slice(0, 10)
            .forEach(key => {
                const group = groups[key];
                console.log(`  ${key}: ${group[0].name} — ${group.length} stores`);
            });
    }

    if (DRY_RUN) {
        console.log('\n⚠️  DRY RUN — no changes made. Set DRY_RUN=false to execute.\n');
        return;
    }

    // 2. Create GlobalPrescriber records and link
    let created = 0;
    let linked = 0;
    let errors = 0;

    for (const [license, group] of Object.entries(groups)) {
        try {
            // Use first prescriber's data as the canonical source
            const canonical = group[0];

            // Check if GlobalPrescriber already exists
            let globalPrescriber = await prisma.globalPrescriber.findUnique({
                where: { licenseNumber: license },
            });

            if (!globalPrescriber) {
                globalPrescriber = await prisma.globalPrescriber.create({
                    data: {
                        name: canonical.name,
                        licenseNumber: license,
                        specialty: canonical.specialty,
                        clinic: canonical.clinic,
                    },
                });
                created++;
            }

            // Link all prescribers in this group
            for (const prescriber of group) {
                await prisma.prescriber.update({
                    where: { id: prescriber.id },
                    data: { globalPrescriberId: globalPrescriber.id },
                });
                linked++;
            }
        } catch (err) {
            console.error(`  ❌ Error for license ${license}: ${err.message}`);
            errors++;
        }
    }

    console.log(`\n✅ Done!`);
    console.log(`   GlobalPrescriber records created: ${created}`);
    console.log(`   Prescriber records linked: ${linked}`);
    if (errors > 0) console.log(`   ❌ Errors: ${errors}`);
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
