# Profile Picture Fix - Onboarding to Profile Page Sync

## Problem
After completing onboarding, the profile picture uploaded in step-1 was not appearing on the `/profile` page.

## Root Cause
The onboarding flow was using a separate temporary upload system (`/onboarding/profile/upload-request`) that stored profile pictures in a temporary location. However, the `/profile` page fetches avatars from the dedicated avatar system (`/avatar/me` endpoint), which uses a completely different storage mechanism with `UserAvatar` and `AvatarObject` database tables.

## Solution
Modified the `AssetUploader` component to use the avatar system directly when uploading profile pictures, regardless of whether it's during onboarding or in the store profile settings.

### Changes Made

#### 1. Frontend: `components/store/profile/AssetUploader.tsx`
- **Before**: Profile pictures during onboarding used `/onboarding/profile/upload-request` and `/onboarding/profile/process`
- **After**: Profile pictures now use `/avatar/request-upload` and `/avatar/complete-upload` endpoints directly
- This ensures profile pictures are immediately stored in the avatar system and will appear on the profile page

#### 2. Backend: `backend/src/services/onboarding/onboardingService.js`
- **Removed**: Redundant profile picture processing logic that tried to migrate temp onboarding images to the avatar system after onboarding completion
- **Reason**: No longer needed since profile pictures are now uploaded directly to the avatar system during step-1

## How It Works Now

### Onboarding Flow (Step 1)
1. User uploads profile picture in `/onboarding/step-1`
2. `AssetUploader` component detects `type='profile'`
3. Uploads directly to avatar system via:
   - `POST /avatar/request-upload` → Get presigned URL
   - `PUT` to R2 storage → Upload file
   - `POST /avatar/complete-upload` → Process and create `UserAvatar` + `AvatarObject` records
4. Profile picture is immediately available in the avatar system

### Profile Page
1. User navigates to `/profile`
2. Profile page fetches avatar via `GET /avatar/me`
3. Avatar is found and displayed ✅

## Benefits
- ✅ Profile pictures uploaded during onboarding now appear on the profile page
- ✅ Eliminates duplicate storage (no more temp onboarding images)
- ✅ Consistent avatar system across the entire application
- ✅ Cleaner code with less migration logic

## Testing
To verify the fix:
1. Start a fresh onboarding flow
2. Upload a profile picture in step-1
3. Complete all onboarding steps
4. Navigate to `/profile`
5. Verify the profile picture appears correctly

## Technical Details

### Avatar System Endpoints
- `POST /avatar/request-upload` - Request presigned URL for upload
- `POST /avatar/complete-upload` - Process uploaded file and create avatar records
- `GET /avatar/me` - Get current user's avatar URL

### Database Tables
- `UserAvatar` - Links users to their avatar versions
- `AvatarObject` - Stores avatar file metadata with deduplication via SHA hash

### Storage Path
Profile pictures are now stored at:
```
/identity/{store_id}/users/{user_id}/v{timestamp}.webp
```

## Notes
- The fix maintains backward compatibility with existing store profile uploads
- Logo uploads still use the onboarding/store-specific endpoints
- Only profile pictures are routed through the avatar system
