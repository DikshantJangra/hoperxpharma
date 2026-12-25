/**
 * Sales, Indian Tax-Inclusive GST Calculation, Return Eligibility & Refund Service Tests
 */

jest.mock('../../src/db/prisma', () => ({
    store: { findUnique: jest.fn() },
    sale: { findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    saleItem: { findUnique: jest.fn(), findMany: jest.fn() },
    saleRefund: { create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn(), findFirst: jest.fn() },
    inventoryBatch: { update: jest.fn() },
    stockMovement: { create: jest.fn() },
    patient: { findUnique: jest.fn(), update: jest.fn() },
    customerLedger: { create: jest.fn() },
    auditLog: { create: jest.fn() },
    prescription: { findUnique: jest.fn(), update: jest.fn() },
    $transaction: jest.fn(),
    $disconnect: jest.fn(),
}));

jest.mock('../../src/repositories/saleRepository', () => ({
    generateInvoiceNumber: jest.fn().mockResolvedValue('INV-202604-0001'),
    createSale: jest.fn(),
    findSales: jest.fn(),
    findById: jest.fn(),
}));

jest.mock('../../src/repositories/gstRepository', () => ({
    findHsnCodeById: jest.fn(),
    createGSTEntry: jest.fn(),
}));

jest.mock('../../src/services/configService', () => ({
    getStoreSettings: jest.fn(),
    getEnableGSTBilling: jest.fn().mockResolvedValue(true),
    getDefaultGSTRate: jest.fn().mockResolvedValue(12),
    getAutoRounding: jest.fn().mockResolvedValue(false),
}));

jest.mock('../../src/services/stores/storeSettingsService', () => ({
    getSettings: jest.fn().mockResolvedValue({ allowNegativeStock: false }),
}));

jest.mock('../../src/services/inventory/inventoryService', () => ({
    getBatchById: jest.fn(),
}));

jest.mock('../../src/services/prescriptions/dispenseService', () => ({
    getDispenseById: jest.fn(),
    completeDispense: jest.fn(),
}));

jest.mock('../../src/services/patients/patientService', () => ({
    getCreditAssessment: jest.fn(),
    recalculatePatientAnalytics: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/services/loyaltyService', () => ({
    processPurchase: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/services/margin/marginService', () => ({
    calculateAndRecordSaleMargin: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/services/sales/creditNoteService', () => ({
    issueCreditNote: jest.fn().mockResolvedValue({ id: 'cn-1' }),
}));

jest.mock('../../src/lib/gst/GSTEventBus', () => ({
    emitEvent: jest.fn(),
}));

const prisma = require('../../src/db/prisma');
const saleRepository = require('../../src/repositories/saleRepository');
const configService = require('../../src/services/configService');
const inventoryService = require('../../src/services/inventory/inventoryService');
const dispenseService = require('../../src/services/prescriptions/dispenseService');
const patientService = require('../../src/services/patients/patientService');
const creditNoteService = require('../../src/services/sales/creditNoteService');

const gstCalculator = require('../../src/utils/gstCalculator');
const { normalizeGSTRate, getGstRateForDrug } = require('../../src/utils/gst-utils');
const gstCalculationService = require('../../src/services/sales/gstCalculationService');
const saleService = require('../../src/services/sales/saleService');
const returnEligibilityService = require('../../src/services/sales/returnEligibilityService');
const saleRefundService = require('../../src/services/sales/saleRefundService');

describe('Indian Tax-Inclusive GST Calculator & Service', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('extracts tax cleanly from MRP-inclusive amounts (intra-state vs inter-state)', () => {
        const intra = gstCalculator.computeItemTax({ quantity: 1, mrp: 112, discount: 0 }, { rate: 12, taxType: 'GST' }, false);
        expect(intra.taxableAmount).toBe(100);
        expect(intra.cgstAmount).toBe(6);
        expect(intra.sgstAmount).toBe(6);
        expect(intra.igstAmount).toBe(0);
        expect(intra.lineTotal).toBe(112);

        const inter = gstCalculator.computeItemTax({ quantity: 1, mrp: 118, discount: 0 }, { rate: 18, taxType: 'GST' }, true);
        expect(inter.taxableAmount).toBe(100);
        expect(inter.igstAmount).toBe(18);
        expect(inter.cgstAmount).toBe(0);
        expect(inter.sgstAmount).toBe(0);
    });

    test('determinePlaceOfSupply & getStateCode normalize full state names and 2-digit codes', () => {
        expect(gstCalculator.getStateCode('Maharashtra')).toBe('27');
        expect(gstCalculator.getStateCode('27')).toBe('27');
        expect(gstCalculator.determinePlaceOfSupply({ gstin: '29ABCDE1234F1Z5' }, 'Maharashtra')).toBe('29');
        expect(gstCalculator.determinePlaceOfSupply({}, 'Maharashtra')).toBe('27');
        expect(normalizeGSTRate(11)).toBe(12);
        expect(getGstRateForDrug({ gstRate: '18' })).toBe(18);
    });

    test('gstCalculationService computes CGST+SGST for intra-state and IGST for inter-state', async () => {
        configService.getStoreSettings.mockResolvedValue({ gstEnabled: true, stateCode: '27' });

        const intra = await gstCalculationService.enrichSaleDataWithGST(
            { items: [{ quantity: 2, price: 56, discount: 0, gstRate: 12, customerState: '27' }] },
            'store-1'
        );
        expect(intra.gstEnabled).toBe(true);
        expect(intra.gstTotals.taxable).toBe(100);
        expect(intra.gstTotals.cgst).toBe(6);
        expect(intra.gstTotals.sgst).toBe(6);
        expect(intra.gstTotals.igst).toBe(0);

        const inter = await gstCalculationService.computeGSTForItems(
            [{ quantity: 1, price: 118, gstRate: 18, customerState: '29' }],
            'store-1'
        );
        expect(inter[0].igst).toBe(18);
        expect(inter[0].cgst).toBe(0);
    });
});

