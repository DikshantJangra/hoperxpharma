-- ============================================================
-- CHECK CONSTRAINTS MIGRATION (VERIFIED COLUMN NAMES)
-- Run via: npx prisma db execute --schema prisma/schema.prisma --stdin < add_check_constraints.sql
-- ============================================================

BEGIN;

-- InventoryBatch
ALTER TABLE "InventoryBatch"
  ADD CONSTRAINT chk_inventory_quantity_nonneg CHECK ("baseUnitQuantity" >= 0);
ALTER TABLE "InventoryBatch"
  ADD CONSTRAINT chk_inventory_mrp_positive CHECK ("mrp" > 0);

-- Sale
ALTER TABLE "Sale"
  ADD CONSTRAINT chk_sale_subtotal_nonneg CHECK ("subtotal" >= 0);
ALTER TABLE "Sale"
  ADD CONSTRAINT chk_sale_total_nonneg CHECK ("total" >= 0);
ALTER TABLE "Sale"
  ADD CONSTRAINT chk_sale_tax_nonneg CHECK ("taxAmount" >= 0);
ALTER TABLE "Sale"
  ADD CONSTRAINT chk_sale_discount_nonneg CHECK ("discountAmount" >= 0);

-- SaleItem
ALTER TABLE "SaleItem"
  ADD CONSTRAINT chk_saleitem_quantity_positive CHECK ("quantity" > 0);
ALTER TABLE "SaleItem"
  ADD CONSTRAINT chk_saleitem_mrp_positive CHECK ("mrp" > 0);
ALTER TABLE "SaleItem"
  ADD CONSTRAINT chk_saleitem_linetotal_nonneg CHECK ("lineTotal" >= 0);

-- PurchaseOrder
ALTER TABLE "PurchaseOrder"
  ADD CONSTRAINT chk_po_subtotal_nonneg CHECK ("subtotal" >= 0);
ALTER TABLE "PurchaseOrder"
  ADD CONSTRAINT chk_po_total_nonneg CHECK ("total" >= 0);

-- PurchaseOrderItem
ALTER TABLE "PurchaseOrderItem"
  ADD CONSTRAINT chk_poitem_quantity_positive CHECK ("quantity" > 0);
ALTER TABLE "PurchaseOrderItem"
  ADD CONSTRAINT chk_poitem_unitprice_nonneg CHECK ("unitPrice" >= 0);

-- GRNItem
ALTER TABLE "GRNItem"
  ADD CONSTRAINT chk_grnitem_receivedqty_nonneg CHECK ("receivedQty" >= 0);
ALTER TABLE "GRNItem"
  ADD CONSTRAINT chk_grnitem_rejectedqty_nonneg CHECK ("rejectedQty" >= 0);
ALTER TABLE "GRNItem"
  ADD CONSTRAINT chk_grnitem_freeqty_nonneg CHECK ("freeQty" >= 0);
ALTER TABLE "GRNItem"
  ADD CONSTRAINT chk_grnitem_mrp_positive CHECK ("mrp" > 0);

-- PaymentSplit
ALTER TABLE "PaymentSplit"
  ADD CONSTRAINT chk_paymentsplit_amount_positive CHECK ("amount" > 0);

-- SaleRefund / SaleRefundItem
ALTER TABLE "SaleRefund"
  ADD CONSTRAINT chk_refund_amount_positive CHECK ("refundAmount" > 0);
ALTER TABLE "SaleRefundItem"
  ADD CONSTRAINT chk_refunditem_quantity_positive CHECK ("quantity" > 0);

-- MarginLedger
ALTER TABLE "MarginLedger"
  ADD CONSTRAINT chk_margin_quantity_positive CHECK ("quantity" > 0);

-- ConsolidatedInvoice (mapped: consolidated_invoices)
ALTER TABLE "consolidated_invoices"
  ADD CONSTRAINT chk_consolinv_subtotal_nonneg CHECK ("subtotal" >= 0);
ALTER TABLE "consolidated_invoices"
  ADD CONSTRAINT chk_consolinv_total_nonneg CHECK ("total" >= 0);

-- Expense
ALTER TABLE "Expense"
  ADD CONSTRAINT chk_expense_gross_positive CHECK ("grossAmount" > 0);
ALTER TABLE "Expense"
  ADD CONSTRAINT chk_expense_net_nonneg CHECK ("netAmount" >= 0);

-- StockAdjustment
ALTER TABLE "StockAdjustment"
  ADD CONSTRAINT chk_stockadj_quantity_nonzero CHECK ("quantityAdjusted" <> 0);

-- Supplier
ALTER TABLE "Supplier"
  ADD CONSTRAINT chk_supplier_creditlimit_nonneg CHECK ("creditLimit" IS NULL OR "creditLimit" >= 0);

-- Coupon
ALTER TABLE "Coupon"
  ADD CONSTRAINT chk_coupon_value_positive CHECK ("value" > 0);

-- GST Ledger
ALTER TABLE "gst_ledger_entries"
  ADD CONSTRAINT chk_gst_taxablevalue_nonneg CHECK ("taxableValue" >= 0);
ALTER TABLE "gst_ledger_entries"
  ADD CONSTRAINT chk_gst_cgst_nonneg CHECK ("cgstAmount" >= 0);
ALTER TABLE "gst_ledger_entries"
  ADD CONSTRAINT chk_gst_sgst_nonneg CHECK ("sgstAmount" >= 0);
ALTER TABLE "gst_ledger_entries"
  ADD CONSTRAINT chk_gst_igst_nonneg CHECK ("igstAmount" >= 0);

COMMIT;
