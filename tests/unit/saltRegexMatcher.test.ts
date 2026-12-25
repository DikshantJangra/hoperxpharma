import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { RegexMatcher } from '../../lib/salt-intelligence/regex-matcher';

describe('Salt Intelligence RegexMatcher', () => {
    it('parses multi-salt compositions with + delimiter', () => {
        const result = RegexMatcher.parseComposition('Composition: Paracetamol 500mg + Caffeine 65 mg');
        assert.equal(result.length, 2);
        assert.deepEqual(
            result.map(({ name, strengthValue, strengthUnit, confidence }) => ({
                name,
                strengthValue,
                strengthUnit,
                confidence,
            })),
            [
                { name: 'Paracetamol', strengthValue: 500, strengthUnit: 'mg', confidence: 'HIGH' },
                { name: 'Caffeine', strengthValue: 65, strengthUnit: 'mg', confidence: 'HIGH' },
            ]
        );
    });

    it('parses Indian IU numbering without splitting on numeric commas', () => {
        const result = RegexMatcher.parseComposition('Cholecalciferol (Vit D3) I.P. 6,00,000 I.U. (15 mg.)');
        assert.equal(result.length, 1);
        assert.equal(result[0].name, 'Cholecalciferol (Vit D3)');
        assert.equal(result[0].strengthValue, 600000);
        assert.equal(result[0].strengthUnit, 'IU');
        assert.equal(result[0].confidence, 'HIGH');
    });

    it('handles IP/BP/USP suffixes, percentages, and liquid strengths', () => {
        const ip = RegexMatcher.parseComposition('Amoxicillin BP 250 mgm');
        assert.equal(ip[0].name, 'Amoxicillin');
        assert.equal(ip[0].strengthValue, 250);
        assert.equal(ip[0].strengthUnit, 'mg');

        const cream = RegexMatcher.parseComposition('Diclofenac Sodium 1% w/w');
        assert.equal(cream[0].name, 'Diclofenac Sodium');
        assert.equal(cream[0].strengthValue, 1);
        assert.equal(cream[0].strengthUnit, '% w/w');

        const syrup = RegexMatcher.parseComposition('Amoxicillin 250mg/5ml');
        assert.equal(syrup[0].name, 'Amoxicillin');
        assert.equal(syrup[0].strengthValue, 250);
        assert.equal(syrup[0].strengthUnit, 'mg/5ml');
    });

    it('returns LOW confidence when strength is absent and empty array for empty input', () => {
        assert.deepEqual(RegexMatcher.parseComposition(''), []);
        const nameOnly = RegexMatcher.parseComposition('Azithromycin');
        assert.equal(nameOnly.length, 1);
        assert.equal(nameOnly[0].name, 'Azithromycin');
        assert.equal(nameOnly[0].strengthValue, null);
        assert.equal(nameOnly[0].confidence, 'LOW');
    });

    it('filters OCR lines containing composition keywords', () => {
        const ocr = [
            'HopeRx Pharma Pvt Ltd',
            'Each tablet contains:',
            'Paracetamol IP 500mg',
            'Batch No: B123',
            'Mfg Date: 01/2026',
        ].join('\n');

        assert.equal(
            RegexMatcher.filterRelevantLines(ocr),
            'Each tablet contains:\nParacetamol IP 500mg'
        );
    });

    it('validates extracted components and formats compositions back to string', () => {
        const parsed = RegexMatcher.parseComposition('Paracetamol 500mg + Caffeine 65mg');
        assert.equal(RegexMatcher.validateComponent(parsed[0]).valid, true);
        assert.equal(RegexMatcher.formatComposition(parsed), 'Paracetamol 500mg + Caffeine 65mg');

        const invalid = RegexMatcher.validateComponent({
            name: 'A',
            strengthValue: -5,
            strengthUnit: null,
            confidence: 'LOW',
            originalText: 'A -5',
        });
        assert.equal(invalid.valid, false);
        assert.equal(invalid.errors.length, 3);
    });
});
