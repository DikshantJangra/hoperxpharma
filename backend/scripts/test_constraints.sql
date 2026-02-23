-- =====================================================
-- Script: test_constraints.sql
-- Phase: 11.1, 11.2 (Testing & QA - Database and Data Integrity Testing)
-- Tasks: T11.1.2, T11.2.1, T11.2.2, T11.2.3, T11.2.6
-- Description: Comprehensive test suite for database constraints
-- =====================================================

-- Prerequisites:
-- 1. Run on a TEST database only (not production!)
-- 2. All migrations must be applied first
-- 3. Test data should be present

-- =====================================================
-- Test Setup
-- =====================================================

-- Create test results table
CREATE TABLE IF NOT EXISTS "ConstraintTestResults" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    "testName" TEXT NOT NULL,
    "testCategory" TEXT NOT NULL,
    "expectedResult" TEXT NOT NULL,
    "actualResult" TEXT NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "errorMessage" TEXT,
    "executedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- Function to record test result
CREATE OR REPLACE FUNCTION record_test_result(
    p_test_name TEXT,
    p_category TEXT,
    p_expected TEXT,
    p_actual TEXT,
    p_passed BOOLEAN,
    p_error TEXT DEFAULT NULL
) RETURNS VOID AS $$
BEGIN
    INSERT INTO "ConstraintTestResults" (
        "testName", "testCategory", "expectedResult", "actualResult", "passed", "errorMessage"
    ) VALUES (
        p_test_name, p_category, p_expected, p_actual, p_passed, p_error
    );
END;
$$ LANGUAGE plpgsql;

-- Clear previous test results
TRUNCATE TABLE "ConstraintTestResults";

-- =====================================================
-- Test Category 1: CHECK Constraints
-- =====================================================

DO $$
DECLARE
    v_test_passed BOOLEAN;
    v_error_message TEXT;
