
const logger = require('../config/logger');
const { buildOrderBy } = require('../utils/queryParser');

const prisma = require('../db/prisma');


/**
 * Inventory Repository - Data access layer for inventory operations
 */
class InventoryRepository {
    async findDrugs({
        page = 1,
        limit = 20,
        search = '',
        storeId,
        sortConfig,
        stockStatus = [],
        expiryWindow = [],
        storage = []
    }) {
        const pageNum = parseInt(page);
        const limitNum = parseInt(limit);
        const skip = (pageNum - 1) * limitNum;

        let searchBatchId = null;
        if (search && search.includes('"batchId"')) {
            try {
                const qr = JSON.parse(search);
                if (qr.batchId) searchBatchId = qr.batchId;
            } catch (e) {
                // Ignore invalid JSON
            }
        }

        const where = {
            storeId,
            ...(search && {
                OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { manufacturer: { contains: search, mode: 'insensitive' } },
                    { hsnCode: { contains: search } },
                    {
                        inventory: {
                            some: {
                                OR: [
                                    { batchNumber: { contains: search, mode: 'insensitive' } },
                                    { manufacturerBarcode: { contains: search, mode: 'insensitive' } },
                                    ...(searchBatchId ? [{ id: searchBatchId }] : [])
                                ],
                                storeId,
                                deletedAt: null
                            }
                        }
                    }
                ],
            }),
        };

        // Add storage filters based on schedule field
        if (storage && storage.length > 0) {
            const scheduleConditions = [];
            if (storage.includes('schedule_h')) {
                scheduleConditions.push({ schedule: 'H' });
            }
            if (storage.includes('controlled')) {
                scheduleConditions.push({ schedule: { in: ['H1', 'X'] } });
            }
            // Note: cold_chain and ambient filters are not supported as the Drug model
            // doesn't have a requiresColdStorage field
            if (scheduleConditions.length > 0) {
                where.OR = where.OR || [];
                where.OR.push(...scheduleConditions);
            }
        }


        // Build dynamic orderBy
        const orderBy = buildOrderBy(sortConfig, { name: 'asc' });

        const [drugs, total] = await Promise.all([
            prisma.drug.findMany({
                where,
                skip,
                take: limitNum,
                orderBy,
                include: {
                    inventory: {
                        where: {
                            storeId,
                            deletedAt: null // Exclude soft-deleted batches
                        },
                        orderBy: { expiryDate: 'asc' },
                        include: {
                            movements: {
                                orderBy: { createdAt: 'desc' },
                                take: 10
                            }
                        }
                    }
                }
            }),
            prisma.drug.count({ where }),
        ]);

        // Post-process for stock status and expiry filters
        let filteredDrugs = drugs;

        // Apply stock status filters
        if (stockStatus && stockStatus.length > 0) {
            filteredDrugs = filteredDrugs.filter(drug => {
                const totalStock = drug.inventory?.reduce((sum, batch) => sum + (batch.baseUnitQuantity || 0), 0) || 0;
                const lowStockThreshold = drug.lowStockThreshold || 10;

                return stockStatus.some(status => {
                    if (status === 'zero_stock') return totalStock === 0;
                    if (status === 'in_stock') return totalStock > lowStockThreshold;
                    if (status === 'out_of_stock') return totalStock === 0;
                    if (status === 'low_stock') return totalStock > 0 && totalStock <= lowStockThreshold;
                    if (status === 'overstocked') return totalStock > lowStockThreshold * 3;
                    return false;
                });
            });
        }

        // Apply expiry window filters
        if (expiryWindow && expiryWindow.length > 0) {
            filteredDrugs = filteredDrugs.filter(drug => {
                if (!drug.inventory || drug.inventory.length === 0) return false;

                return drug.inventory.some(batch => {
                    const daysToExpiry = Math.floor(
                        (new Date(batch.expiryDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)
                    );

                    return expiryWindow.some(window => {
                        if (window === '<7days') return daysToExpiry < 7 && daysToExpiry >= 0;
                        if (window === '<30days') return daysToExpiry < 30 && daysToExpiry >= 0;
                        if (window === '30-90days') return daysToExpiry >= 30 && daysToExpiry <= 90;
                        if (window === '>90days') return daysToExpiry > 90;
                        return false;
                    });
                });
            });
        }

        // IMPORTANT: Filter out drugs with no active batches (all batches deleted)
        // UNLESS the user is looking for zero stock or out of stock items
        const isLookingForOutOfStock = stockStatus.includes('zero_stock') || stockStatus.includes('out_of_stock');

        filteredDrugs = filteredDrugs.filter(drug => {
            if (isLookingForOutOfStock) return true;
            return drug.inventory && drug.inventory.length > 0;
        });

        return {
            drugs: filteredDrugs,
            total: filteredDrugs.length
        };
    }

