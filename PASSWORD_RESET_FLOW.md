# Password Reset Flow Diagram

## Complete User Journey

```
┌─────────────────────────────────────────────────────────────────────┐
│                         LOGIN PAGE                                   │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │  [Email Input]                                                 │  │
│  │  [Password Input]                                              │  │
│  │  [Sign In Button]                                              │  │
│  │                                                                 │  │
│  │  Forgot password? ← Click here                                 │  │
│  └───────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────────┐
│                    FORGOT PASSWORD FORM                              │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │  Reset Password                                                │  │
│  │  Enter your email to receive a secure link                    │  │
│  │                                                                 │  │
│  │  [Email Input]                                                 │  │
│  │  [Send Reset Link Button]                                      │  │
│  │                                                                 │  │
│  │  ← Back to login                                               │  │
│  └───────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────────┐
│                         BACKEND                                      │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │  1. Validate email format                                      │  │
│  │  2. Check rate limiting (1 per 60 seconds)                     │  │
│  │  3. Check if user exists (silently)                            │  │
│  │  4. Generate secure token (32 bytes)                           │  │
│  │  5. Store in PasswordReset table                               │  │
│  │  6. Send email via Gmail OAuth                                 │  │
│  │  7. Return success (always, for security)                      │  │
│  └───────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────────┐
│                      EMAIL INBOX                                     │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │  From: HopeRxPharma                                            │  │
│  │  Subject: Reset Your HopeRxPharma Password                     │  │
│  │                                                                 │  │
│  │  ┌─────────────────────────────────────────────────────────┐  │  │
│  │  │  [Rx Logo]                                               │  │  │
│  │  │  HopeRxPharma                                            │  │  │
│  │  │                                                           │  │  │
│  │  │  Hello John,                                             │  │  │
│  │  │                                                           │  │  │
│  │  │  We received a request to reset your password.           │  │  │
│  │  │  Click below to reset your password or sign in directly. │  │  │
│  │  │                                                           │  │  │
│  │  │  [Reset Password Button] ← Click here                    │  │  │
│  │  │                                                           │  │  │
│  │  │  Security Note:                                           │  │  │
│  │  │  • Expires in 15 minutes                                 │  │  │
│  │  │  • One-time use only                                     │  │  │
│  │  │  • Can reset password OR sign in directly                │  │  │
│  │  └─────────────────────────────────────────────────────────┘  │  │
│  └───────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────────┐
│                   RESET PASSWORD PAGE                                │
│                    (Token Verification)                              │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │  [Loading Spinner]                                             │  │
│  │  Verifying your reset link...                                  │  │
│  └───────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
                              ↓
                    ┌─────────┴─────────┐
                    │                   │
              Valid Token          Invalid/Expired
                    │                   │
                    ↓                   ↓
┌──────────────────────────────┐  ┌──────────────────────────────┐
│     CHOOSE ACTION            │  │      ERROR STATE             │
│  ┌────────────────────────┐  │  │  ┌────────────────────────┐  │
│  │  Hi John!              │  │  │  │  ⚠️                     │  │
│  │  How would you like    │  │  │  │  Link Invalid          │  │
│  │  to proceed?           │  │  │  │                        │  │
│  │                        │  │  │  │  This reset link has   │  │
│  │  [Sign in directly]    │  │  │  │  expired or is invalid │  │
│  │  (Magic Link)          │  │  │  │                        │  │
│  │                        │  │  │  │  [Back to Login]       │  │
│  │  [Reset my password]   │  │  │  └────────────────────────┘  │
│  │                        │  │  └──────────────────────────────┘
│  │  ← Back to login       │  │
│  └────────────────────────┘  │
└──────────────────────────────┘
         │              │
         │              │
    Magic Link    Reset Password
         │              │
         ↓              ↓
┌──────────────┐  ┌──────────────────────────────┐
│   INSTANT    │  │   RESET PASSWORD FORM        │
│   LOGIN      │  │  ┌────────────────────────┐  │
│              │  │  │  Create New Password   │  │
│  ✓ Logged in │  │  │                        │  │
│  → Dashboard │  │  │  [New Password]        │  │
└──────────────┘  │  │  [Confirm Password]    │  │
                  │  │                        │  │
                  │  │  [Reset Password]      │  │
                  │  │                        │  │
                  │  │  ← Back                │  │
                  │  └────────────────────────┘  │
                  └──────────────────────────────┘
                              ↓
                  ┌──────────────────────────────┐
                  │      SUCCESS STATE           │
                  │  ┌────────────────────────┐  │
                  │  │  ✓                     │  │
                  │  │  Password Reset!       │  │
                  │  │                        │  │
                  │  │  Your password has     │  │
                  │  │  been successfully     │  │
                  │  │  reset.                │  │
                  │  │                        │  │
                  │  │  [Go to Login]         │  │
                  │  └────────────────────────┘  │
                  └──────────────────────────────┘
                              ↓
                  ┌──────────────────────────────┐
                  │       LOGIN PAGE             │
                  │  Login with new password     │
                  └──────────────────────────────┘
```

