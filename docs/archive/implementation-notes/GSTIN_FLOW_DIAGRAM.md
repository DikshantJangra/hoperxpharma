# GSTIN Verification Flow Diagram

## Complete User Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                     USER OPENS SUPPLIER FORM                         │
└─────────────────────────────────────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────┐
│  User Types GSTIN: "27AABCU9603R1ZX"                                │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │  Real-time Validation (Client-side)                          │   │
│  │  • Format check: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z/  │   │
│  │  • Checksum validation (Luhn mod-36)                         │   │
│  │  • Visual feedback: Green border if valid                    │   │
│  └──────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
                                  │
                    ┌─────────────┴─────────────┐
                    │                           │
                    ▼                           ▼
            ┌───────────────┐          ┌───────────────┐
            │  INVALID      │          │  VALID        │
            │  Red border   │          │  Green border │
            │  Error msg    │          │  Show button  │
            └───────────────┘          └───────────────┘
                                              │
                                              ▼
                        ┌──────────────────────────────────┐
                        │ "Verify & Auto-fill →" Button    │
                        │ User clicks                      │
                        └──────────────────────────────────┘
                                              │
                                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    BACKEND: FETCH CAPTCHA                            │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │  GET /api/v1/gstin/captcha                                   │   │
│  │  ↓                                                            │   │
│  │  gstinService.getCaptcha()                                   │   │
│  │  ↓                                                            │   │
│  │  axios.get('https://services.gst.gov.in/services/captcha')  │   │
│  │  ↓                                                            │   │
│  │  Store session: Map.set(sessionId, portalSessionId)         │   │
│  │  ↓                                                            │   │
│  │  Return: { sessionId, captchaImage (base64) }               │   │
│  └──────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    FRONTEND: SHOW CAPTCHA MODAL                      │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │  ┌────────────────────────────────────────────────────────┐  │   │
│  │  │  Verify GSTIN on GST Portal                            │  │   │
│  │  │  GSTIN: 27AABCU9603R1ZX                                │  │   │
│  │  ├────────────────────────────────────────────────────────┤  │   │
│  │  │  [Captcha Image]                                       │  │   │
│  │  │  ┌──────────────────────────────────────────────────┐  │  │   │
│  │  │  │ Enter captcha text: [ABC123_______]              │  │  │   │
│  │  │  └──────────────────────────────────────────────────┘  │  │   │
│  │  │  [Refresh Captcha]  [Verify GSTIN]                    │  │   │
│  │  └────────────────────────────────────────────────────────┘  │   │
│  └──────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
                                  │
                                  ▼
                        User enters captcha: "ABC123"
                        User clicks "Verify GSTIN"
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    BACKEND: VERIFY GSTIN                             │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │  POST /api/v1/gstin/verify                                   │   │
│  │  Body: { gstin, sessionId, captcha }                         │   │
│  │  ↓                                                            │   │
│  │  gstinValidator middleware                                   │   │
│  │  • Validate format                                           │   │
│  │  • Validate checksum                                         │   │
│  │  ↓                                                            │   │
│  │  gstinService.verifyGSTIN()                                  │   │
│  │  ↓                                                            │   │
│  │  Retrieve session: Map.get(sessionId)                        │   │
│  │  ↓                                                            │   │
│  │  axios.post('https://services.gst.gov.in/services/searchtp')│   │
│  │  Body: { gstin, captcha, sessionId: portalSessionId }       │   │
│  │  ↓                                                            │   │
│  │  Delete session: Map.delete(sessionId)                       │   │
│  │  ↓                                                            │   │
│  │  Parse GST portal response                                   │   │
│  │  ↓                                                            │   │
│  │  Return normalized data                                      │   │
│  └──────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
                                  │
                    ┌─────────────┴─────────────┐
                    │                           │
                    ▼                           ▼
        ┌───────────────────┐       ┌───────────────────┐
        │  ERROR            │       │  SUCCESS          │
        │  • Wrong captcha  │       │  • GSTIN verified │
        │  • Session expired│       │  • Data returned  │
        │  • Portal down    │       └───────────────────┘
        │  • GSTIN not found│                 │
        └───────────────────┘                 │
                    │                         │
                    ▼                         ▼
        ┌───────────────────┐       ┌───────────────────┐
        │  Show error       │       │  AUTO-FILL FORM   │
        │  [Try Again]      │       │  ✓ Name           │
        └───────────────────┘       │  ✓ Address        │
                                    │  ✓ State          │
                                    │  ✓ Show badge     │
                                    └───────────────────┘
                                              │
                                              ▼
                                    ┌───────────────────┐
                                    │  User reviews     │
                                    │  Adds phone/email │
                                    │  Clicks Save      │
                                    └───────────────────┘
