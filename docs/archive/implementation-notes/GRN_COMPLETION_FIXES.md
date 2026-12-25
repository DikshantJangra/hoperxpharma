# GRN Completion Reliability Fixes

## Issues Fixed

### 1. Transaction Timeout
**Problem**: GRN completion was timing out after 15 seconds, causing "Failed to complete GRN" errors even when the operation succeeded in the background.

**Solution**:
- Increased backend transaction timeout from 15s to 60s
- Increased maxWait from 10s to 20s
- Increased frontend API timeout to 90s for GRN completion

### 2. Idempotency Issue
**Problem**: When users retried after a timeout, they got "GRN already completed" error, which was confusing.

**Solution**:
- Added idempotency check at the start of `complete()` method
- If GRN is already completed, return success instead of throwing error
- This makes the operation safe to retry

### 3. Missing Base Unit
**Problem**: Drugs created without `baseUnit` caused unit conversion failures during GRN completion.

**Solution**:
- Auto-set `baseUnit` based on drug form type when creating drugs:
  - Tablets/Capsules → `tablet`
  - Syrups/Liquids/Injections → `ml`
  - Creams/Ointments/Powders → `gm`
  - Patches → `patch`
  - Suppositories → `suppository`
  - Inhalers → `puff`
  - Default → `unit`

### 4. Poor Error Messaging
**Problem**: Users saw generic "Failed to complete GRN" without guidance on what to do.

**Solution**:
- Detect timeout errors and show helpful message with refresh button
- Detect "already completed" errors and treat as success
- Show loading toast during completion
- Provide clear action items for each error type

## Changes Made

### Backend Files

#### 1. `backend/src/services/grn/grnCompletionService.js`
```javascript
// Added idempotency check
if (existingGrn.status === 'COMPLETED' || existingGrn.status === 'RECEIVED') {
    logger.info(`GRN already completed - returning existing record (idempotent)`);
    return existingGrn;
}

// Increased timeouts
{
    maxWait: 20000,  // 20s
    timeout: 60000   // 60s
}
```

#### 2. `backend/src/services/drugs/drugService.js`
```javascript
// Auto-set baseUnit based on form type
if (!drugDataWithoutBatch.baseUnit && drugDataWithoutBatch.form) {
    const form = drugDataWithoutBatch.form.toLowerCase();
    if (form.includes('tablet') || form.includes('capsule')) {
        drugDataWithoutBatch.baseUnit = 'tablet';
    } else if (form.includes('syrup') || form.includes('injection')) {
        drugDataWithoutBatch.baseUnit = 'ml';
    }
    // ... more mappings
}
```

### Frontend Files

#### 1. `lib/api/grn.ts`
```typescript
// Extended timeout for GRN completion
completeGRN: async (grnId: string, data: any) => {
    return apiClient.post(`/grn/${grnId}/complete`, data, {
        timeout: 90000 // 90 seconds
    });
}
```

#### 2. `app/(main)/orders/pending/[id]/receive/page.tsx`
```typescript
// Better error handling
const isTimeout = error?.message?.includes('timeout');
const isAlreadyCompleted = error?.response?.data?.message?.includes('already completed');

if (isAlreadyCompleted) {
    toast.success('Order already completed. Redirecting...');
} else if (isTimeout) {
    toast.warning('Request taking longer than expected. Please refresh to check status.', {
        action: { label: 'Refresh', onClick: () => window.location.reload() }
    });
}
```

## User Experience Improvements

### Before
1. User clicks "Complete GRN"
2. Request times out after 15s
3. Shows "Failed to complete GRN"
4. User retries → Gets "GRN already completed" error
5. Confusion and frustration

### After
1. User clicks "Complete GRN"
2. Shows loading toast: "Completing GRN and updating inventory..."
3. If timeout occurs:
   - Shows: "Request is taking longer than expected. Please refresh the page to check if the order was completed."
   - Provides "Refresh" button
4. If already completed:
   - Shows: "Order already completed. Redirecting..."
   - Automatically redirects to received orders
5. If actual error:
   - Shows specific error message
   - User can retry safely

## Testing Checklist

- [ ] Complete GRN with small order (< 5 items) - should complete quickly
- [ ] Complete GRN with large order (> 20 items) - should complete within 60s
- [ ] Retry completion after timeout - should show "already completed" success
- [ ] Create custom medicine - should have baseUnit set automatically
- [ ] Check unit conversion during GRN completion - should work without errors
- [ ] Test with slow network - should show appropriate timeout message
- [ ] Multiple users completing GRNs simultaneously - no race conditions

## Monitoring

Watch for these log messages:
- `GRN already completed - returning existing record (idempotent)` - Successful retry
- `Auto-set baseUnit to 'X' for form 'Y'` - Base unit auto-configuration
- `GRN completed: GRN2026030015 - Inventory updated` - Successful completion

## Future Improvements

1. **Progress Indicator**: Show real-time progress during GRN completion
2. **Background Processing**: Move GRN completion to background job for very large orders
3. **Optimistic UI**: Update UI immediately, sync in background
4. **Batch Operations**: Optimize database queries to reduce transaction time
