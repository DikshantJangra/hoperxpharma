-- ═══════════════════════════════════════════════════════════════════
-- Row-Level Security (RLS) Policies
-- Defense-in-depth: prevents cross-tenant data leakage at DB layer
--
-- Application sets: SET app.current_store_id = '<storeId>' per connection
-- ═══════════════════════════════════════════════════════════════════

-- ── Enable RLS on target tables ──────────────────────────────────

ALTER TABLE "Patient" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Sale" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InventoryBatch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Prescription" ENABLE ROW LEVEL SECURITY;

-- ── Patient ──────────────────────────────────────────────────────

CREATE POLICY patient_store_isolation ON "Patient"
    USING ("storeId" = current_setting('app.current_store_id', true))
    WITH CHECK ("storeId" = current_setting('app.current_store_id', true));

-- ── Sale ─────────────────────────────────────────────────────────

CREATE POLICY sale_store_isolation ON "Sale"
    USING ("storeId" = current_setting('app.current_store_id', true))
    WITH CHECK ("storeId" = current_setting('app.current_store_id', true));

-- ── InventoryBatch ───────────────────────────────────────────────

CREATE POLICY inventory_store_isolation ON "InventoryBatch"
    USING ("storeId" = current_setting('app.current_store_id', true))
    WITH CHECK ("storeId" = current_setting('app.current_store_id', true));

-- ── Prescription ─────────────────────────────────────────────────

CREATE POLICY prescription_store_isolation ON "Prescription"
    USING ("storeId" = current_setting('app.current_store_id', true))
    WITH CHECK ("storeId" = current_setting('app.current_store_id', true));

-- ═══════════════════════════════════════════════════════════════════
-- IMPORTANT: RLS only applies to non-superuser roles.
-- The application DB user must NOT be a superuser.
-- 
-- To bypass RLS for admin/migration scripts:
--   SET ROLE postgres;  -- or your superuser role
--
-- To test RLS:
--   SET app.current_store_id = 'store_abc123';
--   SELECT * FROM "Patient";  -- Should only return store_abc123 patients
--   SET app.current_store_id = 'store_xyz789';
--   SELECT * FROM "Patient";  -- Should only return store_xyz789 patients
-- ═══════════════════════════════════════════════════════════════════

-- ── Application Role (create if not exists) ──────────────────────
-- Uncomment and customize for your deployment:
--
-- DO $$
-- BEGIN
--     IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
--         CREATE ROLE app_user LOGIN PASSWORD 'your_password';
--     END IF;
-- END $$;
--
-- GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
-- ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;
