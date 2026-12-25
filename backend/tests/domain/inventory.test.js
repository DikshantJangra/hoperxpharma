/**
 * Domain Tests - Inventory Entities
 */

const Drug = require('../../src/domain/inventory/Drug');
const { StockMovement, MovementType } = require('../../src/domain/inventory/StockMovement');
const { InventoryDomainService, AllocationStrategy } = require('../../src/domain/inventory/InventoryDomainService');
const { InsufficientStockError } = require('../../src/domain/shared/errors/DomainErrors');
const { Quantity, Unit } = require('../../src/domain/shared/valueObjects/Quantity');

jest.mock('../../src/repositories/storeSettingsRepository', () => ({
    findByStoreId: jest.fn().mockResolvedValue({ allowNegativeStock: false }),
}));

const futureDate = (daysAhead) => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    return d;
};

describe('Drug Entity', () => {
    test('should create drug with valid data', () => {
        const drug = new Drug({
            id: '1',
            storeId: 'store1',
            name: 'Paracetamol',
            genericName: 'Acetaminophen',
            strength: '500mg',
            form: 'TABLET',
            manufacturer: 'PharmaCo',
            gstRate: 12,
            schedule: 'OTC'
        });

        expect(drug.name).toBe('Paracetamol');
        expect(drug.getFullName()).toBe('Paracetamol 500mg');
    });

    test('should identify controlled substances', () => {
        const controlled = new Drug({
            name: 'Alprazolam',
            schedule: 'H'
        });

        const otc = new Drug({
            name: 'Paracetamol',
            schedule: 'OTC'
        });

        expect(controlled.isControlledSubstance()).toBe(true);
        expect(otc.isControlledSubstance()).toBe(false);
    });

    test('should validate prescription requirement', () => {
        const prescriptionRequired = new Drug({
            name: 'Antibiotic',
            requiresPrescription: true,
            schedule: 'OTC'
        });

        const controlled = new Drug({
            name: 'Alprazolam',
            schedule: 'H',
            requiresPrescription: false
        });

        expect(prescriptionRequired.needsPrescription()).toBe(true);
        expect(controlled.needsPrescription()).toBe(true); // Controlled always needs Rx
    });

    test('should detect similar drugs', () => {
        const drug1 = new Drug({
            name: 'Crocin',
            genericName: 'Paracetamol',
            strength: '500mg',
            form: 'TABLET'
        });

        const drug2 = new Drug({
            name: 'Dolo',
            genericName: 'Paracetamol',
            strength: '500mg',
            form: 'TABLET'
        });

        const drug3 = new Drug({
            name: 'Dolo',
            genericName: 'Paracetamol',
            strength: '650mg', // Different strength
            form: 'TABLET'
        });

        expect(drug1.isSimilarTo(drug2)).toBe(true);
        expect(drug1.isSimilarTo(drug3)).toBe(false);
    });

    test('should validate drug data', () => {
        const invalidDrug = new Drug({
            name: '',
            form: null,
            gstRate: 50 // Invalid
        });

        expect(() => invalidDrug.validate()).toThrow('Drug validation failed');
    });

    test('should deactivate and reactivate', () => {
        const drug = new Drug({
            name: 'Test Drug',
            form: 'TABLET',
            isActive: true
        });

        drug.deactivate();
        expect(drug.isActive).toBe(false);

        drug.reactivate();
        expect(drug.isActive).toBe(true);
    });
});

describe('StockMovement Entity', () => {
    test('should create movement for GRN', () => {
        const movement = StockMovement.createForGRN(
            'batch1',
            new Quantity(100, Unit.TABLET),
            'GRN-202601-0001',
            'user1'
        );

        expect(movement.movementType).toBe(MovementType.IN);
        expect(movement.isIncoming()).toBe(true);
        expect(movement.getSignedQuantity()).toBe(100);
    });

    test('should create movement for sale', () => {
        const movement = StockMovement.createForSale(
            'batch1',
            new Quantity(10, Unit.TABLET),
            'INV-202601-0001',
            'user1'
        );

        expect(movement.movementType).toBe(MovementType.OUT);
        expect(movement.isOutgoing()).toBe(true);
        expect(movement.getSignedQuantity()).toBe(-10);
    });

    test('should create adjustment movement', () => {
        const positiveAdj = StockMovement.createAdjustment(
            'batch1',
            5,
            'Found extra stock',
            'user1'
        );

        const negativeAdj = StockMovement.createAdjustment(
            'batch1',
            -3,
            'Damaged items',
            'user1'
        );

        expect(positiveAdj.movementType).toBe(MovementType.IN);
        expect(positiveAdj.getSignedQuantity()).toBe(5);
        expect(negativeAdj.movementType).toBe(MovementType.OUT);
        expect(negativeAdj.getSignedQuantity()).toBe(-3);
    });

    test('should set and track balances', () => {
        const movement = StockMovement.createForSale(
            'batch1',
            new Quantity(10, Unit.TABLET),
            'INV-001',
            'user1'
        );

        movement.setBalances(100, 90);

        expect(movement.balanceBefore).toBe(100);
        expect(movement.balanceAfter).toBe(90);
    });

    test('should validate movement data', () => {
        const invalidMovement = new StockMovement({
            batchId: null, // Invalid
            movementType: MovementType.IN,
            quantity: 10
        });

        expect(() => invalidMovement.validate()).toThrow('Batch ID is required');
    });
});

