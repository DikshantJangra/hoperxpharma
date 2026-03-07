# Discount Inclusive/Exclusive Toggle - UI Guide

## Visual Location Guide

### 1. GRN Receiving - Single Batch Mode
```
┌─────────────────────────────────────────────────────┐
│ Medicine Details                                     │
├─────────────────────────────────────────────────────┤
│                                                      │
│ Discount %                                          │
│ ┌──────────────────────┬──────┐                    │
│ │ [Input: 0-100]       │ [EXC]│  ← Toggle Button   │
│ └──────────────────────┴──────┘                    │
│                                                      │
│ GST % *                                             │
│ ┌──────────────────────┬──────┐                    │
│ │ [Select: 0-28%]      │ [EXC]│                    │
│ └──────────────────────┴──────┘                    │
│                                                      │
└─────────────────────────────────────────────────────┘
```

### 2. GRN Receiving - Split Batch Mode
```
┌─────────────────────────────────────────────────────┐
│ Batch 1 of 3                                        │
├─────────────────────────────────────────────────────┤
│                                                      │
│ Discount %                                          │
│ ┌──────────────────────┬──────┐                    │
│ │ [Input: 0-100]       │ [INC]│  ← Toggle Button   │
│ └──────────────────────┴──────┘                    │
│                                                      │
│ GST % *                                             │
│ ┌──────────────────────┬──────┐                    │
│ │ [Select: 0-28%]      │ [INC]│                    │
│ └──────────────────────┴──────┘                    │
│                                                      │
└─────────────────────────────────────────────────────┘
```

### 3. POS Basket - Expanded Item View
```
┌─────────────────────────────────────────────────────┐
│ Medicine Name                                        │
│ Batch: ABC123  Stock: 100  Exp: 12/2025            │
├─────────────────────────────────────────────────────┤
│                                                      │
│ Discount                    GST %                   │
│ ┌──┬──┬─────┐              ┌──────────────┐        │
│ │₹ │% │INC  │              │[Select: 0-28%]│       │
│ └──┴──┴─────┘              └──────────────┘        │
│ ┌────────────┐                                      │
│ │[Input: 0]  │                                      │
│ └────────────┘                                      │
│                                                      │
│ ↑ Three buttons:                                    │
│   - ₹ (Amount)                                      │
│   - % (Percentage)                                  │
│   - INC/EXC (Inclusive/Exclusive)                   │
│                                                      │
└─────────────────────────────────────────────────────┘
```

## Button States

### Exclusive (Default)
```
┌──────┐
│ EXC  │  ← Indigo background (#E0E7FF)
└──────┘     Indigo text (#4F46E5)
             Border: Indigo (#C7D2FE)
```

### Inclusive
```
┌──────┐
│ INC  │  ← Amber background (#FEF3C7)
└──────┘     Amber text (#B45309)
             Border: Amber (#FDE68A)
```

## Tooltip Messages

- **Exclusive**: "Discount is exclusive from price"
- **Inclusive**: "Discount is inclusive in price"

## Behavior

### Click Action
- Toggles between INC and EXC states
- Updates `isDiscountInclusive` field in item state
- Visual feedback: Color change (indigo ↔ amber)
- No page reload required

### State Persistence
- State is stored in item object
- Persists when expanding/collapsing items
- Included in API payload when saving
- Defaults to `false` (EXC) for new items

## Accessibility

- Button has `title` attribute for tooltip
- Clear visual distinction between states
- High contrast colors for readability
- Keyboard accessible (tab navigation)

## Responsive Design

- Button width: Fixed (px-3 or px-4)
- Height: Matches input field (h-10)
- Font: Bold, uppercase, small (text-[10px] or text-xs)
- Rounded corners: xl (rounded-xl)

## Integration Points

### GRN Receiving
- Location: Next to Discount % input field
- Context: Medicine receiving form
- Affects: Purchase price calculations
- Saved to: InventoryBatch record

### POS Basket
- Location: Expanded item view, discount section
- Context: Sale item editing
- Affects: Sale price calculations
- Saved to: SaleItem record

## Data Flow

```
User clicks toggle
    ↓
State updates (isDiscountInclusive: true/false)
    ↓
UI re-renders with new color
    ↓
On save/submit:
    ↓
Payload includes isDiscountInclusive field
    ↓
Backend stores in database
    ↓
Calculations use discount mode
```

## Example Scenarios

### Scenario 1: GRN with Inclusive Discount
```
Base Price: ₹100
Discount: 10% (Inclusive)
Calculation:
  - Stated Price: ₹100
  - Base Price: ₹100 / (1 - 0.10) = ₹111.11
  - Discount Amount: ₹111.11 - ₹100 = ₹11.11
```

### Scenario 2: GRN with Exclusive Discount
```
Base Price: ₹100
Discount: 10% (Exclusive)
Calculation:
  - Base Price: ₹100
  - Discount Amount: ₹100 × 0.10 = ₹10
  - Final Price: ₹100 - ₹10 = ₹90
```

### Scenario 3: POS with Inclusive Discount
```
MRP: ₹120
Discount: 5% (Inclusive)
Calculation:
  - Stated MRP: ₹120
  - Base MRP: ₹120 / (1 - 0.05) = ₹126.32
  - Discount Amount: ₹126.32 - ₹120 = ₹6.32
```

## Testing Checklist

- [ ] Toggle changes color on click
- [ ] Tooltip shows correct message
- [ ] State persists when collapsing/expanding
- [ ] Payload includes correct boolean value
- [ ] Backend accepts and stores value
- [ ] Calculations respect discount mode
- [ ] Works in split batch mode
- [ ] Works in POS basket
- [ ] Keyboard navigation works
- [ ] Mobile responsive
