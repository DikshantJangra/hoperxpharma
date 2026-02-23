-- =====================================================
-- Migration: 007_add_gdpr_compliance.sql
-- Phase: 5.3 (Security & Compliance - Data Retention & Privacy)
-- Tasks: T5.3.1, T5.3.2, T5.3.3, T5.3.4, T5.3.5, T5.3.6
-- Description: Implement GDPR-compliant data deletion, anonymization, and consent tracking
-- =====================================================

-- Prerequisites:
-- 1. Backup database before running
-- 2. Test on staging environment first
-- 3. Ensure Patient and User tables exist
-- 4. Review data retention policies with legal team

-- =====================================================
-- T5.3.2: Add Patient.dataRetentionDate field
-- =====================================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'Patient' AND column_name = 'dataRetentionDate'
    ) THEN
        ALTER TABLE "Patient" ADD COLUMN "dataRetentionDate" TIMESTAMP(3);
        COMMENT ON COLUMN "Patient"."dataRetentionDate" IS 'Date after which patient data should be deleted/anonymized per retention policy';
    END IF;
END $$;

-- Add index for retention date queries
CREATE INDEX IF NOT EXISTS "Patient_dataRetentionDate_idx" ON "Patient"("dataRetentionDate") 
WHERE "dataRetentionDate" IS NOT NULL;

-- =====================================================
-- T5.3.5: Add consent tracking for data processing
-- =====================================================

CREATE TABLE IF NOT EXISTS "DataProcessingConsent" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    "patientId" TEXT NOT NULL,
    "consentType" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "granted" BOOLEAN DEFAULT false NOT NULL,
    "grantedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "consentText" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    
    CONSTRAINT "DataProcessingConsent_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE
);

COMMENT ON TABLE "DataProcessingConsent" IS 'Track patient consent for data processing (GDPR compliance)';
COMMENT ON COLUMN "DataProcessingConsent"."patientId" IS 'Patient who gave/revoked consent';
COMMENT ON COLUMN "DataProcessingConsent"."consentType" IS 'Type of consent (marketing, analytics, data_sharing, etc.)';
COMMENT ON COLUMN "DataProcessingConsent"."purpose" IS 'Purpose for which consent is requested';
COMMENT ON COLUMN "DataProcessingConsent"."granted" IS 'Whether consent is currently granted';
COMMENT ON COLUMN "DataProcessingConsent"."grantedAt" IS 'When consent was granted';
COMMENT ON COLUMN "DataProcessingConsent"."revokedAt" IS 'When consent was revoked';
COMMENT ON COLUMN "DataProcessingConsent"."expiresAt" IS 'When consent expires (if applicable)';
COMMENT ON COLUMN "DataProcessingConsent"."consentText" IS 'Exact text of consent shown to patient';
COMMENT ON COLUMN "DataProcessingConsent"."version" IS 'Version of consent text/policy';

-- Create indexes
CREATE INDEX IF NOT EXISTS "DataProcessingConsent_patientId_idx" ON "DataProcessingConsent"("patientId");
CREATE INDEX IF NOT EXISTS "DataProcessingConsent_consentType_idx" ON "DataProcessingConsent"("consentType");
CREATE INDEX IF NOT EXISTS "DataProcessingConsent_granted_idx" ON "DataProcessingConsent"("granted") WHERE "granted" = true;
CREATE INDEX IF NOT EXISTS "DataProcessingConsent_expiresAt_idx" ON "DataProcessingConsent"("expiresAt") WHERE "expiresAt" IS NOT NULL;

-- Add CHECK constraints
ALTER TABLE "DataProcessingConsent" 
ADD CONSTRAINT IF NOT EXISTS "DataProcessingConsent_consentType_not_empty" 
CHECK (LENGTH(TRIM("consentType")) > 0);

ALTER TABLE "DataProcessingConsent" 
ADD CONSTRAINT IF NOT EXISTS "DataProcessingConsent_purpose_not_empty" 
CHECK (LENGTH(TRIM("purpose")) > 0);

ALTER TABLE "DataProcessingConsent" 
ADD CONSTRAINT IF NOT EXISTS "DataProcessingConsent_grantedAt_when_granted" 
CHECK (("granted" = false) OR ("granted" = true AND "grantedAt" IS NOT NULL));

