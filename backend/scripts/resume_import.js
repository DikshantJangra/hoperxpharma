const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const onboardingService = require('../src/services/onboarding/onboardingService');
const logger = require('../src/config/logger');

async function resumeImport() {
    const userId = 'cmlz5cntm0000141nvu0i6arr';
    console.log(`Starting resume for user ${userId}`);

    try {
        const progress = await prisma.onboardingProgress.findUnique({ where: { userId } });
        if (!progress || !progress.data || !progress.data.imports) {
            console.error('No imports data found to resume.');
            return;
        }

        const storeUser = await prisma.storeUser.findFirst({
            where: { userId },
            include: { store: true }
        });

        if (!storeUser) {
            console.error('No store associated with this user.');
            return;
        }

        const storeId = storeUser.storeId;
        const imports = progress.data.imports;

        console.log(`Resuming import for Store: ${storeId}`);

        // Since processPatients uses patientService.createPatient which handles collisions, 
        // we can just run it again.
        if (imports.patients && imports.patients.uploaded) {
            console.log('Resuming Patients Import...');
            const pResult = await onboardingService.processPatients(storeId, imports.patients.data);
            console.log(`Patients Import Finished: ${JSON.stringify(pResult)}`);
        }

        // Sales import - confirmed 0 sales, so safe to run full list.
        if (imports.sales && imports.sales.uploaded) {
            console.log('Starting Sales Import...');
            const sResult = await onboardingService.processSales(storeId, imports.sales.data, userId);
            console.log(`Sales Import Finished: ${JSON.stringify(sResult)}`);
        }

        // Finally, update the status to COMPLETED
        await prisma.onboardingProgress.update({
            where: { userId },
            data: {
                data: {
                    ...progress.data,
                    importStatus: {
                        ...(progress.data.importStatus || {}),
                        global: { status: 'COMPLETED', updatedAt: new Date() },
                        isImporting: false
                    }
                }
            }
        });

        console.log('Import Resume COMPLETED successfully.');

    } catch (error) {
        console.error('Error during import resume:', error);
    } finally {
        await prisma.$disconnect();
    }
}

resumeImport();
