
const grnRepository = require('../../repositories/grnRepository');
const purchaseOrderRepository = require('../../repositories/purchaseOrderRepository');
const ApiError = require('../../utils/ApiError');
const logger = require('../../config/logger');

/**
 * GRN Service - Business logic for Goods Received Notes
 */
class GRNService {
    /**
     * Initialize GRN from PO
     */
    async initializeGRN({ poId, userId, receivedBy }) {
        // Get PO details
        const po = await purchaseOrderRepository.findPOById(poId);

        if (!po) {
            throw ApiError.notFound('Purchase order not found');
        }

        if (po.status !== 'SENT' && po.status !== 'PARTIALLY_RECEIVED') {
            throw ApiError.badRequest('Can only receive items for sent or partially received POs');
        }

        // Check if there's already an IN_PROGRESS GRN for this PO
        const existingGrns = await grnRepository.getGRNsByPOId(poId);
        const draftGrn = existingGrns.find(g => g.status === 'IN_PROGRESS' || g.status === 'DRAFT');

        if (draftGrn) {
            // CRITICAL FIX: Return existing draft instead of deleting it
            // This allows users to resume work from where they left off
            logger.info(`Resuming existing draft GRN: ${draftGrn.grnNumber} for PO ${po.poNumber}`);

            // If the draft exists but items were somehow lost or empty (edge case), we might want to repopulate,
            // but for now, we assume the draft is valid if it exists.

            // We need to return the full GRN object including items, similar to what createGRN returns
            // Since getGRNsByPOId might return a lightweight object, let's fetch the full one by ID
            const fullDraftGrn = await grnRepository.getGRNById(draftGrn.id);

            // SMART PRE-FILL FIX FOR EXISTING DRAFTS:
            // If we are resuming a draft, check if we can fill in any missing "TBD" batch numbers or barcodes
            // from historical data (in case the draft was created before this feature or data was missing then)
            try {
                const itemsToUpdate = [];
                const drugIds = new Set();

                // Identify items that need updates (TBD batch or missing barcode)
                for (const item of fullDraftGrn.items) {
                    // Only update regular items (not splits) that are incomplete
                    if (!item.isSplit && !item.parentItemId) {
                        if ((!item.batchNumber || item.batchNumber === 'TBD') || !item.manufacturerBarcode) {
                            itemsToUpdate.push(item);
                            drugIds.add(item.drugId);
                        }
                    }
                }

                logger.info(`[GRNService] Resuming draft ${draftGrn.grnNumber}. Found ${itemsToUpdate.length} items needing backfill. Unique drugs: ${drugIds.size}`);

                if (itemsToUpdate.length > 0) {
                    const uniqueDrugIds = Array.from(drugIds);
                    const inventoryRepository = require('../../repositories/inventoryRepository');

                    // Fetch latest batches in parallel
                    const latestBatches = await Promise.all(
                        uniqueDrugIds.map(drugId => inventoryRepository.findLatestBatchForDrug(po.storeId, drugId))
                    );

                    const batchMap = {};
                    uniqueDrugIds.forEach((id, index) => {
                        batchMap[id] = latestBatches[index];
                    });

                    // Apply updates to items
                    const updatePromises = itemsToUpdate.map(async (item) => {
                        const latest = batchMap[item.drugId];

                        if (latest) {
                            const updates = {};

                            // Only update if currently TBD/empty and we have a value
                            if ((!item.batchNumber || item.batchNumber === 'TBD') && latest.batchNumber) {
                                updates.batchNumber = latest.batchNumber;
                            }

                            // Only update if currently empty and we have a value
                            if (!item.manufacturerBarcode && latest.manufacturerBarcode) {
                                updates.manufacturerBarcode = latest.manufacturerBarcode;
                            }

                            // Auto-fill MRP, unitPrice if empty
                            if ((!item.mrp || item.mrp === 0) && latest.mrp) {
                                updates.mrp = latest.mrp;
                            }
                            if ((!item.unitPrice || item.unitPrice === 0) && latest.unitPrice) {
                                updates.unitPrice = latest.unitPrice;
                            }
                            if ((!item.gstPercent && item.gstPercent !== 0) && latest.gstPercent !== null) {
                                updates.gstPercent = latest.gstPercent;
                            }

                            if (Object.keys(updates).length > 0) {
                                logger.info(`[GRNService] Backfilling item ${item.id} (Drug: ${item.drugId}) with: ${JSON.stringify(updates)}`);
                                return grnRepository.updateGRNItem(draftGrn.id, item.id, updates);
                            }
                        } else {
                            logger.info(`[GRNService] No historical data for drug ${item.drugId}`);
                        }
                        return null;
                    });

                    await Promise.all(updatePromises);

                    // If we made updates, refetch the GRN to return the latest state
                    return await grnRepository.getGRNById(draftGrn.id);
                }
            } catch (err) {
                logger.error('Error auto-filling draft GRN:', err);
                // Fallback to returning original draft if auto-fill fails
            }

            return fullDraftGrn;
        }

        // Prepare GRN items from PO items
        // Use 1 year from now as placeholder (user must update during receiving)
        const placeholderExpiry = new Date();
        placeholderExpiry.setFullYear(placeholderExpiry.getFullYear() + 1);

        // Fetch latest batch info for all drugs in parallel to pre-fill known values
        const drugIds = po.items.map(i => i.drugId);
        const latestBatches = await Promise.all(
            drugIds.map(drugId => require('../../repositories/inventoryRepository').findLatestBatchForDrug(po.storeId, drugId))
        );

        // Create a map for quick lookup: drugId -> latestBatch
        const batchMap = {};
        po.items.forEach((item, index) => {
            batchMap[item.drugId] = latestBatches[index];
        });

        const grnItems = po.items.map(poItem => {
            const latestBatch = batchMap[poItem.drugId];
            const packSize = poItem.packSize || 1;
            const remainingQty = poItem.quantity - (poItem.receivedQty || 0);

            return {
                poItemId: poItem.id,
                drugId: poItem.drugId,
                orderedQty: poItem.quantity,
                // GRN quantities should stay in higher units (packs/strips) to match PO rate/price
                // This ensures "Purchase Rate" (unitPrice) correctly multiplies with quantity
                receivedQty: remainingQty, // Keep in higher unit (packs/strips) as per PO
                freeQty: 0,
                rejectedQty: 0,
                // Leave batch number empty - user MUST fill it (no TBD confusion)
                batchNumber: latestBatch ? latestBatch.batchNumber : '',
                expiryDate: null, // Empty - user will fill during receiving
                mrp: latestBatch?.mrp || poItem.drug?.mrp || 0,
                unitPrice: poItem.unitPrice,
                discountPercent: poItem.discountPercent || 0,
                discountType: poItem.discountType || 'BEFORE_GST',
                gstPercent: poItem.gstPercent || 0,
                isGstInclusive: poItem.isGstInclusive || false,
                packUnit: poItem.packUnit || 'Strip',
                packSize: packSize,
                manufacturerBarcode: latestBatch ? latestBatch.manufacturerBarcode : null,
                lineTotal: 0 // Will be calculated
            };
        });

        // Create GRN - GRN number is now generated inside the transaction
        const grn = await grnRepository.createGRN({
            // Don't pass grnNumber - it will be auto-generated inside transaction
            poId: po.id,
            storeId: po.storeId,
            supplierId: po.supplierId,
            receivedBy: receivedBy || userId,
            subtotal: 0,
            taxAmount: 0,
            total: 0,
            items: grnItems
        });

        logger.info(`GRN initialized: ${grn.grnNumber} for PO ${po.poNumber}`);

        return grn;
    }

