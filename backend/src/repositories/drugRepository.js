const prisma = require('../db/prisma');
const { buildOrderBy } = require('../utils/queryParser');

/**
 * Drug Repository - Data access layer for drug operations
 */
class DrugRepository {
    /**
     * Search drugs with fuzzy matching
     * Uses Prisma's contains for partial matching (MVP approach)
     */
    async searchDrugs(query, storeId, limit = 20) {
        if (!storeId) {
            throw new Error('storeId is required for searchDrugs');
        }

        const searchQuery = query.toLowerCase();

        // Use raw SQL for better ranking control
        // Priority: 1 = exact match, 2 = starts with, 3 = contains
        const results = await prisma.$queryRaw`
            SELECT 
                d.id,
                d.name,
                d.strength,
                d.form,
                d.manufacturer,
                h.code as "hsnCode",
                COALESCE(ts.rate, 5) as "gstRate",
                d."requiresPrescription",
                d."defaultUnit",
                d."lowStockThreshold",
                CASE 
                    WHEN LOWER(d.name) = ${searchQuery} THEN 1
                    WHEN LOWER(d.name) LIKE ${searchQuery + '%'} THEN 2
                    ELSE 3
                END as priority
            FROM "Drug" d
            LEFT JOIN "HsnCode" h ON d."hsnCodeId" = h.id
            LEFT JOIN "TaxSlab" ts ON h."taxSlabId" = ts.id
            WHERE 
                d."storeId" = ${storeId}
                AND (
                    LOWER(d.name) LIKE ${`%${searchQuery}%`}
                    OR LOWER(d.manufacturer) LIKE ${`%${searchQuery}%`}
                    OR LOWER(d.form) LIKE ${`%${searchQuery}%`}
                )
            ORDER BY priority ASC, d.name ASC
            LIMIT ${limit}
        `;

        // Remove the priority field from results
        return results.map(({ priority, ...drug }) => drug);
    }

    /**
     * Find drug by ID
     */
    async findDrugById(id, storeId = null) {
        const where = storeId ? { id, storeId } : { id };

        return await prisma.drug.findUnique({
            where,
            include: {
                inventory: {
                    where: storeId ? { storeId, deletedAt: null } : { deletedAt: null },
                    select: {
                        id: true,
                        storeId: true,
                        batchNumber: true,
                        baseUnitQuantity: true,
                        mrp: true,
                        purchasePrice: true,
                        expiryDate: true,
                        location: true
                    }
                }
            }
        });
    }

    /**
     * Find drug by name and strength (for deduplication during import)
     */
    async findDrugByNameAndStrength(name, strength, storeId) {
        if (!storeId) {
            throw new Error('storeId is required for findDrugByNameAndStrength');
        }

        return await prisma.drug.findFirst({
            where: {
                storeId,
                name: {
                    equals: name,
                    mode: 'insensitive'
                },
                strength: strength || null
            }
        });
    }

    /**
     * Get inventory for a specific drug at a store
     */
    async getInventoryForDrug(drugId, storeId) {
        const batches = await prisma.inventoryBatch.findMany({
            where: {
                drugId,
                storeId,
                deletedAt: null
            },
            select: {
                id: true,
                batchNumber: true,
                baseUnitQuantity: true,
                mrp: true,
                purchasePrice: true,
                expiryDate: true,
                location: true
            },
            orderBy: {
                expiryDate: 'asc' // FEFO - First Expiry First Out
            }
        });

        const totalStock = batches.reduce((sum, batch) => sum + Number(batch.baseUnitQuantity), 0);

        return {
            totalStock,
            batches
        };
    }

    /**
     * Create new drug
     */
    async createDrug(drugData) {
        if (!drugData.storeId) {
            throw new Error('storeId is required to create a drug');
        }

        // FIX BUG #1: Handle unit configurations as nested create
        const { unitConfigurations, ...restData } = drugData;
        
        const createData = {
            ...restData
        };

        // Add unit configurations if provided
        if (unitConfigurations && Array.isArray(unitConfigurations) && unitConfigurations.length > 0) {
            createData.unitConfigurations = {
                create: unitConfigurations.map(config => ({
                    parentUnit: config.parentUnit,
                    childUnit: config.childUnit,
                    conversion: config.conversion || 1,
                    isDefault: config.isDefault || false
                }))
            };
        }

        return await prisma.drug.create({
            data: createData
        });
    }

    /**
     * Update drug
     */
    async updateDrug(id, drugData) {
        return await prisma.drug.update({
            where: { id },
            data: drugData
        });
    }

