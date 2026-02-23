# Email Verification Resend Feature

## Overview

This feature implements a scalable email verification resend system with daily rate limiting (3 attempts per day) to prevent abuse while ensuring users can verify their email addresses.

## Architecture

### Database Layer

**New Table: `EmailVerificationResend`**
- Tracks resend attempts per email per day
- Enforces unique constraint on `(email, attemptDate)`
- Automatically resets daily via date-based tracking
- Indexed for efficient lookups

```prisma
model EmailVerificationResend {
  id            String   @id @default(cuid())
  email         String
  attemptDate   DateTime @db.Date
  attemptCount  Int      @default(1)
  lastAttemptAt DateTime @default(now())
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  @@unique([email, attemptDate])
  @@index([email, attemptDate])
}
```

### Backend Services

**EmailVerificationService** (`backend/src/services/auth/emailVerificationService.js`)
- `checkResendEligibility(email)`: Check if user can resend
- `resendVerificationEmail(email)`: Send verification email with rate limiting
- `cleanupOldRecords()`: Cleanup records older than 30 days (for cron)

**Key Features:**
- Daily limit: 3 attempts per email
- Cooldown: 60 seconds between attempts
- Automatic rollback if email sending fails
- Graceful error handling

### API Endpoints

**POST `/api/v1/auth/resend-verification`**
- Resend verification email
- Returns attempts left
- Rate limited per day

**GET `/api/v1/auth/resend-eligibility`**
- Check if user can resend
- Returns `canResend`, `attemptsLeft`, `resetTime`

### Frontend Components

**EmailVerificationRequired** (`components/auth/EmailVerificationRequired.tsx`)
- Shows when login fails due to unverified email
- Displays resend button with countdown
- Shows attempts remaining
- Handles all error states gracefully

**Login Flow Integration** (`app/(auth)/login/page.tsx`)
- Detects 403 error with "verify your email" message
- Switches to verification required screen
- Preserves email for resend functionality

## Rate Limiting Strategy

### Daily Limits
- **3 attempts per day** per email address
- Resets at midnight (00:00:00 local server time)
- Tracked via `attemptDate` field (date only, no time)

### Cooldown Period
- **60 seconds** between consecutive attempts
- Prevents rapid-fire requests
- Tracked via `lastAttemptAt` timestamp

### Why This Approach?

1. **Scalable**: Database-backed, works across multiple servers
2. **Automatic Reset**: Date-based tracking resets daily without cron
3. **Abuse Prevention**: Limits spam while allowing legitimate retries
4. **User-Friendly**: Clear feedback on attempts remaining
5. **Fail-Safe**: Rollback mechanism if email sending fails

## Security Considerations

### Prevents
- Email bombing attacks
- Verification spam
- Resource exhaustion

### Allows
- Legitimate users to retry (3x per day)
- Support to manually reset if needed
- Automatic cleanup of old records

## Installation

### 1. Apply Database Migration

```bash
cd backend
node apply_email_verification_migration.js
```

### 2. Update Prisma Schema

```bash
cd backend
npx prisma db pull
npx prisma generate
```

### 3. Restart Backend Server

```bash
npm run dev
```

### 4. Test the Feature

Try logging in with an unverified email to see the verification screen.

## Usage Examples

### Check Eligibility (Frontend)

```typescript
const response = await fetch(
  `${API_URL}/api/v1/auth/resend-eligibility?email=${email}`
);
const { canResend, attemptsLeft, resetTime } = await response.json();
```

### Resend Verification Email (Frontend)

```typescript
const response = await fetch(
  `${API_URL}/api/v1/auth/resend-verification`,
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email })
  }
);
const { success, attemptsLeft } = await response.json();
```

### Backend Service Usage

```javascript
const emailVerificationService = require('./services/auth/emailVerificationService');

// Check eligibility
const eligibility = await emailVerificationService.checkResendEligibility(email);

// Resend email
const result = await emailVerificationService.resendVerificationEmail(email);
```

## Error Handling

### User-Facing Errors

| Status | Message | Action |
|--------|---------|--------|
| 404 | Account not found | Redirect to signup |
| 400 | Email already verified | Allow login |
| 429 | Daily limit reached | Show reset time |
| 429 | Wait X seconds | Show countdown |
| 500 | Failed to send email | Retry later |

### Backend Errors

All errors are logged with context:
- Email address (normalized)
- Attempt count
- Error details
- Timestamp

## Monitoring

### Key Metrics to Track

1. **Resend Attempts**: Daily count per email
2. **Success Rate**: Emails sent vs. failed
3. **Limit Hits**: How often users hit daily limit
4. **Verification Rate**: % of users who verify after resend

### Database Queries

```sql
-- Daily resend attempts
SELECT email, attemptCount, attemptDate
FROM "EmailVerificationResend"
WHERE attemptDate = CURRENT_DATE
ORDER BY attemptCount DESC;

-- Users hitting limit
SELECT email, attemptCount
FROM "EmailVerificationResend"
WHERE attemptDate = CURRENT_DATE AND attemptCount >= 3;

-- Cleanup old records (30+ days)
DELETE FROM "EmailVerificationResend"
WHERE attemptDate < CURRENT_DATE - INTERVAL '30 days';
```

## Maintenance

### Cleanup Cron Job (Optional)

Add to your cron scheduler:

```javascript
const emailVerificationService = require('./services/auth/emailVerificationService');

// Run daily at 2 AM
cron.schedule('0 2 * * *', async () => {
  await emailVerificationService.cleanupOldRecords();
});
```

### Manual Reset (Support)

If a user needs their limit reset:

```sql
DELETE FROM "EmailVerificationResend"
WHERE email = 'user@example.com' AND attemptDate = CURRENT_DATE;
```

## Testing

### Test Scenarios

1. **First Resend**: Should work immediately
2. **Second Resend**: Should work after 60s cooldown
3. **Third Resend**: Should work after 60s cooldown
4. **Fourth Resend**: Should fail with daily limit error
5. **Next Day**: Should reset and allow 3 more attempts
6. **Already Verified**: Should show "already verified" message
7. **Non-existent Email**: Should show "account not found"

### Manual Testing

```bash
# Test resend endpoint
curl -X POST http://localhost:5000/api/v1/auth/resend-verification \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com"}'

# Check eligibility
curl http://localhost:5000/api/v1/auth/resend-eligibility?email=test@example.com
```

## Future Enhancements

1. **Admin Dashboard**: View resend statistics
2. **Configurable Limits**: Per-plan rate limits
3. **SMS Verification**: Alternative verification method
4. **Email Verification Bypass**: For trusted domains
5. **Analytics**: Track verification funnel

## Troubleshooting

### Issue: Emails not sending

**Check:**
1. Email service configuration
2. SMTP credentials
3. Email service logs
4. Rate limiting on email provider

### Issue: Daily limit not resetting

**Check:**
1. Server timezone configuration
2. Database date/time settings
3. `attemptDate` field format

### Issue: Users can't resend after error

**Solution:**
The service automatically rolls back attempt count if email sending fails.

## Support

For issues or questions:
- Email: support@hoperxpharma.com
- Check logs: `backend/src/config/logger.js`
- Database: Query `EmailVerificationResend` table

---

**Last Updated**: 2024
**Version**: 1.0.0
**Author**: HopeRx Development Team
