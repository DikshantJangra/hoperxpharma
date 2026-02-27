const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const commonMedicines = [
    {
        name: 'Albendazole 400mg Tablet',
        genericName: 'Albendazole',
        compositionText: 'Albendazole (400mg)',
        manufacturerName: 'GSK Pharma',
        form: 'Tablet',
        packSize: '1 tablet',
        schedule: 'H',
        requiresPrescription: true,
        defaultGstRate: 12.0
    },
    {
        name: 'Albendazole 200mg/5ml Suspension',
        genericName: 'Albendazole',
        compositionText: 'Albendazole (200mg/5ml)',
        manufacturerName: 'Cipla Ltd',
        form: 'Suspension',
        packSize: '10ml bottle',
        schedule: 'H',
        requiresPrescription: true,
        defaultGstRate: 12.0
    },
    {
        name: 'Paracetamol 500mg Tablet',
        genericName: 'Paracetamol',
        compositionText: 'Paracetamol (500mg)',
        manufacturerName: 'Cipla Ltd',
        form: 'Tablet',
        packSize: '15 tablets',
        schedule: null,
        requiresPrescription: false,
        defaultGstRate: 12.0
    },
    {
        name: 'Amoxycillin 500mg Capsule',
        genericName: 'Amoxycillin',
        compositionText: 'Amoxycillin (500mg)',
        manufacturerName: 'Sun Pharma',
        form: 'Capsule',
        packSize: '10 capsules',
        schedule: 'H',
        requiresPrescription: true,
        defaultGstRate: 12.0
    },
    {
        name: 'Azithromycin 500mg Tablet',
        genericName: 'Azithromycin',
        compositionText: 'Azithromycin (500mg)',
        manufacturerName: 'Lupin Ltd',
        form: 'Tablet',
        packSize: '3 tablets',
        schedule: 'H',
        requiresPrescription: true,
        defaultGstRate: 12.0
    },
    {
        name: 'Cetirizine 10mg Tablet',
        genericName: 'Cetirizine',
        compositionText: 'Cetirizine (10mg)',
        manufacturerName: 'Dr. Reddys',
        form: 'Tablet',
        packSize: '10 tablets',
        schedule: null,
        requiresPrescription: false,
        defaultGstRate: 12.0
    }
];

async function seedMedicineMaster() {
    console.log('🌱 Seeding Medicine Master...');

    for (const med of commonMedicines) {
        // Generate canonical ID like in MedicineMasterService
        const slugify = (text) => text
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .substring(0, 50);

        const id = `${slugify(med.manufacturerName)}-${slugify(med.name)}-${slugify(med.form)}`;

        await prisma.medicineMaster.upsert({
            where: { id },
            update: med,
            create: {
                id,
                ...med,
                status: 'VERIFIED',
                confidenceScore: 100,
                usageCount: 0,
                createdBy: 'seeder'
            }
        });
        console.log(`✅ Seeded: ${med.name}`);
    }

    console.log('✅ Medicine Master seeding completed!');
}

seedMedicineMaster()
    .catch(e => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
