/**
 * GRN Service, GRN Completion Service & Prescription Service Tests
 */

jest.mock('../../src/db/prisma', () => ({
    store: { update: jest.fn(), findUnique: jest.fn() },
    prescription: { create: jest.fn(), findUnique: jest.fn() },
    prescriptionVersion: { create: jest.fn() },
    refill: { createMany: jest.fn() },
    prescriptionFile: { createMany: jest.fn() },
    auditLog: { findMany: jest.fn().mockResolvedValue([]) },
    goodsReceivedNote: { findUnique: jest.fn(), update: jest.fn() },
    $transaction: jest.fn(),
    $disconnect: jest.fn(),
}));

jest.mock('../../src/repositories/grnRepository', () => ({
    getGRNsByPOId: jest.fn(),
    getGRNById: jest.fn(),
    createGRN: jest.fn(),
    updateGRN: jest.fn(),
    updateGRNItem: jest.fn(),
    recalculateTotals: jest.fn(),
    recordDiscrepancy: jest.fn(),
}));

jest.mock('../../src/repositories/purchaseOrderRepository', () => ({
    findPOById: jest.fn(),
}));

jest.mock('../../src/repositories/inventoryRepository', () => ({
    findLatestBatchForDrug: jest.fn().mockResolvedValue(null),
}));

jest.mock('../../src/events/eventBus', () => ({
    emitEvent: jest.fn(),
}));

const prisma = require('../../src/db/prisma');
const grnRepository = require('../../src/repositories/grnRepository');
const purchaseOrderRepository = require('../../src/repositories/purchaseOrderRepository');
const grnService = require('../../src/services/grn/grnService');
const grnCompletionService = require('../../src/services/grn/grnCompletionService');
const prescriptionService = require('../../src/services/prescriptions/prescriptionService');

describe('GRNService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('initializeGRN rejects draft/completed POs and creates GRN from remaining PO quantities', async () => {
        purchaseOrderRepository.findPOById.mockResolvedValueOnce({ id: 'po-draft', status: 'DRAFT' });
        await expect(grnService.initializeGRN({ poId: 'po-draft', userId: 'u1' }))
            .rejects.toMatchObject({ statusCode: 400 });

        purchaseOrderRepository.findPOById.mockResolvedValueOnce({
            id: 'po-1',
            poNumber: 'PO-001',
            storeId: 'store-1',
            supplierId: 'sup-1',
            status: 'SENT',
            items: [{
                id: 'poi-1',
                drugId: 'drug-1',
                quantity: 10,
                receivedQty: 4,
                unitPrice: 100,
                discountPercent: 10,
                gstPercent: 12,
                packUnit: 'Strip',
                packSize: 10,
            }],
        });
        grnRepository.getGRNsByPOId.mockResolvedValue([]);
        grnRepository.createGRN.mockResolvedValue({ id: 'grn-1', grnNumber: 'GRN-001', items: [] });

        const grn = await grnService.initializeGRN({ poId: 'po-1', userId: 'u1' });
        expect(grn.id).toBe('grn-1');
        const createdPayload = grnRepository.createGRN.mock.calls[0][0];
        expect(createdPayload.items[0].receivedQty).toBe(6);
    });

    test('updateReceivingDetails computes GST-exclusive and GST-inclusive line totals accurately', async () => {
        grnRepository.getGRNById.mockResolvedValue({
            id: 'grn-1',
            status: 'IN_PROGRESS',
            items: [{
                id: 'item-1',
                receivedQty: 10,
                unitPrice: 100,
                discountPercent: 10,
                gstPercent: 12,
                isGstInclusive: false,
            }],
        });
        grnRepository.updateGRNItem.mockImplementation(async (_g, _i, data) => data);
        grnRepository.updateGRN.mockResolvedValue({});

        const exclusive = await grnService.updateReceivingDetails({
            grnId: 'grn-1',
            itemId: 'item-1',
            details: { receivedQty: 10, unitPrice: 100, discountPercent: 10, gstPercent: 12, isGstInclusive: false },
            userId: 'u1',
        });
        // 10 * 100 = 1000 -> -10% = 900 -> +12% GST = 1008
        expect(exclusive.lineTotal).toBe(1008);

        const inclusive = await grnService.updateReceivingDetails({
            grnId: 'grn-1',
            itemId: 'item-1',
            details: { receivedQty: 10, unitPrice: 112, discountPercent: 0, gstPercent: 12, isGstInclusive: true },
            userId: 'u1',
        });
        expect(inclusive.lineTotal).toBe(1120);
    });
});

