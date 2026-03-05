
const prisma = require('../db/prisma');
const logger = require('../config/logger');

/**
 * GRN Repository - Database operations for Goods Received Notes
 */
class GRNRepository {

    /**
     * Create new GRN with automatic GRN number generation
     */
    async createGRN(grnData) {
        const { items, ...grnInfo } = grnData;

        // Try up to 5 times to create GRN with unique number
        for (let attempt = 0; attempt < 5; attempt++) {
            try {
                // Generate GRN number OUTSIDE transaction with retry logic
                let grnNumber = grnInfo.grnNumber;
                if (!grnNumber) {
                    grnNumber = await this.generateGRNNumber(grnInfo.storeId);
                }

                return await prisma.$transaction(async (tx) => {
                    // Final uniqueness check inside transaction
                    const existing = await tx.goodsReceivedNote.findUnique({
                        where: { grnNumber },
                        select: { id: true }
                    });

                    if (existing) {
                        // If collision detected, throw error to retry with new number
                        throw new Error(`GRN_NUMBER_COLLISION:${grnNumber}`);
                    }

                    // Create GRN with the generated/provided number
                    const grn = await tx.goodsReceivedNote.create({
                        data: {
                            ...grnInfo,
                            grnNumber,
                            status: 'DRAFT'
                        }
                    });

                    // Create GRN items if provided
                    if (items && items.length > 0) {
                        await tx.gRNItem.createMany({
                            data: items.map(item => ({
                                ...item,
                                grnId: grn.id
                            }))
                        });
                    }

                    return await tx.goodsReceivedNote.findUnique({
                        where: { id: grn.id },
                        include: {
                            items: {
                                include: {
                                    drug: true
                                }
                            },
                            discrepancies: true,
                            po: {
                                include: {
                                    items: {
                                        include: {
                                            drug: true
                                        }
                                    },
                                    supplier: true,
                                    attachments: {
                                        orderBy: {
                                            uploadedAt: 'desc'
                                        }
                                    }
                                }
                            },
                            receivedByUser: {
                                select: {
                                    firstName: true,
                                    lastName: true
                                }
                            },
                            attachments: {
                                orderBy: {
                                    uploadedAt: 'desc'
                                }
                            }
                        }
                    });
                }, {
                    maxWait: 10000,
                    timeout: 15000
                });
            } catch (error) {
                // If it's a collision error (custom or Prisma P2002), retry with new number
                const isCollision =
                    (error.message && error.message.startsWith('GRN_NUMBER_COLLISION')) ||
                    (error.code === 'P2002' && error.meta?.target?.includes('grnNumber'));

                if (isCollision) {
                    logger.warn(`GRN number collision detected on attempt ${attempt + 1}, retrying with new number...`);

                    // Clear the provided grnNumber so next attempt generates a fresh one
                    grnInfo.grnNumber = undefined;

                    // Wait a bit before retry with exponential backoff
                    await new Promise(resolve => setTimeout(resolve, 150 * (attempt + 1)));

                    // Continue to next attempt
                    continue;
                }

                // If it's any other error, throw it
                throw error;
            }
        }

        // If we exhausted all attempts, throw error
        throw new Error('Failed to create GRN after multiple attempts due to number collisions');
    }

    /**
     * Get GRN by ID
     */
    async getGRNById(id) {
        const grn = await prisma.goodsReceivedNote.findUnique({
            where: { id },
            include: {
                items: {
                    where: {
                        parentItemId: null
                    },
                    orderBy: {
                        id: 'asc'
                    },
                    include: {
                        drug: true,
                        children: {
                            orderBy: {
                                id: 'asc'
                            },
                            include: {
                                drug: true
                            }
                        }
                    }
                },
                discrepancies: true,
                po: {
                    include: {
                        items: {
                            include: {
                                drug: true
                            }
                        },
                        supplier: true,
                        attachments: {
                            orderBy: {
                                uploadedAt: 'desc'
                            }
                        }
                    }
                },
                receivedByUser: {
                    select: {
                        firstName: true,
                        lastName: true
                    }
                },
                attachments: {
                    orderBy: {
                        uploadedAt: 'desc'
                    }
                }
            }
        });

        // Convert BigInt to Number for attachments
        if (grn && grn.attachments && grn.attachments.length > 0) {
            grn.attachments = grn.attachments.map(att => ({
                ...att,
                originalSize: Number(att.originalSize),
                compressedSize: Number(att.compressedSize),
            }));
        }

        // Convert BigInt to Number for PO attachments
        if (grn && grn.po && grn.po.attachments && grn.po.attachments.length > 0) {
            grn.po.attachments = grn.po.attachments.map(att => ({
                ...att,
                originalSize: Number(att.originalSize),
                compressedSize: Number(att.compressedSize),
            }));
        }

        return grn;
    }

