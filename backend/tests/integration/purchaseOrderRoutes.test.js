const express = require('express');

jest.mock('../../src/middlewares/auth', () => ({
    authenticate: (req, res, next) => {
        req.user = { id: 'user-1' };
        next();
    },
}));
jest.mock('../../src/middlewares/rbac', () => ({
    requireStoreAccess: (req, res, next) => {
        req.storeId = 'store-1';
        next();
    },
    requirePharmacist: (req, res, next) => {
        req.storeId = 'store-1';
        next();
    },
}));
jest.mock('../../src/controllers/purchaseOrders/purchaseOrderController', () => {
    const send = (status, data) => (req, res) => res.status(status).json({ data });
    return {
        getSuppliers: send(200, 'suppliers'),
        getSupplierById: send(200, 'supplier'),
        createSupplier: send(201, 'supplier-created'),
        updateSupplier: send(200, 'supplier-updated'),
        getPurchaseOrders: send(200, 'orders'),
        getPOById: send(200, 'po'),
        createPO: (req, res) => res.status(201).json({ data: { ...req.body, storeId: req.storeId } }),
        updatePO: (req, res) => res.status(200).json({ data: { ...req.body, storeId: req.storeId } }),
        requestApproval: send(200, 'approval-requested'),
        approvePO: send(200, 'approved'),
        sendPO: send(200, 'sent'),
        createReceipt: send(201, 'receipt-created'),
        getPOStats: send(200, 'stats'),
        getInventorySuggestions: send(200, 'suggestions'),
        validatePO: send(200, 'valid'),
        getPreviewPdf: (req, res) => res.status(200).type('application/pdf').send(Buffer.from('pdf')),
        calculatePO: send(200, 'calculated'),
        bulkAddItems: send(200, 'bulk-added'),
        autosavePO: send(200, 'saved'),
        deletePO: send(200, 'deleted'),
        cancelPO: send(200, 'cancelled'),
        sendPOEmail: send(200, 'emailed'),
    };
});
jest.mock('../../src/controllers/purchaseOrders/poTemplateController', () => ({
    getTemplates: (req, res) => res.status(200).json({ data: 'template-list' }),
    getTemplateById: (req, res) => res.status(200).json({ data: `template:${req.params.id}` }),
    createTemplate: (req, res) => res.status(201).json({ data: 'template-created' }),
    updateTemplate: (req, res) => res.status(200).json({ data: 'template-updated' }),
    deleteTemplate: (req, res) => res.status(200).json({ data: 'template-deleted' }),
    loadTemplate: (req, res) => res.status(200).json({ data: 'template-loaded' }),
    duplicateTemplate: (req, res) => res.status(201).json({ data: 'template-duplicated' }),
}));

const purchaseOrderRoutes = require('../../src/routes/v1/purchaseOrders.routes');
const app = express();
app.use(express.json());
app.use('/api/v1/purchase-orders', purchaseOrderRoutes);
app.use((error, req, res, next) => {
    res.status(error.statusCode || 500).json({ error: error.message });
});

let server;
let baseUrl;

beforeAll(async () => {
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/purchase-orders`;
});

afterAll(async () => {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

async function call(path, method = 'GET', body) {
    const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() };
}

describe('Purchase order HTTP routes', () => {
    test('accepts the new-order form payload and attaches the authenticated store', async () => {
        const result = await call('', 'POST', {
            supplierId: 'supplier-1',
            subtotal: 200,
            taxAmount: 24,
            total: 224,
            items: [{
                drugId: 'drug-1',
                description: 'Paracetamol 500mg',
                quantity: 2,
                unitPrice: 100,
                discountPercent: 0,
                gstPercent: 12,
                packUnit: 'strip',
                packSize: 10,
                totalAmount: 224,
            }],
        });

        expect(result.status).toBe(201);
        expect(result.body.data.storeId).toBe('store-1');
        expect(result.body.data.items[0].gstPercent).toBe(12);
    });

    test('rejects zero quantity before the PO controller runs', async () => {
        const result = await call('', 'POST', {
            supplierId: 'supplier-1', subtotal: 0, taxAmount: 0, total: 0,
            items: [{ drugId: 'drug-1', description: 'Bad line', quantity: 0, unitPrice: 0, gstPercent: 0 }],
        });
        expect(result.status).toBe(422);
        expect(result.body.error).toMatch(/greater than or equal to 1/);
    });

    test('allows a partial draft update with the update schema', async () => {
        const result = await call('/po-1', 'PUT', { notes: 'Delivery before Friday' });
        expect(result.status).toBe(200);
        expect(result.body.data).toEqual({ notes: 'Delivery before Friday', storeId: 'store-1' });
    });

    test('resolves the templates collection before the dynamic PO id route', async () => {
        const result = await call('/templates');
        expect(result.status).toBe(200);
        expect(result.body.data).toBe('template-list');
    });

    test('serves the documented PO PDF route', async () => {
        const response = await fetch(`${baseUrl}/po-1/pdf`);
        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toContain('application/pdf');
        expect(Buffer.from(await response.arrayBuffer()).toString()).toBe('pdf');
    });

    test('accepts custom PO line items with description when drugId is omitted', async () => {
        const result = await call('', 'POST', {
            supplierId: 'supplier-1',
            subtotal: 100,
            taxAmount: 12,
            total: 112,
            items: [{
                description: 'Custom Compound - Zinc 50mg',
                quantity: 1,
                unitPrice: 100,
                gstPercent: 12,
            }],
        });
        expect(result.status).toBe(201);
        expect(result.body.data.items[0].description).toBe('Custom Compound - Zinc 50mg');
    });
});
