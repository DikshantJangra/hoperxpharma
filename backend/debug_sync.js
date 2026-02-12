const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Mock logger
const logger = {
    info: console.log,
    error: console.error,
    warn: console.warn
};

async function syncRefills(storeId) {
    logger.info(`[syncRefills] Syncing for store: ${storeId}`);
    const now = new Date();

    // 1. Find all active prescriptions in the store
    const activePrescriptions = await prisma.prescription.findMany({
        where: {
            storeId,
            status: 'ACTIVE',
            deletedAt: null
        },
        include: {
            prescriptionItems: true
        }
    });

    logger.info(`[syncRefills] Found ${activePrescriptions.length} active prescriptions`);

    const newAdherenceRecords = [];

    for (const rx of activePrescriptions) {
        // Check if there's ANY pending adherence record for this prescription
        const existingPending = await prisma.patientAdherence.findFirst({
            where: {
                prescriptionId: rx.id,
                actualRefillDate: null
            }
        });

        if (!existingPending) {
            logger.info(`[syncRefills] No pending record for RX ${rx.id}. Calculating date...`);

            let daysSupply = 30;
            if (rx.prescriptionItems.length > 0) {
                const validDays = rx.prescriptionItems.filter(i => i.daysSupply && i.daysSupply > 0).map(i => i.daysSupply);
                if (validDays.length > 0) daysSupply = Math.min(...validDays);
            }
            if (daysSupply <= 0) daysSupply = 30;

            let nextDate = rx.nextRefillDue ? new Date(rx.nextRefillDue) : new Date(rx.issueDate);
            logger.info(`[syncRefills] Base date: ${nextDate.toISOString()}, Days supply: ${daysSupply}`);

            if (!rx.nextRefillDue) {
                nextDate.setDate(nextDate.getDate() + daysSupply);
            }

            const thirtyDaysAgo = new Date(now);
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

            logger.info(`[syncRefills] thirtyDaysAgo: ${thirtyDaysAgo.toISOString()}`);

            while (nextDate < thirtyDaysAgo) {
                nextDate.setDate(nextDate.getDate() + daysSupply);
            }

            logger.info(`[syncRefills] Final calculated date: ${nextDate.toISOString()}`);

            newAdherenceRecords.push({
                patientId: rx.patientId,
                prescriptionId: rx.id,
                expectedRefillDate: nextDate,
                adherenceRate: 0,
            });
        } else {
            logger.info(`[syncRefills] Pending record already exists for RX ${rx.id}: ${existingPending.id}`);
        }
    }

    let createdCount = 0;
    if (newAdherenceRecords.length > 0) {
        for (const record of newAdherenceRecords) {
            const created = await prisma.patientAdherence.create({
                data: record
            });
            logger.info(`[syncRefills] Created record: ${created.id}`);
            createdCount++;
        }
    }

    logger.info(`[syncRefills] Created ${createdCount} new records`);
    return createdCount;
}

async function main() {
    const storeId = "cmj05wyqo0001149rer0lp7mr";
    await syncRefills(storeId);
}

main()
    .catch(e => console.error(e))
    .finally(async () => await prisma.$disconnect());
