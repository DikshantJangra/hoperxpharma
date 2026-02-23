-- ═══════════════════════════════════════════════════════════════════
-- Phase 4: Clean Partitioning for Empty Tables (StockMovement)
-- ═══════════════════════════════════════════════════════════════════

BEGIN;

-- Drop the empty table
DROP TABLE IF EXISTS "StockMovement";

-- Create partitioned table with exact types
CREATE TABLE "StockMovement" (
    id               TEXT NOT NULL,
    "batchId"        TEXT NOT NULL,
    "movementType"   TEXT NOT NULL,
    quantity         INTEGER NOT NULL,
    reason           TEXT,
    "referenceType"  TEXT,
    "referenceId"    TEXT,
    "userId"         TEXT,
    "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "baseUnitQuantity" DECIMAL(12,3),
    "movementUnit"   TEXT,
    "originalQuantity" INTEGER,
    "processedAt"    TIMESTAMP(3),
    PRIMARY KEY (id, "createdAt")
) PARTITION BY RANGE ("createdAt");

-- Monthly partitions 2025
CREATE TABLE "StockMovement_2025_01" PARTITION OF "StockMovement" FOR VALUES FROM ('2025-01-01') TO ('2025-02-01');
CREATE TABLE "StockMovement_2025_02" PARTITION OF "StockMovement" FOR VALUES FROM ('2025-02-01') TO ('2025-03-01');
CREATE TABLE "StockMovement_2025_03" PARTITION OF "StockMovement" FOR VALUES FROM ('2025-03-01') TO ('2025-04-01');
CREATE TABLE "StockMovement_default" PARTITION OF "StockMovement" DEFAULT;

-- Indexes
CREATE INDEX "StockMovement_batchId_createdAt_idx" ON "StockMovement" ("batchId", "createdAt");
CREATE INDEX "StockMovement_referenceType_referenceId_idx" ON "StockMovement" ("referenceType", "referenceId");
CREATE INDEX "StockMovement_userId_createdAt_idx" ON "StockMovement" ("userId", "createdAt");

-- FK
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_batchId_fkey"
    FOREIGN KEY ("batchId") REFERENCES "InventoryBatch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- Enable RLS
ALTER TABLE "StockMovement" ENABLE ROW LEVEL SECURITY;
-- Note: StockMovement doesn't have storeId, it's scoped via batchId -> InventoryBatch
-- But for partition-level RLS, we'd need to join.
-- For now, we'll use a policy that checks batch existence
CREATE POLICY stock_movement_isolation ON "StockMovement"
    USING (EXISTS (SELECT 1 FROM "InventoryBatch" WHERE id = "batchId" AND "storeId" = current_setting('app.current_store_id', true)));

COMMIT;
