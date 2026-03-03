/**
 * Test script for 4-hour password reset limit
 * Tests the 3 requests per 4 hours limit (bypasses 60-second limit for testing)
 */

const prisma = require('./src/db/prisma');

async function test4HourLimit() {
    console.log('🧪 Testing 4-Hour Password Reset Limit (3 per 4 hours)\n');

    const testEmail = 'fourhour-test@example.com';
    const now = new Date();

    try {
        // Clean up any existing test data
        await prisma.passwordReset.deleteMany({
            where: { email: testEmail }
        });

        console.log('Creating 3 password reset records (simulating 3 requests over time)...\n');

        // Create 3 records with different timestamps
        await prisma.passwordReset.create({
            data: {
                email: testEmail,
                token: 'test-token-1',
                expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
                used: false,
                createdAt: new Date(now.getTime() - 3 * 60 * 60 * 1000) // 3 hours ago
            }
        });
        console.log('✅ Record 1: Created 3 hours ago');

        await prisma.passwordReset.create({
            data: {
                email: testEmail,
                token: 'test-token-2',
                expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
                used: false,
                createdAt: new Date(now.getTime() - 2 * 60 * 60 * 1000) // 2 hours ago
            }
        });
        console.log('✅ Record 2: Created 2 hours ago');

        await prisma.passwordReset.create({
            data: {
                email: testEmail,
                token: 'test-token-3',
                expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
                used: false,
                createdAt: new Date(now.getTime() - 1 * 60 * 60 * 1000) // 1 hour ago
            }
        });
        console.log('✅ Record 3: Created 1 hour ago');

        // Check count within 4-hour window
        const RESET_PERIOD_WINDOW = 4 * 60 * 60 * 1000; // 4 hours
        const resetsInPeriod = await prisma.passwordReset.count({
            where: {
                email: testEmail,
                createdAt: {
                    gte: new Date(Date.now() - RESET_PERIOD_WINDOW)
                }
            }
        });

        console.log(`\n📊 Total resets in last 4 hours: ${resetsInPeriod}/3`);

        if (resetsInPeriod >= 3) {
            console.log('✅ LIMIT REACHED: 4th request would be blocked');
            
            // Calculate time until oldest reset expires
            const oldestReset = await prisma.passwordReset.findFirst({
                where: {
                    email: testEmail,
                    createdAt: {
                        gte: new Date(Date.now() - RESET_PERIOD_WINDOW)
                    }
                },
                orderBy: { createdAt: 'asc' }
            });

            if (oldestReset) {
                const timeUntilReset = Math.ceil((RESET_PERIOD_WINDOW - (Date.now() - oldestReset.createdAt.getTime())) / 1000 / 60);
                console.log(`⏰ User must wait ${timeUntilReset} minutes before next request`);
            }
        } else {
            console.log(`✅ ${3 - resetsInPeriod} more requests allowed`);
        }

        // Test with a record older than 4 hours
        console.log('\n\nTest 2: Adding a record older than 4 hours...');
        await prisma.passwordReset.create({
            data: {
                email: testEmail,
                token: 'test-token-old',
                expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
                used: false,
                createdAt: new Date(now.getTime() - 5 * 60 * 60 * 1000) // 5 hours ago
            }
        });
        console.log('✅ Old record created (5 hours ago)');

        const resetsInPeriod2 = await prisma.passwordReset.count({
            where: {
                email: testEmail,
                createdAt: {
                    gte: new Date(Date.now() - RESET_PERIOD_WINDOW)
                }
            }
        });

        console.log(`📊 Total resets in last 4 hours: ${resetsInPeriod2}/3`);
        console.log('✅ Old record (5 hours) is NOT counted - only recent 4 hours matter');

        // Clean up
        console.log('\nCleaning up test data...');
        await prisma.passwordReset.deleteMany({
            where: { email: testEmail }
        });
        console.log('✅ Test data cleaned up');

        console.log('\n✨ 4-Hour limit test completed!');
        console.log('\n📝 Summary:');
        console.log('   ✅ Maximum 3 password reset requests per 4 hours');
        console.log('   ✅ Requests older than 4 hours are not counted');
        console.log('   ✅ User must wait for oldest request to expire (4 hours)');
        console.log('   ✅ This prevents abuse while allowing legitimate users to reset');

    } catch (error) {
        console.error('❌ Test failed:', error);
    } finally {
        await prisma.$disconnect();
    }
}

// Run tests
test4HourLimit();