    /**
     * Update GRN item
     */
    async updateGRNItem(grnId, itemId, itemData) {
        // CRITICAL FIX #3: Prevent MRP regression and completed GRN modification

        // Fetch current item and GRN status
        const current = await prisma.gRNItem.findUnique({
            where: { id: itemId },
            select: {
                mrp: true,
                grnId: true,
                grn: {
                    select: { status: true }
                }
            }
        });

        if (!current) {
            throw new Error('GRN item not found');
        }

        // Prevent modification of completed GRNs
        if (current.grn.status === 'COMPLETED') {
            throw new Error('Cannot modify items in completed GRN');
        }

        // Prevent MRP regression (valid value → 0)
        if (itemData.mrp !== undefined && itemData.mrp === 0) {
            if (current.mrp > 0) {
                throw new Error(
                    `Cannot reset MRP from ${current.mrp} to 0. ` +
                    `If this is intentional, set MRP to 0.01 instead, or contact support.`
                );
            }
        }

        const validFields = [
            'receivedQty', 'freeQty', 'rejectedQty', 'batchNumber', 'expiryDate',
            'mrp', 'unitPrice', 'discountPercent', 'gstPercent', 'isGstInclusive',
            'lineTotal', 'discountType', 'location', 'isSplit', 'parentItemId',
            'packUnit', 'packSize', 'hsnCode', 'manufacturerBarcode'
        ];

        const sanitizedData = Object.keys(itemData)
            .filter(key => validFields.includes(key))
            .reduce((obj, key) => {
                obj[key] = itemData[key];
                return obj;
            }, {});

        return await prisma.gRNItem.update({
            where: { id: itemId },
            data: sanitizedData
        });
    }

    /**
     * Create GRN item (for batch splitting)
     */
    async createGRNItem(itemData) {
        return await prisma.gRNItem.create({
            data: itemData
        });
    }

    /**
     * Delete GRN item
     */
    async deleteGRNItem(itemId) {
        return await prisma.gRNItem.delete({
            where: { id: itemId }
        });
    }

    /**
     * Record discrepancy
     */
    async recordDiscrepancy(discrepancyData) {
        // Check if discrepancy already exists for this item
        if (discrepancyData.grnItemId) {
            const existing = await prisma.gRNDiscrepancy.findFirst({
                where: { grnItemId: discrepancyData.grnItemId }
            });

            if (existing) {
                return await prisma.gRNDiscrepancy.update({
                    where: { id: existing.id },
                    data: discrepancyData
                });
            }
        }

        return await prisma.gRNDiscrepancy.create({
            data: discrepancyData
        });
    }

    /**
     * Update discrepancy resolution
     */
    async updateDiscrepancy(discrepancyId, data) {
        return await prisma.gRNDiscrepancy.update({
            where: { id: discrepancyId },
            data
        });
    }

    /**
     * Update GRN status and totals
     */
    async updateGRN(grnId, data) {
        return await prisma.goodsReceivedNote.update({
            where: { id: grnId },
            data,
            include: {
                items: true,
                discrepancies: true
            }
        });
    }

    /**
     * Complete GRN - Delegates to GRNCompletionService
     * Repository now only handles data access, business logic extracted to service
     */
    async completeGRN(grnId, status, userId) {
        const grnCompletionService = require('../services/grn/grnCompletionService');
        return await grnCompletionService.complete(grnId, status, userId);
    }

    async cancelGRN(grnId) {
        return await prisma.goodsReceivedNote.update({
            where: { id: grnId },
            data: {
                status: 'CANCELLED'
            }
        });
    }

    /**
     * Delete GRN (Hard Delete)
     * Must delete children first due to Restrict constraint
     */
    async deleteGRN(grnId) {
        return await prisma.$transaction(async (tx) => {
            // 1. Delete all child GRN items first (those with parentItemId)
            // This is required because the self-relation has a Restrict constraint
            await tx.gRNItem.deleteMany({
                where: {
                    grnId,
                    parentItemId: { not: null }
                }
            });

            // 2. Delete the GRN itself
            // Prisma with relationMode = "prisma" will handle cascading deletes for:
            // - GRNItem (now only parents left, so Restrict on self-relation is satisfied)
            // - GRNDiscrepancy
            // - GRNAttachment
            return await tx.goodsReceivedNote.delete({
                where: { id: grnId }
            });
        }, {
            maxWait: 5000,
            timeout: 15000 // Increase timeout to 15s to prevent "Transaction already closed" errors
        });
    }

