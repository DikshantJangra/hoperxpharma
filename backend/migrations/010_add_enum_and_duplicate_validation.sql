-- =====================================================
-- Migration: 010_add_enum_and_duplicate_validation.sql
-- Phase: 6.5, 6.6 (Business Logic Integrity - Enum & Duplicate Prevention)
-- Tasks: T6.5.1-T6.5.5, T6.6.1-T6.6.5
-- Description: Add enum validation and duplicate prevention
-- =====================================================

-- Prerequisites:
-- 1. Backup database before running
-- 2. Test on staging environment first
-- 3. Review existing data for violations

-- =====================================================
-- T6.5.1: Sale.paymentStatus validation
-- =====================================================

-- Function to validate payment status against amounts
CREATE OR REPLACE FUNCTION validate_sale_payment_status()
RETURNS TRIGGER AS $$
BEGIN
    -- PAID: amountPaid should equal totalAmount
    IF NEW."paymentStatus" = 'PAID' AND NEW."amountPaid" < NEW."totalAmount" THEN
        RAISE EXCEPTION 'Payment status is PAID but amountPaid (%) < totalAmount (%)', 
            NEW."amountPaid", NEW."totalAmount";
    END IF;
    
    -- PENDING: amountPaid should be 0
    IF NEW."paymentStatus" = 'PENDING' AND NEW."amountPaid" > 0 THEN
        RAISE EXCEPTION 'Payment status is PENDING but amountPaid (%) > 0', NEW."amountPaid";
    END IF;
    
    -- PARTIAL: amountPaid should be between 0 and totalAmount
    IF NEW."paymentStatus" = 'PARTIAL' THEN
        IF NEW."amountPaid" <= 0 OR NEW."amountPaid" >= NEW."totalAmount" THEN
            RAISE EXCEPTION 'Payment status is PARTIAL but amountPaid (%) is not between 0 and totalAmount (%)', 
                NEW."amountPaid", NEW."totalAmount";
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER validate_sale_payment_status_trigger
BEFORE INSERT OR UPDATE ON "Sale"
FOR EACH ROW
EXECUTE FUNCTION validate_sale_payment_status();

COMMENT ON FUNCTION validate_sale_payment_status IS 'Validate Sale.paymentStatus against amountPaid and totalAmount';

-- =====================================================
-- T6.5.2-T6.5.4: Status state machine validation
-- =====================================================

-- Function to validate status transitions
CREATE OR REPLACE FUNCTION validate_status_transition(
    p_table_name TEXT,
    p_old_status TEXT,
    p_new_status TEXT
) RETURNS BOOLEAN AS $$
BEGIN
    -- PurchaseOrder status transitions
    IF p_table_name = 'PurchaseOrder' THEN
        -- DRAFT -> PENDING, CANCELLED
        IF p_old_status = 'DRAFT' AND p_new_status NOT IN ('PENDING', 'CANCELLED') THEN
            RETURN FALSE;
        END IF;
        
        -- PENDING -> APPROVED, REJECTED, CANCELLED
        IF p_old_status = 'PENDING' AND p_new_status NOT IN ('APPROVED', 'REJECTED', 'CANCELLED') THEN
            RETURN FALSE;
        END IF;
        
        -- APPROVED -> RECEIVED, CANCELLED
        IF p_old_status = 'APPROVED' AND p_new_status NOT IN ('RECEIVED', 'CANCELLED') THEN
            RETURN FALSE;
        END IF;
        
        -- RECEIVED, REJECTED, CANCELLED are terminal states
        IF p_old_status IN ('RECEIVED', 'REJECTED', 'CANCELLED') THEN
            RETURN FALSE;
        END IF;
    END IF;
    
    -- GRN status transitions
    IF p_table_name = 'GRN' THEN
        -- PENDING -> RECEIVED, REJECTED
        IF p_old_status = 'PENDING' AND p_new_status NOT IN ('RECEIVED', 'REJECTED') THEN
            RETURN FALSE;
        END IF;
        
        -- RECEIVED, REJECTED are terminal states
        IF p_old_status IN ('RECEIVED', 'REJECTED') THEN
            RETURN FALSE;
        END IF;
    END IF;
    
    -- Prescription status transitions
    IF p_table_name = 'Prescription' THEN
        -- PENDING -> DISPENSED, CANCELLED
        IF p_old_status = 'PENDING' AND p_new_status NOT IN ('DISPENSED', 'CANCELLED') THEN
            RETURN FALSE;
        END IF;
        
        -- DISPENSED, CANCELLED are terminal states
        IF p_old_status IN ('DISPENSED', 'CANCELLED') THEN
            RETURN FALSE;
        END IF;
    END IF;
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

