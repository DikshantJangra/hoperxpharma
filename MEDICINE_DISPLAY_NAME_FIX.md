# Medicine Display Name Consistency Fix

## Problems Fixed

### 1. Catalogue Selection Adding Wrong Format
**Problem:** When selecting "MOVICOL" from the catalogue, it was being added as "MOVICOL - Tablet - Win-Medicare+" with dashes and manufacturer included.

**Root Cause:** In `LineItemTable.tsx`, the `handleMedicineSelect` function was joining all fields with " - ".

**Solution:** Changed to match catalogue display format (no dashes, no manufacturer).

### 2. Form Duplication (e.g., "Dexam 4mg Tablet Tablet")
**Problem:** Medicine names in the database sometimes already include the form (e.g., "Dexam 4mg Tablet"), and the system was appending the form again, resulting in "Dexam 4mg Tablet Tablet".

**Root Cause:** The code was blindly concatenating `name + strength + form` without checking if the form was already present.

**Solution:** Added intelligent checking to prevent duplication:

```javascript
// Check if name already ends with the form
let displayName = medicine.name || '';

// Add strength if not already in name
if (medicine.strength && !displayName.toLowerCase().includes(medicine.strength.toLowerCase())) {
  displayName += ` ${medicine.strength}`;
}

// Add form ONLY if not already at the end of name
if (medicine.form) {
  const nameLower = displayName.toLowerCase().trim();
  const formLower = medicine.form.toLowerCase().trim();
  
  if (!nameLower.endsWith(formLower)) {
    displayName += ` ${medicine.form}`;
  }
}
```

**Examples:**
- Input: name="Dexam 4mg Tablet", form="Tablet" → Output: "Dexam 4mg Tablet" ✅ (no duplication)
- Input: name="Paracetamol", strength="500mg", form="Tablet" → Output: "Paracetamol 500mg Tablet" ✅
- Input: name="MOVICOL", form="Tablet" → Output: "MOVICOL Tablet" ✅

### 3. Incorrect Pack Units
**Problem:** Pack unit was being set to the form value (e.g., "Tablet") instead of the proper packaging unit (e.g., "Strip").

**Solution:** Added intelligent pack unit detection based on form type.

## Impact
- ✅ NO form duplication (e.g., "Tablet Tablet")
- ✅ NO strength duplication if already in name
- ✅ Catalogue medicines display as "Name Strength Form" (e.g., "MOVICOL Tablet")
- ✅ NO manufacturer in description
- ✅ NO dashes in description
- ✅ Correct pack units: "Strip" for tablets, "Bottle" for syrups, etc.
- ✅ Consistent format across all entry points (catalogue, custom, search)

## Files Changed
- `components/orders/LineItemTable.tsx` - Fixed description format with duplication prevention
- `components/orders/AddCustomItemInline.tsx` - Added duplication prevention for custom medicines
- `components/orders/ProductSearchBar.tsx` - Added duplication prevention in search results
- `components/orders/ProductSearch.tsx` - Added duplication prevention in product search

## Testing
1. Search for "MOVICOL" in the catalogue
2. Select it and verify: "MOVICOL Tablet" (NOT "MOVICOL - Tablet - Win-Medicare+")
3. Search for "Dexam 4mg Tablet" (name already includes form)
4. Select it and verify: "Dexam 4mg Tablet" (NOT "Dexam 4mg Tablet Tablet")
5. Add a custom medicine with name "Paracetamol", strength "500mg", form "Tablet"
6. Verify: "Paracetamol 500mg Tablet" (correct format)
7. Verify pack units show as "Strip" for tablets (NOT "Tablet")
