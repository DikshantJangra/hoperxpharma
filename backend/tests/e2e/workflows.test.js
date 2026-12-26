/**
 * End-to-End HTTP Workflow Tests
 * Boots the real Express application (middleware stack, router, validation, errorHandler)
 * with mocked persistence boundaries so every suite runs fast and deterministically without Postgres.
 */

// Ensure required environment variables exist before importing src/app (validateEnv runs at import)
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/testdb';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-minimum-32-chars-long';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-jwt-refresh-secret-min-32-chars-long';
process.env.GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || 'test-google-client-id';
process.env.GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || 'test-google-client-secret';
process.env.API_BASE_URL = process.env.API_BASE_URL || 'http://127.0.0.1:8000';
process.env.API_KEY = process.env.API_KEY || 'test-gemini-api-key';
process.env.ENABLE_WORKERS = 'false';

jest.mock('../../src/services/auth/tokenService', () => ({
    generateAccessToken: jest.fn(() => 'mock-access-token'),
    generateRefreshToken: jest.fn(() => 'mock-refresh-token'),
    generateTokens: jest.fn(() => ({ accessToken: 'mock-access-token', refreshToken: 'mock-refresh-token' })),
    verifyAccessToken: jest.fn((token) => {
        if (token === 'valid-pharmacist-token') return { userId: 'user-pharm-1', role: 'PHARMACIST' };
        if (token === 'valid-admin-token') return { userId: 'user-admin-1', role: 'ADMIN' };
        const err = new Error('invalid token');
        err.name = 'JsonWebTokenError';
        throw err;
    }),
    verifyRefreshToken: jest.fn(() => ({ userId: 'user-pharm-1' })),
}));

const mockUserWithStores = (userId) => ({
    id: userId,
    email: userId === 'user-admin-1' ? 'admin@hoperx.test' : 'pharm@hoperx.test',
    role: userId === 'user-admin-1' ? 'ADMIN' : 'PHARMACIST',
    isActive: true,
    storeUsers: [{
        isPrimary: true,
        store: {
            id: 'cm12345678901234567890123',
            name: 'HopeRx Main',
            businessType: 'Retail Pharmacy',
            subscription: { status: 'ACTIVE' },
        },
    }],
    userRoles: [{
        storeId: 'cm12345678901234567890123',
        role: { name: userId === 'user-admin-1' ? 'ADMIN' : 'PHARMACIST' },
    }],
});

jest.mock('../../src/repositories/userRepository', () => ({
    getUserWithStores: jest.fn(async (id) => mockUserWithStores(id)),
    findById: jest.fn(async (id) => mockUserWithStores(id)),
}));

jest.mock('../../src/middlewares/activityLogger', () => ({
    activityLogger: (req, res, next) => next(),
}));

jest.mock('../../src/middlewares/auditLogger', () => ({
    logActivity: () => (req, res, next) => next(),
}));

jest.mock('../../src/middlewares/sessionTimeout', () => ({
    sessionTimeout: (req, res, next) => next(),
}));

jest.mock('../../src/services/inventory/inventoryService', () => ({
    searchDrugsForPOS: jest.fn(),
    getBatchById: jest.fn(),
    adjustStock: jest.fn(),
}));

jest.mock('../../src/services/sales/saleService', () => ({
    createSale: jest.fn(),
    createQuickSale: jest.fn(),
    getSales: jest.fn(),
    getSaleById: jest.fn(),
}));

jest.mock('../../src/services/prescriptions/prescriptionService', () => ({
    createPrescription: jest.fn(),
    verifyPrescription: jest.fn(),
}));

jest.mock('../../src/services/grn/grnService', () => ({
    initializeGRN: jest.fn(),
    completeGRN: jest.fn(),
}));

const app = require('../../src/app');
const inventoryService = require('../../src/services/inventory/inventoryService');
const saleService = require('../../src/services/sales/saleService');
const prescriptionService = require('../../src/services/prescriptions/prescriptionService');
const grnService = require('../../src/services/grn/grnService');
const ApiError = require('../../src/utils/ApiError');

const STORE_ID = 'cm12345678901234567890123';
let server;
let baseUrl;

