"use strict";

const { PrismaClient } = require('@prisma/client');
const {
    r2Client,
    BUCKET_NAME
} = require('../src/config/r2');
const { ListObjectsV2Command, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const prisma = new PrismaClient();

/**
 * Storage Reconciliation Script
 * Compares R2 objects with Database records to find orphans.
 */

async function reconcile() {
    console.log(`\n🚀 Starting Storage Reconciliation for bucket: ${BUCKET_NAME}`);

    const tables = [
        { name: 'UserAvatar', keyField: 'key' },
        { name: 'AvatarObject', keyField: 'key' },
        { name: 'PrescriptionFile', keyField: 'r2Key' },
        { name: 'POAttachment', keyField: 'r2Key' },
        { name: 'GRNAttachment', keyField: 'r2Key' },
        { name: 'MedicineImage', keyField: 'r2Key' }
    ];

    let continuationToken = null;
    let totalObjects = 0;
    let orphanedObjects = 0;
    let deletedCount = 0;

    do {
        const command = new ListObjectsV2Command({
            Bucket: BUCKET_NAME,
            ContinuationToken: continuationToken
        });

        const response = await r2Client.send(command);
        if (!response.Contents) break;

        for (const obj of response.Contents) {
            totalObjects++;
            const key = obj.Key;

            // Skip temporary files less than 24 hours old
            if (key.startsWith('tmp/') && (Date.now() - obj.LastModified.getTime()) < 86400000) {
                continue;
            }

            // Check if key exists in any table
            let isReferenced = false;
            for (const table of tables) {
                const count = await prisma[table.name].count({
                    where: { [table.keyField]: key }
                });
                if (count > 0) {
                    isReferenced = true;
                    break;
                }
            }

            if (!isReferenced) {
                orphanedObjects++;
                console.log(`⚠️ Orphan detected: ${key} (${(obj.Size / 1024).toFixed(1)} KB)`);

                // DRY RUN by default, pass --force to actually delete
                if (process.argv.includes('--force')) {
                    await r2Client.send(new DeleteObjectCommand({
                        Bucket: BUCKET_NAME,
                        Key: key
                    }));
                    deletedCount++;
                }
            }
        }

        continuationToken = response.NextContinuationToken;
    } while (continuationToken);

    console.log('\n=== RECONCILIATION SUMMARY ===');
    console.log(`Total Objects Scanned: ${totalObjects}`);
    console.log(`Orphans Found:        ${orphanedObjects}`);
    console.log(`Deleted:              ${deletedCount}`);
    if (!process.argv.includes('--force')) {
        console.log('\n📢 Note: Run with --force to actually delete orphans.');
    }
}

reconcile()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
