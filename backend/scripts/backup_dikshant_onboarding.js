const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const path = require('path');

const prisma = new PrismaClient();

async function backupOnboarding() {
    const email = 'dikshantjangra1@gmail.com';
    console.log(`\n📦 Backing up onboarding data for ${email}...`);

    try {
        // Find user
        const user = await prisma.user.findUnique({
            where: { email },
            select: {
                id: true,
                email: true,
                phoneNumber: true,
                firstName: true,
                lastName: true,
                isEmailVerified: true,
                createdAt: true,
            }
        });

        if (!user) {
            console.error(`❌ User not found: ${email}`);
            process.exit(1);
        }

        console.log(`✅ Found user: ${user.firstName} ${user.lastName} (ID: ${user.id})`);

        // Get onboarding progress
        const progress = await prisma.onboardingProgress.findUnique({
            where: { userId: user.id }
        });

        if (!progress) {
            console.error(`❌ No onboarding progress found for user`);
            process.exit(1);
        }

        console.log(`✅ Found onboarding progress (Step ${progress.currentStep}/10)`);
        console.log(`   Completed steps: [${progress.completedSteps.join(', ')}]`);

        // Create backup object
        const backup = {
            user: {
                email: user.email,
                phoneNumber: user.phoneNumber,
                firstName: user.firstName,
                lastName: user.lastName,
                isEmailVerified: user.isEmailVerified,
            },
            onboarding: {
                currentStep: progress.currentStep,
                completedSteps: progress.completedSteps,
                data: progress.data,
                isComplete: progress.isComplete,
            },
            backedUpAt: new Date().toISOString(),
        };

        // Save to file
        const backupDir = path.join(__dirname, 'backups');
        if (!fs.existsSync(backupDir)) {
            fs.mkdirSync(backupDir, { recursive: true });
        }

        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const filename = `dikshant_onboarding_backup_${timestamp}.json`;
        const filepath = path.join(backupDir, filename);

        fs.writeFileSync(filepath, JSON.stringify(backup, null, 2));

        console.log(`\n✅ Backup saved to: ${filepath}`);
        console.log(`\n📊 Backup Summary:`);
        console.log(`   - Current Step: ${backup.onboarding.currentStep}`);
        console.log(`   - Completed Steps: ${backup.onboarding.completedSteps.length}`);
        console.log(`   - Data Sections: ${Object.keys(backup.onboarding.data).join(', ')}`);

        // Also create the latest backup (overwrite)
        const latestPath = path.join(backupDir, 'dikshant_onboarding_latest.json');
        fs.writeFileSync(latestPath, JSON.stringify(backup, null, 2));
        console.log(`   - Latest backup: ${latestPath}`);

        return backup;

    } catch (error) {
        console.error('\n❌ Error during backup:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Run if called directly
if (require.main === module) {
    backupOnboarding()
        .then(() => {
            console.log('\n✨ Backup completed successfully!');
            process.exit(0);
        })
        .catch((error) => {
            console.error('\n💥 Backup failed:', error);
            process.exit(1);
        });
}

module.exports = { backupOnboarding };
