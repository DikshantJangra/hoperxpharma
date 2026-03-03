'use client';

import { useState, useEffect } from 'react';
import { FiSearch, FiPlus, FiX } from 'react-icons/fi';
import AdjustmentTable from './AdjustmentTable';
import AdjustmentSummary from './AdjustmentSummary';
import ConfirmationModal from './ConfirmationModal';
import { useStoreSettings } from '@/hooks/useStoreSettings';
import { inventoryApi } from '@/lib/api/inventory';
import { scanApi } from '@/lib/api/scan';
import { useBarcodeScanner } from '@/hooks/useBarcodeScanner';
import { toast } from 'sonner';

const SearchResultSkeleton = () => (
  <div className="p-3 animate-pulse border-b border-[#f1f5f9] last:border-0">
    <div className="flex items-center justify-between">
      <div className='space-y-1'>
        <div className="h-4 bg-gray-200 rounded w-48"></div>
        <div className="h-3 bg-gray-100 rounded w-32"></div>
      </div>
      <div className="h-8 w-16 bg-gray-200 rounded-lg"></div>
    </div>
  </div>
)

export default function NewAdjustment() {
  const { allowNegativeStock } = useStoreSettings();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [adjustmentItems, setAdjustmentItems] = useState<any[]>([]);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Real Search Logic
  useEffect(() => {
    const timer = setTimeout(async () => {
      if (searchQuery.length >= 2) {
        setIsLoading(true);
        try {
          // Use searchForPOS which is batch-aware and returns enriched data
          const response = await inventoryApi.searchForPOS(searchQuery);
          const results = Array.isArray(response) ? response : (response?.data || []);
          setSearchResults(results);
        } catch (error) {
          console.error('Search error:', error);
          toast.error('Failed to search inventory');
        } finally {
          setIsLoading(false);
        }
      } else {
        setSearchResults([]);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleScan = async (barcode: string) => {
    const toastId = toast.loading('Scanning batch...');
    try {
      const scannedItem = await scanApi.processScan(barcode);
      toast.dismiss(toastId);

      if (scannedItem) {
        addItem(scannedItem);
        toast.success(`Added ${scannedItem.drugName} (Batch: ${scannedItem.batchNumber})`);
      }
    } catch (error: any) {
      toast.dismiss(toastId);
      toast.error(error.message || 'Scan failed');
    }
  };

  useBarcodeScanner({
    onScan: handleScan
  });

  const addItem = (item: any) => {
    // Check if already in list (match batchId if present)
    const existingIndex = adjustmentItems.findIndex(i =>
      i.id === (item.id || item.drugId) && (item.batchId ? i.batchId === item.batchId : true)
    );

    if (existingIndex >= 0) {
      toast.warning(`${item.name || item.drugName} already added to adjustment list`);
      return;
    }

    setAdjustmentItems(prev => [...prev, {
      id: item.id || item.drugId,
      name: item.name || item.drugName,
      pack: item.pack || item.form || 'Unit',
      sku: item.sku || item.batchNumber || 'N/A',
      batchId: item.batchId || null,
      batchNumber: item.batchNumber || null,
      currentQty: Number(item.totalStock || item.baseUnitQuantity || 0),
      newQty: Number(item.totalStock || item.baseUnitQuantity || 0),
      delta: 0,
      reason: '',
      evidence: null,
      unit: item.baseUnit || item.unit || 'Units',
    }]);
    setSearchQuery('');
    setSearchResults([]);
  };

  const updateItem = (index: number, updates: any) => {
    setAdjustmentItems(prev => prev.map((item, i) => {
      if (i === index) {
        const updated = { ...item, ...updates };
        if ('newQty' in updates || 'currentQty' in updates) {
          updated.delta = updated.newQty - updated.currentQty;
        }
        return updated;
      }
      return item;
    }));
  };

  const removeItem = (index: number) => {
    setAdjustmentItems(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = () => {
    if (adjustmentItems.length > 0 && adjustmentItems.every(item => item.reason)) {
      setShowConfirmation(true);
    }
  };

  return (
    <>
      <div className="h-full flex flex-col">
        {/* Search Section */}
        <div className="p-6 bg-white border-b border-[#e2e8f0]">
          <div className="max-w-2xl">
            <label className="text-sm font-medium text-[#64748b] mb-2 block">
              Search Item / SKU / Barcode / Batch ID
            </label>
            <div className="relative">
              <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#94a3b8]" />
              <input
                id="adjust-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Type to search... (/)"
                className="w-full pl-10 pr-4 py-3 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0ea5a3]"
                disabled={isLoading}
              />
            </div>

            {/* Search Results */}
            {isLoading ? (
              <div className="mt-2 bg-white border border-[#e2e8f0] rounded-lg shadow-lg max-h-64 overflow-y-auto">
                <SearchResultSkeleton />
                <SearchResultSkeleton />
                <SearchResultSkeleton />
              </div>
            ) : searchResults.length > 0 && (
              <div className="mt-2 bg-white border border-[#e2e8f0] rounded-lg shadow-lg max-h-64 overflow-y-auto">
                {searchResults.map((item) => (
                  <div
                    key={item.batchId ? `${item.id}-${item.batchId}` : item.id}
                    onClick={() => addItem(item)}
                    className="p-3 hover:bg-[#f8fafc] cursor-pointer border-b border-[#f1f5f9] last:border-0"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium text-[#0f172a]">{item.name}</div>
                        <div className="text-xs text-[#64748b] mt-0.5">
                          {item.form} • Batch: {item.batchNumber || 'N/A'} • Stock: {item.totalStock}
                        </div>
                      </div>
                      <button className="px-3 py-1.5 bg-[#0ea5a3] text-white rounded-lg text-sm hover:bg-[#0d9391] flex items-center gap-1" disabled={isLoading}>
                        <FiPlus className="w-3 h-3" />
                        Add
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Adjustment Table */}
        <div className="flex-1 overflow-y-auto p-6">
          {adjustmentItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full">
              <div className="w-16 h-16 bg-[#f1f5f9] rounded-full flex items-center justify-center mb-3">
                <FiSearch className="w-8 h-8 text-[#94a3b8]" />
              </div>
              <p className="text-[#64748b] text-sm">Search and add items to adjust</p>
              <p className="text-[#94a3b8] text-xs mt-1">Press / to focus search</p>
            </div>
          ) : (
            <AdjustmentTable
              items={adjustmentItems}
              onUpdate={updateItem}
              onRemove={removeItem}
            />
          )}
        </div>

        {/* Summary */}
        {adjustmentItems.length > 0 && (
          <AdjustmentSummary
            items={adjustmentItems}
            onSubmit={handleSubmit}
          />
        )}
      </div>

      {showConfirmation && (
        <ConfirmationModal
          items={adjustmentItems}
          onConfirm={() => {
            setShowConfirmation(false);
            setAdjustmentItems([]);
          }}
          onClose={() => setShowConfirmation(false)}
        />
      )}
    </>
  );
}
