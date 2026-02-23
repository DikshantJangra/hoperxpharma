-- ═══════════════════════════════════════════════════════════════════
-- Partition: Sale by createdAt (yearly)
-- MOST COMPLEX — ~10 inbound FK references from child tables
-- 
-- Child tables referencing Sale.id:
--   SaleItem, PaymentSplit, SaleRefund, InvoiceAllocation,
--   MarginLedger, Claim, ScanAudit, FEFODeviation, Sale (self-ref)
--
-- Strategy: Yearly partitions (less growth than monthly logs)
-- Archive: After 5 years to cold storage
--
-- ⚠️ HIGHEST RISK. Test thoroughly on staging. Plan maintenance window.
-- ═══════════════════════════════════════════════════════════════════

-- STEP 1: Read this careful planning guide before executing.
--
-- Because Sale has many child tables with FK references to Sale.id,
-- we need to:
--   a) Drop inbound FKs from child tables
--   b) Create and populate partitioned Sale table
--   c) Swap tables
--   d) Re-create all inbound FKs
--
-- This MUST be done in a maintenance window.

BEGIN;

-- ── Drop inbound FKs ──────────────────────────────────────────────
ALTER TABLE "SaleItem" DROP CONSTRAINT IF EXISTS "SaleItem_saleId_fkey";
ALTER TABLE "PaymentSplit" DROP CONSTRAINT IF EXISTS "PaymentSplit_saleId_fkey";
ALTER TABLE "SaleRefund" DROP CONSTRAINT IF EXISTS "SaleRefund_saleId_fkey";
ALTER TABLE "InvoiceAllocation" DROP CONSTRAINT IF EXISTS "InvoiceAllocation_saleId_fkey";
ALTER TABLE "MarginLedger" DROP CONSTRAINT IF EXISTS "MarginLedger_saleId_fkey";
ALTER TABLE "Claim" DROP CONSTRAINT IF EXISTS "Claim_saleId_fkey";
ALTER TABLE "ScanAudit" DROP CONSTRAINT IF EXISTS "ScanAudit_saleId_fkey";
ALTER TABLE "FEFODeviation" DROP CONSTRAINT IF EXISTS "FEFODeviation_saleId_fkey";
-- Self-reference (credit notes)
ALTER TABLE "Sale" DROP CONSTRAINT IF EXISTS "Sale_originalSaleId_fkey";

-- ── Create partitioned table ──────────────────────────────────────
-- NOTE: This is a simplified structure. Run \d "Sale" on your DB
-- to get the exact column list and types.
CREATE TABLE "Sale_partitioned" (
    id                   TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "storeId"            TEXT NOT NULL,
    "invoiceNumber"      TEXT NOT NULL,
    "invoiceType"        TEXT NOT NULL DEFAULT 'RECEIPT',
    "patientId"          TEXT,
    subtotal             DECIMAL(10,2) NOT NULL,
    "discountAmount"     DECIMAL(10,2) NOT NULL DEFAULT 0,
    "taxAmount"          DECIMAL(10,2) NOT NULL,
    "roundOff"           DECIMAL(5,2) NOT NULL DEFAULT 0,
    total                DECIMAL(10,2) NOT NULL,
    "originalSaleId"     TEXT,
    "creditReason"       TEXT,
    "soldBy"             TEXT NOT NULL,
    "createdAt"          TIMESTAMPTZ NOT NULL DEFAULT now(),
    "updatedAt"          TIMESTAMPTZ NOT NULL DEFAULT now(),
    "deletedAt"          TIMESTAMPTZ,
    status               TEXT NOT NULL DEFAULT 'COMPLETED',
    "prescriptionId"     TEXT,
    notes                TEXT,
    attachments          JSONB,
    balance              DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "paymentStatus"      TEXT NOT NULL DEFAULT 'PAID',
    "dispenseForPatientId" TEXT,
    "dispenseId"         TEXT UNIQUE,
    "buyerGstin"         TEXT,
    "placeOfSupply"      TEXT,
    "cessAmount"         DECIMAL(10,2) NOT NULL DEFAULT 0,
    "cgstAmount"         DECIMAL(10,2) NOT NULL DEFAULT 0,
    "gstrCategory"       TEXT,
    "igstAmount"         DECIMAL(10,2) NOT NULL DEFAULT 0,
    "isIgst"             BOOLEAN NOT NULL DEFAULT false,
    "sgstAmount"         DECIMAL(10,2) NOT NULL DEFAULT 0,
    "taxableAmount"      DECIMAL(10,2) NOT NULL DEFAULT 0,
    "expectedPaymentDate" TIMESTAMPTZ,
    PRIMARY KEY (id, "createdAt")
) PARTITION BY RANGE ("createdAt");

