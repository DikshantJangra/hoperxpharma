# Decimal Strength Values - Fix Complete

## Issue
Salt composition strength values were not allowing decimal inputs (e.g., 0.5mg, 2.5mg, 12.5mg).

## Root Cause
The strength input field was missing the `step` attribute, which prevented decimal input in HTML5 number inputs.

## Changes Made

### 1. ✅ Frontend - Added Decimal Support
**File:** `components/orders/AddCustomItemInline.tsx`

**Before:**
```typescript
<input
  type="number"
  min="0"
  value={salt.strengthValue || ""}
  onChange={(e) =>
    updateSalt(salt.id, {
      strengthValue: parseFloat(e.target.value) || 0,
    })
  }
/>
```

**After:**
```typescript
<input
  type="number"
  step="0.001"          // ✅ Allows decimals up to 3 places
  min="0"
  value={salt.strengthValue || ""}
  onChange={(e) =>
    updateSalt(salt.id, {
      strengthValue: parseFloat(e.target.value) || null,  // ✅ null instead of 0
    })
  }
/>
```

### 2. ✅ Backend - Already Supports Decimals
**Schema:** `backend/prisma/schema.prisma`

```prisma
model DrugSaltLink {
  strengthValue: Decimal @db.Decimal(10, 3)  // ✅ Supports up to 3 decimal places
}

model MedicineSaltLink {
  strengthValue: Decimal @db.Decimal(10, 3)  // ✅ Supports up to 3 decimal places
}
```

**Backend Processing:** `backend/src/services/drugService.js`
```javascript
strengthValue: link.strengthValue ? Number(link.strengthValue) : null
// ✅ Number() preserves decimals correctly
```

## Examples Now Supported

### Common Decimal Strengths:
- **0.5 mg** - Half milligram (e.g., Clonazepam 0.5mg)
- **2.5 mg** - Two and half milligrams (e.g., Ramipril 2.5mg)
- **12.5 mg** - Twelve and half milligrams (e.g., Hydrochlorothiazide 12.5mg)
- **0.25 mg** - Quarter milligram (e.g., Digoxin 0.25mg)
- **1.25 mg** - One and quarter milligrams (e.g., Bisoprolol 1.25mg)
- **0.125 mg** - Eighth milligram (e.g., Levothyroxine 0.125mg)

### Precision:
- Supports up to **3 decimal places** (e.g., 0.125, 2.375, 10.625)
- Range: **0 to 9,999,999.999**

## Testing

### Test Case 1: Add Medicine with Decimal Strength
1. Open /orders/new-po
2. Click "Add Custom Item"
3. Add salt: "Clonazepam"
4. Enter strength: `0.5`
5. Select unit: `mg`
6. ✅ Should accept and save correctly

### Test Case 2: Multiple Decimal Salts
1. Add medicine: "Ramipril + Hydrochlorothiazide"
2. Salt 1: Ramipril `2.5` mg
3. Salt 2: Hydrochlorothiazide `12.5` mg
4. ✅ Both should save with decimals

### Test Case 3: Very Small Decimals
1. Add medicine: "Levothyroxine"
2. Salt: Levothyroxine `0.125` mg
3. ✅ Should accept 3 decimal places

## Validation

### Frontend Validation:
- ✅ Accepts decimals with up to 3 places
- ✅ Prevents negative values (min="0")
- ✅ Allows empty/null values
- ✅ Uses parseFloat() to preserve decimals

### Backend Validation:
- ✅ Schema supports Decimal(10, 3)
- ✅ Number() conversion preserves decimals
- ✅ Validator accepts string or number
- ✅ Stores in database correctly

## Database Storage

### Example Records:
```sql
-- Clonazepam 0.5mg
INSERT INTO DrugSaltLink (strengthValue, strengthUnit)
VALUES (0.500, 'mg');

-- Ramipril 2.5mg
INSERT INTO DrugSaltLink (strengthValue, strengthUnit)
VALUES (2.500, 'mg');

-- Levothyroxine 0.125mg
INSERT INTO DrugSaltLink (strengthValue, strengthUnit)
VALUES (0.125, 'mg');
```

## Summary

✅ Frontend now accepts decimal inputs with `step="0.001"`
✅ Backend already supported decimals with Decimal(10, 3)
✅ Validation allows string or number inputs
✅ Database stores up to 3 decimal places
✅ All common pharmaceutical strengths now supported

Users can now enter accurate decimal strengths for medicines like:
- Clonazepam 0.5mg
- Ramipril 2.5mg
- Hydrochlorothiazide 12.5mg
- Digoxin 0.25mg
- Levothyroxine 0.125mg
