# Unit Configuration - Legacy Data Fix

## Problem
Medicines created with custom forms (like "Device") have `baseUnit: null` and `displayUnit: null` in the database. This causes issues when trying to view or update unit configuration in Advanced Adjustment.

## Root Cause
When medicines were created earlier, the `baseUnit` and `displayUnit` fields were not properly saved to the database, resulting in null values.

## Solution Implemented

### 1. Automatic Fix on First Save
Added logic to detect when `baseUnit` or `displayUnit` are null and automatically update them when the user saves any changes in Advanced Adjustment.

### 2. Changes Made

#### AdjustStockView.tsx
1. **Detection**: Added warning log when drug is missing baseUnit/displayUnit
   ```typescript
   if (!item.baseUnit || !item.displayUnit) {
       console.warn('⚠️ Drug missing baseUnit/displayUnit, will update on first save');
   }
   ```

2. **Auto-fix on Save**: Added `needsUnitConfigFix` flag that triggers when baseUnit/displayUnit are null
   ```typescript
   const needsUnitConfigFix = !item.baseUnit || !item.displayUnit;
   ```

3. **Update Logic**: When saving, if unit config is missing, it will:
   - Set `displayUnit` to the current `receivedUnit` from the batch
   - Derive `baseUnit` from the `displayUnit` using a mapping:
     - Strip → Tablet
     - Box/BOX → Unit
     - Bottle → Bottle
     - Vial → Vial
     - Device → Unit
     - etc.

4. **Extended baseUnitMap**: Added more mappings including 'BOX' and 'Device'

#### StockDetailPanel.tsx
1. **Fresh Data Storage**: Added `freshDrugData` state to store the latest drug data from API
2. **Use Fresh Data**: Updated `mappedItem` to use `freshDrugData` when available, ensuring latest data is passed to AdjustStockView

#### drugMapper.ts
1. **Pass Through Fields**: Ensured all drug fields are passed through including:
   - form
   - baseUnit
   - displayUnit
   - requiresPrescription
   - schedule
   - description
   - lowStockThreshold
   - hsnCode

## How It Works

1. User opens Advanced Adjustment for a medicine with null baseUnit/displayUnit
2. Warning is logged: "⚠️ Drug missing baseUnit/displayUnit, will update on first save"
3. User makes ANY change (or just clicks Save)
4. System detects `needsUnitConfigFix = true`
5. System automatically adds to update payload:
   - `displayUnit`: Current receivedUnit from batch (e.g., "BOX")
   - `baseUnit`: Derived from displayUnit (e.g., "Unit")
6. Drug is updated in database
7. Next time user opens the medicine, baseUnit and displayUnit are properly set

## User Experience
- No manual intervention required
- Happens automatically on first save
- User doesn't need to know about the fix
- Works for all legacy medicines with null values

## Testing
1. Open Advanced Adjustment for "Nebunex" (Device with null baseUnit/displayUnit)
2. Check console for warning: "⚠️ Drug missing baseUnit/displayUnit"
3. Make any change or just click "Save All Changes"
4. Check console for: "🔄 Unit configuration changed or missing, updating drug displayUnit and baseUnit"
5. Verify drug is updated with proper baseUnit and displayUnit
6. Close and reopen - values should now be populated

## Files Modified
- `components/inventory/AdjustStockView.tsx`
- `components/inventory/StockDetailPanel.tsx`
- `lib/utils/drugMapper.ts`
