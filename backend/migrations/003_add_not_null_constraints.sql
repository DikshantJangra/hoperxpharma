-- Migration: Add NOT NULL Constraints and Default Values
-- Phase 9.1 - Data Quality & Cleanup
-- T9.1.2, T9.1.3: Add NOT NULL constraints and defaults where appropriate
-- Generated: 2024-02-21

-- ============================================================================
-- IMPORTANT: Run data cleanup BEFORE applying NOT NULL constraints
-- ============================================================================
-- This migration assumes data has been cleaned up first
-- Run the companion script: 004_cleanup_null_values.sql BEFORE this one

-- ============================================================================
-- USER MODEL
-- ============================================================================

-- User.firstName and lastName should never be null
ALTER TABLE "User" ALTER COLUMN "firstName" SET NOT NULL;
ALTER TABLE "User" ALTER COLUMN "lastName" SET NOT NULL;

-- User.isActive should default to true (already has default in schema)
-- User.pinAttempts should default to 0 (already has default in schema)

-- ============================================================================
-- STORE MODEL
-- ============================================================================

-- Store.name and displayName should never be null
ALTER TABLE "Store" ALTER COLUMN "name" SET NOT NULL;
ALTER TABLE "Store" ALTER COLUMN "displayName" SET NOT NULL;

-- Store.addressLine1, city, state, pinCode should not be null
ALTER TABLE "Store" ALTER COLUMN "addressLine1" SET NOT NULL;
ALTER TABLE "Store" ALTER COLUMN "city" SET NOT NULL;
ALTER TABLE "Store" ALTER COLUMN "state" SET NOT NULL;
ALTER TABLE "Store" ALTER COLUMN "pinCode" SET NOT NULL;

-- Store.is24x7 and homeDelivery should default to false (already has default)

-- ============================================================================
-- PATIENT MODEL
-- ============================================================================

-- Patient.firstName and lastName should never be null
ALTER TABLE "Patient" ALTER COLUMN "firstName" SET NOT NULL;
ALTER TABLE "Patient" ALTER COLUMN "lastName" SET NOT NULL;

-- Patient.phoneNumber should never be null (primary contact)
ALTER TABLE "Patient" ALTER COLUMN "phoneNumber" SET NOT NULL;

-- Patient.lifecycleStage should default to IDENTIFIED (already has default)
-- Patient.creditEnabled should default to false (already has default)
-- Patient.profileStrength should default to 0 (already has default)

-- ============================================================================
-- DRUG MODEL
-- ============================================================================

-- Drug.name should never be null
ALTER TABLE "Drug" ALTER COLUMN "name" SET NOT NULL;

-- Drug.requiresPrescription should default to false (already has default)

-- ============================================================================
-- INVENTORYBATCH MODEL
-- ============================================================================

-- InventoryBatch.batchNumber should never be null
ALTER TABLE "InventoryBatch" ALTER COLUMN "batchNumber" SET NOT NULL;

-- InventoryBatch.expiryDate should never be null
ALTER TABLE "InventoryBatch" ALTER COLUMN "expiryDate" SET NOT NULL;

-- InventoryBatch.quantityInStock should never be null
ALTER TABLE "InventoryBatch" ALTER COLUMN "quantityInStock" SET NOT NULL;

-- InventoryBatch.mrp and purchasePrice should never be null
ALTER TABLE "InventoryBatch" ALTER COLUMN "mrp" SET NOT NULL;
ALTER TABLE "InventoryBatch" ALTER COLUMN "purchasePrice" SET NOT NULL;

-- ============================================================================
-- PRESCRIPTION MODEL
-- ============================================================================

-- Prescription.status should default to DRAFT (already has default)
-- Prescription.priority should default to Normal (already has default)
-- Prescription.refillNumber should default to 0 (already has default)
-- Prescription.totalRefills should default to 0 (already has default)

-- ============================================================================
-- PRESCRIPTIONITEM MODEL
-- ============================================================================

-- PrescriptionItem.quantityPrescribed should never be null
ALTER TABLE "PrescriptionItem" ALTER COLUMN "quantityPrescribed" SET NOT NULL;

-- PrescriptionItem.isControlled should default to false (already has default)

-- ============================================================================
-- PRESCRIBER MODEL
-- ============================================================================

-- Prescriber.name should never be null
ALTER TABLE "Prescriber" ALTER COLUMN "name" SET NOT NULL;

-- Prescriber.licenseNumber should never be null
ALTER TABLE "Prescriber" ALTER COLUMN "licenseNumber" SET NOT NULL;

-- ============================================================================
-- SALE MODEL
-- ============================================================================

-- Sale.invoiceNumber should never be null
ALTER TABLE "Sale" ALTER COLUMN "invoiceNumber" SET NOT NULL;

-- Sale.subtotal, taxAmount, total should never be null
ALTER TABLE "Sale" ALTER COLUMN "subtotal" SET NOT NULL;
ALTER TABLE "Sale" ALTER COLUMN "taxAmount" SET NOT NULL;
ALTER TABLE "Sale" ALTER COLUMN "total" SET NOT NULL;

-- Sale.discountAmount should default to 0 (already has default)
-- Sale.roundOff should default to 0 (already has default)
-- Sale.status should default to COMPLETED (already has default)
-- Sale.invoiceType should default to RECEIPT (already has default)

-- ============================================================================
-- SALEITEM MODEL
-- ============================================================================

