# Database Migrations - Implementation Guide

## Overview

This directory contains SQL migrations and supporting scripts for implementing database refactoring tasks from the comprehensive schema audit. These migrations address critical security, data integrity, and data quality issues.

## Migration Files

### 001_add_check_constraints.sql
**Status:** ✅ Ready to deploy  
**Phase:** 6.1, 6.2, 6.3, 9.2, 9.3  
**Purpose:** Add CHECK constraints for data integrity

**What it does:**
- Financial totals validation (Sale, PurchaseOrder)
- Inventory constraints (positive quantities, valid dates)
- Date/time validation (DOB in past, expiry after creation)
- Numeric field validation (positive amounts, percentage ranges)
- String format validation (email, phone, GSTIN, PAN)

**Prerequisites:**
- Run `004_cleanup_null_values.sql` first
- Test on staging environment
- Backup database before applying

**Deployment:**
```bash
psql $DATABASE_URL -f 001_add_check_constraints.sql
```

**Rollback:**
See comments in file for DROP CONSTRAINT statements

---

### 002_add_immutability_triggers.sql
**Status:** ✅ Ready to deploy  
**Phase:** 5.2, 6.2  
**Purpose:** Add database triggers for audit logging and data validation

**What it does:**
- Logs Sale soft-deletions to AuditLog
- Logs Patient sensitive data modifications
- Logs Prescription modifications
- Validates stock movements before insert
- Prevents GSTLedgerEntry updates/deletes (when model exists)

**Prerequisites:**
- Ensure AuditLog table exists
- Test trigger performance on staging
- Review audit log storage capacity

**Deployment:**
```bash
psql $DATABASE_URL -f 002_add_immutability_triggers.sql
```

**Rollback:**
```bash
# See rollback section in file
DROP TRIGGER IF EXISTS sale_soft_delete_audit ON "Sale";
DROP FUNCTION IF EXISTS log_sale_soft_delete();
# ... etc
```

---

### 003_add_not_null_constraints.sql
**Status:** ⚠️ Deploy AFTER cleanup  
**Phase:** 9.1  
**Purpose:** Add NOT NULL constraints to critical fields

**What it does:**
- Enforces required fields across all major tables
- Prevents NULL values in critical business fields
- Ensures data completeness

**Prerequisites:**
- **MUST run `004_cleanup_null_values.sql` first**
- Verify no NULL values remain in target fields
- Test on staging with production-size data

**Deployment:**
```bash
# First, run cleanup
psql $DATABASE_URL -f 004_cleanup_null_values.sql

# Verify cleanup
psql $DATABASE_URL -c "SELECT * FROM \"DataCleanupAudit\" ORDER BY \"cleanupDate\" DESC LIMIT 100;"

# Then apply constraints
psql $DATABASE_URL -f 003_add_not_null_constraints.sql
```

**Rollback:**
```bash
# Change SET NOT NULL to DROP NOT NULL for each column
ALTER TABLE "User" ALTER COLUMN "firstName" DROP NOT NULL;
# ... etc
```

---

### 004_cleanup_null_values.sql
**Status:** ✅ Ready to deploy  
**Phase:** 9.1  
**Purpose:** Clean up existing NULL values before adding constraints

**What it does:**
- Sets reasonable defaults for NULL values
- Marks invalid records for review
- Creates audit trail of all changes
- Exports cleanup log to DataCleanupAudit table

**Prerequisites:**
- Backup database
- Review default values in script
- Prepare to investigate flagged records

**Deployment:**
```bash
psql $DATABASE_URL -f 004_cleanup_null_values.sql
```

**Post-deployment:**
```bash
# Review cleanup results
psql $DATABASE_URL -c "SELECT * FROM \"DataCleanupAudit\" ORDER BY \"tableName\", \"fieldName\";"

# Investigate records with placeholder values
psql $DATABASE_URL -c "SELECT * FROM \"Patient\" WHERE \"phoneNumber\" LIKE 'INVALID_%';"
psql $DATABASE_URL -c "SELECT * FROM \"Drug\" WHERE \"name\" LIKE 'Unknown Drug %';"
```

---

## Encryption Implementation

### backend/src/utils/encryption.js
**Status:** ✅ Implemented  
**Phase:** 5.1  
**Purpose:** Field-level encryption for PHI and sensitive data

**Features:**
- AES-256-GCM encryption with authenticated encryption
- Encrypt/decrypt individual fields or arrays
- Specialized functions for Patient PHI, OAuth tokens, API keys
- Password/PIN hashing with PBKDF2
- Secure token generation

**Usage:**
```javascript
const { encrypt, decrypt, encryptPatientPHI, decryptPatientPHI } = require('./utils/encryption');

// Encrypt a single value
const encrypted = encrypt('sensitive data');
const decrypted = decrypt(encrypted);

// Encrypt patient PHI
const patient = {
  allergies: ['Penicillin', 'Peanuts'],
  chronicConditions: ['Diabetes', 'Hypertension']
};
const encryptedPatient = encryptPatientPHI(patient);
const decryptedPatient = decryptPatientPHI(encryptedPatient);
```

**Environment Setup:**
```bash
# Add to .env
ENCRYPTION_KEY=your-256-bit-encryption-key-here

# Generate a secure key
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Security Notes:**
- Key is derived from ENCRYPTION_KEY environment variable
- In production, use AWS KMS, Azure Key Vault, or similar
- Implement key rotation strategy (T5.1.8)
- Never commit encryption keys to version control

---

### backend/src/middleware/encryption.middleware.js
**Status:** ✅ Implemented  
**Phase:** 5.1  
**Purpose:** Automatic encryption/decryption via Prisma middleware

**Features:**
- Transparent encryption on write operations
- Automatic decryption on read operations
- Configurable per-model encryption
- Handles arrays and nested data

**Models with encryption:**
- Patient (allergies, chronicConditions)
- EmailAccount (accessToken, refreshToken)
- PlatformEmailConfig (accessToken, refreshToken)
- WhatsAppAccount (accessToken, tempToken)
- GmailConfig (accessToken, refreshToken)
- PaymentGateway (apiKey, apiSecret, webhookSecret)

**Setup:**
```javascript
// In your Prisma client initialization
const { PrismaClient } = require('@prisma/client');
const { registerEncryptionMiddleware } = require('./middleware/encryption.middleware');

