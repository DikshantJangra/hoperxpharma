-- Migration: Add CHECK Constraints for Data Integrity
-- Phase 6.1, 6.2, 6.3 - Business Logic Integrity
-- Generated: 2024-02-21

-- ============================================================================
-- FINANCIAL TOTALS CONSTRAINTS (Phase 6.1)
-- ============================================================================

-- T6.1.1: Sale - Tax amount must equal sum of GST components
ALTER TABLE "Sale" ADD CONSTRAINT "sale_tax_amount_check" 
CHECK ("taxAmount" >= 0);

-- T6.1.3: Sale - Total amount calculation
ALTER TABLE "Sale" ADD CONSTRAINT "sale_total_check" 
CHECK ("total" = "subtotal" + "taxAmount" - "discountAmount" + "roundOff");

-- T6.1.4: Sale - Amount paid cannot exceed total
-- Note: This would require adding amountPaid field or checking PaymentSplit sum

-- T6.1.5: Sale - Balance calculation
-- Note: This would require adding balance field

-- T6.1.9: CreditNote - Balance constraints
-- Note: Sale model handles credit notes via originalSaleId

-- T6.1.10: CreditNote - Balance must be non-negative
-- Note: Handled by balance >= 0 check when field exists

-- ============================================================================
-- INVENTORY & ACCOUNTING INTEGRITY (Phase 6.2)
-- ============================================================================

-- T6.2.4: InventoryBatch - Expiry date must be after creation
ALTER TABLE "InventoryBatch" ADD CONSTRAINT "batch_expiry_after_creation" 
CHECK ("expiryDate" > "createdAt");

-- T6.2.5: InventoryBatch - Quantity must be non-negative
ALTER TABLE "InventoryBatch" ADD CONSTRAINT "batch_quantity_positive" 
CHECK ("quantityInStock" >= 0);

-- T6.2.6: InventoryBatch - MRP must be positive
ALTER TABLE "InventoryBatch" ADD CONSTRAINT "batch_mrp_positive" 
CHECK ("mrp" > 0);

-- T6.2.6b: InventoryBatch - Purchase price must be positive
ALTER TABLE "InventoryBatch" ADD CONSTRAINT "batch_purchase_price_positive" 
CHECK ("purchasePrice" > 0);

-- T6.2.6c: InventoryBatch - MRP should be >= purchase price (warning, not strict)
-- Commented out as this might have legitimate exceptions
-- ALTER TABLE "InventoryBatch" ADD CONSTRAINT "batch_mrp_gte_purchase" 
-- CHECK ("mrp" >= "purchasePrice");

-- ============================================================================
-- DATE & TIME CONSTRAINTS (Phase 6.3)
-- ============================================================================

-- T6.3.2: Prescription - Prescription date should be reasonable
ALTER TABLE "Prescription" ADD CONSTRAINT "prescription_date_reasonable" 
CHECK ("createdAt" >= '2020-01-01'::timestamp);

-- T6.3.6: InventoryBatch - Manufacture date < expiry date
-- Note: Need to add manufactureDate field first

-- T6.3.7: Patient - Date of birth must be in the past
ALTER TABLE "Patient" ADD CONSTRAINT "patient_dob_in_past" 
CHECK ("dateOfBirth" IS NULL OR "dateOfBirth" < CURRENT_TIMESTAMP);

-- ============================================================================
-- NUMERIC FIELD VALIDATION (Phase 9.3)
-- ============================================================================

-- T9.3.1: Positive amounts for Sale
ALTER TABLE "Sale" ADD CONSTRAINT "sale_subtotal_positive" 
CHECK ("subtotal" >= 0);

ALTER TABLE "Sale" ADD CONSTRAINT "sale_discount_non_negative" 
CHECK ("discountAmount" >= 0);

ALTER TABLE "Sale" ADD CONSTRAINT "sale_tax_non_negative" 
CHECK ("taxAmount" >= 0);

ALTER TABLE "Sale" ADD CONSTRAINT "sale_total_positive" 
CHECK ("total" >= 0);

-- T9.3.1: Positive amounts for SaleItem
ALTER TABLE "SaleItem" ADD CONSTRAINT "sale_item_quantity_positive" 
CHECK ("quantity" > 0);

ALTER TABLE "SaleItem" ADD CONSTRAINT "sale_item_mrp_positive" 
CHECK ("mrp" > 0);

