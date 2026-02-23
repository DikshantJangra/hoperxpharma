/**
 * Migration: Copy User HR fields → EmployeeProfile
 * 
 * Run AFTER the EmployeeProfile table is created via Prisma migration.
 * 
 * Usage: node scripts/migrations/migrate-employee-profile.js
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    console.log('=== Migrating User HR data → EmployeeProfile ===\n');

    // Find all users with any HR data set
    const usersWithHRData = await prisma.$queryRaw`
        SELECT id, "hourlyRate", "monthlyRate", "joiningDate",
               "employeeId", "emergencyContactName", "emergencyContactPhone",
               "signatureUrl"
        FROM "User"
        WHERE "hourlyRate" IS NOT NULL
           OR "monthlyRate" IS NOT NULL
           OR "joiningDate" IS NOT NULL
           OR "employeeId" IS NOT NULL
           OR "emergencyContactName" IS NOT NULL
           OR "emergencyContactPhone" IS NOT NULL
           OR "signatureUrl" IS NOT NULL
    `;

    console.log(`Found ${usersWithHRData.length} users with HR data`);

    let created = 0;
    let skipped = 0;

    for (const user of usersWithHRData) {
        // Check if EmployeeProfile already exists for this user
        const existing = await prisma.employeeProfile.findUnique({
            where: { userId: user.id }
        });

        if (existing) {
            console.log(`  SKIP: ${user.id} — EmployeeProfile already exists`);
            skipped++;
            continue;
        }

        await prisma.employeeProfile.create({
            data: {
                userId: user.id,
                hourlyRate: user.hourlyRate,
                monthlyRate: user.monthlyRate,
                joiningDate: user.joiningDate,
                employeeCode: user.employeeId,
                emergencyContactName: user.emergencyContactName,
                emergencyContactPhone: user.emergencyContactPhone,
                signatureUrl: user.signatureUrl,
            }
        });

        console.log(`  OK: ${user.id}`);
        created++;
    }

    console.log(`\n=== Done: ${created} created, ${skipped} skipped ===`);
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
