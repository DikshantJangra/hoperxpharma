-- ═══════════════════════════════════════════════════════════════════
-- Partition: AccessLog by createdAt (monthly)
-- Simplest candidate — 0 inbound FK references
-- Retention: 90 days hot, 2 years cold
--
-- ⚠️ Run on staging first. Requires brief lock during swap.
-- ═══════════════════════════════════════════════════════════════════

BEGIN;

-- 1. Create partitioned table (PK includes partition key)
CREATE TABLE "AccessLog_partitioned" (
    id          TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "userId"    TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "userAgent" TEXT,
    "deviceInfo" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "geolocation" JSONB,
    "loginMethod" TEXT,
    PRIMARY KEY (id, "createdAt")
) PARTITION BY RANGE ("createdAt");

-- 2. Create monthly partitions (extend as needed)
CREATE TABLE "AccessLog_2025_01" PARTITION OF "AccessLog_partitioned"
    FOR VALUES FROM ('2025-01-01') TO ('2025-02-01');
CREATE TABLE "AccessLog_2025_02" PARTITION OF "AccessLog_partitioned"
    FOR VALUES FROM ('2025-02-01') TO ('2025-03-01');
CREATE TABLE "AccessLog_2025_03" PARTITION OF "AccessLog_partitioned"
    FOR VALUES FROM ('2025-03-01') TO ('2025-04-01');
CREATE TABLE "AccessLog_2025_04" PARTITION OF "AccessLog_partitioned"
    FOR VALUES FROM ('2025-04-01') TO ('2025-05-01');
CREATE TABLE "AccessLog_2025_05" PARTITION OF "AccessLog_partitioned"
    FOR VALUES FROM ('2025-05-01') TO ('2025-06-01');
CREATE TABLE "AccessLog_2025_06" PARTITION OF "AccessLog_partitioned"
    FOR VALUES FROM ('2025-06-01') TO ('2025-07-01');
CREATE TABLE "AccessLog_2025_07" PARTITION OF "AccessLog_partitioned"
    FOR VALUES FROM ('2025-07-01') TO ('2025-08-01');
CREATE TABLE "AccessLog_2025_08" PARTITION OF "AccessLog_partitioned"
    FOR VALUES FROM ('2025-08-01') TO ('2025-09-01');
CREATE TABLE "AccessLog_2025_09" PARTITION OF "AccessLog_partitioned"
    FOR VALUES FROM ('2025-09-01') TO ('2025-10-01');
CREATE TABLE "AccessLog_2025_10" PARTITION OF "AccessLog_partitioned"
    FOR VALUES FROM ('2025-10-01') TO ('2025-11-01');
CREATE TABLE "AccessLog_2025_11" PARTITION OF "AccessLog_partitioned"
    FOR VALUES FROM ('2025-11-01') TO ('2025-12-01');
CREATE TABLE "AccessLog_2025_12" PARTITION OF "AccessLog_partitioned"
    FOR VALUES FROM ('2025-12-01') TO ('2026-01-01');
CREATE TABLE "AccessLog_2026_01" PARTITION OF "AccessLog_partitioned"
    FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE "AccessLog_2026_02" PARTITION OF "AccessLog_partitioned"
    FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
CREATE TABLE "AccessLog_2026_03" PARTITION OF "AccessLog_partitioned"
    FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');
-- Default partition for anything outside defined ranges
CREATE TABLE "AccessLog_default" PARTITION OF "AccessLog_partitioned" DEFAULT;

-- 3. Recreate indexes on partitioned table
CREATE INDEX "AccessLog_part_userId_createdAt" ON "AccessLog_partitioned" ("userId", "createdAt");
CREATE INDEX "AccessLog_part_eventType_createdAt" ON "AccessLog_partitioned" ("eventType", "createdAt");
CREATE INDEX "AccessLog_part_loginMethod_createdAt" ON "AccessLog_partitioned" ("loginMethod", "createdAt");

-- 4. Migrate data
INSERT INTO "AccessLog_partitioned" SELECT * FROM "AccessLog";

-- 5. Swap tables (brief exclusive lock)
ALTER TABLE "AccessLog" RENAME TO "AccessLog_old";
ALTER TABLE "AccessLog_partitioned" RENAME TO "AccessLog";

-- 6. Re-add FK constraint
ALTER TABLE "AccessLog" ADD CONSTRAINT "AccessLog_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"(id);

-- 7. Verify row count matches
-- SELECT COUNT(*) FROM "AccessLog";
-- SELECT COUNT(*) FROM "AccessLog_old";
-- If counts match: DROP TABLE "AccessLog_old";

COMMIT;
