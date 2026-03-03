const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function checkSubscriptionAndFeatures() {
    const email = 'globalhopebiotech@gmail.com';
    
    console.log(`\n🔍 Checking Subscription & Features for: ${email}\n`);
    
    try {
        // Find user with store and subscription
        const user = await prisma.user.findUnique({
            where: { email },
            include: {
                storeUsers: {
                    include: {
                        store: {
                            include: {
                                subscription: {
                                    include: {
                                        plan: true
                                    }
                                }
                            }
                        }
                    }
                }
            }
        });

        if (!user) {
            console.log('❌ User NOT FOUND');
            return;
        }

        console.log('✅ User Found:');
        console.log(`   Email: ${user.email}`);
        console.log(`   Name: ${user.firstName} ${user.lastName}\n`);

        // Check each store
        if (user.storeUsers.length === 0) {
            console.log('❌ NO STORES ASSIGNED!\n');
            return;
        }

        user.storeUsers.forEach((su, i) => {
            const store = su.store;
            console.log(`\n🏪 Store ${i + 1}: ${store.name}`);
            console.log(`   Store ID: ${store.id}`);
            console.log(`   Primary: ${su.isPrimary}`);
            console.log(`   Business Type: ${store.businessType || 'NOT SET'}`);
            console.log(`   Feature Overrides: ${store.featureOverrides ? 'YES' : 'NO'}`);

            if (store.subscription) {
                const sub = store.subscription;
                console.log(`\n   📋 Subscription:`);
                console.log(`      Status: ${sub.status}`);
                console.log(`      Plan: ${sub.plan?.name || 'NO PLAN'}`);
                console.log(`      Billing Cycle: ${sub.billingCycle}`);
                console.log(`      Trial Ends: ${sub.trialEndsAt ? sub.trialEndsAt.toLocaleString() : 'N/A'}`);
                console.log(`      Period Start: ${sub.currentPeriodStart.toLocaleString()}`);
                console.log(`      Period End: ${sub.currentPeriodEnd.toLocaleString()}`);
                console.log(`      Active Verticals: ${JSON.stringify(sub.activeVerticals)}`);
                console.log(`      Combo Bundle: ${sub.comboBundle || 'NONE'}`);
                console.log(`      Monthly Amount: ${sub.monthlyAmount || 0}`);
                console.log(`      Auto Renew: ${sub.autoRenew}`);
                console.log(`      Welcome Shown: ${sub.welcomeShown}`);

                // Check if trial is active
                const now = new Date();
                const isTrialActive = sub.status === 'TRIAL' && sub.trialEndsAt && sub.trialEndsAt > now;
                const isPeriodActive = sub.currentPeriodEnd > now;
                
                console.log(`\n   ⏰ Status Check:`);
                console.log(`      Trial Active: ${isTrialActive ? '✅ YES' : '❌ NO'}`);
                console.log(`      Period Active: ${isPeriodActive ? '✅ YES' : '❌ NO'}`);
                
                if (sub.status === 'TRIAL' && sub.trialEndsAt) {
                    const daysLeft = Math.ceil((sub.trialEndsAt - now) / (1000 * 60 * 60 * 24));
                    console.log(`      Days Left: ${daysLeft} days`);
                }
            } else {
                console.log(`\n   ❌ NO SUBSCRIPTION FOUND!`);
            }
        });

        // Compare with another user
        console.log(`\n\n🔄 Comparing with other users...\n`);
        
        const allUsers = await prisma.user.findMany({
            where: {
                storeUsers: {
                    some: {}
                }
            },
            include: {
                storeUsers: {
                    include: {
                        store: {
                            include: {
                                subscription: true
                            }
                        }
                    }
                }
            },
            take: 5
        });

        allUsers.forEach(u => {
            console.log(`👤 ${u.email}`);
            u.storeUsers.forEach(su => {
                const sub = su.store.subscription;
                console.log(`   Store: ${su.store.name}`);
                console.log(`   Subscription: ${sub ? sub.status : 'NONE'}`);
                console.log(`   Verticals: ${sub ? JSON.stringify(sub.activeVerticals) : '[]'}`);
            });
            console.log('');
        });

    } catch (error) {
        console.error('❌ Error:', error.message);
        console.error(error);
    } finally {
        await prisma.$disconnect();
    }
}

checkSubscriptionAndFeatures();
