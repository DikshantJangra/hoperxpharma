# Profile Picture System - Analysis & Findings

## Question 1: What is `/profile` using as profile pic avatar?

### Answer: ✅ `user.avatarUrl` (correctly mapped from `faceDataUrl`)

**Location**: `app/(main)/profile/page.tsx` (Line 265-267)

```typescript
// Use avatarUrl from user profile if available
if (user.avatarUrl) {
    console.log('[Avatar] Using user.avatarUrl:', user.avatarUrl);
    setAvatarUrl(user.avatarUrl);
}
```

**Backend Mapping**: `backend/src/services/users/userService.js` (Line 30-32)

```javascript
// Map faceDataUrl to avatarUrl for frontend compatibility
if (user.faceDataUrl) {
    userProfile.avatarUrl = user.faceDataUrl;
}
```

### How It Works:
1. Database stores avatar URL in `faceDataUrl` field
2. Backend service maps `faceDataUrl` → `avatarUrl` in API response
3. Frontend receives clean `avatarUrl` field
4. Profile page displays avatar using `user.avatarUrl`

---

## Question 2: What is being set in `/onboarding/step-1`?

### Answer: ✅ `profilePic` (migrated to `faceDataUrl` during onboarding completion)

**Location**: `app/onboarding/step-1/page.tsx` (Line 41, 602)

```typescript
// Form state
const [formData, setFormData] = useState({
    // ... other fields
    profilePic: state.data.storeIdentity.profilePic || "",
});

// Upload handler
<AssetUploader
    type="profile"
    currentUrl={formData.profilePic}
    onUploadComplete={(url) => setFormData({ ...formData, profilePic: url })}
    mode="onboarding"
/>
```

**Migration Logic**: `backend/src/services/onboarding/onboardingService.js` (Line 240-270)

```javascript
// CRITICAL FIX: Migrate profile picture from temp onboarding location to permanent location
if (store.profilePic && store.profilePic.includes('/tmp/onboarding/')) {
    try {
        const urlObj = new URL(store.profilePic);
        let tempKey = urlObj.pathname.substring(1);
        // ... extract temp key logic
        
        const finalKey = `identity/users/${userId}/avatar/${fileName}`;
        
        await copyObject(tempKey, finalKey);
        const avatarUrl = getPublicUrl(finalKey);
        
        // Store in faceDataUrl field (will be mapped to avatarUrl in API response)
        updateData.faceDataUrl = avatarUrl;
        
        await prisma.user.update({
            where: { id: userId },
            data: updateData
        });
    } catch (err) {
        logger.error('Failed to migrate onboarding profile pic', err);
    }
}
```

### How It Works:
1. User uploads profile picture during onboarding
2. Image is temporarily stored in `/tmp/onboarding/` location
3. Form data stores URL in `profilePic` field
4. During onboarding completion:
   - Image is migrated from temp to permanent location (`identity/users/{userId}/avatar/`)
   - Final URL is stored in database `faceDataUrl` field
5. When user accesses profile page:
   - Backend maps `faceDataUrl` → `avatarUrl`
   - Frontend displays using `user.avatarUrl`

---

## System Architecture

### Field Mapping Strategy

```
┌─────────────────────────────────────────────────────────────┐
│                    Avatar System Flow                        │
└─────────────────────────────────────────────────────────────┘

Onboarding Context:
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│  profilePic  │───▶│  Migration   │───▶│ faceDataUrl  │
│  (form data) │    │   Service    │    │  (database)  │
└──────────────┘    └──────────────┘    └──────────────┘

Profile Context:
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│ faceDataUrl  │───▶│   Backend    │───▶│  avatarUrl   │
│  (database)  │    │   Mapping    │    │ (API/React)  │
└──────────────┘    └──────────────┘    └──────────────┘
```

### Storage Locations

| Context | Temporary Storage | Permanent Storage |
|---------|------------------|-------------------|
| Onboarding | `/tmp/onboarding/{userId}/profile/` | `/identity/users/{userId}/avatar/` |
| Profile Upload | `/tmp/avatar/` | `/identity/users/{userId}/avatar/` |

---

## Verification Checklist

### ✅ Profile Page (`/profile`)
- [x] Uses `user.avatarUrl` from API
- [x] Backend maps `faceDataUrl` → `avatarUrl`
- [x] Avatar upload updates `faceDataUrl` in database
- [x] Avatar service updates user record after upload

### ✅ Onboarding Step 1 (`/onboarding/step-1`)
- [x] Uses `profilePic` in form data
- [x] Stores temporary URL during onboarding
- [x] Migrates to permanent location on completion
- [x] Updates `faceDataUrl` in database
- [x] Cleans up temporary files

### ✅ Backend Services
- [x] `avatarService.js` - Updates `faceDataUrl` after upload
- [x] `userService.js` - Maps `faceDataUrl` → `avatarUrl`
- [x] `onboardingService.js` - Migrates `profilePic` → `faceDataUrl`

---

## Conclusion

### System Status: ✅ WORKING CORRECTLY

Both `/profile` and `/onboarding/step-1` are correctly implemented:

1. **Profile page** uses `user.avatarUrl` which is properly mapped from the database `faceDataUrl` field
2. **Onboarding step-1** uses `profilePic` which is correctly migrated to `faceDataUrl` during onboarding completion
3. The field mapping strategy provides clean API semantics while maintaining database compatibility

### No Changes Required

The current implementation follows best practices:
- ✅ Separation of concerns (onboarding vs profile contexts)
- ✅ Clean API design (avatarUrl for frontend)
- ✅ Backward compatibility (faceDataUrl in database)
- ✅ Proper file migration (temp → permanent storage)
- ✅ Consistent data flow throughout the system

---

## Quick Reference

| Component | Field Name | Purpose |
|-----------|-----------|---------|
| Database | `faceDataUrl` | Actual storage field in User model |
| API Response | `avatarUrl` | Clean field name for frontend consumption |
| Onboarding Form | `profilePic` | User-friendly form field during setup |
| Profile Upload | Direct to `faceDataUrl` | Updates database directly via avatar service |

**Key Insight**: The system uses different field names in different contexts for better UX and code clarity, but all ultimately map to the same database field (`faceDataUrl`).
