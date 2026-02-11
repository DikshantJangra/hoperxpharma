
const ApiError = require('../../utils/ApiError');
const logger = require('../../config/logger');
const prisma = require('../../db/prisma');
const returnEligibilityService = require('./returnEligibilityService');
const creditNoteService = require('./creditNoteService');

/**
 * Sale Refund Service - Handles refund workflow for sales
 */
class SaleRefundService {
    /**
     * Initiate a refund request
     */
    async initiateRefund(saleId, refundData) {
        const { items, refundType, requestedBy, storeId, refundAmount: frontendRefundAmount } = refundData;

        // Verify sale exists
        const sale = await prisma.sale.findUnique({
            where: { id: saleId },
            include: {
                items: {
                    include: {
                        drug: true,
                        batch: true,
                    },
                },
            },
        });

        if (!sale) {
            throw ApiError.notFound('Sale not found');
        }

        // Use frontend refund amount if provided, otherwise calculate
        let refundAmount = frontendRefundAmount || 0;

        // Prepare refund items data
        const refundItemsData = await Promise.all(items.map(async (item) => {
            // 1. Check Eligibility
            const eligibility = await returnEligibilityService.checkEligibility(item.saleItemId, item.intent, item.quantity);
            if (!eligibility.isEligible) {
                throw ApiError.badRequest(`Item ineligible for return: ${eligibility.reasons.join(', ')}`);
            }

            const saleItem = sale.items.find(si => si.id === item.saleItemId);
            if (!saleItem) {
                throw ApiError.badRequest(`Sale item ${item.saleItemId} not found`);
            }

            // Validate quantity
            if (item.quantity > saleItem.quantity) {
                throw ApiError.badRequest(
                    `Cannot refund ${item.quantity} units of ${saleItem.drug.name}. Only ${saleItem.quantity} were sold.`
                );
            }

            // 2. Calculate Refund Amount for this item
            // Safety Check: Refund should never exceed MRP (Maximum Retail Price)
            // Legacy sales might have lineTotal > mrp * quantity due to tax-exclusive bug
            const calculatedUnitPrice = Number(saleItem.lineTotal) / saleItem.quantity;
            const unitPrice = Math.min(calculatedUnitPrice, Number(saleItem.mrp));
            const itemRefundAmount = unitPrice * item.quantity;

            // Only accumulate if frontend didn't provide total
            if (!frontendRefundAmount) {
                refundAmount += itemRefundAmount;
            }

            // Calculate resellability based on intent and condition
            const isResellable = item.intent === 'UNOPENED_UNUSED' && item.condition === 'Sealed';

            return {
                saleItemId: item.saleItemId,
                drugId: saleItem.drugId,
                batchId: saleItem.batchId,
                quantity: item.quantity,
                refundAmount: itemRefundAmount,
                isResellable: isResellable,
                reason: `${item.reason || 'Customer Return'} [${item.intent}${item.condition ? ', ' + item.condition : ''}]`
            };
        }));

        // Generate refund number
        const refundNumber = await this.generateRefundNumber(storeId);

        // Create refund and auto-approve to update inventory
        const refund = await prisma.saleRefund.create({
            data: {
                refundNumber,
                originalSaleId: saleId,
                storeId,
                refundAmount,
                refundReason: items.map(i => `${i.reason || 'Customer Return'} (${i.intent})`).join('; ') || 'Customer Return',
                status: 'APPROVED',
                requestedBy,
                approvedBy: requestedBy,
                approvedAt: new Date(),
                completedAt: new Date(),
                items: {
                    create: refundItemsData
                }
            },
            include: {
                items: true,
            }
        });

        // Process inventory impact immediately
        await this.processInventoryImpact(refundItemsData.map((item, idx) => ({
            ...item,
            refundId: refund.id,
            batchId: refundItemsData[idx].batchId
        })), storeId);

        // Update original sale status
        const allRefunds = await prisma.saleRefund.findMany({
            where: { originalSaleId: saleId, status: 'APPROVED' },
            include: { items: true }
        });

        // Calculate total returned quantity for each item
        const returnedQuantities = {};
        allRefunds.forEach(r => {
            r.items.forEach(ri => {
                returnedQuantities[ri.saleItemId] = (returnedQuantities[ri.saleItemId] || 0) + ri.quantity;
            });
        });

        const isFullyRefunded = sale.items.every(si =>
            returnedQuantities[si.id] >= si.quantity
        );

        await prisma.sale.update({
            where: { id: saleId },
            data: {
                status: isFullyRefunded ? 'REFUNDED' : 'PARTIALLY_REFUNDED'
            }
        });

        // Financial Handling: Handle PAY LATER (Balance) Reduction
        let amountToReduceFromBalance = 0;
        const currentLocalBalance = Number(sale.balance || 0);

        if (currentLocalBalance > 0) {
            amountToReduceFromBalance = Math.min(refundAmount, currentLocalBalance);
            const newSaleBalance = currentLocalBalance - amountToReduceFromBalance;

            // Adjust payment status based on new balance
            let newPaymentStatus = sale.paymentStatus;
            if (newSaleBalance <= 0) {
                newPaymentStatus = 'PAID';
            } else if (newSaleBalance < Number(sale.total)) {
                newPaymentStatus = 'PARTIAL';
            }

            // 1. Update Sale Balance and Status
            await prisma.sale.update({
                where: { id: saleId },
                data: {
                    balance: newSaleBalance,
                    paymentStatus: newPaymentStatus
                }
            });

            // 2. Update Patient Balance (if patient exists)
            if (sale.patientId) {
                const updatedPatient = await prisma.patient.update({
                    where: { id: sale.patientId },
                    data: { currentBalance: { decrement: amountToReduceFromBalance } }
                });

                // 3. Create Ledger Entry for the local reduction
                await prisma.customerLedger.create({
                    data: {
                        storeId,
                        patientId: sale.patientId,
                        type: 'CREDIT',
                        amount: amountToReduceFromBalance,
                        balanceAfter: updatedPatient.currentBalance,
                        referenceType: 'RETURN',
                        referenceId: refund.id,
                        notes: `Balance reduction for Return on Sale #${sale.invoiceNumber}`
                    }
                });
            }

            logger.info(`Reduced balance for local sale ${sale.invoiceNumber} by ${amountToReduceFromBalance}. New balance: ${newSaleBalance}`);
        }

        // --- GLOBAL DEBT REDUCTION START ---
        let remainingRefundAmount = refundAmount - amountToReduceFromBalance;

        if (remainingRefundAmount > 0 && sale.patientId) {
            const patient = await prisma.patient.findUnique({
                where: { id: sale.patientId },
                select: { currentBalance: true }
            });

            const patientGlobalDebt = Number(patient?.currentBalance || 0);

            if (patientGlobalDebt > 0) {
                const globalDeduction = Math.min(remainingRefundAmount, patientGlobalDebt);

                // 1. Update Patient global balance
                const updatedPatient = await prisma.patient.update({
                    where: { id: sale.patientId },
                    data: { currentBalance: { decrement: globalDeduction } }
                });

                // 2. Find other unpaid sales to distribute this deduction
                const otherUnpaidSales = await prisma.sale.findMany({
                    where: {
                        patientId: sale.patientId,
                        balance: { gt: 0 },
                        id: { not: saleId } // Don't process the current one again
                    },
                    orderBy: { createdAt: 'asc' } // Oldest first
                });

                let tempDeduction = globalDeduction;
                for (const otherSale of otherUnpaidSales) {
                    if (tempDeduction <= 0) break;

                    const saleBalance = Number(otherSale.balance || 0);
                    const deductFromThisSale = Math.min(tempDeduction, saleBalance);
                    const newBalance = saleBalance - deductFromThisSale;

                    let newStat = otherSale.paymentStatus;
                    if (newBalance <= 0) newStat = 'PAID';
                    else if (newBalance < Number(otherSale.total)) newStat = 'PARTIAL';

                    await prisma.sale.update({
                        where: { id: otherSale.id },
                        data: { balance: newBalance, paymentStatus: newStat }
                    });

                    tempDeduction -= deductFromThisSale;
                }

                // 3. Ledger Entry for Global Adjustment
                await prisma.customerLedger.create({
                    data: {
                        storeId,
                        patientId: sale.patientId,
                        type: 'CREDIT',
                        amount: globalDeduction,
                        balanceAfter: updatedPatient.currentBalance,
                        referenceType: 'RETURN',
                        referenceId: refund.id,
                        notes: `Global Debt Reduction from Return on Sale #${sale.invoiceNumber}`
                    }
                });

                amountToReduceFromBalance += globalDeduction;
                remainingRefundAmount -= globalDeduction;
                logger.info(`Deducted ₹${globalDeduction} from global patient debt after local sale coverage.`);
            }
        }
        // --- GLOBAL DEBT REDUCTION END ---

        // Handle credit note if needed (only for the remaining amount if any)
        if (refundType === 'STORE_CREDIT' && remainingRefundAmount > 0) {
            await creditNoteService.issueCreditNote({
                storeId,
                amount: Number(remainingRefundAmount),
                issuedToId: sale.patientId || undefined,
                issuedById: requestedBy,
                refundId: refund.id,
                notes: `Refund for Sale #${sale.invoiceNumber} (Remaining after balance adjustments)`
            });
            logger.info(`Credit note issued for refund ${refundNumber}, amount: ${remainingRefundAmount}`);
        } else if (refundType === 'STORE_CREDIT' && amountToReduceFromBalance > 0 && remainingRefundAmount <= 0) {
            logger.info(`Refund for ${refundNumber} fully applied to local/global balance. No credit note needed.`);
        }

        // Create audit log for refund
        await prisma.auditLog.create({
            data: {
                storeId,
                userId: requestedBy,
                action: 'REFUND_PROCESSED',
                entityType: 'Sale',
                entityId: saleId,
                metadata: {
                    refundId: refund.id,
                    refundNumber,
                    refundAmount,
                    debtAdjustment: amountToReduceFromBalance,
                    surplusAmount: remainingRefundAmount,
                    itemCount: items.length,
                    refundType
                },
                changes: {
                    items: items.map(i => ({
                        saleItemId: i.saleItemId,
                        quantity: i.quantity,
                        intent: i.intent
                    }))
                }
            }
        });

        logger.info(`Refund initiated and approved: ${refundNumber} for sale ${sale.invoiceNumber}`);
        return refund;
    }

