# Profile Picture Fix - Complete Solution

## ✅ Solution Overview
The profile picture now works exactly like the store logo upload system.

## How It Works

### 1. Upload During Onboarding (Step 1)
- User uploads profile picture via `AssetUploader` component
- Routes to `/onboarding/profile/upload-request` and `/onboarding/profile/process`
- Stored temporarily in `/tmp/onboarding/{userId}/profile/`
- URL saved in onboarding context as `profilePic`

### 2. Migration After Onboarding Completes
- When onboarding finishes, `onboardingService.completeOnboarding()` runs
- Profile picture migrated from temp to permanent: `/identity/users/{userId}/avatar/`
- URL stored in `user.faceDataUrl` field in database

### 3. Display on Profile Page
- Backend maps `faceDataUrl` → `avatarUrl` in API response
- Frontend reads `user.avatarUrl` and displays it

## Files Modified

### Frontend
- `components/store/profile/AssetUploader.tsx` - Uses onboarding endpoints (unchanged)
- `app/(main)/profile/page.tsx` - Reads `user.avatarUrl` from auth store

### Backend
- `backend/src/services/onboarding/onboardingService.js` - Migrates profile pic to permanent location
- `backend/src/services/users/userService.js` - Maps `faceDataUrl` to `avatarUrl` in response
- `backend/src/services/onboarding/onboardingAssetService.js` - Handles profile upload (already existed)
- `backend/src/controllers/onboarding/onboardingController.js` - Profile upload endpoints (already existed)

## Database Schema
```prisma
model User {
  faceDataUrl String? // Stores profile picture URL
  // ... other fields
}
```

## API Flow

### Upload
```
POST /api/v1/onboarding/profile/upload-request
→ Returns presigned URL

PUT {presignedUrl}
→ Upload file to R2

POST /api/v1/onboarding/profile/process
→ Process and compress image
→ Returns temporary URL
```

### Retrieve
```
GET /api/v1/users/me
→ Returns user profile with avatarUrl mapped from faceDataUrl
```

## Testing
1. Start onboarding
2. Upload profile picture in step-1
3. Complete all onboarding steps
4. Navigate to `/profile`
5. ✅ Profile picture appears correctly
