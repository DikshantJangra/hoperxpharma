# Email Verification Resend - Deployment Checklist

## Pre-Deployment Checklist

### 1. Code Review ✓
- [ ] All files created and in correct locations
- [ ] No syntax errors in TypeScript/JavaScript files
- [ ] Prisma schema updated correctly
- [ ] API routes registered properly
- [ ] Frontend components integrated

### 2. Database Setup
- [ ] Backup current database
- [ ] Run migration script: `node apply_email_verification_migration.js`
- [ ] Verify table created: `EmailVerificationResend`
- [ ] Check indexes are in place
- [ ] Update Prisma client: `npx prisma generate`

### 3. Environment Configuration
- [ ] Verify `FRONTEND_URL` is set in backend `.env`
- [ ] Verify `NEXT_PUBLIC_API_URL` is set in frontend `.env`
- [ ] Check email service configuration (SMTP)
- [ ] Verify email templates are working
- [ ] Test email delivery in staging

### 4. Testing
- [ ] Test login with unverified email
- [ ] Test resend button functionality
- [ ] Test rate limiting (3 attempts)
- [ ] Test cooldown period (60 seconds)
- [ ] Test daily reset (wait until midnight or change date)
- [ ] Test error messages display correctly
- [ ] Test with already verified email
- [ ] Test with non-existent email
- [ ] Test API endpoints directly

### 5. Security Review
- [ ] Rate limiting is enforced
- [ ] Email validation is in place
- [ ] SQL injection prevention verified
- [ ] Error messages don't leak sensitive info
- [ ] Cooldown prevents spam
- [ ] Daily limit prevents abuse

### 6. Performance Check
- [ ] Database queries are optimized
- [ ] Indexes are properly set
- [ ] No N+1 query issues
- [ ] Frontend loads quickly
- [ ] API response times acceptable

### 7. Documentation
- [ ] README files are complete
- [ ] API documentation updated
- [ ] Team trained on new feature
- [ ] Support team has reset procedures
- [ ] Monitoring queries documented

---

## Deployment Steps

### Step 1: Backend Deployment

```bash
# 1. Pull latest code
git pull origin main

# 2. Navigate to backend
cd backend

# 3. Install dependencies (if needed)
npm install

# 4. Run setup script
chmod +x setup_email_verification.sh
./setup_email_verification.sh

# 5. Verify migration
node test_email_verification.js test@example.com

# 6. Restart backend server
pm2 restart backend
# OR
npm run dev
```

### Step 2: Frontend Deployment

```bash
# 1. Navigate to frontend
cd ..

# 2. Install dependencies (if needed)
npm install

# 3. Build frontend
npm run build

# 4. Restart frontend server
pm2 restart frontend
# OR
npm run start
```

### Step 3: Verification

```bash
# 1. Check backend health
curl http://localhost:5000/api/v1/health

# 2. Test resend endpoint
curl -X POST http://localhost:5000/api/v1/auth/resend-verification \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com"}'

# 3. Check frontend loads
curl http://localhost:3000
```

---

## Post-Deployment Checklist

### Immediate (Within 1 hour)
- [ ] Verify feature works in production
- [ ] Check error logs for issues
- [ ] Test with real user account
- [ ] Monitor email delivery
- [ ] Check database for new records

### Short-term (Within 24 hours)
- [ ] Monitor rate limiting effectiveness
- [ ] Check for any error spikes
- [ ] Verify daily reset works
- [ ] Review user feedback
- [ ] Check email delivery rates

### Long-term (Within 1 week)
- [ ] Analyze usage patterns
- [ ] Review support tickets
- [ ] Check for abuse attempts
- [ ] Optimize if needed
- [ ] Document any issues

---

## Monitoring Setup

### 1. Database Monitoring

```sql
-- Create view for easy monitoring
CREATE VIEW email_verification_stats AS
SELECT 
    DATE(attemptDate) as date,
    COUNT(DISTINCT email) as unique_users,
    SUM(attemptCount) as total_attempts,
    COUNT(CASE WHEN attemptCount >= 3 THEN 1 END) as users_at_limit
FROM "EmailVerificationResend"
GROUP BY DATE(attemptDate)
ORDER BY date DESC;
```

