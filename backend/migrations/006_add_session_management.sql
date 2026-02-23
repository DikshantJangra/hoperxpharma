-- =====================================================
-- Migration: 006_add_session_management.sql
-- Phase: 5.2 (Security & Compliance - Auth Hardening)
-- Tasks: T5.2.9, T5.2.10, T5.4.6
-- Description: Implement session management with timeout and failed login tracking
-- =====================================================

-- Prerequisites:
-- 1. Backup database before running
-- 2. Test on staging environment first
-- 3. Ensure User table exists

-- =====================================================
-- T5.2.9: Implement session management with timeout
-- =====================================================

CREATE TABLE IF NOT EXISTS "Session" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL UNIQUE,
    "refreshToken" TEXT UNIQUE,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "deviceInfo" JSONB,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "refreshExpiresAt" TIMESTAMP(3),
    "lastActivityAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "isActive" BOOLEAN DEFAULT true NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "revokedBy" TEXT,
    "revokedReason" TEXT,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    
    CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE,
    CONSTRAINT "Session_revokedBy_fkey" FOREIGN KEY ("revokedBy") REFERENCES "User"("id") ON DELETE SET NULL
);

COMMENT ON TABLE "Session" IS 'User session management with timeout and revocation support';
COMMENT ON COLUMN "Session"."userId" IS 'User who owns this session';
COMMENT ON COLUMN "Session"."token" IS 'Session token (JWT or similar)';
COMMENT ON COLUMN "Session"."refreshToken" IS 'Refresh token for extending session';
COMMENT ON COLUMN "Session"."ipAddress" IS 'IP address from which session was created';
COMMENT ON COLUMN "Session"."userAgent" IS 'User-Agent string from session creation';
COMMENT ON COLUMN "Session"."deviceInfo" IS 'Additional device information (browser, OS, etc.)';
COMMENT ON COLUMN "Session"."expiresAt" IS 'When the session token expires';
COMMENT ON COLUMN "Session"."refreshExpiresAt" IS 'When the refresh token expires';
COMMENT ON COLUMN "Session"."lastActivityAt" IS 'Last time this session was used';
COMMENT ON COLUMN "Session"."isActive" IS 'Whether the session is currently active';
COMMENT ON COLUMN "Session"."revokedAt" IS 'When the session was revoked';
COMMENT ON COLUMN "Session"."revokedBy" IS 'User who revoked the session (for admin revocation)';
COMMENT ON COLUMN "Session"."revokedReason" IS 'Reason for session revocation';

-- Create indexes
CREATE INDEX IF NOT EXISTS "Session_userId_idx" ON "Session"("userId");
CREATE INDEX IF NOT EXISTS "Session_token_idx" ON "Session"("token");
CREATE INDEX IF NOT EXISTS "Session_refreshToken_idx" ON "Session"("refreshToken") WHERE "refreshToken" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "Session_expiresAt_idx" ON "Session"("expiresAt");
CREATE INDEX IF NOT EXISTS "Session_isActive_idx" ON "Session"("isActive") WHERE "isActive" = true;
CREATE INDEX IF NOT EXISTS "Session_userId_isActive_idx" ON "Session"("userId", "isActive") WHERE "isActive" = true;
CREATE INDEX IF NOT EXISTS "Session_lastActivityAt_idx" ON "Session"("lastActivityAt");

-- Add CHECK constraints
ALTER TABLE "Session" 
ADD CONSTRAINT IF NOT EXISTS "Session_expiresAt_future" 
CHECK ("expiresAt" > "createdAt");

ALTER TABLE "Session" 
ADD CONSTRAINT IF NOT EXISTS "Session_refreshExpiresAt_after_expiresAt" 
CHECK ("refreshExpiresAt" IS NULL OR "refreshExpiresAt" >= "expiresAt");

ALTER TABLE "Session" 
ADD CONSTRAINT IF NOT EXISTS "Session_revokedAt_after_createdAt" 
CHECK ("revokedAt" IS NULL OR "revokedAt" >= "createdAt");

