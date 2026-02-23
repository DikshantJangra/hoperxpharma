# Password Reset Rate Limiting

## Overview

The password reset system implements **dual-layer rate limiting** to prevent abuse while allowing legitimate users to reset their passwords.

## Rate Limiting Layers

### Layer 1: Short-Term (60 seconds)
**Purpose**: Prevent rapid-fire spam requests

- **Limit**: 1 request per 60 seconds
- **Scope**: Per email address
- **Error Message**: "Please wait X seconds before requesting another reset link"
- **Use Case**: Prevents accidental double-clicks and basic spam

### Layer 2: Long-Term (4 hours)
**Purpose**: Prevent sustained abuse and brute force attempts

- **Limit**: Maximum 3 requests per 4 hours
- **Scope**: Per email address
- **Error Message**: "You have reached the maximum of 3 password reset requests. Please try again in X minutes."
- **Use Case**: Prevents attackers from repeatedly requesting resets

## How It Works

```
User requests password reset
    ↓
Check: Was a request made in last 60 seconds?
    ├─ YES → Block with "wait X seconds" message
    └─ NO → Continue
    ↓
Check: Have 3 requests been made in last 4 hours?
    ├─ YES → Block with "maximum reached" message
    └─ NO → Continue
    ↓
Create reset token and send email
```

## Implementation Details

### Database Tracking
- All reset requests create a `PasswordReset` record
- Records are created even for non-existent emails (prevents enumeration)
- Records include `createdAt` timestamp for rate limit calculations

### Time Windows
```javascript
const RATE_LIMIT_WINDOW = 60 * 1000;           // 60 seconds
const RESET_PERIOD_WINDOW = 4 * 60 * 60 * 1000; // 4 hours
const MAX_RESETS_PER_PERIOD = 3;                // 3 requests
```

### Counting Logic
```javascript
// Count resets in last 4 hours
const resetsInPeriod = await prisma.passwordReset.count({
    where: {
        email: normalizedEmail,
        createdAt: {
            gte: new Date(Date.now() - RESET_PERIOD_WINDOW)
        }
    }
});

// Block if limit reached
if (resetsInPeriod >= MAX_RESETS_PER_PERIOD) {
    throw ApiError.tooManyRequests(
        `You have reached the maximum of ${MAX_RESETS_PER_PERIOD} password reset requests...`
    );
}
```

## User Experience

### Scenario 1: Normal Use
```
Request 1 (10:00 AM) → ✅ Success
Request 2 (10:05 AM) → ✅ Success (after 60s cooldown)
Request 3 (10:10 AM) → ✅ Success (after 60s cooldown)
Request 4 (10:15 AM) → ❌ Blocked (3 requests in 4 hours)
Request 5 (2:01 PM)  → ✅ Success (oldest request expired)
```

### Scenario 2: Rapid Clicks
```
Request 1 (10:00:00) → ✅ Success
Request 2 (10:00:05) → ❌ Blocked (wait 55 seconds)
Request 3 (10:01:05) → ✅ Success (after 60s cooldown)
```

### Scenario 3: Forgot Password Multiple Times
```
Request 1 (Monday 9:00 AM)  → ✅ Success
Request 2 (Monday 10:00 AM) → ✅ Success
Request 3 (Monday 11:00 AM) → ✅ Success
Request 4 (Monday 12:00 PM) → ❌ Blocked (wait until 1:00 PM)
Request 5 (Monday 1:01 PM)  → ✅ Success (oldest expired)
```

## Security Benefits

### 1. Prevents Email Enumeration
- Rate limits apply to ALL emails (existent or not)
- Attackers cannot determine if an email exists by testing limits

### 2. Prevents Brute Force
- 3 requests per 4 hours makes brute force impractical
- Even if attacker knows email, they can't spam resets

### 3. Prevents DoS Attacks
- Limits prevent attackers from flooding email servers
- Protects both application and email service

### 4. Allows Legitimate Use
- 3 requests in 4 hours is reasonable for real users
- 60-second cooldown prevents accidents, not legitimate use

## Error Messages

### 60-Second Limit
```
"Please wait 45 seconds before requesting another reset link"
```
- Shows exact time remaining
- User-friendly and actionable