    /**
     * Update receiving details for an item
     */
    async updateReceivingDetails({ grnId, itemId, details, userId }) {
        const grn = await grnRepository.getGRNById(grnId);

        if (!grn) {
            throw ApiError.notFound('GRN not found');
        }

        if (grn.status === 'COMPLETED' || grn.status === 'CANCELLED') {
            throw ApiError.badRequest('Cannot update completed or cancelled GRN');
        }

        const item = grn.items.find(i => i.id === itemId);
        if (!item) {
            throw ApiError.notFound('GRN item not found');
        }

        // Merge with existing values for calculation
        const receivedQty = details.receivedQty !== undefined ? details.receivedQty : item.receivedQty;
        const unitPrice = details.unitPrice !== undefined ? details.unitPrice : item.unitPrice;
        const discountPercent = details.discountPercent !== undefined ? details.discountPercent : item.discountPercent;
        const discountType = details.discountType !== undefined ? details.discountType : (item.discountType || 'BEFORE_GST');
        const gstPercent = details.gstPercent !== undefined ? details.gstPercent : item.gstPercent;
        const isGstInclusive = details.isGstInclusive !== undefined ? details.isGstInclusive : (item.isGstInclusive || false);
        const isDiscountInclusive = details.isDiscountInclusive !== undefined ? details.isDiscountInclusive : (item.isDiscountInclusive || false);
        const manufacturerBarcode = details.manufacturerBarcode !== undefined ? details.manufacturerBarcode : item.manufacturerBarcode;

        // If unit price is GST-inclusive, back-calculate to get pre-GST price
        const effectiveUnitPrice = isGstInclusive && gstPercent > 0
            ? unitPrice / (1 + gstPercent / 100)
            : unitPrice;

        // Calculate line total based on discount logic
        let lineTotal;
        const rawUnitPrice = Number(unitPrice) || 0;
        const lineValue = receivedQty * rawUnitPrice;

        if (isGstInclusive) {
            // INCLUSIVE: (Rate * Qty) - Discount
            const discountAmt = lineValue * (discountPercent / 100);
            lineTotal = lineValue - discountAmt;
        } else {
            // EXCLUSIVE: (Ex-tax Rate * Qty) - Discount + Tax
            const itemBaseValue = receivedQty * (Number(effectiveUnitPrice) || 0);
            const discountAmt = itemBaseValue * (discountPercent / 100);
            const taxableAmt = itemBaseValue - discountAmt;
            const taxAmt = taxableAmt * (gstPercent / 100);
            lineTotal = taxableAmt + taxAmt;
        }

        // Round line total
        lineTotal = Math.round(lineTotal * 100) / 100;

        // Update item
        const updatedItem = await grnRepository.updateGRNItem(grnId, itemId, {
            ...details,
            lineTotal
        });

        // Recalculate GRN totals
        await this.recalculateGRNTotals(grnId);

        // Check for discrepancies (using base units for faithful comparison if receivedQty updated)
        if (details.receivedQty !== undefined) {
            const packSize = item.packSize || 1;
            const receivedBaseUnits = details.receivedQty * packSize; // Convert packs back to base units
            
            if (receivedBaseUnits !== item.orderedQty) {
                await this.autoDetectDiscrepancy(grnId, itemId, item.orderedQty, receivedBaseUnits);
            } else {
                // If it now matches, delete any existing discrepancy to clear from UI
                const currentGrn = await grnRepository.getGRNById(grnId);
                const exDisc = currentGrn.discrepancies?.find(d => d.grnItemId === itemId);
                if (exDisc) {
                    await prisma.gRNDiscrepancy.delete({ where: { id: exDisc.id } });
                }
            }
        }

        // logger.info(`GRN item updated: ${itemId} in GRN ${grn.grnNumber}`);

        return updatedItem;
    }

