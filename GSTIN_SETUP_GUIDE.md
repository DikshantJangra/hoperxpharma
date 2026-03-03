# GSTIN Verification - Quick Setup Guide

## What Was Implemented

A complete GSTIN verification system that allows users to verify supplier GSTINs using the live GST portal with captcha verification and auto-fill functionality.

## Files Created

### Backend (Express)
```
backend/src/
├── services/
│   └── gstinService.js          # GST portal API integration
├── middlewares/
│   └── gstinValidator.js        # GSTIN format & checksum validation
└── routes/
    └── gstinRoutes.js           # API endpoints for captcha & verification
```

### Frontend (Next.js)
```
hooks/
└── useGSTINVerify.ts            # React hook for verification state management

components/suppliers/
├── GSTINInput.tsx               # Smart GSTIN input with validation
├── GSTINCaptchaModal.tsx        # Captcha verification modal
└── SupplierForm.tsx             # Updated with GSTIN verification
```

### Documentation
```
GSTIN_VERIFICATION_IMPLEMENTATION.md  # Complete technical documentation
GSTIN_SETUP_GUIDE.md                  # This file
```

## Setup Steps

### 1. Backend Setup

The backend routes are already registered in `backend/src/routes/v1/index.js`. No additional configuration needed.

**Verify the routes are registered:**
```bash
cd backend
grep -n "gstinRoutes" src/routes/v1/index.js
```

You should see:
```javascript
const gstinRoutes = require('../gstinRoutes');
router.use('/gstin', gstinRoutes);
```

### 2. Start the Backend

```bash
cd backend
npm run dev
```

The GSTIN endpoints will be available at:
- `http://localhost:8000/api/v1/gstin/captcha`
- `http://localhost:8000/api/v1/gstin/verify`

### 3. Start the Frontend

```bash
# From project root
npm run dev
```

The Next.js proxy in `next.config.ts` will automatically forward `/api/*` requests to the backend.

### 4. Test the Implementation

1. **Navigate to Suppliers:**
   - Go to your app's supplier management page
   - Click "Add New Supplier"

2. **Test GSTIN Validation:**
   - Enter a valid GSTIN: `27AABCU9603R1ZX`
   - You should see a green border and "Verify & Auto-fill" button

3. **Test Invalid GSTIN:**
   - Enter an invalid GSTIN: `27AABCU9603R1ZZ`
   - You should see a red border and error message

4. **Test Verification Flow:**
   - Enter a valid GSTIN
   - Click "Verify & Auto-fill"
   - Captcha modal should open
   - Enter the captcha text
   - Click "Verify GSTIN"
   - Form should auto-fill with supplier details

## API Testing

### Using cURL

```bash
# 1. Get authentication token first (login to your app)
TOKEN="your-jwt-token-here"

# 2. Fetch captcha
curl -X GET http://localhost:8000/api/v1/gstin/captcha \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json"

# Response will include sessionId and base64 captcha image

# 3. Verify GSTIN (replace SESSION_ID and CAPTCHA_TEXT)
curl -X POST http://localhost:8000/api/v1/gstin/verify \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "gstin": "27AABCU9603R1ZX",
    "sessionId": "SESSION_ID_FROM_STEP_2",
    "captcha": "CAPTCHA_TEXT"
  }'
```

### Using Postman

1. **Import Collection:**
   - Create a new collection "GSTIN Verification"
   - Add authentication header with your JWT token

2. **Request 1: Get Captcha**
   ```
   GET http://localhost:8000/api/v1/gstin/captcha
   Headers:
     Authorization: Bearer YOUR_TOKEN
   ```

3. **Request 2: Verify GSTIN**
   ```
   POST http://localhost:8000/api/v1/gstin/verify
   Headers:
     Authorization: Bearer YOUR_TOKEN
     Content-Type: application/json
   Body:
     {
       "gstin": "27AABCU9603R1ZX",
       "sessionId": "SESSION_ID_FROM_REQUEST_1",
       "captcha": "ABC123"
     }
   ```

## Troubleshooting

