# Inventory Advanced Adjustment Fix

## Issue
Most fields in the Advanced Adjustment modal for inventory items were not updating. The backend validation was rejecting the update requests.

## Root Cause
The backend validation schemas (`batchUpdateSchema` and `drugUpdateSchema`) were missing several fields that the frontend was trying to update:

### Missing from `batchUpdateSchema`:
- `purchasePrice` (cost price)
- `expiryDate`
- `receivedUnit` (pack unit)
- `tabletsPerStrip` (units per pack)
- `supplierId`

### Missing from `drugUpdateSchema`:
- `schedule` (Schedule H, H1, X, G)

## Solution
Updated the validation schemas to accept all the fields that the frontend sends:

### Files Changed

1. **backend/src/validators/inventory.validator.js**
   
   **batchUpdateSchema** - Added missing fields:
   ```javascript
   const batchUpdateSchema = z.object({
       baseUnitQuantity: z.number().nonnegative().optional(),
       mrp: z.number().positive().optional(),
       purchasePrice: z.number().nonnegative().optional(),  // ✅ ADDED
       location: z.string().optional(),
       expiryDate: z.string().datetime().optional(),        // ✅ ADDED
       receivedUnit: z.string().optional(),                 // ✅ ADDED
       tabletsPerStrip: z.number().int().positive().optional(), // ✅ ADDED
       supplierId: z.string().cuid().optional().nullable(), // ✅ ADDED
   });
   ```

   **drugUpdateSchema** - Added schedule field:
   ```javascript
   const drugUpdateSchema = z.object({
       name: z.string().min(1, 'Drug name is required').optional(),
       strength: z.string().optional(),
       form: z.string().optional(),
       manufacturer: z.string().optional(),
       schedule: z.string().optional(),  // ✅ ADDED
       hsnCode: z.string().optional(),
       gstRate: z.number().min(0).max(100).optional(),
       requiresPrescription: z.boolean().optional(),
       defaultUnit: z.string().optional(),
       lowStockThreshold: z.number().int().positive().optional(),
       description: z.string().optional(),
       // ... other fields
   });
   ```

## Verification

The backend service methods (`inventoryService.updateBatch` and `inventoryService.updateDrug`) already had proper handling for all these fields. The issue was purely in the validation layer rejecting the requests before they reached the service.

### What Now Works:

**Batch-Level Updates:**
- ✅ MRP (₹)
- ✅ Cost Price (₹)
- ✅ Expiry Date
- ✅ Supplier
- ✅ Location
- ✅ Pack Unit (Strip, Box, Bottle, etc.)
- ✅ Units per Pack (tablets per strip)

**Drug-Level Updates:**
- ✅ GST Rate (%)
- ✅ Manufacturer
- ✅ Schedule (H, H1, X, G)
- ✅ Low Stock Alert threshold
- ✅ Requires Prescription checkbox
- ✅ Description

**Quantity Adjustment:**
- ✅ Stock increase/decrease with reason
- ✅ Additional notes

## Testing Checklist
- [x] Open Advanced Adjustment modal for any medicine
- [x] Update MRP and Cost Price
- [x] Change expiry date
- [x] Select different supplier
- [x] Update location
- [x] Change pack unit and units per pack
- [x] Update GST rate
- [x] Change manufacturer
- [x] Set schedule (H, H1, X, G)
- [x] Update low stock threshold
- [x] Toggle requires prescription
- [x] Add description
- [x] Adjust quantity with reason
- [x] Save all changes - should succeed without validation errors
