# Gmail OAuth Redirect URI Fix

## Problem
Google OAuth error: `redirect_uri_mismatch`
- Attempted redirect URI: `https://hoperxpharma.onrender.com/api/v1/gmail/callback`
- This URI is not registered in Google Cloud Console

## Solution

### Step 1: Add Production Redirect URI to Google Cloud Console

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Select your project (the one with Client ID: `1075657340212-a4703vc7a1umblqpnvi73vmudl4hevb8`)
3. Navigate to: **APIs & Services** → **Credentials**
4. Click on your OAuth 2.0 Client ID
5. Under **Authorized redirect URIs**, add:
   ```
   https://hoperxpharma.onrender.com/api/v1/gmail/callback
   ```
6. Click **Save**

### Step 2: Verify Environment Variables

Ensure your production environment (Render) has these variables set:

```bash
# Gmail OAuth Configuration
GMAIL_CLIENT_ID=1075657340212-a4703vc7a1umblqpnvi73vmudl4hevb8.apps.googleusercontent.com
GMAIL_CLIENT_SECRET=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
GMAIL_REDIRECT_URI=https://hoperxpharma.onrender.com/api/v1/gmail/callback

# API Base URL
API_BASE_URL=https://hoperxpharma.onrender.com

# Frontend URL
FRONTEND_URL=https://hoperxpharma.vercel.app
```

### Step 3: Required Redirect URIs

Your Google OAuth app should have these redirect URIs registered:

**For Development:**
- `http://localhost:8000/api/v1/gmail/callback`
- `http://localhost:3000/api/v1/gmail/callback` (if frontend handles callback)

**For Production:**
- `https://hoperxpharma.onrender.com/api/v1/gmail/callback`
- `https://hoperxpharma.vercel.app/api/v1/gmail/callback` (if frontend handles callback)

### Step 4: Test the Integration

1. After adding the redirect URI, wait 5-10 minutes for Google to propagate changes
2. Try connecting Gmail again from: `https://hoperxpharma.vercel.app/messages/email`
3. The OAuth flow should now work correctly

## Additional Notes

### OAuth Flow
1. User clicks "Connect Gmail" → Frontend requests auth URL from backend
2. Backend generates Google OAuth URL with redirect_uri
3. User authorizes on Google → Google redirects to: `https://hoperxpharma.onrender.com/api/v1/gmail/callback?code=...`
4. Backend exchanges code for tokens → Saves to database
5. Backend redirects user back to frontend with success message

### Common Issues

**Issue**: Still getting redirect_uri_mismatch after adding URI
**Solution**: Wait 5-10 minutes for Google's cache to clear, or try in incognito mode

**Issue**: Works in localhost but not production
**Solution**: Ensure GMAIL_REDIRECT_URI environment variable is set correctly in Render

**Issue**: OAuth works but email sending fails
**Solution**: Ensure Gmail API is enabled in Google Cloud Console (APIs & Services → Library → Gmail API)

## Required Google APIs

Make sure these APIs are enabled in your Google Cloud project:
1. **Gmail API** - For sending emails
2. **Google+ API** (or People API) - For getting user email address

Enable at: https://console.cloud.google.com/apis/library
