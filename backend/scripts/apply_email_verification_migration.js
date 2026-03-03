/**
 * Apply Email Verification Resend Tracking Migration
 * 
 * This script adds the EmailVerificationResend table to track
 * email verification resend attempts with daily rate limiting.
 * 
 * Run with: node apply_email_verification_migration.js
 */

const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const path = require('path');

const prisma = new PrismaClient();

async function main() {
    console.log('🚀 Starting email verification migration...\n');

    try {
        // Read the migration SQL file
        const migrationPath = path.join(__dirname, 'prisma', 'migrations', 'add_email_verification_resend_tracking.sql');
        const migrationSQL = fs.readFileSync(migrationPath, 'utf8');

        console.log('📄 Migration SQL loaded');
        console.log('━'.repeat(60));
        console.log(migrationSQL);
        console.log('━'.repeat(60));
        console.log('');

        // Execute the migration
        console.log('⚙️  Executing migration...');
        await prisma.$executeRawUnsafe(migrationSQL);
        console.log('✅ Migration executed successfully!\n');

        // Verify the table was created
        console.log('🔍 Verifying table creation...');
        const result = await prisma.$queryRaw`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_name = 'EmailVerificationResend'
        `;

        if (result && result.length > 0) {
            console.log('✅ EmailVerificationResend table verified!\n');
        } else {
            console.log('⚠️  Warning: Could not verify table creation\n');
        }

        // Show table structure
        console.log('📊 Table structure:');
        const columns = await prisma.$queryRaw`
            SELECT column_name, data_type, is_nullable, column_default
            FROM information_schema.columns
            WHERE table_name = 'EmailVerificationResend'
            ORDER BY ordinal_position
        `;
        console.table(columns);

        console.log('\n✨ Migration completed successfully!');
        console.log('\n📝 Next steps:');
        console.log('   1. Update Prisma schema: npx prisma db pull');
        console.log('   2. Generate Prisma client: npx prisma generate');
        console.log('   3. Restart your backend server\n');

    } catch (error) {
        console.error('❌ Migration failed:', error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();
