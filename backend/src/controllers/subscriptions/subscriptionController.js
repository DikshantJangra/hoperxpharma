const subscriptionService = require('../../services/subscriptions/subscriptionService');
const asyncHandler = require('../../middlewares/asyncHandler');
const ApiResponse = require('../../utils/ApiResponse');
const ApiError = require('../../utils/ApiError');

/**
 * Get current store's subscription status
 * @route GET /api/v1/subscriptions/status
 */
const getSubscriptionStatus = asyncHandler(async (req, res) => {
    const storeId = req.storeId || req.user?.storeId;

    if (!storeId) {
        throw ApiError.badRequest('Store ID is required');
    }

    try {
        const subscription = await subscriptionService.getStoreSubscription(storeId);

        res.status(200).json(
            new ApiResponse(200, {
                id: subscription.id,
                status: subscription.status,
                activeVerticals: subscription.activeVerticals || [],
                comboBundle: subscription.comboBundle,
                monthlyAmount: subscription.monthlyAmount,
                billingCycle: subscription.billingCycle || 'monthly',
                currentPeriodStart: subscription.currentPeriodStart,
                currentPeriodEnd: subscription.currentPeriodEnd,
                trialEndsAt: subscription.trialEndsAt,
                autoRenew: subscription.autoRenew,
                welcomeShown: subscription.welcomeShown || false,
                welcomeShownAt: subscription.welcomeShownAt,
                plan: subscription.plan ? {
                    id: subscription.plan.id,
                    name: subscription.plan.name,
                    displayName: subscription.plan.displayName,
                    description: subscription.plan.description,
                    price: subscription.plan.price,
                    yearlyPrice: subscription.plan.yearlyPrice,
                    currency: subscription.plan.currency,
                    patientLimit: subscription.plan.patientLimit,
                    prescriptionLimit: subscription.plan.prescriptionLimit,
                    storageLimit: subscription.plan.storageLimit,
                    multiStore: subscription.plan.multiStore,
                } : null,
            }, 'Subscription status retrieved successfully')
        );
    } catch (error) {
        // If no subscription found, return default trial state
        if (error.statusCode === 404) {
            res.status(200).json(
                new ApiResponse(200, {
                    status: 'TRIAL',
                    activeVerticals: ['retail'],
                    comboBundle: null,
                    monthlyAmount: 0,
                    billingCycle: 'monthly',
                    currentPeriodStart: new Date(),
                    currentPeriodEnd: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 days
                    trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
                    autoRenew: false,
                    welcomeShown: false,
                    welcomeShownAt: null,
                    plan: null,
                }, 'Default trial subscription')
            );
        } else {
            throw error;
        }
    }
});

/**
 * Get all subscription plans
 * @route GET /api/v1/subscriptions/plans
 */
const getPlans = asyncHandler(async (req, res) => {
    const plans = await subscriptionService.getPlans();

    res.status(200).json(
        new ApiResponse(200, plans, 'Subscription plans retrieved successfully')
    );
});

/**
 * Get subscription usage
 * @route GET /api/v1/subscriptions/usage
 */
const getUsage = asyncHandler(async (req, res) => {
    const storeId = req.storeId || req.user?.storeId;

    if (!storeId) {
        throw ApiError.badRequest('Store ID is required');
    }

    const usage = await subscriptionService.getUsage(storeId);

    res.status(200).json(
        new ApiResponse(200, usage, 'Subscription usage retrieved successfully')
    );
});

/**
 * Get subscription payment history
 * @route GET /api/v1/subscriptions/payments
 */
const getSubscriptionPayments = asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const { storeId, limit = 20, offset = 0 } = req.query;

    if (!storeId) {
        throw ApiError.badRequest('Store ID is required');
    }

    const prisma = require('../../db/prisma');

    // Verify access
    const storeUser = await prisma.storeUser.findUnique({
        where: { userId_storeId: { userId, storeId } }
    });

    if (!storeUser) {
        throw new ApiError(403, 'Access denied');
    }

    const [payments, total] = await Promise.all([
        prisma.payment.findMany({
            where: { storeId, status: { in: ['SUCCESS', 'PROCESSING', 'FAILED'] } },
            orderBy: { createdAt: 'desc' },
            take: parseInt(limit),
            skip: parseInt(offset),
            select: {
                id: true,
                amount: true,
                currency: true,
                status: true,
                method: true,
                razorpayOrderId: true,
                razorpayPaymentId: true,
                createdAt: true,
                completedAt: true,
                metadata: true
            }
        }),
        prisma.payment.count({
            where: { storeId, status: { in: ['SUCCESS', 'PROCESSING', 'FAILED'] } }
        })
    ]);

    res.status(200).json(
        new ApiResponse(200, {
            payments: payments.map(p => ({
                id: p.id,
                amount: parseFloat(p.amount),
                currency: p.currency,
                status: p.status,
                method: p.method,
                razorpayOrderId: p.razorpayOrderId,
                razorpayPaymentId: p.razorpayPaymentId,
                planName: p.metadata?.planName || 'Unknown',
                planDisplayName: p.metadata?.planDisplayName || 'Subscription',
                billingCycle: p.metadata?.billingCycle || 'monthly',
                createdAt: p.createdAt,
                completedAt: p.completedAt,
                metadata: p.metadata || {}
            })),
            pagination: {
                total,
                limit: parseInt(limit),
                offset: parseInt(offset),
                hasMore: parseInt(offset) + parseInt(limit) < total
            }
        }, 'Payment history retrieved')
    );
});