    /**
     * Split batch - create child items with parent reference
     */
    async splitBatch({ grnId, itemId, splitData, userId }) {
        const grn = await grnRepository.getGRNById(grnId);

        if (!grn) {
            throw ApiError.notFound('GRN not found');
        }

        const originalItem = grn.items.find(i => i.id === itemId);
        if (!originalItem) {
            throw ApiError.notFound('GRN item not found');
        }

        // Prevent splitting already-split items
        if (originalItem.isSplit) {
            throw ApiError.badRequest('This item has already been split');
        }

        // Prevent splitting child items
        if (originalItem.parentItemId) {
            throw ApiError.badRequest('Cannot split a batch that is already a split');
        }

        // Validate split quantities
        const totalSplitQty = splitData.reduce((sum, split) => sum + split.receivedQty, 0);
        if (totalSplitQty !== originalItem.receivedQty) {
            throw ApiError.badRequest('Split quantities must equal original received quantity');
        }

        // Mark parent as split (don't delete it)
        await grnRepository.updateGRNItem(grnId, itemId, {
            isSplit: true
        });

        // Create child items for each split
        const newItems = [];
        for (const split of splitData) {
            // Calculate proportional orderedQty based on receivedQty ratio
            // This prevents false "shortage" discrepancies
            let proportionalOrderedQty = 0;
            if (originalItem.receivedQty > 0) {
                const qtyRatio = split.receivedQty / originalItem.receivedQty;
                proportionalOrderedQty = Math.round(originalItem.orderedQty * qtyRatio);
            }

            const isGstInclusive = split.isGstInclusive ?? (originalItem.isGstInclusive || false);
            const isDiscountInclusive = split.isDiscountInclusive ?? (originalItem.isDiscountInclusive || false);
            const gstPercent = split.gstPercent;
            const discountPercent = split.discountPercent || 0;
            const rawUnitPrice = split.unitPrice;

            const effectiveUnitPrice = isGstInclusive && gstPercent > 0
                ? rawUnitPrice / (1 + gstPercent / 100)
                : rawUnitPrice;

            const lineValue = split.receivedQty * rawUnitPrice;

            let lineTotal;
            if (isGstInclusive) {
                const discountAmt = lineValue * (discountPercent / 100);
                lineTotal = lineValue - discountAmt;
            } else {
                const itemBaseValue = split.receivedQty * effectiveUnitPrice;
                const discountAmt = itemBaseValue * (discountPercent / 100);
                const taxableAmt = itemBaseValue - discountAmt;
                const taxAmt = taxableAmt * (gstPercent / 100);
                lineTotal = taxableAmt + taxAmt;
            }

            lineTotal = Math.round(lineTotal * 100) / 100;

            const newItem = await grnRepository.createGRNItem({
                grnId,
                poItemId: originalItem.poItemId,
                drugId: originalItem.drugId,
                orderedQty: proportionalOrderedQty,
                receivedQty: split.receivedQty,
                freeQty: split.freeQty || 0,
                rejectedQty: 0,
                batchNumber: split.batchNumber,
                expiryDate: split.expiryDate,
                mrp: split.mrp,
                unitPrice: split.unitPrice,
                discountPercent: split.discountPercent || 0,
                discountType: split.discountType || 'BEFORE_GST',
                gstPercent: split.gstPercent,
                isGstInclusive: split.isGstInclusive !== undefined ? split.isGstInclusive : (originalItem.isGstInclusive || false),
                isDiscountInclusive: split.isDiscountInclusive !== undefined ? split.isDiscountInclusive : (originalItem.isDiscountInclusive || false),
                location: split.location || null,
                manufacturerBarcode: split.manufacturerBarcode || null,
                parentItemId: itemId,  // Link to parent
                packSize: split.packSize || originalItem.packSize || 1,
                packUnit: split.unit || originalItem.packUnit || 'Strip',
                lineTotal
            });

            newItems.push(newItem);
        }

        // Recalculate totals
        await this.recalculateGRNTotals(grnId);

        logger.info(`Batch split for item ${itemId} in GRN ${grn.grnNumber} - created ${newItems.length} child items`);

        return newItems;
    }