COMMENT ON FUNCTION validate_status_transition IS 'Validate status transitions for various entities';

-- Trigger for PurchaseOrder
CREATE OR REPLACE FUNCTION validate_purchase_order_status()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND OLD."status" IS DISTINCT FROM NEW."status" THEN
        IF NOT validate_status_transition('PurchaseOrder', OLD."status", NEW."status") THEN
            RAISE EXCEPTION 'Invalid PurchaseOrder status transition from % to %', 
                OLD."status", NEW."status";
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'PurchaseOrder') THEN
        DROP TRIGGER IF EXISTS validate_purchase_order_status_trigger ON "PurchaseOrder";
        CREATE TRIGGER validate_purchase_order_status_trigger
        BEFORE UPDATE ON "PurchaseOrder"
        FOR EACH ROW
        EXECUTE FUNCTION validate_purchase_order_status();
    END IF;
END $$;

-- Trigger for GRN
CREATE OR REPLACE FUNCTION validate_grn_status()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND OLD."status" IS DISTINCT FROM NEW."status" THEN
        IF NOT validate_status_transition('GRN', OLD."status", NEW."status") THEN
            RAISE EXCEPTION 'Invalid GRN status transition from % to %', 
                OLD."status", NEW."status";
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'GRN') THEN
        DROP TRIGGER IF EXISTS validate_grn_status_trigger ON "GRN";
        CREATE TRIGGER validate_grn_status_trigger
        BEFORE UPDATE ON "GRN"
        FOR EACH ROW
        EXECUTE FUNCTION validate_grn_status();
    END IF;
END $$;

-- Trigger for Prescription
CREATE OR REPLACE FUNCTION validate_prescription_status()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND OLD."status" IS DISTINCT FROM NEW."status" THEN
        IF NOT validate_status_transition('Prescription', OLD."status", NEW."status") THEN
            RAISE EXCEPTION 'Invalid Prescription status transition from % to %', 
                OLD."status", NEW."status";
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS validate_prescription_status_trigger ON "Prescription";
CREATE TRIGGER validate_prescription_status_trigger
BEFORE UPDATE ON "Prescription"
FOR EACH ROW
EXECUTE FUNCTION validate_prescription_status();

-- =====================================================
-- T6.6.1: Patient duplicate prevention
-- =====================================================

-- Create unique index for phone within store
CREATE UNIQUE INDEX IF NOT EXISTS "Patient_storeId_phoneNumber_unique" 
ON "Patient"("storeId", "phoneNumber") 
WHERE "phoneNumber" IS NOT NULL;

-- Create unique index for email within store
CREATE UNIQUE INDEX IF NOT EXISTS "Patient_storeId_email_unique" 
ON "Patient"("storeId", "email") 
WHERE "email" IS NOT NULL;

COMMENT ON INDEX "Patient_storeId_phoneNumber_unique" IS 'Prevent duplicate phone numbers within same store';
COMMENT ON INDEX "Patient_storeId_email_unique" IS 'Prevent duplicate emails within same store';

-- =====================================================
-- T6.6.2: Supplier duplicate GSTIN prevention
-- =====================================================

-- Create unique index for GSTIN
CREATE UNIQUE INDEX IF NOT EXISTS "Supplier_gstin_unique" 
ON "Supplier"("gstin") 
WHERE "gstin" IS NOT NULL;

COMMENT ON INDEX "Supplier_gstin_unique" IS 'Prevent duplicate GSTIN across suppliers';

-- =====================================================
-- T6.6.3: Drug duplicate prevention
-- =====================================================