ALTER TABLE "Session" 
ADD CONSTRAINT IF NOT EXISTS "Session_userAgent_length" 
CHECK (LENGTH("userAgent") <= 500);

-- =====================================================
-- T5.2.10: Add failed login attempt tracking
-- =====================================================

CREATE TABLE IF NOT EXISTS "FailedLoginAttempt" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    "email" TEXT NOT NULL,
    "userId" TEXT,
    "ipAddress" TEXT NOT NULL,
    "userAgent" TEXT,
    "attemptedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "failureReason" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    
    CONSTRAINT "FailedLoginAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL
);

COMMENT ON TABLE "FailedLoginAttempt" IS 'Track failed login attempts for security monitoring';
COMMENT ON COLUMN "FailedLoginAttempt"."email" IS 'Email address used in failed login attempt';
COMMENT ON COLUMN "FailedLoginAttempt"."userId" IS 'User ID if account exists';
COMMENT ON COLUMN "FailedLoginAttempt"."ipAddress" IS 'IP address from which attempt was made';
COMMENT ON COLUMN "FailedLoginAttempt"."userAgent" IS 'User-Agent string from attempt';
COMMENT ON COLUMN "FailedLoginAttempt"."attemptedAt" IS 'When the failed attempt occurred';
COMMENT ON COLUMN "FailedLoginAttempt"."failureReason" IS 'Reason for failure (invalid_password, account_locked, etc.)';
COMMENT ON COLUMN "FailedLoginAttempt"."metadata" IS 'Additional context about the attempt';

-- Create indexes
CREATE INDEX IF NOT EXISTS "FailedLoginAttempt_email_idx" ON "FailedLoginAttempt"("email");
CREATE INDEX IF NOT EXISTS "FailedLoginAttempt_userId_idx" ON "FailedLoginAttempt"("userId");
CREATE INDEX IF NOT EXISTS "FailedLoginAttempt_ipAddress_idx" ON "FailedLoginAttempt"("ipAddress");
CREATE INDEX IF NOT EXISTS "FailedLoginAttempt_attemptedAt_idx" ON "FailedLoginAttempt"("attemptedAt");
CREATE INDEX IF NOT EXISTS "FailedLoginAttempt_email_attemptedAt_idx" ON "FailedLoginAttempt"("email", "attemptedAt");
CREATE INDEX IF NOT EXISTS "FailedLoginAttempt_ipAddress_attemptedAt_idx" ON "FailedLoginAttempt"("ipAddress", "attemptedAt");

-- Add CHECK constraints
ALTER TABLE "FailedLoginAttempt" 
ADD CONSTRAINT IF NOT EXISTS "FailedLoginAttempt_email_format" 
CHECK ("email" ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$');

ALTER TABLE "FailedLoginAttempt" 
ADD CONSTRAINT IF NOT EXISTS "FailedLoginAttempt_userAgent_length" 
CHECK (LENGTH("userAgent") <= 500);

ALTER TABLE "FailedLoginAttempt" 
ADD CONSTRAINT IF NOT EXISTS "FailedLoginAttempt_failureReason_not_empty" 
CHECK (LENGTH(TRIM("failureReason")) > 0);

-- =====================================================
-- Create account lockout tracking table
-- =====================================================

CREATE TABLE IF NOT EXISTS "AccountLockout" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    "userId" TEXT NOT NULL UNIQUE,
    "lockedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "lockedUntil" TIMESTAMP(3) NOT NULL,
    "lockReason" TEXT NOT NULL,
    "failedAttemptCount" INTEGER DEFAULT 0 NOT NULL,
    "unlockedAt" TIMESTAMP(3),
    "unlockedBy" TEXT,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    
    CONSTRAINT "AccountLockout_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE,
    CONSTRAINT "AccountLockout_unlockedBy_fkey" FOREIGN KEY ("unlockedBy") REFERENCES "User"("id") ON DELETE SET NULL
);

