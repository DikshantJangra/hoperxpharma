# Add Stock - Batch Update Feature

## Summary
Added ability to select and update existing batches in the Add Stock view, allowing users to add quantity to existing batches instead of always creating new ones.

## Changes Made

### AddStockView.tsx
1. **Mode Toggle**: Added "Create New Batch" vs "Update Existing Batch" toggle buttons
2. **Batch Selection**: Dropdown to select from existing batches (shows batch number, current quantity, expiry, MRP)
3. **Smart Pre-fill**: When updating, all fields are pre-filled with selected batch data
4. **Quantity Logic**: 
   - Create mode: Enter initial quantity
   - Update mode: Enter additional quantity to add (shows current quantity as hint)
5. **Dynamic Submit**: 
   - Create mode: Calls `createBatch` API
   - Update mode: Calls `updateBatch` API with new total quantity
6. **UI Updates**:
   - Header changes based on mode
   - Button text changes ("Create Batch" vs "Update Batch")
   - Batch number field becomes read-only in update mode
   - Quantity field label changes to "Additional Quantity" in update mode

## Features
- Toggle between creating new batch or updating existing one
- Dropdown shows all existing batches with key info (batch#, qty, expiry, MRP)
- Auto pre-fills all fields when batch is selected
- Calculates new total quantity (current + additional)
- Disables update mode if no batches exist
- Console logging for debugging (🟣 prefix)
- Proper validation for both modes

## User Flow
1. Open Add Stock view
2. Choose "Create New Batch" or "Update Existing Batch"
3. If updating:
   - Select batch from dropdown
   - All fields pre-fill with batch data
   - Enter additional quantity to add
   - Submit to update batch
4. If creating:
   - Enter all new batch details
   - Submit to create new batch

## Files Modified
- `components/inventory/AddStockView.tsx`

## API Methods Used
- `inventoryApi.getBatches()` - Fetch existing batches
- `inventoryApi.createBatch()` - Create new batch
- `inventoryApi.updateBatch()` - Update existing batch
- `inventoryApi.updateDrug()` - Update drug GST rate
