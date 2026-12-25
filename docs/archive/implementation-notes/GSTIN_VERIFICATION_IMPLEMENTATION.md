# GSTIN Verification Implementation Guide

## Overview

This document describes the complete implementation of GSTIN (GST Identification Number) verification using the live GST portal API. The system allows users to verify supplier GSTINs and auto-fill supplier details during:

1. **Supplier Creation** - When adding new suppliers
2. **User Onboarding** - When setting up the pharmacy's own GSTIN (optional enhancement)

## Architecture

### 3-Layer Verification System

| Layer | What It Does | When | Cost |
|-------|-------------|------|------|
| 1. Regex + Checksum | Validates format + state code + checksum digit instantly on keystroke | Always, real-time | Free, no network |
| 2. Captcha + GST Portal | Fetches live status, legal name, address from GST portal | On supplier save (first time) | Free, human captcha |
| 3. Graceful Fallback | If portal is down, allows saving with a warning flag | When portal fails | N/A |

## Backend Implementation

### Files Created

1. **`backend/src/services/gstinService.js`**
   - Core service for GST portal interaction
   - Manages captcha fetching and GSTIN verification
   - In-memory session management (5-minute expiry)
   - Automatic session cleanup

2. **`backend/src/middlewares/gstinValidator.js`**
   - Server-side GSTIN format validation
   - Luhn mod-36 checksum algorithm
   - Prevents invalid GSTINs from hitting the portal

3. **`backend/src/routes/gstinRoutes.js`**
   - `GET /api/v1/gstin/captcha` - Fetch captcha from GST portal
   - `POST /api/v1/gstin/verify` - Verify GSTIN with captcha answer

### API Endpoints

#### GET /api/v1/gstin/captcha

Fetches a fresh captcha from the GST portal.

**Response:**
```json
{
  "success": true,
  "data": {
    "sessionId": "uuid-v4-string",
    "captchaImage": "base64-encoded-image"
  }
}
```

**Error Response:**
```json
{
  "success": false,
  "error": "PORTAL_UNAVAILABLE",
  "message": "GST portal is currently unavailable. Please try again later."
}
```

#### POST /api/v1/gstin/verify

Verifies a GSTIN with the GST portal using the captcha answer.

**Request Body:**
```json
{
  "gstin": "27AABCU9603R1ZX",
  "sessionId": "uuid-from-captcha-response",
  "captcha": "ABC123"
}
```

**Success Response:**
```json
{
  "success": true,
  "data": {
    "gstin": "27AABCU9603R1ZX",
    "legalName": "JANGRA PHARMA PVT LTD",
    "tradeName": "Jangra Supplier",
    "status": "ACT",
    "registrationDate": "01/04/2019",
    "businessType": "Proprietorship",
    "gstType": "Regular",
    "address": "DR, Hisar, Haryana, 125001",
    "stateJurisdiction": "Ward-1, Hisar",
    "businessNature": ["Retail Business"],
    "einvoiceEnabled": false
  }
}
```

**Error Responses:**
```json
// Session expired
{
  "success": false,
  "error": "SESSION_EXPIRED",
  "message": "Session expired. Please try again."
}

// GSTIN not found
{
  "success": false,
  "error": "GSTIN_NOT_FOUND",
  "message": "GSTIN not found on GST portal. Please check and retry."
}

// Portal unavailable
{
  "success": false,
  "error": "PORTAL_UNAVAILABLE",
  "message": "GST portal error. Please try again later."
}
```

## Frontend Implementation

### Files Created

1. **`hooks/useGSTINVerify.ts`**
   - React hook managing verification lifecycle
   - State machine: idle → loading → awaiting → verifying → success/error
   - Handles captcha fetching and submission
   - Auto-fill callback on success

2. **`components/suppliers/GSTINInput.tsx`**
   - Smart input with real-time validation
   - Checksum validation on keystroke
   - "Verify & Auto-fill" button appears when valid
   - Visual feedback (green border, verified badge)

3. **`components/suppliers/GSTINCaptchaModal.tsx`**
   - Modal displaying captcha image
   - Captcha input with Enter key support
   - Refresh captcha button
   - Error handling with retry

### Files Modified

1. **`components/suppliers/SupplierForm.tsx`**
   - Integrated GSTIN verification
   - Auto-fills supplier name and address on verification success
   - Maintains existing validation

2. **`backend/src/routes/v1/index.js`**
   - Registered GSTIN routes

## User Flow

### Supplier Creation Flow

1. User opens "Add Supplier" form
2. User types GSTIN → instant checksum validation fires
3. If valid format → "Verify & Auto-fill" button appears
4. User clicks button → backend fetches captcha from GST portal
5. Captcha modal opens with image
6. User types captcha characters
7. User clicks "Verify GSTIN" → backend submits to GST portal
8. GST portal returns data → form auto-fills:
   - Supplier Name (from legalName)
   - Address (from address)
   - State (from stateJurisdiction)
9. User reviews and saves supplier

## GST Portal Response Mapping

