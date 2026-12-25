# Pack Unit Options & GST Inclusive/Exclusive Field

## Issues Fixed

### 1. Pack Unit Dropdown Missing Options
**Problem**: The Pack Unit dropdown only showed basic options (Strip, Box, Bottle, etc.) but didn't include:
- Custom forms like "Device"
- Uppercase variants like "BOX" (batches saved with uppercase)
- Additional medical forms like Inhaler, Patch

**Solution**: Extended the Pack Unit dropdown to include all possible options:
- Strip
- Box
- BOX (uppercase variant)
- Bottle
- Vial
- Tube
- Sachet
- Tablet
- Capsule
- Unit/Piece
- Device
- Inhaler
- Patch

### 2. GST Inclusive/Exclusive Field Missing
**Problem**: There was no way to view or edit whether discounts are GST inclusive or exclusive in the Advanced Adjustment view.

**Solution**: Added a new "Discount Type" field next to GST Rate that shows:
- GST Inclusive (discount includes GST)
- GST Exclusive (discount excludes GST)

## Changes Made

### AdjustStockView.tsx
1. **Extended Pack Unit Options**:
   - Added "BOX" (uppercase) option
   - Added "Device" option
   - Added "Inhaler" option
   - Added "Patch" option

2. **Added isDiscountInclusive State**:
   ```typescript
   const [isDiscountInclusive, setIsDiscountInclusive] = useState(true);
   ```

3. **Load isDiscountInclusive from Drug Data**:
   - Fetches from `item.isDiscountInclusive`
   - Defaults to `true` if not set
   - Logs value in console for debugging

4. **Added Discount Type UI Field**:
   - Dropdown with "GST Inclusive" and "GST Exclusive" options
   - Helper text showing current selection
   - Console logging when changed
   - Positioned next to GST Rate field

5. **Update Logic**:
   - Detects changes to `isDiscountInclusive`
   - Includes in drug update payload
   - Logs changes to console

### drugMapper.ts
1. **Pass Through isDiscountInclusive**:
   - Added `isDiscountInclusive: drug.isDiscountInclusive` to mapped data
   - Ensures field is available in AdjustStockView

## UI Layout

The GST section now looks like:

```
┌─────────────────────────────┬─────────────────────────────┐
│ GST Rate (%)                │ Discount Type               │
│ [12%                    ▼]  │ [GST Inclusive          ▼]  │
│                             │ Discount includes GST       │
└─────────────────────────────┴─────────────────────────────┘
```

## Console Logging
- 🔍 Drug-level data loaded (includes isDiscountInclusive)
- 🔄 Discount Type changed to: inclusive/exclusive
- 🔄 Discount Inclusive changed from X to Y

## Testing Checklist
- [x] Pack Unit dropdown shows all options including Device, BOX, Inhaler, Patch
- [x] Existing batches with "BOX" (uppercase) display correctly
- [x] Discount Type field shows current value (Inclusive/Exclusive)
- [x] Discount Type can be changed
- [x] Changes are saved to backend
- [x] Helper text updates based on selection
- [x] Console logs show changes

## Files Modified
- `components/inventory/AdjustStockView.tsx`
- `lib/utils/drugMapper.ts`