    /**
     * Delete GRN item (child batch)
     */
    async deleteGRNItem({ grnId, itemId, userId }) {
        const grn = await grnRepository.getGRNById(grnId);

        if (!grn) {
            throw ApiError.notFound('GRN not found');
        }

        if (grn.status === 'COMPLETED' || grn.status === 'CANCELLED') {
            throw ApiError.badRequest('Cannot delete items from completed or cancelled GRN');
        }

        // Search in items (including children which might be flattened or nested depending on repo fetch)
        // Repo returns items with children nested, but we need to find the child item to delete
        let itemToDelete = null;
        let parentItem = null;

        for (const item of grn.items) {
            if (item.id === itemId) {
                itemToDelete = item;
                break;
            }
            if (item.children) {
                const child = item.children.find(c => c.id === itemId);
                if (child) {
                    itemToDelete = child;
                    parentItem = item;
                    break;
                }
            }
        }

        if (!itemToDelete) {
            throw ApiError.notFound('GRN item not found');
        }

        if (!itemToDelete.parentItemId) {
            throw ApiError.badRequest('Only split batch items (child items) can be deleted');
        }

        await grnRepository.deleteGRNItem(itemId);

        // Check if parent has any children left
        if (parentItem) {
            // Need to refresh/check parent to see if it still has children
            const freshParent = await grnRepository.getGRNById(grnId); // Heavy, but safe
            const freshParentItem = freshParent.items.find(i => i.id === parentItem.id);

            if (freshParentItem && (!freshParentItem.children || freshParentItem.children.length === 0)) {
                // No children left, unmark split
                await grnRepository.updateGRNItem(grnId, parentItem.id, {
                    isSplit: false
                });
            }
        }

        await this.recalculateGRNTotals(grnId);

        logger.info(`GRN item deleted: ${itemId} in GRN ${grn.grnNumber}`);
        return { success: true };
    }

