const grnService = require('../../services/grn/grnService');
const ApiError = require('../../utils/ApiError');
const logger = require('../../config/logger');

/**
 * GRN Controller - HTTP handlers for GRN operations
 */
class GRNController {
    /**
     * Initialize GRN from PO
     * POST /api/v1/grn
     */
    async createGRN(req, res, next) {
        try {
            const { poId, receivedBy } = req.body;
            const userId = req.user.id;

            const grn = await grnService.initializeGRN({
                poId,
                userId,
                receivedBy: receivedBy || userId
            });

            res.status(201).json({
                success: true,
                data: grn,
                message: 'GRN initialized successfully'
            });
        } catch (error) {
            logger.error('Error in createGRN:', error);
            next(error);
        }
    }

    /**
     * Get GRN by ID
     * GET /api/v1/grn/:id
     */
    async getGRN(req, res, next) {
        try {
            const { id } = req.params;

            const grn = await grnService.getGRNById(id);

            res.json({
                success: true,
                data: grn
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * Get GRNs with filters
     * GET /api/v1/grn
     */
    async getGRNs(req, res, next) {
        try {
            const { status, limit, offset } = req.query;
            const storeId = req.storeId; // Use validated store access provided by middleware

            const grns = await grnService.getGRNs({
                storeId,
                status,
                limit: limit ? parseInt(limit) : 50,
                offset: offset ? parseInt(offset) : 0
            });

            res.json({
                success: true,
                data: grns,
                count: grns.length
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * Get GRNs by PO
     * GET /api/v1/grn/po/:poId
     */
    async getGRNsByPO(req, res, next) {
        try {
            const { poId } = req.params;

            const grns = await grnService.getGRNsByPO(poId);

            res.json({
                success: true,
                data: grns,
                count: grns.length
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * Update GRN item receiving details
     * PATCH /api/v1/grn/:id/items/:itemId
     */
    async updateGRNItem(req, res, next) {
        try {
            const { id, itemId } = req.params;
            const details = req.body;
            console.log(`[DEBUG] updateGRNItem payload for ${itemId}:`, JSON.stringify(details));
            const userId = req.user.id;

            const updatedItem = await grnService.updateReceivingDetails({
                grnId: id,
                itemId,
                details,
                userId
            });

            res.json({
                success: true,
                data: updatedItem,
                message: 'GRN item updated successfully'
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * Split batch
     * POST /api/v1/grn/:id/items/:itemId/split
     */
    async splitBatch(req, res, next) {
        try {
            const { id, itemId } = req.params;
            const { splitData } = req.body;
            const userId = req.user.id;

            const newItems = await grnService.splitBatch({
                grnId: id,
                itemId,
                splitData,
                userId
            });

            res.json({
                success: true,
                data: newItems,
                message: 'Batch split successfully'
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * Delete GRN item (child batch)
     * DELETE /api/v1/grn/:id/items/:itemId
     */
    async deleteGRNItem(req, res, next) {
        try {
            const { id, itemId } = req.params;
            const userId = req.user.id;

            await grnService.deleteGRNItem({
                grnId: id,
                itemId,
                userId
            });

            res.json({
                success: true,
                message: 'GRN item deleted successfully'
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * Record discrepancy
     * POST /api/v1/grn/:id/discrepancies
     */
    async recordDiscrepancy(req, res, next) {
        try {
            const { id } = req.params;
            const { grnItemId, reason, resolution, description, debitNoteValue } = req.body;
            const userId = req.user.id;

            const discrepancy = await grnService.handleDiscrepancy({
                grnId: id,
                grnItemId,
                reason,
                resolution,
                description,
                debitNoteValue,
                userId
            });

            res.status(201).json({
                success: true,
                data: discrepancy,
                message: 'Discrepancy recorded successfully'
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * Complete GRN
     * POST /api/v1/grn/:id/complete
     */
    async completeGRN(req, res, next) {
        try {
            const { id } = req.params;
            const { supplierInvoiceNo, supplierInvoiceDate, notes, targetStatus, paymentStatus } = req.body;
            const userId = req.user.id;

            const completedGRN = await grnService.completeGRN({
                grnId: id,
                userId,
                supplierInvoiceNo,
                supplierInvoiceDate,
                notes,
                targetStatus,
                paymentStatus
            });

            res.json({
                success: true,
                data: completedGRN,
                message: 'GRN completed successfully. Inventory updated.'
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * Update GRN (for draft saving)
     * PATCH /api/v1/grn/:id
     */
    async updateGRN(req, res, next) {
        try {
            const { id } = req.params;
            const updates = req.body;
            const userId = req.user.id;

            const updatedGRN = await grnService.updateGRN({
                grnId: id,
                updates,
                userId
            });

            res.json({
                success: true,
                data: updatedGRN,
                message: 'GRN updated successfully'
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * Cancel GRN
     * DELETE /api/v1/grn/:id
     */
    async cancelGRN(req, res, next) {
        try {
            const { id } = req.params;
            const { supplierInvoiceNo, supplierInvoiceDate, notes } = req.body || {};
            const userId = req.user.id;

            const cancelledGRN = await grnService.cancelGRN({
                grnId: id,
                userId,
                supplierInvoiceNo,
                supplierInvoiceDate,
                notes
            });

            res.json({
                success: true,
                data: cancelledGRN,
                message: 'GRN cancelled successfully'
            });
        } catch (error) {
            next(error);
        }
    }

    /**
     * Get GRN PDF
     * GET /api/v1/grn/:id/pdf
     */
    async getGRNPdf(req, res, next) {
        try {
            const { id } = req.params;
            const pdfService = require('../../services/pdf/pdfService');

            const grn = await grnService.getGRNById(id);

            if (!grn) {
                throw new ApiError(404, 'GRN not found');
            }

            const pdfBuffer = await pdfService.generateGRNPdf(grn);

            res.set({
                'Content-Type': 'application/pdf',
                'Content-Disposition': `attachment; filename=GRN-${grn.grnNumber}.pdf`,
                'Content-Length': pdfBuffer.length
            });

            res.send(pdfBuffer);
        } catch (error) {
            console.error("===== GRN PDF ENCOUNTERED ERROR =====", error);
            res.status(500).json({ success: false, message: error.message, stack: error.stack });
        }
    }

    /**
     * Send GRN via Email
     * POST /api/v1/grn/:id/email
     */
    async sendGRNEmail(req, res, next) {
        try {
            const { id } = req.params;
            const { to } = req.body;
            const pdfService = require('../../services/pdf/pdfService');
            const emailService = require('../../services/email/emailService');

            if (!to) {
                throw new ApiError(400, 'Recipient email is required');
            }

            const grn = await grnService.getGRNById(id);

            if (!grn) {
                throw new ApiError(404, 'GRN not found');
            }

            const pdfBuffer = await pdfService.generateGRNPdf(grn);

            await emailService.sendEmail({
                to,
                subject: `GRN ${grn.grnNumber} - Receipt Confirmation`,
                html: `<p>Please find attached the Goods Receipt Note for your reference.</p>`,
                attachments: [{
                    filename: `GRN-${grn.grnNumber}.pdf`,
                    content: pdfBuffer
                }]
            });

            res.json({
                success: true,
                message: 'Email sent successfully'
            });
        } catch (error) {
            next(error);
        }
    }
}

module.exports = new GRNController();