describe('SaleService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        configService.getEnableGSTBilling.mockResolvedValue(true);
        configService.getDefaultGSTRate.mockResolvedValue(12);
        configService.getAutoRounding.mockResolvedValue(false);
    });

    test('createQuickSale validates stock, computes intra-state GST when store.state is a full state name, and saves sale', async () => {
        inventoryService.getBatchById.mockResolvedValue({
            id: 'batch-1',
            baseUnitQuantity: 50,
            drug: { id: 'drug-1', name: 'Amoxicillin', gstRate: 12, hsnCode: '3004' },
        });
        prisma.store.findUnique.mockResolvedValue({ state: 'Maharashtra' });
        saleRepository.createSale.mockResolvedValue({
            sale: { id: 'sale-1', invoiceNumber: 'INV-202604-0001', total: 112, createdAt: new Date() },
            items: [{ drugId: 'drug-1', quantity: 2, lineTotal: 112 }],
            payments: [{ paymentMethod: 'CASH', amount: 112 }],
        });

        const sale = await saleService.createQuickSale(
            {
                storeId: 'store-1',
                items: [{ drugId: 'drug-1', batchId: 'batch-1', quantity: 2, mrp: 56, discount: 0 }],
                paymentSplits: [{ paymentMethod: 'CASH', amount: 112 }],
            },
            'user-1'
        );

        expect(sale.id).toBe('sale-1');
        const createdSaleArg = saleRepository.createSale.mock.calls[0][0];
        expect(createdSaleArg.isIgst).toBe(false);
        expect(createdSaleArg.cgstAmount).toBe(6);
        expect(createdSaleArg.sgstAmount).toBe(6);
    });

    test('createQuickSale blocks Pay Later without customer or failed credit check', async () => {
        await expect(
            saleService.createQuickSale(
                {
                    storeId: 'store-1',
                    items: [],
                    paymentSplits: [{ paymentMethod: 'CREDIT', amount: 100 }],
                },
                'user-1'
            )
        ).rejects.toMatchObject({ statusCode: 400 });

        patientService.getCreditAssessment.mockResolvedValue({
            canUseCredit: false,
            blockers: [{ label: 'Overdue balance exists' }],
        });

        await expect(
            saleService.createQuickSale(
                {
                    storeId: 'store-1',
                    patientId: 'pat-1',
                    total: 500,
                    items: [],
                    paymentSplits: [{ paymentMethod: 'CREDIT', amount: 500 }],
                },
                'user-1'
            )
        ).rejects.toThrow(/Overdue balance exists/);
    });

    test('createSaleFromDispense uses getGstRateForDrug and autoRounding without ReferenceErrors', async () => {
        configService.getAutoRounding.mockResolvedValue(true);
        dispenseService.getDispenseById.mockResolvedValue({
            id: 'disp-1',
            status: 'READY',
            refill: {
                prescription: { id: 'rx-1', storeId: 'store-1', patientId: 'pat-1' },
            },
            prescriptionVersion: {
                id: 'ver-1',
                items: [{ drugId: 'drug-1', batchId: 'batch-1', quantityPrescribed: 3, drug: { gstRate: 12 } }],
            },
        });
        saleRepository.createSale.mockResolvedValue({
            sale: { id: 'sale-rx-1', invoiceNumber: 'INV-202604-0001', total: 101, createdAt: new Date() },
            items: [{ drugId: 'drug-1', quantity: 3 }],
            payments: [{ paymentMethod: 'CASH', amount: 101 }],
        });

        const sale = await saleService.createSaleFromDispense(
            'disp-1',
            {
                storeId: 'store-1',
                itemPrices: { 'drug-1': { mrp: 33.5, discount: 0 } },
                paymentSplits: [{ paymentMethod: 'CASH', amount: 101 }],
            },
            'user-1'
        );

        expect(sale.id).toBe('sale-rx-1');
        expect(dispenseService.completeDispense).toHaveBeenCalledWith('disp-1', 'user-1', 3);
        const passedSaleInfo = saleRepository.createSale.mock.calls[0][0];
        expect(passedSaleInfo.total).toBe(101); // 33.5 * 3 = 100.5 rounded to 101
        expect(passedSaleInfo.roundOff).toBeCloseTo(0.5, 2);
    });
});