const prisma = new PrismaClient();
registerEncryptionMiddleware(prisma);

// Now all operations automatically encrypt/decrypt
const patient = await prisma.patient.create({
  data: {
    firstName: 'John',
    lastName: 'Doe',
    allergies: ['Penicillin'], // Will be encrypted
    chronicConditions: ['Diabetes'] // Will be encrypted
  }
});

// allergies and chronicConditions are automatically decrypted
console.log(patient.allergies); // ['Penicillin']
```

---

## Deployment Order

### Phase 1: Preparation (Week 1)
1. ✅ Review all migration scripts
2. ✅ Set up ENCRYPTION_KEY in environment
3. ✅ Test encryption utilities
4. ✅ Backup production database
5. ✅ Deploy to staging environment

### Phase 2: Data Cleanup (Week 1-2)
1. Deploy `004_cleanup_null_values.sql` to staging
2. Review DataCleanupAudit table
3. Investigate and fix flagged records
4. Deploy to production during maintenance window
5. Verify cleanup results

### Phase 3: Constraints (Week 2)
1. Deploy `001_add_check_constraints.sql` to staging
2. Test constraint violations
3. Fix any data that violates constraints
4. Deploy to production
5. Monitor for constraint violation errors

### Phase 4: NOT NULL Constraints (Week 2-3)
1. Verify cleanup is complete
2. Deploy `003_add_not_null_constraints.sql` to staging
3. Test thoroughly
4. Deploy to production
5. Monitor for NULL insertion attempts

### Phase 5: Triggers (Week 3)
1. Deploy `002_add_immutability_triggers.sql` to staging
2. Test trigger performance
3. Verify audit logs are being created
4. Deploy to production
5. Monitor AuditLog table growth

### Phase 6: Encryption (Week 3-4)
1. Deploy encryption utilities to staging
2. Test encryption/decryption
3. Register Prisma middleware
4. Test all CRUD operations
5. Deploy to production
6. Monitor for encryption errors

---

## Testing Checklist

### Before Deployment
- [ ] All migrations tested on staging
- [ ] Database backup completed
- [ ] Rollback procedures documented
- [ ] Team notified of maintenance window
- [ ] Monitoring alerts configured

### After Deployment
- [ ] Verify constraints are active
- [ ] Check for constraint violations
- [ ] Verify triggers are firing
- [ ] Check AuditLog entries
- [ ] Test encryption/decryption
- [ ] Monitor application errors
- [ ] Review performance metrics

---

## Monitoring

### Key Metrics to Track
1. **Constraint Violations:** Monitor application logs for CHECK constraint errors
2. **Audit Log Growth:** Track AuditLog table size and growth rate
3. **Encryption Performance:** Monitor query latency for encrypted fields
4. **Data Quality:** Track NULL value insertion attempts
5. **Trigger Performance:** Monitor trigger execution time

### Alerts to Configure
1. High rate of constraint violations
2. AuditLog table approaching storage limits
3. Encryption/decryption errors
4. Trigger execution failures
5. Slow query performance on encrypted fields

---

## Troubleshooting

### Constraint Violation Errors
```sql
-- Find records that violate constraints
SELECT * FROM "Sale" WHERE "total" != "subtotal" + "taxAmount" - "discountAmount" + "roundOff";
SELECT * FROM "InventoryBatch" WHERE "expiryDate" <= "createdAt";
SELECT * FROM "Patient" WHERE "dateOfBirth" >= CURRENT_TIMESTAMP;
```

### Encryption Errors
```javascript
// Test encryption/decryption
const { encrypt, decrypt } = require('./utils/encryption');
const test = 'test data';
const encrypted = encrypt(test);
console.log('Encrypted:', encrypted);
const decrypted = decrypt(encrypted);
console.log('Decrypted:', decrypted);
console.log('Match:', test === decrypted);
```

### Trigger Issues
```sql
-- Check if triggers are active
SELECT * FROM pg_trigger WHERE tgname LIKE '%audit%';

-- Disable trigger temporarily
ALTER TABLE "Sale" DISABLE TRIGGER sale_soft_delete_audit;

-- Re-enable trigger
ALTER TABLE "Sale" ENABLE TRIGGER sale_soft_delete_audit;
```

---

## Next Steps

### Immediate (Week 4-5)
1. Implement key rotation strategy (T5.1.8)
2. Add MagicLink security enhancements (T5.2.5-5.2.8)
3. Implement session management (T5.2.9)
4. Add failed login tracking (T5.2.10)

### Short-term (Month 2)
1. Complete remaining CHECK constraints
2. Implement IGST vs CGST+SGST validation
3. Add GSTLedgerEntry immutability
4. Implement inventory reservation timeout

### Medium-term (Month 3-4)
1. Deploy partitioning scripts (Phase 4)
2. Set up monitoring infrastructure (Phase 10)
3. Implement testing suite (Phase 11)
4. Complete documentation (Phase 12)

---

## Support

For questions or issues:
1. Check TASKS_STATUS_SUMMARY.md for task status
2. Review migration comments for details
3. Test on staging before production
4. Create backup before any deployment

---

**Last Updated:** 2024-02-21  
**Version:** 1.0  
**Status:** Ready for staging deployment