beforeAll(async () => {
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
    if (server) {
        await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
});

beforeEach(() => {
    jest.clearAllMocks();
});

async function apiFetch(path, { method = 'GET', token, body, headers = {} } = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
            ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
            ...(token ? { authorization: `Bearer ${token}` } : {}),
            ...headers,
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

    const contentType = response.headers.get('content-type') || '';
    const parsed = contentType.includes('application/json') ? await response.json() : await response.text();
    return { status: response.status, headers: response.headers, body: parsed };
}

describe('E2E: Security, Routing & Error Middleware Stack', () => {
    test('root endpoint sets Helmet security headers and returns API metadata', async () => {
        const res = await apiFetch('/');
        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.headers.get('x-content-type-options')).toBe('nosniff');
        expect(res.headers.get('x-frame-options')).toBe('DENY');
    });

    test('blocks SQL injection payloads before hitting controllers', async () => {
        const res = await apiFetch(`/api/v1/inventory/pos/search?q=${encodeURIComponent("paracetamol' OR 1=1 --")}`, {
            token: 'valid-pharmacist-token',
        });
        expect(res.status).toBe(400);
        expect(res.body.error).toBe('INVALID_INPUT');
    });

    test('rejects unauthenticated requests to protected routes with 401', async () => {
        const res = await apiFetch('/api/v1/sales');
        expect(res.status).toBe(401);
        expect(res.body.error).toBeDefined();
    });

    test('returns standardized 404 JSON for unknown routes', async () => {
        const res = await apiFetch('/api/v1/does-not-exist-xyz');
        expect(res.status).toBe(404);
        expect(res.body.error.code).toBe('NOT_FOUND');
    });

    test('restricts /api/v1/health/detailed to authenticated ADMIN users', async () => {
        const unauthRes = await apiFetch('/api/v1/health/detailed');
        expect(unauthRes.status).toBe(401);

        const pharmRes = await apiFetch('/api/v1/health/detailed', {
            token: 'valid-pharmacist-token',
        });
        expect(pharmRes.status).toBe(403);
    });
});

describe('E2E: Walk-in Sale HTTP Workflow', () => {
    test('completes POS search -> create sale -> fetch sale HTTP flow', async () => {
        inventoryService.searchDrugsForPOS.mockResolvedValue([
            {
                id: 'drug-para-1',
                name: 'Paracetamol 500mg',
                totalStock: 100,
                batches: [{ id: 'batch-1', baseUnitQuantity: 100, mrp: 56 }],
            },
        ]);

        saleService.createQuickSale.mockResolvedValue({
            id: 'sale-1',
            invoiceNumber: 'INV-202604-0001',
            status: 'COMPLETED',
            total: 56,
            storeId: STORE_ID,
            items: [{ drugId: 'drug-para-1', batchId: 'batch-1', quantity: 10, lineTotal: 56 }],
            paymentSplits: [{ paymentMethod: 'CASH', amount: 56 }],
        });

        saleService.getSaleById.mockResolvedValue({
            id: 'sale-1',
            invoiceNumber: 'INV-202604-0001',
            status: 'COMPLETED',
            storeId: STORE_ID,
        });

        const searchRes = await apiFetch('/api/v1/inventory/pos/search?search=Paracetamol', {
            token: 'valid-pharmacist-token',
        });
        expect(searchRes.status).toBe(200);
        expect(searchRes.body.data).toHaveLength(1);

        const createRes = await apiFetch('/api/v1/sales', {
            method: 'POST',
            token: 'valid-pharmacist-token',
            body: {
                items: [{
                    drugId: 'drug-para-1',
                    batchId: 'batch-1',
                    quantity: 10,
                    mrp: 5.6,
                    discount: 0,
                    gstRate: 12,
                    lineTotal: 56,
                }],
                paymentSplits: [{ paymentMethod: 'CASH', amount: 56 }],
                subtotal: 50,
                discountAmount: 0,
                taxAmount: 6,
                roundOff: 0,
                total: 56,
            },
        });

        expect(createRes.status).toBe(201);
        expect(createRes.body.data.invoiceNumber).toBe('INV-202604-0001');
        expect(saleService.createQuickSale).toHaveBeenCalledWith(
            expect.objectContaining({
                storeId: STORE_ID,
                soldBy: 'user-pharm-1',
                total: 56,
            }),
            'user-pharm-1'
        );

        const fetchRes = await apiFetch('/api/v1/sales/sale-1', {
            token: 'valid-pharmacist-token',
        });
        expect(fetchRes.status).toBe(200);
        expect(fetchRes.body.data.id).toBe('sale-1');
    });

    test('rejects invalid sale payment mismatch at Zod validator before reaching service', async () => {
        const res = await apiFetch('/api/v1/sales', {
            method: 'POST',
            token: 'valid-pharmacist-token',
            body: {
                items: [{
                    drugId: 'drug-para-1',
                    batchId: 'batch-1',
                    quantity: 2,
                    mrp: 50,
                    discount: 0,
                    gstRate: 12,
                    lineTotal: 100,
                }],
                paymentSplits: [{ paymentMethod: 'CASH', amount: 20 }],
                subtotal: 89.29,
                taxAmount: 10.71,
                total: 100,
            },
        });

        expect(res.status).toBe(422);
        expect(res.body.error.message).toMatch(/Payment total must match sale total/);
        expect(saleService.createQuickSale).not.toHaveBeenCalled();
    });
});

