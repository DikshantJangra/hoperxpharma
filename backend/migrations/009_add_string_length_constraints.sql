-- =====================================================
-- Migration: 009_add_string_length_constraints.sql
-- Phase: 9.2 (Data Quality & Cleanup - String Field Validation)
-- Tasks: T9.2.1, T9.2.6, T9.2.7
-- Description: Add length constraints to string fields and standardize formats
-- =====================================================

-- Prerequisites:
-- 1. Backup database before running
-- 2. Test on staging environment first
-- 3. Review existing data for length violations

-- =====================================================
-- T9.2.1: Add length constraints to all string fields
-- =====================================================

-- User table
ALTER TABLE "User" 
ADD CONSTRAINT IF NOT EXISTS "User_firstName_length" 
CHECK (LENGTH("firstName") <= 100);

ALTER TABLE "User" 
ADD CONSTRAINT IF NOT EXISTS "User_lastName_length" 
CHECK (LENGTH("lastName") <= 100);

ALTER TABLE "User" 
ADD CONSTRAINT IF NOT EXISTS "User_phoneNumber_length" 
CHECK (LENGTH("phoneNumber") BETWEEN 10 AND 15);

-- Patient table
ALTER TABLE "Patient" 
ADD CONSTRAINT IF NOT EXISTS "Patient_firstName_length" 
CHECK (LENGTH("firstName") <= 100);

ALTER TABLE "Patient" 
ADD CONSTRAINT IF NOT EXISTS "Patient_lastName_length" 
CHECK (LENGTH("lastName") <= 100);

ALTER TABLE "Patient" 
ADD CONSTRAINT IF NOT EXISTS "Patient_phoneNumber_length" 
CHECK (LENGTH("phoneNumber") BETWEEN 10 AND 15);

ALTER TABLE "Patient" 
ADD CONSTRAINT IF NOT EXISTS "Patient_address_length" 
CHECK ("address" IS NULL OR LENGTH("address") <= 500);

ALTER TABLE "Patient" 
ADD CONSTRAINT IF NOT EXISTS "Patient_city_length" 
CHECK ("city" IS NULL OR LENGTH("city") <= 100);

ALTER TABLE "Patient" 
ADD CONSTRAINT IF NOT EXISTS "Patient_state_length" 
CHECK ("state" IS NULL OR LENGTH("state") <= 100);

ALTER TABLE "Patient" 
ADD CONSTRAINT IF NOT EXISTS "Patient_pincode_length" 
CHECK ("pincode" IS NULL OR LENGTH("pincode") BETWEEN 5 AND 10);

-- Store table
ALTER TABLE "Store" 
ADD CONSTRAINT IF NOT EXISTS "Store_name_length" 
CHECK (LENGTH("name") <= 200);

ALTER TABLE "Store" 
ADD CONSTRAINT IF NOT EXISTS "Store_displayName_length" 
CHECK (LENGTH("displayName") <= 200);

ALTER TABLE "Store" 
ADD CONSTRAINT IF NOT EXISTS "Store_address_length" 
CHECK (LENGTH("address") <= 500);

ALTER TABLE "Store" 
ADD CONSTRAINT IF NOT EXISTS "Store_city_length" 
CHECK (LENGTH("city") <= 100);

ALTER TABLE "Store" 
ADD CONSTRAINT IF NOT EXISTS "Store_state_length" 
CHECK (LENGTH("state") <= 100);

ALTER TABLE "Store" 
ADD CONSTRAINT IF NOT EXISTS "Store_pincode_length" 
CHECK (LENGTH("pincode") BETWEEN 5 AND 10);

ALTER TABLE "Store" 
ADD CONSTRAINT IF NOT EXISTS "Store_phoneNumber_length" 
CHECK (LENGTH("phoneNumber") BETWEEN 10 AND 15);

ALTER TABLE "Store" 
ADD CONSTRAINT IF NOT EXISTS "Store_gstin_length" 
CHECK ("gstin" IS NULL OR LENGTH("gstin") = 15);

