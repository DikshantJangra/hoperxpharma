const prisma = require('./src/db/prisma');
async function test() {
  try {
    const drugs = await prisma.drug.findMany({
      take: 1,
      include: {
        inventory: {
          select: { baseUnitQuantity: true }
        }
      }
    });
    console.log("Success! Drug:", drugs.length > 0 ? drugs[0].id : "No drugs");
    process.exit(0);
  } catch(e) {
    console.error("Failed:", e);
    process.exit(1);
  }
}
test();
