import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { mapDrugToDetailPanel } from '../../lib/utils/drugMapper';
import {
    formatUnitName,
    formatStockQuantity,
    getStockStatus,
} from '../../lib/utils/stock-display';
import {
    isNetworkError,
    isTimeoutError,
    isAuthError,
    getNetworkErrorMessage,
} from '../../lib/utils/network';

describe('mapDrugToDetailPanel', () => {
    it('returns null for falsy input', () => {
        assert.equal(mapDrugToDetailPanel(null), null);
        assert.equal(mapDrugToDetailPanel(undefined), null);
    });

    it('aggregates stock quantities, average usage, and batch details', () => {
        const now = Date.now();
        const fortyFiveDaysAgo = new Date(now - 45 * 24 * 60 * 60 * 1000).toISOString();
        const futureExpiry = new Date(now + 120 * 24 * 60 * 60 * 1000).toISOString();

        const mapped = mapDrugToDetailPanel({
            id: 'drug-1',
            name: 'Dolo 650',
            form: 'Tablet',
            genericName: 'Paracetamol',
            manufacturer: 'Micro Labs',
            hsnCodeRef: { code: '30049099' },
            gstRate: 12,
            baseUnit: 'Tablet',
            displayUnit: 'Strip',
            requiresPrescription: false,
            lowStockThreshold: 20,
            inventory: [
                {
                    id: 'batch-1',
                    batchNumber: 'DL-001',
                    baseUnitQuantity: 30,
                    expiryDate: futureExpiry,
                    location: 'Rack A1',
                    purchasePrice: '18.5',
                    mrp: '32',
                    movements: [
                        { movementType: 'SALE', quantity: -15, baseUnitQuantity: 15, createdAt: fortyFiveDaysAgo },
                        { movementType: 'ADJUSTMENT', quantity: -5, baseUnitQuantity: 5, createdAt: fortyFiveDaysAgo },
                        { movementType: 'PURCHASE', quantity: 50, baseUnitQuantity: 50, createdAt: fortyFiveDaysAgo },
                    ],
                },
                {
                    id: 'batch-2',
                    batchNumber: 'DL-002',
                    baseUnitQuantity: 15,
                    expiryDate: futureExpiry,
                    purchasePrice: 19,
                    mrp: 32,
                    movements: [],
                },
            ],
        });

        assert.ok(mapped);
        assert.equal(mapped.onHand, 45);
        assert.equal(mapped.available, 45);
        assert.equal(mapped.hsn, '30049099');
        assert.equal(mapped.batchCount, 2);
        assert.equal(mapped.avgUsage, 13); // 20 sold / 1.5 months = 13.33 -> 13
        assert.equal(mapped.batches[0].location, 'Rack A1');
        assert.equal(mapped.batches[1].location, 'N/A');
        assert.ok(mapped.batches[0].daysToExpiry >= 119);
    });
});

describe('Stock Display Utilities', () => {
    it('formats unit names preserving lowercase scientific abbreviations', () => {
        assert.equal(formatUnitName('ml'), 'ml');
        assert.equal(formatUnitName('MG'), 'mg');
        assert.equal(formatUnitName('tablet'), 'Tablet');
        assert.equal(formatUnitName(''), '');
    });

    it('formats multi-unit strip/tablet quantities and options', () => {
        const batch = {
            baseUnitQuantity: 25,
            drug: {
                baseUnit: 'Tablet',
                displayUnit: 'Strip',
                unitsPerPack: 10,
            },
        };

        assert.equal(formatStockQuantity(batch), '2 Strips, 5 Tablets');
        assert.equal(formatStockQuantity({ ...batch, baseUnitQuantity: 20 }), '2 Strips');
        assert.equal(formatStockQuantity({ ...batch, baseUnitQuantity: 20 }, { forceBoth: true }), '2 Strips, 0 Tablets');
        assert.equal(formatStockQuantity(batch, { showUnit: false }), '2.50');
    });

    it('computes OUT, CRITICAL, LOW, and OK stock status thresholds', () => {
        assert.equal(getStockStatus({ baseUnitQuantity: 0, drug: { lowStockThresholdBase: 20 } }).status, 'OUT');
        assert.equal(getStockStatus({ baseUnitQuantity: 10, drug: { lowStockThresholdBase: 20 } }).status, 'CRITICAL');
        assert.equal(getStockStatus({ baseUnitQuantity: 15, drug: { lowStockThresholdBase: 20 } }).status, 'LOW');
        assert.equal(getStockStatus({ baseUnitQuantity: 25, drug: { lowStockThresholdBase: 20 } }).status, 'OK');
    });
});

describe('Network Error Utilities', () => {
    it('classifies network, timeout, and auth errors accurately', () => {
        const netErr = new TypeError('Failed to fetch');
        const timeoutErr = { name: 'AbortError', message: 'Aborted' };
        const authErr = { statusCode: 401, message: 'Unauthorized' };
        const serverErr = { statusCode: 500, message: 'Internal failure' };

        assert.equal(isNetworkError(netErr), true);
        assert.equal(isTimeoutError(timeoutErr), true);
        assert.equal(isAuthError(authErr), true);
        assert.equal(isNetworkError(serverErr), false);

        assert.match(getNetworkErrorMessage(netErr), /Network connection failed/);
        assert.match(getNetworkErrorMessage(timeoutErr), /Request timed out/);
        assert.match(getNetworkErrorMessage(authErr), /Authentication failed/);
        assert.equal(getNetworkErrorMessage(serverErr), 'Internal failure');
    });
});
