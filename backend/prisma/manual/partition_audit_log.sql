-- ═══════════════════════════════════════════════════════════════════
-- Partition: AuditLog by createdAt (monthly)
-- 0 inbound FK references — safe to partition
-- Legal requirement: never delete, use cold storage for old partitions
--
-- ⚠️ Run on staging first. Requires brief lock during swap.
-- ═══════════════════════════════════════════════════════════════════

BEGIN;

-- 1. Create partitioned table
CREATE TABLE "AuditLog_partitioned" (
    id          TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "storeId"   TEXT NOT NULL,
    "userId"    TEXT,
    action      TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId"  TEXT NOT NULL,
    changes     JSONB,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
    metadata    JSONB,
    PRIMARY KEY (id, "createdAt")
) PARTITION BY RANGE ("createdAt");

-- 2. Monthly partitions
CREATE TABLE "AuditLog_2025_01" PARTITION OF "AuditLog_partitioned" FOR VALUES FROM ('2025-01-01') TO ('2025-02-01');
CREATE TABLE "AuditLog_2025_02" PARTITION OF "AuditLog_partitioned" FOR VALUES FROM ('2025-02-01') TO ('2025-03-01');
CREATE TABLE "AuditLog_2025_03" PARTITION OF "AuditLog_partitioned" FOR VALUES FROM ('2025-03-01') TO ('2025-04-01');
CREATE TABLE "AuditLog_2025_04" PARTITION OF "AuditLog_partitioned" FOR VALUES FROM ('2025-04-01') TO ('2025-05-01');
CREATE TABLE "AuditLog_2025_05" PARTITION OF "AuditLog_partitioned" FOR VALUES FROM ('2025-05-01') TO ('2025-06-01');
CREATE TABLE "AuditLog_2025_06" PARTITION OF "AuditLog_partitioned" FOR VALUES FROM ('2025-06-01') TO ('2025-07-01');
CREATE TABLE "AuditLog_2025_07" PARTITION OF "AuditLog_partitioned" FOR VALUES FROM ('2025-07-01') TO ('2025-08-01');
CREATE TABLE "AuditLog_2025_08" PARTITION OF "AuditLog_partitioned" FOR VALUES FROM ('2025-08-01') TO ('2025-09-01');
CREATE TABLE "AuditLog_2025_09" PARTITION OF "AuditLog_partitioned" FOR VALUES FROM ('2025-09-01') TO ('2025-10-01');
CREATE TABLE "AuditLog_2025_10" PARTITION OF "AuditLog_partitioned" FOR VALUES FROM ('2025-10-01') TO ('2025-11-01');
CREATE TABLE "AuditLog_2025_11" PARTITION OF "AuditLog_partitioned" FOR VALUES FROM ('2025-11-01') TO ('2025-12-01');
CREATE TABLE "AuditLog_2025_12" PARTITION OF "AuditLog_partitioned" FOR VALUES FROM ('2025-12-01') TO ('2026-01-01');
CREATE TABLE "AuditLog_2026_01" PARTITION OF "AuditLog_partitioned" FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE "AuditLog_2026_02" PARTITION OF "AuditLog_partitioned" FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
CREATE TABLE "AuditLog_2026_03" PARTITION OF "AuditLog_partitioned" FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');
CREATE TABLE "AuditLog_default" PARTITION OF "AuditLog_partitioned" DEFAULT;

-- 3. Indexes
CREATE INDEX "AuditLog_part_storeId_userId_createdAt" ON "AuditLog_partitioned" ("storeId", "userId", "createdAt");
CREATE INDEX "AuditLog_part_storeId_entityType_entityId" ON "AuditLog_partitioned" ("storeId", "entityType", "entityId");
CREATE INDEX "AuditLog_part_entityType_entityId_createdAt" ON "AuditLog_partitioned" ("entityType", "entityId", "createdAt");

-- 4. Migrate data
INSERT INTO "AuditLog_partitioned" SELECT * FROM "AuditLog";

-- 5. Swap
ALTER TABLE "AuditLog" RENAME TO "AuditLog_old";
ALTER TABLE "AuditLog_partitioned" RENAME TO "AuditLog";

-- 6. FKs
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_storeId_fkey"
    FOREIGN KEY ("storeId") REFERENCES "Store"(id) ON DELETE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"(id);

-- 7. Verify: SELECT COUNT(*) FROM "AuditLog"; vs "AuditLog_old"
-- If OK: DROP TABLE "AuditLog_old";

COMMIT;