/**
 * Download invoice PDF for a payment
 * @route POST /api/v1/subscriptions/payments/:paymentId/invoice
 */
const downloadInvoice = asyncHandler(async (req, res) => {
    const { paymentId } = req.params;
    const userId = req.user.id;
    const prisma = require('../../db/prisma');
    const PDFDocument = require('pdfkit');

    // Fetch payment
    const payment = await prisma.payment.findUnique({
        where: { id: paymentId }
    });

    if (!payment) throw ApiError.notFound('Payment not found');

    // Fetch subscription and store separately since relation is not defined in schema
    const subscription = await prisma.subscription.findUnique({
        where: { storeId: payment.storeId || undefined },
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
                    phoneNumber: true
                }
            }
        }
    });

    let storeId = subscription?.storeId;
    let storeDetails = subscription?.store;

    if (!storeId && payment.storeId) {
        storeId = payment.storeId;
        if (!storeDetails) {
            storeDetails = await prisma.store.findUnique({
                where: { id: storeId },
                select: {
                    name: true,
                    addressLine1: true,
                    addressLine2: true,
                    city: true,
                    state: true,
                    pinCode: true,
                    gstin: true,
                    email: true,
                    phoneNumber: true
                }
            });
        }
    }

    if (!storeId) {
        throw ApiError.badRequest('Could not verify store ownership for this payment');
    }

    const hasAccess = await prisma.storeUser.findFirst({
        where: { storeId, userId }
    });

    if (!hasAccess) throw ApiError.forbidden('Access denied');
    if (payment.status !== 'SUCCESS') throw ApiError.badRequest('Invoice only for successful payments');

    // --- Tax Calculation (GST ON TOP of base/plan price) ---
    const totalAmount = parseFloat(payment.amount);
    // For NEW payments: metadata.basePrice = plan price, totalAmount = plan + 18% GST
    // For OLD payments: totalAmount IS the plan price (GST wasn't charged), so base = totalAmount
    const baseValue = payment.metadata?.basePrice
        ? parseFloat(payment.metadata.basePrice)
        : totalAmount;
    const gstTotal = totalAmount - baseValue;
    const cgst = gstTotal / 2;
    const sgst = gstTotal / 2;

    const invoiceNumber = `INV-${payment.id.slice(0, 8).toUpperCase()}`;
    const invoiceDate = new Date(payment.completedAt || payment.createdAt);

    // --- Generate PDF (STRICT SINGLE PAGE) ---
    // margin: 0 is CRITICAL to prevent auto-page-break when drawing footer
    const doc = new PDFDocument({ size: 'A4', margin: 0, bufferPages: true, autoFirstPage: true });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoiceNumber}.pdf"`);
    doc.pipe(res);

    const PW = doc.page.width;   // 595.28
    const PH = doc.page.height;  // 841.89
    const L = 50;                // left margin emulation
    const R = PW - 50;           // right margin emulation
    const CW = R - L;            // content width
    const RC = PW / 2 + 15;     // right column start
    const RCW = R - RC;         // right column width

    const C = { theme: '#047857', light: '#ECFDF5', text: '#111827', muted: '#6B7280', faint: '#9CA3AF', border: '#E5E7EB' };

    // Helper: all text calls use lineBreak:false to prevent any cursor-based page breaks
    const t = (str, x, y, opts = {}) => { doc.text(str, x, y, { lineBreak: false, ...opts }); };
    // Helper for wrapped text (constrained height, no page breaks)
    const tw = (str, x, y, w, maxH) => { doc.text(str, x, y, { width: w, height: maxH || 50, lineBreak: true }); };

    // ═══ TOP BAR ═══
    doc.rect(0, 0, PW, 4).fill(C.theme);

    // ═══ HEADER ═══
    doc.fillColor(C.theme).font('Helvetica-Bold').fontSize(20); t('HopeRx', L, 30);
    doc.fillColor(C.faint).font('Helvetica').fontSize(8); t('Pharmacy Management Platform', L, 52);

    doc.fillColor(C.text).font('Helvetica-Bold').fontSize(16); t('TAX INVOICE', RC, 30, { width: RCW, align: 'right' });
    doc.fillColor(C.muted).font('Helvetica').fontSize(8); t(invoiceDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }), RC, 50, { width: RCW, align: 'right' });

    // ═══ DIVIDER ═══
    doc.moveTo(L, 70).lineTo(R, 70).strokeColor(C.border).lineWidth(0.5).stroke();

    // ═══ BILLING ═══
    const BY = 85;

    // Left: Issued By
    doc.fillColor(C.faint).font('Helvetica-Bold').fontSize(6.5); t('ISSUED BY', L, BY);
    doc.fillColor(C.text).font('Helvetica-Bold').fontSize(9.5); t('HopeRx', L, BY + 12);
    doc.fillColor(C.muted).font('Helvetica').fontSize(7.5); t('Pharmacy Management Platform', L, BY + 24);
    doc.fillColor(C.muted).font('Helvetica').fontSize(7.5); t('support@hoperx.in', L, BY + 34);

    // Right: Billed To
    let bY = BY;
    doc.fillColor(C.faint).font('Helvetica-Bold').fontSize(6.5); t('BILLED TO', RC, bY);
    bY += 12;

    const storeName = storeDetails?.name || 'Valued Pharmacy';
    const nSz = storeName.length > 50 ? 7.5 : (storeName.length > 35 ? 8.5 : 9.5);
    doc.fillColor(C.text).font('Helvetica-Bold').fontSize(nSz);
    tw(storeName, RC, bY, RCW, 30);
    bY += doc.heightOfString(storeName, { width: RCW }) + 2;

    const addr = [
        storeDetails?.addressLine1, storeDetails?.addressLine2,
        [storeDetails?.city, storeDetails?.state, storeDetails?.pinCode].filter(Boolean).join(', ')
    ].filter(Boolean).join(', ');

    if (addr) {
        doc.fillColor(C.muted).font('Helvetica').fontSize(7);
        tw(addr, RC, bY, RCW, 30);
        bY += doc.heightOfString(addr, { width: RCW }) + 2;
    }
    if (storeDetails?.gstin) {
        doc.fillColor(C.muted).font('Helvetica').fontSize(7.5); t(`GSTIN: ${storeDetails.gstin}`, RC, bY);
        bY += 10;
    }
    if (storeDetails?.phoneNumber) {
        doc.fillColor(C.muted).font('Helvetica').fontSize(7.5); t(`Phone: ${storeDetails.phoneNumber}`, RC, bY);
        bY += 10;
    }

    // ═══ SUMMARY BOX ═══
    const sY = Math.max(BY + 52, bY) + 12;
    doc.rect(L, sY, CW, 38).fillColor('#F9FAFB').fill();
    doc.strokeColor(C.border).rect(L, sY, CW, 38).stroke();

    const sR = sY + 10;
    doc.fillColor(C.faint).font('Helvetica-Bold').fontSize(6); t('INVOICE NO', L + 15, sR);
    doc.fillColor(C.text).font('Helvetica-Bold').fontSize(8.5); t(invoiceNumber, L + 15, sR + 12);

    doc.fillColor(C.faint).font('Helvetica-Bold').fontSize(6); t('BILLING DATE', L + 130, sR);
    doc.fillColor(C.text).font('Helvetica-Bold').fontSize(8.5); t(invoiceDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }), L + 130, sR + 12);

    doc.fillColor(C.faint).font('Helvetica-Bold').fontSize(6); t('PAYMENT METHOD', L + 250, sR);
    doc.fillColor(C.text).font('Helvetica-Bold').fontSize(8.5); t(payment.method?.toUpperCase() || 'ONLINE', L + 250, sR + 12);

    doc.fillColor(C.faint).font('Helvetica-Bold').fontSize(6); t('AMOUNT PAID', L + 370, sR);
    doc.fillColor(C.theme).font('Helvetica-Bold').fontSize(10.5); t(`INR ${totalAmount.toFixed(2)}`, L + 370, sR + 11);

    // ═══ TABLE ═══
    let tY = sY + 50;
    doc.fillColor(C.faint).font('Helvetica-Bold').fontSize(7);
    t('DESCRIPTION', L, tY); t('SAC', L + 220, tY);
    t('RATE', L + 280, tY, { width: 60, align: 'right' });
    t('QTY', L + 350, tY, { width: 40, align: 'right' });
    t('AMOUNT', L + 400, tY, { width: 95, align: 'right' });

    doc.moveTo(L, tY + 12).lineTo(R, tY + 12).strokeColor(C.border).lineWidth(0.5).stroke();

    tY += 22;
    const planName = payment.metadata?.planDisplayName || 'HopeRx Pharmacy OS License';
    doc.fillColor(C.text).font('Helvetica-Bold').fontSize(9); t(planName, L, tY);
    doc.fillColor(C.muted).font('Helvetica').fontSize(7.5); t('Cloud-based pharmacy subscription', L, tY + 12);

    doc.fillColor(C.text).font('Helvetica').fontSize(8);
    t('998311', L + 220, tY);
    t(baseValue.toFixed(2), L + 280, tY, { width: 60, align: 'right' });
    t('1', L + 350, tY, { width: 40, align: 'right' });
    doc.font('Helvetica-Bold');
    t(baseValue.toFixed(2), L + 400, tY, { width: 95, align: 'right' });

    // ═══ TOTALS ═══
    tY += 40;
    doc.moveTo(L + 280, tY).lineTo(R, tY).strokeColor(C.border).lineWidth(0.5).stroke();

    const row = (label, val, y, bold) => {
        doc.fillColor(C.muted).font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 9 : 8); t(label, L + 280, y);
        doc.fillColor(C.text).font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 9.5 : 8); t(`INR ${val}`, L + 380, y, { width: 115, align: 'right' });
    };

    row('Sub-Total', baseValue.toFixed(2), tY + 12);
    row('CGST (9%)', cgst.toFixed(2), tY + 28);
    row('SGST (9%)', sgst.toFixed(2), tY + 44);

    doc.rect(L + 280, tY + 58, R - (L + 280), 26).fillColor(C.light).fill();
    row('Grand Total', totalAmount.toFixed(2), tY + 66, true);

    // ═══ PAYMENT PROOF + TERMS ═══
    const fY = tY + 100;

    doc.rect(L, fY, 180, 46).fillColor(C.light).fill();
    doc.fillColor('#065F46').font('Helvetica-Bold').fontSize(8.5); t('PAYMENT SUCCESSFUL', L + 10, fY + 8);
    doc.fillColor('#065F46').font('Helvetica').fontSize(7); t(`Razorpay ID: ${payment.razorpayPaymentId || 'N/A'}`, L + 10, fY + 22);
    doc.fillColor('#065F46').font('Helvetica').fontSize(7); t(`Time: ${invoiceDate.toLocaleTimeString()}`, L + 10, fY + 32);

    doc.fillColor(C.faint).font('Helvetica-Bold').fontSize(7); t('TERMS & CONDITIONS', RC, fY);
    doc.fillColor(C.muted).font('Helvetica').fontSize(6.5);
    t('1. Subscription is non-refundable once activated.', RC, fY + 12);
    t('2. Access valid as per the selected billing cycle.', RC, fY + 22);
    t('3. Computer-generated document, signature not required.', RC, fY + 32);

    // ═══ FOOTER ═══
    const footerY = PH - 45;
    doc.moveTo(L, footerY).lineTo(R, footerY).strokeColor(C.theme).lineWidth(0.8).stroke();
    doc.fillColor(C.theme).font('Helvetica-Bold').fontSize(8); t('Powered by HopeRx Pharma OS', 0, footerY + 8, { width: PW, align: 'center' });
    doc.fillColor(C.faint).font('Helvetica').fontSize(6); t('This is a computer-generated tax invoice. For support: support@hoperx.in', 0, footerY + 19, { width: PW, align: 'center' });
    doc.rect(0, PH - 5, PW, 5).fill(C.theme);

    doc.end();
});