    /**
     * Handle discrepancy
     */
    async handleDiscrepancy({ grnId, grnItemId, reason, resolution, description, debitNoteValue, userId }) {
        const grn = await grnRepository.getGRNById(grnId);

        if (!grn) {
            throw ApiError.notFound('GRN not found');
        }

        let item = null;
        let expectedQty = null;
        let actualQty = null;
        let discrepancyQty = 0;

        if (grnItemId) {
            item = grn.items.find(i => i.id === grnItemId);
            if (item) {
                expectedQty = item.orderedQty;
                actualQty = item.receivedQty;
                discrepancyQty = Math.abs(expectedQty - actualQty);
            }
        }

        const discrepancy = await grnRepository.recordDiscrepancy({
            grnId,
            grnItemId,
            reason,
            resolution,
            expectedQty,
            actualQty,
            discrepancyQty,
            description,
            debitNoteValue,
            debitNoteGenerated: false
        });

        logger.info(`Discrepancy recorded for GRN ${grn.grnNumber}: ${reason}`);

        return discrepancy;
    }

    /**
     * Complete GRN
     */
    async completeGRN({ grnId, userId, supplierInvoiceNo, supplierInvoiceDate, notes, targetStatus, paymentStatus }) {
        const grn = await grnRepository.getGRNById(grnId);

        if (!grn) {
            throw ApiError.notFound('GRN not found');
        }

        if (grn.status === 'COMPLETED') {
            throw ApiError.badRequest('GRN already completed');
        }

        // Refresh GRN to get latest data
        const latestGrn = await grnRepository.getGRNById(grnId);

        // Validate all items have batch and expiry
        for (const item of latestGrn.items) {
            // Skip parent items that are split
            if (item.isSplit) continue;

            const poItem = latestGrn.po.items.find(pi => pi.id === item.poItemId);
            const drugName = poItem?.drug ? `${poItem.drug.name}${poItem.drug.strength ? ` ${poItem.drug.strength}` : ''}` : 'Unknown Drug';

            if (!item.batchNumber || item.batchNumber === 'TBD') {
                throw ApiError.badRequest(`${drugName}: Batch number is required`);
            }

            if (!item.expiryDate) {
                throw ApiError.badRequest(`${drugName}: Expiry date is required`);
            }

            // VALIDATION FIX: Check expiry date is in the future
            const expiryDate = new Date(item.expiryDate);
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            if (expiryDate < today) {
                throw ApiError.badRequest(`${drugName}: Expiry date must be in the future (got: ${item.expiryDate})`);
            }

            if (!item.mrp || item.mrp === 0) {
                throw ApiError.badRequest(`${drugName}: MRP is required`);
            }
        }

        // VALIDATION FIX: Invoice details are required for completion
        if (!supplierInvoiceNo || supplierInvoiceNo.trim() === '') {
            throw ApiError.badRequest('Supplier invoice number is required');
        }

        // Append payment status to notes if provided
        let finalNotes = notes || '';
        if (paymentStatus) {
            const paymentNote = `\nPayment Status: ${paymentStatus}`;
            finalNotes = finalNotes ? `${finalNotes}${paymentNote}` : paymentNote.trim();
        }

        // Update invoice details if provided
        if (supplierInvoiceNo || supplierInvoiceDate || finalNotes) {
            await grnRepository.updateGRN(grnId, {
                supplierInvoiceNo,
                supplierInvoiceDate,
                notes: finalNotes
            });
        }

        // CRITICAL: Recalculate totals from items before completing
        // This ensures updated prices during receiving are reflected in the final GRN
        await this.recalculateGRNTotals(grnId);

        // Calculate recommended status based on quantities
        const calculatedStatus = this.calculateGRNStatus(latestGrn);

        // Use target status if provided and valid, otherwise use calculated
        // User can override to COMPLETED even with shortages if discrepancies resolved
        const finalStatus = targetStatus || calculatedStatus;

        // Complete the GRN with the determined status
        const completedGRN = await grnRepository.completeGRN(grnId, finalStatus, userId);

        // Create inventory batches from received items
        // NOTE: Inventory creation is now handled inside grnRepository.completeGRN transaction
        // await this.createInventoryFromGRN(completedGRN);

        // Update PO status is handled inside grnRepository.completeGRN

        logger.info(`GRN completed: ${completedGRN.grnNumber} with status ${finalStatus} and payment status ${paymentStatus || 'not specified'} by user ${userId}`);

        return completedGRN;
    }

