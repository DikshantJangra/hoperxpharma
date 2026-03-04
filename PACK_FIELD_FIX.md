# Pack Field Fix - Made Non-Editable

## Issue
In the Order Items table, the Pack field (packUnit and packSize) was editable, allowing users to change it after adding an item. This should be fixed to match what was selected when adding the medicine.

## Changes Made

### ✅ Made Pack Field Read-Only
**File:** `components/orders/LineItemRow.tsx`

**Before (Editable):**
```tsx
{/* Pack Unit + Size — EDITABLE */}
<td className="px-4 py-3">
  <div className="flex items-center gap-1">
    <select
      value={line.packUnit || 'Strip'}
      onChange={(e) => handleFieldChange('packUnit', e.target.value)}
      className="w-[72px] px-1.5 py-1.5 text-xs border border-emerald-200 bg-emerald-50 text-emerald-700 rounded focus:bg-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 focus:outline-none transition-all cursor-pointer font-medium"
    >
      {PACK_UNITS.map(u => (
        <option key={u} value={u}>{u}</option>
      ))}
    </select>
    <span className="text-xs text-gray-400">×</span>
    <input
      type="number"
      value={line.packSize || ''}
      onChange={(e) => handleFieldChange('packSize', e.target.value === '' ? 10 : parseInt(e.target.value))}
      onFocus={(e) => e.target.select()}
      className="w-12 px-1.5 py-1.5 text-xs border border-emerald-200 bg-emerald-50 text-emerald-700 rounded text-center focus:bg-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 focus:outline-none transition-all font-medium"
      min="1"
      placeholder="10"
    />
  </div>
  <div className="text-[10px] text-gray-400 mt-0.5 ml-0.5">
    {line.qty * (line.packSize || 10)} units total
  </div>
</td>
```

**After (Fixed/Read-Only):**
```tsx
{/* Pack Unit + Size — FIXED (NOT EDITABLE) */}
<td className="px-4 py-3">
  <div className="flex items-center gap-1">
    <div className="px-2 py-1.5 text-xs bg-gray-50 text-gray-700 rounded font-medium border border-gray-200">
      {line.packUnit || 'Strip'}
    </div>
    <span className="text-xs text-gray-400">×</span>
    <div className="px-2 py-1.5 text-xs bg-gray-50 text-gray-700 rounded font-medium border border-gray-200 min-w-[48px] text-center">
      {line.packSize || 10}
    </div>
  </div>
  <div className="text-[10px] text-gray-400 mt-0.5 ml-0.5">
    {line.qty * (line.packSize || 10)} units total
  </div>
</td>
```

### Changes:
1. ✅ Removed `<select>` dropdown for packUnit
2. ✅ Removed `<input>` field for packSize
3. ✅ Replaced with read-only `<div>` elements
4. ✅ Styled as disabled/read-only with gray background
5. ✅ Removed `PACK_UNITS` constant (no longer needed)

## Why This Is Correct

### Pack Should Be Fixed Because:
1. **Medicine Definition** - Pack is part of the medicine's identity (e.g., "Paracetamol Strip of 10")
2. **Inventory Tracking** - Changing pack size breaks inventory calculations
3. **Pricing** - Price is per pack, changing pack size invalidates the price
4. **Supplier Catalog** - Suppliers sell specific pack sizes, not arbitrary ones
5. **Consistency** - What you order should match what was in the catalogue

### What Users Can Still Edit:
- ✅ **Quantity** - How many packs to order
- ✅ **Price** - Price per pack
- ✅ **GST Rate** - Tax percentage
- ✅ **Discount** - Discount percentage
- ❌ **Pack** - FIXED (as it should be)

## Examples

### Example 1: Paracetamol
- **Medicine:** Paracetamol 500mg
- **Pack:** Strip × 10 (10 tablets per strip)
- **Quantity:** 5 strips
- **Total Units:** 50 tablets
- ✅ Pack is fixed, quantity is editable

### Example 2: Cough Syrup
- **Medicine:** Benadryl Cough Syrup
- **Pack:** Bottle × 100 (100ml per bottle)
- **Quantity:** 3 bottles
- **Total Units:** 300ml
- ✅ Pack is fixed, quantity is editable

### Example 3: Injection
- **Medicine:** Insulin Injection
- **Pack:** Vial × 1 (1 vial)
- **Quantity:** 10 vials
- **Total Units:** 10 vials
- ✅ Pack is fixed, quantity is editable

## Visual Changes

### Before:
```
Pack: [Strip ▼] × [10]  ← Both editable (dropdown + input)
```

### After:
```
Pack: Strip × 10  ← Both fixed (read-only display)
```

## Benefits

1. ✅ **Prevents Errors** - Users can't accidentally change pack size
2. ✅ **Data Integrity** - Pack matches what was selected from catalogue
3. ✅ **Clearer UI** - Gray background indicates non-editable field
4. ✅ **Faster Workflow** - No accidental clicks on pack field
5. ✅ **Consistent Orders** - What you see is what you order

## If User Needs Different Pack Size

If a user needs a different pack size, they should:
1. Remove the current item
2. Add the medicine again with the correct pack size
3. Or add it as a separate line item

This ensures the pack size is intentionally selected, not accidentally changed.

## Summary

✅ Pack field is now read-only (fixed)
✅ Displays as gray background to indicate non-editable
✅ Users can still edit quantity, price, GST, discount
✅ Prevents accidental changes to pack configuration
✅ Maintains data integrity and consistency

The Pack field now correctly reflects what was selected when adding the medicine and cannot be changed in the order table.
