-- Migration: Cleanup NULL Values Before Adding Constraints
-- Phase 9.1 - Data Quality & Cleanup
-- T9.1.4: Clean up existing null values in critical fields
-- Generated: 2024-02-21

-- ============================================================================
-- IMPORTANT: Run this BEFORE 003_add_not_null_constraints.sql
-- ============================================================================
-- This script cleans up existing NULL values by:
-- 1. Setting reasonable defaults
-- 2. Marking invalid records for review
-- 3. Logging changes for audit

-- ============================================================================
-- CREATE TEMPORARY AUDIT TABLE
-- ============================================================================

CREATE TEMP TABLE data_cleanup_audit (
    id SERIAL PRIMARY KEY,
    table_name TEXT NOT NULL,
    record_id TEXT NOT NULL,
    field_name TEXT NOT NULL,
    old_value TEXT,
    new_value TEXT,
    cleanup_date TIMESTAMP DEFAULT NOW()
);

-- ============================================================================
-- USER MODEL CLEANUP
-- ============================================================================

-- Fix NULL firstName/lastName
UPDATE "User"
SET "firstName" = 'Unknown'
WHERE "firstName" IS NULL OR "firstName" = '';

INSERT INTO data_cleanup_audit (table_name, record_id, field_name, old_value, new_value)
SELECT 'User', id, 'firstName', NULL, 'Unknown'
FROM "User"
WHERE "firstName" = 'Unknown';

UPDATE "User"
SET "lastName" = 'User'
WHERE "lastName" IS NULL OR "lastName" = '';

INSERT INTO data_cleanup_audit (table_name, record_id, field_name, old_value, new_value)
SELECT 'User', id, 'lastName', NULL, 'User'
FROM "User"
WHERE "lastName" = 'User';

-- ============================================================================
-- STORE MODEL CLEANUP
-- ============================================================================

-- Fix NULL store names
UPDATE "Store"
SET "name" = 'Store_' || id
WHERE "name" IS NULL OR "name" = '';

UPDATE "Store"
SET "displayName" = "name"
WHERE "displayName" IS NULL OR "displayName" = '';

-- Fix NULL addresses
UPDATE "Store"
SET "addressLine1" = 'Address Not Provided'
WHERE "addressLine1" IS NULL OR "addressLine1" = '';

UPDATE "Store"
SET "city" = 'Unknown'
WHERE "city" IS NULL OR "city" = '';

UPDATE "Store"
SET "state" = 'Unknown'
WHERE "state" IS NULL OR "state" = '';

UPDATE "Store"
SET "pinCode" = '000000'
WHERE "pinCode" IS NULL OR "pinCode" = '';

-- ============================================================================
-- PATIENT MODEL CLEANUP
-- ============================================================================

-- Fix NULL patient names
UPDATE "Patient"
SET "firstName" = 'Unknown'
WHERE "firstName" IS NULL OR "firstName" = '';

UPDATE "Patient"
SET "lastName" = 'Patient'
WHERE "lastName" IS NULL OR "lastName" = '';

-- Fix NULL phone numbers (critical - should be investigated)
-- Mark these patients for review
UPDATE "Patient"
SET "phoneNumber" = 'INVALID_' || id
WHERE "phoneNumber" IS NULL OR "phoneNumber" = '';

INSERT INTO data_cleanup_audit (table_name, record_id, field_name, old_value, new_value)
SELECT 'Patient', id, 'phoneNumber', NULL, 'INVALID_' || id
FROM "Patient"
WHERE "phoneNumber" LIKE 'INVALID_%';

-- ============================================================================
-- DRUG MODEL CLEANUP
-- ============================================================================

-- Fix NULL drug names
UPDATE "Drug"
SET "name" = 'Unknown Drug ' || id
WHERE "name" IS NULL OR "name" = '';

INSERT INTO data_cleanup_audit (table_name, record_id, field_name, old_value, new_value)
SELECT 'Drug', id, 'name', NULL, 'Unknown Drug ' || id
FROM "Drug"
WHERE "name" LIKE 'Unknown Drug %';

-- ============================================================================
-- INVENTORYBATCH MODEL CLEANUP
-- ============================================================================

-- Fix NULL batch numbers
UPDATE "InventoryBatch"
SET "batchNumber" = 'BATCH_' || id
WHERE "batchNumber" IS NULL OR "batchNumber" = '';

-- Fix NULL expiry dates (set to 1 year from now as default)
UPDATE "InventoryBatch"
SET "expiryDate" = NOW() + INTERVAL '1 year'
WHERE "expiryDate" IS NULL;

