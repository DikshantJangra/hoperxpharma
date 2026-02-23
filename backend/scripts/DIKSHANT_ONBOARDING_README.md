# Dikshant Onboarding Backup & Restore Scripts

This directory contains scripts to backup and restore the complete onboarding data for user `dikshantjangra1@gmail.com`.

## 📁 Files

- **`manage_dikshant_onboarding.js`** - Master script (recommended)
- **`backup_dikshant_onboarding.js`** - Standalone backup script
- **`restore_dikshant_onboarding.js`** - Standalone restore script
- **`backups/`** - Directory where backups are stored

## 🚀 Quick Start

### Using the Master Script (Recommended)

```bash
cd backend/scripts

# Backup current data
node manage_dikshant_onboarding.js backup

# Restore from latest backup
node manage_dikshant_onboarding.js restore

# Full test cycle (backup → delete → restore)
node manage_dikshant_onboarding.js full-cycle

# List all backups
node manage_dikshant_onboarding.js list
```

## 📖 Detailed Usage

### 1. Backup Onboarding Data

Creates a timestamped backup of all onboarding data (9 steps):

```bash
node manage_dikshant_onboarding.js backup
```

**What it backs up:**
- User information (email, name, phone)
- Current onboarding step (1-10)
- Completed steps array
- All onboarding data:
  - Store Identity (name, address, logo, profile)
  - Licensing (DL, GST, PAN)
  - Timings (operating hours, holidays)
  - Inventory settings
  - POS configuration
  - Suppliers
  - Users/Staff
  - Integrations (Email, WhatsApp, SMS, Payment)
  - Imports (Patients, Inventory, Sales)

**Output:**
- `backups/dikshant_onboarding_YYYY-MM-DD.json` - Timestamped backup
- `backups/dikshant_onboarding_latest.json` - Always points to latest

### 2. Restore Onboarding Data

Restores user and all onboarding steps from backup:

```bash
# Restore from latest backup
node manage_dikshant_onboarding.js restore

# Restore from specific backup
node manage_dikshant_onboarding.js restore backups/dikshant_onboarding_2024-01-15.json
```

**What it does:**
1. Creates/updates user with backed up details
2. Deletes existing onboarding progress (if any)
3. Recreates onboarding progress with all 9 steps
4. Preserves all data sections

**Safe to run:**
- ✅ If user doesn't exist - creates new user
- ✅ If user exists - updates and restores onboarding
- ✅ If onboarding exists - replaces with backup

### 3. Delete User

Removes user and all onboarding data:

```bash
node manage_dikshant_onboarding.js delete
```

⚠️ **Warning:** This permanently deletes the user and onboarding data. Make sure you have a backup first!

### 4. Full Cycle Test

Tests the complete backup/restore workflow:

```bash
node manage_dikshant_onboarding.js full-cycle
```

**Process:**
1. ✅ Backs up current data
2. 🗑️ Deletes user and onboarding
3. 🔄 Restores from backup
4. ✅ Verifies all data is intact

Perfect for testing before production use!

### 5. List Backups

Shows all available backups:

```bash
node manage_dikshant_onboarding.js list
```

## 📊 Backup File Structure

```json
{
  "user": {
    "email": "dikshantjangra1@gmail.com",
    "phoneNumber": "8950625090",
    "firstName": "Dikshant",
    "lastName": "Jangra",
    "isEmailVerified": true
  },
  "onboarding": {
    "currentStep": 10,
    "completedSteps": [1, 2, 3, 4, 5, 6, 7, 8, 9],
    "data": {
      "storeIdentity": { ... },
      "licensing": { ... },
      "timings": { ... },
      "inventory": { ... },
      "pos": { ... },
      "suppliers": [ ... ],
      "users": [ ... ],
      "integrations": { ... },
      "imports": { ... }
    },
    "isComplete": false
  },
  "backedUpAt": "2024-01-15T10:30:00.000Z"
}
```

## 🎯 Common Use Cases

