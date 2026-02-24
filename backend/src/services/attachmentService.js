"use strict";

const logger = require('../config/logger');
const prisma = require('../db/prisma');
const { storageService, FileCategory } = require('./StorageService');

/**
 * Attachment Service (Refactored to use Unified StorageService)
 * Handles Purchase Order and Goods Received Note (GRN) attachments.
 */

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

/**
 * Request a presigned URL for uploading a PO attachment
 */
async function requestUpload(poId, fileName) {
    // Determine tenantId (storeId) for path organization
    const po = await prisma.purchaseOrder.findUnique({
        where: { id: poId },
        select: { storeId: true }
    });
    const tenantId = po ? po.storeId : 'global';

    return await storageService.requestUploadUrl(FileCategory.FINANCE, tenantId, fileName);
}

/**
 * Process uploaded attachment from temp location
 */
async function processUpload(poId, tempKey, userId, originalFileName) {
    try {
        const po = await prisma.purchaseOrder.findUnique({
            where: { id: poId },
            include: { store: true }
        });
        const tenantId = po ? po.storeId : 'global';

        // 1. Fetch temp file info (size/type) - StorageService does the heavy lifting
        const { getObject, streamToBuffer } = require('../config/r2');
        const response = await getObject(tempKey);
        const buffer = await streamToBuffer(response.Body);

        if (buffer.length > MAX_FILE_SIZE) {
            await storageService.deleteFile(tempKey);
            return { success: false, error: 'File size exceeds 5MB limit.' };
        }

        // 2. Final Upload via StorageService
        const uploadResult = await storageService.uploadFile({
            category: FileCategory.FINANCE,
            tenantId,
            entityId: poId,
            buffer,
            fileName: originalFileName,
            mimeType: response.ContentType || 'application/octet-stream'
        });

        // 3. Create database record
        const attachment = await prisma.pOAttachment.create({
            data: {
                purchaseOrderId: poId,
                fileName: originalFileName,
                fileType: uploadResult.mimeType.includes('image') ? 'image' : (uploadResult.mimeType.includes('pdf') ? 'pdf' : 'document'),
                mimeType: uploadResult.mimeType,
                originalSize: BigInt(buffer.length),
                compressedSize: BigInt(uploadResult.size),
                r2Key: uploadResult.key,
                url: uploadResult.url,
                uploadedBy: userId,
            },
        });

        await storageService.deleteFile(tempKey);

        return {
            success: true,
            attachment: {
                id: attachment.id,
                fileName: attachment.fileName,
                fileType: attachment.fileType,
                url: attachment.url,
                originalSize: Number(attachment.originalSize),
                compressedSize: Number(attachment.compressedSize),
                uploadedAt: attachment.uploadedAt,
            },
        };
    } catch (error) {
        logger.error('[AttachmentService] Error processing PO upload:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get all attachments for a PO
 */
async function getAttachments(poId) {
    const attachments = await prisma.pOAttachment.findMany({
        where: { purchaseOrderId: poId },
        orderBy: { uploadedAt: 'desc' },
    });

    return attachments.map(att => ({
        id: att.id,
        fileName: att.fileName,
        fileType: att.fileType,
        url: att.url,
        originalSize: Number(att.originalSize),
        compressedSize: Number(att.compressedSize),
        uploadedAt: att.uploadedAt,
    }));
}

/**
 * Delete a PO attachment
 */
async function deleteAttachment(attachmentId, userId) {
    try {
        const attachment = await prisma.pOAttachment.findUnique({
            where: { id: attachmentId },
        });

        if (!attachment) return { success: false, error: 'Attachment not found.' };

        await storageService.deleteFile(attachment.r2Key);
        await prisma.pOAttachment.delete({ where: { id: attachmentId } });

        return { success: true };
    } catch (error) {
        logger.error('[AttachmentService] Error deleting PO attachment:', error);
        return { success: false, error: error.message };
    }
}

// ========== GRN ATTACHMENT FUNCTIONS ==========

async function requestGRNUpload(grnId, fileName) {
    const grn = await prisma.goodsReceivedNote.findUnique({
        where: { id: grnId },
        select: { storeId: true }
    });
    const tenantId = grn ? grn.storeId : 'global';

    return await storageService.requestUploadUrl(FileCategory.FINANCE, tenantId, fileName);
}

async function processGRNUpload(grnId, tempKey, userId, originalFileName) {
    try {
        const grn = await prisma.goodsReceivedNote.findUnique({
            where: { id: grnId }
        });
        const tenantId = grn ? grn.storeId : 'global';

        const { getObject, streamToBuffer } = require('../config/r2');
        const response = await getObject(tempKey);
        const buffer = await streamToBuffer(response.Body);

        const uploadResult = await storageService.uploadFile({
            category: FileCategory.FINANCE,
            tenantId,
            entityId: grnId,
            buffer,
            fileName: originalFileName,
            mimeType: response.ContentType || 'application/octet-stream'
        });

        const attachment = await prisma.gRNAttachment.create({
            data: {
                grnId,
                fileName: originalFileName,
                fileType: uploadResult.mimeType.includes('image') ? 'image' : (uploadResult.mimeType.includes('pdf') ? 'pdf' : 'document'),
                mimeType: uploadResult.mimeType,
                originalSize: BigInt(buffer.length),
                compressedSize: BigInt(uploadResult.size),
                r2Key: uploadResult.key,
                url: uploadResult.url,
                uploadedBy: userId,
            },
        });

        await storageService.deleteFile(tempKey);

        return {
            success: true,
            attachment: {
                id: attachment.id,
                fileName: attachment.fileName,
                fileType: attachment.fileType,
                url: attachment.url,
                originalSize: Number(attachment.originalSize),
                compressedSize: Number(attachment.compressedSize),
                uploadedAt: attachment.uploadedAt,
            },
        };
    } catch (error) {
        logger.error('[AttachmentService] Error processing GRN upload:', error);
        return { success: false, error: error.message };
    }
}

async function getGRNAttachments(grnId) {
    const attachments = await prisma.gRNAttachment.findMany({
        where: { grnId },
        orderBy: { uploadedAt: 'desc' },
    });

    return attachments.map(att => ({
        id: att.id,
        fileName: att.fileName,
        fileType: att.fileType,
        url: att.url,
        originalSize: Number(att.originalSize),
        compressedSize: Number(att.compressedSize),
        uploadedAt: att.uploadedAt,
    }));
}

async function deleteGRNAttachment(attachmentId, userId) {
    try {
        const attachment = await prisma.gRNAttachment.findUnique({
            where: { id: attachmentId },
        });

        if (!attachment) return { success: false, error: 'Attachment not found.' };

        await storageService.deleteFile(attachment.r2Key);
        await prisma.gRNAttachment.delete({ where: { id: attachmentId } });

        return { success: true };
    } catch (error) {
        logger.error('[AttachmentService] Error deleting GRN attachment:', error);
        return { success: false, error: error.message };
    }
}

module.exports = {
    requestUpload,
    processUpload,
    getAttachments,
    deleteAttachment,
    requestGRNUpload,
    processGRNUpload,
    getGRNAttachments,
    deleteGRNAttachment,
};
