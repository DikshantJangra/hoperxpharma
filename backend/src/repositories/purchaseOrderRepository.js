const prisma = require('../db/prisma');

/**
 * Purchase Order Repository - Data access layer for PO operations
 */
class PurchaseOrderRepository {
    /**
     * Find suppliers with pagination
     */
    async findSuppliers({ storeId, page = 1, limit = 20, search = '', status }) {
        if (!storeId) {
            throw new Error('storeId is required for findSuppliers');
        }

        const skip = (page - 1) * limit;

        const where = {
            storeId,
            deletedAt: null,
            ...(status && { status }),
            ...(search && {
                OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { contactName: { contains: search, mode: 'insensitive' } },
                    { gstin: { contains: search } },
                ],
            }),
        };

        const [suppliers, total] = await Promise.all([
            prisma.supplier.findMany({
                where,
                skip,
                take: limit,
                orderBy: { name: 'asc' },
            }),
            prisma.supplier.count({ where }),
        ]);

        return { suppliers, total };
    }

    /**
     * Find supplier by ID
     */
    async findSupplierById(id, storeId = null) {
        const where = {
            id,
            deletedAt: null,
            ...(storeId && { storeId })
        };

        return await prisma.supplier.findFirst({
            where,
            include: {
                licenses: true,
                purchaseOrders: {
                    where: storeId ? { storeId } : {},
                    take: 10,
                    orderBy: { createdAt: 'desc' },
                },
            },
        });
    }

    /**
     * Create supplier
     */
    async createSupplier(supplierData) {
        if (!supplierData.storeId) {
            throw new Error('storeId is required to create a supplier');
        }

        return await prisma.supplier.create({
            data: supplierData,
        });
    }

    /**
     * Update supplier
     */
    async updateSupplier(id, supplierData, storeId) {
        return await prisma.supplier.update({
            where: { id, ...(storeId && { storeId }) },
            data: supplierData,
        });
    }

    /**
     * Find purchase orders with pagination
     */
    async findPurchaseOrders({ storeId, page = 1, limit = 20, status, supplierId }) {
        const pageNum = parseInt(page);
        const limitNum = parseInt(limit);
        const skip = (pageNum - 1) * limitNum;

        // Handle comma-separated status values
        const statusFilter = status
            ? (status.includes(',')
                ? { in: status.split(',').map(s => s.trim()) }
                : status)
            : undefined;

        const where = {
            storeId,
            deletedAt: null,
            ...(statusFilter && { status: statusFilter }),
            ...(supplierId && { supplierId }),
        };

        const [orders, total] = await Promise.all([
            prisma.purchaseOrder.findMany({
                where,
                skip,
                take: limitNum,
                include: {
                    supplier: true,
                    items: {
                        include: {
                            drug: true,
                        },
                    },
                },
                orderBy: { createdAt: 'desc' },
            }),
            prisma.purchaseOrder.count({ where }),
        ]);

        return { orders, total };
    }

    /**
     * Find PO by ID
     */
    async findPOById(id) {
        return await prisma.purchaseOrder.findFirst({
            where: { id, deletedAt: null },
            include: {
                supplier: true,
                items: {
                    include: {
                        drug: true,
                    },
                },
                receipts: true,
                store: true,
                attachments: {
                    orderBy: {
                        uploadedAt: 'desc'
                    }
                },
            },
        });
    }

    /**
     * Generate PO number with race condition handling
     */
    async generatePONumber(storeId) {
        const today = new Date();
        const prefix = `PO${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}`;

        // Try up to 5 times to generate a unique PO number
        for (let attempt = 0; attempt < 5; attempt++) {
            const lastPO = await prisma.purchaseOrder.findFirst({
                where: {
                    storeId,
                    poNumber: {
                        startsWith: prefix,
                    },
                },
                orderBy: { createdAt: 'desc' },
            });

            let sequence = 1;
            if (lastPO) {
                const lastSequence = parseInt(lastPO.poNumber.slice(-4));
                sequence = lastSequence + 1;
            }

            const poNumber = `${prefix}${String(sequence).padStart(4, '0')}`;

            // Check if this number already exists
            const existing = await prisma.purchaseOrder.findUnique({
                where: { poNumber },
                select: { id: true }
            });

            if (!existing) {
                return poNumber;
            }

            // If it exists, add a small delay and retry
            await new Promise(resolve => setTimeout(resolve, 50 * (attempt + 1)));
        }

        // Fallback: use timestamp-based unique number
        const timestamp = Date.now().toString().slice(-6);
        return `${prefix}${timestamp}`;
    }

    async _resolveOrCreateDrug(tx, storeId, item) {
        const targetDrugId = item.drugId;

        let drug = targetDrugId
            ? await tx.drug.findFirst({
                where: {
                    OR: [
                        { id: targetDrugId, storeId },
                        { storeId, canonicalId: targetDrugId }
                    ]
                }
            })
            : null;

        if (!drug && item.description) {
            const name = item.description.split(' - ')[0].trim();
            if (name) {
                drug = await tx.drug.findFirst({
                    where: {
                        storeId,
                        name: { equals: name, mode: 'insensitive' }
                    }
                });
            }
        }

        if (!drug) {
            const description = item.description || 'Unknown Medicine';
            const parts = description.split(' - ');
            const name = (parts[0] || 'Unknown Medicine').trim();
            const composition = (parts[1] || '').trim();
            const medicineMaster = targetDrugId
                ? await tx.medicineMaster.findUnique({ where: { id: targetDrugId } })
                : null;

            drug = await tx.drug.create({
                data: {
                    name: medicineMaster?.name || name,
                    genericName: medicineMaster?.genericName || composition || name,
                    manufacturer: medicineMaster?.manufacturerName || '',
                    form: medicineMaster?.form || 'Unknown',
                    strength: medicineMaster?.strength || '',
                    gstRate: Number(item.gstRate ?? item.gstPercent ?? medicineMaster?.defaultGstRate ?? 12),
                    storeId,
                    canonicalId: medicineMaster ? medicineMaster.id : null,
                }
            });
        }

        return drug;
    }

    /**
     * Create purchase order with items
     */
    async createPO(poData, items) {
        return await prisma.$transaction(async (tx) => {
            const po = await tx.purchaseOrder.create({
                data: poData,
            });

            // For each item, ensure the drug exists in the Drug table
            const itemsWithValidDrugs = await Promise.all(
                items.map(async (item) => {
                    const drug = await this._resolveOrCreateDrug(tx, poData.storeId, item);
                    return {
                        ...item,
                        drugId: drug.id,
                    };
                })
            );

            // Create all PO items
            const poItems = await Promise.all(
                itemsWithValidDrugs.map((item) => {
                    const qty = item.quantity || item.qty || 0;
                    const unitPrice = Number(item.unitPrice || item.pricePerUnit || 0);
                    const discountPercent = Number(item.discountPercent ?? item.discount ?? 0);
                    const gstPercent = Number(item.gstPercent ?? item.gstRate ?? 0);
                    const isGstInclusive = item.isGstInclusive || false;

                    const gross = qty * unitPrice * (1 - discountPercent / 100);
                    const lineNet = isGstInclusive && gstPercent > 0
                        ? gross / (1 + gstPercent / 100)
                        : gross;
                    const lineTotal = lineNet + (lineNet * gstPercent / 100);

                    return tx.purchaseOrderItem.create({
                        data: {
                            poId: po.id,
                            drugId: item.drugId,
                            quantity: qty,
                            unitPrice,
                            discountPercent,
                            gstPercent,
                            packUnit: item.packUnit || 'Strip',
                            packSize: item.packSize || 1,
                            isGstInclusive,
                            lineTotal: Math.round(lineTotal * 100) / 100,
                        },
                    });
                })
            );

            return { po, items: poItems };
        }, {
            maxWait: 10000,
            timeout: 15000,
        });
    }


    /**
     * Update purchase order and items
     */
    async updatePO(id, poData, items) {
        return await prisma.$transaction(async (tx) => {
            // Update PO details
            const po = await tx.purchaseOrder.update({
                where: { id },
                data: poData,
            });

            if (items === undefined) {
                return { po, items: undefined };
            }

            // Replace line items only when the request explicitly includes them.
            await tx.purchaseOrderItem.deleteMany({ where: { poId: id } });

            const targetStoreId = poData.storeId || po.storeId;
            const itemsWithValidDrugs = await Promise.all(
                items.map(async (item) => {
                    const drug = await this._resolveOrCreateDrug(tx, targetStoreId, item);
                    return { ...item, drugId: drug.id };
                })
            );

            // Create new items with validated drugIds
            const poItems = await Promise.all(
                itemsWithValidDrugs.map((item) => {
                    const qty = item.quantity || item.qty || 0;
                    const unitPrice = Number(item.unitPrice || item.pricePerUnit || 0);
                    const discountPercent = Number(item.discountPercent ?? item.discount ?? 0);
                    const gstPercent = Number(item.gstPercent ?? item.gstRate ?? 0);
                    const isGstInclusive = item.isGstInclusive || false;

                    const gross = qty * unitPrice * (1 - discountPercent / 100);
                    const lineNet = isGstInclusive && gstPercent > 0
                        ? gross / (1 + gstPercent / 100)
                        : gross;
                    const lineTotal = lineNet + (lineNet * gstPercent / 100);

                    return tx.purchaseOrderItem.create({
                        data: {
                            poId: po.id,
                            drugId: item.drugId,
                            quantity: qty,
                            unitPrice,
                            discountPercent,
                            gstPercent,
                            packUnit: item.packUnit || 'Strip',
                            packSize: item.packSize || 1,
                            isGstInclusive,
                            lineTotal: Math.round(lineTotal * 100) / 100,
                        },
                    });
                })
            );

            return { po, items: poItems };
        });
    }


    /**
     * Update PO status
     */
    async updatePOStatus(id, status, approvedBy = null, additionalData = {}) {
        return await prisma.purchaseOrder.update({
            where: { id },
            data: {
                status,
                ...additionalData,
                ...(approvedBy && { approvedBy, approvedAt: new Date() }),
            },
        });
    }

    /**
     * Create PO receipt and update inventory
     */
    async createReceipt(receiptData) {
        return await prisma.$transaction(async (tx) => {
            const { storeId, supplierId, ...receiptRecord } = receiptData;
            const receipt = await tx.pOReceipt.create({
                data: receiptRecord,
            });

            const po = await tx.purchaseOrder.findUnique({
                where: { id: receiptData.poId },
                include: { items: true },
            });
            if (!po) {
                throw new Error('Purchase order not found');
            }

            // Create inventory batches, link movements to those batches, and update receipt totals atomically.
            const receivedByPoItem = new Map();
            const startingReceivedByPoItem = new Map(
                po.items.map((item) => [item.id, item.receivedQty || 0])
            );
            for (const item of receiptData.itemsReceived) {
                const poItem = po.items.find((candidate) =>
                    candidate.drugId === item.drugId &&
                    (!item.purchaseOrderItemId || candidate.id === item.purchaseOrderItemId) &&
                    candidate.quantity - (startingReceivedByPoItem.get(candidate.id) || 0) -
                        (receivedByPoItem.get(candidate.id) || 0) > 0
                );
                if (!poItem) {
                    throw new Error(`Received item ${item.drugId} is not on this purchase order or is already fully received`);
                }

                const quantityRemaining = poItem.quantity - (startingReceivedByPoItem.get(poItem.id) || 0) -
                    (receivedByPoItem.get(poItem.id) || 0);
                if (item.quantityReceived > quantityRemaining) {
                    throw new Error(`Received quantity for ${item.drugId} exceeds the remaining ordered quantity (${quantityRemaining})`);
                }

                const batch = await tx.inventoryBatch.create({
                    data: {
                        storeId,
                        drugId: item.drugId,
                        batchNumber: item.batchNumber,
                        expiryDate: item.expiryDate,
                        baseUnitQuantity: item.quantityReceived,
                        mrp: item.mrp,
                        purchasePrice: item.purchasePrice,
                        supplierId,
                    },
                });

                await tx.stockMovement.create({
                    data: {
                        batchId: batch.id,
                        movementType: 'IN',
                        baseUnitQuantity: item.quantityReceived,
                        quantity: item.quantityReceived,
                        reason: 'Purchase Order Receipt',
                        referenceType: 'purchase',
                        referenceId: receiptData.poId,
                    },
                });

                receivedByPoItem.set(
                    poItem.id,
                    (receivedByPoItem.get(poItem.id) || 0) + item.quantityReceived
                );
                const receivedQty = (startingReceivedByPoItem.get(poItem.id) || 0) +
                    (receivedByPoItem.get(poItem.id) || 0);
                await tx.purchaseOrderItem.update({
                    where: { id: poItem.id },
                    data: { receivedQty },
                });
            }

            const fullyReceived = po.items.every((item) =>
                (startingReceivedByPoItem.get(item.id) || 0) + (receivedByPoItem.get(item.id) || 0) >= item.quantity
            );
            const newStatus = fullyReceived ? 'RECEIVED' : 'PARTIALLY_RECEIVED';

            await tx.purchaseOrder.update({
                where: { id: po.id },
                data: { status: newStatus },
            });

            return receipt;
        });
    }

    /**
     * Get PO statistics
     */
    async getPOStats(storeId) {
        const result = await prisma.$queryRaw`
      SELECT 
        COUNT(*)::int as "totalPOs",
        COUNT(CASE WHEN status = 'PENDING_APPROVAL' THEN 1 END)::int as "pendingApproval",
        COUNT(CASE WHEN status IN ('DRAFT', 'PENDING_APPROVAL') THEN 1 END)::int as "pendingPOs",
        COUNT(CASE WHEN status = 'APPROVED' THEN 1 END)::int as "approvedPOs",
        COUNT(CASE WHEN status = 'SENT' THEN 1 END)::int as "sent",
        COUNT(CASE WHEN status = 'PARTIALLY_RECEIVED' THEN 1 END)::int as "partiallyReceived",
        COUNT(CASE WHEN status = 'RECEIVED' THEN 1 END)::int as "receivedPOs",
        COALESCE(SUM(total), 0)::float as "totalValue"
      FROM "PurchaseOrder"
      WHERE "storeId" = ${storeId}
        AND "deletedAt" IS NULL
    `;

        const row = result[0] || {};
        return {
            totalPOs: Number(row.totalPOs || 0),
            pendingApproval: Number(row.pendingApproval || 0),
            pendingPOs: Number(row.pendingPOs || 0),
            approvedPOs: Number(row.approvedPOs || 0),
            sent: Number(row.sent || 0),
            partiallyReceived: Number(row.partiallyReceived || 0),
            receivedPOs: Number(row.receivedPOs || 0),
            totalValue: Number(row.totalValue || 0),
        };
    }

    /**
     * Get last purchase price for a drug from a specific supplier
     */
    async getLastPurchasePrice(drugId, supplierId) {
        if (!supplierId) return null;

        const lastItem = await prisma.purchaseOrderItem.findFirst({
            where: {
                drugId,
                po: {
                    supplierId,
                    status: { in: ['SENT', 'RECEIVED', 'PARTIALLY_RECEIVED', 'CLOSED'] },
                    deletedAt: null
                }
            },
            orderBy: {
                po: {
                    createdAt: 'desc'
                }
            },
            select: {
                unitPrice: true,
                quantity: true
            }
        });

        return lastItem;
    }

    /**
     * Template Methods
     */

    async findTemplates(storeId, { isActive = true, limit = 50 } = {}) {
        return await prisma.pOTemplate.findMany({
            where: {
                storeId,
                isActive,
                deletedAt: null
            },
            include: {
                items: {
                    include: {
                        drug: {
                            select: {
                                id: true,
                                name: true,
                                strength: true,
                                form: true
                            }
                        }
                    }
                }
            },
            orderBy: [
                { lastUsedAt: 'desc' },
                { usageCount: 'desc' },
                { createdAt: 'desc' }
            ],
            take: limit
        });
    }

    async findTemplateById(id) {
        return await prisma.pOTemplate.findUnique({
            where: { id },
            include: {
                items: {
                    include: {
                        drug: {
                            select: {
                                id: true,
                                name: true,
                                strength: true,
                                form: true,
                                gstRate: true
                            }
                        }
                    }
                }
            }
        });
    }

    async createTemplate(templateData) {
        const { items, ...templateInfo } = templateData;

        return await prisma.pOTemplate.create({
            data: {
                ...templateInfo,
                items: {
                    create: items.map(item => ({
                        drugId: item.drugId,
                        quantity: item.quantity,
                        unitPrice: item.unitPrice,
                        discountPercent: item.discountPercent || 0
                    }))
                }
            },
            include: {
                items: {
                    include: {
                        drug: {
                            select: {
                                id: true,
                                name: true,
                                strength: true,
                                form: true
                            }
                        }
                    }
                }
            }
        });
    }

    async updateTemplate(id, templateData) {
        const { items, ...templateInfo } = templateData;

        // If items are provided, replace all items
        if (items) {
            await prisma.$transaction(async (tx) => {
                // Delete existing items
                await tx.pOTemplateItem.deleteMany({
                    where: { templateId: id }
                });

                // Update template and create new items
                await tx.pOTemplate.update({
                    where: { id },
                    data: {
                        ...templateInfo,
                        items: {
                            create: items.map(item => ({
                                drugId: item.drugId,
                                quantity: item.quantity,
                                unitPrice: item.unitPrice,
                                discountPercent: item.discountPercent || 0
                            }))
                        }
                    }
                });
            });
        } else {
            // Just update template info
            await prisma.pOTemplate.update({
                where: { id },
                data: templateInfo
            });
        }

        return await this.findTemplateById(id);
    }

    async deleteTemplate(id) {
        return await prisma.pOTemplate.update({
            where: { id },
            data: {
                deletedAt: new Date(),
                isActive: false
            }
        });
    }

    /**
     * Delete purchase order
     */
    async deletePO(id) {
        return await prisma.$transaction(async (tx) => {
            // Delete all PO items first (foreign key constraint)
            await tx.purchaseOrderItem.deleteMany({
                where: { poId: id },
            });

            // Delete the purchase order
            await tx.purchaseOrder.delete({
                where: { id },
            });
        });
    }

    async updateTemplateUsage(id) {
        return await prisma.pOTemplate.update({
            where: { id },
            data: {
                usageCount: { increment: 1 },
                lastUsedAt: new Date()
            }
        });
    }
}

module.exports = new PurchaseOrderRepository();
