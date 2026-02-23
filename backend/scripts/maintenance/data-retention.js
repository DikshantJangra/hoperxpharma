/**
 * Data Retention Script
 * 
 * Purges stale data from high-volume logging tables per retention policies.
 * Supports dry-run mode (default) to preview deletions before executing.
 *
 * Usage:
 *   DRY_RUN=true  node scripts/maintenance/data-retention.js   (default — count only)
 *   DRY_RUN=false node scripts/maintenance/data-retention.js   (actually delete)
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const DRY_RUN = process.env.DRY_RUN !== 'false';

// ── Retention policies ───────────────────────────────────────────────
const POLICIES = [
    {
        name: 'SMSMessageLog',
        table: 'SMSMessageLog',
        dateColumn: 'sentAt',
        retentionDays: 90,
        description: 'SMS delivery logs — 90 day retention',
    },
    {
        name: 'ScanAudit (non-anomaly)',
        table: 'ScanAudit',
        dateColumn: 'scannedAt',
        retentionDays: 30,
        extraWhere: `AND "severity" != 'ANOMALY'`,
        description: 'Scan audit logs — 30 days, keep anomalies',
    },
    {
        name: 'APIRequest',
        table: 'APIRequest',
        dateColumn: 'createdAt',
        retentionDays: 30,
        description: 'API request logs — 30 day retention',
    },
    {
        name: 'AccessLog',
        table: 'AccessLog',
        dateColumn: 'createdAt',
        retentionDays: 90,
        description: 'Login/access logs — 90 day hot retention',
    },
    {
        name: 'BackupSnapshot (completed)',
        table: 'BackupSnapshot',
        dateColumn: 'createdAt',
        retentionDays: 90,
        extraWhere: `AND "status" = 'COMPLETED'`,
        description: 'Completed backup snapshots — 90 day retention',
    },
    {
        name: 'PatientAdherence (resolved)',
        table: 'PatientAdherence',
        dateColumn: 'reportedAt',
        retentionDays: 730, // ~2 years
        extraWhere: `AND "status" = 'RESOLVED'`,
        description: 'Resolved adherence entries — 2 year retention',
    },
];

// ── Execute ──────────────────────────────────────────────────────────
async function runRetention() {
    console.log(`\n╔══════════════════════════════════════════════╗`);
    console.log(`║   DATA RETENTION ${DRY_RUN ? '(DRY RUN)' : '⚠️  LIVE DELETE'}            ║`);
    console.log(`╚══════════════════════════════════════════════╝\n`);

    const results = [];

    for (const policy of POLICIES) {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - policy.retentionDays);
        const cutoffISO = cutoffDate.toISOString();

        const whereClause = `"${policy.dateColumn}" < '${cutoffISO}' ${policy.extraWhere || ''}`;

        try {
            // Count rows to delete
            const countResult = await prisma.$queryRawUnsafe(
                `SELECT COUNT(*) as count FROM "${policy.table}" WHERE ${whereClause}`
            );
            const count = Number(countResult[0]?.count || 0);

            if (count === 0) {
                console.log(`  ✓ ${policy.name}: 0 rows to purge`);
                results.push({ name: policy.name, count: 0, status: 'skip' });
                continue;
            }

            if (DRY_RUN) {
                console.log(`  🔍 ${policy.name}: ${count} rows would be deleted (cutoff: ${cutoffISO.split('T')[0]})`);
                results.push({ name: policy.name, count, status: 'dry-run' });
            } else {
                const deleted = await prisma.$executeRawUnsafe(
                    `DELETE FROM "${policy.table}" WHERE ${whereClause}`
                );
                console.log(`  🗑️  ${policy.name}: ${deleted} rows deleted`);
                results.push({ name: policy.name, count: deleted, status: 'deleted' });
            }
        } catch (error) {
            console.error(`  ❌ ${policy.name}: ${error.message}`);
            results.push({ name: policy.name, count: 0, status: 'error', error: error.message });
        }
    }

    // Summary
    console.log('\n── Summary ─────────────────────────────────');
    console.table(results.map(r => ({
        Table: r.name,
        Rows: r.count,
        Status: r.status,
    })));

    return results;
}

runRetention()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
