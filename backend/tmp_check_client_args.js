const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function check() {
    console.log("STARTING CHECK...");
    try {
        console.log("Attempting to validate a mock creation object...");
        await prisma.purchaseOrderItem.create({
            data: {
                poId: 'fake',
                drugId: 'fake',
                quantity: 1,
                unitPrice: 1,
                gstPercent: 5,
                lineTotal: 1,
                isGstInclusive: false
            }
        });
    } catch (e) {
        console.log("CATCHED ERROR TYPE: " + e.constructor.name);
        if (e.message.includes('Unknown argument `isGstInclusive`')) {
            console.log("❌ isGstInclusive is STALE in the Client.");
        } else {
            console.log("✅ isGstInclusive is KNOWN");
            console.log("Actual Error was: " + e.message.split('\n')[0]);
        }
    } finally {
        console.log("DISCONNECTING...");
        try { await prisma.$disconnect(); } catch (err) { }
        console.log("DONE.");
    }
}

check();
