-- =====================================================
-- Migration: 005_add_magiclink_security.sql
-- Phase: 5.2 (Security & Compliance - Auth Hardening)
-- Tasks: T5.2.5, T5.2.6, T5.2.7, T5.2.8
-- Description: Enhance MagicLink security with user tracking, IP/UA binding, and rate limiting
-- =====================================================

-- Prerequisites:
-- 1. Backup database before running
-- 2. Test on staging environment first
-- 3. Ensure User table exists

-- =====================================================
-- T5.2.5: Add userId FK to MagicLink for tracking
-- =====================================================

-- Add userId column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'MagicLink' AND column_name = 'userId'
    ) THEN
        ALTER TABLE "MagicLink" ADD COLUMN "userId" TEXT;
        COMMENT ON COLUMN "MagicLink"."userId" IS 'User ID associated with this magic link (for tracking)';
    END IF;
END $$;

-- Add foreign key constraint
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE constraint_name = 'MagicLink_userId_fkey'
    ) THEN
        ALTER TABLE "MagicLink" 
        ADD CONSTRAINT "MagicLink_userId_fkey" 
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL;
    END IF;
END $$;

-- Add index for performance
CREATE INDEX IF NOT EXISTS "MagicLink_userId_idx" ON "MagicLink"("userId");

-- =====================================================
-- T5.2.6: Add IP address binding
-- =====================================================

-- Add ipAddress column
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'MagicLink' AND column_name = 'ipAddress'
    ) THEN
        ALTER TABLE "MagicLink" ADD COLUMN "ipAddress" TEXT;
        COMMENT ON COLUMN "MagicLink"."ipAddress" IS 'IP address from which the magic link was requested';
    END IF;
END $$;

-- Add CHECK constraint for IP format (IPv4 or IPv6)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.constraint_column_usage 
        WHERE constraint_name = 'MagicLink_ipAddress_format'
    ) THEN
        ALTER TABLE "MagicLink" 
        ADD CONSTRAINT "MagicLink_ipAddress_format" 
        CHECK (
            "ipAddress" IS NULL OR
            "ipAddress" ~ '^((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$' OR -- IPv4
            "ipAddress" ~ '^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$' -- IPv6 (simplified)
        );
    END IF;
END $$;

-- =====================================================
-- T5.2.7: Add User-Agent binding
-- =====================================================

-- Add userAgent column
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'MagicLink' AND column_name = 'userAgent'
    ) THEN
        ALTER TABLE "MagicLink" ADD COLUMN "userAgent" TEXT;
        COMMENT ON COLUMN "MagicLink"."userAgent" IS 'User-Agent string from which the magic link was requested';
    END IF;
END $$;

-- Add length constraint
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.constraint_column_usage 
        WHERE constraint_name = 'MagicLink_userAgent_length'
    ) THEN
        ALTER TABLE "MagicLink" 
        ADD CONSTRAINT "MagicLink_userAgent_length" 
        CHECK (LENGTH("userAgent") <= 500);
    END IF;
END $$;

-- =====================================================
-- T5.2.8: Add rate limiting tracking
-- =====================================================

-- Add attemptCount column
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'MagicLink' AND column_name = 'attemptCount'
    ) THEN
        ALTER TABLE "MagicLink" ADD COLUMN "attemptCount" INTEGER DEFAULT 0 NOT NULL;
        COMMENT ON COLUMN "MagicLink"."attemptCount" IS 'Number of times this magic link has been attempted';
    END IF;
END $$;

-- Add lastAttemptAt column
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'MagicLink' AND column_name = 'lastAttemptAt'
    ) THEN
        ALTER TABLE "MagicLink" ADD COLUMN "lastAttemptAt" TIMESTAMP(3);
        COMMENT ON COLUMN "MagicLink"."lastAttemptAt" IS 'Timestamp of the last attempt to use this magic link';
    END IF;
END $$;

