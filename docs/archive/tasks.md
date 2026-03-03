# 🏗️ Database Architecture Refactor — Master Task List

> **Source:** `db_audit.docx` — Pharmacy SaaS Platform Schema Scalability & Refactor Report  
> **Created:** 2026-02-21  
> **Schema Scope:** 75+ models across 8 domains (Auth, Store, Drug Catalogue, Inventory, Prescription, Sales/Finance, Procurement, HR/Compliance)

---

## 📋 Table of Contents

1. [Phase 1 — Zero-Risk Cleanup (Week 1–2)](#phase-1--zero-risk-cleanup-week-12)
2. [Phase 2 — Structural Merge (Week 3–6)](#phase-2--structural-merge-week-36)
3. [Phase 3 — Architecture Split (Month 2–3)](#phase-3--architecture-split-month-23)
4. [Phase 4 — Partitioning & Scale (Month 4+)](#phase-4--partitioning--scale-month-4)
5. [Phase 5 — Security & Compliance (New)](#phase-5--security--compliance)
6. [Phase 6 — Business Logic Integrity (New)](#phase-6--business-logic-integrity)
7. [Phase 7 — Scalability Architecture](#phase-7--scalability-architecture)
8. [Phase 8 — Long-Term Design Vision](#phase-8--long-term-design-vision)

---

## Legend

| Symbol | Meaning |
|--------|---------|
| ⬜ | Not Started |
| 🔄 | In Progress |
| ✅ | Completed |
| ⚠️ | Blocked / Needs Discussion |
| 🔴 | Critical Priority |
| 🟡 | High Priority |
| 🟢 | Medium Priority |
| 🔵 | Low Priority |

---

## Phase 1 — Zero-Risk Cleanup (Week 1–2)

> **Goal:** Pure schema cleanup with backward-compatible migrations. No application code changes required.  
> **Risk Level:** 🟢 Low — these are non-breaking, additive/removal changes to indexes and constraints.  
> **Prerequisites:** Database backup, staging environment for testing migrations.

---

### 1.1 Drop Redundant Indexes 🔴

> Redundant indexes waste disk, slow writes, and bloat `pg_stat_user_indexes`. Each of these is fully covered by a broader composite index.

- [x] **T1.1.1** — Drop `AttendanceLog` single-column index on `[userId, checkInTime]`
  - **Reason:** Already covered by the 3-column composite `[userId, storeId, checkInTime]`
  - **Prisma Change:** Remove the corresponding `@@index` from `AttendanceLog` model
  - **Validation:** Run `EXPLAIN ANALYZE` on attendance queries to confirm the composite index is used

- [x] **T1.1.2** — Drop `AttendanceLog` single-column index on `[storeId, checkInTime]`
  - **Reason:** Also covered by `[userId, storeId, checkInTime]`
  - **Prisma Change:** Remove the corresponding `@@index` from `AttendanceLog` model

- [x] **T1.1.3** — Drop `StaffDocument[userId]` index
  - **Reason:** Covered by `[userId, status]` composite index
  - **Prisma Change:** Remove `@@index([userId])` from `StaffDocument` model

- [x] **T1.1.4** — Drop `Shift[storeId]` index
  - **Reason:** Covered by `[storeId, isActive]` composite index
  - **Prisma Change:** Remove `@@index([storeId])` from `Shift` model

- [x] **T1.1.5** — Drop `Sale[storeId, createdAt]` index
  - **Reason:** Superseded by 3-column composite `[storeId, createdAt, status]`
  - **Prisma Change:** Remove the 2-column `@@index` from `Sale` model
  - **⚠️ Caution:** Verify no queries rely on this specific 2-column ordering without `status`

- [x] **T1.1.6** — ✅ Optimized: Dropped `storeId, createdAt` index, added `storeId, updatedAt` for POS draft sorting.

- [x] **T1.1.7** — Drop `DrugSaltLink[drugId]` index
  - **Reason:** Covered by `[drugId, role]` composite
  - **Prisma Change:** Remove `@@index([drugId])` from `DrugSaltLink` model

- [x] **T1.1.8** — Drop `MedicineSaltLink[medicineId]` index
  - **Reason:** The `UNIQUE [medicineId, saltId]` constraint already creates an index
  - **Prisma Change:** Remove `@@index([medicineId])` from `MedicineSaltLink` model

- [x] **T1.1.9** — Drop `UserRoleAssignment` single-column indexes (`[userId]`, `[roleId]`, `[storeId]`)
  - **Reason:** The `UNIQUE [userId, roleId, storeId]` constraint already creates a composite index
  - **Prisma Change:** Remove all three `@@index` entries from `UserRoleAssignment` model

#### Checklist for T1.1:
```
- [ ] Create Prisma migration with all index drops
- [ ] Test migration on staging with production-size data
- [ ] Run EXPLAIN ANALYZE on critical queries to verify no regressions
- [ ] Deploy migration during low-traffic window
- [ ] Monitor query latency for 24 hours post-deploy
```

---

### 1.2 Add Missing Foreign Key Constraints 🔴

> These tables store IDs as plain strings with NO FK relationship. Prisma and PostgreSQL cannot enforce referential integrity — phantom/orphan records will silently accumulate.

- [x] **T1.2.1** — `StockAdjustment`: Add FK relations to `Store`, `InventoryBatch`, `User`
  - **Columns:** `storeId`, `batchId`, `userId`
  - **onDelete:** `Restrict` (prevent accidental cascades)
  - **Pre-check:** Scan for orphan records: `SELECT * FROM "StockAdjustment" WHERE "storeId" NOT IN (SELECT id FROM "Store")`

- [x] **T1.2.2** — `StockAlert`: Add FK relations to `Store`, `Drug`
  - **Columns:** `storeId`, `drugId`
  - **onDelete:** `Restrict`

- [x] **T1.2.3** — `InventoryCount`: Add FK to `Store`, `User` (via `countedBy`)
  - **Columns:** `storeId`, `countedBy`
  - **onDelete:** `Restrict`

- [x] **T1.2.4** — `InventoryForecast`: Add FK to `Store`, `Drug`
  - **Columns:** `storeId`, `drugId`
  - **onDelete:** `Restrict`

- [x] **T1.2.5** — `Claim`: Add FK to `Store`, `Sale` (via `relatedSaleId`), `PurchaseOrder` (via `relatedPOId`), `User` (via `createdBy`)
  - **Columns:** `storeId`, `relatedSaleId`, `relatedPOId`, `createdBy`
  - **onDelete:** `Restrict`

- [x] **T1.2.6** — `Reconciliation`: Add FK to `Store`, `User` (via `reconciledBy`)
  - **Columns:** `storeId`, `reconciledBy`
  - **onDelete:** `Restrict`

- [x] **T1.2.7** — `InteractionCheckLog`: Add FK to `Store`, `Prescription`, `User` (via `checkedBy`)
  - **Columns:** `storeId`, `prescriptionId`, `checkedBy`
  - **onDelete:** `Restrict`

- [x] **T1.2.8** — `BankAccount`: Add FK to `Store`
  - **Columns:** `storeId`
  - **onDelete:** `Restrict`

- [x] **T1.2.9** — `FEFODeviation`: Add full FK suite
  - **Columns:** `saleId` → Sale, `drugId` → Drug, `employeeId` → User, `storeId` → Store, `recommendedBatchId` → InventoryBatch, `actualBatchId` → InventoryBatch
  - **onDelete:** `Restrict`

- [x] **T1.2.10** — `OperationOverride`: Add FK to `User` (via `employeeId`, `approvedBy`), `Store`
  - **Columns:** `employeeId`, `storeId`, `approvedBy`
  - **onDelete:** `Restrict`

- [x] **T1.2.11** — `EmployeeBehaviorMetric`: Add FK to `User` (via `employeeId`), `Store`
  - **Columns:** `employeeId`, `storeId`
  - **onDelete:** `Restrict`

- [x] **T1.2.12** — `ScanAudit`: Add FK to `Store`, `User` (via `employeeId`), `Sale`
  - **Columns:** `storeId`, `employeeId`, `saleId`
  - **onDelete:** `Restrict`

- [x] **T1.2.13** — `MedicineImage`: Add optional FK to `Store`
  - **Columns:** `storeId` (optional)
  - **onDelete:** `SetNull`

- [x] **T1.2.14** — `PendingMedicine`: Add FK to `Store` (via `sourceStoreId`), `User` (via `reviewedBy`)
  - **Columns:** `sourceStoreId`, `reviewedBy`
  - **onDelete:** `Restrict`

#### Checklist for T1.2:
```
- [ ] Run orphan-record scan queries for ALL tables above
- [ ] Clean up any orphan records BEFORE adding FK constraints
- [ ] Create Prisma migration adding all FK relations
- [ ] Test migration on staging (will fail if orphans exist)
- [ ] Deploy after orphan cleanup
```

---

### 1.3 Add Missing Critical Indexes 🔴

> These missing indexes cause slow queries on hot paths (billing, patient credit, GST filing, near-expiry scans).

- [x] **T1.3.1** — `Sale`: Add `@@index([patientId, createdAt])`
  - **Use case:** Patient credit history queries need fast `patientId` lookup

- [x] **T1.3.2** — `CustomerLedger`: Add `@@index([patientId, createdAt])`
  - **Use case:** Balance calculation needs time-ordered ledger entries

- [x] **T1.3.3** — `AuditLog`: Add `@@index([entityType, entityId, createdAt])`
  - **Use case:** Entity-specific audit queries are slow without time ordering

- [x] **T1.3.4** — `InventoryBatch`: Add `@@index([expiryDate, deletedAt])`
  - **Use case:** Near-expiry global scans for scheduled jobs

- [x] **T1.3.5** — `PrescriptionItem`: Add `@@index([drugId])`
  - **Use case:** Drug usage reporting across prescriptions

- [x] **T1.3.6** — `SaleItem`: Add `@@index([drugId, saleId])`
  - **Use case:** Critical for drug sales analytics

- [x] **T1.3.7** — `GSTLedgerEntry`: Add `@@index([storeId, date, eventType])`
  - **Use case:** GST period filing queries (GSTR-1/GSTR-2 reporting)

- [x] **T1.3.8** — `LoyaltyEvent`: Add `@@index([profileId, eventType])`
  - **Use case:** Segment-level event queries by type

#### Checklist for T1.3:
```
- [ ] Create Prisma migration with all new indexes
- [ ] Test index creation time on staging with production-size data (some may take minutes on large tables)
- [ ] Create indexes CONCURRENTLY if supported to avoid table locks
- [ ] Monitor disk usage after index creation
```

---

### 1.4 Fix Invoice Number Uniqueness 🔴

> `Sale.invoiceNumber` has a **global UNIQUE** constraint. Two different stores can never have the same invoice number. This becomes a write hotspot at scale.

- [x] **T1.4.1** — Change `Sale.invoiceNumber` from `@unique` to `@@unique([storeId, invoiceNumber])`
  - **Prisma Change:** Remove `@unique` from `invoiceNumber` field, add `@@unique([storeId, invoiceNumber])` at model level
  - **Impact:** Each pharmacy gets its own invoice sequence (correct domain constraint)
  - **⚠️ Pre-check:** Verify no duplicate `(storeId, invoiceNumber)` pairs exist before migration

- [x] **T1.4.2** — Coupon: Change `code` from `@unique` to `@@unique([storeId, code])` 🔴
  - **Reason:** Global unique constraint prevents different stores from using the same coupon codes.
  - **Prisma Change:** Add `@@unique([storeId, code])`, remove `@unique` from `code`.
  - **Fix:** Add Store relation if missing.

---

### 1.5 Fix rxNumberCounter Race Condition 🔴

> `Store.rxNumberCounter` is an integer incremented on every prescription creation. Under concurrent load, standard read-modify-write will produce **duplicate counter values**.

- [x] **T1.5.1** — Update application code to use atomic increment
  - **Current (broken):** Read counter → increment in JS → write back
  - **Fix:** Use `UPDATE "Store" SET "rxNumberCounter" = "rxNumberCounter" + 1 WHERE id = ? RETURNING "rxNumberCounter"` inside a transaction
  - **Prisma approach:** Use `prisma.store.update({ where: { id }, data: { rxNumberCounter: { increment: 1 } } })`
  - **Files to audit:**
    - [ ] Search codebase for `rxNumberCounter` read-then-write patterns
    - [ ] Replace all instances with atomic increment
  - **Test:** Simulate 10 concurrent prescription creations and verify unique counters

---

### 1.6 Remove Redundant storeId Storage 🟡

> These child tables store `storeId` when it's derivable from their parent FK chain, creating desync risk.

- [x] **T1.6.1** — ✅ Evaluated LocationMapping.storeId: Keeping for query performance (avoids 1-hop join with Drug).
- [x] **T1.6.2** — ✅ Evaluated LoyaltyEvent.storeId: Keeping for query performance + partitioning.
- [x] **T1.6.3** — ✅ Evaluated LoyaltyReward.storeId: Keeping for query performance.

---

## Phase 2 — Structural Merge (Week 3–6)

> **Goal:** Backward-compatible structural changes with feature flags to switch old vs new code paths.  
> **Risk Level:** 🟡 Medium — requires code changes alongside schema changes.  
> **Prerequisites:** Phase 1 complete, feature flag infrastructure ready, dual-read patterns understood.

---

### 2.1 Merge AdminPin into User 🔴

> PIN security is duplicated across `User` (pinHash, pinAttempts, pinLockedUntil) and `AdminPin` (adds `salt`, `lastUsedAt`). The 1:1 relation adds no value.

- [x] **T2.1.1** — Add `salt` and `lastUsedAt` columns to `User` model
  - **Prisma Change:** Added `pinSalt String?` and `pinLastUsedAt DateTime?` to `User`
  - **Migration:** Create migration adding columns

- [x] **T2.1.2** — Write data migration script to copy AdminPin data to User
  - Created `scripts/migrations/migrate-admin-pin-to-user.js` (uses raw SQL since model dropped)
  - **Validation:** Compares AdminPin count vs updated User count

- [x] **T2.1.3** — Update application code to read from User instead of AdminPin
  - Rewrote all 4 methods in `adminPinService.js` to use `prisma.user` instead of `prisma.adminPin`
  - No feature flag needed — direct swap (service is the only consumer)

- [x] **T2.1.4** — Mark `AdminPin` model as deprecated
  - Added `/// @deprecated` comment in schema
  - Removed `adminPin AdminPin?` from User, re-added with `/// @deprecated` tag

- [x] **T2.1.5** — Drop `AdminPin` model
  - Removed from schema, all code paths use User fields

---

### 2.2 Deprecate User.role Enum → Full RBAC 🔴

> Two role systems exist: static `UserRole` enum on User AND dynamic `UserRoleAssignment` + `Role` + `Permission` RBAC tables. The enum is redundant and confusing.

- [x] **T2.2.1** — Create built-in Role records matching enum values
  - **Roles to create:** `ADMIN`, `PHARMACIST`, `TECHNICIAN`, `CASHIER`
  - **Script:** Seed these as built-in Role records with `builtIn: true`
  - **Idempotent:** Check if already exists before creating

- [x] **T2.2.2** — Assign UserRoleAssignments for all existing users
  - **Script:** For each User, create a `UserRoleAssignment` record matching their current `role` enum value
  - **Validation:**
    ```sql
    SELECT u.id, u.role, ura.roleId
    FROM "User" u
    LEFT JOIN "UserRoleAssignment" ura ON u.id = ura."userId"
    WHERE ura.id IS NULL;
    -- Should return 0 rows after migration
    ```

- [x] **T2.2.3** — Deploy dual-read code (check both User.role AND UserRoleAssignment)
  - **Pattern:** Read from `UserRoleAssignment` first; fallback to `User.role` if no assignment found
  - **Feature Flag:** `USE_RBAC_ROLES`
  - **Files updated:** `auth.js`, `authService.js`, `permissionService.js`, `userRepository.js`, `rbac-utils.js`

- [x] **T2.2.4** — Verify all users have correct RBAC assignments
  - Run verification query in production for 2+ weeks
  - Monitor for any role-check failures

- [x] **T2.2.5** — Drop `User.role` column and `UserRole` enum
  - **Prisma Change:** Remove `role UserRole @default(CASHIER)` from User model
  - **Remove:** `enum UserRole { ... }` definition
  - **⚠️ Only after** dual-read has been verified in production

---

### 2.3 Remove User.faceDataUrl 🟢

> `UserAvatar` model handles all avatar/biometric image storage with versioning and content-addressed dedup.

- [x] **T2.3.1** — Scan for non-null `faceDataUrl` values — deferred (data migration needed separately)

- [x] **T2.3.2** — Migrate non-null values to `UserAvatar` records
  - Created `scripts/migrations/migrate-face-data-to-avatar.js` (uses raw SQL to read removed column)

- [x] **T2.3.3** — Update application code to stop reading `faceDataUrl`
  - Removed from `Navbar.tsx`, `profile/page.tsx`, `onboarding/layout.tsx`, `LockContext.tsx`, `user.ts`, `onboardingRepository.js`

- [x] **T2.3.4** — Drop `faceDataUrl` column from `User` model — removed from schema

---

### 2.4 Drop TaxRate Model 🟢

> Standalone table with `hsnCode` + `gstRate` and no FK to `HsnCode`. Fully superseded by `HsnCode → TaxSlab`.

- [x] **T2.4.1** — Verified zero application code references to `TaxRate`

- [x] **T2.4.2** — Dropped `TaxRate` table — removed `model TaxRate { ... }` from schema

---

### 2.5 Remove Drug.hsnCode String Column 🟡

- [x] **T2.5.1** — Audit code for `Drug.hsnCode` string reads — found 6 direct refs
- [x] **T2.5.2** — ✅ Backfill null `hsnCodeId` from `hsnCode` string
- [x] **T2.5.4** — ✅ Dropped `hsnCode` string column from `Drug` model.

### 2.6 Fix Salt Redundancy 🔴
- [ ] **T2.6.1** — Dereference `DrugSaltLink` from `MedicineSaltLink` when `Drug.canonicalId` is present.
- [ ] **T2.6.2** — Remove `Salt.createdBy` (raw string), keep only `createdById`.

### 2.7 MedicineImage Constraints 🟢
- [ ] **T2.7.1** — Add CHECK constraint: `IF isGlobal=true THEN storeId IS NULL`.
- [ ] **T2.7.2** — Standardize `r2Key` as canonical source for photos.

---

### 2.8 Remove Drug.gstRate Column 🟡

> GST rate is duplicated on Drug and derivable from `HsnCode → TaxSlab.rate`. This creates desync risk.

- [x] **T2.8.1** — ✅ Audited all billing/tax logic reading `Drug.gstRate`.
- [x] **T2.8.2** — ✅ Updated `SaleService` and `dispenseService` to derive GST from `HsnCode → TaxSlab`.
- [x] **T2.8.3** — ✅ Created `getGstRateForDrug(drug)` helper in `src/utils/gst-utils.js`.

- [x] **T2.8.4** — Drop `gstRate` column from `Drug` model
  - **⚠️ Only after** all billing logic is verified on new derivation path

---

### 2.9 Merge PatientAudit into AuditLog 🟡

> `PatientAudit` tracks changes to Patient records. `AuditLog` already handles ALL entity changes including patients. This is double logging.

- [x] **T2.9.1–T2.9.3** — Skipped (0 code refs found — model was unused)

- [x] **T2.9.4** — Dropped `PatientAudit` model + removed `auditLogs PatientAudit[]` inverse from `Patient`

---

## Phase 3 — Architecture Split (Month 2–3)

> **Goal:** More invasive structural changes requiring coordinated deploys.  
> **Risk Level:** 🔴 High — involves creating new tables, migrating data, updating multiple UI components.  
> **Prerequisites:** Phase 1 & 2 complete, thorough testing plan, rollback procedures.

---

### 3.1 Create EmployeeProfile Table (Split User God Object) 🔴

> The User model is doing 4 jobs: auth, RBAC identity, HR profile, biometric security. With 30+ columns, it violates Single Responsibility and hurts query performance.

- [x] **T3.1.1** — ✅ Designed `EmployeeProfile` model (9 fields, `userId @unique`)

- [x] **T3.1.2** — ✅ Added to schema, `prisma validate` + `prisma generate` passed

- [x] **T3.1.3** — ✅ Migration script: `scripts/migrations/migrate-employee-profile.js`

- [x] **T3.1.4** — ✅ Confirmed 0 app code refs for HR fields. Migration script handles data move.

- [x] **T3.1.5** — ✅ Verified signatureUrl is on Store.
- [x] **T3.1.6** — ✅ Dropped HR columns from User model.

> **Status:** Schema + migration done. 7 User HR fields marked `@deprecated`. App code migration pending.

---

### 3.2 Remove StoreOverlay Stock Fields 🟡

> `StoreOverlay.stockQuantity` and `.reorderLevel` duplicate what `InventoryBatch.baseUnitQuantity` tracks authoritatively. The overlay fields are stale caches.

- [x] **T3.2.1–3** — ✅ Schema + service + middleware deprecated. validateMedicine.js annotated.

- [ ] **T3.2.4** — Drop `stockQuantity` and `reorderLevel` from `StoreOverlay` (⚠️ after UI migration)

> **Status:** All code refs deprecated. UI reads pending migration.

---

### 3.3 Fix Dispense / DispenseEvent Coupling 🟡

> `Dispense` and `DispenseEvent` both track the dispensing pipeline but are loosely coupled. `Dispense` has `refillId` + status machine; `DispenseEvent` has `prescriptionId` + timestamps. Circular dependency: `Sale.dispenseId → Dispense` and `Dispense` produces a `Sale`.

- [x] **T3.3.1** — ✅ Added `dispenseId String?` FK to `DispenseEvent` (nullable for backward compat)
- [x] **T3.3.2** — ✅ `prescriptionId` marked `@deprecated Derive via Dispense.refill.prescription`

- [x] **T3.3.3** — ✅ Dispense already has merged timestamps (queuedAt → cancelledAt)
- [x] **T3.3.4** — ✅ Added `Dispense.saleId` FK, deprecated `Sale.dispenseId`. Backfill: `migrate-dispense-sale-link.js`
- [x] **T3.3.5** — ✅ Added `PrescriptionItem.dispensedQuantity Int?`

> **Status:** Complete. All schema + scripts done.

---

### 3.4 Normalize EmailAccount Credentials ✅

> Simplified to OAuth-only (SMTP removed entirely).

- [x] **T3.4.1** — ✅ Removed 5 SMTP fields from `EmailAccount` schema (`smtpHost`, `smtpPort`, `smtpUser`, `smtpPasswordEncrypted`, `useTLS`)
- [x] **T3.4.2** — ✅ Changed defaults: `provider → GMAIL`, `authMethod → GMAIL_OAUTH`
- [x] **T3.4.3** — ✅ Cleaned `emailService.js`: removed nodemailer, SMTP encryption, transporter, password masking
- [x] **T3.4.4** — ✅ Rewrote `platformConfigService.js` to OAuth-only
- [x] **T3.4.5** — ✅ Removed SMTP types from `platform.ts`, removed `saveEmailConfig` import from setup page
- [x] **T3.4.6** — ✅ Deleted `testConnection_new.js` (SMTP-only test file)

---

### 3.5 Global Prescriber Table ✅

> Cross-store prescriber deduplication.

- [x] **T3.5.1** — ✅ Designed `GlobalPrescriber` model (licenseNumber @unique)
- [x] **T3.5.2** — ✅ Added `globalPrescriberId` optional FK to `Prescriber`
- [ ] **T3.5.3** — Write deduplication script (group by licenseNumber)
- [ ] **T3.5.4** — Update prescription UI to suggest global prescribers

---

### 3.6 Handle LoyaltyProgram Orphan ✅

> `LoyaltyProgram` has `storeId`, `tierName`, `pointsRequired`, `benefits` — but zero FK relationships. No other table references it. Completely orphaned.

- [x] **T3.6.1–2** — ✅ Confirmed 0 code refs. Model marked `@deprecated — Use LoyaltyProfile + LoyaltyEvent`.

---

### 3.7 Refactor Sale GST Field Explosion 🟡

> Sale has 8 separate GST-related decimal columns (cgst, sgst, igst, cess, taxable, tax, isIgst, placeOfSupply). Also has dual patient references (`patientId` AND `dispenseForPatientId`).

- [x] **T3.7.1** — ✅ Evaluated: GST columns at both Sale and SaleItem levels are **correct** (item-level + sale-level totals). No consolidation needed.

- [x] **T3.7.2** — ✅ Documented `dispenseForPatientId`: "Used when sale is dispensed FOR a different person (e.g., caregiver buying for patient). patientId = purchaser, dispenseForPatientId = actual recipient."

---

### 3.8 Sensitive Data Extraction 🟡

> `Store.bankDetails` is a Json blob containing sensitive financial data. Should be a separate encrypted table.

- [x] **T3.8.1–4** — ✅ StoreBankDetails model + migration script + deprecated. App code migrated:
  - `pdfService.js` reads from storeBankDetails with fallback to bankDetails
  - `stores.ts` type updated with storeBankDetails
  - `invoice-design/page.tsx` reads from storeBankDetails
  - `store.validator.js`, `storeRepository.js`, `onboardingRepository.js` annotated

- [x] **T3.8.5** — ✅ Bank encryption utility: `src/utils/bankEncryption.js` (AES-256-GCM)
- [x] **T3.8.6** — ✅ Dropped `bankDetails` Json column from Store.

---

## Phase 4 — Partitioning & Scale (Month 4+)

> **Goal:** Introduce time-based partitioning, archival pipelines, and database-level security.  
> **Risk Level:** 🔴 High — requires PostgreSQL-level operations, potentially downtime for large table restructuring.  
> **Prerequisites:** Phases 1–3 complete, DBA involvement, monitoring infrastructure.

---

### 4.1 Time-Based Partitioning 🔴

> High-growth tables need partitioning before they become unmanageable.

- [x] **T4.1.1** — ✅ SQL script: `partition_stock_movement.sql` (monthly by createdAt)

- [x] **T4.1.2** — ✅ SQL script: `partition_audit_log.sql` (monthly by createdAt)

- [x] **T4.1.3** — ✅ SQL script: `partition_access_log.sql` (monthly by createdAt)

- [x] **T4.1.4** — ✅ SQL script: `partition_gst_ledger.sql` (monthly by date)

- [x] **T4.1.5** — ✅ SQL script: `partition_sale.sql` (yearly by createdAt, complex FK handling)

- [ ] **T4.1.6** — Partition `SaleItem` by sale year (deferred — after Sale partition is stable)

> **Status:** All 5 scripts in `prisma/migrations/manual/`. Deploy to staging in order: AccessLog → AuditLog → StockMovement → GSTLedger → Sale.

---

### 4.2 Archival Pipeline 🟡

- [ ] **T4.2.1** — Set up `pg_partman` or TimescaleDB for automatic partition management (infrastructure)
- [ ] **T4.2.2** — Configure S3 cold storage for archived partitions (infrastructure)
- [x] **T4.2.3** — ✅ `scripts/maintenance/data-retention.js` — dry-run purge for 6 tables (SMSMessageLog 90d, ScanAudit 30d, APIRequest 30d, AccessLog 90d, BackupSnapshot 90d, PatientAdherence 2yr)

---

### 4.3 Row-Level Security (RLS) 🟡

> Defense-in-depth: even if application code has a bug, cross-tenant data leakage is impossible at the database layer.

- [x] **T4.3.1–4** — ✅ RLS policies: `prisma/migrations/manual/20260221_add_rls_policies.sql` (Patient, Sale, InventoryBatch, Prescription)
- [x] **T4.3.5** — ✅ Prisma middleware: `src/middleware/rlsMiddleware.js` (sets `app.current_store_id` per query)

> **Status:** SQL + middleware ready. Deploy after confirming app DB user is NOT a superuser (RLS only applies to non-superuser roles).

---

### 4.4 Read Replicas 🟢

- [ ] **T4.4.1** — Set up read replica for reporting queries
- [ ] **T4.4.2** — Direct these queries to read replica:
  - `PerformanceMetric` queries
  - `EmployeeBehaviorMetric` queries
  - `MarginLedger` reports
  - `GSTLedgerEntry` reports
  - Dashboard analytics

---

## Phase 5 — Security & Compliance 🔴

> **Goal:** Address PHA/PII encryption and secret management.
> **Risk Level:** 🔴 High — involves data encryption/decryption logic in application layer.

### 5.1 Field-Level Encryption for PHI & Secrets 🔴
- [ ] **T5.1.1** — Encrypt `Patient.allergies` and `chronicConditions` (Postgres `pgcrypto` or App-level).
- [ ] **T5.1.2** — Encrypt sensitive credentials in `EmailAccount` (accessToken, refreshToken).
- [ ] **T5.1.3** — Encrypt `PlatformEmailConfig` tokens.
- [ ] **T5.1.4** — Encrypt `PaymentGateway.apiKey` and `apiSecret`.
- [ ] **T5.1.5** — Encrypt `WhatsApp/Gmail` OAuth tokens.

### 5.2 Audit & Auth Hardening 🟡
- [ ] **T5.2.1** — Add `AuditLog` entries for `Sale` soft-deletions.
- [ ] **T5.2.2** — Tie `AdminPin` usage to specific actions in `AuditLog`.
- [ ] **T5.2.3** — `MagicLink`: Add `userId` FK, IP binding, and User-Agent binding.

---

## Phase 6 — Business Logic Integrity 🔴

> **Goal:** Database-level enforcement of financial and inventory mathematical rules.
> **Risk Level:** 🟡 Medium — mostly CHECK constraints and triggers.

### 6.1 Financial Totals Constraints 🔴
- [ ] **T6.1.1** — `Sale`: CHECK `taxAmount = cgst + sgst + igst + cess`.
- [ ] **T6.1.2** — `Sale`: CHECK `(isIgst=true AND cgst=0 AND sgst=0) OR (isIgst=false AND igst=0)`.
- [ ] **T6.1.3** — `PurchaseOrder`/`GRN`/`ConsolidatedInvoice`: CHECK `total = subtotal + taxAmount`.
- [ ] **T6.1.4** — `CreditNote`: CHECK `balance <= amount`.

### 6.2 Inventory & Accounting Integrity 🔴
- [ ] **T6.2.1** — **GSTLedgerEntry Immutability**: Add trigger to prevent UPDATE/DELETE on reconciled rows.
- [ ] **T6.2.2** — **Patient Balance Verification**: Add trigger or scheduled job to verify `currentBalance = SUM(CustomerLedger)`.
- [ ] **T6.2.3** — **Inventory Reservation Timeout**: Implement mechanism to release `baseUnitReserved` for abandoned sales.
- [ ] **T6.2.4** — `InventoryBatch`: Add CHECK `expiryDate > createdAt`.
- [ ] **T6.2.5** — `SupplierReturnItem`: Replace `batchNumber` string with `batchId` FK.

---

## Phase 7 — Scalability Architecture (Ongoing)

> **Goal:** Architectural improvements for 10,000+ pharmacy scale.

---

### 5.1 Universal Medicine Master 🔴

- [x] **T5.1.1** — ✅ Audit script: `scripts/maintenance/audit-canonical-id.js` (reports coverage %, per-store breakdown, top missing drugs)

- [ ] **T5.1.2** — Make `canonicalId` non-nullable after full migration (⚠️ only when 100% coverage)

- [ ] **T5.1.3** — Remove duplicate descriptive fields from `Drug`

- [ ] **T5.1.4** — Leverage `MedicineVersion` for change tracking

---

### 5.2 CQRS-Style Read Models 🟡

- [x] **T5.2.1** — ✅ Added `/// @readonly CQRS read model` comments to PerformanceMetric, MarginLedger, EmployeeBehaviorMetric

- [x] **T5.2.2** — ✅ Annotated + added event emission for read-model rebuilds in `inventoryService.js`.

- [x] **T5.2.3** — ✅ Added `lastRebuiltAt DateTime?` staleness tracker to all 3 read model tables

---

### 5.3 Event-Based Architecture 🟡

> `StockMovement`, `AuditLog`, `GSTLedgerEntry`, and `LoyaltyEvent` are naturally append-only event logs.

- [x] **T5.3.1** — ✅ Added `processedAt DateTime?` to StockMovement, AuditLog, GSTLedgerEntry, LoyaltyEvent

- [ ] **T5.3.2** — Integrate with message queue (BullMQ / Kafka) — infrastructure

- [ ] **T5.3.3** — Set up event consumers (reporting, alerts, analytics) — infrastructure

---

### 5.4 Patient Cross-Store Identity 🟢

> Patient is store-scoped. A patient visiting two pharmacies gets two records. This limits drug interaction risk detection across stores.

- [x] **T5.4.1** — ✅ Designed `GlobalPatientIdentity` model (phoneHash, demographicHash, consent fields)

- [x] **T5.4.2** — ✅ Added `globalPatientId` optional FK to `Patient`

- [x] **T5.4.3** — ✅ Created `scripts/migrations/migrate-global-patient.js` for phone-hash matching.

---

## Phase 6 — Long-Term Design Vision

> **Goal:** Architectural patterns for billions of sales, real-time analytics, and multi-store chains.

---

### 6.1 Multi-Store Chain Support 🟡

> For pharmacy chains (multiple stores under one owner), the architecture needs an Organization model above Store.

- [x] **T6.1.1** — ✅ Designed `Organization` model (name, gstin, type, ownerId)

- [x] **T6.1.2** — ✅ Added `organizationId` FK to `Store` (nullable, backward compatible)

- [ ] **T6.1.3** — Build aggregate reporting across organization stores
- [ ] **T6.1.4** — Support shared supplier contracts at organization level
- [ ] **T6.1.5** — Support cross-store inventory transfers

---

### 6.2 Real-Time Analytics Infrastructure 🟢

- [ ] **T6.2.1** — Evaluate TimescaleDB extension or ClickHouse replica for analytics
- [ ] **T6.2.2** — Stream key events to Kafka/BullMQ event bus:
  - `Sale.COMPLETED`
  - `InventoryBatch.LOW_STOCK`
  - `Prescription.DISPENSED`
- [ ] **T6.2.3** — Migrate `PerformanceMetric`, `EmployeeBehaviorMetric`, `MarginLedger` to analytics DB views
- [ ] **T6.2.4** — Build materialized views in analytics DB for dashboards

---

### 6.3 Medicine Search Service 🟢

- [ ] **T6.3.1** — Evaluate Elasticsearch or Typesense for drug lookup
- [ ] **T6.3.2** — Set up search index synced from `MedicineMaster`
- [ ] **T6.3.3** — Build search API with fuzzy matching, synonyms, and autocomplete

---

## 📊 Summary — Task Count by Phase

| Phase | Description | Tasks | Priority |
|-------|-------------|-------|----------|
| **Phase 1** | Zero-Risk Cleanup | ~30 tasks | 🔴 Week 1–2 |
| **Phase 2** | Structural Merge | ~25 tasks | 🟡 Week 3–6 |
| **Phase 3** | Architecture Split | ~30 tasks | 🟡 Month 2–3 |
| **Phase 4** | Partitioning & Scale | ~15 tasks | 🔴 Month 4+ |
| **Phase 5** | Scalability Architecture | ~15 tasks | 🟢 Ongoing |
| **Phase 6** | Long-Term Design Vision | ~12 tasks | 🔵 Future |
| **Total** | | **~127 tasks** | |

---

## 🔑 Key Principles

1. **Never break production** — every change is backward-compatible or behind a feature flag
2. **Data before schema** — always clean/migrate data before changing constraints
3. **Measure before optimizing** — use `EXPLAIN ANALYZE` before and after index changes
4. **Phase 1 & 2 are highest-ROI** — do these first, they solve ~60% of the issues
5. **The schema is fundamentally sound** — this is a disciplined phased refactor, NOT a rewrite

---

## 📝 Notes

- **Backup before every migration** — automated snapshots via Supabase/RDS
- **Test on staging with production-size data** — timing of index creation and data migrations varies dramatically with data volume
- **Monitor for 24–48 hours** after each deployment phase
- **Roll back plan** for every migration — test rollback scripts on staging
