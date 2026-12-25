# Purchase Order Email Implementation - Complete Guide

## Overview
Complete implementation of email functionality for sending Purchase Orders to suppliers with professional HTML templates, proper error handling, and user-friendly UI/UX.

---

## Backend Implementation

### 1. Route Added
**File:** `backend/src/routes/v1/purchaseOrders.routes.js`

```javascript
router.post('/:id/send-email', requireStoreAccess, poController.sendPOEmail);
```

**Endpoint:** `POST /api/v1/purchase-orders/:id/send-email`

**Request Body:**
```json
{
  "recipientEmail": "supplier@example.com",
  "subject": "Purchase Order PO-2024-001",
  "ccEmails": ["cc@example.com"],
  "bccEmails": ["bcc@example.com"]
}
```

---

### 2. Controller Method
**File:** `backend/src/controllers/purchaseOrders/purchaseOrderController.js`

**Method:** `sendPOEmail`
- Validates recipient email is provided
- Extracts PO ID, store ID, and user ID
- Calls service layer to send email
- Returns success response with email details

---

### 3. Service Layer
**File:** `backend/src/services/purchaseOrders/purchaseOrderService.js`

**Method:** `sendPOEmail`

**Features:**
- Fetches complete PO details with items
- Verifies PO belongs to user's store (security)
- Retrieves store information (name, address, GSTIN, etc.)
- Generates professional HTML email using template
- Sends email via email service
- Logs email activity
- Handles Gmail configuration errors gracefully
- Returns detailed success/error information

**Error Handling:**
- `404`: PO not found
- `403`: User doesn't have permission
- `503`: Email service not configured (Gmail not set up)
- `500`: Internal server error

---

### 4. Email Template
**File:** `backend/src/templates/email/purchaseOrderTemplate.js`

**Function:** `generatePOEmail({ po, store, recipientEmail })`

**Template Features:**
- Professional gradient header with PO number
- Personalized greeting to supplier
- Order information card (PO number, date, delivery date, payment terms)
- Store details section (delivery address, contact info, GSTIN, license)
- Responsive items table with:
  - Item name and strength
  - Quantity and unit
  - Unit price
  - Discount percentage
  - GST percentage
  - Line total
- Financial summary (subtotal, tax, total)
- Additional notes section (if provided)
- Call-to-action button to reply
- Professional footer
- Mobile-responsive design
- Inline CSS for email client compatibility

**Styling:**
- Emerald green theme matching app branding
- Clean, modern design
- Easy to read on all devices
- Print-friendly

---

## Frontend Implementation

### 1. POSummary Component Updates
**File:** `components/orders/POSummary.tsx`

**New Features:**

#### A. Email Configuration Check
- Checks if Gmail is configured on component mount
- Shows info icon if not configured
- Prevents sending if not set up

#### B. Email Button with Status Indicator
- "Send via Email" button with mail icon
- Info badge when email not configured
- Disabled state while sending
- Loading state with "Sending..." text

#### C. Email Configuration Info Modal
Shows when email is not configured:
- Clear explanation of the issue
- Step-by-step setup instructions
- "Configure Now" button → redirects to `/messages/email`
- "Close" button to dismiss

#### D. Supplier Email Prompt Modal
Shows when supplier doesn't have email:
- Input field for email address
- Email validation
- "Update & Send" button
- Updates supplier record via API
- Sends email after update

#### E. Email Sending Flow
1. Check if PO is saved (has ID)
2. Check if supplier is selected
3. Check if email is configured
4. Check if supplier has email
5. Send email via API
6. Handle success/error responses
7. Redirect to email compose if Gmail not configured

---

### 2. Email Compose Page Integration
**File:** `app/(main)/messages/email/page.tsx`

**New Feature:** Pre-filled Email Data

**Implementation:**
- Checks `sessionStorage` for `composeEmailData` on mount
- Loads pre-filled data (to, subject, body)
- Auto-opens compose modal
- Clears sessionStorage after loading

**Data Structure:**
```javascript
{
  to: "supplier@example.com",
  subject: "Purchase Order PO-2024-001 - Supplier Name",
  body: "Professional email body with PO details",
  poId: "po_id_here"
}
```

---

### 3. ComposeModal Enhancement
**File:** `components/messages/email/redesign/ComposeModal.tsx`

**New Prop:** `initialData`

```typescript
interface ComposeModalProps {
  // ... existing props
  initialData?: {
    to?: any[];
    subject?: string;
    body?: string;
  };
}
```

**Behavior:**
- Accepts initial data when modal opens
- Pre-fills recipient, subject, and body fields
- Allows user to edit before sending

---

## User Experience Flow

### Scenario 1: Email Configured, Supplier Has Email
1. User clicks "Send via Email"
2. Email sends immediately
3. Success toast appears
4. Email log created

### Scenario 2: Email Not Configured
1. User clicks "Send via Email"
2. Info modal appears explaining setup needed
3. User clicks "Configure Now"
4. Redirects to `/messages/email`
5. User sets up Gmail
6. Returns to PO page
7. Clicks "Send via Email" again
8. Email sends successfully

### Scenario 3: Supplier Missing Email
1. User clicks "Send via Email"
2. Email prompt modal appears
3. User enters supplier email
4. Clicks "Update & Send"
5. Supplier record updates
6. Email sends automatically
7. Success toast appears

### Scenario 4: Gmail Not Configured (Fallback)
1. User clicks "Send via Email"
2. API returns 503 error
3. Toast shows "Redirecting to email composer..."
4. Email data saved to sessionStorage
5. Redirects to `/messages/email`
6. Compose modal opens with pre-filled data
7. User can edit and send manually

