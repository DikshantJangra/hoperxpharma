const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function check() {
    try {
        console.log("Checking PurchaseOrderItem metadata...");
        // @ts-ignore
        console.log("DMMF Models:", Object.keys(prisma._baseDmmf.modelMap));
        const model = prisma._baseDmmf.modelMap['PurchaseOrderItem'];
        console.log("Fields in PurchaseOrderItem:", model.fields.map(f => f.name));

        if (model.fields.find(f => f.name === 'isGstInclusive')) {
            console.log("✅ isGstInclusive found in Client Model!");
        } else {
            console.log("❌ isGstInclusive NOT found in Client Model!");
        }
    } catch (e) {
        console.error("Error checking:", e.message);
    } finally {
        await prisma.$disconnect();
    }
}

check();
