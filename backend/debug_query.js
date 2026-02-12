const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    const storeId = "cmj05wyqo0001149rer0lp7mr";
    const rx = await prisma.prescription.findFirst({
        where: { storeId, status: 'ACTIVE', deletedAt: null },
        include: { patient: true }
    });

    if (rx) {
        console.log(`RX: ${rx.id}`);
        console.log(`Patient: ${rx.patient.id}, Store: ${rx.patient.storeId}, Deleted: ${rx.patient.deletedAt}`);

        const adherence = await prisma.patientAdherence.findMany({
            where: {
                patient: {
                    storeId,
                    deletedAt: null
                },
                actualRefillDate: null
            },
            include: { patient: true }
        });
        console.log(`Found ${adherence.length} matching adherence records`);
        if (adherence.length > 0) {
            console.log(`Sample Adherence: ID=${adherence[0].id}, Patient Store=${adherence[0].patient.storeId}`);
        }
    } else {
        console.log("No active prescriptions found for this store.");
    }
}

main()
    .catch(e => console.error(e))
    .finally(async () => await prisma.$disconnect());