COMMENT ON TABLE "AccountLockout" IS 'Track account lockouts due to failed login attempts';
COMMENT ON COLUMN "AccountLockout"."userId" IS 'User whose account is locked';
COMMENT ON COLUMN "AccountLockout"."lockedAt" IS 'When the account was locked';
COMMENT ON COLUMN "AccountLockout"."lockedUntil" IS 'When the lockout expires';
COMMENT ON COLUMN "AccountLockout"."lockReason" IS 'Reason for lockout';
COMMENT ON COLUMN "AccountLockout"."failedAttemptCount" IS 'Number of failed attempts that triggered lockout';
COMMENT ON COLUMN "AccountLockout"."unlockedAt" IS 'When the account was manually unlocked';
COMMENT ON COLUMN "AccountLockout"."unlockedBy" IS 'Admin who unlocked the account';

-- Create indexes
CREATE INDEX IF NOT EXISTS "AccountLockout_userId_idx" ON "AccountLockout"("userId");
CREATE INDEX IF NOT EXISTS "AccountLockout_lockedUntil_idx" ON "AccountLockout"("lockedUntil");
CREATE INDEX IF NOT EXISTS "AccountLockout_unlockedAt_idx" ON "AccountLockout"("unlockedAt") WHERE "unlockedAt" IS NULL;

-- Add CHECK constraints
ALTER TABLE "AccountLockout" 
ADD CONSTRAINT IF NOT EXISTS "AccountLockout_lockedUntil_after_lockedAt" 
CHECK ("lockedUntil" > "lockedAt");

ALTER TABLE "AccountLockout" 
ADD CONSTRAINT IF NOT EXISTS "AccountLockout_failedAttemptCount_positive" 
CHECK ("failedAttemptCount" >= 0);

-- =====================================================
-- T5.4.6: Session invalidation on password change
-- =====================================================

-- Create trigger to revoke all sessions on password change
CREATE OR REPLACE FUNCTION revoke_sessions_on_password_change()
RETURNS TRIGGER AS $$
BEGIN
    -- Check if password was changed
    IF NEW."password" IS DISTINCT FROM OLD."password" THEN
        -- Revoke all active sessions for this user
        UPDATE "Session"
        SET 
            "isActive" = false,
            "revokedAt" = CURRENT_TIMESTAMP,
            "revokedReason" = 'password_changed',
            "updatedAt" = CURRENT_TIMESTAMP
        WHERE "userId" = NEW."id" 
        AND "isActive" = true;
        
        -- Log to audit
        INSERT INTO "AuditLog" ("action", "entityType", "entityId", "userId", "metadata", "createdAt")
        VALUES (
            'password_changed_sessions_revoked',
            'User',
            NEW."id",
            NEW."id",
            jsonb_build_object(
                'revokedSessionCount', (SELECT COUNT(*) FROM "Session" WHERE "userId" = NEW."id" AND "revokedAt" = CURRENT_TIMESTAMP)
            ),
            CURRENT_TIMESTAMP
        );
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER user_password_change_revoke_sessions
AFTER UPDATE ON "User"
FOR EACH ROW
WHEN (NEW."password" IS DISTINCT FROM OLD."password")
EXECUTE FUNCTION revoke_sessions_on_password_change();

COMMENT ON FUNCTION revoke_sessions_on_password_change IS 'Automatically revoke all sessions when user password changes';

-- =====================================================
-- Helper Functions
-- =====================================================

-- Function to check if account is locked
CREATE OR REPLACE FUNCTION is_account_locked(p_user_id TEXT)
RETURNS BOOLEAN AS $$
DECLARE
    v_lockout RECORD;
BEGIN
    SELECT * INTO v_lockout
    FROM "AccountLockout"
    WHERE "userId" = p_user_id
    AND "unlockedAt" IS NULL
    AND "lockedUntil" > CURRENT_TIMESTAMP
    ORDER BY "lockedAt" DESC
    LIMIT 1;
    
    RETURN FOUND;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION is_account_locked IS 'Check if a user account is currently locked';

