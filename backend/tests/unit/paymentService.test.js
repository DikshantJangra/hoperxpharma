/**
 * Payment Service & Payment Routes Security Tests
 */

const crypto = require('crypto');
const express = require('express');

process.env.RAZORPAY_KEY_SECRET = 'test_razorpay_secret_key_12345';
process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret_key_12345';
process.env.RAZORPAY_KEY_ID = 'rzp_test_key_id';

const mockRazorpayInstance = {
    orders: { create: jest.fn() },
    payments: { fetch: jest.fn() },
};

jest.mock('../../src/config/razorpay.config', () => ({
    createRazorpayInstance: () => mockRazorpayInstance,
    getWebhookSecret: () => process.env.RAZORPAY_WEBHOOK_SECRET,
    getPublicKey: () => process.env.RAZORPAY_KEY_ID,
}));

jest.mock('../../src/db/prisma', () => ({
    storeUser: { findUnique: jest.fn() },
    subscriptionPlan: { findFirst: jest.fn() },
    payment: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    paymentEvent: { create: jest.fn() },
    store: { findUnique: jest.fn() },
    $transaction: jest.fn(async (cb) => cb({
        payment: { findUnique: jest.fn(), update: jest.fn() },
        paymentEvent: { create: jest.fn() },
    })),
    $disconnect: jest.fn(),
}));

const prisma = require('../../src/db/prisma');
const paymentService = require('../../src/services/paymentService');
const { PAYMENT_STATUS, PAYMENT_ERROR_CODE } = require('../../src/constants/payment.constants');

describe('PaymentService Security & Pricing', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('createPaymentOrder rejects unauthorized store with proper ApiError message and code', async () => {
        prisma.storeUser.findUnique.mockResolvedValue(null);

        await expect(
            paymentService.createPaymentOrder('user-1', 'store-other', 'plan-pro')
        ).rejects.toMatchObject({
            statusCode: 403,
            message: 'You do not have access to this store',
            isOperational: true,
            errorCode: PAYMENT_ERROR_CODE.UNAUTHORIZED_STORE,
        });
    });

    test('createPaymentOrder computes 18% GST server-side rather than trusting client prices', async () => {
        prisma.storeUser.findUnique.mockResolvedValue({ userId: 'user-1', storeId: 'store-1' });
        prisma.subscriptionPlan.findFirst.mockResolvedValue({
            id: 'plan-1',
            name: 'retail_pro',
            displayName: 'Retail Pro',
            price: '1000',
            currency: 'INR',
            billingCycle: 'monthly',
        });
        mockRazorpayInstance.orders.create.mockResolvedValue({ id: 'order_rzp_1' });
        prisma.payment.create.mockResolvedValue({ id: 'pay-1', storeId: 'store-1' });

        const order = await paymentService.createPaymentOrder('user-1', 'store-1', 'plan-1');

        expect(mockRazorpayInstance.orders.create).toHaveBeenCalledWith(
            expect.objectContaining({ amount: 118000, currency: 'INR' })
        );
        expect(order.amountPaise).toBe(118000);
        expect(order.amountRupees).toBe('1180.00');
    });

    test('verifyPaymentSignature guards against unequal-length invalid signatures without crashing (400 not 500)', async () => {
        prisma.payment.findUnique.mockResolvedValue({
            id: 'pay-1',
            userId: 'user-1',
            status: PAYMENT_STATUS.INITIATED,
            amount: 1180,
            metadata: { amountPaise: 118000 },
        });

        await expect(
            paymentService.verifyPaymentSignature('user-1', 'order_1', 'pay_1', 'short-bad-sig')
        ).rejects.toMatchObject({
            statusCode: 400,
            message: 'Invalid payment signature',
            errorCode: PAYMENT_ERROR_CODE.INVALID_SIGNATURE,
        });
    });

    test('verifyPaymentSignature detects Razorpay amount tampering and accepts valid HMAC signatures', async () => {
        const validSig = crypto
            .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
            .update('order_1|pay_1')
            .digest('hex');

        prisma.payment.findUnique.mockResolvedValue({
            id: 'pay-1',
            userId: 'user-1',
            status: PAYMENT_STATUS.INITIATED,
            amount: 1180,
            metadata: { amountPaise: 118000 },
        });

        mockRazorpayInstance.payments.fetch.mockResolvedValueOnce({ amount: 100, method: 'upi' });
        await expect(
            paymentService.verifyPaymentSignature('user-1', 'order_1', 'pay_1', validSig)
        ).rejects.toMatchObject({
            statusCode: 400,
            errorCode: PAYMENT_ERROR_CODE.AMOUNT_MISMATCH,
        });

        mockRazorpayInstance.payments.fetch.mockResolvedValueOnce({ amount: 118000, method: 'upi' });
        const txPayment = { id: 'pay-1', status: PAYMENT_STATUS.INITIATED, metadata: {} };
        prisma.$transaction.mockImplementationOnce(async (cb) => cb({
            payment: {
                findUnique: jest.fn().mockResolvedValue(txPayment),
                update: jest.fn().mockResolvedValue({ ...txPayment, status: PAYMENT_STATUS.PROCESSING }),
            },
            paymentEvent: { create: jest.fn() },
        }));

        const ok = await paymentService.verifyPaymentSignature('user-1', 'order_1', 'pay_1', validSig);
        expect(ok.status).toBe(PAYMENT_STATUS.PROCESSING);
    });

    test('verifyWebhookSignature validates HMAC-SHA256 webhook payloads safely', () => {
        const payload = { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1' } } } };
        const sig = crypto
            .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
            .update(JSON.stringify(payload))
            .digest('hex');

        expect(paymentService.verifyWebhookSignature(payload, sig)).toBe(true);
        expect(paymentService.verifyWebhookSignature(payload, 'tampered')).toBe(false);
    });
});

