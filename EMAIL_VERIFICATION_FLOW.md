# Email Verification Resend - Flow Diagram

## User Flow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         USER LOGIN ATTEMPT                       │
└─────────────────────────────────────────────────────────────────┘
                              ↓
                    ┌─────────────────┐
                    │ Enter Email &   │
                    │    Password     │
                    └─────────────────┘
                              ↓
                    ┌─────────────────┐
                    │  Submit Login   │
                    └─────────────────┘
                              ↓
                    ┌─────────────────┐
                    │ Backend Checks  │
                    │ isEmailVerified │
                    └─────────────────┘
                              ↓
                ┌─────────────┴─────────────┐
                ↓                           ↓
        ┌───────────────┐           ┌──────────────┐
        │   Verified    │           │ Not Verified │
        │   ✅ TRUE     │           │   ❌ FALSE   │
        └───────────────┘           └──────────────┘
                ↓                           ↓
        ┌───────────────┐           ┌──────────────┐
        │ Login Success │           │ Return 403   │
        │ Redirect to   │           │ "Verify your │
        │   Dashboard   │           │    email"    │
        └───────────────┘           └──────────────┘
                                            ↓
                              ┌─────────────────────┐
                              │   Frontend Shows    │
                              │ EmailVerification   │
                              │  Required Screen    │
                              └─────────────────────┘
                                            ↓
                              ┌─────────────────────┐
                              │ User Clicks Resend  │
                              └─────────────────────┘
                                            ↓
┌─────────────────────────────────────────────────────────────────┐
│                    RESEND VERIFICATION FLOW                      │
└─────────────────────────────────────────────────────────────────┘
                              ↓
                    ┌─────────────────┐
                    │ Check Resend    │
                    │   Eligibility   │
                    └─────────────────┘
                              ↓
                ┌─────────────┴─────────────┐
                ↓                           ↓
        ┌───────────────┐           ┌──────────────┐
        │  Can Resend   │           │ Cannot Resend│
        │   ✅ YES      │           │   ❌ NO      │
        └───────────────┘           └──────────────┘
                ↓                           ↓
        ┌───────────────┐           ┌──────────────┐
        │ Check Cooldown│           │ Show Error:  │
        │  (60 seconds) │           │ Daily Limit  │
        └───────────────┘           │   Reached    │
                ↓                   └──────────────┘
        ┌───────────────┐
        │ Cooldown OK?  │
        └───────────────┘
                ↓
        ┌───────────────┐
        │ Increment     │
        │ Attempt Count │
        └───────────────┘
                ↓
        ┌───────────────┐
        │ Send Magic    │
        │ Link Email    │
        └───────────────┘
                ↓
        ┌───────────────┐
        │ Email Sent?   │
        └───────────────┘
                ↓
        ┌───────────────┐
        │ Show Success  │
        │ + Attempts    │
        │   Remaining   │
        └───────────────┘
                ↓
        ┌───────────────┐
        │ User Checks   │
        │     Email     │
        └───────────────┘
                ↓
        ┌───────────────┐
        │ Clicks Link   │
        │   in Email    │
        └───────────────┘
                ↓
        ┌───────────────┐
        │ Email Verified│
        │   ✅ TRUE     │
        └───────────────┘
                ↓
        ┌───────────────┐
        │ Can Now Login │
        └───────────────┘
```

## Rate Limiting Logic

```
┌─────────────────────────────────────────────────────────────────┐
│                      RATE LIMITING CHECKS                        │
└─────────────────────────────────────────────────────────────────┘

1. Daily Limit Check (3 attempts per day)
   ┌─────────────────────────────────────────┐
   │ Query: EmailVerificationResend          │
   │ WHERE email = ? AND attemptDate = TODAY │
   └─────────────────────────────────────────┘
                    ↓
        ┌───────────┴───────────┐
        ↓                       ↓
   ┌─────────┐           ┌──────────┐
   │ Found   │           │ Not Found│
   │ Record  │           │  (New)   │
   └─────────┘           └──────────┘
        ↓                       ↓
   ┌─────────┐           ┌──────────┐
   │ Check   │           │ Allow    │
   │ Count   │           │ Resend   │
   └─────────┘           │ (3 left) │
        ↓                └──────────┘
   ┌─────────┐
   │ Count   │
   │  >= 3?  │
   └─────────┘
        ↓
   ┌─────────┴─────────┐
   ↓                   ↓
┌──────┐         ┌──────────┐
│ YES  │         │    NO    │
│ DENY │         │  ALLOW   │
└──────┘         └──────────┘

2. Cooldown Check (60 seconds between attempts)
   ┌─────────────────────────────────────────┐
   │ Check: lastAttemptAt timestamp          │
   │ Current Time - lastAttemptAt < 60s?     │
   └─────────────────────────────────────────┘
                    ↓
        ┌───────────┴───────────┐
        ↓                       ↓
   ┌─────────┐           ┌──────────┐
   │  < 60s  │           │  >= 60s  │
   │  DENY   │           │  ALLOW   │
   └─────────┘           └──────────┘