/**
 * Mark welcome experience as shown
 * @route POST /api/v1/subscriptions/:subscriptionId/mark-welcome-shown
 */
const markWelcomeShown = asyncHandler(async (req, res) => {
    const { subscriptionId } = req.params;
    const userId = req.user.id;
    const prisma = require('../../db/prisma');

    // Get subscription with store to verify access
    const subscription = await prisma.subscription.findUnique({
        where: { id: subscriptionId },
        include: { store: true }
    });

    if (!subscription) {
        throw ApiError.notFound('Subscription not found');
    }

    // Verify user has access to this subscription's store
    const hasAccess = await prisma.storeUser.findFirst({
        where: {
            storeId: subscription.storeId,
            userId: userId
        }
    });

    if (!hasAccess) {
        throw ApiError.forbidden('Access denied');
    }

    // Update welcome flag — ALWAYS update welcomeShownAt so it stays current
    // This prevents the "isFreshUpgrade" check from re-triggering on every reload
    const updated = await prisma.subscription.update({
        where: { id: subscriptionId },
        data: {
            welcomeShown: true,
            welcomeShownAt: new Date()
        },
        select: {
            id: true,
            welcomeShown: true,
            welcomeShownAt: true
        }
    });

    res.status(200).json(
        new ApiResponse(200, updated, 'Welcome marked as shown')
    );
});

module.exports = {
    getSubscriptionStatus,
    getPlans,
    getUsage,
    getSubscriptionPayments,
    downloadInvoice,
    markWelcomeShown,
};