describe('GRNCompletionService', () => {
    test('complete is idempotent when GRN is already COMPLETED and rejects missing batch numbers', async () => {
        const originalPrisma = grnCompletionService.prisma;
        const mockPrisma = {
            goodsReceivedNote: { findUnique: jest.fn() },
            $transaction: jest.fn(),
        };
        grnCompletionService.prisma = mockPrisma;

        try {
            mockPrisma.goodsReceivedNote.findUnique.mockResolvedValueOnce({
                id: 'grn-done',
                grnNumber: 'GRN-1',
                status: 'COMPLETED',
            });
            const idempotentResult = await grnCompletionService.complete('grn-done', 'COMPLETED', 'u1');
            expect(idempotentResult.status).toBe('COMPLETED');
            expect(mockPrisma.$transaction).not.toHaveBeenCalled();

            await expect(
                grnCompletionService._createInventoryBatches({
                    items: [{ id: 'i1', isSplit: false, batchNumber: 'TBD', receivedQty: 5, freeQty: 0 }],
                }, 'u1', {})
            ).rejects.toThrow(/missing batch numbers/);
        } finally {
            grnCompletionService.prisma = originalPrisma;
        }
    });
});

describe('PrescriptionService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('parseRxFormat formats both braced and unbraced store RX tokens', () => {
        const year = new Date().getFullYear().toString();
        const shortYear = year.slice(-2);
        const formatted = prescriptionService.parseRxFormat(
            '{SXXX}-{PREFIX}-{YY}-{NNNNNN}',
            { id: 'store-xyz', rxNumberPrefix: 'HRX' },
            42
        );
        expect(formatted).toBe(`xyz-HRX-${shortYear}-000042`);
    });

    test('createPrescription atomically creates prescription, version v1, and refill allowances', async () => {
        prisma.store.update.mockResolvedValue({
            id: 'store-123',
            rxNumberFormat: 'SXXX-PREFIX-NNNNNN',
            rxNumberPrefix: 'RX',
            rxNumberCounter: 7,
        });
        prisma.prescription.findUnique.mockResolvedValue({
            id: 'rx-1',
            prescriptionNumber: '123-RX-000007',
            totalRefills: 2,
            status: 'DRAFT',
            refills: [{ id: 'ref-0', refillNumber: 0 }],
            versions: [{ versionNumber: 1, items: [{ drugId: 'drug-1', quantity: 10 }] }],
        });

        const txMock = {
            prescription: { create: jest.fn().mockResolvedValue({ id: 'rx-1', prescriptionNumber: '123-RX-000007' }) },
            prescriptionVersion: { create: jest.fn().mockResolvedValue({ id: 'ver-1', versionNumber: 1 }) },
            refill: { createMany: jest.fn().mockResolvedValue({ count: 3 }) },
            prescriptionFile: { createMany: jest.fn() },
            auditLog: { create: jest.fn().mockResolvedValue({ id: 'audit-1' }) },
        };
        prisma.$transaction.mockImplementation(async (cb) => cb(txMock));

        const res = await prescriptionService.createPrescription(
            {
                storeId: 'store-123',
                patientId: 'pat-1',
                totalRefills: 2,
                items: [{ drugId: 'drug-1', quantity: 10, sig: '1-0-1', daysSupply: 5 }],
            },
            'user-1'
        );

        expect(res.id).toBe('rx-1');
        expect(txMock.refill.createMany).toHaveBeenCalledWith({
            data: expect.arrayContaining([
                expect.objectContaining({ refillNumber: 0, authorizedQty: 10, remainingQty: 10 }),
                expect.objectContaining({ refillNumber: 1, authorizedQty: 10 }),
                expect.objectContaining({ refillNumber: 2, authorizedQty: 10 }),
            ]),
        });
    });
});
