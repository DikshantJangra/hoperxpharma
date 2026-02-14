-- ============================================================
-- OPTIMIZED INDEXES MIGRATION
-- Note: prisma db execute wraps in a transaction, so we use
-- regular CREATE INDEX (not CONCURRENTLY). For zero-downtime
-- on a live DB with data, run these individually via psql
-- with CONCURRENTLY.
-- ============================================================

-- 1. Active (non-deleted) inventory batches
CREATE INDEX IF NOT EXISTS idx_inventorybatch_active
  ON "InventoryBatch" ("storeId", "drugId")
  WHERE "deletedAt" IS NULL;

-- 2. Active drugs (Drug has no deletedAt, uses ingestionStatus)
CREATE INDEX IF NOT EXISTS idx_drug_active
  ON "Drug" ("storeId", "name")
  WHERE "ingestionStatus" = 'CONFIRMED';

-- 3. Active (non-deleted) sales
CREATE INDEX IF NOT EXISTS idx_sale_active
  ON "Sale" ("storeId", "createdAt")
  WHERE "deletedAt" IS NULL;

-- 4. Active (non-deleted) prescriptions
CREATE INDEX IF NOT EXISTS idx_prescription_active
  ON "Prescription" ("storeId", "status", "createdAt")
  WHERE "deletedAt" IS NULL;

-- 5. Active (non-deleted) suppliers
CREATE INDEX IF NOT EXISTS idx_supplier_active
  ON "Supplier" ("storeId", "status")
  WHERE "deletedAt" IS NULL;

-- 6. In-stock inventory (POS searches)
CREATE INDEX IF NOT EXISTS idx_inventorybatch_instock
  ON "InventoryBatch" ("storeId", "drugId", "expiryDate")
  WHERE "baseUnitQuantity" > 0 AND "deletedAt" IS NULL;

-- 7. Pending alerts
CREATE INDEX IF NOT EXISTS idx_alert_pending
  ON "Alert" ("storeId", "severity", "createdAt")
  WHERE "status" = 'NEW';

-- 8. Open conversations
CREATE INDEX IF NOT EXISTS idx_conversation_open
  ON "Conversation" ("storeId", "lastMessageAt")
  WHERE "status" = 'open';

-- 9. Covering: Sale items for invoice rendering
CREATE INDEX IF NOT EXISTS idx_saleitem_covering
  ON "SaleItem" ("saleId")
  INCLUDE ("drugId", "quantity", "mrp", "lineTotal", "gstRate");

-- 10. Covering: PO items for order review
CREATE INDEX IF NOT EXISTS idx_poitem_covering
  ON "PurchaseOrderItem" ("poId")
  INCLUDE ("drugId", "quantity", "unitPrice", "lineTotal");

-- 11. Unpaid invoices
CREATE INDEX IF NOT EXISTS idx_sale_unpaid
  ON "Sale" ("storeId", "createdAt")
  WHERE "paymentStatus" = 'UNPAID' AND "deletedAt" IS NULL;

-- 12. Expiring batches
CREATE INDEX IF NOT EXISTS idx_inventorybatch_expiring
  ON "InventoryBatch" ("storeId", "expiryDate")
  WHERE "expiryDate" IS NOT NULL
    AND "baseUnitQuantity" > 0
    AND "deletedAt" IS NULL;

-- 13. Pending WhatsApp messages
CREATE INDEX IF NOT EXISTS idx_waoutbound_pending
  ON "WhatsAppOutboundQueue" ("runAfter")
  WHERE "status" = 'pending';

-- 14. GIN: Medicine barcode array search
CREATE INDEX IF NOT EXISTS idx_medicinemaster_barcodes_gin
  ON "medicine_master" USING GIN ("alternativeBarcodes");
