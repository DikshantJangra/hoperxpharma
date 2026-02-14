-- ============================================================
-- ORPHAN DATA CLEANUP SCRIPT
-- Run BEFORE `npx prisma db push` after switching to foreignKeys mode
-- 
-- This script identifies and removes rows that reference
-- non-existent parent records. With relationMode="prisma",
-- the database had no FK constraints to prevent these.
-- ============================================================

BEGIN;

-- ============================================================
-- 1. StockMovement → InventoryBatch
-- ============================================================
DELETE FROM "StockMovement"
WHERE "batchId" NOT IN (SELECT id FROM "InventoryBatch");

-- ============================================================
-- 2. SaleItem → Sale
-- ============================================================
DELETE FROM "SaleItem"
WHERE "saleId" NOT IN (SELECT id FROM "Sale");

-- ============================================================
-- 3. SaleItem → Drug
-- ============================================================
DELETE FROM "SaleItem"
WHERE "drugId" NOT IN (SELECT id FROM "Drug");

-- ============================================================
-- 4. SaleItem → InventoryBatch
-- ============================================================
DELETE FROM "SaleItem"
WHERE "batchId" NOT IN (SELECT id FROM "InventoryBatch");

-- ============================================================
-- 5. PrescriptionItem → Drug
-- ============================================================
DELETE FROM "PrescriptionItem"
WHERE "drugId" NOT IN (SELECT id FROM "Drug");

-- ============================================================
-- 6. PrescriptionItem → Prescription
-- ============================================================
DELETE FROM "PrescriptionItem"
WHERE "prescriptionId" NOT IN (SELECT id FROM "Prescription");

-- ============================================================
-- 7. PrescriptionItem → InventoryBatch (nullable)
-- ============================================================
UPDATE "PrescriptionItem"
SET "batchId" = NULL
WHERE "batchId" IS NOT NULL
  AND "batchId" NOT IN (SELECT id FROM "InventoryBatch");

-- ============================================================
-- 8. InventoryBatch → Drug
-- ============================================================
DELETE FROM "InventoryBatch"
WHERE "drugId" NOT IN (SELECT id FROM "Drug");

-- ============================================================
-- 9. InventoryBatch → Store
-- ============================================================
DELETE FROM "InventoryBatch"
WHERE "storeId" NOT IN (SELECT id FROM "Store");

-- ============================================================
-- 10. Drug → Store
-- ============================================================
DELETE FROM "Drug"
WHERE "storeId" NOT IN (SELECT id FROM "Store");

-- ============================================================
-- 11. Prescription → Store
-- ============================================================
DELETE FROM "Prescription"
WHERE "storeId" NOT IN (SELECT id FROM "Store");

-- ============================================================
-- 12. Prescription → Patient
-- ============================================================
DELETE FROM "Prescription"
WHERE "patientId" NOT IN (SELECT id FROM "Patient");

-- ============================================================
-- 13. Sale → Store
-- ============================================================
DELETE FROM "Sale"
WHERE "storeId" NOT IN (SELECT id FROM "Store");

-- ============================================================
-- 14. PurchaseOrderItem → PurchaseOrder
-- ============================================================
DELETE FROM "PurchaseOrderItem"
WHERE "poId" NOT IN (SELECT id FROM "PurchaseOrder");

-- ============================================================
-- 15. PurchaseOrderItem → Drug
-- ============================================================
DELETE FROM "PurchaseOrderItem"
WHERE "drugId" NOT IN (SELECT id FROM "Drug");

-- ============================================================
-- 16. GRNItem → GoodsReceivedNote
-- ============================================================
DELETE FROM "GRNItem"
WHERE "grnId" NOT IN (SELECT id FROM "GoodsReceivedNote");

-- ============================================================
-- 17. GRNItem → Drug
-- ============================================================
DELETE FROM "GRNItem"
WHERE "drugId" NOT IN (SELECT id FROM "Drug");

