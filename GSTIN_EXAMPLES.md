# GSTIN Verification - Code Examples

## Table of Contents
1. [Frontend Usage Examples](#frontend-usage-examples)
2. [Backend API Examples](#backend-api-examples)
3. [Testing Examples](#testing-examples)
4. [Integration Examples](#integration-examples)
5. [Error Handling Examples](#error-handling-examples)

---

## Frontend Usage Examples

### 1. Basic GSTIN Input with Validation

```tsx
import { GSTINInput } from '@/components/suppliers/GSTINInput';
import { useGSTINVerify } from '@/hooks/useGSTINVerify';

function MyForm() {
  const [gstin, setGstin] = useState('');
  
  const handleVerifySuccess = (data) => {
    console.log('Verified data:', data);
    // Auto-fill form fields
  };
  
  const gstinHook = useGSTINVerify(handleVerifySuccess);
  
  return (
    <GSTINInput
      value={gstin}
      onChange={setGstin}
      onVerifyClick={gstinHook.startVerification}
      verifyState={gstinHook.state}
    />
  );
}
```

### 2. Complete Form with GSTIN Verification

```tsx
import { useState } from 'react';
import { useGSTINVerify } from '@/hooks/useGSTINVerify';
import { GSTINInput } from '@/components/suppliers/GSTINInput';
import { GSTINCaptchaModal } from '@/components/suppliers/GSTINCaptchaModal';

function SupplierForm() {
  const [formData, setFormData] = useState({
    gstin: '',
    name: '',
    address: '',
    state: '',
    phone: '',
    email: ''
  });

  // Auto-fill callback
  const handleVerifySuccess = (data) => {
    setFormData(prev => ({
      ...prev,
      name: data.legalName || prev.name,
      address: data.address || prev.address,
      state: data.stateJurisdiction || prev.state
    }));
  };

  const gstinHook = useGSTINVerify(handleVerifySuccess);

  return (
    <form>
      <GSTINInput
        value={formData.gstin}
        onChange={(value) => setFormData({ ...formData, gstin: value })}
        onVerifyClick={gstinHook.startVerification}
        verifyState={gstinHook.state}
      />
      
      <input
        type="text"
        value={formData.name}
        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
        placeholder="Supplier Name"
        className={formData.name ? 'autofilled' : ''}
      />
      
      <input
        type="text"
        value={formData.address}
        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
        placeholder="Address"
        className={formData.address ? 'autofilled' : ''}
      />
      
      {/* Captcha Modal */}
      <GSTINCaptchaModal gstin={formData.gstin} hook={gstinHook} />
    </form>
  );
}
```

### 3. Custom Verification Hook Usage

```tsx
import { useGSTINVerify } from '@/hooks/useGSTINVerify';

function CustomComponent() {
  const gstinHook = useGSTINVerify((data) => {
    console.log('Verification successful!');
    console.log('Legal Name:', data.legalName);
    console.log('Address:', data.address);
    console.log('Status:', data.status);
  });

  // Access hook state
  const {
    state,           // Current state: idle, loading, awaiting, verifying, success, error
    STATES,          // State constants
    captchaData,     // { sessionId, captchaImage }
    captchaInput,    // Current captcha input value
    setCaptchaInput, // Update captcha input
    error,           // Error message if any
    supplierData,    // Verified supplier data
    startVerification, // Start the verification flow
    submitCaptcha,   // Submit captcha for verification
    retry            // Retry after error
  } = gstinHook;

  return (
    <div>
      <button onClick={startVerification}>
        Start Verification
      </button>
      
      {state === STATES.AWAITING_CAPTCHA && (
        <div>
          <img src={`data:image/png;base64,${captchaData.captchaImage}`} />
          <input
            value={captchaInput}
            onChange={(e) => setCaptchaInput(e.target.value)}
          />
          <button onClick={() => submitCaptcha('27AABCU9603R1ZX')}>
            Verify
          </button>
        </div>
      )}
      
      {state === STATES.ERROR && (
        <div>
          <p>{error}</p>
          <button onClick={retry}>Try Again</button>
        </div>
      )}
      
      {state === STATES.SUCCESS && (
        <div>
          <p>✓ Verified: {supplierData.legalName}</p>
        </div>
      )}
    </div>
  );
}
```

### 4. Client-side GSTIN Validation

```tsx
// Standalone validation function
const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function validateGSTIN(gstin: string): boolean {
  if (!gstin || gstin.length !== 15) return false;
  
  // Format check
  const re = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
  if (!re.test(gstin)) return false;
  
  // Checksum validation
  let factor = 2, sum = 0;
  for (let i = 13; i >= 0; i--) {
    let addend = factor * CHARS.indexOf(gstin[i]);
    factor = factor === 2 ? 1 : 2;
    sum += Math.floor(addend / 36) + (addend % 36);
  }
  const checksum = CHARS[(36 - (sum % 36)) % 36];
  
  return checksum === gstin[14];
}

// Usage
const isValid = validateGSTIN('27AABCU9603R1ZX'); // true
const isInvalid = validateGSTIN('27AABCU9603R1ZZ'); // false
```

---

## Backend API Examples

### 1. Fetch Captcha

```javascript
// Using axios
const axios = require('axios');

async function fetchCaptcha(token) {
  try {
    const response = await axios.get('http://localhost:8000/api/v1/gstin/captcha', {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    console.log('Session ID:', response.data.data.sessionId);
    console.log('Captcha Image:', response.data.data.captchaImage);
    
    return response.data.data;
  } catch (error) {
    console.error('Error fetching captcha:', error.response?.data);
  }
}
```

### 2. Verify GSTIN

```javascript
// Using axios
async function verifyGSTIN(token, gstin, sessionId, captcha) {
  try {
    const response = await axios.post(
      'http://localhost:8000/api/v1/gstin/verify',
      {
        gstin: gstin,
        sessionId: sessionId,
        captcha: captcha
      },
      {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );
    
    console.log('Verification successful!');
    console.log('Legal Name:', response.data.data.legalName);
    console.log('Address:', response.data.data.address);
    console.log('Status:', response.data.data.status);
    
    return response.data.data;
  } catch (error) {
    console.error('Verification error:', error.response?.data);
    throw error;
  }
}
```

### 3. Complete Flow

```javascript
async function completeVerificationFlow(token, gstin) {
  try {
    // Step 1: Fetch captcha
    console.log('Fetching captcha...');
    const captchaData = await fetchCaptcha(token);
    
    // Step 2: Display captcha to user (in real app, this would be in UI)
    console.log('Display captcha image to user');
    console.log('Base64 image:', captchaData.captchaImage.substring(0, 50) + '...');
    
    // Step 3: Get captcha input from user
    const captchaInput = 'ABC123'; // In real app, get from user input
    
    // Step 4: Verify GSTIN
    console.log('Verifying GSTIN...');
    const supplierData = await verifyGSTIN(
      token,
      gstin,
      captchaData.sessionId,
      captchaInput
    );
    
    // Step 5: Use the data
    console.log('Supplier verified successfully!');
    return supplierData;
    
  } catch (error) {
    console.error('Verification flow failed:', error);
    throw error;
  }
}

// Usage
completeVerificationFlow('your-jwt-token', '27AABCU9603R1ZX');
```

### 4. Custom Backend Service

```javascript
// backend/src/services/myCustomService.js
const { getCaptcha, verifyGSTIN } = require('./gstinService');

async function verifySupplierGSTIN(gstin, captchaAnswer, sessionId) {
  try {
    // Verify GSTIN
    const data = await verifyGSTIN(sessionId, gstin, captchaAnswer);
    
    // Custom processing
    const supplierInfo = {
      gstin: data.gstin,
      name: data.legalName,
      address: data.address,
      isActive: data.status === 'ACT',
      verifiedAt: new Date(),
      verificationSource: 'GST_PORTAL'
    };
    
    return supplierInfo;
  } catch (error) {
    console.error('GSTIN verification failed:', error.message);
    throw error;
  }
}

module.exports = { verifySupplierGSTIN };
```

---

## Testing Examples

### 1. Unit Test - GSTIN Validation

```javascript
// backend/tests/unit/gstinValidator.test.js
const { validateGSTIN } = require('../../src/middlewares/gstinValidator');

describe('GSTIN Validator', () => {
  test('should validate correct GSTIN', () => {
    expect(validateGSTIN('27AABCU9603R1ZX')).toBe(true);
  });
  
  test('should reject invalid checksum', () => {
    expect(validateGSTIN('27AABCU9603R1ZZ')).toBe(false);
  });
  
  test('should reject invalid format', () => {
    expect(validateGSTIN('INVALID')).toBe(false);
  });
  
  test('should reject empty string', () => {
    expect(validateGSTIN('')).toBe(false);
  });
  
  test('should reject null', () => {
    expect(validateGSTIN(null)).toBe(false);
  });
});
```

### 2. Integration Test - API Endpoints

```javascript
// backend/tests/integration/gstin.test.js
const request = require('supertest');
const app = require('../../src/app');

describe('GSTIN API Endpoints', () => {
  let authToken;
  
  beforeAll(async () => {
    // Get auth token
    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'test@example.com', password: 'password' });
    authToken = response.body.data.token;
  });
  
  test('GET /api/v1/gstin/captcha should return captcha', async () => {
    const response = await request(app)
      .get('/api/v1/gstin/captcha')
      .set('Authorization', `Bearer ${authToken}`);
    
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toHaveProperty('sessionId');
    expect(response.body.data).toHaveProperty('captchaImage');
  });
  
  test('POST /api/v1/gstin/verify should reject invalid GSTIN', async () => {
    const response = await request(app)
      .post('/api/v1/gstin/verify')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        gstin: 'INVALID',
        sessionId: 'test-session',
        captcha: 'ABC123'
      });
    
    expect(response.status).toBe(400);
    expect(response.body.error).toBe('INVALID_GSTIN_FORMAT');
  });
});
```

### 3. Frontend Component Test

```tsx
// components/suppliers/__tests__/GSTINInput.test.tsx
import { render, screen, fireEvent } from '@testing-library/react';
import { GSTINInput } from '../GSTINInput';

describe('GSTINInput Component', () => {
  test('should show error for invalid GSTIN', () => {
    const onChange = jest.fn();
    const onVerifyClick = jest.fn();
    
    render(
      <GSTINInput
        value="INVALID"
        onChange={onChange}
        onVerifyClick={onVerifyClick}
        verifyState="idle"
      />
    );
    
    const input = screen.getByPlaceholderText(/27AABCU9603R1ZX/i);
    fireEvent.blur(input);
    
    expect(screen.getByText(/Invalid GSTIN format/i)).toBeInTheDocument();
  });
  
  test('should show verify button for valid GSTIN', () => {
    const onChange = jest.fn();
    const onVerifyClick = jest.fn();
    
    render(
      <GSTINInput
        value="27AABCU9603R1ZX"
        onChange={onChange}
        onVerifyClick={onVerifyClick}
        verifyState="idle"
      />
    );
    
    expect(screen.getByText(/Verify & Auto-fill/i)).toBeInTheDocument();
  });
});
```

---

## Integration Examples

### 1. Integrate with Existing Supplier Service

```javascript
// backend/src/services/suppliers/supplierService.js

const { verifyGSTIN } = require('../gstinService');

async function createSupplierWithVerification(supplierData, verificationData) {
  // If verification data provided, use it
  if (verificationData) {
    supplierData.name = verificationData.legalName;
    supplierData.addressLine1 = verificationData.address;
    supplierData.gstVerified = true;
    supplierData.gstVerifiedAt = new Date();
    supplierData.gstStatus = verificationData.status;
  }
  
  // Create supplier in database
  const supplier = await prisma.supplier.create({
    data: supplierData
  });
  
  return supplier;
}

module.exports = { createSupplierWithVerification };
```

### 2. Add to Onboarding Flow

```tsx
// app/onboarding/step-pharmacy-details/page.tsx

import { useState } from 'react';
import { useGSTINVerify } from '@/hooks/useGSTINVerify';
import { GSTINInput } from '@/components/suppliers/GSTINInput';
import { GSTINCaptchaModal } from '@/components/suppliers/GSTINCaptchaModal';

export default function PharmacyDetailsStep() {
  const [pharmacyData, setPharmacyData] = useState({
    gstin: '',
    name: '',
    address: ''
  });
  
  const handleVerifySuccess = (data) => {
    setPharmacyData(prev => ({
      ...prev,
      name: data.legalName,
      address: data.address
    }));
  };
  
  const gstinHook = useGSTINVerify(handleVerifySuccess);
  
  return (
    <div>
      <h2>Pharmacy Details</h2>
      
      <GSTINInput
        value={pharmacyData.gstin}
        onChange={(value) => setPharmacyData({ ...pharmacyData, gstin: value })}
        onVerifyClick={gstinHook.startVerification}
        verifyState={gstinHook.state}
      />
      
      <input
        value={pharmacyData.name}
        onChange={(e) => setPharmacyData({ ...pharmacyData, name: e.target.value })}
        placeholder="Pharmacy Name"
      />
      
      <GSTINCaptchaModal gstin={pharmacyData.gstin} hook={gstinHook} />
    </div>
  );
}
```

### 3. Add Verification Badge to Supplier List

```tsx
// components/suppliers/SupplierCard.tsx

import { FiCheckCircle, FiAlertCircle } from 'react-icons/fi';

function SupplierCard({ supplier }) {
  return (
    <div className="supplier-card">
      <h3>{supplier.name}</h3>
      <p>{supplier.gstin}</p>
      
      {supplier.gstVerified ? (
        <div className="flex items-center gap-2 text-green-600">
          <FiCheckCircle />
          <span>GSTIN Verified</span>
          <span className="text-xs text-gray-500">
            {new Date(supplier.gstVerifiedAt).toLocaleDateString()}
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-yellow-600">
          <FiAlertCircle />
          <span>Not Verified</span>
        </div>
      )}
    </div>
  );
}
```

---

## Error Handling Examples

### 1. Comprehensive Error Handling

```tsx
import { useGSTINVerify } from '@/hooks/useGSTINVerify';
import toast from 'react-hot-toast';

function MyComponent() {
  const handleVerifySuccess = (data) => {
    toast.success(`Verified: ${data.legalName}`);
  };
  
  const gstinHook = useGSTINVerify(handleVerifySuccess);
  
  const handleVerify = async () => {
    try {
      await gstinHook.startVerification();
    } catch (error) {
      if (error.response?.data?.error === 'PORTAL_UNAVAILABLE') {
        toast.error('GST portal is down. You can still save manually.');
      } else {
        toast.error('Failed to fetch captcha. Please try again.');
      }
    }
  };
  
  return (
    <div>
      <button onClick={handleVerify}>Verify GSTIN</button>
      
      {gstinHook.state === gstinHook.STATES.ERROR && (
        <div className="error-banner">
          <p>{gstinHook.error}</p>
          <button onClick={gstinHook.retry}>Retry</button>
        </div>
      )}
    </div>
  );
}
```

### 2. Fallback UI for Portal Downtime

```tsx
function SupplierFormWithFallback() {
  const [portalAvailable, setPortalAvailable] = useState(true);
  const gstinHook = useGSTINVerify();
  
  useEffect(() => {
    if (gstinHook.error?.includes('PORTAL_UNAVAILABLE')) {
      setPortalAvailable(false);
    }
  }, [gstinHook.error]);
  
  return (
    <div>
      {!portalAvailable && (
        <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-lg mb-4">
          <p className="text-yellow-800">
            ⚠️ GST portal is currently unavailable. You can still add suppliers manually.
            Verification can be done later.
          </p>
        </div>
      )}
      
      <GSTINInput
        value={formData.gstin}
        onChange={handleChange}
        onVerifyClick={gstinHook.startVerification}
        verifyState={gstinHook.state}
      />
      
      {/* Rest of form */}
    </div>
  );
}
```

### 3. Retry Logic with Exponential Backoff

```typescript
async function verifyWithRetry(
  gstin: string,
  maxRetries: number = 3
): Promise<any> {
  let lastError;
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      const captchaData = await apiClient.get('/gstin/captcha');
      // ... rest of verification logic
      return result;
    } catch (error: any) {
      lastError = error;
      
      if (error.response?.data?.error === 'PORTAL_UNAVAILABLE') {
        const delay = Math.pow(2, i) * 1000; // Exponential backoff
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      
      throw error; // Don't retry for other errors
    }
  }
  
  throw lastError;
}
```

---

## Advanced Examples

### 1. Bulk GSTIN Verification

```typescript
async function verifyMultipleGSTINs(gstins: string[]) {
  const results = [];
  
  for (const gstin of gstins) {
    try {
      // Fetch captcha
      const captchaData = await apiClient.get('/gstin/captcha');
      
      // In real implementation, you'd need to solve captcha for each
      // This is just a structure example
      const captchaAnswer = await solveCaptcha(captchaData.captchaImage);
      
      // Verify
      const result = await apiClient.post('/gstin/verify', {
        gstin,
        sessionId: captchaData.data.sessionId,
        captcha: captchaAnswer
      });
      
      results.push({
        gstin,
        success: true,
        data: result.data.data
      });
      
      // Rate limiting: wait between requests
      await new Promise(resolve => setTimeout(resolve, 2000));
      
    } catch (error) {
      results.push({
        gstin,
        success: false,
        error: error.message
      });
    }
  }
  
  return results;
}
```

### 2. Scheduled Re-verification

```javascript
// backend/src/jobs/gstinReVerification.js

const cron = require('node-cron');
const prisma = require('../db/prisma');

// Run every month
cron.schedule('0 0 1 * *', async () => {
  console.log('Starting monthly GSTIN re-verification...');
  
  // Get suppliers verified more than 30 days ago
  const suppliers = await prisma.supplier.findMany({
    where: {
      gstVerified: true,
      gstVerifiedAt: {
        lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      }
    }
  });
  
  console.log(`Found ${suppliers.length} suppliers to re-verify`);
  
  // Flag for manual re-verification
  for (const supplier of suppliers) {
    await prisma.supplier.update({
      where: { id: supplier.id },
      data: { needsReVerification: true }
    });
  }
  
  console.log('Re-verification flagging complete');
});
```

---

**Note:** These examples are for reference. Adapt them to your specific use case and requirements.
