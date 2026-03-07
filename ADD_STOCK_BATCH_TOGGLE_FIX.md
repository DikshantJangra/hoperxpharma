# Add Stock - Batch Toggle Fix

## Issue
The Add Stock view was always showing "No existing batches available. Create a new batch first." even when batches existed for the medicine. This was confusing and made the UI cluttered.

## Root Cause
1. The `getBatches` API response format was not being handled correctly
2. The response structure could be `response.data.batches`, `response.batches`, or `response.data`
3. The mode toggle was always visible even when no batches existed

## Solution

### 1. Fixed Batch Fetching
Updated the batch fetching logic to handle all possible response formats:
```typescript
const batches = response?.data?.batches || response?.batches || response?.data || [];
```

### 2. Added Comprehensive Logging
Added console logs to debug the batch fetching:
- 🟣 Fetching batches for drugId
- 🟣 Drug response
- 🟣 Batches response
- 🟣 Extracted batches (count and data)
- 🟣 No batches found (when empty)

### 3. Made Mode Toggle Conditional
The "Action Type" toggle (Create New Batch vs Update Existing Batch) now only shows when batches exist:
```typescript
{existingBatches.length > 0 && (
    <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
        {/* Mode toggle buttons */}
    </div>
)}
```

### 4. Removed Confusing Warning
Removed the "No existing batches available" warning message that was always showing.

## User Experience

### Before
- Always showed mode toggle with "Update Existing Batch" button disabled
- Always showed warning: "No existing batches available. Create a new batch first."
- Confusing and cluttered UI

### After
- **No batches**: Clean UI with just the form to create a new batch
- **Has batches**: Shows mode toggle to choose between creating new or updating existing
- Smooth, intuitive experience

## UI States

### State 1: No Batches Exist
```
┌─────────────────────────────────────────┐
│ Add New Batch                           │
│ Medicine Name                           │
├─────────────────────────────────────────┤
│ [Batch form fields...]                  │
└─────────────────────────────────────────┘
```

### State 2: Batches Exist
```
┌─────────────────────────────────────────┐
│ Add New Batch / Update Existing Batch  │
│ Medicine Name                           │
├─────────────────────────────────────────┤
│ Action Type                             │
│ [Create New] [Update Existing]          │
│                                         │
│ [Batch form fields...]                  │
└─────────────────────────────────────────┘
```

## Console Logging
All batch fetching operations now log:
- Request parameters (drugId)
- API responses (full response object)
- Extracted batch count and data
- Success or failure states

## Files Modified
- `components/inventory/AddStockView.tsx`

## Testing
1. Open Add Stock for a medicine with NO batches
   - Should show clean form without mode toggle
   - Should not show any warning messages

2. Open Add Stock for a medicine WITH batches
   - Should show mode toggle
   - Should be able to switch between Create and Update modes
   - Should see batch dropdown in Update mode

3. Check console logs
   - Should see batch fetching logs
   - Should see correct batch count
