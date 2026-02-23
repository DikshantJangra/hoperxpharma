-- Migration: Add Immutability Triggers
-- Phase 6.2 - Inventory & Accounting Integrity
-- T6.2.1: GSTLedgerEntry immutability trigger
-- Generated: 2024-02-21

-- ============================================================================
-- GSTLEDGERENTRY IMMUTABILITY (T6.2.1)
-- ============================================================================
-- Note: GSTLedgerEntry model doesn't exist in current schema
-- This is a placeholder for when it's added
-- Uncomment when GSTLedgerEntry model is created

/*
-- Prevent updates to GSTLedgerEntry
CREATE OR REPLACE FUNCTION prevent_gst_ledger_update()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'GSTLedgerEntry records are immutable and cannot be updated. Create a new entry instead.';
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER gst_ledger_immutable_update
BEFORE UPDATE ON "GSTLedgerEntry"
FOR EACH ROW
EXECUTE FUNCTION prevent_gst_ledger_update();

-- Prevent deletes to GSTLedgerEntry
CREATE OR REPLACE FUNCTION prevent_gst_ledger_delete()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'GSTLedgerEntry records are immutable and cannot be deleted. Use soft delete or mark as void instead.';
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER gst_ledger_immutable_delete
BEFORE DELETE ON "GSTLedgerEntry"
FOR EACH ROW
EXECUTE FUNCTION prevent_gst_ledger_delete();
*/

-- ============================================================================
-- AUDITLOG FOR SALE SOFT-DELETIONS (T5.2.1)
-- ============================================================================

-- Trigger to log Sale soft-deletions to AuditLog
CREATE OR REPLACE FUNCTION log_sale_soft_delete()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW."deletedAt" IS NOT NULL AND OLD."deletedAt" IS NULL THEN
        INSERT INTO "AuditLog" (
            id,
            "storeId",
            "userId",
            action,
            "entityType",
            "entityId",
            changes,
            "ipAddress",
            "createdAt"
        ) VALUES (
            gen_random_uuid()::text,
            NEW."storeId",
            NEW."soldBy", -- Using soldBy as userId
            'SOFT_DELETE',
            'Sale',
            NEW.id,
            jsonb_build_object(
                'deletedAt', NEW."deletedAt",
                'invoiceNumber', NEW."invoiceNumber",
                'total', NEW.total
            ),
            NULL, -- IP address would need to come from application context
            NOW()
        );
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER sale_soft_delete_audit
AFTER UPDATE ON "Sale"
FOR EACH ROW
WHEN (NEW."deletedAt" IS NOT NULL AND OLD."deletedAt" IS NULL)
EXECUTE FUNCTION log_sale_soft_delete();

-- ============================================================================
-- AUDITLOG FOR PATIENT DATA MODIFICATIONS (T5.2.2)
-- ============================================================================

-- Trigger to log Patient sensitive data modifications
CREATE OR REPLACE FUNCTION log_patient_modification()
RETURNS TRIGGER AS $$
DECLARE
    changes_json jsonb;
    user_id text;
BEGIN
    -- Build changes JSON for sensitive fields
    changes_json := jsonb_build_object();
    
    IF TG_OP = 'UPDATE' THEN
        IF OLD.allergies IS DISTINCT FROM NEW.allergies THEN
            changes_json := changes_json || jsonb_build_object('allergies', jsonb_build_object('old', OLD.allergies, 'new', NEW.allergies));
        END IF;
        
        IF OLD."chronicConditions" IS DISTINCT FROM NEW."chronicConditions" THEN
            changes_json := changes_json || jsonb_build_object('chronicConditions', jsonb_build_object('old', OLD."chronicConditions", 'new', NEW."chronicConditions"));
        END IF;
        
        IF OLD.email IS DISTINCT FROM NEW.email THEN
            changes_json := changes_json || jsonb_build_object('email', jsonb_build_object('old', OLD.email, 'new', NEW.email));
        END IF;
        
        IF OLD."phoneNumber" IS DISTINCT FROM NEW."phoneNumber" THEN
            changes_json := changes_json || jsonb_build_object('phoneNumber', jsonb_build_object('old', OLD."phoneNumber", 'new', NEW."phoneNumber"));
        END IF;
        
        -- Only log if there are actual changes to sensitive fields
        IF changes_json != '{}'::jsonb THEN
            -- Try to get user from current_setting, fallback to system
            BEGIN
                user_id := current_setting('app.current_user_id', true);
            EXCEPTION WHEN OTHERS THEN
                user_id := 'system';
            END;
            
            INSERT INTO "AuditLog" (
                id,
                "storeId",
                "userId",
                action,
                "entityType",
                "entityId",
                changes,
                "ipAddress",
                "createdAt"
            ) VALUES (
                gen_random_uuid()::text,
                NEW."storeId",
                COALESCE(user_id, 'system'),
                'UPDATE_SENSITIVE',
                'Patient',
                NEW.id,
                changes_json,
                NULL,
                NOW()
            );
        END IF;
    ELSIF TG_OP = 'INSERT' THEN
        -- Log patient creation
        BEGIN
            user_id := current_setting('app.current_user_id', true);
        EXCEPTION WHEN OTHERS THEN
            user_id := 'system';
        END;
        
        INSERT INTO "AuditLog" (
            id,
            "storeId",
            "userId",
            action,
            "entityType",
            "entityId",
            changes,
            "ipAddress",
            "createdAt"
        ) VALUES (
            gen_random_uuid()::text,
            NEW."storeId",
            COALESCE(user_id, 'system'),
            'CREATE',
            'Patient',
            NEW.id,
            jsonb_build_object(
                'firstName', NEW."firstName",
                'lastName', NEW."lastName",
                'phoneNumber', NEW."phoneNumber"
            ),
            NULL,
            NOW()
        );
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER patient_modification_audit
AFTER INSERT OR UPDATE ON "Patient"
FOR EACH ROW
EXECUTE FUNCTION log_patient_modification();

