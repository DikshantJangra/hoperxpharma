# GRN Pack Fields Fixed Implementation

## Summary
Made pack fields (Packaging Unit and Pack Size) fixed/non-editable in the GRN receiving page, matching the behavior in the order table.

## Changes Made

### 1. Main Receiving Section (ReceivingCard.tsx)
**Location**: Lines 920-930

**Before**:
- Editable select dropdown for "Packaging Unit" (Box, Strip, Tablet, Capsule, Bottle, Unit)
- Editable number input for "Pack Size"
- Separate fields taking up 6 columns (col-span-4 + col-span-2)

**After**:
- Single fixed display showing "Strip of 10" format
- Gray background (bg-gray-50) to indicate non-editable
- Shows total base units below: "100 tablets total"
- Takes up 6 columns (col-span-6)

### 2. Split Batch Section (ReceivingCard.tsx)
**Location**: Lines 645-675

**Before**:
- Editable select dropdown for "Unit"
- Editable number input for "Pack Size"
- Two separate fields in grid

**After**:
- Single fixed display showing "Strip of 10" format
- Gray background (bg-slate-50) to indicate non-editable
- Shows total base units below: "100 tablets total"
- Spans full width (col-span-2)

## Rationale

Pack information (unit type and size) should be fixed at the time of:
1. Adding medicine to master catalogue
2. Creating purchase order

When receiving goods (GRN), the pack should NOT be changeable because:
- It was already agreed upon in the PO
- Changing it would cause inventory calculation mismatches
- It's a property of the medicine, not the receiving process

## User Experience

Users will now see:
- Clear, read-only pack information in natural format ("Strip of 10")
- Intelligent base unit display (tablets, ml, gm) based on pack type
- Total base units calculated automatically
- Consistent behavior between PO creation and GRN receiving

## Related Files
- `components/grn/ReceivingCard.tsx` - Main receiving card component
- `components/orders/LineItemRow.tsx` - Reference implementation for fixed pack display

## Testing Checklist
- [ ] Pack displays correctly in single-batch receiving
- [ ] Pack displays correctly in multi-batch split receiving
- [ ] Total base units calculate correctly
- [ ] Pack values match what was set in the PO
- [ ] No ability to edit pack unit or pack size
- [ ] Quantity and Free Qty fields still editable
