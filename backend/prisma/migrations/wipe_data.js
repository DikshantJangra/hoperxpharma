// Wipe all data EXCEPT MedicineMaster + Salt ecosystem
// Preserved: medicine_master, Salt, medicine_salt_link, medicine_version, 
//            medicine_image, pending_medicine, HsnCode, id_mapping, store_overlay
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

const PRESERVE = new Set([
    'medicine_master',
    'Salt',
    'medicine_salt_link',
    'medicine_version',
    'medicine_image',
    'pending_medicine',
    'HsnCode',
    'id_mapping',
    'store_overlay',
    'SubscriptionPlan',  // keep plan definitions
    'ExpenseCategory',   // keep category definitions
    'BusinessTypeConfig', // keep config definitions
    'TaxSlab',           // keep tax definitions
    'TaxRate',           // keep tax rates
    'Permission',        // keep permission definitions
    'Role',              // keep role definitions
]);

async function wipe() {
    const tables = await p.$queryRawUnsafe(`
    SELECT tablename FROM pg_tables 
    WHERE schemaname = 'public' 
    AND tablename NOT LIKE '_prisma_%'
    ORDER BY tablename
  `);

    const toTruncate = tables
        .map(t => t.tablename)
        .filter(t => !PRESERVE.has(t));

    console.log(`Preserving ${PRESERVE.size} tables, truncating ${toTruncate.length} tables\n`);
    console.log('Preserved:', [...PRESERVE].join(', '));
    console.log('');

    // TRUNCATE CASCADE handles FK ordering automatically
    const tableList = toTruncate.map(t => `"${t}"`).join(', ');
    console.log(`TRUNCATE ${toTruncate.length} tables...`);

    await p.$executeRawUnsafe(`TRUNCATE TABLE ${tableList} CASCADE`);

    console.log('✅ Done!\n');

    // Verify preserved tables still have data
    for (const t of PRESERVE) {
        try {
            const [r] = await p.$queryRawUnsafe(`SELECT COUNT(*)::int AS c FROM "${t}"`);
            console.log(`  ${t}: ${r.c} rows preserved`);
        } catch (e) {
            console.log(`  ${t}: (table not found, skipping)`);
        }
    }

    await p.$disconnect();
}

wipe().catch(e => { console.error(e); process.exit(1); });
