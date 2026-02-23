-- ═══════════════════════════════════════════════════════════════════
-- Phase 4: Clean Partitioning for Empty Tables (Sale, gst_ledger_entries)
-- Version with TRIGGER-based referential integrity
-- ═══════════════════════════════════════════════════════════════════

BEGIN;

-- ── 1. Preparation: Trigger Function ───────────────────────────────
CREATE OR REPLACE FUNCTION check_sale_exists()
RETURNS TRIGGER AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM "Sale" WHERE id = NEW."saleId") THEN
        RAISE EXCEPTION 'Referenced Sale (id=%) does not exist', NEW."saleId";
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION check_original_sale_exists()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW."originalSaleId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Sale" WHERE id = NEW."originalSaleId") THEN
        RAISE EXCEPTION 'Referenced Original Sale (id=%) does not exist', NEW."originalSaleId";
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION check_related_sale_exists()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW."relatedSaleId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Sale" WHERE id = NEW."relatedSaleId") THEN
        RAISE EXCEPTION 'Referenced Related Sale (id=%) does not exist', NEW."relatedSaleId";
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ── 2. Partition "Sale" ──────────────────────────────────────────────

-- Drop ALL inbound FKs
ALTER TABLE "MarginLedger" DROP CONSTRAINT IF EXISTS "MarginLedger_saleId_fkey";
ALTER TABLE "Sale" DROP CONSTRAINT IF EXISTS "Sale_originalSaleId_fkey";
ALTER TABLE "SaleItem" DROP CONSTRAINT IF EXISTS "SaleItem_saleId_fkey";
ALTER TABLE "PaymentSplit" DROP CONSTRAINT IF EXISTS "PaymentSplit_saleId_fkey";
ALTER TABLE "InvoiceAllocation" DROP CONSTRAINT IF EXISTS "InvoiceAllocation_saleId_fkey";
ALTER TABLE "SaleRefund" DROP CONSTRAINT IF EXISTS "SaleRefund_originalSaleId_fkey";
ALTER TABLE "Dispense" DROP CONSTRAINT IF EXISTS "Dispense_saleId_fkey";
ALTER TABLE "Claim" DROP CONSTRAINT IF EXISTS "Claim_relatedSaleId_fkey";
ALTER TABLE "ScanAudit" DROP CONSTRAINT IF EXISTS "ScanAudit_saleId_fkey";
ALTER TABLE "FEFODeviation" DROP CONSTRAINT IF EXISTS "FEFODeviation_saleId_fkey";

-- Drop the empty table
DROP TABLE IF EXISTS "Sale";

-- Create partitioned table
CREATE TABLE "Sale" (
    id                   TEXT NOT NULL,
    "storeId"            TEXT NOT NULL,
    "invoiceNumber"      TEXT NOT NULL,
    "invoiceType"        "InvoiceType" NOT NULL DEFAULT 'RECEIPT',
    "patientId"          TEXT,
    subtotal             DECIMAL(10,2) NOT NULL,
    "discountAmount"     DECIMAL(10,2) NOT NULL DEFAULT 0,
    "taxAmount"          DECIMAL(10,2) NOT NULL,
    "roundOff"           DECIMAL(5,2) NOT NULL DEFAULT 0,
    total                DECIMAL(10,2) NOT NULL,
    "originalSaleId"     TEXT,
    "creditReason"       TEXT,
    "soldBy"             TEXT NOT NULL,
    "createdAt"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"          TIMESTAMP(3) NOT NULL,
    "deletedAt"          TIMESTAMP(3),
    status               "SaleStatus" NOT NULL DEFAULT 'COMPLETED',
    "prescriptionId"     TEXT,
    attachments          JSONB,
    balance              DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "paymentStatus"      "PaymentStatus" NOT NULL DEFAULT 'PAID',
    "dispenseForPatientId" TEXT,
    "dispenseId"         TEXT,
    "buyerGstin"         TEXT,
    "placeOfSupply"      TEXT,
    "cessAmount"         DECIMAL(10,2) NOT NULL DEFAULT 0,
    "cgstAmount"         DECIMAL(10,2) NOT NULL DEFAULT 0,
    "gstrCategory"       TEXT,
    "igstAmount"         DECIMAL(10,2) NOT NULL DEFAULT 0,
    "isIgst"             BOOLEAN NOT NULL DEFAULT false,
    "sgstAmount"         DECIMAL(10,2) NOT NULL DEFAULT 0,
    "taxableAmount"      DECIMAL(10,2) NOT NULL DEFAULT 0,
    "expectedPaymentDate" TIMESTAMP(3),
    notes                TEXT,
    PRIMARY KEY (id, "createdAt")
) PARTITION BY RANGE ("createdAt");

-- Create partitions
CREATE TABLE "Sale_2024" PARTITION OF "Sale" FOR VALUES FROM ('2024-01-01') TO ('2025-01-01');
CREATE TABLE "Sale_2025" PARTITION OF "Sale" FOR VALUES FROM ('2025-01-01') TO ('2026-01-01');
CREATE TABLE "Sale_2026" PARTITION OF "Sale" FOR VALUES FROM ('2026-01-01') TO ('2027-01-01');
CREATE TABLE "Sale_default" PARTITION OF "Sale" DEFAULT;