describe('ReturnEligibility & SaleRefundService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('returnEligibilityService rejects returns past 7-day window or exceeding sold quantity', async () => {
        prisma.saleItem.findUnique.mockResolvedValue({
            id: 'si-1',
            quantity: 5,
            mrp: 20,
            drug: { name: 'Paracetamol' },
            sale: { createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000) },
        });

        const res = await returnEligibilityService.checkEligibility('si-1', 'UNOPENED_UNUSED', 10);
        expect(res.isEligible).toBe(false);
        expect(res.reasons).toHaveLength(2);
    });

    test('initiateRefund restocks sealed items, reduces balance, updates sale status, and issues store credit for surplus', async () => {
        prisma.saleItem.findUnique.mockResolvedValue({
            id: 'si-1',
            quantity: 2,
            mrp: 100,
            drug: { name: 'Cough Syrup' },
            sale: { createdAt: new Date() },
        });
        prisma.sale.findUnique.mockResolvedValue({
            id: 'sale-1',
            invoiceNumber: 'INV-1',
            patientId: 'pat-1',
            balance: 50,
            total: 200,
            paymentStatus: 'PARTIAL',
            items: [
                { id: 'si-1', drugId: 'd1', batchId: 'b1', quantity: 2, mrp: 100, lineTotal: 200, drug: { name: 'Cough Syrup' } },
            ],
        });
        prisma.saleRefund.findFirst.mockResolvedValue(null);
        prisma.saleRefund.findUnique.mockResolvedValue(null);
        prisma.saleRefund.create.mockResolvedValue({
            id: 'ref-1',
            refundNumber: 'RFD2026040001',
            refundAmount: 200,
            items: [{ saleItemId: 'si-1', quantity: 2 }],
        });
        prisma.saleRefund.findMany.mockResolvedValue([{ items: [{ saleItemId: 'si-1', quantity: 2 }] }]);
        prisma.patient.update.mockResolvedValue({ id: 'pat-1', currentBalance: 0 });
        prisma.patient.findUnique.mockResolvedValue({ currentBalance: 0 });

        const refund = await saleRefundService.initiateRefund('sale-1', {
            storeId: 'store-1',
            requestedBy: 'user-1',
            refundType: 'STORE_CREDIT',
            items: [{ saleItemId: 'si-1', quantity: 2, intent: 'UNOPENED_UNUSED', condition: 'Sealed' }],
        });

        expect(refund.id).toBe('ref-1');
        expect(prisma.inventoryBatch.update).toHaveBeenCalledWith({
            where: { id: 'b1' },
            data: { baseUnitQuantity: { increment: 2 } },
        });
        expect(prisma.sale.update).toHaveBeenCalledWith({
            where: { id: 'sale-1' },
            data: { status: 'REFUNDED' },
        });
        expect(creditNoteService.issueCreditNote).toHaveBeenCalledWith(
            expect.objectContaining({ amount: 150, refundId: 'ref-1' })
        );
    });
});
