# Implementation Plan - Navbar Lock Feature

This plan outlines the steps to implement a client-side session lock feature in the navbar, allowing users to secure their screen using an "Approval PIN" without full logout.

## 1. Goal
Provide a "Quick Lock" mechanism in the platform navbar that overlays the screen and requires the user's "Approval PIN" to unlock. The feature should be secure but stateless (not invalidating the backend session), per user request.

## 2. Technical Strategy

### A. Data Availability
- The `Approval PIN` is stored in the `User` model on the backend.
- We need to ensure the **hash** of this PIN (or the PIN itself, if user insists on client-side check without DB hit, but sending hash is safer) is available to the client.
- **Current State**: `userService.js` removes sensitive data: `const { passwordHash, approvalPin, ...userProfile } = user;`.
- **Change**: We will modify `userService.js` to return `approvalPin` (or a hash if we want to be fancy, but given the user's "Approval PIN" is likely 4 digits and reused, returning the plain PIN over TLS to the authenticated user is the simplest path to "client-side unlock") in the `getUserProfile` response, OR add a `verifyPin` endpoint.
- **Decision**: To strictly follow "without connection to db", we must cache the PIN (or hash) on the client. Since `approvalPin` is 4 digits, hashing it without salt is easily bruteforced, but hashing it WITH salt and sending the hash+salt allows client side verification.
    - *However*, sticking to the user's request for "efficiency" and "stateless", and noting that `approvalPin` is already being set plain text in Onboarding Step 1 state, we will include `approvalPin` in the user profile response so the client can verify it instantly. *Note: This assumes the transmission is over HTTPS and the user device is trusted.*

### B. Frontend Components
1.  **LockContext**: A React Context to manage `isLocked` state.
    - `isLocked`: boolean.
    - `lock()`: sets `isLocked = true`.
    - `unlock(pin)`: verifies PIN against `user.approvalPin`. If match, `isLocked = false`.
2.  **LockScreen**: A high z-index overlay component.
    - Displays a PIN input pad.
    - Blocks all user interaction with the underlying app.
    - Hides sensitive data (blur or opaque background).
3.  **Navbar Integration**: add a Lock icon button in the right section.

### C. Updates
1.  **Backend**: Update `backend/src/services/users/userService.js` to **NOT** exclude `approvalPin` from the returned profile (or include it explicitly). *Wait*, `approvalPin` is currently excluded.
2.  **Frontend**: Update `lib/api/user.ts` to include `approvalPin` in `UserProfile` interface.
3.  **Frontend**: Create `components/auth/LockScreen.tsx`.
4.  **Frontend**: Create `contexts/LockContext.tsx`.
5.  **Frontend**: Update `app/layout.tsx` (or dashboard layout) to include `LockProvider` and `LockScreen`.
6.  **Frontend**: Update `components/dashboard/navbar/Navbar.tsx` to add the Lock button.

## 3. Step-by-Step Implementation

### Step 1: Data Availability
- **File**: `backend/src/services/users/userService.js`
- **Action**: Modify `getUserProfile` and `getAllUsers` to include `approvalPin`. *Actually, only `getUserProfile` (me) needs it.* `getAllUsers` should probably keep it hidden.
- **Verification**: Check `GET /users/me` response contains `approvalPin`.

### Step 2: Frontend Types
- **File**: `lib/api/user.ts`
- **Action**: Add `approvalPin?: string;` to `UserProfile` interface.

### Step 3: Lock Context & Hook
- **File**: `contexts/LockContext.tsx`
- **Action**: Create context with `isLocked`, `lock`, `unlock`. Persist `isLocked` state in `sessionStorage` (so refresh keeps it locked? No, user said "stateless", but "secure". If I refresh and it unlocks, that's not secure. If I refresh and it stays locked, that's better. `sessionStorage` is good).

### Step 4: Lock Screen Component
- **File**: `components/auth/LockScreen.tsx`
- **Action**: UI with opaque background, PIN input (similar to Step 1/7), "Unlock" button.
- **Logic**: Unlocks if input === `user.approvalPin`.

### Step 5: Integration
- **File**: `app/layout.tsx` or `app/dashboard/layout.tsx`
- **Action**: Wrap content in `LockProvider`. Render `<LockScreen />` conditionally properly.
- **File**: `components/dashboard/navbar/Navbar.tsx`
- **Action**: Add `<button onClick={lock}> <FiLock /> </button>` to RightSection.

### Step 6: Testing
- **Action**: Login, click Lock. Verify screen blocked. Enter wrong PIN. Verify blocked. Enter right PIN. Verify unlocked. Refresh page. Verify lock state (optional depending on persistence choice).