ALTER TABLE "DataProcessingConsent" 
ADD CONSTRAINT IF NOT EXISTS "DataProcessingConsent_revokedAt_when_not_granted" 
CHECK (("granted" = true) OR ("granted" = false AND "revokedAt" IS NOT NULL));

-- =====================================================
-- T5.3.4: Implement "right to be forgotten" workflow
-- =====================================================

CREATE TABLE IF NOT EXISTS "DataDeletionRequest" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    "patientId" TEXT NOT NULL,
    "requestedBy" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "status" TEXT DEFAULT 'pending' NOT NULL,
    "processedAt" TIMESTAMP(3),
    "processedBy" TEXT,
    "deletionType" TEXT DEFAULT 'anonymize' NOT NULL,
    "reason" TEXT,
    "retentionException" TEXT,
    "retentionExpiresAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    
    CONSTRAINT "DataDeletionRequest_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE,
    CONSTRAINT "DataDeletionRequest_requestedBy_fkey" FOREIGN KEY ("requestedBy") REFERENCES "User"("id") ON DELETE SET NULL,
    CONSTRAINT "DataDeletionRequest_processedBy_fkey" FOREIGN KEY ("processedBy") REFERENCES "User"("id") ON DELETE SET NULL
);

COMMENT ON TABLE "DataDeletionRequest" IS 'Track GDPR "right to be forgotten" deletion requests';
COMMENT ON COLUMN "DataDeletionRequest"."patientId" IS 'Patient whose data is to be deleted';
COMMENT ON COLUMN "DataDeletionRequest"."requestedBy" IS 'User who submitted the request';
COMMENT ON COLUMN "DataDeletionRequest"."status" IS 'Status: pending, approved, rejected, completed';
COMMENT ON COLUMN "DataDeletionRequest"."deletionType" IS 'Type: anonymize, hard_delete, archive';
COMMENT ON COLUMN "DataDeletionRequest"."retentionException" IS 'Legal reason for retention (if applicable)';
COMMENT ON COLUMN "DataDeletionRequest"."retentionExpiresAt" IS 'When retention exception expires';

-- Create indexes
CREATE INDEX IF NOT EXISTS "DataDeletionRequest_patientId_idx" ON "DataDeletionRequest"("patientId");
CREATE INDEX IF NOT EXISTS "DataDeletionRequest_status_idx" ON "DataDeletionRequest"("status");
CREATE INDEX IF NOT EXISTS "DataDeletionRequest_requestedAt_idx" ON "DataDeletionRequest"("requestedAt");
CREATE INDEX IF NOT EXISTS "DataDeletionRequest_processedAt_idx" ON "DataDeletionRequest"("processedAt");

-- Add CHECK constraints
ALTER TABLE "DataDeletionRequest" 
ADD CONSTRAINT IF NOT EXISTS "DataDeletionRequest_status_valid" 
CHECK ("status" IN ('pending', 'approved', 'rejected', 'completed', 'cancelled'));

ALTER TABLE "DataDeletionRequest" 
ADD CONSTRAINT IF NOT EXISTS "DataDeletionRequest_deletionType_valid" 
CHECK ("deletionType" IN ('anonymize', 'hard_delete', 'archive'));

ALTER TABLE "DataDeletionRequest" 
ADD CONSTRAINT IF NOT EXISTS "DataDeletionRequest_processedAt_when_completed" 
CHECK (("status" NOT IN ('completed', 'rejected')) OR "processedAt" IS NOT NULL);

-- =====================================================
-- T5.3.6: Create data export functionality
-- =====================================================

CREATE TABLE IF NOT EXISTS "DataExportRequest" (
    "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    "patientId" TEXT NOT NULL,
    "requestedBy" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "status" TEXT DEFAULT 'pending' NOT NULL,
    "format" TEXT DEFAULT 'json' NOT NULL,
    "includeHistory" BOOLEAN DEFAULT true NOT NULL,
    "includeDocuments" BOOLEAN DEFAULT true NOT NULL,
    "processedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "downloadUrl" TEXT,
    "fileSize" INTEGER,
    "errorMessage" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    
    CONSTRAINT "DataExportRequest_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE,
    CONSTRAINT "DataExportRequest_requestedBy_fkey" FOREIGN KEY ("requestedBy") REFERENCES "User"("id") ON DELETE SET NULL
);

