/**
 * GRN Unit Conversion Helper
 * 
 * Helper functions for converting GRN received quantities to base units
 * Used during GRN completion to create inventory with correct base unit quantities
 */

const unitConversionService = require('../services/inventory/unitConversionService');
const logger = require('../config/logger');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

class GRNUnitConversionHelper {
    /**
     * Calculate base unit quantity for a GRN item
     * 
     * This is called during GRN completion to convert received quantities
     * (e.g., 100 strips) to base units (e.g., 1000 tablets)
     * 
     * @param {Object} grnItem - GRN item with receivedQty, freeQty, drugId
     * @param {string} packUnit - Unit of the received package (e.g., 'strip', 'bottle')
     * @param {number} packSize - Size of package (e.g., 10 for strip of 10 tablets)
     * @returns {Promise<{baseUnitQty: number, receivedUnit: string}>}
     */
    async calculateBaseUnitQty(grnItem, packUnit, packSize = 1) {
        try {
            const totalReceivedQty = grnItem.receivedQty + grnItem.freeQty;

            // Convert to base units if conversion exists
            try {
                const { baseQuantity, baseUnit } = await unitConversionService.convertToBaseUnits(
                    grnItem.drugId,
                    totalReceivedQty,
                    packUnit || 'unit'
                );

                logger.debug(`GRN Unit Conversion: ${totalReceivedQty} ${packUnit} = ${baseQuantity} ${baseUnit}`, {
                    drugId: grnItem.drugId,
                    receivedQty: grnItem.receivedQty,
                    freeQty: grnItem.freeQty,
                    packSize,
                    packUnit,
                    baseQuantity,
                    baseUnit
                });

                return {
                    baseUnitQty: baseQuantity,
                    receivedUnit: packUnit,
                    receivedQuantity: totalReceivedQty
                };
            } catch (conversionError) {
                // No conversion configured - use drug fallback or 1:1 mapping
                logger.warn(`No unit conversion configured for drug ${grnItem.drugId}, calculating fallback`, {
                    error: conversionError.message
                });

                // Use packSize as the fallback multiplier (e.g. 1 strip = 10 units)
                let fallbackBaseQty = totalReceivedQty * packSize;

                logger.info(`Fallback conversion for ${grnItem.drugId}: ${totalReceivedQty} ${packUnit} × ${packSize} = ${fallbackBaseQty} base units`);

                return {
                    baseUnitQty: fallbackBaseQty,
                    receivedUnit: packUnit || 'unit',
                    receivedQuantity: totalReceivedQty
                };
            }
        } catch (error) {
            logger.error('Error calculating base unit quantity:', error);
            throw error;
        }
    }

    /**
     * Calculate base unit stock movement quantity
     * 
     * @param {number} quantity - Movement quantity in display units
     * @param {string} drugId - Drug ID
     * @param {string} unit - Movement unit
     * @returns {Promise<{baseQuantity: number, movementUnit: string}>}
     */
    async calculateStockMovementBaseQty(quantity, drugId, unit) {
        try {
            const { baseQuantity, baseUnit } = await unitConversionService.convertToBaseUnits(
                drugId,
                quantity,
                unit
            );

            return {
                baseQuantity,
                movementUnit: unit,
                originalQuantity: quantity
            };
        } catch (error) {
            // Fallback: drug mapping or 1:1
            logger.warn(`Stock movement conversion fallback for drug ${drugId}:`, error.message);

            let fallbackBaseQty = quantity;
            try {
                const drug = await prisma.drug.findUnique({
                    where: { id: drugId },
                    select: { baseUnit: true, displayUnit: true }
                });

                if (drug && drug.displayUnit && drug.baseUnit) {
                    if (drug.displayUnit.toLowerCase() === 'strip' && drug.baseUnit.toLowerCase() === 'tablet') {
                        fallbackBaseQty = quantity * 10;
                        logger.info(`Movement fallback applied for ${drugId}: ${quantity} strips × 10 tablets/strip = ${fallbackBaseQty} tablets`);
                    }
                }
            } catch (dbError) {
                logger.warn(`Failed to lookup drug fallback for movement: ${dbError.message}`);
            }

            return {
                baseQuantity: fallbackBaseQty,
                movementUnit: unit || 'unit',
                originalQuantity: quantity
            };
        }
    }
}

module.exports = new GRNUnitConversionHelper();