-- Add CHECK constraint for attempt count
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.constraint_column_usage 
        WHERE constraint_name = 'MagicLink_attemptCount_positive'
    ) THEN
        ALTER TABLE "MagicLink" 
        ADD CONSTRAINT "MagicLink_attemptCount_positive" 
        CHECK ("attemptCount" >= 0);
    END IF;
END $$;

-- =====================================================
-- Create rate limiting table for email/IP tracking
-- =====================================================

CREATE TABLE IF NOT EXISTS "MagicLinkRateLimit" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    "email" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "requestCount" INTEGER DEFAULT 1 NOT NULL,
    "windowStart" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "lastRequestAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "blockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

COMMENT ON TABLE "MagicLinkRateLimit" IS 'Rate limiting tracking for magic link requests per email/IP combination';
COMMENT ON COLUMN "MagicLinkRateLimit"."email" IS 'Email address requesting magic links';
COMMENT ON COLUMN "MagicLinkRateLimit"."ipAddress" IS 'IP address from which requests are made';
COMMENT ON COLUMN "MagicLinkRateLimit"."requestCount" IS 'Number of requests in current window';
COMMENT ON COLUMN "MagicLinkRateLimit"."windowStart" IS 'Start of current rate limit window';
COMMENT ON COLUMN "MagicLinkRateLimit"."lastRequestAt" IS 'Timestamp of last request';
COMMENT ON COLUMN "MagicLinkRateLimit"."blockedUntil" IS 'Timestamp until which requests are blocked (if rate limit exceeded)';

-- Create indexes
CREATE INDEX IF NOT EXISTS "MagicLinkRateLimit_email_idx" ON "MagicLinkRateLimit"("email");
CREATE INDEX IF NOT EXISTS "MagicLinkRateLimit_ipAddress_idx" ON "MagicLinkRateLimit"("ipAddress");
CREATE INDEX IF NOT EXISTS "MagicLinkRateLimit_email_ipAddress_idx" ON "MagicLinkRateLimit"("email", "ipAddress");
CREATE INDEX IF NOT EXISTS "MagicLinkRateLimit_blockedUntil_idx" ON "MagicLinkRateLimit"("blockedUntil") WHERE "blockedUntil" IS NOT NULL;

-- Add CHECK constraints
ALTER TABLE "MagicLinkRateLimit" 
ADD CONSTRAINT IF NOT EXISTS "MagicLinkRateLimit_requestCount_positive" 
CHECK ("requestCount" > 0);

