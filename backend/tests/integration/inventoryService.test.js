/**
 * Integration Tests - Inventory Service
 * Tests service layer integration with domain models and repositories
 */

const inventoryService = require('../../src/services/inventory/inventoryService');
const { Unit } = require('../../src/domain/shared/valueObjects/Quantity');
const eventBus = require('../../src/events/eventBus');
const { INVENTORY_EVENTS } = require('../../src/events/eventTypes');

// Mock repositories and eventBus so integration test stays isolated from Postgres
jest.mock('../../src/repositories/inventoryRepository');
jest.mock('../../src/repositories/storeSettingsRepository', () => ({
    findByStoreId: jest.fn().mockResolvedValue({ allowNegativeStock: false }),
}));
const inventoryRepository = require('../../src/repositories/inventoryRepository');

const futureDate = (daysAhead) => {
    const date = new Date();
    date.setDate(date.getDate() + daysAhead);
    return date;
};

describe('Inventory Service Integration', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        jest.spyOn(eventBus, 'emitEvent').mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe('Drug Management', () => {
        test('should create drug and return DTO', async () => {
            const drugData = {
                storeId: 'store1',
                name: 'Paracetamol',
                genericName: 'Acetaminophen',
                strength: '500mg',
                form: 'TABLET',
                gstRate: 12
            };

            const mockCreated = { ...drugData, id: 'drug-123', isActive: true };
            inventoryRepository.createDrug.mockResolvedValue(mockCreated);

            const result = await inventoryService.createDrug(drugData);

            expect(result).toHaveProperty('id');
            expect(result.fullName).toBe('Paracetamol 500mg');
            expect(result.isControlled).toBe(false);
            expect(inventoryRepository.createDrug).toHaveBeenCalled();
        });

        test('should reject invalid drug data', async () => {
            const invalidDrug = {
                storeId: 'store1',
                name: '',
                form: null,
                gstRate: 50 // Invalid
            };

            await expect(inventoryService.createDrug(invalidDrug))
                .rejects.toThrow('Drug validation failed');
        });
    });

    describe('Batch Management', () => {
        test('should create batch and emit events if expiring soon', async () => {
            const expiringDate = futureDate(20); // 20 days ahead

            const batchData = {
                storeId: 'store1',
                drugId: 'drug1',
                batchNumber: 'B001',
                quantity: 100,
                unit: Unit.TABLET,
                expiryDate: expiringDate,
                mrp: 10,
                purchasePrice: 5
            };

            const mockCreated = { ...batchData, id: 'batch-123', baseUnitQuantity: 100 };
            inventoryRepository.createBatch.mockResolvedValue(mockCreated);
            inventoryRepository.createStockMovement.mockResolvedValue({ id: 'mov-1' });

            const result = await inventoryService.createBatch(batchData, 'user1');

            expect(result).toHaveProperty('id', 'batch-123');
            expect(eventBus.emitEvent).toHaveBeenCalledWith(
                INVENTORY_EVENTS.BATCH_EXPIRING_SOON,
                expect.objectContaining({ batchNumber: 'B001' })
            );
            expect(inventoryRepository.createStockMovement).toHaveBeenCalledWith(
                expect.objectContaining({
                    batchId: 'batch-123',
                    referenceId: 'INITIAL_STOCK',
                    userId: 'user1',
                })
            );
        });

        test('should allocate stock using domain service', async () => {
            const mockBatches = [
                {
                    id: 'batch1',
                    batchNumber: 'B001',
                    drugId: 'drug1',
                    baseUnitQuantity: 100,
                    expiryDate: futureDate(365),
                    mrp: 10,
                    purchasePrice: 5,
                    storeId: 'store1'
                },
                {
                    id: 'batch2',
                    batchNumber: 'B002',
                    drugId: 'drug1',
                    baseUnitQuantity: 50,
                    expiryDate: futureDate(90), // Expires sooner
                    mrp: 10,
                    purchasePrice: 5,
                    storeId: 'store1'
                }
            ];

            inventoryRepository.findBatches = jest.fn().mockResolvedValue({ batches: mockBatches });

            const allocations = await inventoryService.allocateStock('store1', 'drug1', 120, 'FEFO');

            // FEFO should allocate from batch2 first (expires sooner)
            expect(allocations).toHaveLength(2);
            expect(allocations[0].batch.batchNumber).toBe('B002');
            expect(allocations[0].allocatedQtyInBaseUnits).toBe(50);
            expect(allocations[1].batch.batchNumber).toBe('B001');
            expect(allocations[1].allocatedQtyInBaseUnits).toBe(70);
        });
    });

    describe('Stock Adjustment', () => {
        test('should adjust stock and create movement', async () => {
            const batchData = {
                id: 'batch1',
                batchNumber: 'B001',
                drugId: 'drug1',
                baseUnitQuantity: 100,
                expiryDate: futureDate(365),
                mrp: 10,
                purchasePrice: 5,
                storeId: 'store1'
            };

            inventoryRepository.findBatchById.mockResolvedValue(batchData);
            inventoryRepository.updateBatch.mockResolvedValue({ ...batchData, baseUnitQuantity: 110 });
            inventoryRepository.createStockMovement.mockResolvedValue({});

            const result = await inventoryService.adjustStock({
                batchId: 'batch1',
                quantityAdjusted: 10,
                reason: 'Found extra stock',
                userId: 'user1'
            });

            expect(result.baseUnitQuantity).toBe(110);
            expect(inventoryRepository.updateBatch).toHaveBeenCalledWith('batch1', { baseUnitQuantity: 110 });
            expect(inventoryRepository.createStockMovement).toHaveBeenCalledWith(
                expect.objectContaining({
                    batchId: 'batch1',
                    userId: 'user1',
                    baseUnitQuantity: 10,
                })
            );
        });
    });
});