    /**
     * Find drug by ID
     */
    async findDrugById(id) {
        const drug = await prisma.drug.findUnique({
            where: { id },
            include: {
                inventory: {
                    where: { deletedAt: null },
                    orderBy: { expiryDate: 'asc' },
                    include: {
                        movements: {
                            orderBy: { createdAt: 'desc' },
                            take: 10, // Last 10 movements per batch
                        },
                    },
                },
            },
        });

        if (!drug) {
            logger.warn(`findDrugById: Drug not found for id=${id}`);
            return null;
        }

        logger.info(`findDrugById: Found drug ${drug.name} with ${drug.inventory?.length || 0} batches`);

        // Fetch suppliers for batches that have supplierId
        const batchesWithSuppliers = await Promise.all(
            drug.inventory.map(async (batch) => {
                if (batch.supplierId) {
                    const supplier = await prisma.supplier.findUnique({
                        where: { id: batch.supplierId },
                        select: {
                            id: true,
                            name: true,
                            contactName: true,
                            phoneNumber: true,
                        },
                    });
                    return { ...batch, supplier };
                }
                return { ...batch, supplier: null };
            })
        );

        return { ...drug, inventory: batchesWithSuppliers };
    }

    /**
     * Find multiple drugs by IDs with their inventory and unit configurations
     * Useful for refreshing stock in UI grids like POS Quick Actions
     */
    async findDrugsByIds(ids, storeId) {
        if (!ids || ids.length === 0) return [];

        return await prisma.drug.findMany({
            where: {
                id: { in: ids },
                storeId
            },
            include: {
                inventory: {
                    where: {
                        storeId,
                        deletedAt: null
                    },
                    orderBy: { expiryDate: 'asc' }
                }
            }
        });
    }

    /**
     * Find drug by name and manufacturer for duplicate detection
     */
    async findDrugByNameAndManufacturer(name, manufacturer, storeId) {
        return await prisma.drug.findFirst({
            where: {
                name: { equals: name, mode: 'insensitive' },
                manufacturer: { equals: manufacturer, mode: 'insensitive' },
                storeId: storeId
            }
        });
    }

    /**
     * Helper to sanitize drug data
     */
    _sanitizeDrugData(data) {
        const {
            storeId, name, genericName, manufacturer, rxcui, strength, form, defaultUnit, schedule,
            requiresPrescription, hsnCode, gstRate, lowStockThreshold, description, lastSyncedAt, createdAt, updatedAt
        } = data;
        return {
            storeId, name, genericName, manufacturer, rxcui, strength, form, defaultUnit, schedule,
            requiresPrescription, hsnCode, gstRate, lowStockThreshold, description, lastSyncedAt, createdAt, updatedAt
        };
    }

    /**
     * Create drug
     */
    async createDrug(drugData) {
        // Only strip out undefined fields so Prisma can use DB defaults
        const cleanData = Object.fromEntries(
            Object.entries(this._sanitizeDrugData(drugData)).filter(([_, v]) => v !== undefined)
        );
        return await prisma.drug.create({
            data: cleanData,
        });
    }

    /**
     * Update drug
     */
    async updateDrug(id, drugData) {
        const cleanData = Object.fromEntries(
            Object.entries(this._sanitizeDrugData(drugData)).filter(([_, v]) => v !== undefined)
        );
        return await prisma.drug.update({
            where: { id },
            data: cleanData,
        });
    }

    /**
     * Delete drug
     */
    async deleteDrug(id) {
        return await prisma.drug.delete({
            where: { id },
        });
    }