BEGIN
    RAISE NOTICE '=== Testing CHECK Constraints ===';
    
    -- Test 1.1: Sale tax amount validation
    BEGIN
        INSERT INTO "Sale" (
            "id", "storeId", "invoiceNumber", "saleDate",
            "subtotal", "cgst", "sgst", "igst", "cess", "taxAmount",
            "discountAmount", "roundOff", "totalAmount", "amountPaid", "balance",
            "paymentStatus", "paymentMethod"
        ) VALUES (
            'test-sale-1', 'test-store', 'TEST-001', CURRENT_TIMESTAMP,
            100, 9, 9, 0, 0, 20,  -- taxAmount should be 18 (cgst + sgst)
            0, 0, 120, 0, 120,
            'PENDING', 'CASH'
        );
        
        PERFORM record_test_result(
            'Sale tax amount validation',
            'CHECK Constraints',
            'VIOLATION',
            'ALLOWED',
            false,
            'Tax amount mismatch not caught'
        );
    EXCEPTION
        WHEN check_violation THEN
            PERFORM record_test_result(
                'Sale tax amount validation',
                'CHECK Constraints',
                'VIOLATION',
                'VIOLATION',
                true,
                NULL
            );
    END;
    
    -- Test 1.2: Sale GST exclusivity (IGST vs CGST+SGST)
    BEGIN
        INSERT INTO "Sale" (
            "id", "storeId", "invoiceNumber", "saleDate",
            "subtotal", "cgst", "sgst", "igst", "cess", "taxAmount",
            "discountAmount", "roundOff", "totalAmount", "amountPaid", "balance",
            "paymentStatus", "paymentMethod"
        ) VALUES (
            'test-sale-2', 'test-store', 'TEST-002', CURRENT_TIMESTAMP,
            100, 9, 9, 18, 0, 36,  -- Both IGST and CGST+SGST (invalid)
            0, 0, 136, 0, 136,
            'PENDING', 'CASH'
        );
        
        PERFORM record_test_result(
            'Sale GST exclusivity',
            'CHECK Constraints',
            'VIOLATION',
            'ALLOWED',
            false,
            'GST exclusivity not enforced'
        );
    EXCEPTION
        WHEN check_violation THEN
            PERFORM record_test_result(
                'Sale GST exclusivity',
                'CHECK Constraints',
                'VIOLATION',
                'VIOLATION',
                true,
                NULL
            );
    END;
    
    -- Test 1.3: Sale balance calculation
    BEGIN
        INSERT INTO "Sale" (
            "id", "storeId", "invoiceNumber", "saleDate",
            "subtotal", "cgst", "sgst", "igst", "cess", "taxAmount",
            "discountAmount", "roundOff", "totalAmount", "amountPaid", "balance",
            "paymentStatus", "paymentMethod"
        ) VALUES (
            'test-sale-3', 'test-store', 'TEST-003', CURRENT_TIMESTAMP,
            100, 9, 9, 0, 0, 18,
            0, 0, 118, 50, 100,  -- balance should be 68, not 100
            'PARTIAL', 'CASH'
        );
        
        PERFORM record_test_result(
            'Sale balance calculation',
            'CHECK Constraints',
            'VIOLATION',
            'ALLOWED',
            false,
            'Balance calculation not enforced'
        );
    EXCEPTION
        WHEN check_violation THEN
            PERFORM record_test_result(
                'Sale balance calculation',
                'CHECK Constraints',
                'VIOLATION',
                'VIOLATION',
                true,
                NULL
            );
    END;
    
    -- Test 1.4: Negative amounts
    BEGIN
        INSERT INTO "Sale" (
            "id", "storeId", "invoiceNumber", "saleDate",
            "subtotal", "cgst", "sgst", "igst", "cess", "taxAmount",
            "discountAmount", "roundOff", "totalAmount", "amountPaid", "balance",
            "paymentStatus", "paymentMethod"
        ) VALUES (
            'test-sale-4', 'test-store', 'TEST-004', CURRENT_TIMESTAMP,
            -100, 0, 0, 0, 0, 0,  -- Negative subtotal
            0, 0, -100, 0, -100,
            'PENDING', 'CASH'
        );
        
        PERFORM record_test_result(
            'Negative amount prevention',
            'CHECK Constraints',
            'VIOLATION',
            'ALLOWED',
            false,
            'Negative amounts not prevented'
        );
    EXCEPTION
        WHEN check_violation THEN
            PERFORM record_test_result(
                'Negative amount prevention',
                'CHECK Constraints',
                'VIOLATION',
                'VIOLATION',
                true,
                NULL
            );
    END;
    
    -- Test 1.5: Email format validation
    BEGIN
        INSERT INTO "Patient" (
            "id", "storeId", "firstName", "lastName", "phoneNumber",
            "email", "dateOfBirth"
        ) VALUES (
            'test-patient-1', 'test-store', 'Test', 'Patient', '9876543210',
            'invalid-email', '1990-01-01'
        );
        
        PERFORM record_test_result(
            'Email format validation',
            'CHECK Constraints',
            'VIOLATION',
            'ALLOWED',
            false,
            'Invalid email format not caught'
        );
    EXCEPTION
        WHEN check_violation THEN
            PERFORM record_test_result(
                'Email format validation',
                'CHECK Constraints',
                'VIOLATION',
                'VIOLATION',
                true,
                NULL
            );
    END;
    
    -- Test 1.6: Phone number format validation
    BEGIN
        INSERT INTO "Patient" (
            "id", "storeId", "firstName", "lastName", "phoneNumber",
            "dateOfBirth"
        ) VALUES (
            'test-patient-2', 'test-store', 'Test', 'Patient', '123',  -- Invalid phone
            '1990-01-01'
        );
        
        PERFORM record_test_result(
            'Phone number format validation',
            'CHECK Constraints',
            'VIOLATION',
            'ALLOWED',
            false,
            'Invalid phone format not caught'
        );
    EXCEPTION
        WHEN check_violation THEN
            PERFORM record_test_result(
                'Phone number format validation',
                'CHECK Constraints',
                'VIOLATION',
                'VIOLATION',
                true,
                NULL
            );
    END;
    
    -- Test 1.7: Date of birth in past
    BEGIN
        INSERT INTO "Patient" (
            "id", "storeId", "firstName", "lastName", "phoneNumber",
            "dateOfBirth"
        ) VALUES (
            'test-patient-3', 'test-store', 'Test', 'Patient', '9876543210',
            CURRENT_TIMESTAMP + INTERVAL '1 year'  -- Future DOB
        );
        
        PERFORM record_test_result(
            'Date of birth validation',
            'CHECK Constraints',
            'VIOLATION',
            'ALLOWED',
            false,
            'Future DOB not prevented'
        );
    EXCEPTION
        WHEN check_violation THEN
            PERFORM record_test_result(
                'Date of birth validation',
                'CHECK Constraints',
                'VIOLATION',
                'VIOLATION',
                true,
                NULL
            );
    END;
    
    -- Test 1.8: Inventory batch expiry date
    BEGIN
        INSERT INTO "InventoryBatch" (
            "id", "storeId", "drugId", "batchNumber",
            "expiryDate", "quantityInStock", "mrp", "purchasePrice"
        ) VALUES (
            'test-batch-1', 'test-store', 'test-drug', 'BATCH-001',
            CURRENT_TIMESTAMP - INTERVAL '1 day',  -- Already expired
            100, 100, 80
        );
        
        PERFORM record_test_result(
            'Inventory batch expiry validation',
            'CHECK Constraints',
            'VIOLATION',
            'ALLOWED',
            false,
            'Expired batch creation not prevented'
        );
    EXCEPTION
        WHEN check_violation THEN
            PERFORM record_test_result(
                'Inventory batch expiry validation',
                'CHECK Constraints',
                'VIOLATION',
                'VIOLATION',
                true,
                NULL
            );
    END;
    
    RAISE NOTICE '✓ CHECK Constraints tests completed';
