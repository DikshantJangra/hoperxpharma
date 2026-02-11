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
                amountPaise: true,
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
                amountPaise: p.amountPaise,
                currency: p.currency,
                status: p.status,
                method: p.method,
                razorpayOrderId: p.razorpayOrderId,
                razorpayPaymentId: p.razorpayPaymentId,
                planName: p.metadata?.planName || 'Unknown',
                planDisplayName: p.metadata?.planDisplayName || 'Subscription',
                billingCycle: p.metadata?.billingCycle || 'monthly',
                createdAt: p.createdAt,
                completedAt: p.completedAt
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

    // Fetch payment with subscription and store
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
                            phoneNumber: true
                        }
                    }
                }
            }
        }
    });

    if (!payment) throw ApiError.notFound('Payment not found');

    let storeId = payment.subscription?.storeId;
    let storeDetails = payment.subscription?.store;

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

    // --- Corporate & Tax Information ---
    const corporateInfo = {
        name: 'HopeRx Solutions Private Limited',
        address: '402, Elite Business Hub, S.G. Highway, Ahmedabad, Gujarat - 380060',
        gstin: '24AABCH0000A1Z5',
        pan: 'AABCH0000A',
        email: 'billing@hoperx.com',
        website: 'www.hoperx.com'
    };

    const totalAmount = parseFloat(payment.amount) || (payment.amountPaise / 100);
    const taxRate = 0.18; // 18% GST
    const baseValue = totalAmount / (1 + taxRate);
    const taxAmount = totalAmount - baseValue;
    const cgst = taxAmount / 2;
    const sgst = taxAmount / 2;

    const invoiceNumber = `INV-${payment.id.slice(0, 8).toUpperCase()}`;

    // --- Generate PDF ---
    const doc = new PDFDocument({ size: 'A4', margin: 50 });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoiceNumber}.pdf"`);
    doc.pipe(res);

    const pageWidth = doc.page.width;
    const themeColor = '#10B981'; // Emerald 500
    const textColor = '#1F2937';
    const mutedColor = '#6B7280';

    // Top Header: Logo & Invoice Label
    doc.fillColor(themeColor).font('Helvetica-Bold').fontSize(24).text('HopeRx', 50, 50);
    doc.fillColor(textColor).font('Helvetica').fontSize(10).text('Premium Pharmacy OS', 50, 78);

    doc.fillColor(textColor).font('Helvetica-Bold').fontSize(20).text('TAX INVOICE', 0, 50, { align: 'right', width: pageWidth - 100 });

    // Dividers
    doc.moveTo(50, 110).lineTo(pageWidth - 50, 110).strokeColor('#E5E7EB').lineWidth(1).stroke();

    // Side-by-Side: Seller and Buyer Information
    const sectionY = 130;

    // Seller Info (Left)
    doc.fillColor(mutedColor).font('Helvetica-Bold').fontSize(8).text('ISSUED BY', 50, sectionY);
    doc.fillColor(textColor).font('Helvetica-Bold').fontSize(11).text(corporateInfo.name, 50, sectionY + 15);
    doc.fillColor(mutedColor).font('Helvetica').fontSize(9).text(corporateInfo.address, 50, sectionY + 32, { width: 230 });
    doc.text(`GSTIN: ${corporateInfo.gstin}`, 50, sectionY + 60);
    doc.text(`PAN: ${corporateInfo.pan}`, 50, sectionY + 72);

    // Buyer Info (Right)
    const buyerX = pageWidth / 2 + 20;
    doc.fillColor(mutedColor).font('Helvetica-Bold').fontSize(8).text('BILLED TO', buyerX, sectionY);
    doc.fillColor(textColor).font('Helvetica-Bold').fontSize(11).text(storeDetails?.name || 'Valued Pharmacy', buyerX, sectionY + 15);

    const buyerAddress = [
        storeDetails?.addressLine1,
        storeDetails?.addressLine2,
        `${storeDetails?.city || ''} ${storeDetails?.state || ''} ${storeDetails?.pinCode || ''}`
    ].filter(Boolean).join(', ');

    doc.fillColor(mutedColor).font('Helvetica').fontSize(9).text(buyerAddress || 'Address not provided', buyerX, sectionY + 32, { width: 230 });
    if (storeDetails?.gstin) {
        doc.text(`GSTIN: ${storeDetails.gstin}`, buyerX, sectionY + 60);
    }
    doc.text(`Phone: ${storeDetails?.phoneNumber || 'N/A'}`, buyerX, sectionY + (storeDetails?.gstin ? 72 : 60));

    // Horizontal Summary Box
    const summaryY = 240;
    doc.rect(50, summaryY, pageWidth - 100, 50).fillColor('#F9FAFB').fill();
    doc.strokeColor('#E5E7EB').rect(50, summaryY, pageWidth - 100, 50).stroke();

    doc.fillColor(mutedColor).font('Helvetica-Bold').fontSize(8).text('INVOICE NO', 70, summaryY + 12);
    doc.fillColor(textColor).font('Helvetica-Bold').fontSize(10).text(invoiceNumber, 70, summaryY + 28);

    doc.fillColor(mutedColor).font('Helvetica-Bold').fontSize(8).text('BILLING DATE', 200, summaryY + 12);
    doc.fillColor(textColor).font('Helvetica-Bold').fontSize(10).text(new Date(payment.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }), 200, summaryY + 28);

    doc.fillColor(mutedColor).font('Helvetica-Bold').fontSize(8).text('PAYMENT METHOD', 330, summaryY + 12);
    doc.fillColor(textColor).font('Helvetica-Bold').fontSize(10).text(payment.method?.toUpperCase() || 'ONLINE', 330, summaryY + 28);

    doc.fillColor(mutedColor).font('Helvetica-Bold').fontSize(8).text('AMOUNT PAID', 450, summaryY + 12);
    doc.fillColor(themeColor).font('Helvetica-Bold').fontSize(12).text(`INR ${totalAmount.toFixed(2)}`, 450, summaryY + 26);

    // Items Table
    const tableTop = 320;
    doc.fillColor(mutedColor).font('Helvetica-Bold').fontSize(8).text('DESCRIPTION', 50, tableTop);
    doc.text('SAC', 280, tableTop);
    doc.text('RATE', 350, tableTop, { width: 60, align: 'right' });
    doc.text('QTY', 420, tableTop, { width: 40, align: 'right' });
    doc.text('AMOUNT', 480, tableTop, { width: 65, align: 'right' });

    doc.moveTo(50, tableTop + 12).lineTo(pageWidth - 50, tableTop + 12).strokeColor('#F3F4F6').lineWidth(1).stroke();

    const rowY = tableTop + 25;
    const planName = payment.metadata?.planDisplayName || 'HopeRx Pharmacy OS License';
    doc.fillColor(textColor).font('Helvetica-Bold').fontSize(10).text(planName, 50, rowY);
    doc.fillColor(mutedColor).font('Helvetica').fontSize(9).text('Subscription for cloud-based pharmacy operations', 50, rowY + 15);

    doc.fillColor(textColor).font('Helvetica').fontSize(9).text('998311', 280, rowY);
    doc.text(baseValue.toFixed(2), 350, rowY, { width: 60, align: 'right' });
    doc.text('1', 420, rowY, { width: 40, align: 'right' });
    doc.font('Helvetica-Bold').text(baseValue.toFixed(2), 480, rowY, { width: 65, align: 'right' });

    // Subtotal section
    const subtotalY = 410;
    doc.moveTo(330, subtotalY).lineTo(pageWidth - 50, subtotalY).strokeColor('#E5E7EB').stroke();

    const calcRow = (label, value, y, isBold = false) => {
        doc.fillColor(mutedColor).font(isBold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).text(label, 330, y);
        doc.fillColor(textColor).font(isBold ? 'Helvetica-Bold' : 'Helvetica').fontSize(isBold ? 11 : 9).text(`INR ${value}`, 450, y, { width: 95, align: 'right' });
    };

    calcRow('Sub-Total', baseValue.toFixed(2), subtotalY + 15);
    calcRow('CGST (9%)', cgst.toFixed(2), subtotalY + 35);
    calcRow('SGST (9%)', sgst.toFixed(2), subtotalY + 55);

    doc.rect(330, subtotalY + 75, pageWidth - 50 - 330, 35).fillColor('#F3F4F6').fill();
    calcRow('Grand Total', totalAmount.toFixed(2), subtotalY + 88, true);

    // Payment Proof
    const FooterY = 620;

    doc.rect(50, FooterY, 200, 60).fillColor('#ECFDF5').fill();
    doc.fillColor('#065F46').font('Helvetica-Bold').fontSize(10).text('PAYMENT SUCCESSFUL', 65, FooterY + 15);
    doc.fillColor('#065F46').font('Helvetica').fontSize(8).text(`Razorpay ID: ${payment.razorpayPaymentId || 'N/A'}`, 65, FooterY + 30);
    doc.text(`Time: ${new Date(payment.completedAt || payment.createdAt).toLocaleTimeString()}`, 65, FooterY + 42);

    // Terms
    doc.fillColor(mutedColor).font('Helvetica-Bold').fontSize(8).text('TERMS & CONDITIONS', buyerX, FooterY);
    doc.font('Helvetica').fontSize(7).text('1. Subscription is non-refundable once activated.\n2. Access valid as per the selected billing cycle.\n3. This is a computer-generated document, signature not required.', buyerX, FooterY + 12, { width: 230 });

    // Branding subtext
    doc.fillColor('#D1D5DB').fontSize(8).text('Powered by HopeRx Pharma OS', 0, doc.page.height - 40, { align: 'center', width: pageWidth });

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

    // Update welcome flag (idempotent - safe to call multiple times)
    const updated = await prisma.subscription.update({
        where: { id: subscriptionId },
        data: {
            welcomeShown: true,
            welcomeShownAt: subscription.welcomeShown ? subscription.welcomeShownAt : new Date()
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
