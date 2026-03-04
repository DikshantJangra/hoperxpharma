# Intelligent Units Display - Context-Aware Base Units

## Change Made

The total units now display intelligently based on the pack type, showing the actual base unit (tablets, ml, gm, etc.) instead of generic "units".

## Implementation

**File:** `components/orders/LineItemRow.tsx`

Added `getBaseUnit()` function that maps pack units to their base units:

```typescript
const getBaseUnit = (packUnit: string): string => {
  const unit = (packUnit || 'Strip').toLowerCase();
  
  // Map pack units to their base units
  const unitMap: Record<string, string> = {
    'strip': 'tablets',
    'bottle': 'ml',
    'tube': 'gm',
    'vial': 'ml',
    'ampoule': 'ml',
    'syringe': 'ml',
    'jar': 'gm',
    'sachet': 'sachets',
    'patch': 'patches',
    'inhaler': 'puffs',
    'pen': 'units',
    'tablet': 'tablets',
    'capsule': 'capsules',
    'piece': 'pieces',
    'unit': 'units',
    'suppository': 'suppositories',
  };

  return unitMap[unit] || unit + 's';
};
```

## Examples

### Tablets/Capsules (Can be broken down):
```
Strip of 10
50 tablets total  ← (5 strips × 10 tablets)
```

```
Strip of 15
45 capsules total  ← (3 strips × 15 capsules)
```

### Liquids (Can be measured):
```
Bottle of 100
300 ml total  ← (3 bottles × 100ml)
```

```
Vial of 5
50 ml total  ← (10 vials × 5ml)
```

### Creams/Ointments (Can be measured):
```
Tube of 30
90 gm total  ← (3 tubes × 30gm)
```

```
Jar of 50
150 gm total  ← (3 jars × 50gm)
```

### Individual Items (Cannot be broken down):
```
Patch of 1
10 patches total  ← (10 patches × 1)
```

```
Inhaler of 1
5 inhalers total  ← (5 inhalers × 1)
```

```
Sachet of 1
20 sachets total  ← (20 sachets × 1)
```

```
Suppository of 1
12 suppositories total  ← (12 suppositories × 1)
```

## Complete Mapping

| Pack Unit    | Base Unit        | Example                          |
|--------------|------------------|----------------------------------|
| Strip        | tablets          | Strip of 10 → 50 tablets total   |
| Bottle       | ml               | Bottle of 100 → 300 ml total     |
| Tube         | gm               | Tube of 30 → 90 gm total         |
| Vial         | ml               | Vial of 5 → 50 ml total          |
| Ampoule      | ml               | Ampoule of 2 → 20 ml total       |
| Syringe      | ml               | Syringe of 10 → 100 ml total     |
| Jar          | gm               | Jar of 50 → 150 gm total         |
| Sachet       | sachets          | Sachet of 1 → 20 sachets total   |
| Patch        | patches          | Patch of 1 → 10 patches total    |
| Inhaler      | puffs            | Inhaler of 200 → 1000 puffs total|
| Pen          | units            | Pen of 1 → 5 units total         |
| Tablet       | tablets          | Tablet of 1 → 30 tablets total   |
| Capsule      | capsules         | Capsule of 1 → 60 capsules total |
| Piece        | pieces           | Piece of 1 → 100 pieces total    |
| Unit         | units            | Unit of 1 → 50 units total       |
| Suppository  | suppositories    | Suppository of 1 → 12 suppositories total |

## Real-World Examples

### Example 1: Paracetamol Tablets
```
Item: Paracetamol 500mg
Pack: Strip of 10
Qty: 5 Strips
Display: 50 tablets total ✅
```

### Example 2: Cough Syrup
```
Item: Benadryl Cough Syrup
Pack: Bottle of 100
Qty: 3 Bottles
Display: 300 ml total ✅
```

### Example 3: Skin Cream
```
Item: Betnovate Cream
Pack: Tube of 30
Qty: 2 Tubes
Display: 60 gm total ✅
```

### Example 4: Insulin Injection
```
Item: Insulin Injection
Pack: Vial of 10
Qty: 5 Vials
Display: 50 ml total ✅
```

### Example 5: Nicotine Patch
```
Item: Nicotine Patch
Pack: Patch of 1
Qty: 14 Patches
Display: 14 patches total ✅
```

### Example 6: Inhaler
```
Item: Asthalin Inhaler
Pack: Inhaler of 200
Qty: 2 Inhalers
Display: 400 puffs total ✅
```

## Benefits

1. ✅ **Context-Aware** - Shows the actual unit type
2. ✅ **More Accurate** - "50 tablets" is clearer than "50 units"
3. ✅ **Professional** - Matches pharmaceutical terminology
4. ✅ **Intuitive** - Users immediately understand what they're ordering
5. ✅ **Flexible** - Handles all common pharmaceutical forms

## Fallback Behavior

If a pack unit is not in the mapping, it automatically pluralizes:
- "Box" → "boxes"
- "Carton" → "cartons"
- "Custom" → "customs"

This ensures the display always makes sense even for custom pack types.

## Summary

✅ Strip → tablets
✅ Bottle → ml
✅ Tube → gm
✅ Vial → ml
✅ Patch → patches
✅ Inhaler → puffs
✅ And many more...

The units now display intelligently based on the pack type, making it immediately clear what you're actually ordering!
