import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import type { PurchaseOrder, POLine } from '../../types/po';
import {
    validatePO,
    calculateLineTotal,
    calculateTaxBreakdown,
    formatCurrency,
    generatePONumber,
} from '../../utils/po-validation';

function makeValidLine(overrides: Partial<POLine> = {}): POLine {
    return {
        lineId: 'line-1',
        drugId: 'drug-1',
        description: 'Paracetamol 500mg Strip',
        packUnit: 'Strip',
        packSize: 10,
        qty: 10,
        unit: 'Strip',
        pricePerUnit: 100,
        discountPercent: 10,
        gstPercent: 12,
        lineNet: 900,
        ...overrides,
    };
}

function makeValidPO(overrides: Partial<PurchaseOrder> = {}): PurchaseOrder {
    return {
        poId: 'po-1',
        poNumber: 'PO-2026-000001',
        storeId: 'store-1',
        status: 'draft',
        supplier: {
            id: 'sup-1',
            name: 'Apollo Distributors',
            gstin: '27AAPFU0939F1ZV',
            defaultLeadTimeDays: 3,
            contact: { email: 'orders@apollo.example' },
            paymentTerms: 'Net 30',
        },
        deliveryAddress: {
            line1: '12 MG Road',
            city: 'Bengaluru',
            pin: '560001',
        },
        lines: [makeValidLine()],
        subtotal: 900,
        taxBreakdown: [{ gstPercent: 12, taxable: 900, tax: 108 }],
        total: 1008,
        currency: 'INR',
        createdBy: { id: 'user-1', name: 'Pharmacist' },
        createdAt: new Date().toISOString(),
        ...overrides,
    };
}

describe('PO Validation & Calculations', () => {
    it('validates a well-formed purchase order with no errors or warnings', () => {
        const result = validatePO(makeValidPO());
        assert.equal(result.valid, true);
        assert.deepEqual(result.errors, []);
        assert.deepEqual(result.warnings, []);
    });

    it('reports errors for missing supplier, empty lines, incomplete address, and non-positive total', () => {
        const result = validatePO(
            makeValidPO({
                supplier: undefined,
                lines: [],
                deliveryAddress: {
                    line1: '',
                    city: 'Bengaluru',
                    pin: '',
                },
                total: 0,
            })
        );

        assert.equal(result.valid, false);
        assert.ok(result.errors.includes('Supplier selection is required'));
        assert.ok(result.errors.includes('At least one line item is required'));
        assert.ok(result.errors.includes('Complete delivery address is required'));
        assert.ok(result.errors.includes('PO total must be greater than zero'));
    });

    it('validates per-line constraints and emits domain warnings', () => {
        const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        const result = validatePO(
            makeValidPO({
                expectedDeliveryDate: tomorrow,
                supplier: {
                    id: 'sup-1',
                    name: 'Bad GST Supplier',
                    gstin: 'INVALID',
                    defaultLeadTimeDays: 5,
                    contact: {},
                    paymentTerms: 'Net 15',
                },
                lines: [
                    makeValidLine({
                        qty: 5,
                        moq: 10,
                        pricePerUnit: 150,
                        lastPurchasePrice: 100,
                        gstPercent: 7,
                    }),
                ],
            })
        );

        assert.equal(result.valid, true);
        assert.ok(result.warnings.some((w) => w.includes('Supplier GSTIN format appears invalid')));
        assert.ok(result.warnings.some((w) => w.includes('below supplier MOQ')));
        assert.ok(result.warnings.some((w) => w.includes('differs from last purchase by 50%')));
        assert.ok(result.warnings.some((w) => w.includes('Unusual GST rate (7%)')));
        assert.ok(result.warnings.some((w) => w.includes('earlier than supplier lead time')));
    });

    it('calculates line totals after discount accurately', () => {
        assert.equal(calculateLineTotal(makeValidLine({ qty: 4, pricePerUnit: 250, discountPercent: 10 })), 900);
        assert.equal(calculateLineTotal(makeValidLine({ qty: 3, pricePerUnit: 50, discountPercent: 0 })), 150);
    });

    it('aggregates tax breakdown by GST slab with 2-decimal rounding', () => {
        const breakdown = calculateTaxBreakdown([
            makeValidLine({ qty: 1, pricePerUnit: 100, discountPercent: 0, gstPercent: 12 }),
            makeValidLine({ lineId: 'line-2', qty: 2, pricePerUnit: 50.25, discountPercent: 0, gstPercent: 12 }),
            makeValidLine({ lineId: 'line-3', qty: 1, pricePerUnit: 200, discountPercent: 10, gstPercent: 5 }),
        ]);

        assert.deepEqual(breakdown, [
            { gstPercent: 12, taxable: 200.5, tax: 24.06 },
            { gstPercent: 5, taxable: 180, tax: 9 },
        ]);
    });

    it('formats INR currency and generates PO numbers matching convention', () => {
        const formatted = formatCurrency(1234.5);
        assert.ok(formatted.includes('1,234.50'));
        assert.match(generatePONumber(), /^PO-\d{4}-\d{6}$/);
    });
});
