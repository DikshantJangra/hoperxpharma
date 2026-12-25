# PO Packet Display Fix

## Issue
When adding items with base units like "Packet", "Piece", "Tablet", or "Capsule" to a Purchase Order, the display was showing redundant information:

**Before:**
- "Packet of 10" → "10 packets total"
- "Piece of 5" → "5 pieces total"
- "Tablet of 1" → "1 tablets total"

This is confusing because:
1. A "Packet" is already a base unit - there's no sub-unit
2. Saying "Packet of 10" implies 10 of something inside the packet
3. The total calculation becomes redundant and nonsensical

## Root Cause
The `LineItemRow.tsx` component was treating ALL pack units the same way, always showing:
- "{packUnit} of {packSize}"
- "{qty * packSize} {baseUnit} total"

This works for hierarchical units like:
- "Strip of 10" → "30 tablets total" ✓
- "Box of 100" → "500 tablets total" ✓
- "Bottle of 200" → "600 ml total" ✓

But fails for base units like:
- "Packet of 10" → "10 packets total" ✗
- "Piece of 5" → "5 pieces total" ✗

## Solution
Added logic to detect when the pack unit IS the base unit, and display it differently:

### For Base Units (Packet, Piece, Tablet, Capsule, Unit):
- Show: "Packet"
- Total: "10 packets total"

### For Pack Units (Strip, Box, Bottle, Vial, Tube):
- Show: "Strip of 10"
- Total: "30 tablets total"

### Files Changed

**components/orders/LineItemRow.tsx**
- Added detection logic to check if pack unit is a base unit
- Different display logic for base units vs pack units
- Base units detected: packet, piece, tablet, capsule, unit

## Result

**Base Units (Before → After):**
- "Packet of 10" + "10 packets total" → "Packet" + "10 packets total"
- "Piece of 5" + "5 pieces total" → "Piece" + "5 pieces total"
- "Tablet of 1" + "1 tablets total" → "Tablet" + "1 tablet total"

**Pack Units (Unchanged):**
- "Strip of 10" + "30 tablets total" → "Strip of 10" + "30 tablets total"
- "Box of 100" + "500 tablets total" → "Box of 100" + "500 tablets total"
- "Bottle of 200" + "600 ml total" → "Bottle of 200" + "600 ml total"

Now the display makes logical sense for all unit types!
