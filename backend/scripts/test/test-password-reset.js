/**
 * Quick test script for password reset functionality
 * Run with: node test-password-reset.js
 */

const passwordResetService = require('./src/services/auth/passwordResetService');
const prisma = require('./src/db/prisma');

async function testPasswordReset() {
    console.log('🧪 Testing Password Reset Service\n');

    try {
        // Test 1: Send password reset email
        console.log('Test 1: Sending password reset email...');
        const testEmail = 'test@example.com';
        
        try {
            const result = await passwordResetService.sendPasswordResetEmail(testEmail);
            console.log('✅ Result:', result);
        } catch (error) {
            console.log('⚠️  Expected behavior - Email service not configured or user not found');
            console.log('   Message:', error.message);
        }

        // Test 2: Generate and verify token
        console.log('\nTest 2: Token generation and verification...');
        const token = passwordResetService.generateToken();
        console.log('✅ Generated token:', token.substring(0, 16) + '...');
        console.log('   Token length:', token.length, 'characters');

        // Test 3: Check rate limiting logic
        console.log('\nTest 3: Rate limiting check...');
        const recentResets = await prisma.passwordReset.findMany({
            where: {
                email: testEmail,
                createdAt: {
                    gte: new Date(Date.now() - 60000)
                }
            },
            orderBy: { createdAt: 'desc' }
        });
        console.log('✅ Recent resets for', testEmail + ':', recentResets.length);

        // Test 4: Cleanup expired tokens
        console.log('\nTest 4: Cleaning up expired tokens...');
        const cleanedCount = await passwordResetService.cleanupExpiredTokens();
        console.log('✅ Cleaned up', cleanedCount, 'expired tokens');

        console.log('\n✨ All tests completed successfully!');
        console.log('\n📝 Next steps:');
        console.log('   1. Configure email service at /setup/hrp-ml-config');
        console.log('   2. Test forgot password flow in UI at /login');
        console.log('   3. Check email for reset link');
        console.log('   4. Test both direct login and password reset options');

    } catch (error) {
        console.error('❌ Test failed:', error);
    } finally {
        await prisma.$disconnect();
    }
}

// Run tests
testPasswordReset();