-- Function to get failed login count in time window
CREATE OR REPLACE FUNCTION get_failed_login_count(
    p_email TEXT,
    p_window_minutes INTEGER DEFAULT 15
) RETURNS INTEGER AS $$
DECLARE
    v_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_count
    FROM "FailedLoginAttempt"
    WHERE "email" = p_email
    AND "attemptedAt" > CURRENT_TIMESTAMP - (p_window_minutes || ' minutes')::INTERVAL;
    
    RETURN v_count;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION get_failed_login_count IS 'Get count of failed login attempts in time window';

-- Function to lock account after too many failed attempts
CREATE OR REPLACE FUNCTION lock_account_after_failed_attempts(
    p_user_id TEXT,
    p_max_attempts INTEGER DEFAULT 5,
    p_lockout_minutes INTEGER DEFAULT 30
) RETURNS BOOLEAN AS $$
DECLARE
    v_user RECORD;
    v_failed_count INTEGER;
BEGIN
    -- Get user email
    SELECT * INTO v_user FROM "User" WHERE "id" = p_user_id;
    
    IF NOT FOUND THEN
        RETURN false;
    END IF;
    
    -- Count recent failed attempts
    v_failed_count := get_failed_login_count(v_user."email", 15);
    
    -- Lock if threshold exceeded
    IF v_failed_count >= p_max_attempts THEN
        INSERT INTO "AccountLockout" (
            "userId",
            "lockedAt",
            "lockedUntil",
            "lockReason",
            "failedAttemptCount"
        ) VALUES (
            p_user_id,
            CURRENT_TIMESTAMP,
            CURRENT_TIMESTAMP + (p_lockout_minutes || ' minutes')::INTERVAL,
            format('Too many failed login attempts (%s in 15 minutes)', v_failed_count),
            v_failed_count
        )
        ON CONFLICT ("userId") DO UPDATE SET
            "lockedAt" = CURRENT_TIMESTAMP,
            "lockedUntil" = CURRENT_TIMESTAMP + (p_lockout_minutes || ' minutes')::INTERVAL,
            "lockReason" = format('Too many failed login attempts (%s in 15 minutes)', v_failed_count),
            "failedAttemptCount" = v_failed_count,
            "unlockedAt" = NULL,
            "unlockedBy" = NULL,
            "updatedAt" = CURRENT_TIMESTAMP;
        
        RETURN true;
    END IF;
    
    RETURN false;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION lock_account_after_failed_attempts IS 'Lock account if too many failed login attempts';

-- Function to clean up expired sessions
CREATE OR REPLACE FUNCTION cleanup_expired_sessions(
    p_retention_days INTEGER DEFAULT 90
) RETURNS INTEGER AS $$
DECLARE
    v_deleted_count INTEGER;
BEGIN
    DELETE FROM "Session"
    WHERE "expiresAt" < CURRENT_TIMESTAMP - (p_retention_days || ' days')::INTERVAL
    AND "isActive" = false;
    
    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
    
    RETURN v_deleted_count;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION cleanup_expired_sessions IS 'Clean up old expired sessions (run as scheduled job)';

-- Function to clean up old failed login attempts
CREATE OR REPLACE FUNCTION cleanup_failed_login_attempts(
    p_retention_days INTEGER DEFAULT 90
) RETURNS INTEGER AS $$
DECLARE
    v_deleted_count INTEGER;
BEGIN
    DELETE FROM "FailedLoginAttempt"
    WHERE "attemptedAt" < CURRENT_TIMESTAMP - (p_retention_days || ' days')::INTERVAL;
    
    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
    
    RETURN v_deleted_count;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION cleanup_failed_login_attempts IS 'Clean up old failed login attempts (run as scheduled job)';

