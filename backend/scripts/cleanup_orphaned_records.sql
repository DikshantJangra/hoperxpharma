-- =====================================================
-- Script: cleanup_orphaned_records.sql
-- Phase: 9.4 (Data Quality & Cleanup - Orphaned Records)
-- Tasks: T9.4.1, T9.4.2, T9.4.3, T9.4.4, T9.4.5, T9.4.6
-- Description: Identify and clean up orphaned records
-- =====================================================

-- Prerequisites:
-- 1. Backup database before running
-- 2. Test on staging environment first
-- 3. Review orphaned records before deletion

-- =====================================================
-- Create table to track orphaned records
-- =====================================================

CREATE TABLE IF NOT EXISTS "OrphanedRecordLog" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    "tableName" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "orphanType" TEXT NOT NULL,
    "detectedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "cleanedAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

COMMENT ON TABLE "OrphanedRecordLog" IS 'Log of orphaned records detected and cleaned';

CREATE INDEX IF NOT EXISTS "OrphanedRecordLog_tableName_idx" ON "OrphanedRecordLog"("tableName");
CREATE INDEX IF NOT EXISTS "OrphanedRecordLog_detectedAt_idx" ON "OrphanedRecordLog"("detectedAt");
CREATE INDEX IF NOT EXISTS "OrphanedRecordLog_cleanedAt_idx" ON "OrphanedRecordLog"("cleanedAt") WHERE "cleanedAt" IS NULL;

-- =====================================================
-- T9.4.1: Identify orphaned SaleItem records
-- =====================================================