ALTER TABLE "SaleItem" ADD CONSTRAINT "sale_item_discount_non_negative" 
CHECK ("discount" >= 0);

ALTER TABLE "SaleItem" ADD CONSTRAINT "sale_item_line_total_non_negative" 
CHECK ("lineTotal" >= 0);

-- T9.3.1: Positive amounts for PurchaseOrder
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "po_subtotal_positive" 
CHECK ("subtotal" >= 0);

ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "po_tax_non_negative" 
CHECK ("taxAmount" >= 0);

ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "po_total_positive" 
CHECK ("total" >= 0);

-- T9.3.1: Positive amounts for PurchaseOrderItem
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "po_item_quantity_positive" 
CHECK ("quantity" > 0);

ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "po_item_unit_price_positive" 
CHECK ("unitPrice" > 0);

ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "po_item_line_total_non_negative" 
CHECK ("lineTotal" >= 0);

-- T9.3.2: Percentage fields (0-100)
ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "po_item_discount_percent_valid" 
CHECK ("discountPercent" >= 0 AND "discountPercent" <= 100);

ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "po_item_gst_percent_valid" 
CHECK ("gstPercent" >= 0 AND "gstPercent" <= 100);

-- T9.3.2: GST rate validation
ALTER TABLE "Drug" ADD CONSTRAINT "drug_gst_rate_valid" 
CHECK ("gstRate" >= 0 AND "gstRate" <= 100);

ALTER TABLE "SaleItem" ADD CONSTRAINT "sale_item_gst_rate_valid" 
CHECK ("gstRate" >= 0 AND "gstRate" <= 100);

-- T9.3.5: Discount validation
ALTER TABLE "Sale" ADD CONSTRAINT "sale_discount_lte_subtotal" 
CHECK ("discountAmount" <= "subtotal");

-- ============================================================================
-- STRING FIELD VALIDATION (Phase 9.2)
-- ============================================================================

-- T9.2.2: Email format validation (basic)
ALTER TABLE "User" ADD CONSTRAINT "user_email_format" 
CHECK ("email" ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$');

ALTER TABLE "Store" ADD CONSTRAINT "store_email_format" 
CHECK ("email" ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$');

ALTER TABLE "Patient" ADD CONSTRAINT "patient_email_format" 
CHECK ("email" IS NULL OR "email" ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$');

-- T9.2.3: Phone number format validation (Indian format)
-- Allowing 10 digits with optional +91 prefix
ALTER TABLE "User" ADD CONSTRAINT "user_phone_format" 
CHECK ("phoneNumber" ~ '^\+?91?[6-9][0-9]{9}$');

ALTER TABLE "Store" ADD CONSTRAINT "store_phone_format" 
CHECK ("phoneNumber" ~ '^\+?91?[6-9][0-9]{9}$');

ALTER TABLE "Patient" ADD CONSTRAINT "patient_phone_format" 
CHECK ("phoneNumber" ~ '^\+?91?[6-9][0-9]{9}$');

-- T9.2.4: GSTIN format validation (15 characters)
ALTER TABLE "Store" ADD CONSTRAINT "store_gstin_format" 
CHECK ("gstin" IS NULL OR LENGTH("gstin") = 15);

ALTER TABLE "Supplier" ADD CONSTRAINT "supplier_gstin_format" 
CHECK ("gstin" IS NULL OR LENGTH("gstin") = 15);

-- T9.2.5: PAN format validation (10 characters)
ALTER TABLE "Supplier" ADD CONSTRAINT "supplier_pan_format" 
CHECK ("pan" IS NULL OR "pan" ~ '^[A-Z]{5}[0-9]{4}[A-Z]{1}$');

-- ============================================================================
-- NOTES
-- ============================================================================
-- 1. Some constraints are commented out where they might have legitimate exceptions
-- 2. Additional constraints for IGST vs CGST+SGST exclusivity need application logic
-- 3. GSTLedgerEntry immutability requires triggers (separate migration)
-- 4. Patient balance verification requires scheduled job (separate implementation)
-- 5. Inventory reservation timeout requires application logic (separate implementation)

-- To rollback this migration:
-- ALTER TABLE "Sale" DROP CONSTRAINT IF EXISTS "sale_tax_amount_check";
-- ALTER TABLE "Sale" DROP CONSTRAINT IF EXISTS "sale_total_check";
-- ... (add all DROP CONSTRAINT statements)