describe('E2E: Prescription & GRN HTTP Workflows', () => {
    test('verifies a prescription via POST /api/v1/prescriptions/:id/verify', async () => {
        prescriptionService.verifyPrescription.mockResolvedValue({
            id: 'rx-1',
            status: 'VERIFIED',
            verifiedBy: 'user-pharm-1',
        });

        const res = await apiFetch('/api/v1/prescriptions/rx-1/verify', {
            method: 'POST',
            token: 'valid-pharmacist-token',
            body: { reason: 'Dosage checked' },
        });

        expect(res.status).toBe(200);
        expect(res.body.data.status).toBe('VERIFIED');
        expect(prescriptionService.verifyPrescription).toHaveBeenCalledWith(
            'rx-1',
            'user-pharm-1',
            'Dosage checked'
        );
    });

    test('creates and completes a GRN while validating Joi payloads', async () => {
        grnService.initializeGRN.mockResolvedValue({
            id: 'grn-1',
            grnNumber: 'GRN-202604-0001',
            status: 'IN_PROGRESS',
        });
        grnService.completeGRN.mockResolvedValue({
            id: 'grn-1',
            grnNumber: 'GRN-202604-0001',
            status: 'COMPLETED',
        });

        const badRes = await apiFetch('/api/v1/grn', {
            method: 'POST',
            token: 'valid-admin-token',
            body: {},
        });
        expect(badRes.status).toBe(422);

        const initRes = await apiFetch('/api/v1/grn', {
            method: 'POST',
            token: 'valid-admin-token',
            body: { poId: 'po-1' },
        });
        expect(initRes.status).toBe(201);
        expect(initRes.body.data.grnNumber).toBe('GRN-202604-0001');

        const completeRes = await apiFetch('/api/v1/grn/grn-1/complete', {
            method: 'POST',
            token: 'valid-admin-token',
            body: { supplierInvoiceNo: 'INV-99', targetStatus: 'COMPLETED' },
        });
        expect(completeRes.status).toBe(200);
        expect(completeRes.body.data.status).toBe('COMPLETED');
    });

    test('propagates service ApiError codes cleanly through errorHandler', async () => {
        saleService.createQuickSale.mockRejectedValue(
            ApiError.badRequest('Insufficient stock for Paracetamol. Available: 2, Required: 100')
        );

        const res = await apiFetch('/api/v1/sales', {
            method: 'POST',
            token: 'valid-pharmacist-token',
            body: {
                items: [{
                    drugId: 'drug-para-1',
                    batchId: 'batch-1',
                    quantity: 100,
                    mrp: 10,
                    discount: 0,
                    gstRate: 12,
                    lineTotal: 1000,
                }],
                paymentSplits: [{ paymentMethod: 'CASH', amount: 1000 }],
                subtotal: 892.86,
                taxAmount: 107.14,
                total: 1000,
            },
        });

        expect(res.status).toBe(400);
        expect(res.body.error.message).toMatch(/Insufficient stock/);
    });
});