ALTER TABLE "MagicLinkRateLimit" 
ADD CONSTRAINT IF NOT EXISTS "MagicLinkRateLimit_email_format" 
CHECK ("email" ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$');

-- =====================================================
-- Create function to check rate limit
-- =====================================================

CREATE OR REPLACE FUNCTION check_magiclink_rate_limit(
    p_email TEXT,
    p_ip_address TEXT,
    p_max_requests INTEGER DEFAULT 5,
    p_window_minutes INTEGER DEFAULT 15,
    p_block_minutes INTEGER DEFAULT 60
) RETURNS JSONB AS $$
DECLARE
    v_record RECORD;
    v_allowed BOOLEAN;
    v_message TEXT;
    v_retry_after INTEGER;
BEGIN
    -- Get or create rate limit record
    SELECT * INTO v_record
    FROM "MagicLinkRateLimit"
    WHERE "email" = p_email AND "ipAddress" = p_ip_address
    FOR UPDATE;

    -- Check if blocked
    IF v_record."blockedUntil" IS NOT NULL AND v_record."blockedUntil" > CURRENT_TIMESTAMP THEN
        v_retry_after := EXTRACT(EPOCH FROM (v_record."blockedUntil" - CURRENT_TIMESTAMP))::INTEGER;
        RETURN jsonb_build_object(
            'allowed', false,
            'reason', 'rate_limit_exceeded',
            'message', 'Too many requests. Please try again later.',
            'retryAfter', v_retry_after,
            'blockedUntil', v_record."blockedUntil"
        );
    END IF;

    -- Check if window has expired
    IF v_record IS NULL OR 
       v_record."windowStart" < CURRENT_TIMESTAMP - (p_window_minutes || ' minutes')::INTERVAL THEN
        -- Create new window or reset existing
        INSERT INTO "MagicLinkRateLimit" ("email", "ipAddress", "requestCount", "windowStart", "lastRequestAt")
        VALUES (p_email, p_ip_address, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT ON CONSTRAINT "MagicLinkRateLimit_pkey"
        DO UPDATE SET
            "requestCount" = 1,
            "windowStart" = CURRENT_TIMESTAMP,
            "lastRequestAt" = CURRENT_TIMESTAMP,
            "blockedUntil" = NULL,
            "updatedAt" = CURRENT_TIMESTAMP;

        RETURN jsonb_build_object(
            'allowed', true,
            'requestCount', 1,
            'maxRequests', p_max_requests,
            'windowMinutes', p_window_minutes
        );
    END IF;

    -- Check if limit exceeded
    IF v_record."requestCount" >= p_max_requests THEN
        -- Block for specified duration
        UPDATE "MagicLinkRateLimit"
        SET 
            "blockedUntil" = CURRENT_TIMESTAMP + (p_block_minutes || ' minutes')::INTERVAL,
            "updatedAt" = CURRENT_TIMESTAMP
        WHERE "email" = p_email AND "ipAddress" = p_ip_address;

        RETURN jsonb_build_object(
            'allowed', false,
            'reason', 'rate_limit_exceeded',
            'message', format('Maximum %s requests per %s minutes exceeded. Blocked for %s minutes.', 
                            p_max_requests, p_window_minutes, p_block_minutes),
            'retryAfter', p_block_minutes * 60,
            'blockedUntil', CURRENT_TIMESTAMP + (p_block_minutes || ' minutes')::INTERVAL
        );
    END IF;

    -- Increment counter
    UPDATE "MagicLinkRateLimit"
    SET 
        "requestCount" = "requestCount" + 1,
        "lastRequestAt" = CURRENT_TIMESTAMP,
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE "email" = p_email AND "ipAddress" = p_ip_address;

    RETURN jsonb_build_object(
        'allowed', true,
        'requestCount', v_record."requestCount" + 1,
        'maxRequests', p_max_requests,
        'windowMinutes', p_window_minutes
    );
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION check_magiclink_rate_limit IS 'Check if magic link request is allowed based on rate limiting rules';

-- =====================================================
-- Create function to clean up old rate limit records
-- =====================================================

CREATE OR REPLACE FUNCTION cleanup_magiclink_rate_limits(
    p_retention_days INTEGER DEFAULT 30
) RETURNS INTEGER AS $$
DECLARE
    v_deleted_count INTEGER;
BEGIN
    DELETE FROM "MagicLinkRateLimit"
    WHERE "updatedAt" < CURRENT_TIMESTAMP - (p_retention_days || ' days')::INTERVAL
    AND ("blockedUntil" IS NULL OR "blockedUntil" < CURRENT_TIMESTAMP);

    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
    
    RETURN v_deleted_count;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION cleanup_magiclink_rate_limits IS 'Clean up old rate limit records (run as scheduled job)';

-- =====================================================
-- Create trigger to update MagicLink attemptCount
-- =====================================================

CREATE OR REPLACE FUNCTION increment_magiclink_attempt()
RETURNS TRIGGER AS $$
BEGIN
    -- This trigger should be called from application code when a magic link is used
    -- It increments the attempt count and updates lastAttemptAt
    NEW."attemptCount" = COALESCE(OLD."attemptCount", 0) + 1;
    NEW."lastAttemptAt" = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Note: This trigger is commented out because attempt tracking should be done in application code
-- Uncomment if you want automatic tracking on UPDATE
-- CREATE TRIGGER magiclink_attempt_tracking
-- BEFORE UPDATE ON "MagicLink"
-- FOR EACH ROW
-- WHEN (NEW."used" = true AND OLD."used" = false)
-- EXECUTE FUNCTION increment_magiclink_attempt();

-- =====================================================
-- Add indexes for performance
-- =====================================================

CREATE INDEX IF NOT EXISTS "MagicLink_ipAddress_idx" ON "MagicLink"("ipAddress");
CREATE INDEX IF NOT EXISTS "MagicLink_createdAt_idx" ON "MagicLink"("createdAt");
CREATE INDEX IF NOT EXISTS "MagicLink_expiresAt_idx" ON "MagicLink"("expiresAt");
CREATE INDEX IF NOT EXISTS "MagicLink_used_idx" ON "MagicLink"("used") WHERE "used" = false;

-- =====================================================
-- Verification Queries
-- =====================================================

-- Check new columns exist
DO $$
BEGIN
    RAISE NOTICE 'Verifying MagicLink security enhancements...';
    
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'MagicLink' AND column_name = 'userId') THEN
        RAISE NOTICE '✓ userId column added';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'MagicLink' AND column_name = 'ipAddress') THEN
        RAISE NOTICE '✓ ipAddress column added';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'MagicLink' AND column_name = 'userAgent') THEN
        RAISE NOTICE '✓ userAgent column added';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'MagicLink' AND column_name = 'attemptCount') THEN
        RAISE NOTICE '✓ attemptCount column added';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'MagicLinkRateLimit') THEN
        RAISE NOTICE '✓ MagicLinkRateLimit table created';
    END IF;
    
    RAISE NOTICE 'Migration 005 completed successfully!';
