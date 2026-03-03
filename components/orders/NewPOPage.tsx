'use client';
import { apiClient } from '@/lib/api/client';

import React, { useEffect, useState } from 'react';
import { usePOComposer } from '@/hooks/usePOComposer';
import { usePremiumTheme } from '@/lib/hooks/usePremiumTheme';
import { useAuthStore } from '@/lib/store/auth-store';
import SupplierSelect from './SupplierSelect';
import SuggestionsPanel from './SuggestionsPanel';
import LineItemTable from './LineItemTable';
import POSummary from './POSummary';
import DeliveryCard from './DeliveryCard';
import AttachmentUploader from './AttachmentUploader';
import QuickActionsModals from './QuickActionsModals';
import { FiLayout, FiSave, FiSend, FiAlertCircle, FiTrash2, FiClock, FiSearch, FiUpload } from 'react-icons/fi';
import { toast } from "sonner";
import { useRouter } from 'next/navigation';

interface NewPOPageProps {
  storeId: string;
  poId?: string;
}

export default function NewPOPage({ storeId, poId }: NewPOPageProps) {
  const router = useRouter();
  const { isPremium } = usePremiumTheme();
  const { primaryStore } = useAuthStore();
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [isLoadingPO, setIsLoadingPO] = useState(!!poId);
  const [activeModal, setActiveModal] = useState<'recent' | 'catalog' | 'template' | null>(null);
  // Initialize loading to TRUE if we are creating a new PO (no poId), so we see skeleton immediately
  const [suggestionsLoading, setSuggestionsLoading] = useState(!poId);

  // Build store address from primaryStore
  const storeAddress = primaryStore ? [
    primaryStore.addressLine1,
    primaryStore.addressLine2,
    primaryStore.city,
    primaryStore.state,
    primaryStore.pinCode
  ].filter(Boolean).join(', ') : 'Loading store address...';

  const {
    po,
    suggestions,
    loading,
    validationResult,
    setSupplier,
    addLine,
    updateLine,
    removeLine,
    loadSuggestions,
    validate,
    saveDraft,
    requestApproval,
    sendPO,
    setPO,
    clearDraft
  } = usePOComposer(storeId);

  useEffect(() => {
    if (poId) {
      loadExistingPO(poId);
    } else {
      // Load suggestions and then turn off loading
      loadSuggestions().finally(() => setSuggestionsLoading(false));
    }
  }, [poId]);

  // Handle pre-filled item from query params (from inventory reorder)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const drugId = params.get('drugId');
    const drugName = params.get('drugName');
    const suggestedQty = params.get('suggestedQty');

    if (drugId && drugName && !poId) {
      // Add the item to PO automatically
      addLine({
        drugId,
        description: drugName,
        qty: suggestedQty ? parseInt(suggestedQty) : 1,
        packUnit: 'Strip',
        packSize: 10,
        unit: 'strip',
        pricePerUnit: 0,
        gstPercent: 12,
        discountPercent: 0,
        reorderReason: 'Low Stock Alert'
      });

      // Clear the query params after adding
      router.replace('/orders/new-po', { scroll: false });
    }
  }, []);

  const loadExistingPO = async (id: string) => {
    setIsLoadingPO(true);
    try {
      const result = await apiClient.get(`/purchase-orders/${id}`);
      const existingPO = result.data || result;

      // Transform backend data to frontend format
      setPO({
        poId: existingPO.id,
        status: existingPO.status,
        storeId: existingPO.storeId,
        supplier: existingPO.supplier ? {
          id: existingPO.supplier.id,
          name: existingPO.supplier.name,
          gstin: existingPO.supplier.gstin,
          defaultLeadTimeDays: 0, // Default if missing
          contact: {
            email: existingPO.supplier.email,
            phone: existingPO.supplier.phoneNumber,
            whatsapp: existingPO.supplier.whatsapp
          },
          paymentTerms: existingPO.supplier.paymentTerms
        } : undefined,
        deliveryAddress: { line1: '', city: '', pin: '' },
        currency: existingPO.currency || 'INR',
        lines: (existingPO.items || []).map((item: any) => {
          const gstRate = Number(item.gstPercent) || 0;
          const qty = Number(item.quantity) || 0;
          const unitPrice = Number(item.unitPrice) || 0;
          const discountPercent = Number(item.discountPercent || 0);
          const isGstInclusive = item.isGstInclusive || false;

          // Always re-derive lineNet from first principles to avoid accumulated rounding errors
          // gross = qty * price * (1 - disc%)
          const gross = qty * unitPrice * (1 - discountPercent / 100);
          // If inclusive, lineNet (pre-GST taxable) = gross / (1 + gst%)
          // If exclusive, lineNet = gross (GST is added on top)
          const lineNet = isGstInclusive && gstRate > 0
            ? gross / (1 + gstRate / 100)
            : gross;

          return {
            lineId: item.id,
            drugId: item.drugId,
            description: item.drug?.name || item.drugId,
            packUnit: item.packUnit || 'Strip',
            packSize: item.packSize ? Number(item.packSize) : 1,
            qty,
            unit: (item.packUnit || 'Strip').toLowerCase(),
            pricePerUnit: unitPrice,
            discountPercent,
            gstPercent: gstRate,
            isGstInclusive,
            lineNet,
          };
        }),
        subtotal: Number(existingPO.subtotal),
        taxBreakdown: [],
        total: Number(existingPO.total),
        expectedDeliveryDate: existingPO.expectedDeliveryDate,
        paymentTerms: existingPO.paymentTerms,
        notes: existingPO.notes,
      });
      toast.success('Draft loaded successfully');
    } catch (error) {
      console.error('Failed to load PO:', error);
      toast.error('Failed to load draft');
    } finally {
      setIsLoadingPO(false);
    }
  };

  const handleSaveDraft = async () => {
    try {
      const result = await saveDraft();
      toast.success(`Draft saved successfully! PO #${result.poNumber || 'Draft'}`);

      // Update URL to include poId for persistence (prevents duplicate PO creation on subsequent saves)
      if (result.id && !poId) {
        router.push(`/orders/new-po?id=${result.id}`, { scroll: false });
      }
    } catch (error: any) {
      toast.error(error.message || 'Failed to save draft');
    }
  };

  const handleRequestApproval = async () => {
    const isValid = await validate();
    if (!isValid) {
      toast.error('Please fix validation errors before requesting approval');
      return;
    }

    try {
      if (!po.poId) {
        await saveDraft();
      }
      await requestApproval(['manager_01'], 'Please review this PO');
      toast.success('Approval request sent successfully!');
    } catch (error: any) {
      toast.error(error.message || 'Failed to request approval');
    }
  };

  const handleSendPO = async () => {
    console.log('handleSendPO called');
    console.log('po:', po);
    console.log('canSend:', po.supplier && po.lines.length > 0 && validationResult.errors.length === 0);
    console.log('validationResult:', validationResult);

    const isValid = await validate();
    console.log('Validation result:', isValid);

    if (!isValid) {
      toast.error('Please fix validation errors before sending');
      return;
    }

    // Removed confirm dialog as it was being auto-cancelled
    // TODO: Add a proper React-based confirmation modal later

    try {
      let poIdToSend = po.poId;

      if (!po.poId) {
        console.log('Saving draft first...');
        const savedPO = await saveDraft();
        poIdToSend = savedPO.id;
        console.log('Draft saved with ID:', poIdToSend);
      }

      console.log('Sending PO with ID:', poIdToSend);
      const result = await sendPO({ channel: 'email' }, poIdToSend);
      console.log('Send result:', result);
      toast.success(`PO sent successfully at ${new Date().toLocaleTimeString()}`);

      // Redirect to orders list
      setTimeout(() => {
        router.push('/orders/pending');
      }, 1500);
    } catch (error: any) {
      toast.error(error.message || 'Failed to send PO');
    }
  };

  const handleClearDraft = () => {
    if (confirm('Are you sure you want to clear this draft? All unsaved changes will be lost.')) {
      clearDraft();
      toast.success('Draft cleared successfully');
      // If we're editing an existing PO, redirect to new PO page
      if (poId) {
        router.push('/orders/new-po');
      }
    }
  };

  const canSend = po.supplier && po.lines.length > 0 && validationResult.errors.length === 0;
  const needsApproval = po.total > (po.approvalThreshold || 50000);
  const formatCurrency = (amount: number | string) => `₹${Number(amount || 0).toFixed(2)}`;

  return (
    <div className={`h-screen flex flex-col overflow-hidden transition-colors ${isPremium ? 'bg-slate-50' : 'bg-gray-50/50'}`}>
      {/* Fixed Top Section: Header & Validation */}
      <div className="w-full max-w-[1800px] mx-auto px-6 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">New Purchase Order</h1>
            <p className="text-sm text-gray-500 mt-1">Create and send orders to suppliers</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(po.lines.length > 0 || po.supplier) && (
              <button
                onClick={handleClearDraft}
                className="p-2.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-red-50 hover:border-red-200 hover:text-red-600 transition-colors"
                title="Clear Draft"
              >
                <FiTrash2 size={20} />
              </button>
            )}
            <SupplierSelect value={po.supplier} onChange={setSupplier} />
            <button
              onClick={() => setShowSuggestions(!showSuggestions)}
              className={`p-2.5 rounded-lg border transition-colors ${showSuggestions ? 'bg-emerald-50 border-emerald-200 text-emerald-600' : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'
                }`}
              title="Toggle Suggestions Panel"
            >
              <FiLayout size={20} />
            </button>
          </div>
        </div>

        {/* Validation Messages */}
        {validationResult.errors.length > 0 && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl animate-in fade-in slide-in-from-top-2 flex items-start gap-3">
            <FiAlertCircle className="text-red-600 mt-0.5 shrink-0" size={18} />
            <div>
              <h3 className="text-sm font-medium text-red-800">Please fix the following errors:</h3>
              <ul className="mt-1 text-sm text-red-700 list-disc list-inside">
                {validationResult.errors.map((error, i) => (
                  <li key={i}>{error}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Independently Scrollable Body Sections */}
      <div className="flex-1 flex overflow-hidden min-h-0 w-full max-w-[1800px] mx-auto px-6 gap-6 py-2">
        {/* Left Column - Main Table Area */}
        <div className="flex-1 overflow-y-auto min-w-0 pr-2 scrollbar-thin scrollbar-thumb-gray-200 hover:scrollbar-thumb-gray-300">
          <LineItemTable
            lines={po.lines}
            onAddLine={addLine}
            onUpdateLine={updateLine}
            onRemoveLine={removeLine}
            supplier={po.supplier}
            subtotal={po.subtotal}
            total={po.total}
            taxBreakdown={po.taxBreakdown}
          />
        </div>

        {/* Right Column - Sidebar (Scrollable only if content overflows) */}
        <div className="w-[400px] flex-shrink-0 overflow-y-auto space-y-6 pr-2 scrollbar-thin scrollbar-thumb-gray-200 hover:scrollbar-thumb-gray-300">
          {/* Quick Actions Sidebar Card - AT TOP */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/50">
              <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                Quick Actions
              </h3>
            </div>
            <div className="p-2 space-y-1">
              <button
                onClick={() => setActiveModal('recent')}
                className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50 hover:text-emerald-600 rounded-lg transition-all group"
              >
                <FiClock className="h-4 w-4 text-gray-400 group-hover:text-emerald-500" />
                Recent POs
              </button>
              <button
                onClick={() => setActiveModal('catalog')}
                className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50 hover:text-emerald-600 rounded-lg transition-all group"
              >
                <FiSearch className="h-4 w-4 text-gray-400 group-hover:text-emerald-500" />
                Supplier Catalog
              </button>
              <button
                onClick={() => setActiveModal('template')}
                className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50 hover:text-emerald-600 rounded-lg transition-all group"
              >
                <FiUpload className="h-4 w-4 text-gray-400 group-hover:text-emerald-500" />
                Bulk Import
              </button>
            </div>
          </div>

          {/* Suggestions Panel - AT TOP */}
          {showSuggestions && (
            <SuggestionsPanel
              suggestions={suggestions}
              isLoading={suggestionsLoading}
              onAddItem={addLine}
              storeId={storeId}
              onRefresh={() => {
                setSuggestionsLoading(true);
                loadSuggestions().finally(() => setSuggestionsLoading(false));
              }}
            />
          )}

          {/* Order Summary - Premium Card */}
          <POSummary po={po} />

          {/* Delivery Details */}
          <DeliveryCard
            storeAddress={storeAddress}
            deliveryDate={po.expectedDeliveryDate || ''}
            notes={po.notes || ''}
            onDeliveryDateChange={(date) => setPO(prev => ({ ...prev, expectedDeliveryDate: date }))}
            onNotesChange={(notes) => setPO(prev => ({ ...prev, notes }))}
          />

          {/* Attachments */}
          <AttachmentUploader
            poId={po.poId}
            attachments={(po.attachments || []) as any}
            onUpload={(attachment) => {
              setPO(prev => ({
                ...prev,
                attachments: [...(prev.attachments || []), attachment as any]
              } as any));
            }}
            onRemove={(attachmentId) => {
              setPO(prev => ({
                ...prev,
                attachments: (prev.attachments || []).filter((att: any) => att.id !== attachmentId)
              } as any));
            }}
          />
        </div>
      </div>

      {/* Fixed Bottom Section: Footer */}
      <div className={`mt-auto border-t border-gray-200 transition-all z-30 ${isPremium
        ? 'bg-white/80 backdrop-blur-xl shadow-[0_-4px_20px_-4px_rgba(0,0,0,0.05)]'
        : 'bg-white shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]'
        }`}>
        <div className="max-w-[1800px] mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-8">
            <div>
              <div className="text-sm text-gray-500">Total Amount</div>
              <div className="text-2xl font-bold text-gray-900">{formatCurrency(po.total)}</div>
            </div>
            <div className="h-8 w-px bg-gray-200"></div>
            <div className="text-sm text-gray-500">
              {po.lines.length} items • {formatCurrency(po.subtotal)} subtotal
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleSaveDraft}
              disabled={loading}
              className="flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-all"
            >
              <FiSave size={16} />
              Save Draft
            </button>

            {needsApproval ? (
              <button
                onClick={handleRequestApproval}
                disabled={loading || !canSend}
                className="flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 shadow-sm transition-all"
              >
                Request Approval
              </button>
            ) : (
              <button
                onClick={handleSendPO}
                disabled={loading || !canSend}
                className="flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 shadow-sm transition-all"
              >
                <FiSend size={16} />
                Send Order
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Modals outside main flow */}
      <QuickActionsModals
        storeId={storeId}
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        onDuplicatePO={(duplicatedPO) => {
          if (duplicatedPO.items) {
            duplicatedPO.items.forEach((item: any) => {
              addLine({
                drugId: item.drugId,
                description: item.drug?.name || item.name,
                qty: item.qty,
                packUnit: item.packUnit,
                packSize: item.packSize,
                unit: item.unit,
                pricePerUnit: item.pricePerUnit,
                gstPercent: item.gstPercent,
                discountPercent: item.discountPercent,
                isGstInclusive: item.isGstInclusive || false
              });
            });
            toast.success('Items duplicated from previous PO');
          }
          setActiveModal(null);
        }}
        onAddCatalogItem={(item) => {
          addLine({
            drugId: item.id,
            description: item.name,
            qty: 1,
            packUnit: item.packUnit || 'Strip',
            packSize: item.packSize ? Number(item.packSize) : 1,
            unit: 'strip',
            pricePerUnit: item.purchaseRate || 0,
            gstPercent: item.gstRate || 12,
            discountPercent: 0,
            isGstInclusive: false
          });
          setActiveModal(null);
        }}
        onImportItems={(items) => {
          items.forEach(item => {
            addLine({
              drugId: '',
              description: item.description,
              qty: item.qty,
              packUnit: 'Strip',
              packSize: 10,
              unit: 'strip',
              pricePerUnit: item.pricePerUnit,
              gstPercent: 12,
              discountPercent: 0,
              isGstInclusive: false
            });
          });
          setActiveModal(null);
        }}
        selectedSupplierId={po.supplier?.id}
      />
    </div>
  );
}