    /**
     * Find inventory batches for a store
     */
    async findBatches({ storeId, page = 1, limit = 20, drugId, expiringBefore, search, minQuantity }) {
        const pageNum = parseInt(page);
        const limitNum = parseInt(limit);
        const skip = (pageNum - 1) * limitNum;

        const where = {
            deletedAt: null,
            // If drugId is provided, scope by the Drug's storeId (safer if batch.storeId is desynced)
            // If no drugId, strict scope by Batch's storeId
            ...(drugId
                ? { drug: { storeId } }
                : { storeId }
            ),
            ...(drugId && { drugId }),
            ...(expiringBefore && { expiryDate: { lte: expiringBefore } }),
            ...(minQuantity !== undefined && minQuantity !== null && minQuantity !== '' && { baseUnitQuantity: { gte: parseInt(minQuantity) } }),
            ...(search && {
                OR: [
                    { batchNumber: { contains: search, mode: 'insensitive' } },
                    { drug: { name: { contains: search, mode: 'insensitive' } } },
                ],
            }),
        };

        if (drugId) {
            console.log('🔍 [Repo] findBatches DEBUG:', {
                storeId,
                drugId,
                whereClause: JSON.stringify(where, null, 2)
            });
        }

        const [batches, total] = await Promise.all([
            prisma.inventoryBatch.findMany({
                where,
                skip,
                take: limitNum,
                include: {
                    drug: true,
                    movements: {
                        orderBy: { createdAt: 'desc' },
                        take: 10, // Last 10 movements
                    },
                },
                orderBy: { expiryDate: 'asc' },
            }),
            prisma.inventoryBatch.count({ where }),
        ]);

        // Fetch suppliers for batches
        const batchesWithSuppliers = await Promise.all(
            batches.map(async (batch) => {
                if (batch.supplierId) {
                    const supplier = await prisma.supplier.findUnique({
                        where: { id: batch.supplierId },
                        select: {
                            id: true,
                            name: true,
                            contactName: true,
                            phoneNumber: true,
                        },
                    });
                    return { ...batch, supplier };
                }
                return { ...batch, supplier: null };
            })
        );

        return { batches: batchesWithSuppliers, total };
    }

    /**
     * Find batch by ID
     */
    async findBatchById(id) {
        return await prisma.inventoryBatch.findUnique({
            where: { id, deletedAt: null },
            include: {
                drug: true,
                movements: {
                    orderBy: { createdAt: 'desc' },
                    take: 10,
                },
            },
        });
    }

    /**
     * Helper to sanitize batch data
     */
    _sanitizeBatchData(data) {
        const {
            storeId, drugId, batchNumber, baseUnitQuantity, expiryDate, purchasePrice, mrp, supplierId, location,
            quantity, receivedUnit, tabletsPerStrip, packSize, // Include both old and new field names
            createdAt, updatedAt, deletedAt
        } = data;

        // FIX BUG #2: Use baseUnitQuantity as authoritative field
        // quantityInStock is deprecated - only use for legacy data compatibility
        
        // Determine the authoritative quantity
        let authoritativeQuantity = baseUnitQuantity;
        if (authoritativeQuantity === undefined || authoritativeQuantity === null) {
            // Fall back to quantity if baseUnitQuantity not provided
            authoritativeQuantity = quantity;
        }

        // Normalize packSize - accept both tabletsPerStrip and packSize
        const normalizedPackSize = packSize !== undefined ? packSize : (tabletsPerStrip || 1);

        return {
            storeId, drugId, batchNumber, 
            // baseUnitQuantity is the authoritative field
            baseUnitQuantity: authoritativeQuantity, 
            expiryDate, purchasePrice, mrp, supplierId, location,
            receivedUnit, 
            // Use packSize as the normalized field name (not tabletsPerStrip)
            tabletsPerStrip: normalizedPackSize,
            packSize: normalizedPackSize,
            createdAt, updatedAt, deletedAt
        };
    }

    /**
     * Create inventory batch
     */
    async createBatch(batchData) {
        console.log('🟠 REPOSITORY: Received batch data:', {
            receivedUnit: batchData.receivedUnit,
            tabletsPerStrip: batchData.tabletsPerStrip,
            quantity: batchData.quantity,
            baseUnitQuantity: batchData.baseUnitQuantity
        });
        
        const sanitized = this._sanitizeBatchData(batchData);
        console.log('🟠 REPOSITORY: After sanitization:', {
            receivedUnit: sanitized.receivedUnit,
            tabletsPerStrip: sanitized.tabletsPerStrip,
            quantityInStock: sanitized.quantityInStock,
            baseUnitQuantity: sanitized.baseUnitQuantity
        });
        
        // Only strip out undefined fields so Prisma can use DB defaults
        const cleanData = Object.fromEntries(
            Object.entries(sanitized).filter(([_, v]) => v !== undefined)
        );
        
        console.log('🟠 REPOSITORY: After filtering undefined:', {
            receivedUnit: cleanData.receivedUnit,
            tabletsPerStrip: cleanData.tabletsPerStrip,
            quantityInStock: cleanData.quantityInStock,
            baseUnitQuantity: cleanData.baseUnitQuantity
        });
        
        return await prisma.inventoryBatch.create({
            data: cleanData,
            include: {
                drug: true,
            },
        });
    }

