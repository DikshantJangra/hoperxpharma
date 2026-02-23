# HopeRxPharma Payment Architecture

## 🏗️ Unified Payment System Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         FRONTEND LAYER                              │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐ │
│  │  /onboarding/    │  │  /store/billing  │  │ RetailPricing    │ │
│  │  subscription    │  │                  │  │ Grid             │ │
│  │                  │  │                  │  │                  │ │
│  │  ✅ FIXED        │  │  ✅ SECURE       │  │  ✅ SECURE       │ │
│  └────────┬─────────┘  └────────┬─────────┘  └────────┬─────────┘ │
│           │                     │                     │            │
│           └─────────────────────┼─────────────────────┘            │
│                                 │                                  │
│                    ┌────────────▼────────────┐                     │
│                    │   PaymentButton.tsx     │                     │
│                    │   (Centralized)         │                     │
│                    │                         │                     │
│                    │  • Loads Razorpay SDK   │                     │
│                    │  • Creates order        │                     │
│                    │  • Handles verification │                     │
│                    │  • Manages callbacks    │                     │
│                    └────────────┬────────────┘                     │
│                                 │                                  │
└─────────────────────────────────┼──────────────────────────────────┘
                                  │
                                  │ HTTPS
                                  │
┌─────────────────────────────────▼──────────────────────────────────┐
│                         BACKEND API LAYER                          │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │         Payment Routes (/api/v1/payments)                    │ │
│  │                                                              │ │
│  │  POST /create-order      ← Create Razorpay order           │ │
│  │  POST /verify            ← Verify payment signature        │ │
│  │  GET  /:id/status        ← Poll payment status             │ │
│  │  GET  /history           ← Get payment history             │ │
│  │  POST /webhooks/razorpay ← Webhook handler (PUBLIC)        │ │
│  │                                                              │ │
│  │  🔒 Rate Limited                                            │ │
│  │  🔒 Authenticated (except webhook)                          │ │
│  │  🔒 Signature Verified                                      │ │
│  └──────────────────┬───────────────────────────────────────────┘ │
│                     │                                             │
│  ┌──────────────────▼───────────────────────────────────────────┐ │
│  │         Payment Controller                                   │ │
│  │                                                              │ │
│  │  • Validates requests                                       │ │
│  │  • Calls payment service                                    │ │
│  │  • Returns responses                                        │ │
│  │  • Logs all transactions                                    │ │
│  └──────────────────┬───────────────────────────────────────────┘ │
│                     │                                             │
│  ┌──────────────────▼───────────────────────────────────────────┐ │
│  │         Payment Service                                      │ │
│  │                                                              │ │
│  │  • Server-side amount calculation                           │ │
│  │  • Plan validation                                          │ │
│  │  • Store validation                                         │ │
│  │  • Razorpay API integration                                 │ │
│  │  • Signature verification                                   │ │
│  │  • Subscription activation                                  │ │
│  └──────────────────┬───────────────────────────────────────────┘ │
│                     │                                             │
│  ┌──────────────────▼───────────────────────────────────────────┐ │
│  │         Razorpay Config                                      │ │
│  │                                                              │ │
│  │  RAZORPAY_KEY_ID        = rzp_live_XXXXXXXXXX               │ │
│  │  RAZORPAY_KEY_SECRET    = XXXXXXXXXXXXXXXXXX                │ │
│  │  RAZORPAY_WEBHOOK_SECRET = XXXXXXXXXXXXXXX                  │ │
│  │  RAZORPAY_MODE          = live                              │ │
│  │                                                              │ │
│  │  🔒 Environment Variables (Secure)                          │ │
│  └──────────────────┬───────────────────────────────────────────┘ │
│                     │                                             │
└─────────────────────┼─────────────────────────────────────────────┘
                      │
                      │ Razorpay API
                      │
┌─────────────────────▼─────────────────────────────────────────────┐
│                    RAZORPAY LAYER                                 │
├───────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌─────────────────────────────────────────────────────────────┐ │
│  │              YOUR RAZORPAY ACCOUNT                          │ │
│  │                                                             │ │
│  │  • Order Creation                                          │ │
│  │  • Payment Processing                                      │ │
│  │  • Webhook Delivery                                        │ │
│  │  • Transaction Records                                     │ │
│  │  • Settlement to Your Bank                                 │ │
│  │                                                             │ │
│  │  💰 All payments route here                                │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