### Issue: "PORTAL_UNAVAILABLE" Error

**Cause:** GST portal is down or network issue

**Solution:**
1. Check internet connectivity
2. Try accessing https://services.gst.gov.in/services/searchtp manually
3. Wait a few minutes and retry
4. Users can still save suppliers manually

### Issue: "SESSION_EXPIRED" Error

**Cause:** More than 5 minutes passed since captcha fetch

**Solution:**
- Click "Try Again" to fetch a new captcha
- Sessions automatically expire after 5 minutes for security

### Issue: "GSTIN_NOT_FOUND" Error

**Cause:** GSTIN doesn't exist in GST portal database

**Solution:**
- Verify the GSTIN is correct
- Check with supplier for accurate GSTIN
- User can still save supplier manually

### Issue: Routes Not Found (404)

**Cause:** Backend routes not registered properly

**Solution:**
```bash
# Check if routes are registered
cd backend
grep -A 2 "gstinRoutes" src/routes/v1/index.js

# Restart backend server
npm run dev
```

### Issue: CORS Errors

**Cause:** Frontend and backend on different origins

**Solution:**
- Verify `next.config.ts` has the proxy configuration
- Check backend CORS settings in `backend/src/app.js`
- Restart both frontend and backend

## Production Deployment

### Backend Deployment

1. **Environment Variables:**
   No new environment variables needed. Uses existing auth and logging.

2. **Session Storage:**
   - Current: In-memory (fine for single instance)
   - Recommended for scale: Redis
   
   To add Redis (optional):
   ```bash
   cd backend
   npm install redis
   ```
   
   Update `backend/src/services/gstinService.js` to use Redis instead of Map.

3. **Monitoring:**
   - Monitor GST portal availability
   - Set up alerts for high error rates
   - Log verification attempts for audit

### Frontend Deployment

1. **Update API URL:**
   In `next.config.ts`, update the production destination:
   ```typescript
   destination: process.env.NODE_ENV === 'production'
     ? 'https://your-backend-domain.com/api/:path*'
     : 'http://localhost:8000/api/:path*',
   ```

2. **Build and Deploy:**
   ```bash
   npm run build
   npm start
   ```

## Usage Statistics

Expected usage for a typical pharmacy:
- **Verifications per user:** 3-4 lifetime (own GSTIN + 2-3 suppliers)
- **Gap between verifications:** 10+ days
- **Daily verifications (100 users):** ~1-2 per day
- **Rate limit risk:** Negligible ✅

## Security Notes

1. ✅ All endpoints require authentication
2. ✅ Sessions expire after 5 minutes
3. ✅ Single-use sessions (can't replay)
4. ✅ Server-side validation before GST portal
5. ✅ No sensitive data stored
6. ✅ Existing rate limiters apply

## Next Steps

1. **Test in Development:**
   - Add a few test suppliers with real GSTINs
   - Verify auto-fill works correctly
   - Test error scenarios

2. **User Training:**
   - Show users the "Verify & Auto-fill" feature
   - Explain the captcha verification process
   - Demonstrate fallback for portal downtime

3. **Monitor in Production:**
   - Track verification success rate
   - Monitor GST portal availability
   - Collect user feedback

4. **Optional Enhancements:**
   - Add verification to store profile GSTIN
   - Add verification history tracking
   - Implement periodic re-verification

## Support

For questions or issues:
1. Check `GSTIN_VERIFICATION_IMPLEMENTATION.md` for detailed documentation
2. Review backend logs: `backend/logs/dev-debug.log`
3. Check browser console for frontend errors
4. Verify GST portal accessibility

## Success Criteria

✅ Users can verify supplier GSTINs with captcha
✅ Form auto-fills with verified data
✅ Graceful fallback when portal is down
✅ Real-time validation prevents invalid GSTINs
✅ No blocking - users can always save manually

---

**Implementation Status:** ✅ Complete and Ready for Testing

**Estimated Setup Time:** 5 minutes (just start the servers)

**User Impact:** Significant time savings on supplier data entry