```

## State Machine Diagram

```
┌──────────┐
│  IDLE    │ ◄─────────────────────────────────┐
└──────────┘                                    │
     │                                          │
     │ User clicks "Verify & Auto-fill"        │
     ▼                                          │
┌──────────────────┐                           │
│ LOADING_CAPTCHA  │                           │
└──────────────────┘                           │
     │                                          │
     │ Captcha fetched successfully             │
     ▼                                          │
┌──────────────────┐                           │
│ AWAITING_CAPTCHA │                           │
└──────────────────┘                           │
     │                                          │
     │ User enters captcha & clicks verify     │
     ▼                                          │
┌──────────────────┐                           │
│   VERIFYING      │                           │
└──────────────────┘                           │
     │                                          │
     ├─────────────┬─────────────┐             │
     │             │             │             │
     ▼             ▼             ▼             │
┌─────────┐  ┌─────────┐  ┌─────────┐         │
│ SUCCESS │  │  ERROR  │  │  ERROR  │         │
│         │  │ (retry) │  │ (fatal) │         │
└─────────┘  └─────────┘  └─────────┘         │
     │             │             │             │
     │             └─────────────┴─────────────┘
     │
     ▼
┌──────────────────┐
│  Form Auto-fill  │
│  ✓ Verified      │
└──────────────────┘
```

## Component Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      SupplierForm.tsx                            │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  useGSTINVerify Hook                                      │  │
│  │  • state: idle/loading/awaiting/verifying/success/error  │  │
│  │  • startVerification()                                    │  │
│  │  • submitCaptcha()                                        │  │
│  │  • retry()                                                │  │
│  │  • onSuccess callback → auto-fill form                   │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  GSTINInput Component                                     │  │
│  │  • Real-time validation                                   │  │
│  │  • Checksum calculation                                   │  │
│  │  • Visual feedback (green/red border)                     │  │
│  │  • "Verify & Auto-fill" button                            │  │
│  │  • Verified badge                                         │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  GSTINCaptchaModal Component                              │  │
│  │  • Captcha image display                                  │  │
│  │  • Captcha input field                                    │  │
│  │  • Refresh captcha button                                 │  │
│  │  • Verify button                                          │  │
│  │  • Error display                                          │  │
│  │  • Loading states                                         │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

## Backend Service Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    gstinService.js                               │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │  Session Management (In-Memory Map)                        │ │
│  │  • Store: sessionId → portalSessionId                      │ │
│  │  • Auto-cleanup: 5 minute expiry                           │ │
│  │  • Single-use: delete after verification                   │ │
│  └────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │  getCaptcha()                                              │ │
│  │  1. Generate UUID sessionId                                │ │
│  │  2. Call GST portal /captcha endpoint                      │ │
│  │  3. Store portalSessionId in Map                           │ │
│  │  4. Return sessionId + base64 image                        │ │
│  └────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │  verifyGSTIN(sessionId, gstin, captcha)                    │ │
│  │  1. Retrieve portalSessionId from Map                      │ │
│  │  2. Call GST portal /searchtp endpoint                     │ │
│  │  3. Parse response                                         │ │
│  │  4. Delete session from Map                                │ │
│  │  5. Return normalized supplier data                        │ │
│  └────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

## Error Handling Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                      Error Scenarios                             │
└─────────────────────────────────────────────────────────────────┘
                                │
                ┌───────────────┼───────────────┐
                │               │               │
                ▼               ▼               ▼
    ┌──────────────────┐ ┌──────────────┐ ┌──────────────────┐
    │ SESSION_EXPIRED  │ │ WRONG_CAPTCHA│ │ GSTIN_NOT_FOUND  │
    │ • 5+ min passed  │ │ • Mistyped   │ │ • Invalid GSTIN  │
    └──────────────────┘ └──────────────┘ └──────────────────┘
            │                    │                   │
            ▼                    ▼                   ▼
    ┌──────────────────┐ ┌──────────────┐ ┌──────────────────┐
    │ Show error       │ │ Show error   │ │ Show error       │
    │ [Try Again]      │ │ Keep modal   │ │ Allow manual     │
    │ Re-fetch captcha │ │ [Refresh]    │ │ entry            │
    └──────────────────┘ └──────────────┘ └──────────────────┘
                                │
                ┌───────────────┼───────────────┐
                │               │               │
                ▼               ▼               ▼
    ┌──────────────────┐ ┌──────────────┐ ┌──────────────────┐
    │ PORTAL_DOWN      │ │ NETWORK_ERROR│ │ INVALID_FORMAT   │
    │ • GST portal     │ │ • No internet│ │ • Bad checksum   │
    │   unavailable    │ │              │ │                  │
    └──────────────────┘ └──────────────┘ └──────────────────┘
            │                    │                   │
            ▼                    ▼                   ▼
    ┌──────────────────┐ ┌──────────────┐ ┌──────────────────┐
    │ Show warning     │ │ Show error   │ │ Show error       │
    │ Allow manual     │ │ [Retry]      │ │ Client-side      │
    │ entry            │ │              │ │ No API call      │
    └──────────────────┘ └──────────────┘ └──────────────────┘
```

