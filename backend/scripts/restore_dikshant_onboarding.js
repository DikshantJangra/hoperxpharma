const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const path = require('path');

const prisma = new PrismaClient();

async function restoreOnboarding(backupFile = null) {
    console.log(`\n🔄 Restoring onboarding data for dikshantjangra...`);

    try {
        // Load backup file
        let backupPath;
        if (backupFile) {
            backupPath = backupFile;
        } else {
            // Use latest backup
            backupPath = path.join(__dirname, 'backups', 'dikshant_onboarding_latest.json');
        }

        if (!fs.existsSync(backupPath)) {
            console.error(`❌ Backup file not found: ${backupPath}`);
            console.log(`\n💡 Run backup script first: node backup_dikshant_onboarding.js`);
            process.exit(1);
        }

        const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
        console.log(`✅ Loaded backup from: ${backupPath}`);
        console.log(`   Backed up at: ${backup.backedUpAt}`);

        const { user: userData, onboarding } = backup;

        // 1. Check if user exists
        let user = await prisma.user.findUnique({
            where: { email: userData.email }
        });

        if (user) {
            console.log(`\n⚠️  User already exists (ID: ${user.id})`);
            console.log(`   Updating user details...`);
            
            user = await prisma.user.update({
                where: { email: userData.email },
                data: {
                    firstName: userData.firstName,
                    lastName: userData.lastName,
                    phoneNumber: userData.phoneNumber,
                    isEmailVerified: userData.isEmailVerified,
                    isActive: true,
                }
            });
        } else {
            console.log(`\n✨ Creating new user...`);
            
            user = await prisma.user.create({
                data: {
                    email: userData.email,
                    firstName: userData.firstName,
                    lastName: userData.lastName,
                    phoneNumber: userData.phoneNumber,
                    passwordHash: 'oauth_user', // OAuth user
                    isEmailVerified: userData.isEmailVerified,
                    isActive: true,
                }
            });
        }

        console.log(`✅ User ready: ${user.firstName} ${user.lastName} (ID: ${user.id})`);

        // 2. Delete existing onboarding progress
        const existingProgress = await prisma.onboardingProgress.findUnique({
            where: { userId: user.id }
        });

        if (existingProgress) {
            console.log(`\n🗑️  Deleting existing onboarding progress...`);
            await prisma.onboardingProgress.delete({
                where: { userId: user.id }
            });
        }

        // 3. Create new onboarding progress
        console.log(`\n📝 Creating onboarding progress...`);
        const progress = await prisma.onboardingProgress.create({
            data: {
                userId: user.id,
                currentStep: onboarding.currentStep,
                completedSteps: onboarding.completedSteps,
                data: onboarding.data,
                isComplete: onboarding.isComplete,
            }
        });

        console.log(`✅ Onboarding progress restored (ID: ${progress.id})`);
        console.log(`\n📊 Restore Summary:`);
        console.log(`   - User: ${user.email}`);
        console.log(`   - Current Step: ${progress.currentStep}`);
        console.log(`   - Completed Steps: [${progress.completedSteps.join(', ')}]`);
        console.log(`   - Is Complete: ${progress.isComplete}`);
        
        if (progress.data) {
            const sections = Object.keys(progress.data);
            console.log(`   - Data Sections (${sections.length}): ${sections.join(', ')}`);
            
            // Show detailed info for each section
            console.log(`\n📋 Detailed Data:`);
            if (progress.data.storeIdentity) {
                console.log(`   ✓ Store Identity: ${progress.data.storeIdentity.pharmacyName || 'N/A'}`);
            }
            if (progress.data.licensing) {
                console.log(`   ✓ Licensing: DL ${progress.data.licensing.dlNumber || 'N/A'}, GST ${progress.data.licensing.gstin || 'N/A'}`);
            }
            if (progress.data.timings) {
                console.log(`   ✓ Timings: ${progress.data.timings.is24x7 ? '24x7' : `${progress.data.timings.openTime}-${progress.data.timings.closeTime}`}`);
            }
            if (progress.data.inventory) {
                console.log(`   ✓ Inventory: Threshold ${progress.data.inventory.lowStockThreshold}, GST ${progress.data.inventory.defaultGSTSlab}%`);
            }
            if (progress.data.pos) {
                console.log(`   ✓ POS: ${progress.data.pos.billingType}, UPI ${progress.data.pos.upiId || 'N/A'}`);
            }
            if (progress.data.suppliers && progress.data.suppliers.length > 0) {
                console.log(`   ✓ Suppliers: ${progress.data.suppliers.length} supplier(s)`);
            }
            if (progress.data.users && progress.data.users.length > 0) {
                console.log(`   ✓ Users: ${progress.data.users.length} user(s)`);
            }
            if (progress.data.integrations) {
                const integrations = [];
                if (progress.data.integrations.email?.connected) integrations.push('Email');
                if (progress.data.integrations.whatsapp?.connected) integrations.push('WhatsApp');
                if (progress.data.integrations.sms?.connected) integrations.push('SMS');
                if (progress.data.integrations.payment?.connected) integrations.push('Payment');
                console.log(`   ✓ Integrations: ${integrations.length > 0 ? integrations.join(', ') : 'None'}`);
            }
            if (progress.data.imports) {
                const imports = [];
                if (progress.data.imports.patients?.uploaded) imports.push(`Patients (${progress.data.imports.patients.count})`);
                if (progress.data.imports.inventory?.uploaded) imports.push(`Inventory (${progress.data.imports.inventory.count})`);
                if (progress.data.imports.suppliers?.uploaded) imports.push(`Suppliers (${progress.data.imports.suppliers.count})`);
                if (progress.data.imports.sales?.uploaded) imports.push(`Sales (${progress.data.imports.sales.count})`);
                console.log(`   ✓ Imports: ${imports.length > 0 ? imports.join(', ') : 'None'}`);
            }
        }

        console.log(`\n✨ Restore completed successfully!`);
        console.log(`\n💡 Next steps:`);
        console.log(`   1. User can now login with: ${user.email}`);
        console.log(`   2. Onboarding will resume at step ${progress.currentStep}`);
        console.log(`   3. All previous data has been restored`);

        return { user, progress };

    } catch (error) {
        console.error('\n❌ Error during restore:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Run if called directly
if (require.main === module) {
    const backupFile = process.argv[2]; // Optional: node restore_dikshant_onboarding.js path/to/backup.json
    
    restoreOnboarding(backupFile)
        .then(() => {
            process.exit(0);
        })
        .catch((error) => {
            console.error('\n💥 Restore failed:', error);
            process.exit(1);
        });
}

module.exports = { restoreOnboarding };
