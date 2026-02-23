-- =====================================================
-- Migration: 008_add_remaining_constraints.sql
-- Phase: 6 (Business Logic Integrity - Remaining Constraints)
-- Tasks: T6.1.2, T6.1.4, T6.1.5, T6.1.7-T6.1.10, T6.2.1, T6.2.7, T6.3.1, T6.3.3-T6.3.6
-- Description: Add remaining CHECK constraints and validation triggers
-- =====================================================

-- Prerequisites:
-- 1. Backup database before running
-- 2. Test on staging environment first
-- 3. Run 001_add_check_constraints.sql first
-- 4. Clean up data that violates constraints

-- =====================================================
-- T6.1.2: IGST vs CGST+SGST exclusivity (interstate vs intrastate)
-- =====================================================

-- Add CHECK constraint for GST exclusivity
ALTER TABLE "Sale" 
ADD CONSTRAINT IF NOT EXISTS "Sale_gst_exclusivity" 
CHECK (
    -- Either IGST is used (interstate)
    ("igst" > 0 AND "cgst" = 0 AND "sgst" = 0) OR
    -- Or CGST+SGST is used (intrastate)
    ("igst" = 0 AND ("cgst" > 0 OR "sgst" > 0)) OR
    -- Or no GST at all
    ("igst" = 0 AND "cgst" = 0 AND "sgst" = 0)
);

COMMENT ON CONSTRAINT "Sale_gst_exclusivity" ON "Sale" IS 'Ensure IGST and CGST+SGST are mutually exclusive';

-- Add same constraint for PurchaseOrder if it has GST fields
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'PurchaseOrder' AND column_name = 'igst'
    ) THEN
        ALTER TABLE "PurchaseOrder" 
        ADD CONSTRAINT IF NOT EXISTS "PurchaseOrder_gst_exclusivity" 
        CHECK (
            ("igst" > 0 AND "cgst" = 0 AND "sgst" = 0) OR
            ("igst" = 0 AND ("cgst" > 0 OR "sgst" > 0)) OR
            ("igst" = 0 AND "cgst" = 0 AND "sgst" = 0)
        );
    END IF;
END $$;

-- =====================================================
-- T6.1.4: Sale amountPaid <= totalAmount
-- =====================================================

ALTER TABLE "Sale" 
ADD CONSTRAINT IF NOT EXISTS "Sale_amountPaid_not_exceed_total" 
CHECK ("amountPaid" <= "totalAmount");

COMMENT ON CONSTRAINT "Sale_amountPaid_not_exceed_total" ON "Sale" IS 'Amount paid cannot exceed total amount';

-- =====================================================
-- T6.1.5: Sale balance = totalAmount - amountPaid
-- =====================================================

ALTER TABLE "Sale" 
ADD CONSTRAINT IF NOT EXISTS "Sale_balance_calculation" 
CHECK ("balance" = "totalAmount" - "amountPaid");

COMMENT ON CONSTRAINT "Sale_balance_calculation" ON "Sale" IS 'Balance must equal total minus amount paid';

-- =====================================================
-- T6.1.7: GRN totals consistency
-- =====================================================

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'GRN') THEN
        -- Add CHECK constraint for GRN totals
        ALTER TABLE "GRN" 
        ADD CONSTRAINT IF NOT EXISTS "GRN_total_calculation" 
        CHECK ("totalAmount" = "subtotal" + "taxAmount" - COALESCE("discountAmount", 0));
        
        -- Ensure positive amounts
        ALTER TABLE "GRN" 
        ADD CONSTRAINT IF NOT EXISTS "GRN_amounts_positive" 
        CHECK (
            "subtotal" >= 0 AND 
            "taxAmount" >= 0 AND 
            "totalAmount" >= 0 AND
            COALESCE("discountAmount", 0) >= 0
        );
    END IF;
END $$;

