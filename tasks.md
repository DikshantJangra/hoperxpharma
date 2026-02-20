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
5. [Phase 5 — Scalability Architecture (Ongoing)](#phase-5--scalability-architecture-ongoing)
6. [Phase 6 — Long-Term Design Vision](#phase-6--long-term-design-vision)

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

- [ ] **T1.1.1** — Drop `AttendanceLog` single-column index on `[userId, checkInTime]`
  - **Reason:** Already covered by the 3-column composite `[userId, storeId, checkInTime]`
  - **Prisma Change:** Remove the corresponding `@@index` from `AttendanceLog` model
  - **Validation:** Run `EXPLAIN ANALYZE` on attendance queries to confirm the composite index is used

- [ ] **T1.1.2** — Drop `AttendanceLog` single-column index on `[storeId, checkInTime]`
  - **Reason:** Also covered by `[userId, storeId, checkInTime]`
  - **Prisma Change:** Remove the corresponding `@@index` from `AttendanceLog` model

- [ ] **T1.1.3** — Drop `StaffDocument[userId]` index
  - **Reason:** Covered by `[userId, status]` composite index
  - **Prisma Change:** Remove `@@index([userId])` from `StaffDocument` model

- [ ] **T1.1.4** — Drop `Shift[storeId]` index
  - **Reason:** Covered by `[storeId, isActive]` composite index
  - **Prisma Change:** Remove `@@index([storeId])` from `Shift` model

- [ ] **T1.1.5** — Drop `Sale[storeId, createdAt]` index
  - **Reason:** Superseded by 3-column composite `[storeId, createdAt, status]`
  - **Prisma Change:** Remove the 2-column `@@index` from `Sale` model
  - **⚠️ Caution:** Verify no queries rely on this specific 2-column ordering without `status`

- [ ] **T1.1.6** — Drop `SaleDraft[storeId, createdAt]` index (evaluate)
  - **Reason:** `[storeId, expiresAt]` is more operationally useful; `createdAt` is rarely queried
  - **Action:** Check application code for SaleDraft queries using `createdAt`. If none, remove.

- [ ] **T1.1.7** — Drop `DrugSaltLink[drugId]` index
  - **Reason:** Covered by `[drugId, role]` composite
  - **Prisma Change:** Remove `@@index([drugId])` from `DrugSaltLink` model

- [ ] **T1.1.8** — Drop `MedicineSaltLink[medicineId]` index
  - **Reason:** The `UNIQUE [medicineId, saltId]` constraint already creates an index
  - **Prisma Change:** Remove `@@index([medicineId])` from `MedicineSaltLink` model

- [ ] **T1.1.9** — Drop `UserRoleAssignment` single-column indexes (`[userId]`, `[roleId]`, `[storeId]`)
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

- [ ] **T1.2.1** — `StockAdjustment`: Add FK relations to `Store`, `InventoryBatch`, `User`
  - **Columns:** `storeId`, `batchId`, `userId`
  - **onDelete:** `Restrict` (prevent accidental cascades)
  - **Pre-check:** Scan for orphan records: `SELECT * FROM "StockAdjustment" WHERE "storeId" NOT IN (SELECT id FROM "Store")`

- [ ] **T1.2.2** — `StockAlert`: Add FK relations to `Store`, `Drug`
  - **Columns:** `storeId`, `drugId`
  - **onDelete:** `Restrict`

- [ ] **T1.2.3** — `InventoryCount`: Add FK to `Store`, `User` (via `countedBy`)
  - **Columns:** `storeId`, `countedBy`
  - **onDelete:** `Restrict`

- [ ] **T1.2.4** — `InventoryForecast`: Add FK to `Store`, `Drug`
  - **Columns:** `storeId`, `drugId`
  - **onDelete:** `Restrict`

- [ ] **T1.2.5** — `Claim`: Add FK to `Store`, `Sale` (via `relatedSaleId`), `PurchaseOrder` (via `relatedPOId`), `User` (via `createdBy`)
  - **Columns:** `storeId`, `relatedSaleId`, `relatedPOId`, `createdBy`
  - **onDelete:** `Restrict`

- [ ] **T1.2.6** — `Reconciliation`: Add FK to `Store`, `User` (via `reconciledBy`)
  - **Columns:** `storeId`, `reconciledBy`
  - **onDelete:** `Restrict`

- [ ] **T1.2.7** — `InteractionCheckLog`: Add FK to `Store`, `Prescription`, `User` (via `checkedBy`)
  - **Columns:** `storeId`, `prescriptionId`, `checkedBy`
  - **onDelete:** `Restrict`

- [ ] **T1.2.8** — `BankAccount`: Add FK to `Store`
  - **Columns:** `storeId`
  - **onDelete:** `Restrict`

- [ ] **T1.2.9** — `FEFODeviation`: Add full FK suite
  - **Columns:** `saleId` → Sale, `drugId` → Drug, `employeeId` → User, `storeId` → Store, `recommendedBatchId` → InventoryBatch, `actualBatchId` → InventoryBatch
  - **onDelete:** `Restrict`

- [ ] **T1.2.10** — `OperationOverride`: Add FK to `User` (via `employeeId`, `approvedBy`), `Store`
  - **Columns:** `employeeId`, `storeId`, `approvedBy`
  - **onDelete:** `Restrict`

- [ ] **T1.2.11** — `EmployeeBehaviorMetric`: Add FK to `User` (via `employeeId`), `Store`
  - **Columns:** `employeeId`, `storeId`
  - **onDelete:** `Restrict`

- [ ] **T1.2.12** — `ScanAudit`: Add FK to `Store`, `User` (via `employeeId`), `Sale`
  - **Columns:** `storeId`, `employeeId`, `saleId`
  - **onDelete:** `Restrict`

- [ ] **T1.2.13** — `MedicineImage`: Add optional FK to `Store`
  - **Columns:** `storeId` (optional)
  - **onDelete:** `SetNull`

- [ ] **T1.2.14** — `PendingMedicine`: Add FK to `Store` (via `sourceStoreId`), `User` (via `reviewedBy`)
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

- [ ] **T1.3.1** — `Sale`: Add `@@index([patientId, createdAt])`
  - **Use case:** Patient credit history queries need fast `patientId` lookup

- [ ] **T1.3.2** — `CustomerLedger`: Add `@@index([patientId, createdAt])`
  - **Use case:** Balance calculation needs time-ordered ledger entries

- [ ] **T1.3.3** — `AuditLog`: Add `@@index([entityType, entityId, createdAt])`
  - **Use case:** Entity-specific audit queries are slow without time ordering

- [ ] **T1.3.4** — `InventoryBatch`: Add `@@index([expiryDate, deletedAt])`
  - **Use case:** Near-expiry global scans for scheduled jobs

- [ ] **T1.3.5** — `PrescriptionItem`: Add `@@index([drugId])`
  - **Use case:** Drug usage reporting across prescriptions

- [ ] **T1.3.6** — `SaleItem`: Add `@@index([drugId, saleId])`
  - **Use case:** Critical for drug sales analytics

- [ ] **T1.3.7** — `GSTLedgerEntry`: Add `@@index([storeId, date, eventType])`
  - **Use case:** GST period filing queries (GSTR-1/GSTR-2 reporting)

- [ ] **T1.3.8** — `LoyaltyEvent`: Add `@@index([profileId, eventType])`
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

- [ ] **T1.4.1** — Change `Sale.invoiceNumber` from `@unique` to `@@unique([storeId, invoiceNumber])`
  - **Prisma Change:** Remove `@unique` from `invoiceNumber` field, add `@@unique([storeId, invoiceNumber])` at model level
  - **Impact:** Each pharmacy gets its own invoice sequence (correct domain constraint)
  - **⚠️ Pre-check:** Verify no duplicate `(storeId, invoiceNumber)` pairs exist before migration:
    ```sql
    SELECT "storeId", "invoiceNumber", COUNT(*)
    FROM "Sale"
    GROUP BY "storeId", "invoiceNumber"
    HAVING COUNT(*) > 1;
    ```

---

### 1.5 Fix rxNumberCounter Race Condition 🔴

> `Store.rxNumberCounter` is an integer incremented on every prescription creation. Under concurrent load, standard read-modify-write will produce **duplicate counter values**.

- [ ] **T1.5.1** — Update application code to use atomic increment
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

- [ ] **T1.6.1** — Evaluate `LocationMapping.storeId` removal
  - **Reason:** `drugId → Drug.storeId` already gives the store
  - **Action:** Check if any queries filter `LocationMapping` by `storeId` directly. If so, keep for query perf. If not, remove.

- [ ] **T1.6.2** — Evaluate `LoyaltyEvent.storeId` removal
  - **Reason:** `profileId → LoyaltyProfile.storeId` already carries it
  - **Action:** Check query patterns before removing

- [ ] **T1.6.3** — Evaluate `LoyaltyReward.storeId` removal
  - **Reason:** `profileId → LoyaltyProfile.storeId` already carries it
  - **Action:** Check query patterns before removing

---

## Phase 2 — Structural Merge (Week 3–6)

> **Goal:** Backward-compatible structural changes with feature flags to switch old vs new code paths.  
> **Risk Level:** 🟡 Medium — requires code changes alongside schema changes.  
> **Prerequisites:** Phase 1 complete, feature flag infrastructure ready, dual-read patterns understood.

---

### 2.1 Merge AdminPin into User 🔴

> PIN security is duplicated across `User` (pinHash, pinAttempts, pinLockedUntil) and `AdminPin` (adds `salt`, `lastUsedAt`). The 1:1 relation adds no value.

- [ ] **T2.1.1** — Add `salt` and `lastUsedAt` columns to `User` model
  - **Prisma Change:** Add `pinSalt String?` and `pinLastUsedAt DateTime?` to `User`
  - **Migration:** Create migration adding columns

- [ ] **T2.1.2** — Write data migration script to copy AdminPin data to User
  - **Script:** For each `AdminPin` record, update the corresponding `User` with `salt` and `lastUsedAt`
  - **Validation:** Count AdminPin records vs updated User records — must match

- [ ] **T2.1.3** — Update application code to read from User instead of AdminPin
  - **Files to audit:**
    - [ ] Search for all `AdminPin` references in backend code
    - [ ] Search for `prisma.adminPin` usage
    - [ ] Replace with `User.pinSalt` / `User.pinLastUsedAt` reads
  - **Feature Flag:** `USE_MERGED_PIN_AUTH` — dual-read both tables during transition

- [ ] **T2.1.4** — Mark `AdminPin` model as deprecated
  - Add `@deprecated` comment in schema
  - Log warning if AdminPin table is still accessed

- [ ] **T2.1.5** — Drop `AdminPin` model (Phase 3 cleanup)
  - **Wait until:** All code paths verified on new User columns for 2+ weeks

---

### 2.2 Deprecate User.role Enum → Full RBAC 🔴

> Two role systems exist: static `UserRole` enum on User AND dynamic `UserRoleAssignment` + `Role` + `Permission` RBAC tables. The enum is redundant and confusing.

- [ ] **T2.2.1** — Create built-in Role records matching enum values
  - **Roles to create:** `ADMIN`, `PHARMACIST`, `TECHNICIAN`, `CASHIER`
  - **Script:** Seed these as built-in Role records with `builtIn: true`
  - **Idempotent:** Check if already exists before creating

- [ ] **T2.2.2** — Assign UserRoleAssignments for all existing users
  - **Script:** For each User, create a `UserRoleAssignment` record matching their current `role` enum value
  - **Validation:**
    ```sql
    SELECT u.id, u.role, ura.roleId
    FROM "User" u
    LEFT JOIN "UserRoleAssignment" ura ON u.id = ura."userId"
    WHERE ura.id IS NULL;
    -- Should return 0 rows after migration
    ```

- [ ] **T2.2.3** — Deploy dual-read code (check both User.role AND UserRoleAssignment)
  - **Pattern:** Read from `UserRoleAssignment` first; fallback to `User.role` if no assignment found
  - **Feature Flag:** `USE_RBAC_ROLES`
  - **Files to audit:**
    - [ ] Search for `user.role` reads in backend
    - [ ] Search for `UserRole.` enum references
    - [ ] Replace with RBAC role checks

- [ ] **T2.2.4** — Verify all users have correct RBAC assignments
  - Run verification query in production for 2+ weeks
  - Monitor for any role-check failures

- [ ] **T2.2.5** — Drop `User.role` column and `UserRole` enum
  - **Prisma Change:** Remove `role UserRole @default(CASHIER)` from User model
  - **Remove:** `enum UserRole { ... }` definition
  - **⚠️ Only after** dual-read has been verified in production

---

### 2.3 Remove User.faceDataUrl 🟢

> `UserAvatar` model handles all avatar/biometric image storage with versioning and content-addressed dedup.

- [ ] **T2.3.1** — Scan for non-null `faceDataUrl` values
  ```sql
  SELECT id, email, faceDataUrl FROM "User" WHERE "faceDataUrl" IS NOT NULL;
  ```

- [ ] **T2.3.2** — Migrate non-null values to `UserAvatar` records
  - **Script:** Create `UserAvatar` records for each User with a `faceDataUrl`

- [ ] **T2.3.3** — Update application code to stop reading `faceDataUrl`
  - [ ] Search codebase for `faceDataUrl` references
  - [ ] Replace with `UserAvatar` queries

- [ ] **T2.3.4** — Drop `faceDataUrl` column from `User` model

---

### 2.4 Drop TaxRate Model 🟢

> Standalone table with `hsnCode` + `gstRate` and no FK to `HsnCode`. Fully superseded by `HsnCode → TaxSlab`.

- [ ] **T2.4.1** — Verify zero application code references to `TaxRate`
  - [ ] Search for `TaxRate` in backend code
  - [ ] Search for `prisma.taxRate` usage
  - [ ] Search for `tax_rate` or `taxRate` in frontend code

- [ ] **T2.4.2** — Drop `TaxRate` table
  - **Prisma Change:** Remove `model TaxRate { ... }` from schema
  - **Migration:** Delete table

---

### 2.5 Remove Drug.hsnCode String Column 🟡

> Same concept stored twice: a raw `hsnCode` string AND a FK `hsnCodeId → HsnCode`. Only the FK should exist.

- [ ] **T2.5.1** — Audit code for `Drug.hsnCode` string reads
  - [ ] Search for `drug.hsnCode` (not `drug.hsnCodeId`) in codebase
  - [ ] List all files that read the string column

- [ ] **T2.5.2** — Backfill null `hsnCodeId` from `hsnCode` string
  - **Script:** For each Drug where `hsnCodeId IS NULL AND hsnCode IS NOT NULL`:
    - Find matching `HsnCode` record by code
    - Set `hsnCodeId` to the matched record's ID
  - **Validation:** `SELECT COUNT(*) FROM "Drug" WHERE "hsnCodeId" IS NULL AND "hsnCode" IS NOT NULL` → should be 0

- [ ] **T2.5.3** — Update all code to use `Drug.hsnCodeId → HsnCode.code` path
  - Replace all `drug.hsnCode` string reads with joined `hsnCode.code` reads

- [ ] **T2.5.4** — Drop `hsnCode` string column from `Drug` model

---

### 2.6 Remove Drug.gstRate Column 🟡

> GST rate is duplicated on Drug and derivable from `HsnCode → TaxSlab.rate`. This creates desync risk.

- [ ] **T2.6.1** — Audit all billing/tax logic reading `Drug.gstRate`
  - [ ] Search for `drug.gstRate` in codebase
  - [ ] Map all files and functions that derive tax from this field

- [ ] **T2.6.2** — Update all billing logic to derive GST from `HsnCode → TaxSlab` chain
  - **Impact areas:**
    - [ ] POS / Sale creation
    - [ ] Invoice generation
    - [ ] GST reporting / GSTR-1 / GSTR-2
    - [ ] Credit note calculations
    - [ ] Purchase order processing

- [ ] **T2.6.3** — Add computed helper function: `getGstRateForDrug(drugId)`
  - Returns rate from `Drug.hsnCodeId → HsnCode → TaxSlab.rate`
  - Use this everywhere instead of direct `drug.gstRate` access

- [ ] **T2.6.4** — Drop `gstRate` column from `Drug` model
  - **⚠️ Only after** all billing logic is verified on new derivation path

---

### 2.7 Merge PatientAudit into AuditLog 🟡

> `PatientAudit` tracks changes to Patient records. `AuditLog` already handles ALL entity changes including patients. This is double logging.

- [ ] **T2.7.1** — Ensure `AuditLog` carries all fields from `PatientAudit`
  - Compare schemas: what does `PatientAudit` store that `AuditLog` doesn't?
  - Add any missing fields to `AuditLog` if needed

- [ ] **T2.7.2** — Update all audit-write code to use `AuditLog` for patient changes
  - [ ] Search for `PatientAudit` or `patientAudit` in codebase
  - [ ] Replace with `AuditLog` writes using `entityType: 'Patient'`

- [ ] **T2.7.3** — Migrate historical PatientAudit records to AuditLog
  - **Script:** Insert all `PatientAudit` records into `AuditLog` with `entityType = 'Patient'`
  - **Validation:** Count records before and after

- [ ] **T2.7.4** — Drop `PatientAudit` model
  - **⚠️ Only after** verification that all patient audit data is captured in `AuditLog`

---

## Phase 3 — Architecture Split (Month 2–3)

> **Goal:** More invasive structural changes requiring coordinated deploys.  
> **Risk Level:** 🔴 High — involves creating new tables, migrating data, updating multiple UI components.  
> **Prerequisites:** Phase 1 & 2 complete, thorough testing plan, rollback procedures.

---

### 3.1 Create EmployeeProfile Table (Split User God Object) 🔴

> The User model is doing 4 jobs: auth, RBAC identity, HR profile, biometric security. With 30+ columns, it violates Single Responsibility and hurts query performance.

- [ ] **T3.1.1** — Design `EmployeeProfile` model
  ```prisma
  model EmployeeProfile {
    id                    String    @id @default(cuid())
    userId                String    @unique
    hourlyRate            Decimal?  @db.Decimal(10, 2)
    monthlyRate           Decimal?  @db.Decimal(10, 2)
    joiningDate           DateTime?
    employeeId            String?
    emergencyContactName  String?
    emergencyContactPhone String?
    shiftId               String?
    signatureUrl          String?
    createdAt             DateTime  @default(now())
    updatedAt             DateTime  @updatedAt

    user  User   @relation(fields: [userId], references: [id], onDelete: Cascade)
    shift Shift? @relation(fields: [shiftId], references: [id])
  }
  ```

- [ ] **T3.1.2** — Create Prisma migration for `EmployeeProfile` table

- [ ] **T3.1.3** — Write data migration script
  - Copy `hourlyRate`, `monthlyRate`, `joiningDate`, `employeeId`, `emergencyContactName`, `emergencyContactPhone`, `shiftId`, `signatureUrl` from non-null User records to `EmployeeProfile`
  - **Validation:** All Users with HR data should have a corresponding `EmployeeProfile`

- [ ] **T3.1.4** — Update application code to read/write from `EmployeeProfile`
  - [ ] HR management pages
  - [ ] Shift assignment logic
  - [ ] Payroll/rate calculations
  - [ ] Employee signature rendering
  - [ ] Admin employee management

- [ ] **T3.1.5** — Rename `User.signatureUrl` → `User.pharmacistSignatureUrl` (if keeping on User at all)
  - Clarify distinction between pharmacist signature (User) and store stamp (Store)

- [ ] **T3.1.6** — Drop HR columns from User model
  - Remove: `hourlyRate`, `monthlyRate`, `joiningDate`, `employeeId`, `emergencyContactName`, `emergencyContactPhone`, `shiftId`
  - **⚠️ Only after** all reads/writes migrated to `EmployeeProfile`

---

### 3.2 Remove StoreOverlay Stock Fields 🟡

> `StoreOverlay.stockQuantity` and `.reorderLevel` duplicate what `InventoryBatch.baseUnitQuantity` tracks authoritatively. The overlay fields are stale caches.

- [ ] **T3.2.1** — Audit all reads of `StoreOverlay.stockQuantity`
  - [ ] Search codebase for `stockQuantity` in StoreOverlay context
  - [ ] Map UI components that display this value

- [ ] **T3.2.2** — Update all inventory reads to aggregate from `InventoryBatch`
  - Replace: `storeOverlay.stockQuantity`
  - With: `SUM(inventoryBatch.baseUnitQuantity) WHERE drugId = X AND storeId = Y AND deletedAt IS NULL`
  - Create a helper function: `getStockForDrug(drugId, storeId)`

- [ ] **T3.2.3** — Update UI components
  - [ ] POS stock display
  - [ ] Inventory list views
  - [ ] Reorder alerts
  - [ ] Dashboard stock summaries

- [ ] **T3.2.4** — Drop `stockQuantity` and `reorderLevel` from `StoreOverlay`

---

### 3.3 Fix Dispense / DispenseEvent Coupling 🟡

> `Dispense` and `DispenseEvent` both track the dispensing pipeline but are loosely coupled. `Dispense` has `refillId` + status machine; `DispenseEvent` has `prescriptionId` + timestamps. Circular dependency: `Sale.dispenseId → Dispense` and `Dispense` produces a `Sale`.

- [ ] **T3.3.1** — Add `dispenseId` FK to `DispenseEvent`
  - Make `DispenseEvent` a proper child of `Dispense`
  - **Prisma:** Add `dispenseId String` + FK relation to `DispenseEvent`

- [ ] **T3.3.2** — Remove orphaned `prescriptionId` from `DispenseEvent`
  - Derive via `Dispense.refill.prescription` chain instead

- [ ] **T3.3.3** — Merge step timestamps into `Dispense`
  - Evaluate which `DispenseEvent` timestamps should be denormalized onto `Dispense` for fast reads

- [ ] **T3.3.4** — Break Sale ↔ Dispense circular dependency
  - **Current:** `Sale.dispenseId → Dispense` AND `Dispense` → creates `Sale`
  - **Fix:** Remove `Sale.dispenseId`; add `Dispense.saleId` instead (Dispense owns its Sale)

- [ ] **T3.3.5** — Denormalize `dispensedQuantity` onto `PrescriptionItem`
  - Avoids the 5-hop join: `Prescription → PrescriptionVersion → Dispense → Refill → Prescription`
  - For fast "what was dispensed?" queries

---

### 3.4 Normalize EmailAccount Credentials 🟢

> `EmailAccount` mixes SMTP config with OAuth Gmail tokens — two authentication paradigms in one row.

- [ ] **T3.4.1** — Design `EmailAccountCredential` child table
  ```prisma
  model EmailAccountCredential {
    id                String   @id @default(cuid())
    emailAccountId    String
    type              String   // "SMTP" | "GMAIL_OAUTH"
    gmailAccessToken  String?
    gmailRefreshToken String?
    gmailTokenExpiry  DateTime?
    createdAt         DateTime @default(now())
    updatedAt         DateTime @updatedAt

    emailAccount EmailAccount @relation(fields: [emailAccountId], references: [id], onDelete: Cascade)
  }
  ```
  - Or: Use a `credentials Json` column on `EmailAccount`

- [ ] **T3.4.2** — Migrate OAuth token data from EmailAccount to new table
- [ ] **T3.4.3** — Update email sending logic to read from new structure
- [ ] **T3.4.4** — Drop OAuth columns from `EmailAccount`

---

### 3.5 Global Prescriber Table 🟡

> Currently `Prescriber` is store-scoped. The same doctor is duplicated in every pharmacy. At scale (10,000 pharmacies), a popular doctor could have thousands of duplicate records.

- [ ] **T3.5.1** — Design `GlobalPrescriber` model
  ```prisma
  model GlobalPrescriber {
    id              String       @id @default(cuid())
    name            String
    licenseNumber   String       @unique
    specialty       String?
    clinic          String?
    createdAt       DateTime     @default(now())
    updatedAt       DateTime     @updatedAt

    prescribers Prescriber[]
  }
  ```

- [ ] **T3.5.2** — Add `globalPrescriberId` optional FK to `Prescriber`
  - **Prisma:** Add `globalPrescriberId String?` + FK relation

- [ ] **T3.5.3** — Write deduplication script
  - Group `Prescriber` records by `licenseNumber`
  - Create `GlobalPrescriber` record for each unique license
  - Link all matching `Prescriber` records via `globalPrescriberId`

- [ ] **T3.5.4** — Update prescription UI to suggest existing global prescribers
  - When a store adds a prescriber, check `GlobalPrescriber` by license number first

---

### 3.6 Handle LoyaltyProgram Orphan 🟢

> `LoyaltyProgram` has `storeId`, `tierName`, `pointsRequired`, `benefits` — but zero FK relationships. No other table references it. Completely orphaned.

- [ ] **T3.6.1** — Determine if `LoyaltyProgram` is used anywhere in the app
  - [ ] Search for `LoyaltyProgram` or `loyaltyProgram` in codebase
  - [ ] Check if it was intended to be linked to `LoyaltyProfile` or `LoyaltyReward`

- [ ] **T3.6.2** — Either redesign with proper FKs or drop the model

---

### 3.7 Refactor Sale GST Field Explosion 🟡

> Sale has 8 separate GST-related decimal columns (cgst, sgst, igst, cess, taxable, tax, isIgst, placeOfSupply). Also has dual patient references (`patientId` AND `dispenseForPatientId`).

- [ ] **T3.7.1** — Evaluate consolidation approach:
  - **Option A:** `SaleGSTBreakdown` child table (one row per HSN slab per sale)
  - **Option B:** `gstBreakdown Json` column on Sale
  - **Recommendation:** Option A for queryability

- [ ] **T3.7.2** — Resolve dual patient columns
  - Clarify: `patientId` vs `dispenseForPatientId` — when is each used?
  - If they serve different purposes, document clearly
  - If overlapping, consolidate

---

### 3.8 Sensitive Data Extraction 🟡

> `Store.bankDetails` is a Json blob containing sensitive financial data. Should be a separate encrypted table.

- [ ] **T3.8.1** — Design `BankDetails` model with encryption
  ```prisma
  model BankDetails {
    id            String   @id @default(cuid())
    storeId       String   @unique
    accountName   String
    accountNumber String   // Encrypted at application layer
    ifscCode      String
    bankName      String
    branchName    String?
    upiId         String?
    createdAt     DateTime @default(now())
    updatedAt     DateTime @updatedAt

    store Store @relation(fields: [storeId], references: [id], onDelete: Cascade)
  }
  ```

- [ ] **T3.8.2** — Migrate data from `Store.bankDetails` Json to new table
- [ ] **T3.8.3** — Implement application-level encryption for sensitive fields
- [ ] **T3.8.4** — Update all bank details reads/writes
- [ ] **T3.8.5** — Drop `bankDetails` Json column from Store

---

## Phase 4 — Partitioning & Scale (Month 4+)

> **Goal:** Introduce time-based partitioning, archival pipelines, and database-level security.  
> **Risk Level:** 🔴 High — requires PostgreSQL-level operations, potentially downtime for large table restructuring.  
> **Prerequisites:** Phases 1–3 complete, DBA involvement, monitoring infrastructure.

---

### 4.1 Time-Based Partitioning 🔴

> High-growth tables need partitioning before they become unmanageable.

- [ ] **T4.1.1** — Partition `StockMovement` by `(storeId, month)`
  - **Growth:** Per transaction — will be the largest table
  - **Strategy:** PostgreSQL declarative partitioning
  - **Archive:** After 1 year, summarize into monthly aggregates

- [ ] **T4.1.2** — Partition `AuditLog` by month
  - **Growth:** Per user action — legal requirement (never delete)
  - **Archive:** Move partitions > 12 months to cold storage (S3 via pg_dump)

- [ ] **T4.1.3** — Partition `AccessLog` by month
  - **Growth:** Per login — retain 90 days hot, 2 years cold
  - **Archive:** S3 after 90 days

- [ ] **T4.1.4** — Partition `GSTLedgerEntry` by period (YYYY-MM)
  - **Growth:** Per sale/purchase — regulatory requirement
  - **Lock:** Use `GSTPeriodSnapshot.status = FILED` to make filed partitions read-only

- [ ] **T4.1.5** — Partition `Sale` by `(storeId, year)`
  - **Archive:** After 5 years, archive to cold storage. Keep last 2 years hot.

- [ ] **T4.1.6** — Partition `SaleItem` by sale year (follow Sale partitioning)

---

### 4.2 Archival Pipeline 🟡

- [ ] **T4.2.1** — Set up `pg_partman` or TimescaleDB for automatic partition management
- [ ] **T4.2.2** — Configure S3 cold storage for archived partitions
- [ ] **T4.2.3** — Set up automated data retention policies:
  - `SMSMessageLog` / `WhatsAppMessageLog` → Auto-purge after 90 days
  - `ScanAudit` → Purge after 30 days (keep anomalies only)
  - `APIRequest` → Purge after 30 days, aggregate into hourly summaries
  - `PatientAdherence` → Purge resolved entries > 2 years
  - `BackupPlan` / `BackupSnapshot` → Purge records > 90 days

---

### 4.3 Row-Level Security (RLS) 🟡

> Defense-in-depth: even if application code has a bug, cross-tenant data leakage is impossible at the database layer.

- [ ] **T4.3.1** — Add RLS policies on `Patient` table (storeId isolation)
- [ ] **T4.3.2** — Add RLS policies on `Sale` table
- [ ] **T4.3.3** — Add RLS policies on `InventoryBatch` table
- [ ] **T4.3.4** — Add RLS policies on `Prescription` table
- [ ] **T4.3.5** — Configure PostgreSQL roles for application connections with RLS enforcement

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

## Phase 5 — Scalability Architecture (Ongoing)

> **Goal:** Architectural improvements for 10,000+ pharmacy scale.

---

### 5.1 Universal Medicine Master 🔴

- [ ] **T5.1.1** — Ensure every `Drug` record has a `canonicalId` (link to MedicineMaster)
  - **Target:** 100% coverage within 6 months
  - **Track:** `SELECT COUNT(*) FROM "Drug" WHERE "canonicalId" IS NULL`

- [ ] **T5.1.2** — Make `canonicalId` non-nullable after full migration
  - **⚠️ Only when** zero null values remain

- [ ] **T5.1.3** — Remove duplicate descriptive fields from `Drug`
  - Once `canonicalId` is mandatory: `name`, `genericName`, `strength`, `form`, `manufacturer` become redundant
  - Drug becomes a thin store-specific view of `MedicineMaster`

- [ ] **T5.1.4** — Leverage `MedicineVersion` for change tracking
  - Already in place — excellent design. Formalize versioning workflow.

---

### 5.2 CQRS-Style Read Models 🟡

- [ ] **T5.2.1** — Mark read model tables clearly in code/docs:
  - `PerformanceMetric`
  - `EmployeeBehaviorMetric`
  - `MarginLedger`
  - Patient analytics cache (denormalized fields on `Patient`)

- [ ] **T5.2.2** — Ensure read models are never updated in-line during a transaction
  - Rebuild them asynchronously (background jobs)

- [ ] **T5.2.3** — Add `version` / `checksum` / `lastRebuiltAt` column to detect stale data

---

### 5.3 Event-Based Architecture 🟡

> `StockMovement`, `AuditLog`, `GSTLedgerEntry`, and `LoyaltyEvent` are naturally append-only event logs.

- [ ] **T5.3.1** — Model these tables explicitly as immutable event streams
  - Add `processedAt DateTime?` column to track downstream processing

- [ ] **T5.3.2** — Integrate with message queue (BullMQ / Kafka)
  - Decouple event production from downstream processing (reporting, alerts, analytics)

- [ ] **T5.3.3** — Set up event consumers for:
  - Reporting pipeline
  - Alert generation (low stock, near-expiry)
  - Analytics aggregation

---

### 5.4 Patient Cross-Store Identity 🟢

> Patient is store-scoped. A patient visiting two pharmacies gets two records. This limits drug interaction risk detection across stores.

- [ ] **T5.4.1** — Design `GlobalPatientIdentity` model
  - Phone number hash, demographic fingerprint
  - Opt-in for privacy compliance

- [ ] **T5.4.2** — Add `globalPatientId` optional FK to `Patient`

- [ ] **T5.4.3** — Build deduplication pipeline
  - Match by phone number hash
  - Allow patients to link their records across stores

---

## Phase 6 — Long-Term Design Vision

> **Goal:** Architectural patterns for billions of sales, real-time analytics, and multi-store chains.

---

### 6.1 Multi-Store Chain Support 🟡

> For pharmacy chains (multiple stores under one owner), the architecture needs an Organization model above Store.

- [ ] **T6.1.1** — Design `Organization` model
  ```prisma
  model Organization {
    id        String   @id @default(cuid())
    name      String
    gstin     String?  // Group-level GSTIN
    type      String   // "CHAIN" | "STANDALONE"
    ownerId   String
    createdAt DateTime @default(now())
    updatedAt DateTime @updatedAt

    owner  User    @relation(fields: [ownerId], references: [id])
    stores Store[]

    @@index([ownerId])
  }
  ```

- [ ] **T6.1.2** — Add `organizationId` FK to `Store` (nullable, backward compatible)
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