-- ============================================================
-- 18. Patient → Store
-- ============================================================
DELETE FROM "Patient"
WHERE "storeId" NOT IN (SELECT id FROM "Store");

-- ============================================================
-- 19. StoreUser → User and Store
-- ============================================================
DELETE FROM "StoreUser"
WHERE "userId" NOT IN (SELECT id FROM "User")
   OR "storeId" NOT IN (SELECT id FROM "Store");

-- ============================================================
-- 20. PaymentSplit → Sale
-- ============================================================
DELETE FROM "PaymentSplit"
WHERE "saleId" NOT IN (SELECT id FROM "Sale");

-- ============================================================
-- 21. AuditLog → Store
-- ============================================================
DELETE FROM "AuditLog"
WHERE "storeId" NOT IN (SELECT id FROM "Store");

-- ============================================================
-- 22. MarginLedger → Sale
-- ============================================================
DELETE FROM "MarginLedger"
WHERE "saleId" NOT IN (SELECT id FROM "Sale");

-- ============================================================
-- 23. CustomerLedger → Store / Patient
-- ============================================================
DELETE FROM "CustomerLedger"
WHERE "storeId" NOT IN (SELECT id FROM "Store")
   OR "patientId" NOT IN (SELECT id FROM "Patient");

-- ============================================================
-- 24. DrugSaltLink → Drug / Salt
-- ============================================================
DELETE FROM "DrugSaltLink"
WHERE "drugId" NOT IN (SELECT id FROM "Drug")
   OR "saltId" NOT IN (SELECT id FROM "Salt");

-- ============================================================
-- 25. BarcodeRegistry → InventoryBatch
-- ============================================================
DELETE FROM "BarcodeRegistry"
WHERE "batchId" NOT IN (SELECT id FROM "InventoryBatch");

-- ============================================================
-- 26. SupplierReturn → PurchaseOrder / Store / Supplier
-- ============================================================
DELETE FROM "SupplierReturn"
WHERE "poId" NOT IN (SELECT id FROM "PurchaseOrder")
   OR "storeId" NOT IN (SELECT id FROM "Store");

-- ============================================================
-- 27. GSTLedgerEntry → Store
-- ============================================================
DELETE FROM "gst_ledger_entries"
WHERE "storeId" NOT IN (SELECT id FROM "Store");

-- ============================================================
-- 28. Refill → Prescription
-- ============================================================
DELETE FROM "Refill"
WHERE "prescriptionId" NOT IN (SELECT id FROM "Prescription");

-- ============================================================
-- 29. RefillItem → Refill / PrescriptionItem
-- ============================================================
DELETE FROM "RefillItem"
WHERE "refillId" NOT IN (SELECT id FROM "Refill")
   OR "prescriptionItemId" NOT IN (SELECT id FROM "PrescriptionItem");

-- ============================================================
-- 30. DrugUnit → Drug
-- ============================================================
DELETE FROM "DrugUnit"
WHERE "drugId" NOT IN (SELECT id FROM "Drug");

COMMIT;

-- ============================================================
-- VERIFICATION: Count any remaining orphans (should all be 0)
-- ============================================================
SELECT 'StockMovement orphans' AS check_name,
       COUNT(*) AS orphan_count
FROM "StockMovement" sm
WHERE NOT EXISTS (SELECT 1 FROM "InventoryBatch" ib WHERE ib.id = sm."batchId")

UNION ALL

SELECT 'SaleItem orphans (sale)',
       COUNT(*)  
FROM "SaleItem" si
WHERE NOT EXISTS (SELECT 1 FROM "Sale" s WHERE s.id = si."saleId")

UNION ALL

SELECT 'InventoryBatch orphans (drug)',
       COUNT(*)
FROM "InventoryBatch" ib
WHERE NOT EXISTS (SELECT 1 FROM "Drug" d WHERE d.id = ib."drugId");