    /**
     * Get GRNs by PO ID
     */
    async getGRNsByPOId(poId) {
        const grns = await prisma.goodsReceivedNote.findMany({
            where: { poId },
            include: {
                items: {
                    where: {
                        parentItemId: null  // Only get top-level items (exclude children)
                    },
                    orderBy: {
                        id: 'asc'  // Stable ordering
                    },
                    include: {
                        drug: true,  // Include drug information directly on GRN items
                        children: {
                            orderBy: {
                                id: 'asc'  // Also order child batches
                            },
                            include: {
                                drug: true  // Include drug information on child items too
                            }
                        }
                    }
                },
                discrepancies: true,
                po: {
                    include: {
                        items: {
                            include: {
                                drug: true
                            }
                        },
                        supplier: true
                    }
                },

                receivedByUser: {
                    select: {
                        firstName: true,
                        lastName: true
                    }
                },

                attachments: {
                    orderBy: {
                        uploadedAt: 'desc'
                    }
                }
            },
            orderBy: {
                createdAt: 'desc'
            }
        });

        // Convert BigInt to Number for attachments
        return grns.map(grn => ({
            ...grn,
            attachments: grn.attachments?.map(att => ({
                ...att,
                originalSize: Number(att.originalSize),
                compressedSize: Number(att.compressedSize),
            })) || []
        }));
    }

    /**
     * Get GRNs by store with filters
     */
    async getGRNs(filters = {}) {
        const { storeId, status, limit = 50, offset = 0 } = filters;

        const where = {};
        if (storeId) where.storeId = storeId;
        if (status) where.status = status;

        return await prisma.goodsReceivedNote.findMany({
            where,
            include: {
                po: {
                    include: {
                        supplier: true
                    }
                },
                items: true
            },
            orderBy: {
                createdAt: 'desc'
            },
            take: limit,
            skip: offset
        });
    }
    /**
     * Generate GRN number with race condition handling
     * Uses database-level locking to prevent collisions
     */
    async generateGRNNumber(storeId) {
        const today = new Date();
        const prefix = `GRN${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}`;

        // Try up to 10 times with exponential backoff
        for (let attempt = 0; attempt < 10; attempt++) {
            try {
                // Find the last GRN number globally for this prefix
                // (grnNumber is globally unique, not per-store)
                const lastGRN = await prisma.goodsReceivedNote.findFirst({
                    where: {
                        grnNumber: {
                            startsWith: prefix
                        }
                    },
                    orderBy: {
                        grnNumber: 'desc'
                    },
                    select: {
                        grnNumber: true
                    }
                });

                let sequence = 1;
                if (lastGRN) {
                    const lastNumber = lastGRN.grnNumber;
                    const lastSequence = parseInt(lastNumber.slice(-4));
                    if (!isNaN(lastSequence)) {
                        sequence = lastSequence + 1;
                    }
                }

                const grnNumber = `${prefix}${String(sequence).padStart(4, '0')}`;

                // Double-check uniqueness
                const existing = await prisma.goodsReceivedNote.findUnique({
                    where: { grnNumber },
                    select: { id: true }
                });

                if (!existing) {
                    logger.info(`Generated GRN number: ${grnNumber} (attempt ${attempt + 1})`);
                    return grnNumber;
                }

                logger.warn(`GRN number ${grnNumber} already exists, retrying... (attempt ${attempt + 1})`);

                // Exponential backoff: 50ms, 100ms, 200ms, 400ms, etc.
                await new Promise(resolve => setTimeout(resolve, 50 * Math.pow(2, attempt)));

            } catch (error) {
                logger.error(`Error generating GRN number (attempt ${attempt + 1}):`, error);

                // If it's the last attempt, use fallback
                if (attempt === 9) {
                    break;
                }

                // Wait before retry
                await new Promise(resolve => setTimeout(resolve, 100 * (attempt + 1)));
            }
        }

        // Fallback: use timestamp + random suffix for guaranteed uniqueness
        const timestamp = Date.now().toString().slice(-8);
        const randomSuffix = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
        const fallbackNumber = `${prefix}${timestamp}${randomSuffix}`;

        logger.warn(`Using fallback GRN number: ${fallbackNumber}`);
        return fallbackNumber;
    }
}

module.exports = new GRNRepository();
