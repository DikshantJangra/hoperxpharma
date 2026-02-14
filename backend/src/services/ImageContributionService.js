"use strict";

const prisma = require('../db/prisma');
const logger = require('../config/logger');
const { storageService, FileCategory } = require('./StorageService');

/**
 * ImageContributionService - Medicine Image Management
 * Handles catalog image uploads, deduplication, and store-to-global contributions.
 */
class ImageContributionService {
    /**
     * Upload image to R2 with compression and deduplication
     */
    async uploadImage(input) {
        const { canonicalId, storeId, imageType, file, mimeType } = input;

        // 1. StorageService handles compression and hash-based naming
        const uploadResult = await storageService.uploadFile({
            category: FileCategory.CATALOG,
            tenantId: storeId || 'global',
            entityId: canonicalId,
            buffer: file,
            fileName: `${imageType.toLowerCase()}.webp`,
            mimeType: mimeType || 'image/jpeg'
        });

        // 2. Deduplication check based on content hash
        const existingImage = await prisma.medicineImage.findFirst({
            where: { contentHash: uploadResult.hash },
        });

        if (existingImage) {
            // If already exists, we might want to still link this specific version
            // but for catalog, we usually just reuse the existing record.
            return {
                imageId: existingImage.id,
                url: existingImage.url,
                contentHash: uploadResult.hash,
                isDuplicate: true,
                existingImageId: existingImage.id,
            };
        }

        // 3. Save metadata to database
        const image = await prisma.medicineImage.create({
            data: {
                canonicalId,
                storeId,
                imageType: imageType.toUpperCase(),
                url: uploadResult.url,
                r2Key: uploadResult.key,
                contentHash: uploadResult.hash,
                isGlobal: !storeId || storeId === 'global',
                fileSize: uploadResult.size,
                mimeType: uploadResult.mimeType,
            },
        });

        return {
            imageId: image.id,
            url: image.url,
            contentHash: uploadResult.hash,
            isDuplicate: false,
        };
    }

    /**
     * Contribute store image as global image
     */
    async contributeAsGlobal(imageId, storeId) {
        const image = await prisma.medicineImage.findUnique({
            where: { id: imageId },
        });

        if (!image) return { success: false, message: 'Image not found' };
        if (image.storeId !== storeId) return { success: false, message: 'Unauthorized' };

        const existingGlobal = await prisma.medicineImage.findFirst({
            where: {
                canonicalId: image.canonicalId,
                imageType: image.imageType,
                isGlobal: true,
            },
        });

        if (existingGlobal) return { success: false, message: 'Global image already exists' };

        try {
            // Re-upload as global via StorageService (handles new pathing)
            // Fetch the existing object first
            const { getObject, streamToBuffer } = require('../config/r2');
            const response = await getObject(image.r2Key || image.url.split('.r2.dev/')[1]);
            const buffer = await streamToBuffer(response.Body);

            const uploadResult = await storageService.uploadFile({
                category: FileCategory.CATALOG,
                tenantId: 'global',
                entityId: image.canonicalId,
                buffer,
                fileName: `${image.imageType.toLowerCase()}.webp`,
                mimeType: image.mimeType
            });

            await prisma.medicineImage.update({
                where: { id: imageId },
                data: {
                    isGlobal: true,
                    r2Key: uploadResult.key,
                    url: uploadResult.url,
                    contributedBy: storeId,
                    contributedAt: new Date(),
                },
            });

            return {
                success: true,
                message: 'Contributed as global',
                globalImageUrl: uploadResult.url,
            };
        } catch (error) {
            logger.error('[ImageContributionService] Contribution error:', error);
            return { success: false, message: 'Failed to contribute' };
        }
    }

    /**
     * Get images for a medicine
     */
    async getImagesForMedicine(canonicalId, storeId) {
        return prisma.medicineImage.findMany({
            where: {
                canonicalId,
                OR: [{ isGlobal: true }, { storeId }],
            },
            orderBy: [{ isGlobal: 'desc' }, { createdAt: 'desc' }],
        });
    }

    /**
     * Check if medicine needs global image contribution
     */
    async needsGlobalImageContribution(canonicalId, imageType) {
        const existingGlobal = await prisma.medicineImage.findFirst({
            where: {
                canonicalId,
                imageType: imageType.toUpperCase(),
                isGlobal: true,
            },
        });
        return !existingGlobal;
    }

    /**
     * Get image statistics
     */
    async getImageStats() {
        const [totalImages, globalImages, storeImages, sizeData, uniqueHashes] = await Promise.all([
            prisma.medicineImage.count(),
            prisma.medicineImage.count({ where: { isGlobal: true } }),
            prisma.medicineImage.count({ where: { isGlobal: false } }),
            prisma.medicineImage.aggregate({
                _sum: { fileSize: true },
            }),
            prisma.medicineImage.groupBy({
                by: ['contentHash'],
                _count: true,
            }),
        ]);

        const duplicateCount = uniqueHashes.filter((h) => h._count > 1).length;
        const avgFileSize = (sizeData._sum.fileSize || 0) / (totalImages || 1);
        const deduplicationSavings = duplicateCount * avgFileSize;

        return {
            totalImages,
            globalImages,
            storeImages,
            totalSize: sizeData._sum.fileSize || 0,
            deduplicationSavings: Math.round(deduplicationSavings),
        };
    }

    /**
     * Delete image
     */
    async deleteImage(imageId, storeId) {
        const image = await prisma.medicineImage.findUnique({ where: { id: imageId } });
        if (!image) return false;
        if (image.storeId !== storeId) throw new Error('Unauthorized');
        if (image.isGlobal) throw new Error('Cannot delete global images');

        await storageService.deleteFile(image.r2Key || image.url.split('.r2.dev/')[1]);
        await prisma.medicineImage.delete({ where: { id: imageId } });
        return true;
    }
}

const imageContributionService = new ImageContributionService();
module.exports = { imageContributionService, ImageContributionService };
