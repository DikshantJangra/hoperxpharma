const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    const storeId = "cmj05wyqo0001149rer0lp7mr";
    const count = await prisma.prescription.count({
        where: { storeId, status: 'ACTIVE', deletedAt: null }
    });
    console.log(`Active prescriptions for store ${storeId}: ${count}`);

    const adherence = await prisma.patientAdherence.count({
        where: { patient: { storeId } }
    });
    console.log(`Total adherence records for this store: ${adherence}`);
}

main()
    .catch(e => console.error(e))
    .finally(async () => await prisma.$disconnect());