---

## 🔐 Security Layers

### Layer 1: Frontend Security
```
✅ No hardcoded credentials
✅ Amount is display-only (server calculates actual)
✅ Razorpay key fetched from backend
✅ No direct Razorpay API calls
✅ Centralized payment component
```

### Layer 2: Backend Security
```
✅ Rate limiting on all endpoints
✅ Authentication required
✅ Server-side amount calculation
✅ Plan & store validation
✅ Signature verification
✅ Audit logging
✅ Webhook signature verification
```

### Layer 3: Razorpay Security
```
✅ HTTPS only
✅ Signature-based verification
✅ Webhook authentication
✅ PCI DSS compliant
✅ 3D Secure support
```

---

## 🔄 Payment Flow Sequence

```
1. User clicks "Get Plan"
   └─> PaymentButton component activated

2. PaymentButton calls backend
   └─> POST /api/v1/payments/create-order
       ├─> Validates user authentication
       ├─> Validates plan exists
       ├─> Calculates amount (server-side)
       └─> Creates Razorpay order

3. Backend returns order details
   └─> Order ID, Amount, Key ID

4. PaymentButton loads Razorpay SDK
   └─> Opens Razorpay checkout modal

5. User completes payment
   └─> Razorpay processes payment

6. Razorpay returns response
   └─> Payment ID, Order ID, Signature

7. PaymentButton calls backend
   └─> POST /api/v1/payments/verify
       ├─> Verifies signature
       ├─> Updates payment status to PROCESSING
       └─> Triggers reconciliation

8. Razorpay sends webhook
   └─> POST /api/v1/payments/webhooks/razorpay
       ├─> Verifies webhook signature
       ├─> Updates payment status to SUCCESS
       ├─> Activates subscription
       └─> Updates store billing

9. Frontend polls for status
   └─> GET /api/v1/payments/:id/status
       └─> Returns SUCCESS

10. User redirected to dashboard
    └─> Subscription active
```

---

## 📊 Data Flow

```
┌──────────────┐
│   Frontend   │
│              │
│  • Plan ID   │
│  • Store ID  │
│  • Cycle     │
└──────┬───────┘
       │
       ▼
┌──────────────┐
│   Backend    │
│              │
│  • Fetch     │
│    Plan      │
│  • Calculate │
│    Amount    │
│  • Create    │
│    Order     │
└──────┬───────┘
       │
       ▼
┌──────────────┐
│  Razorpay    │
│              │
│  • Process   │
│    Payment   │
│  • Send      │
│    Webhook   │
└──────┬───────┘
       │
       ▼
┌──────────────┐
│  Database    │
│              │
│  • Payment   │
│    Record    │
│  • Subscription│
│    Update    │
│  • Audit Log │
└──────────────┘
```

---

## 🎯 Key Security Points

### ✅ Single Source of Truth
- All payments use `PaymentButton` component
- All API calls go through backend
- All credentials stored in backend `.env`

### ✅ No Client-Side Tampering
- Amount calculated on server
- Plan validation on server
- Store validation on server

### ✅ Proper Verification
- Razorpay signature verification
- Webhook signature verification
- Payment status polling

### ✅ Audit Trail
- All transactions logged
- Payment status tracked
- Subscription changes recorded

---

## 🚀 Deployment Checklist

### Backend Environment
```bash
✅ RAZORPAY_KEY_ID set
✅ RAZORPAY_KEY_SECRET set
✅ RAZORPAY_WEBHOOK_SECRET set
✅ RAZORPAY_MODE=live (for production)
✅ Database migrations run
✅ Backend deployed and running
```

### Razorpay Dashboard
```bash
✅ Webhook URL configured
✅ Webhook events enabled:
   - payment.captured
   - payment.failed
   - order.paid
✅ Webhook secret matches .env
✅ Test payment completed
```

### Frontend
```bash
✅ API endpoint configured
✅ Build successful
✅ Deployed to production
✅ Test payment flow works
```

---

## 📞 Support

For payment issues:
1. Check backend logs
2. Check Razorpay dashboard
3. Verify webhook delivery
4. Review audit logs
5. Check environment variables

---

**Architecture Status:** ✅ PRODUCTION READY  
**Security Status:** ✅ FULLY SECURED  
**Last Updated:** $(date)
