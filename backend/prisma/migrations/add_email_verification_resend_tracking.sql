-- Migration: Add email verification resend tracking
-- This table tracks resend attempts for email verification with daily limits

CREATE TABLE IF NOT EXISTS "EmailVerificationResend" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT gen_random_uuid()::text,
    "email" TEXT NOT NULL,
    "attemptDate" DATE NOT NULL DEFAULT CURRENT_DATE,
    "attemptCount" INTEGER NOT NULL DEFAULT 1,
    "lastAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Create index for efficient lookups
CREATE INDEX IF NOT EXISTS "EmailVerificationResend_email_attemptDate_idx" ON "EmailVerificationResend"("email", "attemptDate");

-- Create unique constraint to ensure one record per email per day
CREATE UNIQUE INDEX IF NOT EXISTS "EmailVerificationResend_email_attemptDate_key" ON "EmailVerificationResend"("email", "attemptDate");