describe('Inventory Domain Service', () => {
    const storeSettingsRepository = require('../../src/repositories/storeSettingsRepository');

    beforeEach(() => {
        jest.clearAllMocks();
        storeSettingsRepository.findByStoreId.mockResolvedValue({ allowNegativeStock: false });
    });

    test('should allocate stock using FEFO strategy and skip expired batches', async () => {
        const mockRepo = {
            findBatches: jest.fn().mockResolvedValue({
                batches: [
                    {
                        id: 'expired',
                        batchNumber: 'EXP-1',
                        drugId: 'drug1',
                        storeId: 'store1',
                        baseUnitQuantity: 50,
                        expiryDate: futureDate(-5),
                        purchasePrice: 5,
                        mrp: 10,
                    },
                    {
                        id: 'late',
                        batchNumber: 'B-LATE',
                        drugId: 'drug1',
                        storeId: 'store1',
                        baseUnitQuantity: 100,
                        expiryDate: futureDate(180),
                        purchasePrice: 5,
                        mrp: 10,
                    },
                    {
                        id: 'soon',
                        batchNumber: 'B-SOON',
                        drugId: 'drug1',
                        storeId: 'store1',
                        baseUnitQuantity: 40,
                        expiryDate: futureDate(45),
                        purchasePrice: 5,
                        mrp: 10,
                    },
                ],
            }),
        };

        const service = new InventoryDomainService(mockRepo);
        const allocations = await service.allocateStock('store1', 'drug1', 70, AllocationStrategy.FEFO);

        expect(allocations).toHaveLength(2);
        expect(allocations[0].batch.batchNumber.getValue()).toBe('B-SOON');
        expect(allocations[0].allocatedQtyInBaseUnits).toBe(40);
        expect(allocations[1].batch.batchNumber.getValue()).toBe('B-LATE');
        expect(allocations[1].allocatedQtyInBaseUnits).toBe(30);
    });

    test('should allocate stock using FIFO strategy', async () => {
        const older = new Date(Date.now() - 10 * 86400000);
        const newer = new Date(Date.now() - 2 * 86400000);
        const mockRepo = {
            findBatches: jest.fn().mockResolvedValue({
                batches: [
                    {
                        id: 'b2',
                        batchNumber: 'B-NEW',
                        drugId: 'drug1',
                        storeId: 'store1',
                        baseUnitQuantity: 50,
                        expiryDate: futureDate(90),
                        createdAt: newer,
                        purchasePrice: 5,
                        mrp: 10,
                    },
                    {
                        id: 'b1',
                        batchNumber: 'B-OLD',
                        drugId: 'drug1',
                        storeId: 'store1',
                        baseUnitQuantity: 50,
                        expiryDate: futureDate(180),
                        createdAt: older,
                        purchasePrice: 5,
                        mrp: 10,
                    },
                ],
            }),
        };

        const service = new InventoryDomainService(mockRepo);
        const allocations = await service.allocateStock('store1', 'drug1', 25, AllocationStrategy.FIFO);

        expect(allocations).toHaveLength(1);
        expect(allocations[0].batch.batchNumber.getValue()).toBe('B-OLD');
    });

    test('should handle insufficient stock gracefully', async () => {
        const mockRepo = {
            findBatches: jest.fn().mockResolvedValue({
                batches: [
                    {
                        id: 'b1',
                        batchNumber: 'B-1',
                        drugId: 'drug1',
                        storeId: 'store1',
                        baseUnitQuantity: 10,
                        expiryDate: futureDate(90),
                        purchasePrice: 5,
                        mrp: 10,
                    },
                ],
            }),
        };

        const service = new InventoryDomainService(mockRepo);
        await expect(service.allocateStock('store1', 'drug1', 25, AllocationStrategy.FEFO))
            .rejects.toThrow(InsufficientStockError);
    });

    test('should identify expiring batches', async () => {
        const mockRepo = {
            findAllBatches: jest.fn().mockResolvedValue([
                { id: 'b1', batchNumber: 'EXP-SOON', drugId: 'd1', storeId: 's1', baseUnitQuantity: 10, expiryDate: futureDate(20), purchasePrice: 5, mrp: 10 },
                { id: 'b2', batchNumber: 'FAR', drugId: 'd1', storeId: 's1', baseUnitQuantity: 10, expiryDate: futureDate(200), purchasePrice: 5, mrp: 10 },
            ]),
        };

        const service = new InventoryDomainService(mockRepo);
        const expiring = await service.getExpiringBatches('s1', 90);

        expect(expiring).toHaveLength(1);
        expect(expiring[0].batchNumber.getValue()).toBe('EXP-SOON');
    });
});