-- =====================================================
-- T6.1.8: ConsolidatedInvoice totals consistency
-- =====================================================

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'ConsolidatedInvoice') THEN
        ALTER TABLE "ConsolidatedInvoice" 
        ADD CONSTRAINT IF NOT EXISTS "ConsolidatedInvoice_total_calculation" 
        CHECK ("totalAmount" = "subtotal" + "taxAmount" - COALESCE("discountAmount", 0));
        
        ALTER TABLE "ConsolidatedInvoice" 
        ADD CONSTRAINT IF NOT EXISTS "ConsolidatedInvoice_amounts_positive" 
        CHECK (
            "subtotal" >= 0 AND 
            "taxAmount" >= 0 AND 
            "totalAmount" >= 0 AND
            COALESCE("discountAmount", 0) >= 0
        );
    END IF;
END $$;

-- =====================================================
-- T6.1.9 & T6.1.10: CreditNote balance validation
-- =====================================================

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'CreditNote') THEN
        -- Balance cannot exceed amount
        ALTER TABLE "CreditNote" 
        ADD CONSTRAINT IF NOT EXISTS "CreditNote_balance_not_exceed_amount" 
        CHECK ("balance" <= "amount");
        
        -- Balance must be non-negative
        ALTER TABLE "CreditNote" 
        ADD CONSTRAINT IF NOT EXISTS "CreditNote_balance_non_negative" 
        CHECK ("balance" >= 0);
        
        -- Amount must be positive
        ALTER TABLE "CreditNote" 
        ADD CONSTRAINT IF NOT EXISTS "CreditNote_amount_positive" 
        CHECK ("amount" > 0);
    END IF;
END $$;

-- =====================================================
-- T6.2.1: GSTLedgerEntry immutability trigger
-- =====================================================

CREATE OR REPLACE FUNCTION prevent_gst_ledger_modification()
RETURNS TRIGGER AS $$
BEGIN
    -- Prevent updates to GSTLedgerEntry
    IF TG_OP = 'UPDATE' THEN
        RAISE EXCEPTION 'GSTLedgerEntry records cannot be modified. Create a reversal entry instead.';
    END IF;
    
    -- Prevent deletes
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'GSTLedgerEntry records cannot be deleted. Create a reversal entry instead.';
    END IF;
    
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Create trigger if GSTLedgerEntry table exists
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'GSTLedgerEntry') THEN
        DROP TRIGGER IF EXISTS gst_ledger_immutability ON "GSTLedgerEntry";
        
        CREATE TRIGGER gst_ledger_immutability
        BEFORE UPDATE OR DELETE ON "GSTLedgerEntry"
        FOR EACH ROW
        EXECUTE FUNCTION prevent_gst_ledger_modification();
        
        RAISE NOTICE '✓ GSTLedgerEntry immutability trigger created';
    END IF;
END $$;

COMMENT ON FUNCTION prevent_gst_ledger_modification IS 'Prevent modification/deletion of GST ledger entries';

-- =====================================================
-- T6.2.7: Replace SupplierReturnItem.batchNumber with batchId FK
-- =====================================================

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_name = 'SupplierReturnItem'
    ) THEN
        -- Add batchId column if it doesn't exist
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_name = 'SupplierReturnItem' AND column_name = 'batchId'
        ) THEN
            ALTER TABLE "SupplierReturnItem" ADD COLUMN "batchId" TEXT;
            
            -- Add foreign key constraint
            ALTER TABLE "SupplierReturnItem" 
            ADD CONSTRAINT "SupplierReturnItem_batchId_fkey" 
            FOREIGN KEY ("batchId") REFERENCES "InventoryBatch"("id") ON DELETE SET NULL;
            
            -- Create index
            CREATE INDEX "SupplierReturnItem_batchId_idx" ON "SupplierReturnItem"("batchId");
            
            RAISE NOTICE '✓ SupplierReturnItem.batchId column added';
            RAISE NOTICE '⚠ Manual migration needed: Update batchId from batchNumber string';
        END IF;
    END IF;
END $$;

-- =====================================================
-- T6.2.9: StockMovement fromBatchId and toBatchId consistency
-- =====================================================

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'StockMovement') THEN
        -- Ensure at least one batch is specified
        ALTER TABLE "StockMovement" 
        ADD CONSTRAINT IF NOT EXISTS "StockMovement_batch_required" 
        CHECK ("fromBatchId" IS NOT NULL OR "toBatchId" IS NOT NULL);
        
        -- For transfers, both batches should be specified
        ALTER TABLE "StockMovement" 
        ADD CONSTRAINT IF NOT EXISTS "StockMovement_transfer_batches" 
        CHECK (
            "movementType" != 'TRANSFER' OR 
            ("fromBatchId" IS NOT NULL AND "toBatchId" IS NOT NULL)
        );
    END IF;
