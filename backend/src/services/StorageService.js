"use strict";

const crypto = require('crypto');
const path = require('path');
const sharp = require('sharp');
const { PDFDocument } = require('pdf-lib');
const { v4: uuidv4 } = require('uuid');
const logger = require('../config/logger');
const {
    uploadObject,
    deleteObject,
    getPresignedUploadUrl,
    getPublicUrl,
    r2Client,
    BUCKET_NAME
} = require('../config/r2');
const {
    PutObjectCommand,
    GetObjectCommand
} = require('@aws-sdk/client-s3');
const { getSignedUrl: s3GetSignedUrl } = require('@aws-sdk/s3-request-presigner');

/**
 * Unified Storage Service
 * Enforces architectural discipline, cost optimization, and multi-tenant isolation.
 */

const FileCategory = {
    IDENTITY: 'identity',    // Avatars, Logos
    CATALOG: 'catalog',      // Medicine images
    CLINICAL: 'clinical',    // Prescriptions
    FINANCE: 'finance',      // Invoices, POs, GRNs
    SYSTEM: 'system'         // Backups, Temp
};

class StorageService {
    constructor() {
        this.categories = FileCategory;
    }

    /**
     * Main entry point for uploading files
     * @param {Object} options 
     * @param {string} options.category - One of FileCategory
     * @param {string} options.tenantId - Store ID
     * @param {string} options.entityId - User ID, RX ID, etc.
     * @param {Buffer} options.buffer - File content
     * @param {string} options.fileName - Original file name
     * @param {string} options.mimeType - MIME type
     * @param {Object} options.metadata - Optional metadata
     */
    async uploadFile({ category, tenantId, entityId, buffer, fileName, mimeType, metadata = {} }) {
        if (!Object.values(FileCategory).includes(category)) {
            throw new Error(`Invalid storage category: ${category}`);
        }

        logger.info(`[StorageService] Processing upload: ${category} for tenant ${tenantId}`);

        // 1. Process/Compress based on category
        const { processedBuffer, finalMimeType } = await this._processFile(category, buffer, mimeType);

        // 2. Generate Deterministic Path
        const objectKey = this._generateKey(category, tenantId, entityId, fileName, processedBuffer, finalMimeType);

        // 3. Upload to R2
        await uploadObject(objectKey, processedBuffer, finalMimeType);

        // 4. Return Metadata
        return {
            key: objectKey,
            url: getPublicUrl(objectKey),
            originalSize: buffer.length,
            size: processedBuffer.length,
            mimeType: finalMimeType,
            category,
            hash: this._calculateHash(processedBuffer)
        };
    }

    /**
   * Request a presigned URL for uploading a temporary file
   */
    async requestUploadUrl(category, tenantId, fileName) {
        const tempKey = `tmp/${category}/${tenantId}/${uuidv4()}-${fileName}`;
        const uploadUrl = await getPresignedUploadUrl(tempKey, 3600); // 1 hour expiration
        return { uploadUrl, tempKey, expiresIn: 3600 };
    }

    /**
     * Get a signed URL for private access
     */
    async getPresignedUrl(key, expiresIn = 900) { // Default 15 mins
        const command = new GetObjectCommand({
            Bucket: BUCKET_NAME,
            Key: key,
        });
        return await s3GetSignedUrl(r2Client, command, { expiresIn });
    }

    /**
     * Get the public URL for a key
     */
    getPublicUrl(key) {
        return getPublicUrl(key);
    }

    /**
     * Delete a file
     */
    async deleteFile(key) {
        logger.info(`[StorageService] Deleting object: ${key}`);
        return await deleteObject(key);
    }

    // Private Helpers

    async _processFile(category, buffer, mimeType) {
        let processedBuffer = buffer;
        let finalMimeType = mimeType;

        // A. Image Optimizaton (Identity & Catalog)
        if (mimeType.startsWith('image/')) {
            const resizeOptions = category === FileCategory.IDENTITY
                ? { width: 400, height: 400, fit: 'cover' }
                : { width: 1200, height: 1200, fit: 'inside' };

            const quality = category === FileCategory.IDENTITY ? 60 : 75;

            try {
                processedBuffer = await sharp(buffer)
                    .resize({ ...resizeOptions, withoutEnlargement: true })
                    .webp({ quality, effort: 4 })
                    .toBuffer();
                finalMimeType = 'image/webp';
            } catch (err) {
                logger.error(`[StorageService] Image processing failed: ${err.message}`);
            }
        }

        // B. PDF Optimization (Clinical & Finance)
        else if (mimeType === 'application/pdf' && (category === FileCategory.CLINICAL || category === FileCategory.FINANCE)) {
            try {
                const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
                // Minimal optimization: compress objects
                processedBuffer = Buffer.from(await pdfDoc.save({ useObjectStreams: true }));
            } catch (err) {
                logger.error(`[StorageService] PDF processing failed: ${err.message}`);
            }
        }

        return { processedBuffer, finalMimeType };
    }

    _generateKey(category, tenantId, entityId, fileName, buffer, mimeType) {
        const timestamp = Date.now();
        const hash = this._calculateHash(buffer).substring(0, 12);
        const ext = path.extname(fileName) || (mimeType === 'image/webp' ? '.webp' : '');

        // /{class}/{tenant_id}/{entity_type}/{id_group}/{entity_id}/{version_or_hash}.{ext}
        switch (category) {
            case FileCategory.IDENTITY:
                return `identity/${tenantId}/users/${entityId}/v${timestamp}${ext}`;
            case FileCategory.CATALOG:
                return `catalog/${tenantId}/drugs/${entityId}/${hash}${ext}`;
            case FileCategory.CLINICAL:
                const year = new Date().getFullYear();
                const month = String(new Date().getMonth() + 1).padStart(2, '0');
                return `clinical/${tenantId}/rx/${year}/${month}/${entityId}/${uuidv4()}${ext}`;
            case FileCategory.FINANCE:
                const fYear = new Date().getFullYear();
                return `finance/${tenantId}/invoices/${fYear}/${entityId}/${hash}${ext}`;
            default:
                return `system/${tenantId}/${category}/${uuidv4()}${ext}`;
        }
    }

    _calculateHash(buffer) {
        return crypto.createHash('sha256').update(buffer).digest('hex');
    }
}

const storageService = new StorageService();
module.exports = { storageService, FileCategory };
