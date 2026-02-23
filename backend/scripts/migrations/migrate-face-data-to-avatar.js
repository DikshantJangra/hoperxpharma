/**
 * Migration Script: Copy faceDataUrl values to UserAvatar records
 * Task: T2.3.2
 * 
 * For each User with a non-null faceDataUrl, creates a UserAvatar record
 * pointing to the same URL. Uses the URL as both `sha` and `key` since
 * faceDataUrl is a direct URL (not content-addressed).
 * 
 * Run: node scripts/migrations/migrate-face-data-to-avatar.js
 */

const crypto = require('crypto');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    console.log('=== T2.3.2: Migrate faceDataUrl → UserAvatar ===\n');

    // Note: faceDataUrl has been removed from the Prisma schema,
    // so we use raw SQL to read it from the database (column still exists in DB until migration runs)
    const usersWithFace = await prisma.$queryRaw`
        SELECT id, "faceDataUrl" 
        FROM "User" 
        WHERE "faceDataUrl" IS NOT NULL AND "faceDataUrl" != ''
    `;

    console.log(`Found ${usersWithFace.length} users with faceDataUrl.\n`);

    if (usersWithFace.length === 0) {
        console.log('Nothing to migrate. Done.');
        return;
    }

    let migrated = 0;
    let skipped = 0;
    let errors = 0;

    for (const user of usersWithFace) {
        try {
            // Check if user already has an active avatar
            const existingAvatar = await prisma.userAvatar.findFirst({
                where: { userId: user.id, isActive: true },
            });

            if (existingAvatar) {
                console.log(`  ⊘ User ${user.id} already has an active avatar — skipping.`);
                skipped++;
                continue;
            }

            // Generate a sha from the URL for the content-addressed key
            const sha = crypto.createHash('sha256').update(user.faceDataUrl).digest('hex');

            await prisma.userAvatar.create({
                data: {
                    userId: user.id,
                    sha: sha,
                    key: user.faceDataUrl, // Store original URL as key
                    version: 1,
                    isActive: true,
                },
            });
            migrated++;
        } catch (err) {
            console.error(`  ✗ Error migrating userId=${user.id}:`, err.message);
            errors++;
        }
    }

    console.log(`\n--- Results ---`);
    console.log(`  ✓ Migrated: ${migrated}`);
    console.log(`  ⊘ Skipped (already has avatar): ${skipped}`);
    console.log(`  ✗ Errors: ${errors}`);

    // Validate
    const totalAvatars = await prisma.userAvatar.count({ where: { isActive: true } });
    console.log(`\n  Total active UserAvatars: ${totalAvatars}`);
    console.log(`  Users with faceDataUrl: ${usersWithFace.length}`);
    console.log('\n✅ Migration complete.\n');
}

main()
    .catch((e) => {
        console.error('Migration failed:', e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
