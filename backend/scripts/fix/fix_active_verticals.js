const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function fixActiveVerticals() {
    console.log('\n🔧 Fixing Active Verticals for Trial Subscriptions\n');
    
    try {
        // Default verticals for trial (all features)
        const defaultVerticals = [
            'retail_pharmacy',
            'inventory',
            'billing',
            'pos',
            'finance',
            'prescriptions',
            'patients',
            'suppliers',
            'reports',
            'gst',
            'whatsapp'
        ];

        // Find all TRIAL subscriptions with empty verticals
        const subscriptions = await prisma.subscription.findMany({
            where: {
                status: 'TRIAL',
                activeVerticals: {
                    isEmpty: true
                }
            },
            include: {
                store: {
                    select: {
                        name: true,
                        businessType: true
                    }
                }
            }
        });

        console.log(`Found ${subscriptions.length} trial subscriptions with empty verticals\n`);

        for (const sub of subscriptions) {
            console.log(`🏪 Store: ${sub.store.name}`);
            console.log(`   Business Type: ${sub.store.businessType || 'NOT SET'}`);
            console.log(`   Current Verticals: ${JSON.stringify(sub.activeVerticals)}`);
            console.log(`   → Updating to: ${JSON.stringify(defaultVerticals)}`);

            await prisma.subscription.update({
                where: { id: sub.id },
                data: {
                    activeVerticals: defaultVerticals
                }
            });

            console.log(`   ✅ Updated\n`);
        }

        // Verify globalhopebiotech user
        console.log('\n✅ Verification for globalhopebiotech@gmail.com:\n');
        
        const user = await prisma.user.findUnique({
            where: { email: 'globalhopebiotech@gmail.com' },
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
            }
        });

        if (user && user.storeUsers.length > 0) {
            const sub = user.storeUsers[0].store.subscription;
            if (sub) {
                console.log(`   Status: ${sub.status}`);
                console.log(`   Active Verticals: ${JSON.stringify(sub.activeVerticals)}`);
                console.log(`   Trial Ends: ${sub.trialEndsAt?.toLocaleString()}`);
            }
        }

        console.log('\n✅ All trial subscriptions fixed!');

    } catch (error) {
        console.error('❌ Error:', error.message);
        console.error(error);
    } finally {
        await prisma.$disconnect();
    }
}

fixActiveVerticals();
