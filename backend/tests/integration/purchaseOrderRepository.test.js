const prisma = require('../../src/db/prisma');
const purchaseOrderRepository = require('../../src/repositories/purchaseOrderRepository');

jest.mock('../../src/db/prisma', () => ({ $transaction: jest.fn() }));

function buildTransaction({ receivedQty = 40 } = {}) {
    let nextBatchId = 0;
    const po = {
        id: 'po-1',
        items: [{ id: 'po-item-1', drugId: 'drug-1', quantity: 100, receivedQty }],
    };
    const tx = {
        pOReceipt: { create: jest.fn().mockResolvedValue({ id: 'receipt-1' }) },
        inventoryBatch: {
            create: jest.fn().mockImplementation(async ({ data }) => ({ id: `batch-${++nextBatchId}`, ...data })),
        },
        stockMovement: { create: jest.fn().mockResolvedValue({ id: 'movement-1' }) },
        purchaseOrder: {
            findUnique: jest.fn().mockResolvedValue(po),
            update: jest.fn().mockResolvedValue({ id: 'po-1' }),
        },
        purchaseOrderItem: { update: jest.fn().mockResolvedValue({}) },
    };
    prisma.$transaction.mockImplementation((operation) => operation(tx));
    return { po, tx };
}

const receiptData = (itemsReceived) => ({
    poId: 'po-1',
    receivedBy: 'user-1',
    notes: 'Checked on arrival',
    storeId: 'store-1',
    supplierId: 'supplier-1',
    itemsReceived,
});

const line = (quantityReceived, overrides = {}) => ({
    purchaseOrderItemId: 'po-item-1',
    drugId: 'drug-1',
    quantityReceived,
    batchNumber: `B-${quantityReceived}`,
    expiryDate: new Date('2028-01-01'),
    mrp: 12,
    purchasePrice: 8,
    ...overrides,
});

describe('PurchaseOrderRepository.createReceipt', () => {
    beforeEach(() => jest.clearAllMocks());

    test('creates linked stock movements and marks the PO received after cumulative full receipt', async () => {
        const { tx } = buildTransaction({ receivedQty: 40 });

        await purchaseOrderRepository.createReceipt(receiptData([line(60)]));

        expect(tx.pOReceipt.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ poId: 'po-1', receivedBy: 'user-1', itemsReceived: [line(60)] }),
        });
        expect(tx.pOReceipt.create.mock.calls[0][0].data).not.toHaveProperty('storeId');
        expect(tx.pOReceipt.create.mock.calls[0][0].data).not.toHaveProperty('supplierId');
        expect(tx.stockMovement.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ batchId: 'batch-1', baseUnitQuantity: 60, quantity: 60 }),
        });
        expect(tx.purchaseOrderItem.update).toHaveBeenCalledWith({
            where: { id: 'po-item-1' }, data: { receivedQty: 100 },
        });
        expect(tx.purchaseOrder.update).toHaveBeenCalledWith({
            where: { id: 'po-1' }, data: { status: 'RECEIVED' },
        });
    });

    test('accumulates repeated line receipts and keeps a partially received PO open', async () => {
        const { tx } = buildTransaction({ receivedQty: 40 });

        await purchaseOrderRepository.createReceipt(receiptData([line(20), line(15, { batchNumber: 'B-2' })]));

        expect(tx.purchaseOrderItem.update).toHaveBeenNthCalledWith(1, {
            where: { id: 'po-item-1' }, data: { receivedQty: 60 },
        });
        expect(tx.purchaseOrderItem.update).toHaveBeenNthCalledWith(2, {
            where: { id: 'po-item-1' }, data: { receivedQty: 75 },
        });
        expect(tx.purchaseOrder.update).toHaveBeenCalledWith({
            where: { id: 'po-1' }, data: { status: 'PARTIALLY_RECEIVED' },
        });
    });

    test('rejects receiving beyond the remaining quantity inside the transaction', async () => {
        const { tx } = buildTransaction({ receivedQty: 40 });

        await expect(purchaseOrderRepository.createReceipt(receiptData([line(61)])))
            .rejects.toThrow('exceeds the remaining ordered quantity (60)');
        expect(tx.purchaseOrder.update).not.toHaveBeenCalled();
    });
});
