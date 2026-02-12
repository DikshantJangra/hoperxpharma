const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middlewares/auth');
const { validateStoreAccess } = require('../middlewares/storeAccess');
const prisma = require('../config/database');
const PDFDocument = require('pdfkit');

/**
 * Generate and download subscription invoice PDF
 * POST /api/v1/subscriptions/payments/:paymentId/invoice
 */
router.post('/payments/:paymentId/invoice', authenticateToken, async (req, res, next) => {
    try {
        const { paymentId } = req.params;
        const userId = req.user.id;

        // Fetch payment with subscription and store details
        const payment = await prisma.payment.findUnique({
            where: { id: paymentId },
            include: {
                subscription: {
                    include: {
                        store: {
                            select: {
                                id: true,
                                name: true,
                                addressLine1: true,
                                addressLine2: true,
                                city: true,
                                state: true,
                                pinCode: true,
                                gstin: true,
                                email: true,
                                phoneNumber: true,
                            }
                        }
                    }
                }
            }
        });

        if (!payment) {
            return res.status(404).json({
                success: false,
                message: 'Payment not found'
            });
        }

        // Verify user has access to this payment's store
        const hasAccess = await prisma.storeUser.findFirst({
            where: {
                storeId: payment.subscription.storeId,
                userId: userId
            }
        });

        if (!hasAccess) {
            return res.status(403).json({
                success: false,
                message: 'Access denied'
            });
        }

        // Only generate invoice for successful payments
        if (payment.status !== 'SUCCESS') {
            return res.status(400).json({
                success: false,
                message: 'Invoice can only be generated for successful payments'
            });
        }

        // Generate invoice PDF
        const doc = new PDFDocument({
            size: 'A4',
            margins: { top: 40, bottom: 40, left: 50, right: 50 },
        });

        // Set response headers
        const invoiceNumber = `INV-${payment.id.slice(0, 8).toUpperCase()}`;
        const filename = `${invoiceNumber}.pdf`;

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

        // Pipe PDF to response
        doc.pipe(res);

        // Colors
        const emerald = '#047857';
        const emeraldLight = '#ECFDF5';
        const textDark = '#111827';
        const textMid = '#4B5563';
        const textLight = '#9CA3AF';
        const borderColor = '#E5E7EB';
        const pageWidth = doc.page.width;
        const contentWidth = pageWidth - 100;
        const leftCol = 50;
        const rightCol = pageWidth / 2 + 20;
        const rightColWidth = pageWidth - 50 - rightCol;

        // ─── TOP ACCENT BAR ───
        doc.rect(0, 0, pageWidth, 5).fill(emerald);

        // ─── HEADER ───
        let y = 30;

        doc.fontSize(20).fillColor(emerald).font('Helvetica-Bold').text('HopeRx', leftCol, y);
        doc.fontSize(8).fillColor(textLight).font('Helvetica')
            .text('Pharmacy Management Platform', leftCol, y + 24);

        // Invoice label (right)
        doc.fontSize(8).fillColor(textLight).font('Helvetica')
            .text('TAX INVOICE', rightCol, y, { width: rightColWidth, align: 'right' });
        doc.fontSize(13).fillColor(textDark).font('Helvetica-Bold')
            .text(invoiceNumber, rightCol, y + 12, { width: rightColWidth, align: 'right' });

        const invoiceDate = new Date(payment.completedAt || payment.createdAt);
        doc.fontSize(8).fillColor(textMid).font('Helvetica')
            .text(invoiceDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }), rightCol, y + 28, { width: rightColWidth, align: 'right' });

        // Paid badge
        const badgeX = pageWidth - 88;
        doc.roundedRect(badgeX, y + 42, 38, 14, 7).fill(emeraldLight);
        doc.fontSize(7).fillColor(emerald).font('Helvetica-Bold')
            .text('PAID', badgeX + 4, y + 45, { width: 30, align: 'center' });

        // ─── DIVIDER ───
        y += 68;
        doc.moveTo(leftCol, y).lineTo(pageWidth - 50, y).strokeColor(borderColor).lineWidth(0.5).stroke();

        // ─── BILLING: Two independent columns ───
        const billingStartY = y + 14;

        // LEFT: Issued By (just brand, no fake details)
        let yL = billingStartY;
        doc.fontSize(7).fillColor(textLight).font('Helvetica-Bold').text('ISSUED BY', leftCol, yL);
        yL += 12;
        doc.fontSize(10).fillColor(textDark).font('Helvetica-Bold').text('HopeRx', leftCol, yL);
        yL += 14;
        doc.fontSize(8).fillColor(textMid).font('Helvetica').text('Pharmacy Management Platform', leftCol, yL);
        yL += 11;
        doc.text('support@hoperx.in', leftCol, yL);

        // RIGHT: Billed To (with safe text wrapping)
        let yR = billingStartY;
        doc.fontSize(7).fillColor(textLight).font('Helvetica-Bold').text('BILLED TO', rightCol, yR);
        yR += 12;

        // Store name — use smaller font if name is very long to prevent overflow
        const storeName = payment.subscription.store.name || 'N/A';
        const nameFont = storeName.length > 40 ? 9 : 10;
        doc.fontSize(nameFont).fillColor(textDark).font('Helvetica-Bold')
            .text(storeName, rightCol, yR, { width: rightColWidth });
        yR += doc.heightOfString(storeName, { width: rightColWidth }) + 3;

        // Address
        const addressParts = [
            payment.subscription.store.addressLine1,
            payment.subscription.store.addressLine2,
            payment.subscription.store.city,
            payment.subscription.store.state,
            payment.subscription.store.pinCode
        ].filter(Boolean);
        const fullAddress = addressParts.join(', ');

        if (fullAddress) {
            doc.fontSize(8).fillColor(textMid).font('Helvetica')
                .text(fullAddress, rightCol, yR, { width: rightColWidth });
            yR += doc.heightOfString(fullAddress, { width: rightColWidth }) + 2;
        }

        if (payment.subscription.store.gstin) {
            doc.fontSize(7.5).fillColor(textMid).font('Helvetica')
                .text(`GSTIN: ${payment.subscription.store.gstin}`, rightCol, yR);
            yR += 10;
        }
        if (payment.subscription.store.phoneNumber) {
            doc.fontSize(7.5).fillColor(textMid).font('Helvetica')
                .text(`Phone: ${payment.subscription.store.phoneNumber}`, rightCol, yR);
            yR += 10;
        }
        if (payment.subscription.store.email) {
            doc.fontSize(7.5).fillColor(textMid).font('Helvetica')
                .text(payment.subscription.store.email, rightCol, yR);
            yR += 10;
        }

        // ─── DIVIDER ───
        y = Math.max(yL, yR) + 16;
        doc.moveTo(leftCol, y).lineTo(pageWidth - 50, y).strokeColor(borderColor).lineWidth(0.5).stroke();

        // ─── SUBSCRIPTION TABLE ───
        y += 14;
        doc.fontSize(9).fillColor(textDark).font('Helvetica-Bold').text('Subscription Details', leftCol, y);
        y += 20;

        const colDesc = leftCol + 5;
        const colCycle = 300;
        const colMethod = 380;
        const colAmt = pageWidth - 50;

        // Table header
        doc.rect(leftCol, y, contentWidth, 24).fill('#F9FAFB');
        doc.fontSize(7).fillColor(textLight).font('Helvetica-Bold');
        doc.text('DESCRIPTION', colDesc, y + 8);
        doc.text('CYCLE', colCycle, y + 8);
        doc.text('METHOD', colMethod, y + 8);
        doc.text('AMOUNT', colAmt - 55, y + 8, { width: 50, align: 'right' });
        y += 24;

        // Table row
        const amount = payment.amount || (payment.amountPaise / 100);

        doc.fontSize(9).fillColor(textDark).font('Helvetica-Bold')
            .text(payment.planDisplayName || payment.planName, colDesc, y + 7, { width: 230 });
        doc.fontSize(8).fillColor(textMid).font('Helvetica')
            .text((payment.billingCycle || 'Monthly').charAt(0).toUpperCase() + (payment.billingCycle || 'Monthly').slice(1).toLowerCase(), colCycle, y + 8);
        doc.text((payment.method || 'Online').charAt(0).toUpperCase() + (payment.method || 'Online').slice(1), colMethod, y + 8);
        doc.fontSize(9).fillColor(textDark).font('Helvetica-Bold')
            .text(`₹${amount.toFixed(2)}`, colAmt - 55, y + 7, { width: 50, align: 'right' });

        y += 30;
        doc.moveTo(leftCol, y).lineTo(pageWidth - 50, y).strokeColor(borderColor).lineWidth(0.5).stroke();

        // ─── TOTALS (right-aligned) ───
        y += 10;
        const tw = 190;
        const tx = pageWidth - 50 - tw;

        const totalAmount = amount;
        // GST ON TOP: new payments have metadata.basePrice; old payments: amount IS the base
        const baseAmount = payment.metadata?.basePrice ? parseFloat(payment.metadata.basePrice) : totalAmount;
        const cgst = (totalAmount - baseAmount) / 2;
        const sgst = cgst;

        doc.fontSize(8).fillColor(textMid).font('Helvetica');
        doc.text('Subtotal (Excl. Tax)', tx, y);
        doc.text(`₹${baseAmount.toFixed(2)}`, tx + tw - 55, y, { width: 50, align: 'right' });
        y += 13;
        doc.text('CGST (9%)', tx, y);
        doc.text(`₹${cgst.toFixed(2)}`, tx + tw - 55, y, { width: 50, align: 'right' });
        y += 13;
        doc.text('SGST (9%)', tx, y);
        doc.text(`₹${sgst.toFixed(2)}`, tx + tw - 55, y, { width: 50, align: 'right' });

        y += 14;
        doc.moveTo(tx, y).lineTo(tx + tw, y).strokeColor(borderColor).lineWidth(0.5).stroke();
        y += 7;

        doc.roundedRect(tx - 4, y - 3, tw + 8, 22, 5).fill(emeraldLight);
        doc.fontSize(10).fillColor(emerald).font('Helvetica-Bold')
            .text('Grand Total', tx, y + 2);
        doc.text(`₹${totalAmount.toFixed(2)}`, tx + tw - 70, y + 2, { width: 65, align: 'right' });

        // ─── PAYMENT INFO (compact) ───
        y += 36;
        doc.moveTo(leftCol, y).lineTo(pageWidth - 50, y).strokeColor(borderColor).lineWidth(0.5).stroke();
        y += 12;

        doc.fontSize(9).fillColor(textDark).font('Helvetica-Bold').text('Payment Information', leftCol, y);
        y += 16;

        doc.fontSize(7).fillColor(textLight).font('Helvetica-Bold');
        doc.text('PAYMENT METHOD', leftCol, y);
        doc.text('TRANSACTION ID', 180, y);
        doc.text('PAYMENT DATE', 370, y);
        y += 11;

        doc.fontSize(8.5).fillColor(textDark).font('Helvetica')
            .text((payment.method || 'Razorpay').charAt(0).toUpperCase() + (payment.method || 'Razorpay').slice(1), leftCol, y);
        doc.font('Courier').fontSize(7.5)
            .text(payment.razorpayPaymentId || payment.razorpayOrderId, 180, y);
        doc.font('Helvetica').fontSize(8.5)
            .text(invoiceDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }), 370, y);

        // ─── FOOTER (fixed to bottom of page 1) ───
        const footerY = doc.page.height - 60;

        doc.moveTo(leftCol, footerY).lineTo(pageWidth - 50, footerY).strokeColor(emerald).lineWidth(0.8).stroke();

        doc.fontSize(8).fillColor(emerald).font('Helvetica-Bold')
            .text('Powered by HopeRx Pharma OS', leftCol, footerY + 8, { width: contentWidth, align: 'center' });

        doc.fontSize(6.5).fillColor(textLight).font('Helvetica')
            .text('This is a computer-generated tax invoice and does not require a physical signature. For support: support@hoperx.in', leftCol, footerY + 20, { width: contentWidth, align: 'center' });

        // Bottom accent bar
        doc.rect(0, doc.page.height - 5, pageWidth, 5).fill(emerald);

        doc.end();

    } catch (error) {
        console.error('[Invoice] Generation failed:', error);
        next(error);
    }
});

module.exports = router;