-- Function to revoke all sessions for a user
CREATE OR REPLACE FUNCTION revoke_all_user_sessions(
    p_user_id TEXT,
    p_revoked_by TEXT DEFAULT NULL,
    p_reason TEXT DEFAULT 'manual_revocation'
) RETURNS INTEGER AS $$
DECLARE
    v_revoked_count INTEGER;
BEGIN
    UPDATE "Session"
    SET 
        "isActive" = false,
        "revokedAt" = CURRENT_TIMESTAMP,
        "revokedBy" = p_revoked_by,
        "revokedReason" = p_reason,
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE "userId" = p_user_id
    AND "isActive" = true;
    
    GET DIAGNOSTICS v_revoked_count = ROW_COUNT;
    
    -- Log to audit
    INSERT INTO "AuditLog" ("action", "entityType", "entityId", "userId", "metadata", "createdAt")
    VALUES (
        'sessions_revoked',
        'User',
        p_user_id,
        COALESCE(p_revoked_by, p_user_id),
        jsonb_build_object(
            'revokedCount', v_revoked_count,
            'reason', p_reason
        ),
        CURRENT_TIMESTAMP
    );
    
    RETURN v_revoked_count;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION revoke_all_user_sessions IS 'Revoke all active sessions for a user';

-- =====================================================
-- Verification Queries
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE 'Verifying session management implementation...';
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'Session') THEN
        RAISE NOTICE '✓ Session table created';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'FailedLoginAttempt') THEN
        RAISE NOTICE '✓ FailedLoginAttempt table created';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'AccountLockout') THEN
        RAISE NOTICE '✓ AccountLockout table created';
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'user_password_change_revoke_sessions') THEN
        RAISE NOTICE '✓ Password change trigger created';
    END IF;
    
    RAISE NOTICE 'Migration 006 completed successfully!';
END $$;

-- =====================================================
-- Usage Examples
-- =====================================================

-- Example 1: Check if account is locked
-- SELECT is_account_locked('user-id-here');

-- Example 2: Get failed login count
-- SELECT get_failed_login_count('user@example.com', 15);

-- Example 3: Lock account after failed attempts
-- SELECT lock_account_after_failed_attempts('user-id-here', 5, 30);

-- Example 4: Revoke all sessions for a user
-- SELECT revoke_all_user_sessions('user-id-here', 'admin-id-here', 'security_concern');

-- Example 5: Clean up expired sessions
-- SELECT cleanup_expired_sessions(90);

-- Example 6: Clean up old failed login attempts
-- SELECT cleanup_failed_login_attempts(90);

-- Example 7: View active sessions for a user
-- SELECT * FROM "Session" WHERE "userId" = 'user-id-here' AND "isActive" = true;

-- Example 8: View recent failed login attempts
-- SELECT * FROM "FailedLoginAttempt" 
-- WHERE "attemptedAt" > CURRENT_TIMESTAMP - INTERVAL '1 hour'
-- ORDER BY "attemptedAt" DESC;

-- =====================================================
-- Rollback Instructions
-- =====================================================

/*
-- To rollback this migration:

-- Drop functions
DROP FUNCTION IF EXISTS revoke_all_user_sessions(TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS cleanup_failed_login_attempts(INTEGER);
DROP FUNCTION IF EXISTS cleanup_expired_sessions(INTEGER);
DROP FUNCTION IF EXISTS lock_account_after_failed_attempts(TEXT, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS get_failed_login_count(TEXT, INTEGER);
DROP FUNCTION IF EXISTS is_account_locked(TEXT);
DROP FUNCTION IF EXISTS revoke_sessions_on_password_change();

-- Drop trigger
DROP TRIGGER IF EXISTS user_password_change_revoke_sessions ON "User";

-- Drop tables
DROP TABLE IF EXISTS "AccountLockout";
DROP TABLE IF EXISTS "FailedLoginAttempt";
DROP TABLE IF EXISTS "Session";
*/