    /**
     * Update batch quantity
     */
    async updateBatchQuantity(id, baseUnitQuantity, tx = null) {
        const client = tx || prisma;
        return await client.inventoryBatch.update({
            where: { id },
            data: { baseUnitQuantity },
        });
    }

    /**
     * Update batch location
     */
    async updateBatchLocation(id, location) {
        return await prisma.inventoryBatch.update({
            where: { id },
            data: { location },
        });
    }

    /**
     * Update generic batch details
     */
    async updateBatch(id, data) {
        return await prisma.inventoryBatch.update({
            where: { id },
            data
        });
    }

    /**
     * Delete batch (soft delete)
     */
    async deleteBatch(id, userId) {
        return await prisma.inventoryBatch.update({
            where: { id },
            data: {
                deletedAt: new Date()
            },
        });
    }

    /**
     * Create stock movement
     */
    async createStockMovement(movementData) {
        return await prisma.stockMovement.create({
            data: movementData,
        });
    }

    /**
     * Get low stock items
     */
    async getLowStockItems(storeId) {
        logger.info(`🔍 Repository: fetching low stock items for store: ${storeId}`);
        try {
            const result = await prisma.$queryRaw`
SELECT
d.id as "drugId",
    d.name,
    d."lowStockThreshold",
        SUM(ib."baseUnitQuantity") as "totalStock"
                FROM "Drug" d
                INNER JOIN "InventoryBatch" ib ON ib."drugId" = d.id
                WHERE ib."storeId" = ${storeId}
                    AND ib."deletedAt" IS NULL
                GROUP BY d.id, d.name, d."lowStockThreshold"
                HAVING SUM(ib."baseUnitQuantity") <= COALESCE(d."lowStockThreshold", 10)
                ORDER BY "totalStock" ASC
            `;
            logger.info(`🔍 Repository: Found ${result.length} low stock items`);

            return result.map(item => ({
                ...item,
                totalStock: Number(item.totalStock)
            }));
        } catch (error) {
            logger.error('❌ Repository: Error fetching low stock items:', error);
            throw error;
        }
    }

    /**
     * Get expiring items
     */
    async getExpiringItems(storeId, daysAhead = 90) {
        const expiryDate = new Date();
        expiryDate.setDate(expiryDate.getDate() + daysAhead);

        return await prisma.inventoryBatch.findMany({
            where: {
                storeId,
                deletedAt: null,
                expiryDate: {
                    lte: expiryDate,
                    gte: new Date(),
                },
                baseUnitQuantity: { gt: 0 },
            },
            include: {
                drug: true,
            },
            orderBy: { expiryDate: 'asc' },
        });
    }

    /**
     * Get inventory value
     */
    async getInventoryValue(storeId) {
        const result = await prisma.$queryRaw`
SELECT
SUM(ib."baseUnitQuantity" * ib."purchasePrice") as "totalValue",
    COUNT(DISTINCT ib."drugId") as "uniqueDrugs",
    SUM(ib."baseUnitQuantity") as "totalUnits"
      FROM "InventoryBatch" ib
      WHERE ib."storeId" = ${storeId}
        AND ib."deletedAt" IS NULL
    `;

        const data = result[0];
        console.log('🔍 Repo getInventoryValue raw result:', data);
        return {
            totalValue: data.totalValue ? Number(data.totalValue) : 0,
            uniqueDrugs: data.uniqueDrugs ? Number(data.uniqueDrugs) : 0,
            totalUnits: data.totalUnits ? Number(data.totalUnits) : 0
        };
    }

    /**
     * Find batches by drug for FIFO/FEFO
     */
    async findBatchesForDispense(storeId, drugId, quantity) {
        return await prisma.inventoryBatch.findMany({
            where: {
                storeId,
                drugId,
                deletedAt: null,
                baseUnitQuantity: { gt: 0 },
            },
            orderBy: [
                { expiryDate: 'asc' }, // FEFO - First Expiry First Out
                { createdAt: 'asc' },  // FIFO - First In First Out
            ],
        });
    }

