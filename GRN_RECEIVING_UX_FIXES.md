# GRN Receiving UX Improvements

## Issues Fixed

### 1. Batch Number Pre-fill Confusion
**Problem:** Batch numbers were pre-filled with "TBD", causing users to forget to update them, leading to completion errors.

**Solution:**
- Removed "TBD" pre-fill - batch numbers now start empty
- Users must explicitly enter batch numbers (no confusion about whether to change it)
- Updated validation to check for empty, "TBD", or whitespace-only batch numbers
- Clearer error messages: "missing batch numbers" instead of "still have TBD"

**Files Changed:**
- `backend/src/services/grn/grnService.js` - Changed from `'TBD'` to `''` (empty string)
- `backend/src/services/grn/grnCompletionService.js` - Updated validation logic
- `app/(main)/orders/pending/[id]/receive/page.tsx` - Updated frontend validation

### 2. Hardcoded Values Fixed
**Problem:** GST, discount type, and other values were hardcoded or incorrectly defaulted instead of using PO data.

**Issues Found:**
- `gstPercent` was defaulting to 12% even when drug had 0% GST (because `0 || 12` evaluates to 12)
- `discountPercent` was hardcoded to 0
- `discountType` was hardcoded to 'BEFORE_GST'

**Solution:**
- Fixed falsy value bug: Changed `drug.gstRate || 12` to `drug.gstRate !== undefined && drug.gstRate !== null ? drug.gstRate : 12`
- Now properly copies all values from PO items:
  - `gstPercent` from PO (correctly handles 0%)
  - `discountPercent` from PO
  - `discountType` from PO
  - `isGstInclusive` from PO
  - `mrp` from latest batch or drug master
  - `packUnit` and `packSize` from PO

**Files Changed:**
- `backend/src/services/grn/grnService.js` - Lines 145-170
- `components/orders/NewPOPage.tsx` - Fixed GST defaulting logic (3 locations)
- `components/orders/AddCustomItemModal.tsx` - Fixed GST defaulting
- `components/orders/AddCustomItemInline.tsx` - Fixed GST defaulting

### 3. Units Display in Completion Modal
**Problem:** Showed "10 packs (210 units)" which was confusing - users want to see what they actually received.

**Solution:**
- Now displays actual received quantities: "10 Strips" (using packUnit from PO)
- Shows free quantity separately: "+2 free"
- Removed confusing base unit conversion in display

**Files Changed:**
- `components/grn/CompletionSummary.tsx` - Lines 125-145

### 4. Completion Modal Scrolling Issue
**Problem:** Modal was too tall, not scrollable, and Complete button was hidden off-screen.

**Solution:**
- Changed modal to use flexbox layout with fixed header and footer
- Content area is now scrollable (`overflow-y-auto flex-1`)
- Header and footer are fixed (`flex-shrink-0`)
- Modal respects `max-h-[90vh]` viewport height
- Complete button always visible at bottom

**Files Changed:**
- `components/grn/CompletionSummary.tsx` - Modal structure updated

## Testing Checklist

- [ ] Create new PO with various pack sizes
- [ ] Start receiving - verify batch numbers are empty (not "TBD")
- [ ] Verify GST, discount, and other values match PO
- [ ] Try to complete without entering batch numbers - should show clear error
- [ ] Enter batch numbers and complete
- [ ] Check completion modal shows correct units (e.g., "10 Strips" not "210 units")
- [ ] Verify modal is scrollable with many items
- [ ] Verify Complete button is always visible at bottom
- [ ] Verify inventory is updated with correct quantities (no 10x multiplication)

## Related Fixes
This builds on the previous inventory 10x multiplication bug fix in `INVENTORY_10X_BUG_FIXED.md`.