    /**
     * Find all drugs with pagination
     */
    async findAllDrugs({ storeId, page = 1, limit = 20, search = '', sortConfig, ingestionStatus }) {
        if (!storeId) {
            throw new Error('storeId is required for findAllDrugs');
        }

        const pageNum = parseInt(page, 10) || 1;
        const limitNum = parseInt(limit, 10) || 20;
        const skip = (pageNum - 1) * limitNum;

        const where = {
            storeId,
            ...(search && {
                OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { manufacturer: { contains: search, mode: 'insensitive' } }
                ]
            }),
            ...(ingestionStatus && { ingestionStatus })
        };

        // Build dynamic orderBy
        const orderBy = buildOrderBy(sortConfig, { name: 'asc' });

        const [drugs, total] = await Promise.all([
            prisma.drug.findMany({
                where,
                skip,
                take: limitNum,
                orderBy
            }),
            prisma.drug.count({ where })
        ]);

        return { drugs, total };
    }

    /**
     * Get drugs below stock threshold (for inventory suggestions)
     * Optimized to handle large drug databases
     */
    async getDrugsNeedingReorder(storeId) {
        if (!storeId) {
            throw new Error('storeId is required for getDrugsNeedingReorder');
        }

        // Use raw SQL for better performance with large datasets
        const suggestions = await prisma.$queryRaw`
            SELECT 
                d.id as "drugId",
                d.name,
                d.strength,
                d.form,
                -- Construct description for frontend compatibility
                TRIM(CONCAT(d.name, ' ', COALESCE(d.strength, ''), ' ', COALESCE(d.form, ''))) as "description",
                d.manufacturer,
                COALESCE(d."lowStockThreshold", 10)::int as threshold,
                COALESCE(ts.rate, 12)::float as "gstPercent",
                d."defaultUnit" as "defaultUnit",
                COALESCE(SUM(ib."baseUnitQuantity"), 0)::int as "currentStock",
                (
                    SELECT poi."unitPrice"
                    FROM "PurchaseOrderItem" poi
                    INNER JOIN "PurchaseOrder" po ON poi."poId" = po.id
                    WHERE poi."drugId" = d.id 
                        AND po."storeId" = ${storeId}
                        AND po."deletedAt" IS NULL
                    ORDER BY po."createdAt" DESC
                    LIMIT 1
                ) as "lastPurchasePrice"
            FROM "Drug" d
            LEFT JOIN "InventoryBatch" ib ON ib."drugId" = d.id 
                AND ib."storeId" = ${storeId}
                AND ib."deletedAt" IS NULL
            LEFT JOIN "HsnCode" h ON d."hsnCodeId" = h.id
            LEFT JOIN "TaxSlab" ts ON h."taxSlabId" = ts.id
            WHERE d."storeId" = ${storeId}
                -- Removed strict NULL check to allow smart defaults
            GROUP BY d.id, d.name, d.strength, d.form, d.manufacturer, d."lowStockThreshold", ts.rate, d."defaultUnit"
            HAVING COALESCE(SUM(ib."baseUnitQuantity"), 0) < COALESCE(d."lowStockThreshold", 10)
            ORDER BY 
                CASE WHEN COALESCE(SUM(ib."baseUnitQuantity"), 0) = 0 THEN 0 ELSE 1 END,
                COALESCE(SUM(ib."baseUnitQuantity"), 0)::float / NULLIF(COALESCE(d."lowStockThreshold", 10), 0)
            LIMIT 100
        `;

        // Format the results
        return suggestions.map(item => {
            const currentStock = Number(item.currentStock || 0);
            const threshold = Number(item.threshold || 10);
            return {
                drugId: item.drugId,
                name: item.name,
                strength: item.strength,
                form: item.form,
                manufacturer: item.manufacturer,
                description: item.description,
                currentStock,
                threshold,
                suggestedQty: Math.max(0, threshold - currentStock),
                lastPurchasePrice: item.lastPurchasePrice !== null && item.lastPurchasePrice !== undefined
                    ? Number(item.lastPurchasePrice)
                    : null,
                gstPercent: Number(item.gstPercent ?? 12),
                defaultUnit: item.defaultUnit,
                reason: currentStock === 0 ? 'Out of stock' : 'Low stock'
            };
        });
    }

    /**
     * Get current stock for a drug at a specific store
     */
    async getCurrentStock(drugId, storeId) {
        const result = await prisma.inventoryBatch.aggregate({
            where: {
                drugId,
                storeId,
                deletedAt: null
            },
            _sum: {
                baseUnitQuantity: true
            }
        });

        return result._sum.baseUnitQuantity || 0;
    }
}

module.exports = new DrugRepository();