ALTER TABLE "Store" 
ADD CONSTRAINT IF NOT EXISTS "Store_licenseNumber_length" 
CHECK ("licenseNumber" IS NULL OR LENGTH("licenseNumber") <= 50);

-- Drug table
ALTER TABLE "Drug" 
ADD CONSTRAINT IF NOT EXISTS "Drug_name_length" 
CHECK (LENGTH("name") <= 500);

ALTER TABLE "Drug" 
ADD CONSTRAINT IF NOT EXISTS "Drug_manufacturer_length" 
CHECK ("manufacturer" IS NULL OR LENGTH("manufacturer") <= 200);

ALTER TABLE "Drug" 
ADD CONSTRAINT IF NOT EXISTS "Drug_composition_length" 
CHECK ("composition" IS NULL OR LENGTH("composition") <= 1000);

ALTER TABLE "Drug" 
ADD CONSTRAINT IF NOT EXISTS "Drug_strength_length" 
CHECK ("strength" IS NULL OR LENGTH("strength") <= 100);

ALTER TABLE "Drug" 
ADD CONSTRAINT IF NOT EXISTS "Drug_packSize_length" 
CHECK ("packSize" IS NULL OR LENGTH("packSize") <= 100);

-- Supplier table
ALTER TABLE "Supplier" 
ADD CONSTRAINT IF NOT EXISTS "Supplier_name_length" 
CHECK (LENGTH("name") <= 200);

ALTER TABLE "Supplier" 
ADD CONSTRAINT IF NOT EXISTS "Supplier_contactPerson_length" 
CHECK ("contactPerson" IS NULL OR LENGTH("contactPerson") <= 100);

ALTER TABLE "Supplier" 
ADD CONSTRAINT IF NOT EXISTS "Supplier_phoneNumber_length" 
CHECK (LENGTH("phoneNumber") BETWEEN 10 AND 15);

ALTER TABLE "Supplier" 
ADD CONSTRAINT IF NOT EXISTS "Supplier_address_length" 
CHECK ("address" IS NULL OR LENGTH("address") <= 500);

ALTER TABLE "Supplier" 
ADD CONSTRAINT IF NOT EXISTS "Supplier_gstin_length" 
CHECK ("gstin" IS NULL OR LENGTH("gstin") = 15);

-- Prescriber table
ALTER TABLE "Prescriber" 
ADD CONSTRAINT IF NOT EXISTS "Prescriber_name_length" 
CHECK (LENGTH("name") <= 200);

ALTER TABLE "Prescriber" 
ADD CONSTRAINT IF NOT EXISTS "Prescriber_licenseNumber_length" 
CHECK (LENGTH("licenseNumber") <= 50);

ALTER TABLE "Prescriber" 
ADD CONSTRAINT IF NOT EXISTS "Prescriber_phoneNumber_length" 
CHECK ("phoneNumber" IS NULL OR LENGTH("phoneNumber") BETWEEN 10 AND 15);

ALTER TABLE "Prescriber" 
ADD CONSTRAINT IF NOT EXISTS "Prescriber_address_length" 
CHECK ("address" IS NULL OR LENGTH("address") <= 500);

-- Sale table
ALTER TABLE "Sale" 
ADD CONSTRAINT IF NOT EXISTS "Sale_invoiceNumber_length" 
CHECK (LENGTH("invoiceNumber") <= 50);

ALTER TABLE "Sale" 
ADD CONSTRAINT IF NOT EXISTS "Sale_notes_length" 
CHECK ("notes" IS NULL OR LENGTH("notes") <= 2000);

-- PurchaseOrder table
ALTER TABLE "PurchaseOrder" 
ADD CONSTRAINT IF NOT EXISTS "PurchaseOrder_poNumber_length" 
CHECK (LENGTH("poNumber") <= 50);

ALTER TABLE "PurchaseOrder" 
ADD CONSTRAINT IF NOT EXISTS "PurchaseOrder_notes_length" 
CHECK ("notes" IS NULL OR LENGTH("notes") <= 2000);