-- SaleItem.quantity should never be null
ALTER TABLE "SaleItem" ALTER COLUMN "quantity" SET NOT NULL;

-- SaleItem.mrp, gstRate, lineTotal should never be null
ALTER TABLE "SaleItem" ALTER COLUMN "mrp" SET NOT NULL;
ALTER TABLE "SaleItem" ALTER COLUMN "gstRate" SET NOT NULL;
ALTER TABLE "SaleItem" ALTER COLUMN "lineTotal" SET NOT NULL;

-- SaleItem.discount should default to 0 (already has default)

-- ============================================================================
-- SUPPLIER MODEL
-- ============================================================================

-- Supplier.name should never be null
ALTER TABLE "Supplier" ALTER COLUMN "name" SET NOT NULL;

-- Supplier.category and status should never be null
ALTER TABLE "Supplier" ALTER COLUMN "category" SET NOT NULL;
ALTER TABLE "Supplier" ALTER COLUMN "status" SET NOT NULL;

-- Supplier.contactName and phoneNumber should never be null
ALTER TABLE "Supplier" ALTER COLUMN "contactName" SET NOT NULL;
ALTER TABLE "Supplier" ALTER COLUMN "phoneNumber" SET NOT NULL;

-- Supplier.addressLine1, city, state, pinCode should not be null
ALTER TABLE "Supplier" ALTER COLUMN "addressLine1" SET NOT NULL;
ALTER TABLE "Supplier" ALTER COLUMN "city" SET NOT NULL;
ALTER TABLE "Supplier" ALTER COLUMN "state" SET NOT NULL;
ALTER TABLE "Supplier" ALTER COLUMN "pinCode" SET NOT NULL;

-- ============================================================================
-- PURCHASEORDER MODEL
-- ============================================================================

-- PurchaseOrder.poNumber should never be null
ALTER TABLE "PurchaseOrder" ALTER COLUMN "poNumber" SET NOT NULL;

-- PurchaseOrder.subtotal, taxAmount, total should never be null
ALTER TABLE "PurchaseOrder" ALTER COLUMN "subtotal" SET NOT NULL;
ALTER TABLE "PurchaseOrder" ALTER COLUMN "taxAmount" SET NOT NULL;
ALTER TABLE "PurchaseOrder" ALTER COLUMN "total" SET NOT NULL;

-- PurchaseOrder.status should default to DRAFT (already has default)
-- PurchaseOrder.currency should default to INR (already has default)

-- ============================================================================
-- PURCHASEORDERITEM MODEL
-- ============================================================================

-- PurchaseOrderItem.quantity should never be null
ALTER TABLE "PurchaseOrderItem" ALTER COLUMN "quantity" SET NOT NULL;

-- PurchaseOrderItem.unitPrice, gstPercent, lineTotal should never be null
ALTER TABLE "PurchaseOrderItem" ALTER COLUMN "unitPrice" SET NOT NULL;
ALTER TABLE "PurchaseOrderItem" ALTER COLUMN "gstPercent" SET NOT NULL;
ALTER TABLE "PurchaseOrderItem" ALTER COLUMN "lineTotal" SET NOT NULL;

-- PurchaseOrderItem.receivedQty should default to 0 (already has default)
-- PurchaseOrderItem.packSize should default to 1 (already has default)
-- PurchaseOrderItem.packUnit should default to Strip (already has default)
-- PurchaseOrderItem.discountPercent should default to 0 (already has default)

-- ============================================================================
-- STOCKMOVEMENT MODEL
-- ============================================================================

-- StockMovement.movementType should never be null
ALTER TABLE "StockMovement" ALTER COLUMN "movementType" SET NOT NULL;

-- StockMovement.quantity should never be null
ALTER TABLE "StockMovement" ALTER COLUMN "quantity" SET NOT NULL;

-- ============================================================================
-- AUDITLOG MODEL
-- ============================================================================

-- AuditLog.action should never be null
ALTER TABLE "AuditLog" ALTER COLUMN "action" SET NOT NULL;

-- AuditLog.entityType and entityId should never be null
ALTER TABLE "AuditLog" ALTER COLUMN "entityType" SET NOT NULL;
ALTER TABLE "AuditLog" ALTER COLUMN "entityId" SET NOT NULL;

-- ============================================================================
-- ACCESSLOG MODEL
-- ============================================================================

-- AccessLog.eventType should never be null
ALTER TABLE "AccessLog" ALTER COLUMN "eventType" SET NOT NULL;

-- AccessLog.ipAddress should never be null
ALTER TABLE "AccessLog" ALTER COLUMN "ipAddress" SET NOT NULL;

-- ============================================================================
-- NOTES
-- ============================================================================
-- 1. This migration should be run AFTER cleaning up existing NULL values
-- 2. Some fields are intentionally left nullable (e.g., Patient.email, Patient.dateOfBirth)
-- 3. Default values are already defined in Prisma schema for most fields
-- 4. Test thoroughly in staging before applying to production

-- ============================================================================
-- ROLLBACK INSTRUCTIONS
-- ============================================================================
-- To rollback, change SET NOT NULL to DROP NOT NULL for each column
-- Example:
-- ALTER TABLE "User" ALTER COLUMN "firstName" DROP NOT NULL;
-- ALTER TABLE "User" ALTER COLUMN "lastName" DROP NOT NULL;
-- ... (repeat for all columns)