    /**
     * Approve refund
     */
    async approveRefund(refundId, approverId) {
        const refund = await prisma.saleRefund.findUnique({
            where: { id: refundId },
            include: { items: true, originalSale: true }
        });

        if (!refund) {
            throw ApiError.notFound('Refund not found');
        }

        if (refund.status !== 'PENDING') {
            throw ApiError.badRequest(`Refund is already ${refund.status.toLowerCase()}`);
        }

        // 1. Process Inventory Impact (The Bucket Strategy)
        await this.processInventoryImpact(refund.items, refund.storeId);

        // 2. Financial Handling: Balance Reduction vs Credit Note vs Cash
        const refundAmount = Number(refund.refundAmount);
        const originalSale = refund.originalSale;
        const currentLocalBalance = Number(originalSale.balance || 0);

        let amountToReduceFromBalance = 0;
        if (currentLocalBalance > 0) {
            amountToReduceFromBalance = Math.min(refundAmount, currentLocalBalance);
            const newSaleBalance = currentLocalBalance - amountToReduceFromBalance;

            // Adjust payment status
            let newPaymentStatus = originalSale.paymentStatus;
            if (newSaleBalance <= 0) {
                newPaymentStatus = 'PAID';
            } else if (newSaleBalance < Number(originalSale.total)) {
                newPaymentStatus = 'PARTIAL';
            }

            // Update Sale
            await prisma.sale.update({
                where: { id: originalSale.id },
                data: {
                    balance: newSaleBalance,
                    paymentStatus: newPaymentStatus
                }
            });

            // Update Patient Balance
            if (originalSale.patientId) {
                const updatedPatient = await prisma.patient.update({
                    where: { id: originalSale.patientId },
                    data: { currentBalance: { decrement: amountToReduceFromBalance } }
                });

                // Create Ledger Entry
                await prisma.customerLedger.create({
                    data: {
                        storeId: refund.storeId,
                        patientId: originalSale.patientId,
                        type: 'CREDIT',
                        amount: amountToReduceFromBalance,
                        balanceAfter: updatedPatient.currentBalance,
                        referenceType: 'RETURN',
                        referenceId: refund.id,
                        notes: `Balance reduction for Return (Approved) on Sale #${originalSale.invoiceNumber}`
                    }
                });
            }
            logger.info(`Reduced balance for local sale ${originalSale.invoiceNumber} by ${amountToReduceFromBalance} (Approved).`);
        }

        // --- GLOBAL DEBT REDUCTION START ---
        let remainingRefundAmount = refundAmount - amountToReduceFromBalance;

        if (remainingRefundAmount > 0 && originalSale.patientId) {
            const patient = await prisma.patient.findUnique({
                where: { id: originalSale.patientId },
                select: { currentBalance: true }
            });

            const patientGlobalDebt = Number(patient?.currentBalance || 0);

            if (patientGlobalDebt > 0) {
                const globalDeduction = Math.min(remainingRefundAmount, patientGlobalDebt);

                // 1. Update Patient global balance
                const updatedPatient = await prisma.patient.update({
                    where: { id: originalSale.patientId },
                    data: { currentBalance: { decrement: globalDeduction } }
                });

                // 2. Find other unpaid sales to distribute this deduction
                const otherUnpaidSales = await prisma.sale.findMany({
                    where: {
                        patientId: originalSale.patientId,
                        balance: { gt: 0 },
                        id: { not: originalSale.id }
                    },
                    orderBy: { createdAt: 'asc' }
                });

                let tempDeduction = globalDeduction;
                for (const otherSale of otherUnpaidSales) {
                    if (tempDeduction <= 0) break;

                    const saleBalance = Number(otherSale.balance || 0);
                    const deductFromThisSale = Math.min(tempDeduction, saleBalance);
                    const newBalance = saleBalance - deductFromThisSale;

                    let newStat = otherSale.paymentStatus;
                    if (newBalance <= 0) newStat = 'PAID';
                    else if (newBalance < Number(otherSale.total)) newStat = 'PARTIAL';

                    await prisma.sale.update({
                        where: { id: otherSale.id },
                        data: { balance: newBalance, paymentStatus: newStat }
                    });

                    tempDeduction -= deductFromThisSale;
                }

                // 3. Ledger Entry for Global Adjustment
                await prisma.customerLedger.create({
                    data: {
                        storeId: refund.storeId,
                        patientId: originalSale.patientId,
                        type: 'CREDIT',
                        amount: globalDeduction,
                        balanceAfter: updatedPatient.currentBalance,
                        referenceType: 'RETURN',
                        referenceId: refund.id,
                        notes: `Global Debt Reduction from Approved Return on Sale #${originalSale.invoiceNumber}`
                    }
                });

                amountToReduceFromBalance += globalDeduction;
                remainingRefundAmount -= globalDeduction;
                logger.info(`Deducted ₹${globalDeduction} from global patient debt after local sale coverage (Approved).`);
            }
        }
        // --- GLOBAL DEBT REDUCTION END ---

        if (refund.refundType === 'STORE_CREDIT' && remainingRefundAmount > 0) {
            await creditNoteService.issueCreditNote({
                storeId: refund.storeId,
                amount: Number(remainingRefundAmount),
                issuedToId: originalSale.patientId || undefined,
                issuedById: approverId,
                refundId: refund.id, // Link to this refund
                notes: `Refund for Sale #${originalSale.invoiceNumber} (Remaining after balance adjustments)`
            });
        }

        // 3. Update original sale status
        const allRefunds = await prisma.saleRefund.findMany({
            where: { originalSaleId: refund.originalSaleId, status: 'APPROVED' },
            include: { items: true }
        });

        const saleItems = await prisma.saleItem.findMany({
            where: { saleId: refund.originalSaleId }
        });

        const returnedQuantities = {};
        allRefunds.forEach(r => {
            r.items.forEach(ri => {
                returnedQuantities[ri.saleItemId] = (returnedQuantities[ri.saleItemId] || 0) + ri.quantity;
            });
        });

        const isFullyRefunded = saleItems.every(si =>
            returnedQuantities[si.id] >= si.quantity
        );

        await prisma.sale.update({
            where: { id: refund.originalSaleId },
            data: {
                status: isFullyRefunded ? 'REFUNDED' : 'PARTIALLY_REFUNDED'
            }
        });

        const updatedRefund = await prisma.saleRefund.update({
            where: { id: refundId },
            data: {
                status: 'APPROVED',
                approvedBy: approverId,
                approvedAt: new Date(),
                completedAt: new Date() // Immediate completion
            },
        });

        logger.info(`Refund approved: ${refund.refundNumber} by ${approverId}`);
        return updatedRefund;
    }

