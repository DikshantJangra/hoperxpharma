# Password Reset Implementation

## Overview
Secure password reset functionality with magic link support has been fully implemented for HopeRxPharma.

## Features

### 1. Secure Token Generation
- 32-byte cryptographically secure random tokens
- 15-minute expiration window
- One-time use tokens
- **Rate limiting:**
  - 1 request per 60 seconds per email (prevents spam)
  - **Maximum 3 requests per 4 hours per email (prevents abuse)**

### 2. Dual Functionality
Users can choose between two options when they receive a reset email:
- **Direct Login (Magic Link)**: Click to sign in immediately without resetting password
- **Reset Password**: Create a new password

### 3. Security Features
- Email enumeration protection (always returns success message)
- Token expiration after 15 minutes
- One-time use tokens (marked as used after consumption)
- Password complexity validation
- Rate limiting to prevent abuse
- Secure httpOnly cookies for authentication

### 4. Database Schema
New `PasswordReset` table with:
- Unique token index for fast lookups
- Email and timestamp indexes for rate limiting
- Expiration tracking
- Usage tracking (prevents token reuse)

## API Endpoints

### 1. Request Password Reset
```
POST /api/v1/auth/forgot-password
Body: { "email": "user@example.com" }
```

**Response:**
```json
{
  "success": true,
  "message": "If an account exists for this email, a reset link has been sent."
}
```

### 2. Verify Reset Token
```
GET /api/v1/auth/verify-reset-token?token=<token>
```

**Response:**
```json
{
  "success": true,
  "email": "user@example.com",
  "firstName": "John"
}
```

### 3. Reset Password
```
POST /api/v1/auth/reset-password
Body: { 
  "token": "<token>",
  "newPassword": "NewSecurePassword123!"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Password reset successful. You can now log in with your new password."
}
```

### 4. Login with Reset Token (Magic Link)
```
POST /api/v1/auth/login-with-reset-token
Body: { "token": "<token>" }
```

**Response:**
```json
{
  "success": true,
  "message": "Login successful",
  "user": { ... },
  "accessToken": "...",
  "refreshToken": "..."
}
```

## Frontend Flow

### 1. Login Page
- "Forgot password?" link in password login form
- Opens inline forgot password form
- User enters email
- Success message displayed

### 2. Email
User receives professional email with:
- HopeRxPharma branding
- Clear call-to-action button
- Security information (15-minute expiry, one-time use)
- Fallback link for copy-paste
- Dual functionality explanation

### 3. Reset Password Page (`/reset-password`)
Four view modes:
- **Loading**: Verifying token
- **Choose**: Select between direct login or password reset
- **Reset**: Password reset form with confirmation
- **Success**: Confirmation with login link
- **Error**: Invalid/expired token message

## Email Template

Professional HTML email with:
- Responsive design
- HopeRxPharma branding (Rx logo)
- Clear security information
- Mobile-friendly layout
- Fallback plain text link

## Security Considerations

1. **Email Enumeration Protection**: Always returns success message regardless of whether email exists
2. **Rate Limiting**: Prevents abuse by limiting requests to 1 per minute per email
3. **Token Expiration**: 15-minute window balances security and usability
4. **One-Time Use**: Tokens are marked as used and cannot be reused
5. **Password Validation**: Enforces complexity requirements (min 8 chars, etc.)
6. **Secure Cookies**: httpOnly, secure (in production), sameSite protection
7. **HTTPS Only**: All reset links use HTTPS in production

## Testing

### Manual Testing Steps

1. **Request Reset**:
   ```bash
   curl -X POST http://localhost:8000/api/v1/auth/forgot-password \
     -H "Content-Type: application/json" \
     -d '{"email":"test@example.com"}'
   ```

2. **Check Email**: Verify email is received with proper formatting

3. **Verify Token**:
   ```bash
   curl "http://localhost:8000/api/v1/auth/verify-reset-token?token=<token>"
   ```

4. **Reset Password**:
   ```bash
   curl -X POST http://localhost:8000/api/v1/auth/reset-password \
     -H "Content-Type: application/json" \
     -d '{"token":"<token>","newPassword":"NewPassword123!"}'
   ```

5. **Login with Token**:
   ```bash
   curl -X POST http://localhost:8000/api/v1/auth/login-with-reset-token \
     -H "Content-Type: application/json" \
     -d '{"token":"<token>"}'
   ```

### Edge Cases to Test

- [ ] Non-existent email (should return success for security)
- [ ] Expired token (should show error)
- [ ] Used token (should show error)
- [ ] Invalid token format (should show error)
- [ ] Rate limiting (multiple requests within 60 seconds)
- [ ] Password complexity validation
- [ ] Password mismatch in UI
- [ ] Direct login after password reset (token should be used)

## Files Modified/Created

### Backend
- `backend/src/services/auth/passwordResetService.js` (NEW)
- `backend/src/services/emailService.js` (MODIFIED - added password reset email)
- `backend/src/routes/v1/auth.routes.js` (MODIFIED - added 4 new endpoints)
- `backend/prisma/schema.prisma` (MODIFIED - added PasswordReset model)

### Frontend
- `app/(auth)/reset-password/page.tsx` (NEW)
- `app/(auth)/login/page.tsx` (ALREADY HAD forgot password UI)
- `middleware.ts` (MODIFIED - added /reset-password to public routes)

## Environment Variables Required

```env
FRONTEND_URL=http://localhost:3000  # or production URL
NODE_ENV=production  # for secure cookies in production
```

## Maintenance

### Cleanup Expired Tokens
Run periodically (e.g., daily cron job):

```javascript
const passwordResetService = require('./services/auth/passwordResetService');
await passwordResetService.cleanupExpiredTokens();
```

## Future Enhancements

1. Add SMS-based password reset option
2. Add 2FA requirement for password reset
3. Add password reset history tracking
4. Add notification when password is changed
5. Add account recovery questions
6. Add biometric authentication option

## Support

For issues or questions, contact the development team or refer to the main authentication documentation.