### 4-Hour Limit
```
"You have reached the maximum of 3 password reset requests. 
Please try again in 127 minutes."
```
- Explains the limit clearly
- Shows time until next request allowed
- Prevents frustration with clear guidance

## Testing

### Test 60-Second Limit
```bash
cd backend
node test-rate-limit.js
```

### Test 4-Hour Limit
```bash
cd backend
node test-4hour-limit.js
```

### Manual Testing
```bash
# Request 1
curl -X POST http://localhost:8000/api/v1/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com"}'

# Request 2 (immediate - should fail)
curl -X POST http://localhost:8000/api/v1/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com"}'

# Wait 60 seconds, then Request 3 (should succeed)
# Wait 60 seconds, then Request 4 (should succeed)
# Wait 60 seconds, then Request 5 (should fail - 4 hour limit)
```

## Monitoring

### Check Rate Limit Status
```javascript
const resetsInPeriod = await prisma.passwordReset.count({
    where: {
        email: 'user@example.com',
        createdAt: {
            gte: new Date(Date.now() - 4 * 60 * 60 * 1000)
        }
    }
});

console.log(`Resets in last 4 hours: ${resetsInPeriod}/3`);
```

### Find Users Hitting Limits
```javascript
// Find emails with 3+ requests in last 4 hours
const suspiciousEmails = await prisma.passwordReset.groupBy({
    by: ['email'],
    where: {
        createdAt: {
            gte: new Date(Date.now() - 4 * 60 * 60 * 1000)
        }
    },
    having: {
        email: {
            _count: {
                gte: 3
            }
        }
    }
});
```

## Cleanup

### Automatic Cleanup
Expired tokens are automatically cleaned up:

```javascript
const passwordResetService = require('./services/auth/passwordResetService');
await passwordResetService.cleanupExpiredTokens();
```

### Recommended Schedule
- Run cleanup daily via cron job
- Removes tokens older than 15 minutes (expired)
- Keeps database lean and performant

### Cron Job Example
```bash
# Run daily at 3 AM
0 3 * * * cd /path/to/backend && node -e "require('./src/services/auth/passwordResetService').cleanupExpiredTokens()"
```

## Configuration

### Adjusting Limits
Edit `backend/src/services/auth/passwordResetService.js`:

```javascript
// Current values
const RATE_LIMIT_WINDOW = 60 * 1000;           // 60 seconds
const RESET_PERIOD_WINDOW = 4 * 60 * 60 * 1000; // 4 hours
const MAX_RESETS_PER_PERIOD = 3;                // 3 requests

// Example: More restrictive
const RATE_LIMIT_WINDOW = 120 * 1000;          // 2 minutes
const RESET_PERIOD_WINDOW = 6 * 60 * 60 * 1000; // 6 hours
const MAX_RESETS_PER_PERIOD = 2;                // 2 requests

// Example: More permissive
const RATE_LIMIT_WINDOW = 30 * 1000;           // 30 seconds
const RESET_PERIOD_WINDOW = 2 * 60 * 60 * 1000; // 2 hours
const MAX_RESETS_PER_PERIOD = 5;                // 5 requests
```

## Best Practices

1. **Monitor Logs**: Watch for users hitting limits frequently
2. **Adjust as Needed**: If legitimate users hit limits, consider increasing
3. **Communicate Clearly**: Error messages should be helpful, not frustrating
4. **Track Abuse**: Log emails that consistently hit limits
5. **Clean Up Regularly**: Run cleanup to keep database performant

## Troubleshooting

### User Complains About Limit
1. Check their reset history in database
2. Verify they're not hitting 60-second limit by accident
3. If legitimate, consider manual reset or temporary limit increase

### Attacker Bypassing Limits
1. Check if they're using multiple email addresses
2. Consider IP-based rate limiting (not currently implemented)
3. Review logs for patterns

### Limits Too Strict
1. Review user feedback and support tickets
2. Analyze reset request patterns
3. Adjust limits based on data, not assumptions

---

**Implementation Date**: February 21, 2026
**Status**: ✅ ACTIVE
**Security Level**: 🔒 HIGH
**User Impact**: ⚖️ BALANCED