    /**
     * Reject refund
     */
    async rejectRefund(refundId, reason) {
        const refund = await prisma.saleRefund.findUnique({
            where: { id: refundId },
        });

        if (!refund) {
            throw ApiError.notFound('Refund not found');
        }

        if (refund.status !== 'PENDING') {
            throw ApiError.badRequest(`Refund is already ${refund.status.toLowerCase()}`);
        }

        const updatedRefund = await prisma.saleRefund.update({
            where: { id: refundId },
            data: {
                status: 'REJECTED',
                refundReason: `${refund.refundReason || ''}\n\nRejection Reason: ${reason}`,
            },
        });

        logger.info(`Refund rejected: ${refund.refundNumber}`);
        return updatedRefund;
    }

    /**
     * Process inventory impact
     */
    async processInventoryImpact(items, storeId) {
        for (const item of items) {
            if (item.isResellable) {
                // Add back to main stock
                await prisma.inventoryBatch.update({
                    where: { id: item.batchId },
                    data: {
                        baseUnitQuantity: { increment: item.quantity }
                    }
                });
                // Log movement
                await prisma.stockMovement.create({
                    data: {
                        batchId: item.batchId,
                        movementType: 'IN',
                        quantity: item.quantity,
                        reason: 'Refund (Restock)',
                        referenceType: 'refund',
                        referenceId: item.refundId
                    }
                });
            } else {
                // Log quarantined items (not added back to stock)
                await prisma.stockMovement.create({
                    data: {
                        batchId: item.batchId,
                        movementType: 'OUT',
                        quantity: item.quantity,
                        reason: 'Refund (Quarantine - Not Resellable)',
                        referenceType: 'refund',
                        referenceId: item.refundId
                    }
                });
                logger.info(`Item quarantined (not restocked): Batch ${item.batchId}, Qty: ${item.quantity}`);
            }
        }
    }