## Data Flow Diagram

```
┌──────────────┐         ┌──────────────┐         ┌──────────────┐
│   Frontend   │         │   Backend    │         │  GST Portal  │
│   (Next.js)  │         │   (Express)  │         │  (External)  │
└──────────────┘         └──────────────┘         └──────────────┘
       │                        │                        │
       │  1. GET /captcha       │                        │
       │───────────────────────>│                        │
       │                        │  2. GET /captcha       │
       │                        │───────────────────────>│
       │                        │                        │
       │                        │  3. captcha + session  │
       │                        │<───────────────────────│
       │                        │                        │
       │  4. sessionId + image  │                        │
       │<───────────────────────│                        │
       │                        │                        │
       │  [User enters captcha] │                        │
       │                        │                        │
       │  5. POST /verify       │                        │
       │  {gstin, session, cap} │                        │
       │───────────────────────>│                        │
       │                        │  6. POST /searchtp     │
       │                        │  {gstin, cap, session} │
       │                        │───────────────────────>│
       │                        │                        │
       │                        │  7. Supplier data      │
       │                        │<───────────────────────│
       │                        │                        │
       │  8. Normalized data    │                        │
       │<───────────────────────│                        │
       │                        │                        │
       │  [Form auto-fills]     │                        │
       │                        │                        │
```

## Security Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                      Security Layers                             │
└─────────────────────────────────────────────────────────────────┘
                                │
                ┌───────────────┼───────────────┐
                │               │               │
                ▼               ▼               ▼
    ┌──────────────────┐ ┌──────────────┐ ┌──────────────────┐
    │ Authentication   │ │ Validation   │ │ Rate Limiting    │
    │ • JWT required   │ │ • Format     │ │ • General limit  │
    │ • All endpoints  │ │ • Checksum   │ │ • Per-user limit │
    └──────────────────┘ └──────────────┘ └──────────────────┘
                                │
                ┌───────────────┼───────────────┐
                │               │               │
                ▼               ▼               ▼
    ┌──────────────────┐ ┌──────────────┐ ┌──────────────────┐
    │ Session Mgmt     │ │ Input Sanit. │ │ Logging          │
    │ • 5 min expiry   │ │ • Server-side│ │ • All attempts   │
    │ • Single-use     │ │ • No injection│ │ • Audit trail    │
    └──────────────────┘ └──────────────┘ └──────────────────┘
```

---

**Legend:**
- `│` `─` `┌` `└` `┐` `┘` : Box drawing
- `▼` : Flow direction
- `→` : Data flow
- `✓` : Success indicator
