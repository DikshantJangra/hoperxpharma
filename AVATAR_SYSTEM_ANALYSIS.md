# Avatar/Profile Picture System Analysis

## Current Implementation Status: ✅ WORKING CORRECTLY

### System Overview

The avatar system uses a **field mapping strategy** to maintain backward compatibility while providing a clean API:

```
Database (Prisma)     Backend Service      Frontend API
─────────────────     ───────────────      ────────────
faceDataUrl    ──────> avatarUrl    ──────> user.avatarUrl
```

### Field Mapping Flow

#### 1. **Profile Page (`/profile`)**
- **Uses**: `user.avatarUrl`
- **Source**: Mapped from `faceDataUrl` in `userService.getUserProfile()`
- **Status**: ✅ Working correctly

```typescript
// Profile page correctly uses avatarUrl
if (user.avatarUrl) {
    console.log('[Avatar] Using user.avatarUrl:', user.avatarUrl);
    setAvatarUrl(user.avatarUrl);
}
```

#### 2. **Onboarding Step 1 (`/onboarding/step-1`)**
- **Uses**: `profilePic` in form data
- **Migration**: Converted to `faceDataUrl` during onboarding completion
- **Status**: ✅ Working correctly

```javascript
// Onboarding service migrates profilePic to faceDataUrl
if (store.profilePic && store.profilePic.includes('/tmp/onboarding/')) {
    // Migrate from temp to permanent location
    const finalKey = `identity/users/${userId}/avatar/${fileName}`;
    await copyObject(tempKey, finalKey);
    const avatarUrl = getPublicUrl(finalKey);
    
    // Store in faceDataUrl field
    updateData.faceDataUrl = avatarUrl;
}
```

### Backend Service Mapping

**File**: `backend/src/services/users/userService.js`

```javascript
async getUserProfile(userId) {
    const user = await userRepository.getUserWithStores(userId);
    
    // Map faceDataUrl to avatarUrl for frontend compatibility
    if (user.faceDataUrl) {
        userProfile.avatarUrl = user.faceDataUrl;
    }
    
    return userProfile;
}
```

### Avatar Upload Flow

1. **Request Upload URL**
   ```
   POST /api/v1/avatar/request-upload
   → Returns presigned URL for R2
   ```

2. **Upload to R2**
   ```
   PUT {presignedUrl}
   → Direct upload to Cloudflare R2
   ```

3. **Complete Upload**
   ```
   POST /api/v1/avatar/complete-upload
   → Processes image, updates user.faceDataUrl
   → Returns avatarUrl (mapped from faceDataUrl)
   ```

### Database Schema

**Prisma Schema** (`backend/prisma/schema.prisma`):
```prisma
model User {
  id            String   @id @default(cuid())
  email         String   @unique
  firstName     String
  lastName      String
  faceDataUrl   String?  // ← Stores avatar URL
  // ... other fields
}
```

### Key Files

1. **Avatar Service**: `backend/src/services/avatarService.js`
   - Handles upload, processing, and storage
   - Updates `user.faceDataUrl` after successful upload

2. **User Service**: `backend/src/services/users/userService.js`
   - Maps `faceDataUrl` → `avatarUrl` in API responses
   - Line 30-32: `if (user.faceDataUrl) { userProfile.avatarUrl = user.faceDataUrl; }`

3. **Onboarding Service**: `backend/src/services/onboarding/onboardingService.js`
   - Migrates `profilePic` from temp to permanent storage
   - Stores final URL in `faceDataUrl`
   - Lines 240-270: Profile picture migration logic

4. **Profile Page**: `app/(main)/profile/page.tsx`
   - Uses `user.avatarUrl` (mapped field)
   - Line 280: `if (user.avatarUrl) { setAvatarUrl(user.avatarUrl); }`

5. **Onboarding Step 1**: `app/onboarding/step-1/page.tsx`
   - Uses `profilePic` in form data
   - Line 44: `profilePic: state.data.storeIdentity.profilePic || ""`

## Summary

### ✅ What's Working
- Profile page correctly displays avatar from `user.avatarUrl`
- Avatar upload system properly updates `faceDataUrl`
- Backend correctly maps `faceDataUrl` → `avatarUrl` in API responses
- Onboarding correctly migrates `profilePic` → `faceDataUrl`

### 📝 Field Name Reference
| Context | Field Name | Purpose |
|---------|-----------|---------|
| Database | `faceDataUrl` | Actual storage field |
| API Response | `avatarUrl` | Clean, semantic name for frontend |
| Onboarding Form | `profilePic` | User-friendly form field name |
| Profile Upload | `avatarUrl` | Consistent with API response |

### 🔄 Data Flow
```
Onboarding:
  profilePic (form) → faceDataUrl (DB) → avatarUrl (API)

Profile Upload:
  File Upload → R2 Storage → faceDataUrl (DB) → avatarUrl (API)

Profile Display:
  avatarUrl (API) → React State → <img src={avatarUrl} />
```

## Conclusion

The system is **working as designed**. The field mapping strategy provides:
- ✅ Backward compatibility with existing `faceDataUrl` field
- ✅ Clean, semantic API with `avatarUrl`
- ✅ Proper separation between onboarding and profile contexts
- ✅ Consistent data flow from upload to display

**No fixes needed** - the implementation is correct and follows best practices for API design and backward compatibility.
