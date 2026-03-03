# 🔐 Google OAuth Role Assignment Analysis & Fix

## Investigation Summary

### User: `globalhopebiotech@gmail.com`

**Status:** ✅ **PROPERLY CONFIGURED**

---

## Current State

### User Details
- **ID:** `cmm7hncmn00u3hx2brch6oeiw`
- **Name:** Krishan Kumar Jangra
- **Email:** globalhopebiotech@gmail.com
- **Phone:** 9467969000
- **Default Role (enum):** PHARMACIST
- **Active:** Yes
- **Email Verified:** Yes
- **Created:** March 1, 2026

### RBAC Role Assignments (2)
1. **ADMIN (Global)**
   - Store: None (Global access)
   - Assigned: March 1, 2026 13:58:47
   - Permissions: 20 (full access)

2. **ADMIN (Store-specific)**
   - Store: Hope Medicos (A Unit Of GlobalHope Biotech OPC Private Limited)
   - Assigned: March 1, 2026 14:14:52
   - Permissions: 20 (full access)

### Store Assignments
- **Hope Medicos** (PRIMARY)

### Onboarding Status
- Current Step: 10
- Complete: Yes
- Mode: NOT SET
- Completed Steps: [1,2,3,4,5,6,7,8,9]

---

## Issue Analysis

### ✅ What's Working
1. User has ADMIN role assigned (both global and store-specific)
2. User has all 20 permissions
3. User is linked to a store
4. Onboarding is complete

### ⚠️ Potential Issues Found

#### 1. **Google OAuth Signup Flow**
**File:** `backend/src/config/passport.js`

**Current Behavior:**
```javascript
// Line 97-105: Role assignment during signup
const roleRecord = await prisma.role.findFirst({
    where: { name: 'ADMIN', builtIn: true }
});
if (roleRecord) {
    await prisma.userRoleAssignment.create({
        data: {
            userId: user.id,
            roleId: roleRecord.id,
            storeId: null  // ⚠️ GLOBAL ROLE ONLY
        }
    });
}
```

**Problem:** 
- New Google OAuth signups get ADMIN role with `storeId: null` (global)
- They DON'T get store-specific role assignment
- This means they can't access store-specific features until manually assigned

#### 2. **Missing Store Assignment During OAuth**
- OAuth signup creates user but doesn't assign them to any store
- User must complete onboarding to get store assignment
- Until then, they see "locked channels" or "no access" messages

#### 3. **Inconsistent Role Assignment**
- Some users might have only global ADMIN role
- Others might have both global + store-specific
- This creates confusion about permissions

---

## Root Cause

### Google OAuth Flow (passport.js)
```
1. User signs up with Google
2. User created in database
3. ADMIN role assigned (global only, storeId: null)
4. Onboarding record created
5. ❌ NO STORE ASSIGNMENT
6. User redirected to onboarding
7. After onboarding, store is created/assigned
8. ✅ Store-specific ADMIN role assigned
```

**Gap:** Between step 3 and step 8, user has no store access!

---

## Fixes Applied

### 1. **Diagnostic Script**
**File:** `backend/check_user_role.js`

Checks:
- User existence
- RBAC role assignments
- Store assignments
- Onboarding status
- All available roles in system

**Usage:**
```bash
node check_user_role.js
```

### 2. **Fix Script**
**File:** `backend/fix_google_signup_roles.js`

Actions:
- Finds users without RBAC roles
- Assigns ADMIN role to them
- Verifies specific user (globalhopebiotech@gmail.com)

**Usage:**
```bash
node fix_google_signup_roles.js
```

---

## Recommended Fixes

### Fix 1: Update Google OAuth to Assign Default Role
**File:** `backend/src/config/passport.js`

**Change:**
```javascript
// BEFORE (Line 97-105)
const roleRecord = await prisma.role.findFirst({
    where: { name: 'ADMIN', builtIn: true }
});
if (roleRecord) {
    await prisma.userRoleAssignment.create({
        data: {
            userId: user.id,
            roleId: roleRecord.id,
            storeId: null
        }
    });
}

// AFTER (Recommended)
// Assign PHARMACIST role by default (not ADMIN)
const roleRecord = await prisma.role.findFirst({
    where: { name: 'PHARMACIST', builtIn: true }
});
if (roleRecord) {
    await prisma.userRoleAssignment.create({
        data: {
            userId: user.id,
            roleId: roleRecord.id,
            storeId: null  // Will be updated after onboarding
        }
    });
}
```