    /**
     * Calculate appropriate status based on quantities
     */
    calculateGRNStatus(grn) {
        const allFullyReceived = grn.items.every(item => {
            // For split items, check children
            if (item.isSplit && item.children) {
                const totalChildReceived = item.children.reduce((sum, child) =>
                    sum + (Number(child.receivedQty) || 0), 0
                );
                return totalChildReceived === item.orderedQty;
            }
            // For regular items
            const receivedUnits = Number(item.receivedQty) * (item.packSize || 1);
            return receivedUnits === item.orderedQty;
        });

        // GRN status is either COMPLETED or IN_PROGRESS (if not fully received)
        // PARTIALLY_RECEIVED is a PO status, not GRN status.
        return allFullyReceived ? 'COMPLETED' : 'IN_PROGRESS';
    }

    _determineTargetPOStatus(items) {
        // For all items in this GRN, check if the TOTAL received quantity
        // (across all GRNs for that PO) matches the ordered quantity.
        // This logic determines if the related PO should be RECEIVED or PARTIALLY_RECEIVED (not COMPLETED).
        // NOTE: GRN status is separate - GRNs only use DRAFT, IN_PROGRESS, COMPLETED, CANCELLED

        if (!items || items.length === 0) {
            return 'SENT'; // No items processed, keep as SENT
        }

        const allFullyReceived = items.every(item => {
            const orderedQty = item.poItem?.orderedQty || 0;
            const receivedUnits = (item.receivedQty || 0) * (item.packSize || 1);
            const totalReceived = (item.poItem?.totalReceivedQty || 0) + receivedUnits;
            return totalReceived >= orderedQty;
        });

        // If all items are fully received, mark PO as RECEIVED
        // Otherwise, mark as PARTIALLY_RECEIVED (still a PO status)
        return allFullyReceived ? 'RECEIVED' : 'PARTIALLY_RECEIVED';
    }

    /**
     * Update GRN (for draft saving)
     */
    async updateGRN({ grnId, updates, userId }) {
        const grn = await grnRepository.getGRNById(grnId);

        if (!grn) {
            throw ApiError.notFound('GRN not found');
        }

        if (grn.status === 'COMPLETED' || grn.status === 'CANCELLED') {
            // Instead of erroring, just ignore the update.
            // This happens if frontend auto-saves while/after completion.
            logger.info(`Ignored update for ${grn.status} GRN: ${grn.grnNumber}`);
            return grn;
        }

        const updatedGRN = await grnRepository.updateGRN(grnId, updates);

        logger.info(`GRN updated: ${grn.grnNumber} by user ${userId}`);

        return updatedGRN;
    }