COMMENT ON TABLE "DataExportRequest" IS 'Track GDPR data export requests';
COMMENT ON COLUMN "DataExportRequest"."patientId" IS 'Patient whose data is to be exported';
COMMENT ON COLUMN "DataExportRequest"."requestedBy" IS 'User who requested the export';
COMMENT ON COLUMN "DataExportRequest"."status" IS 'Status: pending, processing, completed, failed';
COMMENT ON COLUMN "DataExportRequest"."format" IS 'Export format: json, csv, pdf';
COMMENT ON COLUMN "DataExportRequest"."expiresAt" IS 'When the download link expires';
COMMENT ON COLUMN "DataExportRequest"."downloadUrl" IS 'Temporary URL for downloading export';

-- Create indexes
CREATE INDEX IF NOT EXISTS "DataExportRequest_patientId_idx" ON "DataExportRequest"("patientId");
CREATE INDEX IF NOT EXISTS "DataExportRequest_status_idx" ON "DataExportRequest"("status");
CREATE INDEX IF NOT EXISTS "DataExportRequest_requestedAt_idx" ON "DataExportRequest"("requestedAt");
CREATE INDEX IF NOT EXISTS "DataExportRequest_expiresAt_idx" ON "DataExportRequest"("expiresAt") WHERE "expiresAt" IS NOT NULL;

-- Add CHECK constraints
ALTER TABLE "DataExportRequest" 
ADD CONSTRAINT IF NOT EXISTS "DataExportRequest_status_valid" 
CHECK ("status" IN ('pending', 'processing', 'completed', 'failed', 'cancelled'));

ALTER TABLE "DataExportRequest" 
ADD CONSTRAINT IF NOT EXISTS "DataExportRequest_format_valid" 
CHECK ("format" IN ('json', 'csv', 'pdf', 'xml'));

ALTER TABLE "DataExportRequest" 
ADD CONSTRAINT IF NOT EXISTS "DataExportRequest_fileSize_positive" 
CHECK ("fileSize" IS NULL OR "fileSize" > 0);

-- =====================================================
-- T5.3.1 & T5.3.3: Anonymization functions
-- =====================================================

-- Function to anonymize patient data
CREATE OR REPLACE FUNCTION anonymize_patient_data(p_patient_id TEXT)
RETURNS JSONB AS $$
DECLARE
    v_patient RECORD;
    v_result JSONB;
    v_anonymized_count INTEGER := 0;
BEGIN
    -- Get patient record
    SELECT * INTO v_patient FROM "Patient" WHERE "id" = p_patient_id;
    
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Patient not found'
        );
    END IF;
    
    -- Anonymize patient data
    UPDATE "Patient"
    SET 
        "firstName" = 'ANONYMIZED',
        "lastName" = 'PATIENT',
        "phoneNumber" = 'ANONYMIZED',
        "email" = NULL,
        "dateOfBirth" = NULL,
        "gender" = NULL,
        "address" = NULL,
        "city" = NULL,
        "state" = NULL,
        "pincode" = NULL,
        "allergies" = NULL,
        "chronicConditions" = NULL,
        "medicalHistory" = NULL,
        "emergencyContactName" = NULL,
        "emergencyContactPhone" = NULL,
        "aadharNumber" = NULL,
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE "id" = p_patient_id;
    
    v_anonymized_count := v_anonymized_count + 1;
    
    -- Anonymize related prescriptions
    UPDATE "Prescription"
    SET 
        "notes" = 'ANONYMIZED',
        "diagnosis" = 'ANONYMIZED',
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE "patientId" = p_patient_id;
    
    v_anonymized_count := v_anonymized_count + (SELECT COUNT(*) FROM "Prescription" WHERE "patientId" = p_patient_id);
    
    -- Log anonymization
    INSERT INTO "AuditLog" ("action", "entityType", "entityId", "metadata", "createdAt")
    VALUES (
        'patient_anonymized',
        'Patient',
        p_patient_id,
        jsonb_build_object(
            'anonymizedCount', v_anonymized_count,
            'originalFirstName', v_patient."firstName",
            'originalLastName', v_patient."lastName"
        ),
        CURRENT_TIMESTAMP
    );
    
    RETURN jsonb_build_object(
        'success', true,
        'patientId', p_patient_id,
        'anonymizedCount', v_anonymized_count
    );
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION anonymize_patient_data IS 'Anonymize patient data for GDPR compliance';