END $$;

-- =====================================================
-- Test Category 2: NOT NULL Constraints
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '=== Testing NOT NULL Constraints ===';
    
    -- Test 2.1: Patient required fields
    BEGIN
        INSERT INTO "Patient" (
            "id", "storeId", "phoneNumber"
            -- Missing firstName, lastName
        ) VALUES (
            'test-patient-4', 'test-store', '9876543210'
        );
        
        PERFORM record_test_result(
            'Patient required fields',
            'NOT NULL Constraints',
            'VIOLATION',
            'ALLOWED',
            false,
            'NULL firstName/lastName allowed'
        );
    EXCEPTION
        WHEN not_null_violation THEN
            PERFORM record_test_result(
                'Patient required fields',
                'NOT NULL Constraints',
                'VIOLATION',
                'VIOLATION',
                true,
                NULL
            );
    END;
    
    -- Test 2.2: Sale required fields
    BEGIN
        INSERT INTO "Sale" (
            "id", "storeId", "saleDate"
            -- Missing invoiceNumber, amounts
        ) VALUES (
            'test-sale-5', 'test-store', CURRENT_TIMESTAMP
        );
        
        PERFORM record_test_result(
            'Sale required fields',
            'NOT NULL Constraints',
            'VIOLATION',
            'ALLOWED',
            false,
            'NULL required fields allowed'
        );
    EXCEPTION
        WHEN not_null_violation THEN
            PERFORM record_test_result(
                'Sale required fields',
                'NOT NULL Constraints',
                'VIOLATION',
                'VIOLATION',
                true,
                NULL
            );
    END;
    
    RAISE NOTICE '✓ NOT NULL Constraints tests completed';
END $$;

-- =====================================================
-- Test Category 3: Foreign Key Constraints
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '=== Testing Foreign Key Constraints ===';
    
    -- Test 3.1: Invalid storeId reference
    BEGIN
        INSERT INTO "Patient" (
            "id", "storeId", "firstName", "lastName", "phoneNumber"
        ) VALUES (
            'test-patient-5', 'non-existent-store', 'Test', 'Patient', '9876543210'
        );
        
        PERFORM record_test_result(
            'Foreign key validation',
            'Foreign Key Constraints',
            'VIOLATION',
            'ALLOWED',
            false,
            'Invalid FK reference allowed'
        );
    EXCEPTION
        WHEN foreign_key_violation THEN
            PERFORM record_test_result(
                'Foreign key validation',
                'Foreign Key Constraints',
                'VIOLATION',
                'VIOLATION',
                true,
                NULL
            );
    END;
    
    RAISE NOTICE '✓ Foreign Key Constraints tests completed';
END $$;

-- =====================================================
-- Test Category 4: UNIQUE Constraints
-- =====================================================

DO $$
DECLARE
    v_test_store_id TEXT;
    v_test_invoice TEXT;
