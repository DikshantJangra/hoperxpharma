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
import { FiLayout, FiSave, FiSend, FiAlertCircle, FiTrash2, FiClock, FiSearch, FiUpload, FiPackage } from 'react-icons/fi';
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
  const [showSidebar, setShowSidebar] = useState(true);
  const [isLoadingPO, setIsLoadingPO] = useState(!!poId);
  const [activeModal, setActiveModal] = useState<'recent' | 'catalog' | 'template' | null>(null);
  // Initialize loading to TRUE if we are creating a new PO (no poId), so we see skeleton immediately
  const [suggestionsLoading, setSuggestionsLoading] = useState(!poId);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<'recent' | 'catalog' | 'template' | 'drafts' | 'inventory' | null>(null);
  const [recentPOs, setRecentPOs] = useState<any[]>([]);
  const [draftPOs, setDraftPOs] = useState<any[]>([]);
  const [inventoryItems, setInventoryItems] = useState<any[]>([]);
  const [catalogItems, setCatalogItems] = useState<any[]>([]);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [draftSearch, setDraftSearch] = useState('');
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventorySearchTimeout, setInventorySearchTimeout] = useState<NodeJS.Timeout | null>(null);
  const [loadingRecent, setLoadingRecent] = useState(false);
  const [loadingDrafts, setLoadingDrafts] = useState(false);
  const [loadingInventory, setLoadingInventory] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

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

  const loadRecentPOs = async () => {
    setLoadingRecent(true);
    try {
      const result = await apiClient.get(`/purchase-orders?limit=10`);
      const list = Array.isArray(result) ? result : (Array.isArray(result?.data) ? result.data : (result?.data?.data || []));
      setRecentPOs(list);
    } catch (error) {
      console.error('Failed to load recent POs:', error);
      toast.error('Failed to load recent POs');
    } finally {
      setLoadingRecent(false);
    }
  };

  const loadCatalog = async () => {
    setLoadingCatalog(true);
    try {
      const params = new URLSearchParams({
        storeId: storeId,
        limit: '50'
      });
      
      if (po.supplier?.id) {
        params.append('supplierId', po.supplier.id);
      }
      
      const result = await apiClient.get(`/drugs?${params.toString()}`);
      const list = Array.isArray(result) ? result : (Array.isArray(result?.data) ? result.data : (result?.data?.data || []));
      setCatalogItems(list);
    } catch (error) {
      console.error('Failed to load catalog:', error);
      // Silent fail for catalog
    } finally {
      setLoadingCatalog(false);
    }
  };

  const loadDrafts = async () => {
    setLoadingDrafts(true);
    try {
      const params = new URLSearchParams({
        storeId: storeId,
        status: 'DRAFT',
        limit: '20'
      });
      
      const result = await apiClient.get(`/purchase-orders?${params.toString()}`);
      const list = Array.isArray(result) ? result : (Array.isArray(result?.data) ? result.data : (result?.data?.data || []));
      setDraftPOs(list);
    } catch (error) {
      console.error('Failed to load drafts:', error);
      toast.error('Failed to load draft POs');
    } finally {
      setLoadingDrafts(false);
    }
  };

  const loadInventory = async (searchQuery: string = '') => {
    setLoadingInventory(true);
    try {
      // Only fetch 10 items initially, or search if query provided
      const params = new URLSearchParams({
        limit: '10',
        sortBy: 'totalStock',
        sortOrder: 'asc'
      });
      
      if (searchQuery) {
        params.append('search', searchQuery);
      }
      
      const result = await apiClient.get(`/inventory/drugs?${params.toString()}`);
      const inventoryData = Array.isArray(result) ? result : (Array.isArray(result?.data) ? result.data : (result?.data?.data || []));
      
      // Transform and enrich inventory data
      const enrichedInventory = inventoryData.map((drug: any) => {
        const currentStock = Number(drug.totalStock || 0);
        const reorderLevel = Number(drug.lowStockThreshold || 10);
        const isLowStock = currentStock <= reorderLevel;
        const suggestedQty = isLowStock ? Math.max(reorderLevel * 2 - currentStock, 1) : 1;
        
        // Get the most recent batch for pricing and batch info
        const latestBatch = drug.batches?.[0];
        
        return {
          id: drug.id,
          drugId: drug.id,
          drugName: drug.name,
          manufacturer: drug.manufacturer,
          strength: drug.strength,
          currentStock,
          reorderLevel,
          isLowStock,
          suggestedQty,
          lastPurchasePrice: latestBatch ? Number(latestBatch.purchaseRate || latestBatch.purchasePrice || 0) : 0,
          mrp: latestBatch ? Number(latestBatch.mrp || 0) : 0,
          batchNumber: latestBatch?.batchNumber || '',
          expiryDate: latestBatch?.expiryDate || '',
          supplierId: latestBatch?.supplierId || '',
          packUnit: drug.defaultUnit || latestBatch?.receivedUnit || 'Strip',
          packSize: latestBatch?.unitsPerPack || latestBatch?.tabletsPerStrip || 1,
          gstRate: drug.gstRate !== undefined && drug.gstRate !== null ? drug.gstRate : 12,
          hsnCode: drug.hsnCode || ''
        };
      });
      
      // Sort by low stock first (only if not searching)
      if (!searchQuery) {
        enrichedInventory.sort((a: any, b: any) => {
          if (a.isLowStock && !b.isLowStock) return -1;
          if (!a.isLowStock && b.isLowStock) return 1;
          return 0;
        });
      }
      
      setInventoryItems(enrichedInventory);
    } catch (error) {
      console.error('Failed to load inventory:', error);
      toast.error('Failed to load inventory');
    } finally {
      setLoadingInventory(false);
    }
  };

  const handleDropdownToggle = (dropdown: 'recent' | 'catalog' | 'template' | 'drafts' | 'inventory') => {
    if (activeDropdown === dropdown) {
      setActiveDropdown(null);
    } else {
      setActiveDropdown(dropdown);
      if (dropdown === 'recent' && recentPOs.length === 0) {
        loadRecentPOs();
      } else if (dropdown === 'catalog' && catalogItems.length === 0) {
        loadCatalog();
      } else if (dropdown === 'drafts' && draftPOs.length === 0) {
        loadDrafts();
      } else if (dropdown === 'inventory' && inventoryItems.length === 0) {
        loadInventory();
      }
    }
  };

  const handleDuplicatePO = (duplicatedPO: any) => {
    if (duplicatedPO.items) {
      duplicatedPO.items.forEach((item: any) => {
        addLine({
          drugId: item.drugId,
          description: item.drug?.name || item.name,
          qty: item.qty || item.quantity,
          packUnit: item.packUnit,
          packSize: item.packSize,
          unit: item.unit,
          pricePerUnit: item.pricePerUnit || item.unitPrice,
          gstPercent: item.gstPercent,
          discountPercent: item.discountPercent,
          isGstInclusive: item.isGstInclusive || false
        });
      });
      toast.success('Items duplicated from previous PO');
      setActiveDropdown(null);
    }
  };

  const handleAddCatalogItem = (item: any) => {
    addLine({
      drugId: item.id,
      description: item.name,
      qty: 1,
      packUnit: item.packUnit || 'Strip',
      packSize: item.packSize ? Number(item.packSize) : 1,
      unit: 'strip',
      pricePerUnit: item.purchaseRate || 0,
      gstPercent: item.gstRate !== undefined && item.gstRate !== null ? item.gstRate : 12,
      discountPercent: 0,
      isGstInclusive: false
    });
    toast.success('Item added');
  };

  const handleAddFromInventory = (item: any) => {
    // Build notes with batch reference info for receiving process
    const batchInfo = item.batchNumber 
      ? `Reorder from batch: ${item.batchNumber}${item.expiryDate ? ` (Exp: ${new Date(item.expiryDate).toLocaleDateString()})` : ''}`
      : 'Reorder from existing inventory';
    
    // Use price per base unit directly (per tablet/ml/gm)
    const packSize = item.packSize ? Number(item.packSize) : 1;
    const pricePerBaseUnit = item.lastPurchasePrice || 0; // Already per base unit
    
    addLine({
      drugId: item.drugId,
      description: item.drugName,
      qty: item.suggestedQty || 1,
      packUnit: item.packUnit || 'Strip',
      packSize: packSize,
      unit: (item.packUnit || 'strip').toLowerCase(),
      pricePerUnit: pricePerBaseUnit, // Store as per base unit (per tablet)
      gstPercent: item.gstRate !== undefined && item.gstRate !== null ? item.gstRate : 12,
      discountPercent: 0,
      isGstInclusive: false,
      // Add reference info in notes for receiving process
      notes: batchInfo,
      // Store last purchase price for reference
      lastPurchasePrice: item.lastPurchasePrice || 0,
      // Add current stock for context
      currentStock: item.currentStock,
      // Add reorder reason
      reorderReason: item.isLowStock ? 'Low Stock Alert' : 'Inventory Reorder'
    });
    
    const message = item.isLowStock 
      ? `Added ${item.drugName} (Low Stock: ${item.currentStock}/${item.reorderLevel})`
      : `Added ${item.drugName} from inventory`;
    
    toast.success(message);
  };

  const handleInventorySearch = (searchValue: string) => {
    setInventorySearch(searchValue);
    
    // Clear existing timeout
    if (inventorySearchTimeout) {
      clearTimeout(inventorySearchTimeout);
    }
    
    // Debounce search - wait 300ms after user stops typing
    const timeout = setTimeout(() => {
      loadInventory(searchValue);
    }, 300);
    
    setInventorySearchTimeout(timeout);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const lines = text.split('\n');
      const items = lines.slice(1).map(line => {
        const [name, quantity, price] = line.split(',');
        if (!name) return null;
        return {
          description: name.trim(),
          qty: Number(quantity) || 1,
          pricePerUnit: Number(price) || 0
        };
      }).filter(Boolean);

      items.forEach(item => {
        if (item) {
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
        }
      });

      setActiveDropdown(null);
      toast.success(`Imported ${items.length} items`);
    };
    reader.readAsText(file);
  };

  const downloadTemplate = () => {
    const content = "Item Name,Quantity,Target Price\nParacetamol 500mg,100,2.50\nAmoxicillin 250mg,50,5.00";
    const blob = new Blob([content], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = "po_template.csv";
    a.click();
  };

  const filteredCatalogItems = catalogItems.filter(item =>
    item.name.toLowerCase().includes(catalogSearch.toLowerCase())
  );

  const filteredDraftPOs = draftPOs.filter(draft => {
    const searchLower = draftSearch.toLowerCase();
    return (
      draft.poNumber?.toLowerCase().includes(searchLower) ||
      draft.supplier?.name?.toLowerCase().includes(searchLower) ||
      draft.notes?.toLowerCase().includes(searchLower)
    );
  });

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

    setIsSending(true);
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
      setIsSending(false); // Re-enable buttons on error
    }
    // Don't reset isSending on success since we're redirecting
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
              onClick={() => setShowSidebar(!showSidebar)}
              className={`p-2.5 rounded-lg border transition-colors ${showSidebar ? 'bg-emerald-50 border-emerald-200 text-emerald-600' : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'
                }`}
              title="Toggle Sidebar"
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
                {validationResult.errors.map((error: any, i) => (
                  <li key={i}>{typeof error === 'string' ? error : error?.message || JSON.stringify(error)}</li>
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
        {showSidebar && (
          <div className="w-[400px] flex-shrink-0 overflow-y-auto space-y-6 pr-2 scrollbar-thin scrollbar-thumb-gray-200 hover:scrollbar-thumb-gray-300 animate-in slide-in-from-right duration-200">
          {/* Quick Actions Sidebar Card - AT TOP */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/50">
              <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                Quick Actions
              </h3>
            </div>
            <div className="p-2 space-y-1">
              <button
                onClick={() => handleDropdownToggle('inventory')}
                className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-all group ${
                  activeDropdown === 'inventory'
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-emerald-600'
                }`}
              >
                <FiPackage className={`h-4 w-4 ${activeDropdown === 'inventory' ? 'text-emerald-500' : 'text-gray-400 group-hover:text-emerald-500'}`} />
                From Inventory
              </button>
              <button
                onClick={() => handleDropdownToggle('drafts')}
                className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-all group ${
                  activeDropdown === 'drafts'
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-emerald-600'
                }`}
              >
                <FiSave className={`h-4 w-4 ${activeDropdown === 'drafts' ? 'text-emerald-500' : 'text-gray-400 group-hover:text-emerald-500'}`} />
                Draft POs
              </button>
              <button
                onClick={() => handleDropdownToggle('recent')}
                className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-all group ${
                  activeDropdown === 'recent'
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-emerald-600'
                }`}
              >
                <FiClock className={`h-4 w-4 ${activeDropdown === 'recent' ? 'text-emerald-500' : 'text-gray-400 group-hover:text-emerald-500'}`} />
                Recent POs
              </button>
              <button
                onClick={() => handleDropdownToggle('catalog')}
                className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-all group ${
                  activeDropdown === 'catalog'
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-emerald-600'
                }`}
              >
                <FiSearch className={`h-4 w-4 ${activeDropdown === 'catalog' ? 'text-emerald-500' : 'text-gray-400 group-hover:text-emerald-500'}`} />
                Supplier Catalog
              </button>
              <button
                onClick={() => handleDropdownToggle('template')}
                className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-all group ${
                  activeDropdown === 'template'
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-emerald-600'
                }`}
              >
                <FiUpload className={`h-4 w-4 ${activeDropdown === 'template' ? 'text-emerald-500' : 'text-gray-400 group-hover:text-emerald-500'}`} />
                Bulk Import
              </button>
            </div>

            {/* Dropdown Content in Sidebar */}
            {activeDropdown && (
              <div className="border-t border-gray-100 max-h-[400px] overflow-hidden flex flex-col animate-in slide-in-from-top-2 duration-200">
                {activeDropdown === 'drafts' && (
                  <>
                    <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/50">
                      <h3 className="text-xs font-semibold text-gray-900 mb-2">Draft Purchase Orders</h3>
                      <div className="relative">
                        <FiSearch className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" size={12} />
                        <input
                          type="text"
                          placeholder="Search drafts..."
                          value={draftSearch}
                          onChange={(e) => setDraftSearch(e.target.value)}
                          className="w-full pl-7 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
                        />
                      </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-3">
                      {loadingDrafts ? (
                        <div className="flex justify-center py-8">
                          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-emerald-600"></div>
                        </div>
                      ) : filteredDraftPOs.length === 0 ? (
                        <p className="text-center text-gray-500 py-8 text-xs">
                          {draftSearch ? 'No drafts match your search' : 'No draft POs found'}
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {filteredDraftPOs.map((draft) => (
                            <div key={draft.id} className="border border-gray-200 rounded-lg p-2.5 hover:border-emerald-300 transition-colors">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0">
                                  <div className="font-medium text-gray-900 text-xs truncate">
                                    {draft.poNumber || 'Untitled Draft'}
                                  </div>
                                  <div className="text-[10px] text-gray-500 mt-0.5">
                                    {new Date(draft.updatedAt || draft.createdAt).toLocaleDateString()} • {new Date(draft.updatedAt || draft.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </div>
                                  {draft.supplier?.name && (
                                    <div className="text-[10px] text-gray-600 mt-1">
                                      {draft.supplier.name}
                                    </div>
                                  )}
                                  <div className="text-[10px] text-gray-500 mt-0.5">
                                    {draft.items?.length || 0} items • ₹{draft.total || 0}
                                  </div>
                                </div>
                                <button
                                  onClick={() => {
                                    router.push(`/orders/new-po?id=${draft.id}`);
                                    setActiveDropdown(null);
                                  }}
                                  className="px-2 py-1 bg-emerald-600 text-white text-[10px] rounded hover:bg-emerald-700 flex items-center gap-1 transition-colors flex-shrink-0"
                                >
                                  <FiSearch className="w-3 h-3" />
                                  Load
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {activeDropdown === 'recent' && (
                  <>
                    <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/50">
                      <h3 className="text-xs font-semibold text-gray-900">Recent Purchase Orders</h3>
                    </div>
                    <div className="flex-1 overflow-y-auto p-3">
                      {loadingRecent ? (
                        <div className="flex justify-center py-8">
                          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-emerald-600"></div>
                        </div>
                      ) : recentPOs.length === 0 ? (
                        <p className="text-center text-gray-500 py-8 text-xs">No recent purchase orders found</p>
                      ) : (
                        <div className="space-y-2">
                          {recentPOs.map((po) => (
                            <div key={po.id} className="border border-gray-200 rounded-lg p-2.5 hover:border-emerald-300 transition-colors">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0">
                                  <div className="font-medium text-gray-900 text-xs truncate">
                                    {po.poNumber}
                                  </div>
                                  <div className="text-[10px] text-gray-500 mt-0.5">
                                    {new Date(po.createdAt).toLocaleDateString()}
                                  </div>
                                  <div className="text-[10px] text-gray-600 mt-1">
                                    {po.supplier?.name}
                                  </div>
                                  <div className="text-[10px] text-gray-500">
                                    {po.items?.length || 0} items • ₹{po.total}
                                  </div>
                                </div>
                                <button
                                  onClick={() => handleDuplicatePO(po)}
                                  className="px-2 py-1 bg-white border border-gray-300 text-gray-700 text-[10px] rounded hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-600 flex items-center gap-1 transition-colors flex-shrink-0"
                                >
                                  <FiUpload className="w-3 h-3" />
                                  Dup
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {activeDropdown === 'catalog' && (
                  <>
                    <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/50">
                      <h3 className="text-xs font-semibold text-gray-900 mb-2">
                        {po.supplier?.id ? 'Supplier Catalog' : 'Drug Catalog'}
                      </h3>
                      <div className="relative">
                        <FiSearch className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" size={12} />
                        <input
                          type="text"
                          placeholder="Search items..."
                          value={catalogSearch}
                          onChange={(e) => setCatalogSearch(e.target.value)}
                          className="w-full pl-7 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
                        />
                      </div>
                      {!po.supplier?.id && (
                        <p className="text-[10px] text-yellow-600 mt-2">
                          Tip: Select a supplier first
                        </p>
                      )}
                    </div>
                    <div className="flex-1 overflow-y-auto p-3">
                      {loadingCatalog ? (
                        <div className="flex justify-center py-8">
                          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-emerald-600"></div>
                        </div>
                      ) : filteredCatalogItems.length === 0 ? (
                        <p className="text-center text-gray-500 py-8 text-xs">No items found</p>
                      ) : (
                        <div className="space-y-2">
                          {filteredCatalogItems.map((item) => (
                            <div key={item.id} className="flex items-center justify-between p-2 border border-gray-100 rounded-lg hover:bg-gray-50">
                              <div className="flex-1 min-w-0">
                                <div className="font-medium text-gray-900 text-xs truncate">{item.name}</div>
                                <div className="text-[10px] text-gray-500">{item.strength} • {item.type}</div>
                              </div>
                              <button
                                onClick={() => handleAddCatalogItem(item)}
                                className="text-emerald-600 hover:text-emerald-700 text-[10px] font-medium ml-2 flex-shrink-0"
                              >
                                Add
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {activeDropdown === 'template' && (
                  <>
                    <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/50">
                      <h3 className="text-xs font-semibold text-gray-900">Import Template</h3>
                    </div>
                    <div className="p-4 text-center space-y-3">
                      <div className="mx-auto w-10 h-10 bg-emerald-50 rounded-full flex items-center justify-center">
                        <FiUpload className="w-5 h-5 text-emerald-600" />
                      </div>

                      <div>
                        <h4 className="text-gray-900 font-medium text-xs">Upload CSV File</h4>
                        <p className="text-gray-500 text-[10px] mt-1">
                          Upload a CSV with order items
                        </p>
                      </div>

                      <div className="flex flex-col gap-2">
                        <button
                          onClick={downloadTemplate}
                          className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 flex items-center justify-center gap-1.5 text-[10px]"
                        >
                          <FiSave className="w-3 h-3" />
                          Download Template
                        </button>
                        <label className="w-full px-3 py-1.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 cursor-pointer flex items-center justify-center gap-1.5 text-[10px]">
                          <FiUpload className="w-3 h-3" />
                          Select File
                          <input type="file" accept=".csv" className="hidden" onChange={handleFileUpload} />
                        </label>
                      </div>

                      <div className="bg-gray-50 p-2 rounded-lg text-left text-[10px] text-gray-600">
                        <p className="font-medium mb-1">Format:</p>
                        <ul className="list-disc pl-3 space-y-0.5">
                          <li>Item Name, Quantity, Price</li>
                          <li>"Dolo 650, 10, 30.5"</li>
                        </ul>
                      </div>
                    </div>
                  </>
                )}

                {activeDropdown === 'inventory' && (
                  <>
                    <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/50">
                      <h3 className="text-xs font-semibold text-gray-900 mb-2">From Inventory</h3>
                      <div className="relative">
                        <FiSearch className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" size={12} />
                        <input
                          type="text"
                          placeholder="Search inventory..."
                          value={inventorySearch}
                          onChange={(e) => handleInventorySearch(e.target.value)}
                          className="w-full pl-7 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
                        />
                      </div>
                      <p className="text-[10px] text-gray-500 mt-2">
                        Reorder items from your existing inventory
                      </p>
                    </div>
                    <div className="flex-1 overflow-y-auto p-3">
                      {loadingInventory ? (
                        <div className="flex justify-center py-8">
                          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-emerald-600"></div>
                        </div>
                      ) : inventoryItems.length === 0 ? (
                        <p className="text-center text-gray-500 py-8 text-xs">
                          {inventorySearch ? 'No items match your search' : 'No inventory items found'}
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {inventoryItems.map((item) => (
                            <div 
                              key={item.id} 
                              className={`border rounded-lg p-2.5 transition-colors ${
                                item.isLowStock 
                                  ? 'border-red-200 bg-red-50/30 hover:border-red-300' 
                                  : 'border-gray-200 hover:border-emerald-300'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <div className="font-medium text-gray-900 text-xs truncate">
                                      {item.drugName}
                                    </div>
                                    {item.isLowStock && (
                                      <span className="px-1.5 py-0.5 bg-red-100 text-red-700 text-[9px] font-bold rounded uppercase">
                                        Low
                                      </span>
                                    )}
                                  </div>
                                  {item.strength && (
                                    <div className="text-[10px] text-gray-500 mt-0.5">
                                      {item.strength}
                                    </div>
                                  )}
                                  {item.manufacturer && (
                                    <div className="text-[10px] text-gray-500">
                                      {item.manufacturer}
                                    </div>
                                  )}
                                  <div className="flex items-center gap-3 mt-1.5 text-[10px]">
                                    <div className={item.isLowStock ? 'text-red-600 font-medium' : 'text-gray-600'}>
                                      Stock: {item.currentStock}
                                    </div>
                                    <div className="text-gray-400">•</div>
                                    <div className="text-gray-600">
                                      Reorder: {item.reorderLevel}
                                    </div>
                                    {item.lastPurchasePrice > 0 && (
                                      <>
                                        <div className="text-gray-400">•</div>
                                        <div className="text-gray-600">
                                          ₹{item.lastPurchasePrice.toFixed(2)}
                                        </div>
                                      </>
                                    )}
                                  </div>
                                  {item.batchNumber && (
                                    <div className="text-[9px] text-gray-400 mt-0.5">
                                      Batch: {item.batchNumber}
                                    </div>
                                  )}
                                </div>
                                <button
                                  onClick={() => handleAddFromInventory(item)}
                                  className={`px-2 py-1 text-white text-[10px] rounded flex items-center gap-1 transition-colors flex-shrink-0 ${
                                    item.isLowStock
                                      ? 'bg-red-600 hover:bg-red-700'
                                      : 'bg-emerald-600 hover:bg-emerald-700'
                                  }`}
                                >
                                  <FiPackage className="w-3 h-3" />
                                  Add {item.isLowStock && `(${item.suggestedQty})`}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Suggestions Panel */}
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
        <POSummary po={po} />
          </div>
        )}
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
              disabled={loading || isSending}
              className="flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              <FiSave size={16} />
              Save Draft
            </button>

            {needsApproval ? (
              <button
                onClick={handleRequestApproval}
                disabled={loading || !canSend || isSending}
                className="flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-all"
              >
                Request Approval
              </button>
            ) : (
              <button
                onClick={handleSendPO}
                disabled={loading || !canSend || isSending}
                className="flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-all"
              >
                <FiSend size={16} />
                {isSending ? 'Sending...' : 'Send Order'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Modals removed - now using inline dropdowns */}
    </div>
  );
}