-- InventoryBatch table
ALTER TABLE "InventoryBatch" 
ADD CONSTRAINT IF NOT EXISTS "InventoryBatch_batchNumber_length" 
CHECK (LENGTH("batchNumber") <= 100);

-- Prescription table
ALTER TABLE "Prescription" 
ADD CONSTRAINT IF NOT EXISTS "Prescription_prescriptionNumber_length" 
CHECK ("prescriptionNumber" IS NULL OR LENGTH("prescriptionNumber") <= 50);

ALTER TABLE "Prescription" 
ADD CONSTRAINT IF NOT EXISTS "Prescription_diagnosis_length" 
CHECK ("diagnosis" IS NULL OR LENGTH("diagnosis") <= 1000);

ALTER TABLE "Prescription" 
ADD CONSTRAINT IF NOT EXISTS "Prescription_notes_length" 
CHECK ("notes" IS NULL OR LENGTH("notes") <= 2000);

-- =====================================================
-- T9.2.6: Standardize phone number format (E.164)
-- =====================================================

-- Function to validate E.164 phone format
CREATE OR REPLACE FUNCTION is_valid_e164_phone(phone TEXT)
RETURNS BOOLEAN AS $$
BEGIN
    -- E.164 format: +[country code][number]
    -- For India: +91XXXXXXXXXX (10 digits after +91)
    RETURN phone ~ '^\+[1-9]\d{1,14}$';
END;
$$ LANGUAGE plpgsql IMMUTABLE;

COMMENT ON FUNCTION is_valid_e164_phone IS 'Validate phone number in E.164 format';

-- Function to convert Indian phone to E.164
CREATE OR REPLACE FUNCTION normalize_indian_phone(phone TEXT)
RETURNS TEXT AS $$
BEGIN
    IF phone IS NULL THEN
        RETURN NULL;
    END IF;
    
    -- Remove all non-digit characters
    phone := REGEXP_REPLACE(phone, '[^0-9]', '', 'g');
    
    -- If starts with 91, add +
    IF phone ~ '^91\d{10}$' THEN
        RETURN '+' || phone;
    END IF;
    
    -- If 10 digits, add +91
    IF phone ~ '^\d{10}$' THEN
        RETURN '+91' || phone;
    END IF;
    
    -- If already has +, return as is
    IF phone ~ '^\+' THEN
        RETURN phone;
    END IF;
    
    -- Otherwise return original
    RETURN phone;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

COMMENT ON FUNCTION normalize_indian_phone IS 'Normalize Indian phone number to E.164 format';

-- =====================================================
-- T9.2.7: Trim whitespace from all string inputs
-- =====================================================

-- Function to trim whitespace from text fields
CREATE OR REPLACE FUNCTION trim_whitespace()
RETURNS TRIGGER AS $$
BEGIN
    -- Trim all text fields in NEW record
    IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
        -- Use dynamic SQL to trim all text columns
        DECLARE
            col RECORD;
        BEGIN
            FOR col IN 
                SELECT column_name
                FROM information_schema.columns
                WHERE table_name = TG_TABLE_NAME
                AND data_type IN ('text', 'character varying')
            LOOP
                EXECUTE format('
                    SELECT CASE 
                        WHEN $1.%I IS NOT NULL 
                        THEN TRIM($1.%I) 
                        ELSE NULL 
                    END',
                    col.column_name,
                    col.column_name
                ) INTO NEW USING NEW;
            END LOOP;
        END;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION trim_whitespace IS 'Automatically trim whitespace from text fields';

-- Note: Triggers for trimming can be added per table as needed
-- Example:
-- CREATE TRIGGER trim_patient_whitespace
-- BEFORE INSERT OR UPDATE ON "Patient"
-- FOR EACH ROW
-- EXECUTE FUNCTION trim_whitespace();

-- =====================================================
-- Create view for data quality issues
-- =====================================================

CREATE OR REPLACE VIEW data_quality_issues AS
-- Long strings that might need review
SELECT 
    'Patient' AS table_name,
    "id" AS record_id,
    'firstName too long' AS issue,
    LENGTH("firstName") AS current_length,
    100 AS max_length
FROM "Patient"
WHERE LENGTH("firstName") > 100