-- Function to find patients eligible for anonymization
CREATE OR REPLACE FUNCTION find_patients_for_anonymization(
    p_retention_years INTEGER DEFAULT 7
) RETURNS TABLE (
    "patientId" TEXT,
    "firstName" TEXT,
    "lastName" TEXT,
    "lastVisit" TIMESTAMP(3),
    "daysSinceLastVisit" INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        p."id" AS "patientId",
        p."firstName",
        p."lastName",
        MAX(s."saleDate") AS "lastVisit",
        EXTRACT(DAY FROM CURRENT_TIMESTAMP - MAX(s."saleDate"))::INTEGER AS "daysSinceLastVisit"
    FROM "Patient" p
    LEFT JOIN "Sale" s ON s."patientId" = p."id"
    WHERE p."dataRetentionDate" IS NOT NULL 
    AND p."dataRetentionDate" < CURRENT_TIMESTAMP
    OR (
        p."dataRetentionDate" IS NULL 
        AND NOT EXISTS (
            SELECT 1 FROM "Sale" 
            WHERE "patientId" = p."id" 
            AND "saleDate" > CURRENT_TIMESTAMP - (p_retention_years || ' years')::INTERVAL
        )
    )
    GROUP BY p."id", p."firstName", p."lastName"
    HAVING MAX(s."saleDate") < CURRENT_TIMESTAMP - (p_retention_years || ' years')::INTERVAL
    OR MAX(s."saleDate") IS NULL;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION find_patients_for_anonymization IS 'Find patients eligible for anonymization based on retention policy';

-- Function to export patient data
CREATE OR REPLACE FUNCTION export_patient_data(
    p_patient_id TEXT,
    p_include_history BOOLEAN DEFAULT true
) RETURNS JSONB AS $$
DECLARE
    v_patient JSONB;
    v_prescriptions JSONB;
    v_sales JSONB;
    v_consents JSONB;
    v_result JSONB;
BEGIN
    -- Get patient data
    SELECT to_jsonb(p.*) INTO v_patient
    FROM "Patient" p
    WHERE p."id" = p_patient_id;
    
    IF v_patient IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Patient not found'
        );
    END IF;
    
    -- Get prescriptions
    IF p_include_history THEN
        SELECT jsonb_agg(to_jsonb(pr.*)) INTO v_prescriptions
        FROM "Prescription" pr
        WHERE pr."patientId" = p_patient_id;
        
        -- Get sales history
        SELECT jsonb_agg(to_jsonb(s.*)) INTO v_sales
        FROM "Sale" s
        WHERE s."patientId" = p_patient_id;
    END IF;
    
    -- Get consents
    SELECT jsonb_agg(to_jsonb(c.*)) INTO v_consents
    FROM "DataProcessingConsent" c
    WHERE c."patientId" = p_patient_id;
    
    -- Build result
    v_result := jsonb_build_object(
        'success', true,
        'exportedAt', CURRENT_TIMESTAMP,
        'patient', v_patient,
        'consents', COALESCE(v_consents, '[]'::jsonb)
    );
    
    IF p_include_history THEN
        v_result := v_result || jsonb_build_object(
            'prescriptions', COALESCE(v_prescriptions, '[]'::jsonb),
            'sales', COALESCE(v_sales, '[]'::jsonb)
        );
    END IF;
    
    RETURN v_result;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION export_patient_data IS 'Export all patient data for GDPR compliance';

-- =====================================================
-- Scheduled cleanup functions
-- =====================================================

-- Function to process pending deletion requests
CREATE OR REPLACE FUNCTION process_deletion_requests()
RETURNS INTEGER AS $$
DECLARE
    v_request RECORD;
    v_processed_count INTEGER := 0;
    v_result JSONB;
