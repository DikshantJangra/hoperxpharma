#!/usr/bin/env node
/**
 * Canonical ID Audit Script
 * 
 * Identifies Drug records that are not linked to a MedicineMaster (canonicalId is null).
 * These records need reconciliation to ensure universal drug search and safety checks work.
 * 
 * Usage: node scripts/maintenance/audit-canonical-links.js
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    console.log('\n🔍 Auditing Canonical ID Links for Medicines...\n');

    // 1. Count total drugs vs unlinked drugs
    const totalCount = await prisma.drug.count();
    const unlinkedCount = await prisma.drug.count({
        where: { canonicalId: null }
    });

    console.log(`Total Drugs in System: ${totalCount}`);
    console.log(`Unlinked (Local-only) Drugs: ${unlinkedCount} (${((unlinkedCount / totalCount) * 100).toFixed(1)}%)`);

    if (unlinkedCount === 0) {
        console.log('\n✅ All medicines are correctly linked to a canonical identity.');
        return;
    }

    // 2. Breakdown by store
    const storeBreakdown = await prisma.drug.groupBy({
        by: ['storeId'],
        where: { canonicalId: null },
        _count: { id: true }
    });

    console.log('\n📍 Unlinked Drugs by Store:');
    for (const store of storeBreakdown) {
        const storeInfo = await prisma.store.findUnique({
            where: { id: store.storeId },
            select: { name: true }
        });
        console.log(`   - ${storeInfo?.name || store.storeId}: ${store._count.id} unlinked`);
    }

    // 3. Sample unlinked drugs for investigation
    const samples = await prisma.drug.findMany({
        where: { canonicalId: null },
        take: 5,
        select: { name: true, manufacturer: true, storeId: true }
    });

    if (samples.length > 0) {
        console.log('\n🧪 Sample Unlinked Medicines:');
        samples.forEach(s => {
            console.log(`   - "${s.name}" by ${s.manufacturer || 'Unknown'} (Store: ${s.storeId})`);
        });
    }

    console.log('\n📋 Recommendation: Run the reconciliation pipeline (Phase 5) to link these to MedicineMaster.');
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
