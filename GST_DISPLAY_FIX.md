# GST Display Fix - Stock Page vs Order Details

## Problem
The GST percentage shown on the stock page (`/inventory/stock`) was incorrect and didn't match the GST shown in the order details page (`/orders/[id]`) for received items.

### Root Cause
1. **Stock page** was displaying `Drug.gstRate` from the drug master table - a static value that may be outdated
2. **Order details page** was displaying `GRNItem.gstPercent` from the actual received items - the correct GST used during receiving
3. **Inventory batches** did NOT store GST information when created from GRN completion
4. When items were received with a specific GST rate (0%, 5%, 18%, etc.), this information was lost after GRN completion

## Solution

### 1. Added `gstPercent` field to InventoryBatch model
```prisma
model InventoryBatch {
  // ... existing fields
  gstPercent  Decimal?  @db.Decimal(5, 2)
  // ... rest of fields
}
```

### 2. Updated GRN Completion Service
Modified `backend/src/services/grn/grnCompletionService.js` to store GST when creating inventory batches:
- Added `gstPercent: item.gstPercent` to both `create` and `update` operations in the batch upsert

### 3. Updated Inventory Service
Modified `backend/src/services/inventory/inventoryService.js` to calculate GST from actual inventory batches:
- Changed `getDrugs()` method to use the most recent batch's `gstPercent` instead of `Drug.gstRate`
- Falls back to drug master's `gstRate` only if no batches have GST data
- Logic: Find the most recent batch with GST data and use that value

## Files Changed
1. `backend/prisma/schema.prisma` - Added gstPercent field to InventoryBatch
2. `backend/src/services/grn/grnCompletionService.js` - Store GST when creating batches
3. `backend/src/services/inventory/inventoryService.js` - Calculate GST from batches

## Database Migration
Applied using `npx prisma db push` to add the new column to existing InventoryBatch table.

## Result
- Stock page now shows the ACTUAL GST rate from received items
- GST displayed matches what was used during PO receiving
- Historical accuracy: Each batch retains its own GST rate
- Future-proof: Different batches of the same drug can have different GST rates
