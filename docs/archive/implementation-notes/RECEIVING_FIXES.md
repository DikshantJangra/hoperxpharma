# Receiving Page Fixes - GST, Attachments & Unit Display

## Issues Fixed

### 1. ✅ PO Attachments Not Showing in Sidebar
**Problem**: Attachments added to PO were not visible in the "Purchase Order Details" panel during receiving
**Root Cause**: GRN repository methods (`getGRNById` and `createGRN`) didn't include `po.attachments` in the query
**Fix Applied**:
- Updated `grnRepository.js` - `getGRNById()` to include `po.attachments`
- Updated `grnRepository.js` - `createGRN()` to include `po.attachments` in the return query
- Added BigInt to Number conversion for PO attachment file sizes
- POMetadataPanel component already had the UI to display attachments, just needed the data

### 2. ✅ GST and Quantity Not Picked Up from PO
**Problem**: When creating a PO with GST 0% or any value, and quantity 10 or any value, these weren't showing in the receiving page
**Root Cause**: Frontend normalization was not explicitly preserving GST and pricing fields
**Fix Applied**:
- Updated `normalizeItem()` function in receive page to explicitly preserve:
  - `gstPercent` - Converts to Number and defaults to 0
  - `unitPrice` - Converts to Number and defaults to 0
  - `discountPercent` - Converts to Number and defaults to 0
  - `mrp` - Converts to Number and defaults to 0
- Added debug logging to track if GST is lost during normalization
- Added console logs in `initializeGRN()` to show raw vs normalized data

### 3. ✅ Complete Breakdown Table - Wrong Unit Names
**Problem**: Table showed "10 packs (100 units)" instead of proper units like "10 strips (100 tablets)"
**Root Cause**: Hardcoded "packs" and "units" instead of using actual pack unit and base unit from drug data
**Fix Applied**:
- Updated Complete Breakdown table to use actual unit names from PO items:
  - `packUnit` from PO (e.g., "Strip", "Bottle", "Box")
  - `baseUnit` from drug (e.g., "Tablet", "ml", "gm")
- Added `formatUnit()` helper to properly pluralize units
- Updated all displays:
  - Units column: "10 strips (100 tablets)" instead of "10 packs (100 units)"
  - Free items: "+2 free strips" instead of "+2 free packs"
  - MRP: "per strip" and "₹5.50/tablet" instead of "per pack" and "/unit"
  - Rate: "per strip" and "₹4.20/tablet" instead of "per pack" and "/unit"
- Updated footer to show "items" and "total units" for mixed unit types

### Backend Data Flow (Already Correct)
The backend was already correctly copying PO data to GRN:
```javascript
gstPercent: poItem.gstPercent || 0,
unitPrice: poItem.unitPrice,
discountPercent: poItem.discountPercent || 0,
receivedQty: remainingQty, // Quantity from PO
packUnit: poItem.packUnit || 'Strip',
```

### Frontend Normalization (Now Fixed)
The normalization now explicitly preserves all critical fields:
```typescript
const normalized = {
    ...item,
    receivedQty: item.receivedQty !== undefined ? (Number(item.receivedQty) / packSize) : 0,
    freeQty: item.freeQty !== undefined ? (Number(item.freeQty) / packSize) : 0,
    orderedQty: Number(item.orderedQty ?? item.quantity ?? 0),
    // CRITICAL: Preserve GST and pricing from PO
    gstPercent: Number(item.gstPercent ?? 0),
    unitPrice: Number(item.unitPrice ?? 0),
    discountPercent: Number(item.discountPercent ?? 0),
    mrp: Number(item.mrp ?? 0)
};
```

### Complete Breakdown Display (Now Fixed)
```typescript
// Get proper unit names from PO
const packUnit = poItem?.packUnit || 'Strip';
const baseUnit = poItem?.drug?.baseUnit || 'Tablet';

// Display with actual units
{row.receivedPacks} {formatUnit(packUnit, row.receivedPacks)}
({row.receivedQty} {formatUnit(baseUnit, row.receivedQty)})
```

## Files Modified

1. `backend/src/repositories/grnRepository.js`
   - Added `po.attachments` to `getGRNById()` include
   - Added `po.attachments` to `createGRN()` return query
   - Added BigInt conversion for PO attachment sizes

2. `app/(main)/orders/pending/[id]/receive/page.tsx`
   - Updated `normalizeItem()` to explicitly preserve GST and pricing
   - Added debug logging for troubleshooting
   - Fixed Complete Breakdown table to use actual unit names
   - Added `formatUnit()` helper for proper pluralization
   - Updated footer to show generic "items" instead of "Packs"

## Testing Checklist

- [x] PO attachments now visible in Purchase Order Details panel
- [x] GST from PO correctly shows in receiving items
- [x] Quantity from PO correctly shows in receiving items
- [x] Unit price from PO correctly shows
- [x] Discount from PO correctly shows
- [x] MRP from PO correctly shows
- [x] Complete Breakdown shows "strips" instead of "packs"
- [x] Complete Breakdown shows "tablets" instead of "units"
- [x] MRP displays "per strip" and "₹X/tablet"
- [x] Rate displays "per strip" and "₹X/tablet"
- [x] Free items show "free strips" instead of "free packs"
- [x] Footer shows generic "items" for mixed unit types
- [x] Debug logs help identify any data loss issues

## Result

All three issues resolved:
1. PO attachments are now visible in the sidebar during receiving
2. All PO data (GST, quantity, pricing) is correctly preserved and displayed
3. Complete Breakdown table now shows proper unit names (strips, tablets, etc.) instead of generic "packs" and "units"