    /**
     * Cancel GRN
     */
    async cancelGRN({ grnId, userId, supplierInvoiceNo, supplierInvoiceDate, notes }) {
        const grn = await grnRepository.getGRNById(grnId);

        if (!grn) {
            throw ApiError.notFound('GRN not found');
        }

        if (grn.status === 'COMPLETED') {
            throw ApiError.badRequest('Cannot cancel completed GRN');
        }

        // If it's a draft or in-progress, perform hard delete (Discard)
        // This ensures clean state for re-receiving
        if (grn.status === 'DRAFT' || grn.status === 'IN_PROGRESS') {
            const deletedGRN = await grnRepository.deleteGRN(grnId);
            logger.info(`GRN discarded (deleted): ${grn.grnNumber} by user ${userId}`);
            return { ...deletedGRN, status: 'DELETED' };
        }

        // For other cases (fallback), soft cancel
        const cancelledGRN = await grnRepository.cancelGRN(grnId);

        logger.info(`GRN cancelled: ${grn.grnNumber} by user ${userId}`);

        return cancelledGRN;
    }

    /**
     * Get GRN by ID
     */
    async getGRNById(id) {
        const grn = await grnRepository.getGRNById(id);

        if (!grn) {
            throw ApiError.notFound('GRN not found');
        }

        return grn;
    }

    /**
     * Get GRNs by PO
     */
    async getGRNsByPO(poId) {
        return await grnRepository.getGRNsByPOId(poId);
    }

    /**
     * Send GRN via Email
     */
    async sendGRNEmail({ grnId, storeId, userId, recipientEmail, subject, ccEmails, bccEmails }) {
        // Fetch the GRN with all details
        const grn = await grnRepository.getGRNById(grnId);

        if (!grn) {
            throw ApiError.notFound('GRN not found');
        }

        // Verify the GRN belongs to the user's store
        if (grn.storeId !== storeId) {
            throw ApiError.forbidden('You do not have permission to send this GRN');
        }

        // Get store details
        const prisma = require('../../db/prisma');
        const store = await prisma.store.findUnique({
            where: { id: storeId },
            select: {
                name: true,
                addressLine1: true,
                addressLine2: true,
                city: true,
                state: true,
                pinCode: true,
                phoneNumber: true,
                email: true,
                gstin: true,
                licenseNumber: true
            }
        });

        if (!store) {
            throw ApiError.notFound('Store not found');
        }

        // Generate email HTML from template
        const grnEmailTemplate = require('../../templates/email/grnTemplate');
        const emailHtml = grnEmailTemplate.generateGRNEmail({
            grn,
            store,
            recipientEmail
        });

        // Prepare email subject
        const emailSubject = subject || `Goods Receipt Note ${grn.grnNumber} from ${store.name}`;

        // Prepare PDF Attachment
        const pdfService = require('../pdf/pdfService');
        const pdfBuffer = await pdfService.generateGRNPdf(grn);

        // Send email using email service
        const emailService = require('../email/emailService');
        try {
            const result = await emailService.sendEmail(storeId, {
                to: recipientEmail,
                cc: ccEmails,
                bcc: bccEmails,
                subject: emailSubject,
                bodyHtml: emailHtml,
                attachments: [
                    {
                        filename: `GRN-${grn.grnNumber}.pdf`,
                        content: pdfBuffer,
                        contentType: 'application/pdf'
                    }
                ]
            }, userId, {
                type: 'GRN',
                id: grn.id,
                grnNumber: grn.grnNumber,
                supplierId: grn.supplierId
            });

            logger.info(`GRN email sent successfully: ${grn.grnNumber} to ${recipientEmail}`);

            return {
                success: true,
                emailId: result.logId || result.messageId, // emailService returns logId and messageId
                sentTo: recipientEmail,
                grnNumber: grn.grnNumber
            };
        } catch (error) {
            logger.error(`Failed to send GRN email: ${error.message}`, { grnId, recipientEmail, error });

            // Check if it's a Gmail configuration error
            if (error.message?.includes('Gmail') || error.message?.includes('OAuth') || error.message?.includes('email account')) {
                throw ApiError.serviceUnavailable('Email service not configured. Please set up Gmail integration in settings.');
            }

            throw ApiError.internal(`Failed to send email: ${error.message}`);
        }
    }

    /**
     * Get GRNs with filters
     */
    async getGRNs(filters) {
        return await grnRepository.getGRNs(filters);
    }

    // ========== HELPER METHODS ==========

