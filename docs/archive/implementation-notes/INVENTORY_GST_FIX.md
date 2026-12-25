# Inventory GST Rate Display Fix

## Problem
GST rates were being displayed incorrectly on the inventory stock page (`/inventory/stock`). The values were showing as Decimal objects instead of numbers.

## Root Cause
In the Prisma schema, `gstRate` is defined as a `Decimal` type:

```prisma
model Drug {
  gstRate  Decimal  @default(0) @db.Decimal(5, 2)
}
```

When Prisma returns data, Decimal fields are returned as Decimal objects, not plain JavaScript numbers. These objects don't serialize properly to JSON for the frontend, causing display issues.

## Solution
Added explicit conversion of `gstRate` from Decimal to Number in the `inventoryService.getDrugs()` function:

```javascript
// Before (BUGGY):
return {
  ...d,
  totalStock,
  batches: d.inventory || [],
  batchCount: d.inventory ? d.inventory.length : 0
};

// After (FIXED):
return {
  ...d,
  gstRate: d.gstRate ? Number(d.gstRate) : 0,  // Convert Decimal to Number
  totalStock,
  batches: d.inventory || [],
  batchCount: d.inventory ? d.inventory.length : 0
};
```

## Impact
- ✅ GST rates now display correctly as numbers (e.g., "12%" instead of "[object Decimal]")
- ✅ Applies to both paginated and non-paginated drug queries
- ✅ Consistent GST display across inventory pages
- ✅ Proper JSON serialization for frontend

## Files Changed
- `backend/src/services/inventory/inventoryService.js` - Added Decimal to Number conversion for gstRate

## Testing
1. Navigate to `/inventory/stock`
2. Verify GST column shows correct percentages (e.g., "0%", "5%", "12%", "18%")
3. Check that values are numbers, not objects
4. Verify filtering and sorting by GST rate works correctly