END $$;

-- =====================================================
-- T6.3.1: Sale.saleDate <= createdAt
-- =====================================================

ALTER TABLE "Sale" 
ADD CONSTRAINT IF NOT EXISTS "Sale_saleDate_not_future" 
CHECK ("saleDate" <= "createdAt");

COMMENT ON CONSTRAINT "Sale_saleDate_not_future" ON "Sale" IS 'Sale date cannot be after record creation';

-- =====================================================
-- T6.3.3: Prescription.expiryDate > prescriptionDate
-- =====================================================

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'Prescription' AND column_name = 'expiryDate'
    ) THEN
        ALTER TABLE "Prescription" 
        ADD CONSTRAINT IF NOT EXISTS "Prescription_expiryDate_after_prescriptionDate" 
        CHECK ("expiryDate" IS NULL OR "expiryDate" > "prescriptionDate");
    END IF;
END $$;

-- =====================================================
-- T6.3.4: GRN.receivedDate <= createdAt
-- =====================================================

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'GRN') THEN
        ALTER TABLE "GRN" 
        ADD CONSTRAINT IF NOT EXISTS "GRN_receivedDate_not_future" 
        CHECK ("receivedDate" <= "createdAt");
    END IF;
END $$;

-- =====================================================
-- T6.3.5: PurchaseOrder.orderDate <= createdAt
-- =====================================================

ALTER TABLE "PurchaseOrder" 
ADD CONSTRAINT IF NOT EXISTS "PurchaseOrder_orderDate_not_future" 
CHECK ("orderDate" <= "createdAt");

COMMENT ON CONSTRAINT "PurchaseOrder_orderDate_not_future" ON "PurchaseOrder" IS 'Order date cannot be after record creation';

-- =====================================================
-- T6.3.6: InventoryBatch.manufactureDate < expiryDate
-- =====================================================

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'InventoryBatch' AND column_name = 'manufactureDate'
    ) THEN
        ALTER TABLE "InventoryBatch" 
        ADD CONSTRAINT IF NOT EXISTS "InventoryBatch_manufactureDate_before_expiry" 
        CHECK ("manufactureDate" IS NULL OR "manufactureDate" < "expiryDate");
    END IF;
END $$;

-- =====================================================
-- T6.2.2: Patient balance verification trigger
-- =====================================================

CREATE OR REPLACE FUNCTION verify_patient_balance()
RETURNS TRIGGER AS $$
DECLARE
    v_calculated_balance DECIMAL(10, 2);
    v_stored_balance DECIMAL(10, 2);
BEGIN
    -- Calculate balance from sales
    SELECT COALESCE(SUM("balance"), 0) INTO v_calculated_balance
    FROM "Sale"
    WHERE "patientId" = NEW."id";
    
    v_stored_balance := COALESCE(NEW."balance", 0);
    
    -- Check if balances match (allow small rounding differences)
    IF ABS(v_calculated_balance - v_stored_balance) > 0.01 THEN
        RAISE WARNING 'Patient % balance mismatch: stored=%, calculated=%', 
            NEW."id", v_stored_balance, v_calculated_balance;
        
        -- Log to audit
        INSERT INTO "AuditLog" ("action", "entityType", "entityId", "metadata", "createdAt")
        VALUES (
            'patient_balance_mismatch',
            'Patient',
            NEW."id",
            jsonb_build_object(
                'storedBalance', v_stored_balance,
                'calculatedBalance', v_calculated_balance,
                'difference', v_calculated_balance - v_stored_balance
            ),
            CURRENT_TIMESTAMP
        );
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'Patient' AND column_name = 'balance'
    ) THEN
        DROP TRIGGER IF EXISTS patient_balance_verification ON "Patient";
        
        CREATE TRIGGER patient_balance_verification
        AFTER INSERT OR UPDATE ON "Patient"
        FOR EACH ROW
        WHEN (NEW."balance" IS NOT NULL)
        EXECUTE FUNCTION verify_patient_balance();
        
        RAISE NOTICE '✓ Patient balance verification trigger created';
    END IF;