END $$;

-- =====================================================
-- Usage Examples
-- =====================================================

-- Example 1: Check rate limit before creating magic link
-- SELECT check_magiclink_rate_limit('user@example.com', '192.168.1.1');

-- Example 2: Check rate limit with custom limits
-- SELECT check_magiclink_rate_limit('user@example.com', '192.168.1.1', 3, 10, 30);

-- Example 3: Clean up old rate limit records
-- SELECT cleanup_magiclink_rate_limits(30);

-- Example 4: View current rate limits
-- SELECT * FROM "MagicLinkRateLimit" WHERE "blockedUntil" > CURRENT_TIMESTAMP;

-- =====================================================
-- Rollback Instructions
-- =====================================================

/*
-- To rollback this migration:

-- Drop rate limit table and functions
DROP FUNCTION IF EXISTS cleanup_magiclink_rate_limits(INTEGER);
DROP FUNCTION IF EXISTS check_magiclink_rate_limit(TEXT, TEXT, INTEGER, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS increment_magiclink_attempt();
DROP TABLE IF EXISTS "MagicLinkRateLimit";

-- Drop indexes
DROP INDEX IF EXISTS "MagicLink_userId_idx";
DROP INDEX IF EXISTS "MagicLink_ipAddress_idx";
DROP INDEX IF EXISTS "MagicLink_createdAt_idx";
DROP INDEX IF EXISTS "MagicLink_expiresAt_idx";
DROP INDEX IF EXISTS "MagicLink_used_idx";

-- Drop constraints
ALTER TABLE "MagicLink" DROP CONSTRAINT IF EXISTS "MagicLink_userId_fkey";
ALTER TABLE "MagicLink" DROP CONSTRAINT IF EXISTS "MagicLink_ipAddress_format";
ALTER TABLE "MagicLink" DROP CONSTRAINT IF EXISTS "MagicLink_userAgent_length";
ALTER TABLE "MagicLink" DROP CONSTRAINT IF EXISTS "MagicLink_attemptCount_positive";

-- Drop columns
ALTER TABLE "MagicLink" DROP COLUMN IF EXISTS "userId";
ALTER TABLE "MagicLink" DROP COLUMN IF EXISTS "ipAddress";
ALTER TABLE "MagicLink" DROP COLUMN IF EXISTS "userAgent";
ALTER TABLE "MagicLink" DROP COLUMN IF EXISTS "attemptCount";
ALTER TABLE "MagicLink" DROP COLUMN IF EXISTS "lastAttemptAt";
*/
