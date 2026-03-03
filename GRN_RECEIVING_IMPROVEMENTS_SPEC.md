# GRN Receiving Page Improvements Specification

## Current Issues
1. **Auto-save runs too frequently** - saves every second, causing UI disruption
2. **No breakdown summary** - users don't see what will be saved before completion
3. **Missing PO metadata** - attachments, email status, messages not shown
4. **No inventory status indicator** - can't tell if item is new or existing
5. **Poor visual hierarchy** - cluttered UI, confusing layout
6. **GST inclusive not defaulting** - should use PO setting
7. **Mathematics precision issues** - need verification

## Required Changes

### 1. Add Pre-Completion Breakdown Summary
**Location**: Below the items table, above completion button
**Content**:
- Complete itemized list of what will be saved
- Batch details for each item (batch number, expiry, MRP, quantities)
- Financial breakdown (gross, discount, taxable, GST, total)
- Inventory impact (new items vs additions to existing)
- Reference to PO items
- Validation status for each item

**Implementation**:
```tsx
<ReceivingBreakdownSummary 
  items={grn.items}
  totals={calculatedTotals}
  po={po}
  invoiceDetails={{ invoiceNo, invoiceDate, notes }}
/>
```

### 2. Fix Auto-Save Behavior
**Current**: Saves every 800ms after any change
**Required**: 
- Remove time-based auto-save completely
- Only save on explicit "Save Draft" button click
- Show unsaved changes indicator
- Warn before navigation if unsaved changes exist

**Changes**:
- Remove debounced auto-save in `handleItemUpdate`
- Add explicit save button in header
- Add `hasUnsavedChanges` state
- Add beforeunload warning

### 3. Add PO Metadata Panel
**Location**: Top of page, collapsible card
**Content**:
- PO attachments (if any)
- Email sent status and timestamp
- WhatsApp messages sent
- PO creation date and creator
- Supplier contact info
- Payment terms
- Expected delivery date

**Implementation**:
```tsx
<POMetadataPanel 
  po={po}
  attachments={po.attachments}
  emailStatus={po.emailSent}
  messages={po.messages}
/>
```

### 4. Add Inventory Status Indicators
**Location**: In each item row
**Content**:
- Badge showing "NEW ITEM" or "EXISTING STOCK"
- For existing: show current stock level
- For existing: show last batch details
- Visual indicator (green for existing, blue for new)

**Implementation**:
- Query inventory for each drugId on load
- Add `inventoryStatus` to item state
- Show badge in item row

### 5. Improve Visual Hierarchy
**Changes**:
- Group related fields together
- Use collapsible sections for less-used fields
- Reduce visual noise (lighter borders, better spacing)
- Clear section headers with icons
- Sticky header with key actions
- Better color coding (success, warning, error states)

**Sections**:
1. PO Metadata (collapsible)
2. Invoice Details (prominent)
3. Items Table (main focus)
4. Breakdown Summary (before completion)
5. Actions (sticky footer)

### 6. Fix GST Inclusive Handling
**Current**: Not defaulting from PO
**Required**:
- Read `isGstInclusive` from PO item
- Pre-fill in GRN item
- Show checkbox in UI
- Recalculate on toggle
- Persist to backend

**Changes**:
- Add `isGstInclusive` to GRN item creation
- Add checkbox in item row
- Update calculation logic
- Update API payload

### 7. Verify Mathematics
**Areas to check**:
- Gross amount calculation
- Discount application (before/after GST)
- GST calculation (inclusive vs exclusive)
- Rounding (should be 2 decimals)
- Total calculation
- Free quantity handling

**Test cases needed**:
- GST inclusive with discount before GST
- GST inclusive with discount after GST
- GST exclusive with discount before GST
- GST exclusive with discount after GST
- Free quantities (should not affect totals)
- Multiple GST rates in same GRN

## Implementation Priority
1. **HIGH**: Fix auto-save (most disruptive)
2. **HIGH**: Add breakdown summary (critical for user confidence)
3. **HIGH**: Verify mathematics (data integrity)
4. **MEDIUM**: Add PO metadata panel
5. **MEDIUM**: Improve visual hierarchy
6. **MEDIUM**: Add inventory status indicators
7. **LOW**: GST inclusive checkbox (if not already working)

## Files to Modify
1. `app/(main)/orders/pending/[id]/receive/page.tsx` - Main page logic
2. `components/grn/ReceivingTable.tsx` or `ModernReceivingTable.tsx` - Item rows
3. `components/grn/LiveSummaryPanel.tsx` - Update summary display
4. Create: `components/grn/ReceivingBreakdownSummary.tsx` - New component
5. Create: `components/grn/POMetadataPanel.tsx` - New component
6. `lib/api/grn.ts` - API methods if needed
7. Backend: Verify calculation logic matches frontend

## Testing Checklist
- [ ] Auto-save only on explicit action
- [ ] Breakdown shows all items correctly
- [ ] Mathematics match backend calculations
- [ ] PO metadata displays correctly
- [ ] Inventory status shows for all items
- [ ] GST inclusive defaults from PO
- [ ] Visual hierarchy is clear
- [ ] No console errors
- [ ] Works with split batches
- [ ] Works with free quantities
- [ ] Handles validation errors gracefully