END $$;

COMMENT ON FUNCTION verify_patient_balance IS 'Verify patient balance matches sum of sale balances';

-- =====================================================
-- T6.2.3: InventoryReservation timeout mechanism
-- =====================================================

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'InventoryReservation') THEN
        -- Add expiresAt column if it doesn't exist
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_name = 'InventoryReservation' AND column_name = 'expiresAt'
        ) THEN
            ALTER TABLE "InventoryReservation" ADD COLUMN "expiresAt" TIMESTAMP(3);
            
            -- Set default expiry to 30 minutes from creation
            UPDATE "InventoryReservation"
            SET "expiresAt" = "createdAt" + INTERVAL '30 minutes'
            WHERE "expiresAt" IS NULL AND "status" = 'ACTIVE';
            
            RAISE NOTICE '✓ InventoryReservation.expiresAt column added';
        END IF;
        
        -- Add CHECK constraint
        ALTER TABLE "InventoryReservation" 
        ADD CONSTRAINT IF NOT EXISTS "InventoryReservation_expiresAt_after_createdAt" 
        CHECK ("expiresAt" IS NULL OR "expiresAt" > "createdAt");
    END IF;
END $$;

-- Function to auto-release expired reservations
CREATE OR REPLACE FUNCTION release_expired_reservations()
RETURNS INTEGER AS $$
DECLARE
    v_released_count INTEGER;
BEGIN
    UPDATE "InventoryReservation"
    SET 
        "status" = 'EXPIRED',
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE "status" = 'ACTIVE'
    AND "expiresAt" < CURRENT_TIMESTAMP;
    
    GET DIAGNOSTICS v_released_count = ROW_COUNT;
    
    -- Log if any were released
    IF v_released_count > 0 THEN
        INSERT INTO "AuditLog" ("action", "entityType", "metadata", "createdAt")
        VALUES (
            'reservations_auto_released',
            'InventoryReservation',
            jsonb_build_object('releasedCount', v_released_count),
            CURRENT_TIMESTAMP
        );
    END IF;
    
    RETURN v_released_count;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION release_expired_reservations IS 'Auto-release expired inventory reservations (run as scheduled job)';

-- =====================================================
-- Additional validation functions
-- =====================================================

-- Function to validate all financial totals
CREATE OR REPLACE FUNCTION validate_financial_totals()
RETURNS TABLE (
    "entityType" TEXT,
    "entityId" TEXT,
    "issue" TEXT,
    "expected" DECIMAL,
    "actual" DECIMAL
) AS $$
BEGIN
    -- Check Sale totals
    RETURN QUERY
    SELECT 
        'Sale'::TEXT,
        "id",
        'Total amount mismatch'::TEXT,
        ("subtotal" + "taxAmount" - "discountAmount" + COALESCE("roundOff", 0)),
        "totalAmount"
    FROM "Sale"
    WHERE ABS("totalAmount" - ("subtotal" + "taxAmount" - "discountAmount" + COALESCE("roundOff", 0))) > 0.01;
    
    -- Check Sale balance
    RETURN QUERY
    SELECT 
        'Sale'::TEXT,
        "id",
        'Balance mismatch'::TEXT,
        ("totalAmount" - "amountPaid"),
        "balance"
    FROM "Sale"
    WHERE ABS("balance" - ("totalAmount" - "amountPaid")) > 0.01;
    
    -- Check PurchaseOrder totals
    RETURN QUERY
    SELECT 
        'PurchaseOrder'::TEXT,
        "id",
        'Total amount mismatch'::TEXT,
        ("subtotal" + "taxAmount" - COALESCE("discountAmount", 0)),
        "totalAmount"
    FROM "PurchaseOrder"
    WHERE ABS("totalAmount" - ("subtotal" + "taxAmount" - COALESCE("discountAmount", 0))) > 0.01;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION validate_financial_totals IS 'Validate financial totals across all entities';

