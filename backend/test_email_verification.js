/**
 * Test Script for Email Verification Resend Feature
 * 
 * This script tests the email verification resend functionality
 * Run with: node test_email_verification.js <email>
 */

const emailVerificationService = require('./src/services/auth/emailVerificationService');
const prisma = require('./src/db/prisma');

async function testEmailVerification(email) {
    console.log('🧪 Testing Email Verification Resend Feature');
    console.log('━'.repeat(60));
    console.log(`📧 Email: ${email}\n`);

    try {
        // Test 1: Check eligibility
        console.log('Test 1: Check Resend Eligibility');
        console.log('─'.repeat(60));
        const eligibility = await emailVerificationService.checkResendEligibility(email);
        console.log('✅ Eligibility check passed');
        console.log(`   Can Resend: ${eligibility.canResend}`);
        console.log(`   Attempts Left: ${eligibility.attemptsLeft}`);
        console.log(`   Reset Time: ${eligibility.resetTime}`);
        console.log('');

        // Test 2: Check if user exists
        console.log('Test 2: Check User Existence');
        console.log('─'.repeat(60));
        const user = await prisma.user.findUnique({
            where: { email: email.toLowerCase().trim() },
            select: { 
                id: true, 
                email: true, 
                isEmailVerified: true,
                firstName: true 
            }
        });

        if (!user) {
            console.log('⚠️  User not found - will fail on resend');
        } else {
            console.log('✅ User found');
            console.log(`   Name: ${user.firstName}`);
            console.log(`   Email Verified: ${user.isEmailVerified}`);
        }
        console.log('');

        // Test 3: Attempt resend (only if user exists and not verified)
        if (user && !user.isEmailVerified && eligibility.canResend) {
            console.log('Test 3: Attempt Resend');
            console.log('─'.repeat(60));
            console.log('⚠️  This will send an actual email and count as an attempt!');
            console.log('Press Ctrl+C to cancel, or wait 5 seconds to continue...');
            
            await new Promise(resolve => setTimeout(resolve, 5000));
            
            const result = await emailVerificationService.resendVerificationEmail(email);
            console.log('✅ Resend successful');
            console.log(`   Attempts Left: ${result.attemptsLeft}`);
            console.log('');
        } else {
            console.log('Test 3: Skipped (user verified or no attempts left)');
            console.log('');
        }

        // Test 4: Check current day's attempts
        console.log('Test 4: Check Today\'s Attempts');
        console.log('─'.repeat(60));
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        const resendRecord = await prisma.emailVerificationResend.findUnique({
            where: {
                email_attemptDate: {
                    email: email.toLowerCase().trim(),
                    attemptDate: today
                }
            }
        });

        if (resendRecord) {
            console.log('✅ Resend record found');
            console.log(`   Attempt Count: ${resendRecord.attemptCount}`);
            console.log(`   Last Attempt: ${resendRecord.lastAttemptAt}`);
        } else {
            console.log('ℹ️  No attempts today');
        }
        console.log('');

        // Summary
        console.log('━'.repeat(60));
        console.log('✨ Test Summary');
        console.log('━'.repeat(60));
        console.log(`User Exists: ${user ? '✅' : '❌'}`);
        console.log(`Email Verified: ${user?.isEmailVerified ? '✅' : '❌'}`);
        console.log(`Can Resend: ${eligibility.canResend ? '✅' : '❌'}`);
        console.log(`Attempts Left: ${eligibility.attemptsLeft}/3`);
        console.log('━'.repeat(60));

    } catch (error) {
        console.error('❌ Test failed:', error.message);
        console.error('Stack:', error.stack);
    } finally {
        await prisma.$disconnect();
    }
}

// Get email from command line
const email = process.argv[2];

if (!email) {
    console.error('❌ Usage: node test_email_verification.js <email>');
    process.exit(1);
}

// Validate email format
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
if (!emailRegex.test(email)) {
    console.error('❌ Invalid email format');
    process.exit(1);
}

testEmailVerification(email);