-- Create unique index for drug combination
CREATE UNIQUE INDEX IF NOT EXISTS "Drug_name_manufacturer_strength_unique" 
ON "Drug"("name", "manufacturer", "strength") 
WHERE "manufacturer" IS NOT NULL AND "strength" IS NOT NULL;

COMMENT ON INDEX "Drug_name_manufacturer_strength_unique" IS 'Prevent duplicate drugs with same name, manufacturer, and strength';

-- =====================================================
-- T6.6.4: Prescriber duplicate registration number
-- =====================================================

-- Create unique index for license number
CREATE UNIQUE INDEX IF NOT EXISTS "Prescriber_licenseNumber_unique" 
ON "Prescriber"("licenseNumber");

COMMENT ON INDEX "Prescriber_licenseNumber_unique" IS 'Prevent duplicate prescriber license numbers';

-- =====================================================
-- T6.6.5: Deduplication scripts
-- =====================================================

-- Function to find duplicate patients
CREATE OR REPLACE FUNCTION find_duplicate_patients()
RETURNS TABLE (
    "storeId" TEXT,
    "phoneNumber" TEXT,
    "count" BIGINT,
    "patientIds" TEXT[]
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        p."storeId",
        p."phoneNumber",
        COUNT(*)::BIGINT,
        ARRAY_AGG(p."id")
    FROM "Patient" p
    WHERE p."phoneNumber" IS NOT NULL
    GROUP BY p."storeId", p."phoneNumber"
    HAVING COUNT(*) > 1
    ORDER BY COUNT(*) DESC;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION find_duplicate_patients IS 'Find patients with duplicate phone numbers in same store';

-- Function to find duplicate suppliers
CREATE OR REPLACE FUNCTION find_duplicate_suppliers()
RETURNS TABLE (
    "gstin" TEXT,
    "count" BIGINT,
    "supplierIds" TEXT[]
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        s."gstin",
        COUNT(*)::BIGINT,
        ARRAY_AGG(s."id")
    FROM "Supplier" s
    WHERE s."gstin" IS NOT NULL
    GROUP BY s."gstin"
    HAVING COUNT(*) > 1
    ORDER BY COUNT(*) DESC;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION find_duplicate_suppliers IS 'Find suppliers with duplicate GSTIN';

-- Function to find duplicate drugs
CREATE OR REPLACE FUNCTION find_duplicate_drugs()
RETURNS TABLE (
    "name" TEXT,
    "manufacturer" TEXT,
    "strength" TEXT,
    "count" BIGINT,
    "drugIds" TEXT[]
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        d."name",
        d."manufacturer",
        d."strength",
        COUNT(*)::BIGINT,
        ARRAY_AGG(d."id")
    FROM "Drug" d
    WHERE d."manufacturer" IS NOT NULL 
    AND d."strength" IS NOT NULL
    GROUP BY d."name", d."manufacturer", d."strength"
    HAVING COUNT(*) > 1
    ORDER BY COUNT(*) DESC;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION find_duplicate_drugs IS 'Find drugs with duplicate name, manufacturer, and strength';

-- Function to find duplicate prescribers
CREATE OR REPLACE FUNCTION find_duplicate_prescribers()
RETURNS TABLE (
    "licenseNumber" TEXT,
    "count" BIGINT,
    "prescriberIds" TEXT[]
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        p."licenseNumber",
        COUNT(*)::BIGINT,
        ARRAY_AGG(p."id")
    FROM "Prescriber" p
    GROUP BY p."licenseNumber"
    HAVING COUNT(*) > 1
    ORDER BY COUNT(*) DESC;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION find_duplicate_prescribers IS 'Find prescribers with duplicate license numbers';

-- Master function to find all duplicates
CREATE OR REPLACE FUNCTION find_all_duplicates()
RETURNS JSONB AS $$
DECLARE
    v_patients BIGINT;
    v_suppliers BIGINT;
    v_drugs BIGINT;
    v_prescribers BIGINT;
BEGIN
    SELECT COUNT(*) INTO v_patients FROM find_duplicate_patients();
    SELECT COUNT(*) INTO v_suppliers FROM find_duplicate_suppliers();
    SELECT COUNT(*) INTO v_drugs FROM find_duplicate_drugs();
    SELECT COUNT(*) INTO v_prescribers FROM find_duplicate_prescribers();
    
    RETURN jsonb_build_object(
        'duplicates', jsonb_build_object(
            'patients', v_patients,
            'suppliers', v_suppliers,
            'drugs', v_drugs,
            'prescribers', v_prescribers,
            'total', v_patients + v_suppliers + v_drugs + v_prescribers
        )
    );
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION find_all_duplicates IS 'Find all duplicate records across tables';

-- =====================================================
-- Verification
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE 'Enum validation and duplicate prevention added successfully!';
    RAISE NOTICE '';
    RAISE NOTICE 'Check for duplicates:';
    RAISE NOTICE 'SELECT find_all_duplicates();';
    RAISE NOTICE '';
    RAISE NOTICE 'Find specific duplicates:';
    RAISE NOTICE 'SELECT * FROM find_duplicate_patients();';
    RAISE NOTICE 'SELECT * FROM find_duplicate_suppliers();';
    RAISE NOTICE 'SELECT * FROM find_duplicate_drugs();';
    RAISE NOTICE 'SELECT * FROM find_duplicate_prescribers();';
END $$;

-- =====================================================
-- Usage Examples
-- =====================================================

-- Example 1: Find all duplicates
-- SELECT find_all_duplicates();

-- Example 2: Find specific duplicates
-- SELECT * FROM find_duplicate_patients();
-- SELECT * FROM find_duplicate_suppliers();
-- SELECT * FROM find_duplicate_drugs();
-- SELECT * FROM find_duplicate_prescribers();

-- Example 3: Test payment status validation
/*
-- This should fail:
INSERT INTO "Sale" (
    "id", "storeId", "invoiceNumber", "saleDate",
    "subtotal", "taxAmount", "totalAmount", "amountPaid", "balance",
    "paymentStatus", "paymentMethod"
) VALUES (
    'test-sale', 'test-store', 'TEST-001', CURRENT_TIMESTAMP,
    100, 18, 118, 50, 68,
    'PAID', 'CASH'  -- Should fail: status is PAID but amountPaid < totalAmount
);
*/

-- Example 4: Test status transition validation
/*
-- This should fail:
UPDATE "PurchaseOrder"
SET "status" = 'RECEIVED'
WHERE "id" = 'some-id' AND "status" = 'DRAFT';  -- Invalid transition
*/

-- =====================================================
-- Rollback Instructions
-- =====================================================

/*
-- To rollback this migration:

-- Drop functions
DROP FUNCTION IF EXISTS find_all_duplicates();
DROP FUNCTION IF EXISTS find_duplicate_prescribers();
DROP FUNCTION IF EXISTS find_duplicate_drugs();
DROP FUNCTION IF EXISTS find_duplicate_suppliers();
DROP FUNCTION IF EXISTS find_duplicate_patients();
DROP FUNCTION IF EXISTS validate_prescription_status();
DROP FUNCTION IF EXISTS validate_grn_status();
DROP FUNCTION IF EXISTS validate_purchase_order_status();
DROP FUNCTION IF EXISTS validate_status_transition(TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS validate_sale_payment_status();

-- Drop triggers
DROP TRIGGER IF EXISTS validate_prescription_status_trigger ON "Prescription";
DROP TRIGGER IF EXISTS validate_grn_status_trigger ON "GRN";
DROP TRIGGER IF EXISTS validate_purchase_order_status_trigger ON "PurchaseOrder";
DROP TRIGGER IF EXISTS validate_sale_payment_status_trigger ON "Sale";

-- Drop indexes
DROP INDEX IF EXISTS "Prescriber_licenseNumber_unique";
DROP INDEX IF EXISTS "Drug_name_manufacturer_strength_unique";
DROP INDEX IF EXISTS "Supplier_gstin_unique";
DROP INDEX IF EXISTS "Patient_storeId_email_unique";
DROP INDEX IF EXISTS "Patient_storeId_phoneNumber_unique";
*/