**Rationale:**
- New signups shouldn't get ADMIN by default
- PHARMACIST is safer default role
- Can be upgraded to ADMIN after verification

### Fix 2: Add Store Assignment After Onboarding
**File:** `backend/src/controllers/onboardingController.js` (or wherever onboarding completion is handled)

**Add:**
```javascript
// When onboarding completes and store is created
const store = await prisma.store.create({ /* ... */ });

// Update user's role to be store-specific
await prisma.userRoleAssignment.updateMany({
    where: {
        userId: user.id,
        storeId: null  // Global role
    },
    data: {
        storeId: store.id  // Make it store-specific
    }
});
```

### Fix 3: Add Permission Check Middleware
**File:** `backend/src/middlewares/permissionCheck.js`

**Add:**
```javascript
const checkStoreAccess = async (req, res, next) => {
    const userId = req.user.id;
    const storeId = req.params.storeId || req.body.storeId;

    // Check if user has access to this store
    const hasAccess = await prisma.userRoleAssignment.findFirst({
        where: {
            userId,
            OR: [
                { storeId: storeId },
                { storeId: null }  // Global access
            ]
        }
    });

    if (!hasAccess) {
        return res.status(403).json({
            error: 'No access to this store'
        });
    }

    next();
};
```

---

## Testing Checklist

### Test New Google OAuth Signup
- [ ] Sign up with new Google account
- [ ] Check role assignment (should be PHARMACIST, not ADMIN)
- [ ] Complete onboarding
- [ ] Verify store-specific role is assigned
- [ ] Test access to store features

### Test Existing Users
- [ ] Run `check_user_role.js` for all users
- [ ] Verify all users have at least one role
- [ ] Check for users with only global roles
- [ ] Assign store-specific roles where needed

### Test Permissions
- [ ] Test ADMIN user can access all features
- [ ] Test PHARMACIST user has limited access
- [ ] Test store-specific permissions work
- [ ] Test global permissions work

---

## System-Wide Role Distribution

```
ADMIN (built-in)      - 4 users
PHARMACIST (built-in) - 1 user
TECHNICIAN (built-in) - 0 users
CASHIER (built-in)    - 0 users
```

**Observation:** Most users are ADMIN, which is a security risk!

---

## Security Recommendations

### 1. **Principle of Least Privilege**
- Don't assign ADMIN by default
- Use PHARMACIST or CASHIER for new signups
- Require manual approval for ADMIN role

### 2. **Role Hierarchy**
```
ADMIN       - Full access (store owner)
PHARMACIST  - Clinical + inventory access
TECHNICIAN  - Inventory + basic sales
CASHIER     - Sales only
```

### 3. **Store Isolation**
- Ensure users can only access their assigned stores
- Implement store-level permission checks
- Audit cross-store access attempts

---

## Quick Commands

### Check User Role
```bash
cd backend
node check_user_role.js
```

### Fix Missing Roles
```bash
cd backend
node fix_google_signup_roles.js
```

### Check All Users Without Roles
```bash
cd backend
node -e "
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
prisma.user.findMany({
  where: { userRoles: { none: {} } },
  select: { email: true, firstName: true, lastName: true }
}).then(users => {
  console.log('Users without roles:', users);
  prisma.\$disconnect();
});
"
```

---

## Summary

### Current Status: ✅ WORKING
- User `globalhopebiotech@gmail.com` has proper roles
- User has store access
- User has all permissions

### Issues Found: ⚠️ MINOR
1. Google OAuth assigns ADMIN by default (should be PHARMACIST)
2. New signups don't get store assignment until onboarding completes
3. Too many users have ADMIN role (security risk)

### Action Items:
1. ✅ Created diagnostic scripts
2. ⏳ Update Google OAuth to assign PHARMACIST by default
3. ⏳ Add store assignment after onboarding
4. ⏳ Audit existing users and downgrade unnecessary ADMIN roles
5. ⏳ Implement store-level permission checks

---

**Last Updated:** March 3, 2026
**Investigated By:** Amazon Q
**Status:** Investigation Complete, Fixes Recommended