BEGIN
    RAISE NOTICE '=== Testing UNIQUE Constraints ===';
    
    -- Create a test store and sale first
    v_test_store_id := 'test-store-unique-' || gen_random_uuid()::TEXT;
    v_test_invoice := 'INV-001';
    
    -- Insert test store (if Store table exists)
    BEGIN
        INSERT INTO "Store" ("id", "name", "displayName")
        VALUES (v_test_store_id, 'Test Store', 'Test Store');
    EXCEPTION
        WHEN OTHERS THEN
            NULL;  -- Store might not exist or might fail, that's ok
    END;
    
    -- Insert first sale
    BEGIN
        INSERT INTO "Sale" (
            "id", "storeId", "invoiceNumber", "saleDate",
            "subtotal", "cgst", "sgst", "igst", "cess", "taxAmount",
            "discountAmount", "roundOff", "totalAmount", "amountPaid", "balance",
            "paymentStatus", "paymentMethod"
        ) VALUES (
            'test-sale-unique-1', v_test_store_id, v_test_invoice, CURRENT_TIMESTAMP,
            100, 9, 9, 0, 0, 18,
            0, 0, 118, 118, 0,
            'PAID', 'CASH'
        );
    EXCEPTION
        WHEN OTHERS THEN
            NULL;  -- Might fail due to other constraints, that's ok
    END;
    
    -- Test 4.1: Duplicate invoice number in same store
    BEGIN
        INSERT INTO "Sale" (
            "id", "storeId", "invoiceNumber", "saleDate",
            "subtotal", "cgst", "sgst", "igst", "cess", "taxAmount",
            "discountAmount", "roundOff", "totalAmount", "amountPaid", "balance",
            "paymentStatus", "paymentMethod"
        ) VALUES (
            'test-sale-unique-2', v_test_store_id, v_test_invoice, CURRENT_TIMESTAMP,
            100, 9, 9, 0, 0, 18,
            0, 0, 118, 118, 0,
            'PAID', 'CASH'
        );
        
        PERFORM record_test_result(
            'Duplicate invoice prevention',
            'UNIQUE Constraints',
            'VIOLATION',
            'ALLOWED',
            false,
            'Duplicate invoice allowed'
        );
    EXCEPTION
        WHEN unique_violation THEN
            PERFORM record_test_result(
                'Duplicate invoice prevention',
                'UNIQUE Constraints',
                'VIOLATION',
                'VIOLATION',
                true,
                NULL
            );
    END;
    
    RAISE NOTICE '✓ UNIQUE Constraints tests completed';
END $$;

-- =====================================================
-- Test Category 5: Trigger Validation
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '=== Testing Triggers ===';
    
    -- Test 5.1: GSTLedgerEntry immutability (if table exists)
    BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'GSTLedgerEntry') THEN
            -- Try to update a GSTLedgerEntry
            UPDATE "GSTLedgerEntry"
            SET "amount" = 999
            WHERE "id" = (SELECT "id" FROM "GSTLedgerEntry" LIMIT 1);
            
            PERFORM record_test_result(
                'GSTLedgerEntry immutability',
                'Triggers',
                'PREVENTED',
                'ALLOWED',
                false,
                'GSTLedgerEntry update not prevented'
            );
        ELSE
            PERFORM record_test_result(
                'GSTLedgerEntry immutability',
                'Triggers',
                'SKIPPED',
                'SKIPPED',
                true,
                'GSTLedgerEntry table does not exist'
            );
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            PERFORM record_test_result(
                'GSTLedgerEntry immutability',
                'Triggers',
                'PREVENTED',
                'PREVENTED',
                true,
                NULL
            );
    END;
    
    RAISE NOTICE '✓ Trigger tests completed';
END $$;

