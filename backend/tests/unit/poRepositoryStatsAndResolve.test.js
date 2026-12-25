const mockPrisma = {
    $queryRaw: jest.fn(),
};

jest.mock('../../src/db/prisma', () => mockPrisma);

const purchaseOrderRepository = require('../../src/repositories/purchaseOrderRepository');

describe('PurchaseOrderRepository stats & drug resolution', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe('_resolveOrCreateDrug', () => {
        test('returns existing store drug matched by id or canonicalId', async () => {
            const existing = { id: 'drug-1', storeId: 'store-1', name: 'Paracetamol' };
            const tx = {
                drug: {
                    findFirst: jest.fn().mockResolvedValueOnce(existing),
                    create: jest.fn(),
                },
                medicineMaster: { findUnique: jest.fn() },
            };

            const resolved = await purchaseOrderRepository._resolveOrCreateDrug(tx, 'store-1', {
                drugId: 'drug-1',
                description: 'Paracetamol',
            });

            expect(resolved).toBe(existing);
            expect(tx.drug.create).not.toHaveBeenCalled();
        });

        test('falls back to case-insensitive drug name lookup when id is absent or unlinked', async () => {
            const byName = { id: 'drug-2', storeId: 'store-1', name: 'Dolo 650' };
            const tx = {
                drug: {
                    findFirst: jest.fn()
                        .mockResolvedValueOnce(null)
                        .mockResolvedValueOnce(byName),
                    create: jest.fn(),
                },
                medicineMaster: { findUnique: jest.fn() },
            };

            const resolved = await purchaseOrderRepository._resolveOrCreateDrug(tx, 'store-1', {
                drugId: 'non-existent-id',
                description: 'Dolo 650 - Paracetamol 650mg',
            });

            expect(resolved).toBe(byName);
            expect(tx.drug.findFirst).toHaveBeenNthCalledWith(2, {
                where: {
                    storeId: 'store-1',
                    name: { equals: 'Dolo 650', mode: 'insensitive' },
                },
            });
            expect(tx.drug.create).not.toHaveBeenCalled();
        });

        test('creates drug linked to MedicineMaster when targetDrugId is a canonical master id', async () => {
            const master = {
                id: 'master-1',
                name: 'Augmentin 625',
                genericName: 'Amoxicillin + Clavulanic Acid',
                manufacturerName: 'GSK',
                form: 'Tablet',
                strength: '625mg',
                defaultGstRate: 12,
            };
            const created = { id: 'drug-new', ...master, canonicalId: 'master-1', storeId: 'store-1' };
            const tx = {
                drug: {
                    findFirst: jest.fn().mockResolvedValue(null),
                    create: jest.fn().mockResolvedValue(created),
                },
                medicineMaster: {
                    findUnique: jest.fn().mockResolvedValue(master),
                },
            };

            const resolved = await purchaseOrderRepository._resolveOrCreateDrug(tx, 'store-1', {
                drugId: 'master-1',
                description: 'Augmentin 625',
            });

            expect(resolved).toBe(created);
            expect(tx.drug.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    name: 'Augmentin 625',
                    genericName: 'Amoxicillin + Clavulanic Acid',
                    manufacturer: 'GSK',
                    form: 'Tablet',
                    strength: '625mg',
                    gstRate: 12,
                    storeId: 'store-1',
                    canonicalId: 'master-1',
                }),
            });
        });

        test('creates custom store drug when neither Drug nor MedicineMaster exists', async () => {
            const created = { id: 'custom-drug-1', name: 'Custom Compound', storeId: 'store-1', canonicalId: null };
            const tx = {
                drug: {
                    findFirst: jest.fn().mockResolvedValue(null),
                    create: jest.fn().mockResolvedValue(created),
                },
                medicineMaster: {
                    findUnique: jest.fn().mockResolvedValue(null),
                },
            };

            const resolved = await purchaseOrderRepository._resolveOrCreateDrug(tx, 'store-1', {
                description: 'Custom Compound - Herbal Blend',
                gstRate: 5,
            });

            expect(resolved).toBe(created);
            expect(tx.drug.create).toHaveBeenCalledWith({
                data: {
                    name: 'Custom Compound',
                    genericName: 'Herbal Blend',
                    manufacturer: '',
                    form: 'Unknown',
                    strength: '',
                    gstRate: 5,
                    storeId: 'store-1',
                    canonicalId: null,
                },
            });
        });
    });

    describe('getPOStats', () => {
        test('casts raw SQL aggregates (including BigInt/string values) to plain Numbers', async () => {
            mockPrisma.$queryRaw.mockResolvedValue([
                {
                    totalPOs: BigInt(12),
                    pendingApproval: BigInt(3),
                    pendingPOs: BigInt(5),
                    approvedPOs: BigInt(2),
                    sent: BigInt(3),
                    partiallyReceived: BigInt(1),
                    receivedPOs: BigInt(1),
                    totalValue: '45250.75',
                },
            ]);

            const stats = await purchaseOrderRepository.getPOStats('store-1');

            expect(stats).toEqual({
                totalPOs: 12,
                pendingApproval: 3,
                pendingPOs: 5,
                approvedPOs: 2,
                sent: 3,
                partiallyReceived: 1,
                receivedPOs: 1,
                totalValue: 45250.75,
            });
            for (const val of Object.values(stats)) {
                expect(typeof val).toBe('number');
            }
            expect(() => JSON.stringify(stats)).not.toThrow();
        });

        test('returns zeroed stats when no rows are returned', async () => {
            mockPrisma.$queryRaw.mockResolvedValue([]);

            const stats = await purchaseOrderRepository.getPOStats('store-empty');
            expect(stats).toEqual({
                totalPOs: 0,
                pendingApproval: 0,
                pendingPOs: 0,
                approvedPOs: 0,
                sent: 0,
                partiallyReceived: 0,
                receivedPOs: 0,
                totalValue: 0,
            });
        });
    });
});
