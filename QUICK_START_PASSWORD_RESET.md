# 🚀 Quick Start: Password Reset

## For Users

### How to Reset Your Password

1. **Go to Login Page**
   - Visit the login page
   - Click "Sign in with password"

2. **Click "Forgot password?"**
   - Enter your email address
   - Click "Send Reset Link"

3. **Check Your Email**
   - Open the email from HopeRxPharma
   - You'll see a professional email with the Rx logo

4. **Choose Your Option**
   - **Option A**: Click "Reset Password" button for instant login
   - **Option B**: Click "Reset Password" to create a new password

5. **Done!**
   - You're now logged in or have a new password

## For Developers

### Quick Test

```bash
# 1. Start backend
cd backend
npm run dev

# 2. Start frontend (in another terminal)
cd ..
npm run dev

# 3. Test the flow
# - Go to http://localhost:3000/login
# - Click "Forgot password?"
# - Enter a valid user email
# - Check email inbox
```

### Test Backend Only

```bash
cd backend
node test-password-reset.js
```

### API Quick Reference

```bash
# Request reset
curl -X POST http://localhost:8000/api/v1/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com"}'

# Verify token
curl "http://localhost:8000/api/v1/auth/verify-reset-token?token=YOUR_TOKEN"

# Reset password
curl -X POST http://localhost:8000/api/v1/auth/reset-password \
  -H "Content-Type: application/json" \
  -d '{"token":"YOUR_TOKEN","newPassword":"NewPassword123!"}'

# Login with token
curl -X POST http://localhost:8000/api/v1/auth/login-with-reset-token \
  -H "Content-Type: application/json" \
  -d '{"token":"YOUR_TOKEN"}'
```

## Configuration Required

### 1. Email Service
Configure at: `/setup/hrp-ml-config`

### 2. Environment Variables
```env
FRONTEND_URL=http://localhost:3000
NODE_ENV=development
```

## Features

✅ Secure 15-minute reset links
✅ One-time use tokens
✅ **Dual rate limiting:**
  - 60 seconds between requests
  - Maximum 3 requests per 4 hours
✅ Magic link OR password reset
✅ Professional branded emails
✅ Mobile responsive
✅ Toast notifications
✅ Error handling

## Security

- Tokens are cryptographically secure (32 bytes)
- Email enumeration protection
- HTTPS only in production
- httpOnly secure cookies
- Password complexity validation
- Automatic token cleanup

## Troubleshooting

**Email not sending?**
- Check email service is configured at `/setup/hrp-ml-config`
- Verify Gmail OAuth is set up
- Check backend logs

**Token expired?**
- Tokens expire after 15 minutes
- Request a new reset link

**Token already used?**
- Each token can only be used once
- Request a new reset link

**Rate limited?**
- Wait 60 seconds between requests
- This prevents abuse

## Support

For detailed documentation, see:
- `PASSWORD_RESET_COMPLETE.md` - Full implementation details
- `PASSWORD_RESET_IMPLEMENTATION.md` - Technical documentation

---

**Status**: ✅ Ready to use
**Last Updated**: February 21, 2026