-- ── Yearly partitions ─────────────────────────────────────────────
CREATE TABLE "Sale_2024" PARTITION OF "Sale_partitioned" FOR VALUES FROM ('2024-01-01') TO ('2025-01-01');
CREATE TABLE "Sale_2025" PARTITION OF "Sale_partitioned" FOR VALUES FROM ('2025-01-01') TO ('2026-01-01');
CREATE TABLE "Sale_2026" PARTITION OF "Sale_partitioned" FOR VALUES FROM ('2026-01-01') TO ('2027-01-01');
CREATE TABLE "Sale_2027" PARTITION OF "Sale_partitioned" FOR VALUES FROM ('2027-01-01') TO ('2028-01-01');
CREATE TABLE "Sale_default" PARTITION OF "Sale_partitioned" DEFAULT;

-- ── Indexes ───────────────────────────────────────────────────────
CREATE INDEX "Sale_part_storeId_createdAt_status" ON "Sale_partitioned" ("storeId", "createdAt", status);
CREATE INDEX "Sale_part_storeId_patientId_createdAt" ON "Sale_partitioned" ("storeId", "patientId", "createdAt");
CREATE INDEX "Sale_part_soldBy_createdAt" ON "Sale_partitioned" ("soldBy", "createdAt");
CREATE INDEX "Sale_part_patientId_createdAt" ON "Sale_partitioned" ("patientId", "createdAt");
CREATE UNIQUE INDEX "Sale_part_storeId_invoiceNumber" ON "Sale_partitioned" ("storeId", "invoiceNumber");

-- ── Migrate data ──────────────────────────────────────────────────
INSERT INTO "Sale_partitioned" SELECT * FROM "Sale";

-- ── Swap ──────────────────────────────────────────────────────────
ALTER TABLE "Sale" RENAME TO "Sale_old";
ALTER TABLE "Sale_partitioned" RENAME TO "Sale";

-- ── Re-create outbound FKs ────────────────────────────────────────
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_storeId_fkey"
    FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON DELETE CASCADE;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_prescriptionId_fkey"
    FOREIGN KEY ("prescriptionId") REFERENCES "Prescription"(id);
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_dispenseId_fkey"
    FOREIGN KEY ("dispenseId") REFERENCES "Dispense"(id);
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_patientId_fkey"
    FOREIGN KEY ("patientId") REFERENCES "Patient"(id);
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_dispenseForPatientId_fkey"
    FOREIGN KEY ("dispenseForPatientId") REFERENCES "Patient"(id);
-- Self-reference: credit notes (cannot reference partitioned PK directly)
-- SKIP: ALTER TABLE "Sale" ADD CONSTRAINT "Sale_originalSaleId_fkey" ...
-- Note: Self-referencing FKs on partitioned tables require workarounds

-- ── Re-create inbound FKs from child tables ───────────────────────
-- NOTE: Standard FKs cannot reference partitioned tables in PG < 17.
-- Use application-level enforcement or triggers instead.
-- In PG 17+, you can reference partitioned tables directly.
--
-- For PG < 17 workaround, create check triggers:
-- Example:
-- CREATE OR REPLACE FUNCTION check_sale_exists()
-- RETURNS TRIGGER AS $$
-- BEGIN
--     IF NOT EXISTS (SELECT 1 FROM "Sale" WHERE id = NEW."saleId") THEN
--         RAISE EXCEPTION 'Sale % does not exist', NEW."saleId";
--     END IF;
--     RETURN NEW;
-- END;
-- $$ LANGUAGE plpgsql;
--
-- CREATE TRIGGER trg_saleitem_check_sale
--     BEFORE INSERT OR UPDATE ON "SaleItem"
--     FOR EACH ROW EXECUTE FUNCTION check_sale_exists();

-- ── Verify ────────────────────────────────────────────────────────
-- SELECT COUNT(*) FROM "Sale";
-- SELECT COUNT(*) FROM "Sale_old";
-- If counts match: DROP TABLE "Sale_old";

COMMIT;