CREATE OR REPLACE FUNCTION find_orphaned_sale_items()
RETURNS TABLE (
    "saleItemId" TEXT,
    "saleId" TEXT,
    "drugId" TEXT,
    "createdAt" TIMESTAMP(3)
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        si."id" AS "saleItemId",
        si."saleId",
        si."drugId",
        si."createdAt"
    FROM "SaleItem" si
    LEFT JOIN "Sale" s ON s."id" = si."saleId"
    WHERE s."id" IS NULL;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION find_orphaned_sale_items IS 'Find SaleItem records without a parent Sale';

-- Function to clean up orphaned SaleItems
CREATE OR REPLACE FUNCTION cleanup_orphaned_sale_items(p_dry_run BOOLEAN DEFAULT true)
RETURNS JSONB AS $$
DECLARE
    v_orphaned_count INTEGER;
    v_deleted_count INTEGER := 0;
    v_orphaned RECORD;
BEGIN
    -- Count orphaned records
    SELECT COUNT(*) INTO v_orphaned_count
    FROM "SaleItem" si
    LEFT JOIN "Sale" s ON s."id" = si."saleId"
    WHERE s."id" IS NULL;
    
    IF v_orphaned_count = 0 THEN
        RETURN jsonb_build_object(
            'success', true,
            'orphanedCount', 0,
            'deletedCount', 0,
            'message', 'No orphaned SaleItem records found'
        );
    END IF;
    
    -- Log orphaned records
    FOR v_orphaned IN 
        SELECT si."id", si."saleId", si."drugId", si."createdAt"
        FROM "SaleItem" si
        LEFT JOIN "Sale" s ON s."id" = si."saleId"
        WHERE s."id" IS NULL
    LOOP
        INSERT INTO "OrphanedRecordLog" ("tableName", "recordId", "orphanType", "metadata")
        VALUES (
            'SaleItem',
            v_orphaned."id",
            'missing_parent_sale',
            jsonb_build_object(
                'saleId', v_orphaned."saleId",
                'drugId', v_orphaned."drugId",
                'createdAt', v_orphaned."createdAt"
            )
        );
    END LOOP;
    
    -- Delete if not dry run
    IF NOT p_dry_run THEN
        DELETE FROM "SaleItem" si
        WHERE NOT EXISTS (
            SELECT 1 FROM "Sale" s WHERE s."id" = si."saleId"
        );
        
        GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
        
        -- Update log
        UPDATE "OrphanedRecordLog"
        SET "cleanedAt" = CURRENT_TIMESTAMP
        WHERE "tableName" = 'SaleItem'
        AND "cleanedAt" IS NULL;
    END IF;
    
    RETURN jsonb_build_object(
        'success', true,
        'orphanedCount', v_orphaned_count,
        'deletedCount', v_deleted_count,
        'dryRun', p_dry_run,
        'message', CASE 
            WHEN p_dry_run THEN 'Dry run - no records deleted'
            ELSE format('%s orphaned SaleItem records deleted', v_deleted_count)
        END
    );
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION cleanup_orphaned_sale_items IS 'Clean up orphaned SaleItem records';

-- =====================================================
-- T9.4.2: Identify orphaned PrescriptionItem records
-- =====================================================

CREATE OR REPLACE FUNCTION find_orphaned_prescription_items()
RETURNS TABLE (
    "prescriptionItemId" TEXT,
    "prescriptionId" TEXT,
    "drugId" TEXT,
    "createdAt" TIMESTAMP(3)
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        pi."id" AS "prescriptionItemId",
        pi."prescriptionId",
        pi."drugId",
        pi."createdAt"
    FROM "PrescriptionItem" pi
    LEFT JOIN "Prescription" p ON p."id" = pi."prescriptionId"
    WHERE p."id" IS NULL;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION find_orphaned_prescription_items IS 'Find PrescriptionItem records without a parent Prescription';

-- Function to clean up orphaned PrescriptionItems
CREATE OR REPLACE FUNCTION cleanup_orphaned_prescription_items(p_dry_run BOOLEAN DEFAULT true)
RETURNS JSONB AS $$
DECLARE
    v_orphaned_count INTEGER;
    v_deleted_count INTEGER := 0;
    v_orphaned RECORD;
BEGIN
    SELECT COUNT(*) INTO v_orphaned_count
    FROM "PrescriptionItem" pi
    LEFT JOIN "Prescription" p ON p."id" = pi."prescriptionId"
    WHERE p."id" IS NULL;
    
    IF v_orphaned_count = 0 THEN
        RETURN jsonb_build_object(
            'success', true,
            'orphanedCount', 0,
            'deletedCount', 0,
            'message', 'No orphaned PrescriptionItem records found'
        );
    END IF;
    
    -- Log orphaned records
    FOR v_orphaned IN 
        SELECT pi."id", pi."prescriptionId", pi."drugId", pi."createdAt"
        FROM "PrescriptionItem" pi
        LEFT JOIN "Prescription" p ON p."id" = pi."prescriptionId"
        WHERE p."id" IS NULL
    LOOP
        INSERT INTO "OrphanedRecordLog" ("tableName", "recordId", "orphanType", "metadata")
        VALUES (
            'PrescriptionItem',
            v_orphaned."id",
            'missing_parent_prescription',
            jsonb_build_object(
                'prescriptionId', v_orphaned."prescriptionId",
                'drugId', v_orphaned."drugId",
                'createdAt', v_orphaned."createdAt"
            )
        );
    END LOOP;
    
    IF NOT p_dry_run THEN
        DELETE FROM "PrescriptionItem" pi
        WHERE NOT EXISTS (
            SELECT 1 FROM "Prescription" p WHERE p."id" = pi."prescriptionId"
        );
        
        GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
        
        UPDATE "OrphanedRecordLog"
        SET "cleanedAt" = CURRENT_TIMESTAMP
        WHERE "tableName" = 'PrescriptionItem'
        AND "cleanedAt" IS NULL;
    END IF;
    
    RETURN jsonb_build_object(
        'success', true,
        'orphanedCount', v_orphaned_count,
        'deletedCount', v_deleted_count,
        'dryRun', p_dry_run
    );
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- T9.4.3: Identify orphaned InventoryBatch records
-- =====================================================

CREATE OR REPLACE FUNCTION find_orphaned_inventory_batches()
RETURNS TABLE (
    "batchId" TEXT,
    "drugId" TEXT,
    "storeId" TEXT,
    "quantityInStock" DECIMAL,
    "createdAt" TIMESTAMP(3)
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ib."id" AS "batchId",
        ib."drugId",
        ib."storeId",
        ib."quantityInStock",
        ib."createdAt"
    FROM "InventoryBatch" ib
    LEFT JOIN "Drug" d ON d."id" = ib."drugId"
    WHERE d."id" IS NULL;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION find_orphaned_inventory_batches IS 'Find InventoryBatch records without a valid Drug';

-- Function to clean up orphaned InventoryBatches
CREATE OR REPLACE FUNCTION cleanup_orphaned_inventory_batches(p_dry_run BOOLEAN DEFAULT true)
RETURNS JSONB AS $$
DECLARE
    v_orphaned_count INTEGER;
    v_deleted_count INTEGER := 0;
    v_orphaned RECORD;
BEGIN
    SELECT COUNT(*) INTO v_orphaned_count
    FROM "InventoryBatch" ib
    LEFT JOIN "Drug" d ON d."id" = ib."drugId"
    WHERE d."id" IS NULL;
    
    IF v_orphaned_count = 0 THEN
        RETURN jsonb_build_object(
            'success', true,
            'orphanedCount', 0,
            'deletedCount', 0,
            'message', 'No orphaned InventoryBatch records found'
        );
    END IF;
    
    -- Log orphaned records
    FOR v_orphaned IN 
        SELECT ib."id", ib."drugId", ib."storeId", ib."quantityInStock", ib."createdAt"
        FROM "InventoryBatch" ib
        LEFT JOIN "Drug" d ON d."id" = ib."drugId"
        WHERE d."id" IS NULL
    LOOP
        INSERT INTO "OrphanedRecordLog" ("tableName", "recordId", "orphanType", "metadata")
        VALUES (
            'InventoryBatch',
            v_orphaned."id",
            'missing_drug',
            jsonb_build_object(
                'drugId', v_orphaned."drugId",
                'storeId', v_orphaned."storeId",
                'quantityInStock', v_orphaned."quantityInStock",
                'createdAt', v_orphaned."createdAt"
            )
        );
    END LOOP;
    
    IF NOT p_dry_run THEN
        DELETE FROM "InventoryBatch" ib
        WHERE NOT EXISTS (
            SELECT 1 FROM "Drug" d WHERE d."id" = ib."drugId"
        );
        
        GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
        
        UPDATE "OrphanedRecordLog"
        SET "cleanedAt" = CURRENT_TIMESTAMP
        WHERE "tableName" = 'InventoryBatch'
        AND "cleanedAt" IS NULL;
    END IF;
    
    RETURN jsonb_build_object(
        'success', true,
        'orphanedCount', v_orphaned_count,
        'deletedCount', v_deleted_count,
        'dryRun', p_dry_run
    );
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- T9.4.4: Identify orphaned StockMovement records
-- =====================================================

CREATE OR REPLACE FUNCTION find_orphaned_stock_movements()
RETURNS TABLE (
    "movementId" TEXT,
    "fromBatchId" TEXT,
    "toBatchId" TEXT,
    "movementType" TEXT,
    "createdAt" TIMESTAMP(3)
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        sm."id" AS "movementId",
        sm."fromBatchId",
        sm."toBatchId",
        sm."movementType",
        sm."createdAt"
    FROM "StockMovement" sm
    LEFT JOIN "InventoryBatch" fb ON fb."id" = sm."fromBatchId"
    LEFT JOIN "InventoryBatch" tb ON tb."id" = sm."toBatchId"
    WHERE (sm."fromBatchId" IS NOT NULL AND fb."id" IS NULL)
    OR (sm."toBatchId" IS NOT NULL AND tb."id" IS NULL);
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION find_orphaned_stock_movements IS 'Find StockMovement records with invalid batch references';

-- Function to clean up orphaned StockMovements
CREATE OR REPLACE FUNCTION cleanup_orphaned_stock_movements(p_dry_run BOOLEAN DEFAULT true)
RETURNS JSONB AS $$
DECLARE
    v_orphaned_count INTEGER;
    v_deleted_count INTEGER := 0;
    v_orphaned RECORD;
BEGIN
    SELECT COUNT(*) INTO v_orphaned_count
    FROM "StockMovement" sm
    LEFT JOIN "InventoryBatch" fb ON fb."id" = sm."fromBatchId"
    LEFT JOIN "InventoryBatch" tb ON tb."id" = sm."toBatchId"
    WHERE (sm."fromBatchId" IS NOT NULL AND fb."id" IS NULL)
    OR (sm."toBatchId" IS NOT NULL AND tb."id" IS NULL);
    
    IF v_orphaned_count = 0 THEN
        RETURN jsonb_build_object(
            'success', true,
            'orphanedCount', 0,
            'deletedCount', 0,
            'message', 'No orphaned StockMovement records found'
        );
    END IF;
    
    -- Log orphaned records
    FOR v_orphaned IN 
        SELECT sm."id", sm."fromBatchId", sm."toBatchId", sm."movementType", sm."createdAt"
        FROM "StockMovement" sm
        LEFT JOIN "InventoryBatch" fb ON fb."id" = sm."fromBatchId"
        LEFT JOIN "InventoryBatch" tb ON tb."id" = sm."toBatchId"
        WHERE (sm."fromBatchId" IS NOT NULL AND fb."id" IS NULL)
        OR (sm."toBatchId" IS NOT NULL AND tb."id" IS NULL)
    LOOP
        INSERT INTO "OrphanedRecordLog" ("tableName", "recordId", "orphanType", "metadata")
        VALUES (
            'StockMovement',
            v_orphaned."id",
            'missing_batch',
            jsonb_build_object(
                'fromBatchId', v_orphaned."fromBatchId",
                'toBatchId', v_orphaned."toBatchId",
                'movementType', v_orphaned."movementType",
                'createdAt', v_orphaned."createdAt"
            )
        );
    END LOOP;
    
    IF NOT p_dry_run THEN
        DELETE FROM "StockMovement" sm
        WHERE (sm."fromBatchId" IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM "InventoryBatch" fb WHERE fb."id" = sm."fromBatchId"
        ))
        OR (sm."toBatchId" IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM "InventoryBatch" tb WHERE tb."id" = sm."toBatchId"
        ));
        
        GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
        
        UPDATE "OrphanedRecordLog"
        SET "cleanedAt" = CURRENT_TIMESTAMP
        WHERE "tableName" = 'StockMovement'
        AND "cleanedAt" IS NULL;
    END IF;
    
    RETURN jsonb_build_object(
        'success', true,
        'orphanedCount', v_orphaned_count,
        'deletedCount', v_deleted_count,
        'dryRun', p_dry_run
    );
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- T9.4.5: Scheduled job to detect orphaned records
-- =====================================================

CREATE OR REPLACE FUNCTION detect_all_orphaned_records()
RETURNS JSONB AS $$
DECLARE
    v_sale_items INTEGER;
    v_prescription_items INTEGER;
    v_inventory_batches INTEGER;
    v_stock_movements INTEGER;
    v_total INTEGER;
BEGIN
    -- Count all orphaned records
    SELECT COUNT(*) INTO v_sale_items FROM find_orphaned_sale_items();
    SELECT COUNT(*) INTO v_prescription_items FROM find_orphaned_prescription_items();
    SELECT COUNT(*) INTO v_inventory_batches FROM find_orphaned_inventory_batches();
    SELECT COUNT(*) INTO v_stock_movements FROM find_orphaned_stock_movements();
    
    v_total := v_sale_items + v_prescription_items + v_inventory_batches + v_stock_movements;
    
    -- Log to audit if orphans found
    IF v_total > 0 THEN
        INSERT INTO "AuditLog" ("action", "entityType", "metadata", "createdAt")
        VALUES (
            'orphaned_records_detected',
            'System',
            jsonb_build_object(
                'saleItems', v_sale_items,
                'prescriptionItems', v_prescription_items,
                'inventoryBatches', v_inventory_batches,
                'stockMovements', v_stock_movements,
                'total', v_total
            ),
            CURRENT_TIMESTAMP
        );
    END IF;
    
    RETURN jsonb_build_object(
        'success', true,
        'orphanedRecords', jsonb_build_object(
            'saleItems', v_sale_items,
            'prescriptionItems', v_prescription_items,
            'inventoryBatches', v_inventory_batches,
            'stockMovements', v_stock_movements,
            'total', v_total
        )
    );
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION detect_all_orphaned_records IS 'Detect all orphaned records (run as scheduled job)';

-- =====================================================
-- Master cleanup function
-- =====================================================

CREATE OR REPLACE FUNCTION cleanup_all_orphaned_records(p_dry_run BOOLEAN DEFAULT true)
RETURNS JSONB AS $$
DECLARE
    v_sale_items JSONB;
    v_prescription_items JSONB;
    v_inventory_batches JSONB;
    v_stock_movements JSONB;
BEGIN
    v_sale_items := cleanup_orphaned_sale_items(p_dry_run);
    v_prescription_items := cleanup_orphaned_prescription_items(p_dry_run);
    v_inventory_batches := cleanup_orphaned_inventory_batches(p_dry_run);
    v_stock_movements := cleanup_orphaned_stock_movements(p_dry_run);
    
    RETURN jsonb_build_object(
        'success', true,
        'dryRun', p_dry_run,
        'results', jsonb_build_object(
            'saleItems', v_sale_items,
            'prescriptionItems', v_prescription_items,
            'inventoryBatches', v_inventory_batches,
            'stockMovements', v_stock_movements
        )
    );
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION cleanup_all_orphaned_records IS 'Clean up all orphaned records';

-- =====================================================
-- Verification
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE 'Orphaned records cleanup functions created successfully!';
    RAISE NOTICE '';
    RAISE NOTICE 'Usage:';
    RAISE NOTICE '1. Detect orphaned records: SELECT detect_all_orphaned_records();';
    RAISE NOTICE '2. Preview cleanup (dry run): SELECT cleanup_all_orphaned_records(true);';
    RAISE NOTICE '3. Execute cleanup: SELECT cleanup_all_orphaned_records(false);';
    RAISE NOTICE '4. View log: SELECT * FROM "OrphanedRecordLog" ORDER BY "detectedAt" DESC;';
END $$;

-- =====================================================
-- Usage Examples
-- =====================================================

-- Example 1: Detect all orphaned records
-- SELECT detect_all_orphaned_records();

-- Example 2: Find specific orphaned records
-- SELECT * FROM find_orphaned_sale_items();
-- SELECT * FROM find_orphaned_prescription_items();
-- SELECT * FROM find_orphaned_inventory_batches();
-- SELECT * FROM find_orphaned_stock_movements();

-- Example 3: Dry run cleanup (preview)
-- SELECT cleanup_all_orphaned_records(true);

-- Example 4: Execute cleanup
-- SELECT cleanup_all_orphaned_records(false);

-- Example 5: View cleanup log
-- SELECT * FROM "OrphanedRecordLog" ORDER BY "detectedAt" DESC LIMIT 100;

-- Example 6: Cleanup specific table
-- SELECT cleanup_orphaned_sale_items(false);
