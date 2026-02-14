const { S3Client, ListObjectsV2Command, DeleteObjectsCommand } = require('@aws-sdk/client-s3');
require('dotenv').config();

const s3Client = new S3Client({
    region: 'auto',
    endpoint: process.env.R2_ENDPOINT,
    credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
});

const bucketName = process.env.R2_BUCKET_NAME;

async function emptyBucket() {
    console.log(`Starting to empty bucket: ${bucketName}...`);

    try {
        let continued = true;
        let totalDeleted = 0;

        while (continued) {
            // List objects
            const listCommand = new ListObjectsV2Command({
                Bucket: bucketName,
            });

            const listResponse = await s3Client.send(listCommand);

            if (!listResponse.Contents || listResponse.Contents.length === 0) {
                console.log('Bucket is already empty or no more objects found.');
                continued = false;
                break;
            }

            // Prepare objects for deletion
            const objectsToDelete = listResponse.Contents.map((obj) => ({ Key: obj.Key }));

            // Delete objects
            const deleteCommand = new DeleteObjectsCommand({
                Bucket: bucketName,
                Delete: {
                    Objects: objectsToDelete,
                },
            });

            await s3Client.send(deleteCommand);
            totalDeleted += objectsToDelete.length;
            console.log(`Deleted ${objectsToDelete.length} objects... (Total deleted so far: ${totalDeleted})`);

            // If more objects exist, continue
            continued = listResponse.IsTruncated;
        }

        console.log(`Successfully emptied bucket. Total objects deleted: ${totalDeleted}`);
    } catch (error) {
        console.error('Error emptying bucket:', error);
    }
}

emptyBucket();
