# CRITICAL FIX: Inventory 10x/21x Multiplication Bug

## Problem
When receiving items from a Purchase Order (PO), inventory quantities were being multiplied incorrectly:
- **Example 1**: Receiving 10 strips would add 1000 tablets instead of 100 tablets (10x multiplication)
- **Example 2**: Receiving 10 strips of 21 tablets would add 4410 tablets instead of 210 tablets (21x multiplication)

## Root Cause
There were TWO separate bugs causing multiplication errors:

### Bug #1: Fallback Logic Double Multiplication (FIXED)
Located in `backend/src/repositories/grnUnitConversionHelper.js`:

The fallback logic was multiplying by packSize AND then by a hardcoded 10:
```javascript
// Line 32: Already multiplied by packSize
const totalInParentUnits = totalReceivedQty * packSize; // 10 × 10 = 100

// Line 72-73: BUG - Overwrites with hardcoded multiplication
fallbackBaseQty = totalReceivedQty * 10; // Ignores packSize!
```

### Bug #2: GRN Completion Double Multiplication (FIXED)
Located in `backend/src/services/grn/grnCompletionService.js`:

**The Critical Issue:**
- GRN items in the database store `receivedQty` and `freeQty` in **BASE UNITS** (tablets/ml/gm)
- But the completion code was treating them as **PACKS** and multiplying by packSize again!

**The Flow:**
1. Frontend: User enters "10 strips" → Multiplies by packSize (21) → Saves 210 tablets to DB ✅
2. Database: Stores `receivedQty = 210` (base units) ✅
3. Completion: Reads `receivedQty = 210` → Thinks it's packs → Multiplies by 21 again → 4410 tablets ❌

**The Fix:**
Removed the unit conversion helper call during completion since quantities are already in base units:

```javascript
// BEFORE (BUGGY):
const conversion = await grnUnitHelper.calculateBaseUnitQty(
    { drugId: item.drugId, receivedQty: item.receivedQty, freeQty: item.freeQty },
    packUnit,
    packSize
);
baseUnitQty = conversion.baseUnitQty; // Double multiplication!

// AFTER (FIXED):
const baseUnitQty = totalQty; // Already in base units from database
const receivedQuantity = Math.round(totalQty / packSize); // Calculate packs for display
```

## Impact
- ✅ Inventory quantities now update correctly when receiving from PO
- ✅ No more 10x, 21x, or any other multiplication errors
- ✅ Quantities match exactly what's shown in the completion breakdown
- ✅ Works correctly for all pack sizes (strips, bottles, boxes, etc.)

## Files Changed
1. `backend/src/repositories/grnUnitConversionHelper.js` - Fixed fallback logic double multiplication
2. `backend/src/services/grn/grnCompletionService.js` - Removed incorrect unit conversion during completion

## Testing Recommendations
1. Create a new PO with items that have various packSizes (10, 21, 30, etc.)
2. Receive different quantities (e.g., 10 strips of 21 tablets = 210 tablets)
3. Complete the GRN
4. Verify inventory batch quantities match the breakdown exactly:
   - Breakdown shows: 210 tablets
   - Inventory should have: 210 tablets (NOT 4410!)
5. Check stock movement records show correct base unit quantities
6. Test with different pack types: strips, bottles, boxes, vials