describe('Payment HTTP Routes RBAC & Validation', () => {
    let server;
    let baseUrl;
    let currentUserRole = 'CASHIER';

    beforeAll(async () => {
        jest.resetModules();
        jest.doMock('../../src/middlewares/auth', () => ({
            authenticate: (req, res, next) => {
                req.user = { id: 'u-1', role: currentUserRole };
                next();
            },
        }));
        jest.doMock('../../src/services/permissionService', () => ({
            hasPermission: jest.fn(),
        }));
        jest.doMock('../../src/controllers/paymentController', () => ({
            getRazorpayKey: (req, res) => res.json({ key: 'rzp_test' }),
            createOrder: (req, res) => res.status(201).json({ created: true }),
            verifyPayment: (req, res) => res.json({ verified: true }),
            getPaymentStatus: (req, res) => res.json({ status: 'PROCESSING' }),
            getPaymentHistory: (req, res) => res.json({ history: [] }),
            handleWebhook: (req, res) => res.json({ status: 'ok' }),
            reconcilePayment: (req, res) => res.json({ reconciled: true }),
        }));

        const paymentRoutes = require('../../src/routes/v1/payment.routes');
        const app = express();
        app.use(express.json());
        app.use('/api/v1/payments', paymentRoutes);
        app.use((err, req, res, next) => {
            res.status(err.statusCode || 500).json({ error: err.message });
        });

        server = app.listen(0, '127.0.0.1');
        await new Promise((resolve) => server.once('listening', resolve));
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/payments`;
    });

    afterAll(async () => {
        if (server) {
            await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
        }
    });

    test('rejects invalid create-order body before reaching controller', async () => {
        const res = await fetch(`${baseUrl}/create-order`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ planId: '' }),
        });
        expect(res.status).toBe(400);
    });

    test('restricts manual payment reconciliation endpoint to ADMIN users only', async () => {
        currentUserRole = 'CASHIER';
        const denied = await fetch(`${baseUrl}/reconcile/pay-1`, { method: 'POST' });
        expect(denied.status).toBe(403);

        currentUserRole = 'ADMIN';
        const allowed = await fetch(`${baseUrl}/reconcile/pay-1`, { method: 'POST' });
        expect(allowed.status).toBe(200);
        expect(await allowed.json()).toEqual({ reconciled: true });
    });
});