UNION ALL

SELECT 
    'Patient',
    "id",
    'lastName too long',
    LENGTH("lastName"),
    100
FROM "Patient"
WHERE LENGTH("lastName") > 100

UNION ALL

SELECT 
    'Patient',
    "id",
    'address too long',
    LENGTH("address"),
    500
FROM "Patient"
WHERE LENGTH("address") > 500

UNION ALL

-- Phone numbers not in E.164 format
SELECT 
    'Patient',
    "id",
    'phone not E.164 format',
    LENGTH("phoneNumber"),
    NULL
FROM "Patient"
WHERE "phoneNumber" IS NOT NULL
AND NOT is_valid_e164_phone("phoneNumber")

UNION ALL

SELECT 
    'User',
    "id",
    'phone not E.164 format',
    LENGTH("phoneNumber"),
    NULL
FROM "User"
WHERE "phoneNumber" IS NOT NULL
AND NOT is_valid_e164_phone("phoneNumber")

UNION ALL

-- Strings with leading/trailing whitespace
SELECT 
    'Patient',
    "id",
    'firstName has whitespace',
    LENGTH("firstName"),
    NULL
FROM "Patient"
WHERE "firstName" != TRIM("firstName")

UNION ALL

SELECT 
    'Patient',
    "id",
    'lastName has whitespace',
    LENGTH("lastName"),
    NULL
FROM "Patient"
WHERE "lastName" != TRIM("lastName")

ORDER BY table_name, issue;

COMMENT ON VIEW data_quality_issues IS 'Identify data quality issues in string fields';

-- =====================================================
-- Verification
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE 'String length constraints added successfully!';
    RAISE NOTICE '';
    RAISE NOTICE 'Check for data quality issues:';
    RAISE NOTICE 'SELECT * FROM data_quality_issues;';
    RAISE NOTICE '';
    RAISE NOTICE 'Normalize phone numbers:';
    RAISE NOTICE 'SELECT normalize_indian_phone(''9876543210'');';
END $$;

-- =====================================================
-- Usage Examples
-- =====================================================

-- Example 1: Check for data quality issues
-- SELECT * FROM data_quality_issues LIMIT 100;

-- Example 2: Normalize phone numbers
-- UPDATE "Patient" SET "phoneNumber" = normalize_indian_phone("phoneNumber");
-- UPDATE "User" SET "phoneNumber" = normalize_indian_phone("phoneNumber");

-- Example 3: Trim whitespace from existing data
-- UPDATE "Patient" SET "firstName" = TRIM("firstName"), "lastName" = TRIM("lastName");
-- UPDATE "User" SET "firstName" = TRIM("firstName"), "lastName" = TRIM("lastName");

-- =====================================================
-- Rollback Instructions
-- =====================================================

/*
-- To rollback this migration:

-- Drop view
DROP VIEW IF EXISTS data_quality_issues;

-- Drop functions
DROP FUNCTION IF EXISTS trim_whitespace();
DROP FUNCTION IF EXISTS normalize_indian_phone(TEXT);
DROP FUNCTION IF EXISTS is_valid_e164_phone(TEXT);

-- Drop constraints (User)
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_firstName_length";
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_lastName_length";
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_phoneNumber_length";

-- Drop constraints (Patient)
ALTER TABLE "Patient" DROP CONSTRAINT IF EXISTS "Patient_firstName_length";
ALTER TABLE "Patient" DROP CONSTRAINT IF EXISTS "Patient_lastName_length";
ALTER TABLE "Patient" DROP CONSTRAINT IF EXISTS "Patient_phoneNumber_length";
ALTER TABLE "Patient" DROP CONSTRAINT IF EXISTS "Patient_address_length";
ALTER TABLE "Patient" DROP CONSTRAINT IF EXISTS "Patient_city_length";
ALTER TABLE "Patient" DROP CONSTRAINT IF EXISTS "Patient_state_length";
ALTER TABLE "Patient" DROP CONSTRAINT IF EXISTS "Patient_pincode_length";

-- ... (continue for all tables)
*/