INSERT INTO data_cleanup_audit (table_name, record_id, field_name, old_value, new_value)
SELECT 'InventoryBatch', id, 'expiryDate', NULL, (NOW() + INTERVAL '1 year')::TEXT
FROM "InventoryBatch"
WHERE "expiryDate" = NOW() + INTERVAL '1 year';

-- Fix NULL quantities (set to 0)
UPDATE "InventoryBatch"
SET "quantityInStock" = 0
WHERE "quantityInStock" IS NULL;

-- Fix NULL prices (set to 0 - should be reviewed)
UPDATE "InventoryBatch"
SET "mrp" = 0
WHERE "mrp" IS NULL;

UPDATE "InventoryBatch"
SET "purchasePrice" = 0
WHERE "purchasePrice" IS NULL;

INSERT INTO data_cleanup_audit (table_name, record_id, field_name, old_value, new_value)
SELECT 'InventoryBatch', id, 'mrp', NULL, '0'
FROM "InventoryBatch"
WHERE "mrp" = 0;

-- ============================================================================
-- PRESCRIPTIONITEM MODEL CLEANUP
-- ============================================================================

-- Fix NULL quantities
UPDATE "PrescriptionItem"
SET "quantityPrescribed" = 1
WHERE "quantityPrescribed" IS NULL OR "quantityPrescribed" = 0;

-- ============================================================================
-- PRESCRIBER MODEL CLEANUP
-- ============================================================================

-- Fix NULL prescriber names
UPDATE "Prescriber"
SET "name" = 'Dr. Unknown ' || id
WHERE "name" IS NULL OR "name" = '';

-- Fix NULL license numbers
UPDATE "Prescriber"
SET "licenseNumber" = 'LIC_' || id
WHERE "licenseNumber" IS NULL OR "licenseNumber" = '';

INSERT INTO data_cleanup_audit (table_name, record_id, field_name, old_value, new_value)
SELECT 'Prescriber', id, 'licenseNumber', NULL, 'LIC_' || id
FROM "Prescriber"
WHERE "licenseNumber" LIKE 'LIC_%';

-- ============================================================================
-- SALE MODEL CLEANUP
-- ============================================================================

-- Fix NULL invoice numbers
UPDATE "Sale"
SET "invoiceNumber" = 'INV_' || id
WHERE "invoiceNumber" IS NULL OR "invoiceNumber" = '';

-- Fix NULL amounts (set to 0 - should be reviewed)
UPDATE "Sale"
SET "subtotal" = 0
WHERE "subtotal" IS NULL;

UPDATE "Sale"
SET "taxAmount" = 0
WHERE "taxAmount" IS NULL;

UPDATE "Sale"
SET "total" = 0
WHERE "total" IS NULL;

INSERT INTO data_cleanup_audit (table_name, record_id, field_name, old_value, new_value)
SELECT 'Sale', id, 'total', NULL, '0'
FROM "Sale"
WHERE "total" = 0;

-- ============================================================================
-- SALEITEM MODEL CLEANUP
-- ============================================================================

-- Fix NULL quantities
UPDATE "SaleItem"
SET "quantity" = 1
WHERE "quantity" IS NULL OR "quantity" = 0;

-- Fix NULL prices
UPDATE "SaleItem"
SET "mrp" = 0
WHERE "mrp" IS NULL;

UPDATE "SaleItem"
SET "gstRate" = 0
WHERE "gstRate" IS NULL;

UPDATE "SaleItem"
SET "lineTotal" = 0
WHERE "lineTotal" IS NULL;

-- ============================================================================
-- SUPPLIER MODEL CLEANUP
-- ============================================================================

-- Fix NULL supplier names
UPDATE "Supplier"
SET "name" = 'Supplier ' || id
WHERE "name" IS NULL OR "name" = '';

-- Fix NULL category/status
UPDATE "Supplier"
SET "category" = 'General'
WHERE "category" IS NULL OR "category" = '';

UPDATE "Supplier"
SET "status" = 'ACTIVE'
WHERE "status" IS NULL OR "status" = '';

-- Fix NULL contact info
UPDATE "Supplier"
SET "contactName" = 'Unknown'
WHERE "contactName" IS NULL OR "contactName" = '';

UPDATE "Supplier"
SET "phoneNumber" = '0000000000'
WHERE "phoneNumber" IS NULL OR "phoneNumber" = '';

-- Fix NULL addresses
UPDATE "Supplier"
SET "addressLine1" = 'Address Not Provided'
WHERE "addressLine1" IS NULL OR "addressLine1" = '';