```

## Database Operations

```
┌─────────────────────────────────────────────────────────────────┐
│                    DATABASE OPERATIONS                           │
└─────────────────────────────────────────────────────────────────┘

1. Check Eligibility
   ┌─────────────────────────────────────────┐
   │ SELECT * FROM EmailVerificationResend   │
   │ WHERE email = ? AND attemptDate = TODAY │
   └─────────────────────────────────────────┘

2. Record Attempt (UPSERT)
   ┌─────────────────────────────────────────┐
   │ IF EXISTS:                              │
   │   UPDATE attemptCount = attemptCount + 1│
   │   UPDATE lastAttemptAt = NOW()          │
   │ ELSE:                                   │
   │   INSERT (email, attemptDate, count=1)  │
   └─────────────────────────────────────────┘

3. Rollback on Failure
   ┌─────────────────────────────────────────┐
   │ UPDATE attemptCount = attemptCount - 1  │
   │ WHERE email = ? AND attemptDate = TODAY │
   └─────────────────────────────────────────┘

4. Cleanup Old Records (Cron)
   ┌─────────────────────────────────────────┐
   │ DELETE FROM EmailVerificationResend     │
   │ WHERE attemptDate < TODAY - 30 days     │
   └─────────────────────────────────────────┘
```

## Component Hierarchy

```
┌─────────────────────────────────────────────────────────────────┐
│                      COMPONENT STRUCTURE                         │
└─────────────────────────────────────────────────────────────────┘

app/(auth)/login/page.tsx
    │
    ├─ AuthChoiceScreen (authMethod === null)
    │   └─ Choose: Google | Magic Link | Password
    │
    ├─ EmailLinkForm (authMethod === 'link')
    │   └─ Send magic link for login
    │
    ├─ EmailVerificationRequired (authMethod === 'verify-email')
    │   │
    │   ├─ Display: Email verification required
    │   │
    │   ├─ Resend Button
    │   │   ├─ Check eligibility
    │   │   ├─ Show countdown (60s)
    │   │   ├─ Show attempts left (X/3)
    │   │   └─ Handle resend click
    │   │
    │   └─ Help Box
    │       └─ Tips for finding email
    │
    └─ Password Login Form (authMethod === 'password')
        └─ Email + Password inputs
```

## API Request Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                        API REQUEST FLOW                          │
└─────────────────────────────────────────────────────────────────┘

Frontend                    Backend                    Database
   │                           │                           │
   │  POST /resend-verification│                           │
   ├──────────────────────────>│                           │
   │                           │                           │
   │                           │ Validate email format     │
   │                           │                           │
   │                           │ Check user exists         │
   │                           ├──────────────────────────>│
   │                           │<──────────────────────────┤
   │                           │                           │
   │                           │ Check eligibility         │
   │                           ├──────────────────────────>│
   │                           │<──────────────────────────┤
   │                           │                           │
   │                           │ Check cooldown            │
   │                           │                           │
   │                           │ Update attempt count      │
   │                           ├──────────────────────────>│
   │                           │<──────────────────────────┤
   │                           │                           │
   │                           │ Send email via            │
   │                           │ magicLinkService          │
   │                           │                           │
   │<──────────────────────────┤                           │
   │  { success, attemptsLeft }│                           │
   │                           │                           │
   │  Update UI                │                           │
   │  Show countdown           │                           │
   │  Display attempts left    │                           │
   │                           │                           │
```

## Error Handling Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                      ERROR HANDLING FLOW                         │
└─────────────────────────────────────────────────────────────────┘

Error Type                  Status    Action
────────────────────────────────────────────────────────────────
User not found              404       Show "Sign up first"
Email already verified      400       Show "Already verified"
Daily limit reached         429       Show reset time
Cooldown active             429       Show countdown
Email send failed           500       Rollback + retry message
Network error               -         Show connection error
Invalid email format        400       Show format error
```

## State Management

```
┌─────────────────────────────────────────────────────────────────┐
│                      FRONTEND STATE                              │
└─────────────────────────────────────────────────────────────────┘

EmailVerificationRequired Component State:
├─ isResending: boolean          (Loading state)
├─ attemptsLeft: number | null   (Attempts remaining)
├─ countdown: number             (Cooldown timer)
└─ canResend: boolean            (Eligibility flag)

Login Page State:
├─ authMethod: AuthMethod        (Current screen)
├─ unverifiedEmail: string       (Email to verify)
├─ email: string                 (Login email)
├─ password: string              (Login password)
├─ err: string                   (Error message)
└─ loading: boolean              (Login loading)
```

---

**Legend:**
- ✅ = Success/Allowed
- ❌ = Failure/Denied
- → = Flow direction
- ↓ = Next step