-- Re-create Indexes
CREATE INDEX "Sale_storeId_createdAt_status_idx" ON "Sale" ("storeId", "createdAt", status);
CREATE INDEX "Sale_storeId_patientId_createdAt_idx" ON "Sale" ("storeId", "patientId", "createdAt");
CREATE INDEX "Sale_soldBy_createdAt_idx" ON "Sale" ("soldBy", "createdAt");
CREATE INDEX "Sale_patientId_createdAt_idx" ON "Sale" ("patientId", "createdAt");
CREATE UNIQUE INDEX "Sale_storeId_invoiceNumber_key" ON "Sale" ("storeId", "invoiceNumber", "createdAt");

-- Re-create Outbound FKs
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "Prescription"(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_dispenseForPatientId_fkey" FOREIGN KEY ("dispenseForPatientId") REFERENCES "Patient"(id) ON UPDATE CASCADE ON DELETE SET NULL;

-- ── 3. Apply Triggers for Inbound Referential Integrity ───────────

CREATE TRIGGER trg_saleitem_sale_check BEFORE INSERT OR UPDATE ON "SaleItem" FOR EACH ROW EXECUTE FUNCTION check_sale_exists();
CREATE TRIGGER trg_paymentsplit_sale_check BEFORE INSERT OR UPDATE ON "PaymentSplit" FOR EACH ROW EXECUTE FUNCTION check_sale_exists();
CREATE TRIGGER trg_marginledger_sale_check BEFORE INSERT OR UPDATE ON "MarginLedger" FOR EACH ROW EXECUTE FUNCTION check_sale_exists();
CREATE TRIGGER trg_invoiceallocation_sale_check BEFORE INSERT OR UPDATE ON "InvoiceAllocation" FOR EACH ROW EXECUTE FUNCTION check_sale_exists();
CREATE TRIGGER trg_dispense_sale_check BEFORE INSERT OR UPDATE ON "Dispense" FOR EACH ROW EXECUTE FUNCTION check_sale_exists();
CREATE TRIGGER trg_scanaudit_sale_check BEFORE INSERT OR UPDATE ON "ScanAudit" FOR EACH ROW EXECUTE FUNCTION check_sale_exists();
CREATE TRIGGER trg_fefodeviation_sale_check BEFORE INSERT OR UPDATE ON "FEFODeviation" FOR EACH ROW EXECUTE FUNCTION check_sale_exists();

CREATE TRIGGER trg_salerefund_sale_check BEFORE INSERT OR UPDATE ON "SaleRefund" FOR EACH ROW EXECUTE FUNCTION check_original_sale_exists();
CREATE TRIGGER trg_sale_self_check BEFORE INSERT OR UPDATE ON "Sale" FOR EACH ROW EXECUTE FUNCTION check_original_sale_exists();
CREATE TRIGGER trg_claim_sale_check BEFORE INSERT OR UPDATE ON "Claim" FOR EACH ROW EXECUTE FUNCTION check_related_sale_exists();

-- Enable RLS
ALTER TABLE "Sale" ENABLE ROW LEVEL SECURITY;
CREATE POLICY sale_store_isolation ON "Sale"
    USING ("storeId" = current_setting('app.current_store_id', true))
    WITH CHECK ("storeId" = current_setting('app.current_store_id', true));

-- ── 4. Partition "gst_ledger_entries" ──────────────────────────────
DROP TABLE IF EXISTS "gst_ledger_entries";

CREATE TABLE "gst_ledger_entries" (
    id               TEXT NOT NULL,
    "storeId"        TEXT NOT NULL,
    date             TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eventId"        TEXT NOT NULL,
    "eventType"      "GSTEventType" NOT NULL,
    "hsnCode"        TEXT NOT NULL,
    "taxableValue"   DECIMAL(12,2) NOT NULL,
    "cgstAmount"     DECIMAL(10,2) NOT NULL DEFAULT 0,
    "sgstAmount"     DECIMAL(10,2) NOT NULL DEFAULT 0,
    "igstAmount"     DECIMAL(10,2) NOT NULL DEFAULT 0,
    "cessAmount"     DECIMAL(10,2) NOT NULL DEFAULT 0,
    "itcEligible"    BOOLEAN NOT NULL DEFAULT false,
    "itcStatus"      "GSTItcStatus" NOT NULL DEFAULT 'INELIGIBLE',
    "placeOfSupply"  TEXT,
    reconciled       BOOLEAN NOT NULL DEFAULT false,
    "periodSnapshotId" TEXT,
    "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"      TIMESTAMP(3) NOT NULL,
    "processedAt"    TIMESTAMP(3),
    PRIMARY KEY (id, date)
) PARTITION BY RANGE (date);

CREATE TABLE "gst_ledger_2025_01" PARTITION OF "gst_ledger_entries" FOR VALUES FROM ('2025-01-01') TO ('2025-02-01');
CREATE TABLE "gst_ledger_2025_02" PARTITION OF "gst_ledger_entries" FOR VALUES FROM ('2025-02-01') TO ('2025-03-01');
CREATE TABLE "gst_ledger_default" PARTITION OF "gst_ledger_entries" DEFAULT;

ALTER TABLE "gst_ledger_entries" ADD CONSTRAINT "gst_ledger_entries_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE "gst_ledger_entries" ADD CONSTRAINT "gst_ledger_entries_periodSnapshotId_fkey" FOREIGN KEY ("periodSnapshotId") REFERENCES "gst_period_snapshots"(id) ON UPDATE CASCADE ON DELETE SET NULL;

COMMIT;
