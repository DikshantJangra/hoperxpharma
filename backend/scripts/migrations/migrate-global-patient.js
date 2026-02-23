#!/usr/bin/env node
/**
 * Patient Deduplication & Global Identity Linking
 * 
 * Groups patients by normalized phone number, creates GlobalPatientIdentity
 * records (opt-out check), and links Patient records.
 * 
 * Usage: DRY_RUN=true node scripts/migrations/migrate-global-patient.js
 */

const { PrismaClient } = require('@prisma/client');
const crypto = require('crypto');
const prisma = new PrismaClient();

const DRY_RUN = process.env.DRY_RUN !== 'false';

function hashPhone(phone) {
    if (!phone) return null;
    // Normalize: remove non-digits, take last 10
    const normalized = phone.replace(/\D/g, '').slice(-10);
    if (normalized.length < 10) return null;
    return crypto.createHash('sha256').update(normalized).digest('hex');
}

async function main() {
    console.log(`\n👥 Patient Deduplication ${DRY_RUN ? '(DRY RUN)' : '(LIVE)'}\n`);

    // 1. Get all patients without globalPatientId
    const patients = await prisma.patient.findMany({
        where: { globalPatientId: null },
        select: { id: true, phoneNumber: true, firstName: true, lastName: true, storeId: true }
    });

    console.log(`Total patients without global identity: ${patients.length}`);

    if (patients.length === 0) {
        console.log('No patients to process.');
        return;
    }

    // 2. Group by phone hash
    const hashGroups = new Map();
    for (const p of patients) {
        const hash = hashPhone(p.phoneNumber);
        if (!hash) continue;

        if (!hashGroups.has(hash)) hashGroups.set(hash, []);
        hashGroups.get(hash).push(p);
    }

    console.log(`Unique phone hashes identified: ${hashGroups.size}`);

    let identitiesCreated = 0;
    let patientsLinked = 0;

    for (const [hash, group] of hashGroups.entries()) {
        try {
            // Find or create GlobalPatientIdentity
            let identity = await prisma.globalPatientIdentity.findUnique({
                where: { phoneHash: hash }
            });

            if (!identity) {
                if (!DRY_RUN) {
                    identity = await prisma.globalPatientIdentity.create({
                        data: {
                            phoneHash: hash,
                            consentGiven: false // Default to false for legacy data
                        }
                    });
                }
                identitiesCreated++;
            }

            // Link all patients in this group
            if (!DRY_RUN && identity) {
                await prisma.patient.updateMany({
                    where: { id: { in: group.map(p => p.id) } },
                    data: { globalPatientId: identity.id }
                });
            }
            patientsLinked += group.length;

            if (group.length > 1) {
                console.log(`  🔗 Linked ${group.length} patients for hash ${hash.slice(0, 8)}... (across stores: ${[...new Set(group.map(p => p.storeId))].join(', ')})`);
            }
        } catch (err) {
            console.error(`  ❌ Error processing hash ${hash.slice(0, 8)}...: ${err.message}`);
        }
    }

    console.log(`\n✅ Done!`);
    console.log(`   GlobalPatientIdentity records created: ${identitiesCreated}`);
    console.log(`   Patient records linked: ${patientsLinked}`);

    if (DRY_RUN) {
        console.log('\n⚠️  DRY RUN — no changes made. Set DRY_RUN=false to execute.\n');
    }
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
