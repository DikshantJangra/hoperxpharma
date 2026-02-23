#!/usr/bin/env node

/**
 * Master script for managing dikshantjangra's onboarding data
 * 
 * Usage:
 *   node manage_dikshant_onboarding.js backup          - Backup current data
 *   node manage_dikshant_onboarding.js restore         - Restore from latest backup
 *   node manage_dikshant_onboarding.js restore <file>  - Restore from specific backup
 *   node manage_dikshant_onboarding.js full-cycle      - Backup, delete, and restore (test cycle)
 */

const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const path = require('path');

const prisma = new PrismaClient();

const EMAIL = 'dikshantjangra1@gmail.com';
const BACKUP_DIR = path.join(__dirname, 'backups');

// Ensure backup directory exists
if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

async function backup() {
    console.log(`\n📦 BACKUP: Starting backup for ${EMAIL}...`);

    const user = await prisma.user.findUnique({
        where: { email: EMAIL },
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
        throw new Error(`User not found: ${EMAIL}`);
    }

    console.log(`✅ Found user: ${user.firstName} ${user.lastName} (ID: ${user.id})`);

    const progress = await prisma.onboardingProgress.findUnique({
        where: { userId: user.id }
    });

    if (!progress) {
        throw new Error(`No onboarding progress found for user`);
    }

    console.log(`✅ Found onboarding progress (Step ${progress.currentStep}/10)`);

    const backupData = {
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

    // Save timestamped backup
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0];
    const filename = `dikshant_onboarding_${timestamp}.json`;
    const filepath = path.join(BACKUP_DIR, filename);
    fs.writeFileSync(filepath, JSON.stringify(backupData, null, 2));

    // Save latest backup
    const latestPath = path.join(BACKUP_DIR, 'dikshant_onboarding_latest.json');
    fs.writeFileSync(latestPath, JSON.stringify(backupData, null, 2));

    console.log(`\n✅ Backup saved:`);
    console.log(`   - Timestamped: ${filepath}`);
    console.log(`   - Latest: ${latestPath}`);
    console.log(`\n📊 Summary: Step ${backupData.onboarding.currentStep}, ${backupData.onboarding.completedSteps.length} completed steps`);

    return backupData;
}

async function restore(backupFile = null) {
    console.log(`\n🔄 RESTORE: Starting restore for ${EMAIL}...`);

    const backupPath = backupFile || path.join(BACKUP_DIR, 'dikshant_onboarding_latest.json');

    if (!fs.existsSync(backupPath)) {
        throw new Error(`Backup file not found: ${backupPath}`);
    }

    const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
    console.log(`✅ Loaded backup from: ${backupPath}`);

    const { user: userData, onboarding } = backup;

    // Upsert user
    const user = await prisma.user.upsert({
        where: { email: userData.email },
        update: {
            firstName: userData.firstName,
            lastName: userData.lastName,
            phoneNumber: userData.phoneNumber,
            isEmailVerified: userData.isEmailVerified,
            isActive: true,
        },
        create: {
            email: userData.email,
            firstName: userData.firstName,
            lastName: userData.lastName,
            phoneNumber: userData.phoneNumber,
            passwordHash: 'oauth_user',
            isEmailVerified: userData.isEmailVerified,
            isActive: true,
        }
    });

    console.log(`✅ User ready: ${user.firstName} ${user.lastName} (ID: ${user.id})`);

    // Delete and recreate onboarding progress
    await prisma.onboardingProgress.deleteMany({
        where: { userId: user.id }
    });

    const progress = await prisma.onboardingProgress.create({
        data: {
            userId: user.id,
            currentStep: onboarding.currentStep,
            completedSteps: onboarding.completedSteps,
            data: onboarding.data,
            isComplete: onboarding.isComplete,
        }
    });

    console.log(`✅ Onboarding progress restored`);
    console.log(`\n📊 Summary:`);
    console.log(`   - Current Step: ${progress.currentStep}`);
    console.log(`   - Completed: [${progress.completedSteps.join(', ')}]`);
    console.log(`   - Data sections: ${Object.keys(progress.data).join(', ')}`);

    return { user, progress };
}

async function deleteUser() {
    console.log(`\n🗑️  DELETE: Removing user ${EMAIL}...`);

    const user = await prisma.user.findUnique({
        where: { email: EMAIL },
        include: { storeUsers: true }
    });

    if (!user) {
        console.log(`⚠️  User not found, nothing to delete`);
        return null;
    }

    console.log(`Found user: ${user.firstName} ${user.lastName} (ID: ${user.id})`);
    console.log(`Associated stores: ${user.storeUsers.length}`);

    // Delete all user-related data in correct order
    console.log(`Deleting user data...`);
    
    // Delete onboarding progress
    await prisma.onboardingProgress.deleteMany({
        where: { userId: user.id }
    });
    
    // Delete access logs
    await prisma.accessLog.deleteMany({
        where: { userId: user.id }
    });
    
    // Delete audit logs
    await prisma.auditLog.deleteMany({
        where: { userId: user.id }
    });
    
    // Delete attendance logs
    await prisma.attendanceLog.deleteMany({
        where: { userId: user.id }
    });
    
    // Delete performance metrics
    await prisma.performanceMetric.deleteMany({
        where: { userId: user.id }
    });
    
    // Delete staff documents
    await prisma.staffDocument.deleteMany({
        where: { userId: user.id }
    });
    
    // Delete user role assignments
    await prisma.userRoleAssignment.deleteMany({
        where: { userId: user.id }
    });
    
    // Delete store user associations
    await prisma.storeUser.deleteMany({
        where: { userId: user.id }
    });
    
    // Delete admin pin
    await prisma.adminPin.deleteMany({
        where: { userId: user.id }
    });
    
    // Finally delete user
    await prisma.user.delete({
        where: { email: EMAIL }
    });

    console.log(`✅ User and all related data deleted`);
    return user;
}

async function fullCycle() {
    console.log(`\n🔄 FULL CYCLE: Backup → Delete → Restore\n`);
    console.log(`${'='.repeat(60)}`);

    // Step 1: Backup
    console.log(`\n[1/3] BACKUP PHASE`);
    console.log(`${'='.repeat(60)}`);
    const backupData = await backup();

    // Step 2: Delete
    console.log(`\n[2/3] DELETE PHASE`);
    console.log(`${'='.repeat(60)}`);
    await deleteUser();

    // Wait a moment
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Step 3: Restore
    console.log(`\n[3/3] RESTORE PHASE`);
    console.log(`${'='.repeat(60)}`);
    const restored = await restore();

    console.log(`\n${'='.repeat(60)}`);
    console.log(`✨ FULL CYCLE COMPLETED SUCCESSFULLY!`);
    console.log(`${'='.repeat(60)}`);
    console.log(`\n✅ User has been backed up, deleted, and restored`);
    console.log(`✅ All ${restored.progress.completedSteps.length} onboarding steps preserved`);
    console.log(`✅ Ready to continue from step ${restored.progress.currentStep}`);

    return restored;
}

async function listBackups() {
    console.log(`\n📁 Available backups in ${BACKUP_DIR}:\n`);

    if (!fs.existsSync(BACKUP_DIR)) {
        console.log(`   No backups found (directory doesn't exist)`);
        return;
    }

    const files = fs.readdirSync(BACKUP_DIR)
        .filter(f => f.endsWith('.json'))
        .sort()
        .reverse();

    if (files.length === 0) {
        console.log(`   No backup files found`);
        return;
    }

    files.forEach((file, idx) => {
        const filepath = path.join(BACKUP_DIR, file);
        const stats = fs.statSync(filepath);
        const size = (stats.size / 1024).toFixed(2);
        console.log(`   ${idx + 1}. ${file} (${size} KB) - ${stats.mtime.toLocaleString()}`);
    });

    console.log();
}

async function main() {
    const command = process.argv[2];
    const arg = process.argv[3];

    try {
        switch (command) {
            case 'backup':
                await backup();
                break;

            case 'restore':
                await restore(arg);
                break;

            case 'delete':
                await deleteUser();
                break;

            case 'full-cycle':
            case 'test':
                await fullCycle();
                break;

            case 'list':
                await listBackups();
                break;

            default:
                console.log(`
🔧 Dikshant Onboarding Manager
${'='.repeat(60)}

Usage:
  node manage_dikshant_onboarding.js <command> [options]

Commands:
  backup              Backup current onboarding data
  restore [file]      Restore from latest (or specified) backup
  delete              Delete user and onboarding data
  full-cycle          Backup → Delete → Restore (test cycle)
  list                List all available backups

Examples:
  node manage_dikshant_onboarding.js backup
  node manage_dikshant_onboarding.js restore
  node manage_dikshant_onboarding.js restore backups/dikshant_onboarding_2024-01-15.json
  node manage_dikshant_onboarding.js full-cycle
  node manage_dikshant_onboarding.js list

User: ${EMAIL}
                `);
                process.exit(0);
        }

        console.log(`\n✨ Done!\n`);
        process.exit(0);

    } catch (error) {
        console.error(`\n❌ Error:`, error.message);
        console.error(error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

// Run
if (require.main === module) {
    main();
}

module.exports = { backup, restore, deleteUser, fullCycle };