-- =====================================================
-- Verification Queries
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE 'Verifying remaining constraints...';
    
    IF EXISTS (
        SELECT 1 FROM information_schema.constraint_column_usage 
        WHERE constraint_name = 'Sale_gst_exclusivity'
    ) THEN
        RAISE NOTICE '✓ GST exclusivity constraint added';
    END IF;
    
    IF EXISTS (
        SELECT 1 FROM information_schema.constraint_column_usage 
        WHERE constraint_name = 'Sale_balance_calculation'
    ) THEN
        RAISE NOTICE '✓ Sale balance calculation constraint added';
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'gst_ledger_immutability') THEN
        RAISE NOTICE '✓ GSTLedgerEntry immutability trigger created';
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'patient_balance_verification') THEN
        RAISE NOTICE '✓ Patient balance verification trigger created';
    END IF;
    
    RAISE NOTICE 'Migration 008 completed successfully!';
END $$;

-- =====================================================
-- Usage Examples
-- =====================================================

-- Example 1: Validate all financial totals
-- SELECT * FROM validate_financial_totals();

-- Example 2: Release expired reservations
-- SELECT release_expired_reservations();

-- Example 3: Check for GST exclusivity violations
-- SELECT * FROM "Sale" 
-- WHERE ("igst" > 0 AND ("cgst" > 0 OR "sgst" > 0));

-- Example 4: Check for balance mismatches
-- SELECT * FROM "Sale" 
-- WHERE ABS("balance" - ("totalAmount" - "amountPaid")) > 0.01;

-- =====================================================
-- Rollback Instructions
-- =====================================================

/*
-- To rollback this migration:

-- Drop functions
DROP FUNCTION IF EXISTS validate_financial_totals();
DROP FUNCTION IF EXISTS release_expired_reservations();
DROP FUNCTION IF EXISTS verify_patient_balance();
DROP FUNCTION IF EXISTS prevent_gst_ledger_modification();

-- Drop triggers
DROP TRIGGER IF EXISTS patient_balance_verification ON "Patient";
DROP TRIGGER IF EXISTS gst_ledger_immutability ON "GSTLedgerEntry";

-- Drop constraints (Sale)
ALTER TABLE "Sale" DROP CONSTRAINT IF EXISTS "Sale_gst_exclusivity";
ALTER TABLE "Sale" DROP CONSTRAINT IF EXISTS "Sale_amountPaid_not_exceed_total";
ALTER TABLE "Sale" DROP CONSTRAINT IF EXISTS "Sale_balance_calculation";
ALTER TABLE "Sale" DROP CONSTRAINT IF EXISTS "Sale_saleDate_not_future";

-- Drop constraints (other tables)
ALTER TABLE "PurchaseOrder" DROP CONSTRAINT IF EXISTS "PurchaseOrder_gst_exclusivity";
ALTER TABLE "PurchaseOrder" DROP CONSTRAINT IF EXISTS "PurchaseOrder_orderDate_not_future";
ALTER TABLE "CreditNote" DROP CONSTRAINT IF EXISTS "CreditNote_balance_not_exceed_amount";
ALTER TABLE "CreditNote" DROP CONSTRAINT IF EXISTS "CreditNote_balance_non_negative";
ALTER TABLE "CreditNote" DROP CONSTRAINT IF EXISTS "CreditNote_amount_positive";
ALTER TABLE "StockMovement" DROP CONSTRAINT IF EXISTS "StockMovement_batch_required";
ALTER TABLE "StockMovement" DROP CONSTRAINT IF EXISTS "StockMovement_transfer_batches";
ALTER TABLE "Prescription" DROP CONSTRAINT IF EXISTS "Prescription_expiryDate_after_prescriptionDate";
ALTER TABLE "InventoryBatch" DROP CONSTRAINT IF EXISTS "InventoryBatch_manufactureDate_before_expiry";
ALTER TABLE "InventoryReservation" DROP CONSTRAINT IF EXISTS "InventoryReservation_expiresAt_after_createdAt";

-- Drop columns
ALTER TABLE "InventoryReservation" DROP COLUMN IF EXISTS "expiresAt";
ALTER TABLE "SupplierReturnItem" DROP COLUMN IF EXISTS "batchId";
*/
