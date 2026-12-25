const purchaseOrderRepository = require('../../src/repositories/purchaseOrderRepository');
const purchaseOrderService = require('../../src/services/purchaseOrders/purchaseOrderService');

jest.mock('../../src/repositories/purchaseOrderRepository', () => ({
    findSupplierById: jest.fn(),
    createSupplier: jest.fn(),
    updateSupplier: jest.fn(),
    findPOById: jest.fn(),
    generatePONumber: jest.fn(),
    createPO: jest.fn(),
    updatePO: jest.fn(),
    updatePOStatus: jest.fn(),
    createReceipt: jest.fn(),
    deletePO: jest.fn(),
}));
jest.mock('../../src/repositories/drugRepository', () => ({
    findDrugById: jest.fn(),
}));
jest.mock('../../src/services/email/emailService', () => ({ sendEmail: jest.fn() }));
jest.mock('../../src/lib/gst/GSTEventBus', () => ({ emitEvent: jest.fn() }));

const validItem = (overrides = {}) => ({
    drugId: 'drug-1',
    quantity: 2,
    unitPrice: 100,
    discountPercent: 10,
    gstPercent: 12,
    ...overrides,
});

describe('PurchaseOrderService', () => {
    beforeEach(() => jest.clearAllMocks());

    describe('totals and creation', () => {
        test('calculates discounted taxable subtotal, GST, and total from client item fields', () => {
            expect(purchaseOrderService._calculatePOTotals([validItem()])).toEqual({
                subtotal: 180,
                taxAmount: 21.6,
                total: 201.6,
            });
        });

        test('treats GST-inclusive prices as already including tax', () => {
            expect(purchaseOrderService._calculatePOTotals([
                validItem({ quantity: 1, unitPrice: 112, discountPercent: 0, isGstInclusive: true }),
            ])).toEqual({ subtotal: 100, taxAmount: 12, total: 112 });
        });

        test('preserves a zero GST rate and rejects invalid order quantities', () => {
            expect(purchaseOrderService._calculatePOTotals([
                validItem({ quantity: 1, unitPrice: 10, discountPercent: 0, gstPercent: 0, gstRate: 0 }),
            ])).toEqual({ subtotal: 10, taxAmount: 0, total: 10 });
            expect(() => purchaseOrderService._calculatePOTotals([validItem({ quantity: 0 })]))
                .toThrow('Item quantity must be greater than 0');
        });

        test('creates a draft with a store-scoped supplier and server-calculated totals', async () => {
            purchaseOrderRepository.findSupplierById.mockResolvedValue({ id: 'supplier-1', storeId: 'store-1' });
            purchaseOrderRepository.generatePONumber.mockResolvedValue('PO2026120001');
            purchaseOrderRepository.createPO.mockImplementation(async (data, items) => ({
                po: { id: 'po-1', ...data },
                items,
            }));

            const result = await purchaseOrderService.createPO({
                storeId: 'store-1',
                supplierId: 'supplier-1',
                subtotal: 999999,
                taxAmount: 999999,
                total: 999999,
                items: [validItem()],
            });

            expect(purchaseOrderRepository.findSupplierById).toHaveBeenCalledWith('supplier-1', 'store-1');
            expect(purchaseOrderRepository.createPO).toHaveBeenCalledWith(
                expect.objectContaining({
                    storeId: 'store-1',
                    poNumber: 'PO2026120001',
                    status: 'DRAFT',
                    subtotal: 180,
                    taxAmount: 21.6,
                    total: 201.6,
                }),
                [validItem()]
            );
            expect(result.poNumber).toBe('PO2026120001');
            expect(result.items).toEqual([validItem()]);
        });

        test('rejects a supplier from another store before creating the order', async () => {
            purchaseOrderRepository.findSupplierById.mockResolvedValue(null);

            await expect(purchaseOrderService.createPO({
                storeId: 'store-1', supplierId: 'supplier-other', items: [validItem()],
            })).rejects.toThrow('Supplier not found for this store');
            expect(purchaseOrderRepository.createPO).not.toHaveBeenCalled();
        });
    });

    describe('updates and status transitions', () => {
        test('allows a scoped partial draft update without replacing its existing items', async () => {
            const existingItems = [{ id: 'line-1', drugId: 'drug-1', quantity: 2 }];
            purchaseOrderRepository.findPOById.mockResolvedValue({
                id: 'po-1', storeId: 'store-1', status: 'DRAFT', poNumber: 'PO-1', items: existingItems,
            });
            purchaseOrderRepository.updatePO.mockResolvedValue({ po: { id: 'po-1', notes: 'updated' } });

            const result = await purchaseOrderService.updatePO('po-1', { notes: 'updated' }, 'store-1');

            expect(purchaseOrderRepository.updatePO).toHaveBeenCalledWith('po-1', { notes: 'updated' }, undefined);
            expect(result.items).toEqual(existingItems);
        });

        test('blocks cross-store PO updates', async () => {
            purchaseOrderRepository.findPOById.mockResolvedValue({ id: 'po-1', storeId: 'store-2', status: 'DRAFT' });
            await expect(purchaseOrderService.updatePO('po-1', { notes: 'steal' }, 'store-1'))
                .rejects.toThrow('Access to this purchase order is denied');
            expect(purchaseOrderRepository.updatePO).not.toHaveBeenCalled();
        });

        test('approves only scoped draft or pending orders', async () => {
            purchaseOrderRepository.findPOById.mockResolvedValue({
                id: 'po-1', storeId: 'store-1', status: 'PENDING_APPROVAL', poNumber: 'PO-1',
            });
            purchaseOrderRepository.updatePOStatus.mockResolvedValue({ id: 'po-1', status: 'APPROVED' });

            await expect(purchaseOrderService.approvePO('po-1', 'user-1', 'store-1'))
                .resolves.toMatchObject({ status: 'APPROVED' });
            expect(purchaseOrderRepository.updatePOStatus).toHaveBeenCalledWith('po-1', 'APPROVED', 'user-1');
        });

        test('does not allow cancellation after receiving has started', async () => {
            purchaseOrderRepository.findPOById.mockResolvedValue({
                id: 'po-1', storeId: 'store-1', status: 'PARTIALLY_RECEIVED',
            });
            await expect(purchaseOrderService.cancelPO('po-1', 'store-1', 'changed mind'))
                .rejects.toThrow('Cannot cancel purchase order with status: PARTIALLY_RECEIVED');
            expect(purchaseOrderRepository.updatePOStatus).not.toHaveBeenCalled();
        });

        test('records cancellation reason for a scoped open order', async () => {
            purchaseOrderRepository.findPOById.mockResolvedValue({
                id: 'po-1', storeId: 'store-1', status: 'DRAFT', notes: 'existing note',
            });
            purchaseOrderRepository.updatePOStatus.mockResolvedValue({ id: 'po-1', status: 'CANCELLED' });

            await purchaseOrderService.cancelPO('po-1', 'store-1', 'Supplier unavailable');
            expect(purchaseOrderRepository.updatePOStatus).toHaveBeenCalledWith(
                'po-1', 'CANCELLED', null,
                { notes: 'existing note\nCancellation reason: Supplier unavailable' }
            );
        });
    });

    describe('receiving', () => {
        const makePO = (receivedQty = 40) => ({
            id: 'po-1',
            storeId: 'store-1',
            supplierId: 'supplier-1',
            status: 'SENT',
            supplier: { state: 'Maharashtra' },
            store: { state: 'Maharashtra' },
            items: [{ id: 'po-item-1', drugId: 'drug-1', quantity: 100, receivedQty }],
        });

        test('links receipt lines to PO items and scopes the receipt to the PO store', async () => {
            purchaseOrderRepository.findPOById.mockResolvedValue(makePO());
            purchaseOrderRepository.createReceipt.mockResolvedValue({ id: 'receipt-1' });

            await purchaseOrderService.createReceipt({
                poId: 'po-1', receivedBy: 'user-1',
                itemsReceived: [{
                    drugId: 'drug-1', quantityReceived: 60, batchNumber: 'B-1',
                    expiryDate: new Date('2027-12-31'), mrp: 15, purchasePrice: 10,
                }],
            }, 'store-1');

            expect(purchaseOrderRepository.createReceipt).toHaveBeenCalledWith(expect.objectContaining({
                storeId: 'store-1',
                supplierId: 'supplier-1',
                itemsReceived: [expect.objectContaining({ purchaseOrderItemId: 'po-item-1', quantityReceived: 60 })],
            }));
        });

        test('rejects receipt quantities above the remaining ordered quantity', async () => {
            purchaseOrderRepository.findPOById.mockResolvedValue(makePO());
            await expect(purchaseOrderService.createReceipt({
                poId: 'po-1', itemsReceived: [{ drugId: 'drug-1', quantityReceived: 61 }],
            }, 'store-1')).rejects.toThrow('exceeds the remaining ordered quantity (60)');
            expect(purchaseOrderRepository.createReceipt).not.toHaveBeenCalled();
        });

        test('rejects cross-store receipt attempts', async () => {
            purchaseOrderRepository.findPOById.mockResolvedValue(makePO());
            await expect(purchaseOrderService.createReceipt({ poId: 'po-1', itemsReceived: [] }, 'store-2'))
                .rejects.toThrow('Access to this purchase order is denied');
        });
    });
});
