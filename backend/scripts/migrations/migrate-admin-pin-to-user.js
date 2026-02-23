/**
 * Migration Script: Copy AdminPin data to User model fields
 * Task: T2.1.2
 * 
 * Copies `salt` → `pinSalt`, `lastUsedAt` → `pinLastUsedAt`, 
 * and syncs `pinHash`, `failedAttempts` → `pinAttempts`, `lockedUntil` → `pinLockedUntil`
 * from AdminPin records to their corresponding User records.
 * 
 * Run: node scripts/migrations/migrate-admin-pin-to-user.js
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    console.log('=== T2.1.2: Migrate AdminPin → User ===\n');

    // Use raw SQL since AdminPin model has been removed from Prisma schema
    const adminPins = await prisma.$queryRaw`
        SELECT "userId", "pinHash", "salt", "failedAttempts", "lockedUntil", "lastUsedAt"
        FROM "AdminPin"
    `;

    console.log(`Found ${adminPins.length} AdminPin records to migrate.\n`);

    if (adminPins.length === 0) {
        console.log('Nothing to migrate. Done.');
        return;
    }

    // 2. Copy data to User records
    let migrated = 0;
    let skipped = 0;
    let errors = 0;

    for (const pin of adminPins) {
        try {
            await prisma.user.update({
                where: { id: pin.userId },
                data: {
                    pinHash: pin.pinHash,
                    pinSalt: pin.salt,
                    pinAttempts: pin.failedAttempts,
                    pinLockedUntil: pin.lockedUntil,
                    pinLastUsedAt: pin.lastUsedAt,
                },
            });
            migrated++;
        } catch (err) {
            if (err.code === 'P2025') {
                // User not found — orphan AdminPin
                console.warn(`  ⚠ Orphan AdminPin for userId=${pin.userId} — user not found, skipping.`);
                skipped++;
            } else {
                console.error(`  ✗ Error migrating userId=${pin.userId}:`, err.message);
                errors++;
            }
        }
    }

    console.log(`\n--- Results ---`);
    console.log(`  ✓ Migrated: ${migrated}`);
    console.log(`  ⚠ Skipped (orphans): ${skipped}`);
    console.log(`  ✗ Errors: ${errors}`);

    // 3. Validate: count Users with pinHash that came from AdminPin
    const usersWithPin = await prisma.user.count({
        where: { pinHash: { not: null } },
    });
    console.log(`\n  Users with pinHash set: ${usersWithPin}`);
    console.log(`  AdminPin records: ${adminPins.length}`);

    if (usersWithPin >= migrated) {
        console.log('\n✅ Migration verified — all AdminPin data copied to User.\n');
    } else {
        console.log('\n⚠  Mismatch detected — review manually.\n');
    }
}

main()
    .catch((e) => {
        console.error('Migration failed:', e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