    /**
     * Get refunds with filters
     */
    async getRefunds(storeId, filters = {}) {
        const { page = 1, limit = 20, status } = filters;
        const skip = (page - 1) * limit;

        const where = {
            storeId,
            ...(status && { status }),
        };

        const [refunds, total] = await Promise.all([
            prisma.saleRefund.findMany({
                where,
                skip,
                take: limit,
                include: {
                    items: true,
                    originalSale: {
                        select: {
                            invoiceNumber: true,
                            total: true,
                        },
                    },
                },
                orderBy: { createdAt: 'desc' },
            }),
            prisma.saleRefund.count({ where }),
        ]);

        return { refunds, total };
    }

    /**
     * Get refund by ID
     */
    async getRefundById(refundId) {
        const refund = await prisma.saleRefund.findUnique({
            where: { id: refundId },
            include: {
                items: true,
                originalSale: {
                    include: {
                        items: {
                            include: {
                                drug: true,
                            },
                        },
                        patient: true,
                    },
                },
                creditNote: true, // Include generated Credit Note
            },
        });

        if (!refund) {
            throw ApiError.notFound('Refund not found');
        }

        return refund;
    }

    /**
     * Generate refund number
     */
    async generateRefundNumber(storeId) {
        const today = new Date();
        const prefix = `RFD${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}`;

        let attempts = 0;
        const maxAttempts = 10;

        while (attempts < maxAttempts) {
            const lastRefund = await prisma.saleRefund.findFirst({
                where: {
                    storeId,
                    refundNumber: {
                        startsWith: prefix,
                    },
                },
                orderBy: { createdAt: 'desc' },
            });

            let sequence = 1;
            if (lastRefund) {
                const lastSequence = parseInt(lastRefund.refundNumber.slice(-4));
                sequence = lastSequence + 1;
            }

            const refundNumber = `${prefix}${String(sequence).padStart(4, '0')}`;

            // Check if this number already exists
            const existing = await prisma.saleRefund.findUnique({
                where: { refundNumber }
            });

            if (!existing) {
                return refundNumber;
            }

            attempts++;
        }

        // Fallback: use timestamp
        return `${prefix}${Date.now().toString().slice(-4)}`;
    }
}

module.exports = new SaleRefundService();
