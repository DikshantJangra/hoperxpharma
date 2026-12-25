# Pack Display Improvement - More Intuitive Format

## Change Made

Changed the Pack field display from box-style inputs to a natural, readable format.

### Before:
```
┌─────────┐   ┌────┐
│ Strip   │ × │ 10 │
└─────────┘   └────┘
```

### After:
```
Strip of 10
50 units total
```

## Implementation

**File:** `components/orders/LineItemRow.tsx`

**Before:**
```tsx
<div className="flex items-center gap-1">
  <div className="px-2 py-1.5 text-xs bg-gray-50 text-gray-700 rounded font-medium border border-gray-200">
    {line.packUnit || 'Strip'}
  </div>
  <span className="text-xs text-gray-400">×</span>
  <div className="px-2 py-1.5 text-xs bg-gray-50 text-gray-700 rounded font-medium border border-gray-200 min-w-[48px] text-center">
    {line.packSize || 10}
  </div>
</div>
```

**After:**
```tsx
<div className="text-sm font-medium text-gray-700">
  {line.packUnit || 'Strip'} of {line.packSize || 10}
</div>
<div className="text-[10px] text-gray-400 mt-0.5">
  {line.qty * (line.packSize || 10)} units total
</div>
```

## Examples

### Example 1: Tablets
```
Strip of 10
50 units total  ← (5 strips × 10 tablets)
```

### Example 2: Syrup
```
Bottle of 100
300 units total  ← (3 bottles × 100ml)
```

### Example 3: Injections
```
Vial of 1
10 units total  ← (10 vials × 1)
```

### Example 4: Capsules
```
Strip of 15
45 units total  ← (3 strips × 15 capsules)
```

## Benefits

1. ✅ **More Natural** - Reads like plain English
2. ✅ **Cleaner UI** - No boxes or borders
3. ✅ **Less Visual Clutter** - Simpler design
4. ✅ **Easier to Scan** - Quick to read at a glance
5. ✅ **Professional** - Looks like a real invoice

## Complete Order Table View

```
Item Details              Pack           Qty    Price      GST    Total
─────────────────────────────────────────────────────────────────────────
Paracetamol 500mg        Strip of 10     5     ₹45.00     12%   ₹252.00
Tablet                   50 units total  Strips

Benadryl Cough Syrup     Bottle of 100   3     ₹120.00    18%   ₹424.80
                         300 units total Bottles

Insulin Injection        Vial of 1       10    ₹850.00    5%    ₹8,925.00
                         10 units total  Vials
```

## Summary

✅ Pack now displays as "Strip of 10" instead of boxes
✅ More intuitive and readable
✅ Cleaner, professional appearance
✅ Easier to understand at a glance
✅ Matches how people naturally describe medicines

The Pack field is now displayed in a natural, human-readable format that's immediately understandable!
