-- ═══════════════════════════════════════════════════════════════════
-- Partition: gst_ledger_entries by date (monthly)
-- 1 inbound FK (GSTPeriodSnapshot) — needs special handling
-- Regulatory: never delete, lock filed periods
--
-- ⚠️ Run on staging first.
-- ═══════════════════════════════════════════════════════════════════

BEGIN;

CREATE TABLE "gst_ledger_entries_partitioned" (
    id               TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "storeId"        TEXT NOT NULL,
    date             TIMESTAMPTZ NOT NULL DEFAULT now(),
    "eventId"        TEXT NOT NULL,
    "eventType"      TEXT NOT NULL,
    "hsnCode"        TEXT NOT NULL,
    "taxableValue"   DECIMAL(12,2) NOT NULL,
    "cgstAmount"     DECIMAL(10,2) NOT NULL DEFAULT 0,
    "sgstAmount"     DECIMAL(10,2) NOT NULL DEFAULT 0,
    "igstAmount"     DECIMAL(10,2) NOT NULL DEFAULT 0,
    "cessAmount"     DECIMAL(10,2) NOT NULL DEFAULT 0,
    "itcEligible"    BOOLEAN NOT NULL DEFAULT false,
    "itcStatus"      TEXT NOT NULL DEFAULT 'INELIGIBLE',
    "placeOfSupply"  TEXT,
    reconciled       BOOLEAN NOT NULL DEFAULT false,
    "periodSnapshotId" TEXT,
    "createdAt"      TIMESTAMPTZ NOT NULL DEFAULT now(),
    "updatedAt"      TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (id, date)
) PARTITION BY RANGE (date);

-- Monthly partitions
CREATE TABLE "gst_ledger_2025_01" PARTITION OF "gst_ledger_entries_partitioned" FOR VALUES FROM ('2025-01-01') TO ('2025-02-01');
CREATE TABLE "gst_ledger_2025_02" PARTITION OF "gst_ledger_entries_partitioned" FOR VALUES FROM ('2025-02-01') TO ('2025-03-01');
CREATE TABLE "gst_ledger_2025_03" PARTITION OF "gst_ledger_entries_partitioned" FOR VALUES FROM ('2025-03-01') TO ('2025-04-01');
CREATE TABLE "gst_ledger_2025_04" PARTITION OF "gst_ledger_entries_partitioned" FOR VALUES FROM ('2025-04-01') TO ('2025-05-01');
CREATE TABLE "gst_ledger_2025_05" PARTITION OF "gst_ledger_entries_partitioned" FOR VALUES FROM ('2025-05-01') TO ('2025-06-01');
CREATE TABLE "gst_ledger_2025_06" PARTITION OF "gst_ledger_entries_partitioned" FOR VALUES FROM ('2025-06-01') TO ('2025-07-01');
CREATE TABLE "gst_ledger_2025_07" PARTITION OF "gst_ledger_entries_partitioned" FOR VALUES FROM ('2025-07-01') TO ('2025-08-01');
CREATE TABLE "gst_ledger_2025_08" PARTITION OF "gst_ledger_entries_partitioned" FOR VALUES FROM ('2025-08-01') TO ('2025-09-01');
CREATE TABLE "gst_ledger_2025_09" PARTITION OF "gst_ledger_entries_partitioned" FOR VALUES FROM ('2025-09-01') TO ('2025-10-01');
CREATE TABLE "gst_ledger_2025_10" PARTITION OF "gst_ledger_entries_partitioned" FOR VALUES FROM ('2025-10-01') TO ('2025-11-01');
CREATE TABLE "gst_ledger_2025_11" PARTITION OF "gst_ledger_entries_partitioned" FOR VALUES FROM ('2025-11-01') TO ('2025-12-01');
CREATE TABLE "gst_ledger_2025_12" PARTITION OF "gst_ledger_entries_partitioned" FOR VALUES FROM ('2025-12-01') TO ('2026-01-01');
CREATE TABLE "gst_ledger_2026_01" PARTITION OF "gst_ledger_entries_partitioned" FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE "gst_ledger_2026_02" PARTITION OF "gst_ledger_entries_partitioned" FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
CREATE TABLE "gst_ledger_2026_03" PARTITION OF "gst_ledger_entries_partitioned" FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');
CREATE TABLE "gst_ledger_default" PARTITION OF "gst_ledger_entries_partitioned" DEFAULT;

-- Indexes
CREATE INDEX "gst_ledger_part_storeId_date" ON "gst_ledger_entries_partitioned" ("storeId", date);
CREATE INDEX "gst_ledger_part_eventId_eventType" ON "gst_ledger_entries_partitioned" ("eventId", "eventType");
CREATE INDEX "gst_ledger_part_hsnCode" ON "gst_ledger_entries_partitioned" ("hsnCode");
CREATE INDEX "gst_ledger_part_itcStatus" ON "gst_ledger_entries_partitioned" ("itcStatus");
CREATE INDEX "gst_ledger_part_storeId_date_eventType" ON "gst_ledger_entries_partitioned" ("storeId", date, "eventType");

-- Migrate
INSERT INTO "gst_ledger_entries_partitioned" SELECT * FROM "gst_ledger_entries";

-- Swap
ALTER TABLE "gst_ledger_entries" RENAME TO "gst_ledger_entries_old";
ALTER TABLE "gst_ledger_entries_partitioned" RENAME TO "gst_ledger_entries";

-- FKs
ALTER TABLE "gst_ledger_entries" ADD CONSTRAINT "gst_ledger_entries_storeId_fkey"
    FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON DELETE CASCADE;
ALTER TABLE "gst_ledger_entries" ADD CONSTRAINT "gst_ledger_entries_periodSnapshotId_fkey"
    FOREIGN KEY ("periodSnapshotId") REFERENCES "GSTPeriodSnapshot"(id);

-- Verify & cleanup
-- SELECT COUNT(*) FROM "gst_ledger_entries"; vs "gst_ledger_entries_old"
-- If OK: DROP TABLE "gst_ledger_entries_old";

COMMIT;