| GST Portal Field | Supplier Field | Example Value | Notes |
|-----------------|----------------|---------------|-------|
| `lgnm` | `name` | JANGRA PHARMA PVT LTD | Always present |
| `tradeNam` | - | Jangra Supplier | May be same as legalName |
| `gstin` | `gstin` | 27ABCDE1234F1Z5 | Validated GSTIN |
| `sts` | - | ACT / CNL / INA | ACT = Active, CNL = Cancelled |
| `rgdt` | - | 01/04/2019 | DD/MM/YYYY format |
| `ctb` | - | Proprietorship | Legal structure |
| `dty` | - | Regular | Regular or Composition |
| `pradr.adr` | `addressLine1` | DR, Hisar, Haryana, 125001 | Registered address |
| `stj` | `state` | Ward-1, Hisar | GST jurisdiction office |
| `nba` | - | ['Retail Business'] | Array of business types |
| `einvoiceStatus` | - | Yes / No | E-invoice applicability |

**Note:** Phone and email are NOT returned by GST portal - user must enter manually.

## Error Handling

| Error | Cause | User Message | Action |
|-------|-------|-------------|--------|
| `SESSION_EXPIRED` | 5+ min since captcha fetch | Session expired, please retry | Show retry button, re-fetch captcha |
| `GSTIN_NOT_FOUND` | GSTIN not registered on portal | GSTIN not found on GST portal | Let user save anyway with warning |
| `WRONG_CAPTCHA` | Mistyped captcha | Incorrect captcha, try again | Keep modal open, refresh captcha |
| `PORTAL_UNAVAILABLE` | GST portal down | Portal unavailable, try later | Show fallback - allow manual entry |
| `INVALID_GSTIN_FORMAT` | Bad format passed | Invalid GSTIN format | Caught by validator before hitting portal |

## Fallback Behavior

**Critical for Pharma:** Never block supplier creation just because the GST portal is down.

When portal is unavailable:
1. Show a yellow warning banner on the supplier form
2. Allow saving with manual entry
3. User can verify later when portal is available

## Rate Limit Safety

Your use case is in the safest possible position:

| Factor | Your App | Risk Level |
|--------|----------|-----------|
| Verifications per user lifetime | 3-4 total (own GSTIN + suppliers) | Very Low ✅ |
| Gap between verifications | 10+ days minimum | Very Low ✅ |
| Total daily verifications (100 users) | ~1-2 per day realistically | Negligible ✅ |
| Captcha solved by | Human (not automated) | None ✅ |
| Session management | Single-use, auto-expire 5 min | Safe ✅ |

## Testing

### Manual Testing Steps

1. **Valid GSTIN Test:**
   ```
   GSTIN: 27AABCU9603R1ZX
   Expected: Checksum valid, verify button appears
   ```

2. **Invalid GSTIN Test:**
   ```
   GSTIN: 27AABCU9603R1ZZ (wrong checksum)
   Expected: Red border, error message
   ```

3. **Captcha Flow Test:**
   - Click "Verify & Auto-fill"
   - Verify captcha modal opens
   - Enter captcha correctly
   - Verify form auto-fills

4. **Portal Unavailable Test:**
   - Disconnect internet or block GST portal
   - Verify graceful error handling
   - Verify user can still save manually

### API Testing with cURL

```bash
# 1. Fetch captcha
curl -X GET http://localhost:8000/api/v1/gstin/captcha \
  -H "Authorization: Bearer YOUR_TOKEN"

# 2. Verify GSTIN
curl -X POST http://localhost:8000/api/v1/gstin/verify \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "gstin": "27AABCU9603R1ZX",
    "sessionId": "SESSION_ID_FROM_STEP_1",
    "captcha": "ABC123"
  }'
```

## Security Considerations

1. **Authentication Required:** All endpoints require valid JWT token
2. **Session Management:** Sessions expire after 5 minutes
3. **Single-Use Sessions:** Each session can only be used once
4. **Rate Limiting:** Existing rate limiters apply to these endpoints
5. **Input Validation:** Server-side validation before hitting GST portal
6. **No Sensitive Data Storage:** Captcha images and sessions are temporary

## Future Enhancements

1. **Redis Session Store:** For multi-instance deployments
2. **Verification History:** Track verification attempts and results
3. **Bulk Verification:** Verify multiple GSTINs at once
4. **Scheduled Re-verification:** Periodic checks for supplier status changes
5. **Store Profile Integration:** Add verification to store GSTIN in settings

## Dependencies

### Backend
- `axios` - HTTP client for GST portal API (already installed)
- `uuid` - Session ID generation (already installed)

### Frontend
- No new dependencies required
- Uses existing `apiClient` from `@/lib/api`

## Deployment Notes

### Environment Variables
No new environment variables required. The system uses:
- Existing authentication middleware
- Existing API proxy configuration in `next.config.ts`

### Production Considerations
1. Monitor GST portal availability
2. Set up alerts for high error rates
3. Consider Redis for session storage if scaling beyond single instance
4. Log verification attempts for audit trail

## Support

For issues or questions:
1. Check backend logs: `backend/logs/dev-debug.log`
2. Check browser console for frontend errors
3. Verify GST portal is accessible: https://services.gst.gov.in/services/searchtp

## License

This implementation uses the publicly available GST portal API with human-solved captchas, which is compliant with the portal's terms of use for legitimate business verification purposes.
