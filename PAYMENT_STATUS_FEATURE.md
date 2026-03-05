# Payment Status Feature for Purchase Orders

## Overview
Added payment status tracking when receiving orders to properly manage supplier payables.

## Changes Made

### 1. Status Confirmation Modal (`components/grn/StatusConfirmationModal.tsx`)
- Added payment status selection with two options:
  - **Unpaid** (default): Bill is pending payment - will appear in Supplier Payables
  - **Paid**: Bill has been settled - no payable entry created
- Visual radio button interface with icons and descriptions
- Helper text explaining the impact of each choice

### 2. Receive Page (`app/(main)/orders/pending/[id]/receive/page.tsx`)
- Updated `handleComplete` function to accept `paymentStatus` parameter
- Passes payment status to the backend API when completing GRN
- Defaults to 'UNPAID' if not specified

### 3. GRN API (`lib/api/grn.ts`)
- Added `paymentStatus?: 'PAID' | 'UNPAID'` to the `completeGRN` API type definition
- Backend will use this to set the payment status on the ConsolidatedInvoice

## User Flow

When completing an order receipt:

1. User fills in all item details (quantities, batches, prices)
2. User clicks "Complete Receiving"
3. **Status Confirmation Modal appears** with:
   - GRN status selection (Completed/Partially Received)
   - **Payment Status selection** (Unpaid/Paid)
   - Invoice details summary
4. User selects payment status:
   - **Unpaid**: For bills that need to be paid later (tracked in payables)
   - **Paid**: For bills already settled (cash on delivery, etc.)
5. System creates ConsolidatedInvoice with the selected payment status

## Database Integration

The `paymentStatus` field is stored in the `ConsolidatedInvoice` table:
- `UNPAID`: Default - appears in supplier payables for tracking
- `PAID`: Marked as settled - no action needed
- `PARTIAL`: For partial payments (future enhancement)

## Benefits

1. **Accurate Payables Tracking**: Only unpaid bills appear in supplier payables
2. **Cash Flow Management**: Clear visibility of outstanding payments
3. **Flexible Payment Options**: Supports both credit and cash purchases
4. **Audit Trail**: Payment status recorded at time of receipt
