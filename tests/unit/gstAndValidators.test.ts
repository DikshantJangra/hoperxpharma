import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    VALID_GST_RATES,
    normalizeGSTRate,
    isValidGSTRate,
    getGSTCategory,
} from '../../utils/gst-utils';
import {
    validateGstin,
    validatePhone,
    validateEmail,
    validateUrl,
    validatePostalCode,
} from '../../utils/validators';

describe('GST Utils', () => {
    it('exports standard Indian GST slabs', () => {
        assert.deepEqual([...VALID_GST_RATES], [0, 5, 12, 18, 28]);
    });

    it('defaults null, undefined, and NaN to 5%', () => {
        assert.equal(normalizeGSTRate(null), 5);
        assert.equal(normalizeGSTRate(undefined), 5);
        assert.equal(normalizeGSTRate(Number.NaN), 5);
    });

    it('preserves exact valid GST rates', () => {
        for (const rate of VALID_GST_RATES) {
            assert.equal(normalizeGSTRate(rate), rate);
            assert.equal(isValidGSTRate(rate), true);
        }
        assert.equal(isValidGSTRate(14), false);
    });

    it('rounds arbitrary rates to nearest valid GST slab', () => {
        assert.equal(normalizeGSTRate(6), 5);
        assert.equal(normalizeGSTRate(15), 12);
        assert.equal(normalizeGSTRate(25), 28);
        assert.equal(normalizeGSTRate(1), 0);
    });

    it('returns category descriptions for every valid slab', () => {
        assert.equal(getGSTCategory(0), 'Exempt');
        assert.equal(getGSTCategory(5), 'Essential goods');
        assert.equal(getGSTCategory(12), 'Standard rate (Pharmaceuticals)');
        assert.equal(getGSTCategory(18), 'Standard rate');
        assert.equal(getGSTCategory(28), 'Luxury/Sin goods');
    });
});

describe('Common Validators', () => {
    it('validates Indian GSTIN format strictly', () => {
        assert.equal(validateGstin('27AAPFU0939F1ZV'), true);
        assert.equal(validateGstin('27AAPFU0939F1Z'), false);
        assert.equal(validateGstin('27aapfu0939f1zv'), false);
        assert.equal(validateGstin('27AAPFU0939F1AV'), false);
        assert.equal(validateGstin(''), false);
    });

    it('validates E.164 phone numbers', () => {
        assert.equal(validatePhone('+919876543210'), true);
        assert.equal(validatePhone('+14155552671'), true);
        assert.equal(validatePhone('9876543210'), false);
        assert.equal(validatePhone('+0123456789'), false);
    });

    it('validates email addresses', () => {
        assert.equal(validateEmail('pharmacist@hoperx.in'), true);
        assert.equal(validateEmail('missing-at.com'), false);
        assert.equal(validateEmail('bad@domain'), false);
        assert.equal(validateEmail('has space@hoperx.in'), false);
    });

    it('validates URLs and Indian PIN codes', () => {
        assert.equal(validateUrl('https://hoperxpharma.com/api'), true);
        assert.equal(validateUrl('not-a-url'), false);

        assert.equal(validatePostalCode('110001'), true);
        assert.equal(validatePostalCode('010001'), false);
        assert.equal(validatePostalCode('11001'), false);
        assert.equal(validatePostalCode('SW1A 1AA', 'UK'), true);
    });
});
