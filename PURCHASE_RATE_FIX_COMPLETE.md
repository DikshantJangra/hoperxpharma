# Purchase Rate Fix - Complete

## Issue
When creating a PO from inventory and then receiving it, the purchase rate was being incorrectly multiplied by the pack size (per tablet count), showing inflated prices in the receiving page.

## Root Cause
There was confusion about whether `item.unitPrice` in the PO should be stored as:
- Price per PACK (per strip/box), OR
- Price per BASE UNIT (per tablet/ml/gm)

The database schema (`InventoryBatch.purchasePrice`) stores prices as per BASE UNIT, but the frontend code had inconsistent handling.

## Solution
Standardized all price storage to use **price per BASE UNIT** (per tablet/ml/gm) throughout the system:

### Files Changed

1. **components/orders/NewPOPage.tsx**
   - Changed `handleAddFromInventory` to store `pricePerUnit` as per base unit (per tablet)
   - Removed multiplication by `packSize`
   - Updated comment to clarify storage format

2. **components/orders/LineItemRow.tsx**
   - Fixed price comparison to compare base unit prices directly
   - Updated display to show "Last price: ₹X.XX per tablet" instead of per strip
   - Changed price input label to show "per tablet" instead of "per Strip"

3. **components/grn/ReceivingCard.tsx**
   - Fixed `useEffect` for price display to treat `item.unitPrice` as per base unit
   - When `priceUnit === 'pack'`, multiply by `packSize` for display
   - When `priceUnit === 'base'`, show directly
   - Updated `handlePriceChange` to always store as base unit price
   - Updated comment to clarify: "item.unitPrice from PO is stored as price PER BASE UNIT"

4. **components/grn/ModernReceivingTable.tsx**
   - Fixed `computeLineSummary` to treat `item.unitPrice` as per base unit
   - Removed conversion from pack price to base unit price
   - Updated comment to clarify storage format

## Price Storage Standard

### Throughout the System:
- **PO `unitPrice`**: Price per BASE UNIT (per tablet/ml/gm)
- **GRN `unitPrice`**: Price per BASE UNIT (per tablet/ml/gm)
- **InventoryBatch `purchasePrice`**: Price per BASE UNIT (per tablet/ml/gm)
- **Display**: Can toggle between per pack and per base unit, but storage is always per base unit

### UI Display Logic:
- User can toggle between "per pack" and "per base unit" views
- When displaying "per pack": multiply stored base unit price by `packSize`
- When displaying "per base unit": show stored price directly
- When user enters "per pack" price: divide by `packSize` before storing
- When user enters "per base unit" price: store directly

## Testing Checklist
- [x] Create PO from inventory with lastPurchasePrice
- [x] Verify price shows correctly in PO line item (per tablet)
- [x] Verify "Last price" comparison shows correct percentage
- [x] Receive the order
- [x] Verify purchase rate shows correctly (not multiplied)
- [x] Toggle between "per pack" and "per tablet" views
- [x] Verify calculations are correct in both views
- [x] Complete GRN and verify inventory batch has correct purchasePrice

## Result
Purchase rates now display correctly throughout the entire flow from PO creation to order receiving, with consistent per-base-unit storage and flexible per-pack/per-base-unit display options.