UPDATE "Supplier"
SET "city" = 'Unknown'
WHERE "city" IS NULL OR "city" = '';

UPDATE "Supplier"
SET "state" = 'Unknown'
WHERE "state" IS NULL OR "state" = '';

UPDATE "Supplier"
SET "pinCode" = '000000'
WHERE "pinCode" IS NULL OR "pinCode" = '';

-- ============================================================================
-- PURCHASEORDER MODEL CLEANUP
-- ============================================================================

-- Fix NULL PO numbers
UPDATE "PurchaseOrder"
SET "poNumber" = 'PO_' || id
WHERE "poNumber" IS NULL OR "poNumber" = '';

-- Fix NULL amounts
UPDATE "PurchaseOrder"
SET "subtotal" = 0
WHERE "subtotal" IS NULL;

UPDATE "PurchaseOrder"
SET "taxAmount" = 0
WHERE "taxAmount" IS NULL;

UPDATE "PurchaseOrder"
SET "total" = 0
WHERE "total" IS NULL;

-- ============================================================================
-- PURCHASEORDERITEM MODEL CLEANUP
-- ============================================================================

-- Fix NULL quantities
UPDATE "PurchaseOrderItem"
SET "quantity" = 1
WHERE "quantity" IS NULL OR "quantity" = 0;

-- Fix NULL prices
UPDATE "PurchaseOrderItem"
SET "unitPrice" = 0
WHERE "unitPrice" IS NULL;

UPDATE "PurchaseOrderItem"
SET "gstPercent" = 0
WHERE "gstPercent" IS NULL;

UPDATE "PurchaseOrderItem"
SET "lineTotal" = 0
WHERE "lineTotal" IS NULL;

-- ============================================================================
-- STOCKMOVEMENT MODEL CLEANUP
-- ============================================================================

-- Fix NULL movement types
UPDATE "StockMovement"
SET "movementType" = 'ADJUSTMENT'
WHERE "movementType" IS NULL OR "movementType" = '';

-- Fix NULL quantities
UPDATE "StockMovement"
SET "quantity" = 0
WHERE "quantity" IS NULL;

-- ============================================================================
-- AUDITLOG MODEL CLEANUP
-- ============================================================================

-- Fix NULL actions
UPDATE "AuditLog"
SET "action" = 'UNKNOWN'
WHERE "action" IS NULL OR "action" = '';

-- Fix NULL entity types/IDs
UPDATE "AuditLog"
SET "entityType" = 'UNKNOWN'
WHERE "entityType" IS NULL OR "entityType" = '';

UPDATE "AuditLog"
SET "entityId" = 'UNKNOWN'
WHERE "entityId" IS NULL OR "entityId" = '';

-- ============================================================================
-- ACCESSLOG MODEL CLEANUP
-- ============================================================================

-- Fix NULL event types
UPDATE "AccessLog"
SET "eventType" = 'UNKNOWN'
WHERE "eventType" IS NULL OR "eventType" = '';

-- Fix NULL IP addresses
UPDATE "AccessLog"
SET "ipAddress" = '0.0.0.0'
WHERE "ipAddress" IS NULL OR "ipAddress" = '';

-- ============================================================================
-- EXPORT CLEANUP AUDIT
-- ============================================================================

-- Export audit log to a permanent table for review
CREATE TABLE IF NOT EXISTS "DataCleanupAudit" (
    id SERIAL PRIMARY KEY,
    "tableName" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "fieldName" TEXT NOT NULL,
    "oldValue" TEXT,
    "newValue" TEXT,
    "cleanupDate" TIMESTAMP DEFAULT NOW()
);

INSERT INTO "DataCleanupAudit" ("tableName", "recordId", "fieldName", "oldValue", "newValue", "cleanupDate")
SELECT table_name, record_id, field_name, old_value, new_value, cleanup_date
FROM data_cleanup_audit;

-- ============================================================================
-- SUMMARY
-- ============================================================================

SELECT 
    table_name,
    COUNT(*) as records_cleaned
FROM data_cleanup_audit
GROUP BY table_name
ORDER BY records_cleaned DESC;

-- ============================================================================
-- NOTES
-- ============================================================================
-- 1. Review the DataCleanupAudit table for all changes made
-- 2. Investigate records with placeholder values (INVALID_, Unknown, etc.)
-- 3. Some NULL values were set to 0 or default values - review these carefully
-- 4. After review, run 003_add_not_null_constraints.sql