BEGIN
    FOR v_request IN 
        SELECT * FROM "DataDeletionRequest"
        WHERE "status" = 'approved'
        AND "processedAt" IS NULL
        ORDER BY "requestedAt"
    LOOP
        -- Anonymize or delete based on deletionType
        IF v_request."deletionType" = 'anonymize' THEN
            v_result := anonymize_patient_data(v_request."patientId");
            
            IF (v_result->>'success')::BOOLEAN THEN
                UPDATE "DataDeletionRequest"
                SET 
                    "status" = 'completed',
                    "processedAt" = CURRENT_TIMESTAMP,
                    "metadata" = v_result,
                    "updatedAt" = CURRENT_TIMESTAMP
                WHERE "id" = v_request."id";
                
                v_processed_count := v_processed_count + 1;
            END IF;
        END IF;
    END LOOP;
    
    RETURN v_processed_count;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION process_deletion_requests IS 'Process approved deletion requests (run as scheduled job)';

-- Function to clean up expired export requests
CREATE OR REPLACE FUNCTION cleanup_expired_exports(
    p_retention_days INTEGER DEFAULT 7
) RETURNS INTEGER AS $$
DECLARE
    v_deleted_count INTEGER;
BEGIN
    DELETE FROM "DataExportRequest"
    WHERE "status" = 'completed'
    AND "expiresAt" < CURRENT_TIMESTAMP;
    
    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
    
    RETURN v_deleted_count;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION cleanup_expired_exports IS 'Clean up expired export requests (run as scheduled job)';

-- =====================================================
-- Verification Queries
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE 'Verifying GDPR compliance implementation...';
    
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Patient' AND column_name = 'dataRetentionDate') THEN
        RAISE NOTICE '✓ dataRetentionDate column added to Patient';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'DataProcessingConsent') THEN
        RAISE NOTICE '✓ DataProcessingConsent table created';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'DataDeletionRequest') THEN
        RAISE NOTICE '✓ DataDeletionRequest table created';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'DataExportRequest') THEN
        RAISE NOTICE '✓ DataExportRequest table created';
    END IF;
    
    RAISE NOTICE 'Migration 007 completed successfully!';
END $$;

-- =====================================================
-- Usage Examples
-- =====================================================

-- Example 1: Find patients eligible for anonymization
-- SELECT * FROM find_patients_for_anonymization(7);

-- Example 2: Anonymize a patient
-- SELECT anonymize_patient_data('patient-id-here');

-- Example 3: Export patient data
-- SELECT export_patient_data('patient-id-here', true);

-- Example 4: Process deletion requests
-- SELECT process_deletion_requests();

-- Example 5: Clean up expired exports
-- SELECT cleanup_expired_exports(7);

-- Example 6: Create a deletion request
/*
INSERT INTO "DataDeletionRequest" ("patientId", "requestedBy", "deletionType", "reason")
VALUES ('patient-id', 'user-id', 'anonymize', 'Patient requested data deletion');
*/

-- Example 7: Create a data export request
/*
INSERT INTO "DataExportRequest" ("patientId", "requestedBy", "format", "includeHistory")
VALUES ('patient-id', 'user-id', 'json', true);
*/

-- =====================================================
-- Rollback Instructions
-- =====================================================

/*
-- To rollback this migration:

-- Drop functions
DROP FUNCTION IF EXISTS cleanup_expired_exports(INTEGER);
DROP FUNCTION IF EXISTS process_deletion_requests();
DROP FUNCTION IF EXISTS export_patient_data(TEXT, BOOLEAN);
DROP FUNCTION IF EXISTS find_patients_for_anonymization(INTEGER);
DROP FUNCTION IF EXISTS anonymize_patient_data(TEXT);

-- Drop tables
DROP TABLE IF EXISTS "DataExportRequest";
DROP TABLE IF EXISTS "DataDeletionRequest";
DROP TABLE IF EXISTS "DataProcessingConsent";

-- Drop column
ALTER TABLE "Patient" DROP COLUMN IF EXISTS "dataRetentionDate";
*/