## Security Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    SECURITY LAYERS                           │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  1. Rate Limiting                                            │
│     └─ 1 request per 60 seconds per email                   │
│                                                              │
│  2. Email Enumeration Protection                             │
│     └─ Always returns success (never reveals if email exists)│
│                                                              │
│  3. Secure Token Generation                                  │
│     └─ 32-byte cryptographically secure random token        │
│                                                              │
│  4. Time-Limited Access                                      │
│     └─ 15-minute expiration window                          │
│                                                              │
│  5. One-Time Use                                             │
│     └─ Token marked as used after consumption               │
│                                                              │
│  6. Password Validation                                      │
│     └─ Minimum 8 characters, complexity requirements        │
│                                                              │
│  7. Secure Cookies                                           │
│     └─ httpOnly, secure, sameSite protection                │
│                                                              │
│  8. HTTPS Only                                               │
│     └─ All links use HTTPS in production                    │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## Database Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    DATABASE OPERATIONS                       │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  1. Request Reset                                            │
│     ├─ Check User exists (User table)                       │
│     ├─ Check recent resets (PasswordReset table)            │
│     └─ Create new reset record                              │
│                                                              │
│  2. Verify Token                                             │
│     ├─ Find token (PasswordReset table)                     │
│     ├─ Check expiration                                      │
│     ├─ Check if used                                         │
│     └─ Return user info                                      │
│                                                              │
│  3. Reset Password                                           │
│     ├─ Verify token (PasswordReset table)                   │
│     ├─ Hash new password                                     │
│     ├─ Update user password (User table)                    │
│     └─ Mark token as used                                    │
│                                                              │
│  4. Magic Link Login                                         │
│     ├─ Verify token (PasswordReset table)                   │
│     ├─ Get user data (User table)                           │
│     ├─ Generate auth tokens                                  │
│     ├─ Mark token as used                                    │
│     └─ Update last login                                     │
│                                                              │
│  5. Cleanup (Periodic)                                       │
│     └─ Delete expired tokens                                 │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## API Flow

```
┌─────────────────────────────────────────────────────────────┐
│                      API ENDPOINTS                           │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  POST /api/v1/auth/forgot-password                          │
│  ├─ Input: { email }                                        │
│  ├─ Rate Limit: 1 per 60s                                   │
│  └─ Output: { success, message }                            │
│                                                              │
│  GET /api/v1/auth/verify-reset-token?token=...             │
│  ├─ Input: token (query param)                              │
│  └─ Output: { success, email, firstName }                   │
│                                                              │
│  POST /api/v1/auth/reset-password                           │
│  ├─ Input: { token, newPassword }                           │
│  ├─ Validates: Password complexity                          │
│  └─ Output: { success, message }                            │
│                                                              │
│  POST /api/v1/auth/login-with-reset-token                   │
│  ├─ Input: { token }                                        │
│  ├─ Sets: httpOnly cookies (accessToken, refreshToken)     │
│  └─ Output: { success, user, accessToken, refreshToken }   │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## Error Handling Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    ERROR SCENARIOS                           │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  Invalid Email Format                                        │
│  └─ Show: "Invalid email format"                            │
│                                                              │
│  Rate Limited                                                │
│  └─ Show: "Please wait X seconds before requesting again"   │
│                                                              │
│  Email Service Down                                          │
│  └─ Show: "Failed to send email. Please try again later."   │
│                                                              │
│  Invalid Token                                               │
│  └─ Show: "Invalid or expired reset link"                   │
│                                                              │
│  Expired Token                                               │
│  └─ Show: "This reset link has expired. Request a new one." │
│                                                              │
│  Used Token                                                  │
│  └─ Show: "This reset link has already been used"           │
│                                                              │
│  Password Mismatch                                           │
│  └─ Show: "Passwords do not match"                          │
│                                                              │
│  Weak Password                                               │
│  └─ Show: "Password must be at least 8 characters"          │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## Success States

```
┌─────────────────────────────────────────────────────────────┐
│                    SUCCESS SCENARIOS                         │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  Reset Email Sent                                            │
│  ├─ Toast: "Reset link sent to your email"                  │
│  └─ Return to password login screen                         │
│                                                              │
│  Token Verified                                              │
│  ├─ Show: Choice screen with user's first name              │
│  └─ Options: Magic link login OR reset password             │
│                                                              │
│  Password Reset                                              │
│  ├─ Toast: "Password reset successful!"                     │
│  ├─ Show: Success screen with checkmark                     │
│  └─ Button: "Go to Login"                                   │
│                                                              │
│  Magic Link Login                                            │
│  ├─ Toast: "Login successful!"                              │
│  ├─ Set: Auth cookies                                        │
│  └─ Redirect: Dashboard                                      │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

**This flow ensures a secure, user-friendly password reset experience with multiple options and comprehensive error handling.**