    async searchDrugsWithStock(storeId, searchTerm) {
        logger.info('🔍 POS Search - StoreId:', storeId, 'SearchTerm:', searchTerm);

        let searchBatchId = null;
        if (searchTerm.includes('"batchId"')) {
            try {
                const qr = JSON.parse(searchTerm);
                if (qr.batchId) searchBatchId = qr.batchId;
            } catch (e) {
                // Ignore invalid JSON
            }
        }

        // Search drugs that belong to this store and have inventory
        const drugs = await prisma.drug.findMany({
            where: {
                storeId,
                OR: [
                    { name: { contains: searchTerm, mode: 'insensitive' } },
                    { manufacturer: { contains: searchTerm, mode: 'insensitive' } },
                    {
                        inventory: {
                            some: {
                                OR: [
                                    { batchNumber: { contains: searchTerm, mode: 'insensitive' } },
                                    { manufacturerBarcode: { contains: searchTerm, mode: 'insensitive' } },
                                    ...(searchBatchId ? [{ id: searchBatchId }] : [])
                                ],
                                storeId,
                                deletedAt: null
                            }
                        }
                    }
                ],
            },
            take: 20,
            orderBy: { name: 'asc' },
            include: {
                inventory: {
                    where: {
                        storeId,
                        deletedAt: null,
                        // If it's a specific batch/barcode search, filter batches. 
                        // If it looks like a generic name search, show all batches (let frontend decide).
                        // To keep it simple: if the searchTerm matches name/manufacturer, show all batches.
                        // Otherwise (or additionally), show batches that match the searchTerm.
                    },
                    orderBy: {
                        expiryDate: 'asc'
                    }
                }
            }
        });

        // Optimization: Filter batches in JS if we want to be very specific about "only show matching batch"
        // strictly when searching by batch number.
        const filteredDrugs = drugs.map(drug => {
            const drugMatches =
                drug.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                (drug.manufacturer && drug.manufacturer.toLowerCase().includes(searchTerm.toLowerCase()));

            if (drugMatches) return drug; // Return all batches if drug itself matched

            // Otherwise, filter batches to only those that matched the search term
            const matchingBatches = drug.inventory.filter(batch =>
                batch.batchNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
                (batch.manufacturerBarcode && batch.manufacturerBarcode.toLowerCase().includes(searchTerm.toLowerCase())) ||
                (searchBatchId && batch.id === searchBatchId)
            );

            return { ...drug, inventory: matchingBatches };
        });

        logger.info('🔍 POS Search - Found drugs:', filteredDrugs.length);
        return filteredDrugs;
    }

    /**
     * Get batches with supplier information for a drug
     */
    async getBatchesWithSuppliers(drugId) {
        const batches = await prisma.inventoryBatch.findMany({
            where: {
                drugId,
                deletedAt: null,
            },
            include: {
                movements: {
                    orderBy: { createdAt: 'desc' },
                    take: 5,
                },
            },
            orderBy: { expiryDate: 'asc' },
        });

        // Fetch suppliers for batches that have supplierId
        const batchesWithSuppliers = await Promise.all(
            batches.map(async (batch) => {
                if (batch.supplierId) {
                    const supplier = await prisma.supplier.findUnique({
                        where: { id: batch.supplierId },
                        select: {
                            id: true,
                            name: true,
                            contactName: true,
                            phoneNumber: true,
                        },
                    });
                    return { ...batch, supplier };
                }
                return { ...batch, supplier: null };
            })
        );

        return batchesWithSuppliers;
    }

    /**
     * Find the most recently created or updated batch for a drug in a store
     * Used for smart pre-filling of GRN
     */
    async findLatestBatchForDrug(storeId, drugId) {
        // Fetch last 5 batches to find the most recent data
        // We do this because the absolute latest batch might have missing data (e.g. no barcode),
        // but a slightly older batch might have it. We want the "best" recent suggestions.
        const batches = await prisma.inventoryBatch.findMany({
            where: {
                storeId,
                drugId,
                deletedAt: null
            },
            orderBy: {
                createdAt: 'desc'
            },
            take: 5
        });

        if (batches.length === 0) {
            console.log(`[InvRepo] No previous batches found for drug ${drugId}`);
            return null;
        }

        const latestBatch = batches[0];
        // Find the most recent barcode (it might be in the 2nd or 3rd batch if the latest lacked it)
        const batchWithBarcode = batches.find(b => b.manufacturerBarcode && b.manufacturerBarcode.trim() !== '');

        // Construct a "smart" result that combines the latest info
        const smartResult = {
            ...latestBatch, // Keep all standard fields from the actual latest batch
            // Use the barcode from the most recent batch that had one, or fallback to the latest batch's (likely null)
            manufacturerBarcode: batchWithBarcode ? batchWithBarcode.manufacturerBarcode : latestBatch.manufacturerBarcode
        };

        console.log(`[InvRepo] Smart lookup for drug ${drugId}: Latest Batch=${latestBatch.batchNumber}, Found Barcode=${smartResult.manufacturerBarcode} (from batch ${batchWithBarcode ? batchWithBarcode.batchNumber : 'none'})`);

        return smartResult;
    }

