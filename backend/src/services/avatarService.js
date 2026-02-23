"use strict";

const crypto = require('crypto');
const logger = require('../config/logger');
const prisma = require('../db/prisma');
const { storageService, FileCategory } = require('./StorageService');
const { streamToBuffer, getObject } = require('../config/r2');

// Constants
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

/**
 * Request a presigned URL for uploading an avatar
 * @param {string} userId - User ID
 * @returns {Promise<{uploadUrl: string, tempKey: string, expiresIn: number}>}
 */
async function requestUpload(userId) {
    // We need the storeId for the new path structure
    // During onboarding, user might not have a store yet, so use 'onboarding' as fallback
    const user = await prisma.user.findUnique({
        where: { id: userId },
        include: { storeUsers: { where: { isPrimary: true } } }
    });
    const storeId = user?.storeUsers?.[0]?.storeId || 'onboarding';

    // Pass to storage service
    return await storageService.requestUploadUrl(FileCategory.IDENTITY, storeId, 'avatar.jpg');
}

/**
 * Process uploaded avatar from temp location
 * @param {string} userId - User ID
 * @param {string} tempKey - Temporary R2 key
 * @returns {Promise<{success: boolean, avatarUrl?: string, sha?: string, error?: string}>}
 */
async function processUpload(userId, tempKey) {
    try {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            include: { storeUsers: { where: { isPrimary: true } } }
        });
        const storeId = user?.storeUsers?.[0]?.storeId || 'onboarding';

        // 2. Fetch temp object from R2 to validate size and compute hash before final storage
        const response = await getObject(tempKey);
        const buffer = await streamToBuffer(response.Body);

        if (buffer.length > MAX_FILE_SIZE) {
            await storageService.deleteFile(tempKey);
            return { success: false, error: 'File size exceeds 5MB limit.' };
        }

        const sha = crypto.createHash('sha256').update(buffer).digest('hex');

        // 3. Check for existing object (Deduplication)
        let existingObject = null;
        if (prisma.avatarObject) {
            existingObject = await prisma.avatarObject.findUnique({ where: { sha } });
        }

        if (existingObject) {
            await _linkUserToAvatar(userId, sha, existingObject.key, true);
            await storageService.deleteFile(tempKey);
            return {
                success: true,
                avatarUrl: storageService.getPublicUrl(existingObject.key),
                sha,
                reused: true,
            };
        }

        // 4. Final upload via StorageService (handles compression and naming)
        // Note: StorageService will generate a NEW key per the redesign policy:
        // /identity/{store_id}/users/{user_id}/v{timestamp}.webp
        const uploadResult = await storageService.uploadFile({
            category: FileCategory.IDENTITY,
            tenantId: storeId,
            entityId: userId,
            buffer,
            fileName: 'avatar.webp',
            mimeType: response.ContentType || 'image/jpeg'
        });

        // 5. Update Database
        if (prisma.avatarObject && prisma.userAvatar) {
            await prisma.$transaction(async (tx) => {
                // Create avatar object
                await tx.avatarObject.create({
                    data: {
                        sha,
                        key: uploadResult.key,
                        sizeBytes: BigInt(uploadResult.size),
                        refCount: 1,
                    },
                });

                await _linkUserToAvatar(userId, sha, uploadResult.key, false, tx);
            });
        }

        // 6. Cleanup
        await storageService.deleteFile(tempKey);

        return {
            success: true,
            avatarUrl: uploadResult.url,
            sha,
            reused: false,
        };
    } catch (error) {
        logger.error('[AvatarService] Error processing upload:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Local helper to link user to avatar record
 */
async function _linkUserToAvatar(userId, sha, key, isReused, tx = prisma) {
    if (!tx.userAvatar) return;
    // Deactivate previous
    await tx.userAvatar.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false },
    });

    const lastAvatar = await tx.userAvatar.findFirst({
        where: { userId },
        orderBy: { version: 'desc' },
    });
    const nextVersion = lastAvatar ? lastAvatar.version + 1 : 1;

    await tx.userAvatar.create({
        data: {
            userId,
            sha,
            key,
            version: nextVersion,
            isActive: true,
        },
    });

    // CRITICAL: Update the User model's faceDataUrl (which maps to avatarUrl in frontend)
    const avatarUrl = storageService.getPublicUrl(key);
    await tx.user.update({
        where: { id: userId },
        data: { faceDataUrl: avatarUrl }
    });

    if (isReused) {
        await tx.avatarObject.update({
            where: { sha },
            data: { refCount: { increment: 1 } },
        });
    }
}

/**
 * Get avatar URL for a user
 */
async function getAvatarUrl(userId) {
    if (!prisma.userAvatar) return { success: false, error: 'Avatars are currently disabled.' };

    const userAvatar = await prisma.userAvatar.findFirst({
        where: { userId, isActive: true },
        orderBy: { uploadedAt: 'desc' },
    });

    if (!userAvatar) return { success: false, error: 'No avatar found.' };

    return {
        success: true,
        avatarUrl: storageService.getPublicUrl(userAvatar.key),
    };
}

/**
 * Delete user's avatar
 */
async function deleteAvatar(userId) {
    if (!prisma.userAvatar) return { success: false, error: 'Avatars are currently disabled.' };

    try {
        await prisma.$transaction(async (tx) => {
            const userAvatar = await tx.userAvatar.findFirst({
                where: { userId, isActive: true },
            });

            if (!userAvatar) throw new Error('No active avatar found.');

            await tx.userAvatar.update({
                where: { id: userAvatar.id },
                data: { isActive: false },
            });

            const avatarObject = await tx.avatarObject.update({
                where: { sha: userAvatar.sha },
                data: { refCount: { decrement: 1 } },
            });

            if (avatarObject.refCount <= 0) {
                await storageService.deleteFile(avatarObject.key);
                await tx.avatarObject.delete({ where: { sha: userAvatar.sha } });
            }
        });
        return { success: true };
    } catch (error) {
        logger.error('[AvatarService] Error deleting avatar:', error);
        return { success: false, error: error.message };
    }
}

module.exports = {
    requestUpload,
    processUpload,
    getAvatarUrl,
    deleteAvatar,
};