---

## API Integration

### Email Service Requirements
The implementation uses the existing email service:

**File:** `backend/src/services/email/emailService.js`

**Method Used:** `sendEmail(options)`

**Options:**
```javascript
{
  to: "recipient@example.com",
  cc: ["cc@example.com"],
  bcc: ["bcc@example.com"],
  subject: "Email subject",
  bodyHtml: "<html>...</html>",
  storeId: "store_id",
  metadata: {
    type: "PURCHASE_ORDER",
    poId: "po_id",
    poNumber: "PO-2024-001",
    supplierId: "supplier_id"
  }
}
```

---

## Testing Checklist

### Backend Tests
- [ ] PO email endpoint returns 200 on success
- [ ] Returns 404 if PO not found
- [ ] Returns 403 if user doesn't own PO
- [ ] Returns 400 if recipient email missing
- [ ] Returns 503 if Gmail not configured
- [ ] Email template renders correctly
- [ ] All PO data appears in email
- [ ] Store information is accurate
- [ ] Items table calculates correctly
- [ ] Email logs are created

### Frontend Tests
- [ ] Email button appears in Order Summary
- [ ] Info icon shows when email not configured
- [ ] Configuration modal displays correctly
- [ ] "Configure Now" redirects properly
- [ ] Supplier email prompt works
- [ ] Email validation works
- [ ] Supplier update API call succeeds
- [ ] Success toast appears after sending
- [ ] Error handling works for all scenarios
- [ ] Loading states display correctly
- [ ] Redirect to compose page works
- [ ] Pre-filled data loads in compose modal

---

## Configuration Requirements

### Gmail OAuth Setup
1. Google Cloud Console project
2. OAuth 2.0 credentials
3. Environment variables:
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_REDIRECT_URI`

### Database Schema
Requires existing tables:
- `PurchaseOrder`
- `PurchaseOrderItem`
- `Supplier`
- `Store`
- `EmailAccount`
- `EmailLog`

---

## Error Messages

### User-Friendly Messages
- "Please save the PO as draft first"
- "Please select a supplier first"
- "Email service not configured. Please set up Gmail integration in settings."
- "Failed to send email"
- "Supplier email updated"
- "Email sent successfully to [email]"

### Technical Errors (Logged)
- "Purchase order not found"
- "You do not have permission to send this purchase order"
- "Store not found"
- "Failed to send PO email: [error details]"

---

## Security Considerations

1. **Authentication Required:** All routes use `authenticate` middleware
2. **Store Access Control:** `requireStoreAccess` ensures user owns the PO
3. **Email Validation:** Validates email format before sending
4. **PO Ownership Verification:** Service layer double-checks store ownership
5. **Sensitive Data:** Passwords/tokens never exposed in responses
6. **Rate Limiting:** Consider adding rate limits for email sending

---

## Performance Optimizations

1. **Async Email Sending:** Email sends asynchronously
2. **Template Caching:** Consider caching compiled templates
3. **Lazy Loading:** Email config check only on component mount
4. **Minimal Re-renders:** State updates optimized
5. **Error Recovery:** Graceful fallback to manual compose

---

## Future Enhancements

1. **Email Templates:** Allow custom email templates per store
2. **Scheduled Sending:** Schedule emails for later
3. **Bulk Sending:** Send multiple POs at once
4. **Email Tracking:** Track opens and clicks
5. **Attachments:** Attach PDF version of PO
6. **Email History:** View sent emails in PO detail
7. **Retry Failed:** Retry failed email sends
8. **Email Preferences:** Supplier email preferences
9. **Multi-language:** Support multiple languages
10. **Email Signatures:** Custom email signatures per store

---

## Deployment Notes

1. Ensure Gmail OAuth is configured in production
2. Set proper environment variables
3. Test email delivery in production
4. Monitor email logs for failures
5. Set up email service monitoring
6. Configure proper CORS for OAuth callback
7. Ensure frontend URL is correct in env vars

---

## Support & Troubleshooting

### Common Issues

**Issue:** Email not sending
- Check Gmail OAuth configuration
- Verify email account is connected
- Check email service logs
- Ensure supplier email is valid

**Issue:** Template not rendering
- Check template file exists
- Verify all required data is present
- Check for syntax errors in template

**Issue:** Redirect not working
- Verify frontend URL in environment
- Check sessionStorage is enabled
- Ensure compose modal accepts initialData

---

## Files Modified/Created

### Backend
- ✅ `backend/src/routes/v1/purchaseOrders.routes.js` (modified)
- ✅ `backend/src/controllers/purchaseOrders/purchaseOrderController.js` (modified)
- ✅ `backend/src/services/purchaseOrders/purchaseOrderService.js` (modified)
- ✅ `backend/src/templates/email/purchaseOrderTemplate.js` (created)

### Frontend
- ✅ `components/orders/POSummary.tsx` (modified)
- ✅ `app/(main)/messages/email/page.tsx` (modified)
- ✅ `components/messages/email/redesign/ComposeModal.tsx` (modified)

---

## Summary

This implementation provides a complete, production-ready email sending feature for Purchase Orders with:

✅ Professional HTML email templates
✅ Proper error handling and user feedback
✅ Gmail OAuth integration
✅ Fallback to manual compose
✅ Security and access control
✅ Mobile-responsive design
✅ Comprehensive logging
✅ User-friendly UI/UX

The system is ready for testing and deployment!
