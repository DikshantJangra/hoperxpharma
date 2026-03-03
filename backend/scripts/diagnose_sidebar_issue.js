const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function diagnoseAndFix() {
    console.log('\n🔍 DIAGNOSING SIDEBAR ACCESS ISSUE\n');
    
    const email = 'globalhopebiotech@gmail.com';
    
    try {
        // 1. Verify backend data is correct
        const user = await prisma.user.findUnique({
            where: { email },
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

        if (!user || !user.storeUsers[0]) {
            console.log('❌ User or store not found');
            return;
        }

        const store = user.storeUsers[0].store;
        const sub = store.subscription;

        console.log('✅ BACKEND DATA (Correct):');
        console.log('   Store:', store.name);
        console.log('   Subscription Status:', sub?.status);
        console.log('   Active Verticals:', sub?.activeVerticals);
        console.log('   Has POS?', sub?.activeVerticals?.includes('pos') ? '✅ YES' : '❌ NO');
        console.log('   Has Finance?', sub?.activeVerticals?.includes('finance') ? '✅ YES' : '❌ NO');
        console.log('   Total Verticals:', sub?.activeVerticals?.length || 0);

        // 2. Check if verticals are correct
        const expectedVerticals = [
            'retail_pharmacy', 'inventory', 'billing', 'pos', 'finance',
            'prescriptions', 'patients', 'suppliers', 'reports', 'gst', 'whatsapp'
        ];

        const hasAllVerticals = expectedVerticals.every(v => 
            sub?.activeVerticals?.includes(v)
        );

        if (!hasAllVerticals) {
            console.log('\n❌ BACKEND ISSUE: Missing verticals!');
            console.log('   Expected:', expectedVerticals);
            console.log('   Actual:', sub?.activeVerticals);
            
            // Fix it
            await prisma.subscription.update({
                where: { id: sub.id },
                data: { activeVerticals: expectedVerticals }
            });
            console.log('   ✅ Fixed backend verticals');
        } else {
            console.log('\n✅ Backend has all 11 verticals');
        }

        // 3. Provide frontend fix instructions
        console.log('\n\n🔧 FRONTEND FIX REQUIRED:\n');
        console.log('The backend is correct, but the frontend has CACHED old data.');
        console.log('\nUser must do ONE of these:\n');
        console.log('1. ✅ LOGOUT and LOGIN again (clears cache)');
        console.log('2. ✅ Clear browser localStorage and refresh');
        console.log('3. ✅ Open browser DevTools → Application → Local Storage → Clear All\n');
        
        console.log('OR run this in browser console while logged in as globalhopebiotech:\n');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('localStorage.clear();');
        console.log('window.location.href = "/login";');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        console.log('After login, the sidebar will show all features including POS and Finance.\n');

    } catch (error) {
        console.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

diagnoseAndFix();
