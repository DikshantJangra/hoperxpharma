#!/usr/bin/env node
/**
 * Backfill Drug.hsnCodeId from hsnCode string
 * 
 * Matches Drug.hsnCode string against HsnCode.code and updates hsnCodeId.
 * 
 * Usage: DRY_RUN=true node scripts/migrations/backfill-drug-hsn-code.js
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const DRY_RUN = process.env.DRY_RUN !== 'false';

async function main() {
    console.log(`\n📦 Drug.hsnCodeId Backfill ${DRY_RUN ? '(DRY RUN)' : '(LIVE)'}\n`);

    // 1. Find all drugs with hsnCode but no hsnCodeId
    // Use raw SQL because the column is dropped from schema but exists in DB
    const drugs = await prisma.$queryRaw`SELECT id, "hsnCode", name FROM "Drug" WHERE "hsnCodeId" IS NULL AND "hsnCode" IS NOT NULL AND "hsnCode" != ''`;

    console.log(`Drugs with hsnCode string but no reference: ${drugs.length}`);

    if (drugs.length === 0) {
        console.log('Nothing to backfill.');
        return;
    }

    // 2. Get all HsnCodes for lookup
    const hsnCodes = await prisma.hsnCode.findMany();
    const hsnMap = new Map(hsnCodes.map(h => [h.code, h.id]));

    let matched = 0;
    let missing = new Set();

    for (const drug of drugs) {
        // Correcting for raw query property names if necessary (SQLite vs Postgres might differ)
        const hsnValue = drug.hsnCode;
        const hsnId = hsnMap.get(hsnValue);

        if (hsnId) {
            if (!DRY_RUN) {
                await prisma.drug.update({
                    where: { id: drug.id },
                    data: { hsnCodeId: hsnId }
                });
            }
            matched++;
        } else {
            missing.add(hsnValue);
        }
    }

    console.log(`\n✅ Matched and ${DRY_RUN ? 'would' : 'now'} linked: ${matched}`);
    if (missing.size > 0) {
        console.log(`⚠️  Missing HsnCode records for these strings: ${Array.from(missing).join(', ')}`);
        console.log('   (These drugs will remain unlinked. Create HsnCode records first if needed.)');
    }

    if (DRY_RUN) {
        console.log('\n⚠️  DRY RUN — no changes made. Set DRY_RUN=false to execute.\n');
    }
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