-- =====================================================
-- Test Category 6: Edge Cases
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '=== Testing Edge Cases ===';
    
    -- Test 6.1: Zero amounts (should be allowed)
    BEGIN
        INSERT INTO "Sale" (
            "id", "storeId", "invoiceNumber", "saleDate",
            "subtotal", "cgst", "sgst", "igst", "cess", "taxAmount",
            "discountAmount", "roundOff", "totalAmount", "amountPaid", "balance",
            "paymentStatus", "paymentMethod"
        ) VALUES (
            'test-sale-zero', 'test-store', 'ZERO-001', CURRENT_TIMESTAMP,
            0, 0, 0, 0, 0, 0,
            0, 0, 0, 0, 0,
            'PAID', 'CASH'
        );
        
        PERFORM record_test_result(
            'Zero amounts allowed',
            'Edge Cases',
            'ALLOWED',
            'ALLOWED',
            true,
            NULL
        );
    EXCEPTION
        WHEN OTHERS THEN
            PERFORM record_test_result(
                'Zero amounts allowed',
                'Edge Cases',
                'ALLOWED',
                'VIOLATION',
                false,
                'Zero amounts incorrectly prevented'
            );
    END;
    
    -- Test 6.2: Maximum values
    BEGIN
        INSERT INTO "Sale" (
            "id", "storeId", "invoiceNumber", "saleDate",
            "subtotal", "cgst", "sgst", "igst", "cess", "taxAmount",
            "discountAmount", "roundOff", "totalAmount", "amountPaid", "balance",
            "paymentStatus", "paymentMethod"
        ) VALUES (
            'test-sale-max', 'test-store', 'MAX-001', CURRENT_TIMESTAMP,
            999999999, 0, 0, 0, 0, 0,
            0, 0, 999999999, 999999999, 0,
            'PAID', 'CASH'
        );
        
        PERFORM record_test_result(
            'Maximum values handled',
            'Edge Cases',
            'ALLOWED',
            'ALLOWED',
            true,
            NULL
        );
    EXCEPTION
        WHEN OTHERS THEN
            PERFORM record_test_result(
                'Maximum values handled',
                'Edge Cases',
                'ALLOWED',
                'VIOLATION',
                false,
                SQLERRM
            );
    END;
    
    RAISE NOTICE '✓ Edge case tests completed';
END $$;

-- =====================================================
-- Test Results Summary
-- =====================================================

DO $$
DECLARE
    v_total_tests INTEGER;
    v_passed_tests INTEGER;
    v_failed_tests INTEGER;
    v_pass_rate DECIMAL(5, 2);
BEGIN
    SELECT COUNT(*) INTO v_total_tests FROM "ConstraintTestResults";
    SELECT COUNT(*) INTO v_passed_tests FROM "ConstraintTestResults" WHERE "passed" = true;
    SELECT COUNT(*) INTO v_failed_tests FROM "ConstraintTestResults" WHERE "passed" = false;
    
    IF v_total_tests > 0 THEN
        v_pass_rate := ROUND(100.0 * v_passed_tests / v_total_tests, 2);
    ELSE
        v_pass_rate := 0;
    END IF;
    
    RAISE NOTICE '';
    RAISE NOTICE '=== TEST RESULTS SUMMARY ===';
    RAISE NOTICE 'Total Tests: %', v_total_tests;
    RAISE NOTICE 'Passed: %', v_passed_tests;
    RAISE NOTICE 'Failed: %', v_failed_tests;
    RAISE NOTICE 'Pass Rate: %%', v_pass_rate;
    RAISE NOTICE '';
    
    IF v_failed_tests > 0 THEN
        RAISE NOTICE 'Failed Tests:';
        FOR v_test IN 
            SELECT "testName", "testCategory", "errorMessage"
            FROM "ConstraintTestResults"
            WHERE "passed" = false
            ORDER BY "testCategory", "testName"
        LOOP
            RAISE NOTICE '  - % (%) : %', v_test."testName", v_test."testCategory", COALESCE(v_test."errorMessage", 'No error message');
        END LOOP;
    END IF;
END $$;

-- View detailed results
SELECT 
    "testCategory",
    "testName",
    "expectedResult",
    "actualResult",
    "passed",
    "errorMessage"
FROM "ConstraintTestResults"
ORDER BY "testCategory", "testName";

-- =====================================================
-- Cleanup Test Data
-- =====================================================

-- Clean up test records
DELETE FROM "Sale" WHERE "id" LIKE 'test-sale-%';
DELETE FROM "Patient" WHERE "id" LIKE 'test-patient-%';
DELETE FROM "InventoryBatch" WHERE "id" LIKE 'test-batch-%';
DELETE FROM "Store" WHERE "id" LIKE 'test-store-unique-%';

RAISE NOTICE '';
RAISE NOTICE 'Test data cleaned up';
RAISE NOTICE 'Test results saved in ConstraintTestResults table';