### 2. Application Logging

Add to your logging service:
```javascript
// Log resend attempts
logger.info('Email verification resend', {
    email: email,
    attemptsLeft: result.attemptsLeft,
    timestamp: new Date()
});

// Log rate limit hits
logger.warn('Email verification rate limit hit', {
    email: email,
    attemptCount: record.attemptCount,
    timestamp: new Date()
});
```

### 3. Alerts Setup

Set up alerts for:
- [ ] High rate limit hits (>10 per hour)
- [ ] Email delivery failures (>5%)
- [ ] Database errors
- [ ] API endpoint errors (>1%)

---

## Rollback Plan

If issues occur, follow this rollback procedure:

### 1. Immediate Rollback (Critical Issues)

```bash
# 1. Revert code changes
git revert <commit-hash>

# 2. Restart servers
pm2 restart all

# 3. Verify old version works
curl http://localhost:5000/api/v1/health
```

### 2. Database Rollback (If Needed)

```sql
-- Drop the new table (only if absolutely necessary)
DROP TABLE IF EXISTS "EmailVerificationResend";

-- Restore from backup
-- (Use your backup restoration procedure)
```

### 3. Partial Rollback (Keep DB, Revert Code)

```bash
# Keep database changes but revert code
git revert <commit-hash>
pm2 restart all

# The table will remain but won't be used
# Can be cleaned up later
```

---

## Support Procedures

### Common Support Requests

#### 1. User Can't Resend (Hit Daily Limit)

**Check:**
```sql
SELECT * FROM "EmailVerificationResend"
WHERE email = 'user@example.com' AND attemptDate = CURRENT_DATE;
```

**Reset:**
```sql
DELETE FROM "EmailVerificationResend"
WHERE email = 'user@example.com' AND attemptDate = CURRENT_DATE;
```

#### 2. User Never Received Email

**Check:**
1. Verify email address is correct
2. Check spam folder
3. Verify email service logs
4. Check user's email verification status

**Action:**
```sql
-- Check if email was sent
SELECT * FROM "MagicLink"
WHERE email = 'user@example.com'
ORDER BY createdAt DESC
LIMIT 5;

-- Manually verify user (last resort)
UPDATE "User"
SET isEmailVerified = true
WHERE email = 'user@example.com';
```

#### 3. Email Already Verified But Still Showing Error

**Check:**
```sql
SELECT email, isEmailVerified FROM "User"
WHERE email = 'user@example.com';
```

**Fix:**
- If `isEmailVerified = false`, update to `true`
- If `isEmailVerified = true`, clear browser cache

---

## Performance Benchmarks

Expected performance metrics:

| Metric | Target | Acceptable | Action Required |
|--------|--------|------------|-----------------|
| API Response Time | <200ms | <500ms | >500ms |
| Email Delivery | >95% | >90% | <90% |
| Database Query | <50ms | <100ms | >100ms |
| Frontend Load | <1s | <2s | >2s |

---

## Success Metrics

Track these KPIs:

1. **Adoption Rate**: % of users who use resend feature
2. **Success Rate**: % of resends that lead to verification
3. **Abuse Rate**: % of users hitting daily limit
4. **Support Tickets**: Number of verification-related tickets
5. **Email Delivery**: % of emails successfully delivered

---

## Emergency Contacts

| Role | Contact | Availability |
|------|---------|--------------|
| Backend Lead | [Name/Email] | 24/7 |
| Frontend Lead | [Name/Email] | 24/7 |
| DevOps | [Name/Email] | 24/7 |
| Support Lead | [Name/Email] | Business hours |

---

## Final Sign-off

Before deploying to production:

- [ ] **Developer**: Code reviewed and tested
- [ ] **QA**: All test cases passed
- [ ] **DevOps**: Infrastructure ready
- [ ] **Product**: Feature approved
- [ ] **Support**: Team trained

**Deployment Date**: _______________
**Deployed By**: _______________
**Approved By**: _______________

---

## Post-Deployment Notes

Use this section to document any issues or observations:

```
Date: _______________
Issue: _______________
Resolution: _______________
```

---

**Status**: Ready for Deployment ✅
**Risk Level**: Low
**Rollback Time**: <5 minutes
