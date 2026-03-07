# PO Auto Form Append Fix

## Issue
When adding medicines to a Purchase Order, the system was automatically appending the form (e.g., "Tablet", "Capsule", "Syrup") to the drug name, resulting in names like:
- "Dabur Hajmola" → "Dabur Hajmola Tablet"
- "Crocin" → "Crocin Tablet"

This was annoying and unnecessary since:
1. The form is already stored separately in the drug record
2. Many drug names already include the form implicitly
3. It creates redundancy and looks unprofessional

## Root Cause
Two components were automatically appending the form to the drug description:

1. **LineItemTable.tsx** - When selecting from medicine catalog
2. **AddCustomItemInline.tsx** - When adding custom items

Both had logic that checked if the form wasn't already at the end of the name, and if not, appended it.

## Solution
Removed the auto-append logic from both components. Now the description only includes:
- Drug name (as entered/stored)
- Strength (if present and not already in name)

The form is NOT appended automatically.

### Files Changed

1. **components/orders/LineItemTable.tsx**
   - Removed lines 103-109 that appended form to description
   - Updated comment to clarify: "Name + Strength (NO form)"

2. **components/orders/AddCustomItemInline.tsx**
   - Removed lines 431-440 that appended form to displayName
   - Updated comment to clarify: "Name + Strength (NO form)"

## Result

**Before:**
- Adding "Dabur Hajmola" → Shows as "Dabur Hajmola Tablet"
- Adding "Crocin 500mg" → Shows as "Crocin 500mg Tablet"

**After:**
- Adding "Dabur Hajmola" → Shows as "Dabur Hajmola"
- Adding "Crocin 500mg" → Shows as "Crocin 500mg"

The form information is still stored in the drug record and can be viewed/edited separately, but it's not forced into the display name.

## Note
If users want to include the form in the drug name, they can:
1. Enter it as part of the name when creating the drug (e.g., "Paracetamol Tablet")
2. The system won't duplicate it since the name is used as-is

This gives users full control over how their drug names appear in POs.