-- ============================================================================
-- AUDITLOG FOR PRESCRIPTION MODIFICATIONS (T5.2.3)
-- ============================================================================

-- Trigger to log Prescription modifications
CREATE OR REPLACE FUNCTION log_prescription_modification()
RETURNS TRIGGER AS $$
DECLARE
    changes_json jsonb;
    user_id text;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        changes_json := jsonb_build_object();
        
        IF OLD.status IS DISTINCT FROM NEW.status THEN
            changes_json := changes_json || jsonb_build_object('status', jsonb_build_object('old', OLD.status, 'new', NEW.status));
        END IF;
        
        IF OLD."deletedAt" IS DISTINCT FROM NEW."deletedAt" THEN
            changes_json := changes_json || jsonb_build_object('deletedAt', jsonb_build_object('old', OLD."deletedAt", 'new', NEW."deletedAt"));
        END IF;
        
        IF changes_json != '{}'::jsonb THEN
            BEGIN
                user_id := current_setting('app.current_user_id', true);
            EXCEPTION WHEN OTHERS THEN
                user_id := 'system';
            END;
            
            INSERT INTO "AuditLog" (
                id,
                "storeId",
                "userId",
                action,
                "entityType",
                "entityId",
                changes,
                "ipAddress",
                "createdAt"
            ) VALUES (
                gen_random_uuid()::text,
                NEW."storeId",
                COALESCE(user_id, 'system'),
                'UPDATE',
                'Prescription',
                NEW.id,
                changes_json,
                NULL,
                NOW()
            );
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER prescription_modification_audit
AFTER UPDATE ON "Prescription"
FOR EACH ROW
EXECUTE FUNCTION log_prescription_modification();

-- ============================================================================
-- STOCK MOVEMENT VALIDATION (T6.2.8)
-- ============================================================================

-- Trigger to validate stock movements
CREATE OR REPLACE FUNCTION validate_stock_movement()
RETURNS TRIGGER AS $$
DECLARE
    current_stock int;
BEGIN
    -- Get current stock for the batch
    SELECT "quantityInStock" INTO current_stock
    FROM "InventoryBatch"
    WHERE id = NEW."batchId";
    
    -- For negative movements (sales, adjustments), ensure sufficient stock
    IF NEW.quantity < 0 THEN
        IF current_stock + NEW.quantity < 0 THEN
            RAISE EXCEPTION 'Insufficient stock. Current: %, Requested: %', current_stock, ABS(NEW.quantity);
        END IF;
    END IF;
    
    -- Ensure quantity is not zero
    IF NEW.quantity = 0 THEN
        RAISE EXCEPTION 'Stock movement quantity cannot be zero';
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER stock_movement_validation
BEFORE INSERT ON "StockMovement"
FOR EACH ROW
EXECUTE FUNCTION validate_stock_movement();

-- ============================================================================
-- ROLLBACK INSTRUCTIONS
-- ============================================================================
-- To rollback this migration:
-- DROP TRIGGER IF EXISTS sale_soft_delete_audit ON "Sale";
-- DROP FUNCTION IF EXISTS log_sale_soft_delete();
-- DROP TRIGGER IF EXISTS patient_modification_audit ON "Patient";
-- DROP FUNCTION IF EXISTS log_patient_modification();
-- DROP TRIGGER IF EXISTS prescription_modification_audit ON "Prescription";
-- DROP FUNCTION IF EXISTS log_prescription_modification();
-- DROP TRIGGER IF EXISTS stock_movement_validation ON "StockMovement";
-- DROP FUNCTION IF EXISTS validate_stock_movement();
