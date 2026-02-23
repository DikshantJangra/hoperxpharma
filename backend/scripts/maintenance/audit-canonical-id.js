/**
 * Audit: canonicalId coverage on Drug table
 * 
 * Reports what percentage of Drug records are linked to MedicineMaster.
 * Phase 5 target: 100% coverage before making canonicalId non-nullable.
 *
 * Usage: node scripts/maintenance/audit-canonical-id.js
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    console.log('\n═══════════════════════════════════════════');
    console.log('  Drug → MedicineMaster (canonicalId) Audit');
    console.log('═══════════════════════════════════════════\n');

    // Total drugs
    const totalDrugs = await prisma.drug.count();

    // Drugs with canonicalId set
    const withCanonical = await prisma.drug.count({
        where: { canonicalId: { not: null } }
    });

    // Drugs missing canonicalId
    const missingCanonical = totalDrugs - withCanonical;
    const coverage = totalDrugs > 0 ? ((withCanonical / totalDrugs) * 100).toFixed(1) : '0';

    console.log(`  Total Drug records:      ${totalDrugs}`);
    console.log(`  With canonicalId:        ${withCanonical}`);
    console.log(`  Missing canonicalId:     ${missingCanonical}`);
    console.log(`  Coverage:                ${coverage}%`);

    if (coverage === '100.0') {
        console.log('\n  ✅ 100% coverage! Safe to make canonicalId non-nullable.');
    } else {
        console.log(`\n  ⚠️ ${missingCanonical} drugs still need canonicalId.`);
    }

    // Top 10 drugs missing canonicalId
    if (missingCanonical > 0) {
        const topMissing = await prisma.drug.findMany({
            where: { canonicalId: null },
            select: {
                id: true,
                name: true,
                storeId: true,
                createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 10,
        });

        console.log('\n── Top 10 Recent Drugs Missing canonicalId ──');
        for (const drug of topMissing) {
            console.log(`  ${drug.name} (${drug.id}) — store: ${drug.storeId?.substring(0, 8)}... — ${drug.createdAt.toISOString().split('T')[0]}`);
        }
    }

    // Per-store breakdown
    const storeBreakdown = await prisma.$queryRaw`
        SELECT 
            s.name as "storeName",
            COUNT(d.id) as "totalDrugs",
            COUNT(d."canonicalId") as "withCanonical",
            COUNT(d.id) - COUNT(d."canonicalId") as "missing"
        FROM "Drug" d
        JOIN "Store" s ON d."storeId" = s.id
        GROUP BY s.name
        ORDER BY "missing" DESC
        LIMIT 10
    `;

    if (storeBreakdown.length > 0) {
        console.log('\n── Per-Store Coverage ──');
        console.table(storeBreakdown.map(s => ({
            Store: s.storeName,
            Total: Number(s.totalDrugs),
            Linked: Number(s.withCanonical),
            Missing: Number(s.missing),
            Coverage: `${(Number(s.withCanonical) / Number(s.totalDrugs) * 100).toFixed(0)}%`,
        })));
    }
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