### Scenario 1: Before Deleting User
```bash
# 1. Backup first
node manage_dikshant_onboarding.js backup

# 2. Delete user (for testing/cleanup)
node manage_dikshant_onboarding.js delete

# 3. Restore when needed
node manage_dikshant_onboarding.js restore
```

### Scenario 2: Testing Onboarding Flow
```bash
# Run full cycle to test backup/restore
node manage_dikshant_onboarding.js full-cycle
```

### Scenario 3: Recovering from Mistake
```bash
# Restore from latest backup
node manage_dikshant_onboarding.js restore

# Or restore from specific date
node manage_dikshant_onboarding.js restore backups/dikshant_onboarding_2024-01-15.json
```

### Scenario 4: Regular Backups
```bash
# Add to cron or run manually before major changes
node manage_dikshant_onboarding.js backup
```

## 🔒 Data Preserved

All 9 onboarding steps are preserved:

1. **Step 1: Business Type** - Retail Pharmacy selection
2. **Step 2: Store Identity** - Name, address, logo, profile
3. **Step 3: Licensing** - DL, GST, PAN documents
4. **Step 4: Timings** - Operating hours, holidays
5. **Step 5: Inventory** - Settings and thresholds
6. **Step 6: POS** - Billing configuration
7. **Step 7: Suppliers** - Supplier list
8. **Step 8: Integrations** - Email (Gmail), WhatsApp, etc.
9. **Step 9: Imports** - Patient, inventory, sales data

## ⚠️ Important Notes

1. **OAuth Users**: The script sets `passwordHash: 'oauth_user'` for restored users (Google OAuth)
2. **Email Verification**: Preserves `isEmailVerified` status
3. **Sensitive Data**: Backup files contain OAuth tokens - keep them secure!
4. **Backup Location**: `backend/scripts/backups/` (gitignored)
5. **Idempotent**: Safe to run restore multiple times

## 🐛 Troubleshooting

### "User not found"
```bash
# Check if user exists in database
node -e "const {PrismaClient} = require('@prisma/client'); const p = new PrismaClient(); p.user.findUnique({where:{email:'dikshantjangra1@gmail.com'}}).then(u => console.log(u))"
```

### "Backup file not found"
```bash
# List available backups
node manage_dikshant_onboarding.js list

# Or check directory
ls -la backend/scripts/backups/
```

### "No onboarding progress found"
```bash
# User exists but no onboarding data - create a backup first or start fresh
```

## 📝 Example Output

### Backup
```
📦 BACKUP: Starting backup for dikshantjangra1@gmail.com...
✅ Found user: Dikshant Jangra (ID: cmlnkf32u0000cb2b8udedz2z)
✅ Found onboarding progress (Step 10/10)

✅ Backup saved:
   - Timestamped: backups/dikshant_onboarding_2024-01-15.json
   - Latest: backups/dikshant_onboarding_latest.json

📊 Summary: Step 10, 9 completed steps

✨ Done!
```

### Restore
```
🔄 RESTORE: Starting restore for dikshantjangra1@gmail.com...
✅ Loaded backup from: backups/dikshant_onboarding_latest.json
✅ User ready: Dikshant Jangra (ID: cmlnkf32u0000cb2b8udedz2z)
✅ Onboarding progress restored

📊 Summary:
   - Current Step: 10
   - Completed: [1, 2, 3, 4, 5, 6, 7, 8, 9]
   - Data sections: storeIdentity, licensing, timings, inventory, pos, suppliers, users, integrations, imports

✨ Done!
```

## 🔗 Related Files

- `backend/prisma/schema.prisma` - Database schema
- `backend/src/controllers/onboarding/onboarding.controller.js` - Onboarding API
- `contexts/OnboardingContext.tsx` - Frontend onboarding state

## 📞 Support

For issues or questions, contact the development team or check the main project README.

---

**Last Updated:** 2024-01-15  
**Maintained By:** HopeRxPharma Development Team