    /**
     * Recalculate GRN totals
     */
    async recalculateGRNTotals(grnId) {
        const grn = await grnRepository.getGRNById(grnId);

        let subtotal = 0;
        let taxAmount = 0;

        const processItem = (item) => {
            const receivedQty = Number(item.receivedQty) || 0;
            const rawUnitPrice = Number(item.unitPrice) || 0;
            const discountPercent = Number(item.discountPercent) || 0;
            const gstPercent = Number(item.gstPercent) || 0;
            const discountType = item.discountType || 'BEFORE_GST';
            const isGstInclusive = item.isGstInclusive ?? false;
            const isDiscountInclusive = item.isDiscountInclusive ?? false;

            const packSize = Number(item.packSize) || 1;
            const totalUnits = receivedQty; // Stored in higher units (Packs/Strips) for rate consistency

            // If unit price is GST-inclusive, back-calculate the pre-GST price first
            const effectiveUnitPrice = isGstInclusive && gstPercent > 0
                ? rawUnitPrice / (1 + gstPercent / 100)
                : rawUnitPrice;

            const lineValue = totalUnits * rawUnitPrice;

            let itemTaxable = 0;
            let itemTax = 0;

            if (isGstInclusive) {
                // INCLUSIVE: Total is face value - discount, then extract tax
                const discountAmt = lineValue * (discountPercent / 100);
                const finalTotal = lineValue - discountAmt;

                itemTaxable = finalTotal / (1 + gstPercent / 100);
                itemTax = finalTotal - itemTaxable;
            } else {
                // EXCLUSIVE: Base value - discount, then add tax on top
                const itemBaseValue = receivedQty * effectiveUnitPrice;
                const discountAmt = itemBaseValue * (discountPercent / 100);
                const taxableAmt = itemBaseValue - discountAmt;

                itemTaxable = taxableAmt;
                itemTax = taxableAmt * (gstPercent / 100);
            }

            // Round per item to match frontend
            subtotal += Math.round(itemTaxable * 100) / 100;
            taxAmount += Math.round(itemTax * 100) / 100;
        };

        for (const item of grn.items) {
            if (item.isSplit && item.children && item.children.length > 0) {
                for (const child of item.children) {
                    processItem(child);
                }
            } else {
                processItem(item);
            }
        }

        // Round to 2 decimals at the end for final totals
        subtotal = Math.round(subtotal * 100) / 100;
        taxAmount = Math.round(taxAmount * 100) / 100;
        const total = Math.round((subtotal + taxAmount) * 100) / 100;

        await grnRepository.updateGRN(grnId, {
            subtotal,
            taxAmount,
            total
        });

        return { subtotal, taxAmount, total };
    }

    /**
     * Auto-detect discrepancy
     */
    async autoDetectDiscrepancy(grnId, itemId, expectedQty, actualQty) {
        if (expectedQty === actualQty) {
            return null;
        }

        // Check if discrepancy already exists for this item
        const grn = await grnRepository.getGRNById(grnId);
        const existingDiscrepancy = grn.discrepancies?.find(d => d.grnItemId === itemId);

        if (existingDiscrepancy) {
            // If quantities match the existing record, it's a true duplicate
            if (existingDiscrepancy.expectedQty === expectedQty && existingDiscrepancy.actualQty === actualQty) {
                return null;
            }
            // Otherwise, update existing record with new correct counts
            const reason = actualQty < expectedQty ? 'SHORTAGE' : 'OVERAGE';
            const discrepancyQty = Math.abs(expectedQty - actualQty);
            
            return await grnRepository.recordDiscrepancy({
                grnId,
                grnItemId: itemId,
                reason,
                expectedQty,
                actualQty,
                discrepancyQty,
                description: `Auto-detected ${reason.toLowerCase()}: Expected ${expectedQty}, Received ${actualQty}`
            });
        }

        const reason = actualQty < expectedQty ? 'SHORTAGE' : 'OVERAGE';
        const discrepancyQty = Math.abs(expectedQty - actualQty);

        return await grnRepository.recordDiscrepancy({
            grnId,
            grnItemId: itemId,
            reason,
            expectedQty,
            actualQty,
            discrepancyQty,
            description: `Auto-detected ${reason.toLowerCase()}: Expected ${expectedQty}, Received ${actualQty}`
        });
    }
}

module.exports = new GRNService();
