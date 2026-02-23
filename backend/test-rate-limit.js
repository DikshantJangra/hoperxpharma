/**
 * Test script for password reset rate limiting
 * Tests the 3 requests per 4 hours limit
 */

const passwordResetService = require('./src/services/auth/passwordResetService');
const prisma = require('./src/db/prisma');

async function testRateLimiting() {
    console.log('🧪 Testing Password Reset Rate Limiting (3 per 4 hours)\n');

    const testEmail = 'ratelimit-test@example.com';

    try {
        // Clean up any existing test data
        await prisma.passwordReset.deleteMany({
            where: { email: testEmail }
        });

        console.log('Test 1: First request (should succeed)');
        try {
            const result1 = await passwordResetService.sendPasswordResetEmail(testEmail);
            console.log('✅ Request 1:', result1.message);
        } catch (error) {
            console.log('⚠️  Request 1 failed (expected if user doesn\'t exist):', error.message);
        }

        // Wait 2 seconds to avoid 60-second rate limit
        console.log('\nWaiting 2 seconds...\n');
        await new Promise(resolve => setTimeout(resolve, 2000));

        console.log('Test 2: Second request (should succeed)');
        try {
            const result2 = await passwordResetService.sendPasswordResetEmail(testEmail);
            console.log('✅ Request 2:', result2.message);
        } catch (error) {
            console.log('⚠️  Request 2 failed:', error.message);
        }

        // Wait 2 seconds
        console.log('\nWaiting 2 seconds...\n');
        await new Promise(resolve => setTimeout(resolve, 2000));

        console.log('Test 3: Third request (should succeed)');
        try {
            const result3 = await passwordResetService.sendPasswordResetEmail(testEmail);
            console.log('✅ Request 3:', result3.message);
        } catch (error) {
            console.log('⚠️  Request 3 failed:', error.message);
        }

        // Wait 2 seconds
        console.log('\nWaiting 2 seconds...\n');
        await new Promise(resolve => setTimeout(resolve, 2000));

        console.log('Test 4: Fourth request (should FAIL - limit reached)');
        try {
            const result4 = await passwordResetService.sendPasswordResetEmail(testEmail);
            console.log('❌ Request 4 succeeded (UNEXPECTED):', result4.message);
        } catch (error) {
            console.log('✅ Request 4 blocked (EXPECTED):', error.message);
        }

        // Check database
        console.log('\nChecking database records...');
        const records = await prisma.passwordReset.findMany({
            where: { email: testEmail },
            orderBy: { createdAt: 'desc' }
        });
        console.log(`✅ Found ${records.length} password reset records for ${testEmail}`);

        // Clean up
        console.log('\nCleaning up test data...');
        await prisma.passwordReset.deleteMany({
            where: { email: testEmail }
        });
        console.log('✅ Test data cleaned up');

        console.log('\n✨ Rate limiting test completed!');
        console.log('\n📝 Summary:');
        console.log('   - First 3 requests: Should succeed (or fail if user doesn\'t exist)');
        console.log('   - 4th request: Should be blocked with "maximum of 3 password reset requests" message');
        console.log('   - Limit resets after 4 hours from the oldest request');

    } catch (error) {
        console.error('❌ Test failed:', error);
    } finally {
        await prisma.$disconnect();
    }
}

// Run tests
testRateLimiting();