    /**
     * Find a specific batch by drug and batch number
     */
    async findBatchByDrugAndNumber(storeId, drugId, batchNumber) {
        const batch = await prisma.inventoryBatch.findFirst({
            where: {
                storeId,
                drugId,
                batchNumber,
                deletedAt: null
            },
            select: {
                id: true,
                batchNumber: true,
                expiryDate: true,
                location: true,
                receivedUnit: true,
                tabletsPerStrip: true,
                baseUnitQuantity: true,
                mrp: true,
                purchasePrice: true,
                createdAt: true,
            }
        });

        if (!batch) return null;

        // Fetch barcode if exists
        const barcodeEntry = await prisma.barcodeRegistry.findFirst({
            where: { batchId: batch.id }
        });

        return {
            ...batch,
            manufacturerBarcode: barcodeEntry?.barcode || null
        };
    }

    /**
     * Bulk find batches for multiple items at once
     * Returns array of found batches with barcodes
     * OPTIMIZED: Single query with JOIN to avoid N+1 problem
     */
    async findBatchesBulk(storeId, items) {
        if (!items || items.length === 0) return [];

        try {
            // items is array of { drugId, batchNumber }
            const batches = await prisma.inventoryBatch.findMany({
                where: {
                    storeId,
                    deletedAt: null,
                    OR: items.map(item => ({
                        drugId: item.drugId,
                        batchNumber: item.batchNumber
                    }))
                },
                select: {
                    id: true,
                    drugId: true,
                    batchNumber: true,
                    expiryDate: true,
                    location: true,
                    mrp: true,
                    createdAt: true,
                }
            });

            if (batches.length === 0) return [];

            // OPTIMIZED: Fetch all barcodes in a single query instead of N+1
            const batchIds = batches.map(b => b.id);
            const barcodes = await prisma.barcodeRegistry.findMany({
                where: {
                    batchId: { in: batchIds }
                },
                select: {
                    batchId: true,
                    barcode: true
                }
            });

            // Create a map for O(1) lookup
            const barcodeMap = new Map(barcodes.map(b => [b.batchId, b.barcode]));

            // Map barcodes to batches efficiently
            return batches.map(batch => ({
                ...batch,
                manufacturerBarcode: barcodeMap.get(batch.id) || null
            }));
        } catch (error) {
            logger.error('Error in findBatchesBulk:', error);
            throw error;
        }
    }

    /**
     * Get batch history for specific drugs (for smart suggest)
     */
    async getBatchHistoryForDrugs(storeId, drugIds) {
        // Fetch last 50 batches for these drugs
        const batches = await prisma.inventoryBatch.findMany({
            where: {
                storeId,
                drugId: { in: drugIds },
                deletedAt: null,
                // Only want batches that have a barcode
                manufacturerBarcode: { not: null }
            },
            select: {
                drugId: true,
                batchNumber: true,
                manufacturerBarcode: true,
                createdAt: true
            },
            orderBy: {
                createdAt: 'desc'
            },
            take: 200 // Cap to prevent massive payloads
        });

        // Group by drugId
        const history = {};
        batches.forEach(b => {
            // Only include if barcode is not empty string
            if (b.manufacturerBarcode && b.manufacturerBarcode.trim()) {
                if (!history[b.drugId]) history[b.drugId] = [];
                // unique batch numbers only
                if (!history[b.drugId].some(existing => existing.batchNumber === b.batchNumber)) {
                    history[b.drugId].push({
                        batchNumber: b.batchNumber,
                        barcode: b.manufacturerBarcode
                    });
                }
            }
        });

        return history;
    }
}

module.exports = new InventoryRepository();
