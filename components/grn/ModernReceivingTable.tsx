'use client';

import React, { useState, useEffect, useMemo } from 'react';
import ReceivingCard from './ReceivingCard';
import { inventoryApi } from '@/lib/api/inventory';
import { motion, AnimatePresence } from 'framer-motion';
import dynamic from 'next/dynamic';
import {
    HiOutlineCog,
    HiOutlineMagnifyingGlass,
    HiOutlineFunnel,
    HiCheckCircle,
    HiOutlineXMark
} from 'react-icons/hi2';
import { toast } from 'sonner';
import { useKeyboardNavigation } from '@/hooks/useKeyboardNavigation';

const BarcodeScannerModal = dynamic(() => import('@/components/pos/BarcodeScannerModal'), { ssr: false });

interface ModernReceivingTableProps {
    items: any[];
    poItems: any[];
    onItemUpdate: (itemId: string, updates: any) => void;
    onBatchSplit?: (itemId: string, splitData: any[]) => void;
}

type LineFinancialSummary = {
    orderedQty: number;
    prevReceivedQty: number;
    receivedQty: number;
    freeQty: number;
    remainingQty: number;
    rawUnitPrice: number;
    baseUnitPrice: number;
    discountPercent: number;
    discountType: string;
    gstPercent: number;
    isGstInclusive: boolean;
    isDiscountInclusive: boolean;
    packSize: number;
    receivedPacks: number;
    gross: number;
    discount: number;
    taxable: number;
    tax: number;
    total: number;
};

const computeLineSummary = (item: any, poItems: any[]): LineFinancialSummary => {
    const poItem =
        poItems.find((pi: any) => pi.id === item.poItemId) ||
        poItems.find((pi: any) => pi.drugId === item.drugId) ||
        {};

    // CRITICAL: orderedQty in UI state is in PACKS from PO
    const orderedPacks = Number(item.orderedQty ?? poItem.orderedQty ?? poItem.quantity ?? 0);
    const orderedQty = orderedPacks * (parseFloat(item.packSize) || 1); // Total units for calculation
    
    // prevReceivedQty is in BASE UNITS
    const prevReceivedQty = Number(poItem?.receivedQty ?? 0);
    
    // receivedQty in the UI state is in PACKS (strips/boxes)
    const receivedPacks = parseFloat(item.receivedQty) || 0;
    const freePacks = parseFloat(item.freeQty) || 0;
    
    const packSize = parseFloat(item.packSize) || 1;
    
    // Convert packs to base units for calculations
    const receivedUnits = receivedPacks * packSize;
    const freeUnits = freePacks * packSize;

    // IMPORTANT: item.unitPrice from PO is stored as price PER BASE UNIT (per tablet/ml/gm)
    const rawUnitPrice = parseFloat(item.unitPrice) || 0; // Already per base unit
    
    const discountPercent = parseFloat(item.discountPercent) || 0;
    const gstPercent = parseFloat(item.gstPercent) || 0;
    const discountType = item.discountType || 'BEFORE_GST';

    const isGstInclusive = item.isGstInclusive ?? poItem?.isGstInclusive ?? false;
    const isDiscountInclusive = item.isDiscountInclusive ?? poItem?.isDiscountInclusive ?? false;

    // ex-tax unit price (per base unit)
    const baseUnitPrice =
        isGstInclusive && gstPercent > 0
            ? rawUnitPrice / (1 + gstPercent / 100)
            : rawUnitPrice;

    // ex-tax gross rate calculation (handles inclusive discounts)
    const grossRate = isDiscountInclusive && discountPercent > 0 
        ? baseUnitPrice / (1 - discountPercent / 100) 
        : baseUnitPrice;

    // Financial calculations using base units
    const exTaxGross = receivedUnits * grossRate;

    let exTaxDiscount = 0;
    let exTaxTaxable = 0;
    let itemTax = 0;
    let itemTotal = 0;

    if (discountType === 'AFTER_GST') {
        // Discount on Tax-Inclusive mount
        const grossTax = exTaxGross * (gstPercent / 100);
        const totalInclusive = exTaxGross + grossTax;
        const totalDiscount = totalInclusive * (discountPercent / 100);
        itemTotal = totalInclusive - totalDiscount;
        
        exTaxTaxable = itemTotal / (1 + gstPercent / 100);
        itemTax = itemTotal - exTaxTaxable;
        exTaxDiscount = exTaxGross - exTaxTaxable;
    } else {
        // BEFORE_GST (Standard)
        exTaxDiscount = exTaxGross * (discountPercent / 100);
        exTaxTaxable = exTaxGross - exTaxDiscount;
        itemTax = exTaxTaxable * (gstPercent / 100);
        itemTotal = exTaxTaxable + itemTax;
    }

    // Round only for display-level numbers
    const round2 = (v: number) => Math.round(v * 100) / 100;

    // Calculate remaining in base units
    const remainingUnits = Math.max(0, orderedQty - (prevReceivedQty + receivedUnits));

    return {
        orderedQty,
        prevReceivedQty,
        receivedQty: receivedUnits, // Total units received
        receivedPacks,
        freeQty: freeUnits,
        remainingQty: remainingUnits,
        rawUnitPrice,
        baseUnitPrice: Math.round(baseUnitPrice * 10000) / 10000,
        discountPercent,
        discountType,
        gstPercent,
        isGstInclusive,
        isDiscountInclusive,
        packSize,
        gross: round2(exTaxGross),
        discount: round2(exTaxDiscount),
        taxable: round2(exTaxTaxable),
        tax: round2(itemTax),
        total: round2(itemTotal)
    };
};

const buildPayloadPreview = (item: any, overrides: any = {}) => {
    const source = { ...item, ...overrides };
    const fields = [
        'receivedQty',
        'freeQty',
        'rejectedQty',
        'batchNumber',
        'expiryDate',
        'mrp',
        'unitPrice',
        'discountPercent',
        'discountType',
        'gstPercent',
        'location',
        'manufacturerBarcode',
        'isGstInclusive',
        'isDiscountInclusive'
    ];

    const payload: Record<string, any> = {};

    fields.forEach((field) => {
        const value = (source as any)[field];
        if (value !== undefined && value !== null && value !== '') {
            payload[field] = value;
        }
    });

    return payload;
};

export default function ModernReceivingTable({ items, poItems, onItemUpdate, onBatchSplit }: ModernReceivingTableProps) {
    const [expandedItem, setExpandedItem] = useState<string | null>(null);
    const [completedItems, setCompletedItems] = useState<Set<string>>(new Set());
    const [inventoryStatus, setInventoryStatus] = useState<Record<string, any>>({});
    const [scanningItem, setScanningItem] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [showSearchResults, setShowSearchResults] = useState(false);

    // Auto-expand first incomplete item on mount
    useEffect(() => {
        const firstIncomplete = items.find(item =>
            !item.isSplit &&
            (!item.receivedQty || !item.batchNumber || item.batchNumber === 'TBD')
        );
        if (firstIncomplete) {
            setExpandedItem(firstIncomplete.id);
        }
    }, [items.length === 0]); // Only on initial load or if items empty

    // Load batch history and check inventory status
    useEffect(() => {
        const loadInventoryStatus = async () => {
            const allItemsToCheck = items.flatMap(item => {
                if (item.isSplit && item.children) {
                    return item.children.filter((child: any) =>
                        child.batchNumber &&
                        child.batchNumber !== 'TBD' &&
                        child.batchNumber.length > 1
                    ).map((child: any) => ({
                        drugId: child.drugId,
                        batchNumber: child.batchNumber,
                        itemId: child.id
                    }));
                }
                if (item.batchNumber && item.batchNumber !== 'TBD' && item.batchNumber.length > 1) {
                    return [{ drugId: item.drugId, batchNumber: item.batchNumber, itemId: item.id }];
                }
                return [];
            });

            if (allItemsToCheck.length > 0) {
                try {
                    const result = await inventoryApi.checkBatchesBulk(
                        allItemsToCheck.map(({ drugId, batchNumber }) => ({ drugId, batchNumber }))
                    );

                    if (result.success) {
                        const bulkStatus = result.data;
                        const newStatusMap: Record<string, any> = {};

                        allItemsToCheck.forEach(({ drugId, batchNumber, itemId }) => {
                            const key = `${drugId}_${batchNumber}`;
                            if (bulkStatus[key]) {
                                newStatusMap[itemId] = bulkStatus[key];
                            }
                        });

                        setInventoryStatus(newStatusMap);
                    }
                } catch (err) {
                    console.error('Failed to load inventory status', err);
                }
            }
        };

        loadInventoryStatus();
    }, [items.length]);

    const getDrugName = (drugId: string) => {
        const poItem = poItems.find(pi => pi.drugId === drugId);
        if (!poItem || !poItem.drug) return 'Unknown';
        return `${poItem.drug.name}${poItem.drug.strength ? ` ${poItem.drug.strength}` : ''}`;
    };

    const handleExpand = (itemId: string) => {
        if (expandedItem === itemId) {
            const item = items.find(i => i.id === itemId);
            if (item && isItemComplete(item)) {
                setCompletedItems(prev => {
                    const nextSet = new Set(prev);
                    nextSet.add(itemId);
                    return nextSet;
                });
                const currentIndex = items.findIndex(i => i.id === itemId);
                const nextIncomplete = items.slice(currentIndex + 1).find(i =>
                    !i.isSplit && !completedItems.has(i.id)
                );
                setExpandedItem(nextIncomplete?.id || null);
            } else {
                setExpandedItem(null);
            }
        } else {
            setExpandedItem(itemId);
        }
    };

    const isItemComplete = (item: any) => {
        return (item.receivedQty || 0) > 0 &&
            item.batchNumber &&
            item.batchNumber !== 'TBD' &&
            item.expiryDate &&
            (item.mrp || 0) > 0;
    };

    const handleUpdate = (itemId: string, updates: any) => {
        onItemUpdate(itemId, updates);
        if (updates.batchNumber) {
            const item = items.find(i => i.id === itemId);
            if (item) {
                checkBatchInInventory(itemId, item.drugId, updates.batchNumber);
            }
        }
    };

    const checkBatchInInventory = async (itemId: string, drugId: string, batchNumber: string) => {
        if (!batchNumber || batchNumber === 'TBD' || batchNumber.length < 2) {
            setInventoryStatus(prev => {
                const updated = { ...prev };
                delete updated[itemId];
                return updated;
            });
            return;
        }

        try {
            const result = await inventoryApi.checkBatch(drugId, batchNumber);
            if (result.success) {
                setInventoryStatus(prev => ({
                    ...prev,
                    [itemId]: result.data || { exists: false }
                }));
            }
        } catch (error) {
            console.error('Failed to check batch:', error);
        }
    };

    const handleScan = (itemId: string) => {
        setScanningItem(itemId);
    };

    const handleBarcodeScanned = (code: string) => {
        if (scanningItem) {
            onItemUpdate(scanningItem, { manufacturerBarcode: code });
            setScanningItem(null);
        }
    };

    const handleBatchSplit = async (itemId: string, splitData: any[]) => {
        if (onBatchSplit) {
            await onBatchSplit(itemId, splitData);
        }
    };

    // Filtered Items
    const filteredItems = useMemo(() => {
        const query = searchQuery.toLowerCase().trim();
        if (!query) return items.filter(item => !item.parentItemId);

        return items.filter(item => {
            if (item.parentItemId) return false;
            const drugName = getDrugName(item.drugId).toLowerCase();
            const genericName = item.drug?.genericName?.toLowerCase() || '';
            const batchNum = item.batchNumber?.toLowerCase() || '';
            const manufacturerBarcode = item.manufacturerBarcode?.toLowerCase() || '';
            return drugName.includes(query) || genericName.includes(query) || batchNum.includes(query) || manufacturerBarcode.includes(query);
        });
    }, [items, searchQuery]);

    // Calculate progress
    const allItems = items.flatMap(item => {
        if (item.isSplit && item.children) return item.children;
        return item.parentItemId ? [] : [item];
    });
    const totalItems = allItems.length;
    const completedCount = allItems.filter(i => isItemComplete(i)).length;
    const progressPercent = totalItems > 0 ? Math.round((completedCount / totalItems) * 100) : 0;

    return (
        <div className="space-y-6">
            {/* Header Area with Search & Progress */}
            <div className="sticky top-[104px] z-30 space-y-4 bg-gray-50/95 backdrop-blur-sm pt-2 pb-4 -mx-4 px-4 border-b border-gray-200 shadow-sm">

                {/* Visual Progress Bar */}
                <div className="flex items-center gap-4">
                    <div className="flex-1 bg-gray-200 rounded-full h-2.5 overflow-hidden shadow-inner">
                        <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${progressPercent}%` }}
                            className={`h-full transition-all duration-700 ease-out flex items-center justify-end pr-2 bg-gradient-to-r ${progressPercent === 100 ? 'from-emerald-400 to-emerald-600' : 'from-blue-400 to-blue-600'}`}
                        >
                            {progressPercent > 5 && (
                                <div className="h-1 w-1 bg-white/40 rounded-full animate-pulse" />
                            )}
                        </motion.div>
                    </div>
                    <div className="flex flex-col items-end min-w-[100px]">
                        <div className="flex items-center gap-1.5 font-bold text-gray-900 leading-none">
                            <span className="text-xl">{progressPercent}</span>
                            <span className="text-sm opacity-60">%</span>
                        </div>
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-tighter">
                            {completedCount} / {totalItems} VERIFIED
                        </span>
                    </div>
                </div>

                {/* Hero Search Field - From IngestModal style */}
                <div className="flex items-center gap-3">
                    <div className="relative flex-1 group">
                        <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors">
                            <HiOutlineMagnifyingGlass size={22} />
                        </div>
                        <input
                            type="text"
                            placeholder="Search medicine or scan barcode to verify..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            onFocus={() => setShowSearchResults(true)}
                            onBlur={() => setTimeout(() => setShowSearchResults(false), 200)}
                            className="w-full h-14 pl-12 pr-4 bg-white border-2 border-transparent shadow-sm rounded-xl text-base font-medium focus:outline-none focus:border-blue-500 transition-all placeholder:text-gray-400 group-hover:border-gray-200"
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-bold text-gray-400 hover:text-gray-600 uppercase"
                            >
                                Clear
                            </button>
                        )}

                        {/* Search Results Dropdown */}
                        <AnimatePresence>
                            {showSearchResults && searchQuery && (
                                <motion.div
                                    initial={{ opacity: 0, y: -10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -10 }}
                                    className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden z-20"
                                >
                                    <div className="max-h-[400px] overflow-y-auto">
                                        {filteredItems.length > 0 ? (
                                            <div className="p-2 space-y-1">
                                                {filteredItems.map((item) => (
                                                    <button
                                                        key={item.id}
                                                        onClick={() => {
                                                            setExpandedItem(item.id);
                                                            setSearchQuery('');
                                                            setShowSearchResults(false);
                                                            document.getElementById(`item-${item.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                        }}
                                                        className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-blue-50 transition-all text-left group/result"
                                                    >
                                                        <div className="flex flex-col">
                                                            <span className="font-bold text-gray-900 group-hover/result:text-blue-700">{getDrugName(item.drugId)}</span>
                                                            <span className="text-[10px] text-gray-500 uppercase font-bold tracking-wider">
                                                                Ordered: {(() => {
                                                                    const packSize = Number(item.packSize) || 1;
                                                                    const totalUnits = item.orderedQty * packSize;

                                                                    // Determine base unit
                                                                    let baseUnit = 'tablet';
                                                                    if (item.drug?.baseUnit) {
                                                                        baseUnit = item.drug.baseUnit.toLowerCase();
                                                                    } else if (item.drug?.form) {
                                                                        const form = item.drug.form.toLowerCase();
                                                                        if (form.includes('tablet') || form.includes('capsule')) {
                                                                            baseUnit = 'tablet';
                                                                        } else if (form.includes('syrup') || form.includes('suspension') || form.includes('solution')) {
                                                                            baseUnit = 'ml';
                                                                        } else if (form.includes('cream') || form.includes('ointment') || form.includes('gel')) {
                                                                            baseUnit = 'gm';
                                                                        }
                                                                    }

                                                                    // Determine pack unit - fix if wrongly set to base unit
                                                                    let packUnit = item.packUnit?.toLowerCase() || 'strip';
                                                                    if (packUnit === baseUnit || packUnit === 'tablet' || packUnit === 'capsule') {
                                                                        if (item.drug?.form) {
                                                                            const form = item.drug.form.toLowerCase();
                                                                            if (form.includes('tablet') || form.includes('capsule')) {
                                                                                packUnit = 'strip';
                                                                            } else if (form.includes('syrup') || form.includes('suspension') || form.includes('solution')) {
                                                                                packUnit = 'bottle';
                                                                            } else if (form.includes('cream') || form.includes('ointment') || form.includes('gel')) {
                                                                                packUnit = 'tube';
                                                                            }
                                                                        } else {
                                                                            packUnit = 'strip';
                                                                        }
                                                                    }

                                                                    if (packSize > 1) {
                                                                        return `${totalUnits} ${baseUnit}${totalUnits !== 1 ? 's' : ''}`;
                                                                    }
                                                                    return `${item.orderedQty} ${packUnit}${item.orderedQty !== 1 ? 's' : ''}`;
                                                                })()}
                                                            </span>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            {isItemComplete(item) ? (
                                                                <HiCheckCircle className="text-emerald-500 w-6 h-6" />
                                                            ) : (
                                                                <div className="px-3 py-1 bg-gray-100 text-gray-500 rounded-lg text-[10px] font-bold uppercase group-hover/result:bg-blue-100 group-hover/result:text-blue-600 transition-colors">
                                                                    Pending
                                                                </div>
                                                            )}
                                                        </div>
                                                    </button>
                                                ))}
                                            </div>
                                        ) : (
                                            <div className="p-8 text-center text-gray-500 font-bold uppercase tracking-widest text-[10px]">
                                                No matching medicines found
                                            </div>
                                        )}
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>

                    <div className="flex items-center gap-1 bg-white p-1 rounded-xl shadow-sm border border-gray-100">
                        <button className="p-3 text-gray-400 hover:text-blue-600 transition-colors">
                            <HiOutlineFunnel size={20} />
                        </button>
                    </div>
                </div>
            </div>

            {/* Item List Area */}
            <div className="space-y-4">
                {filteredItems.length > 0 ? (
                    filteredItems.map((item) => {
                        const summary = computeLineSummary(item, poItems);
                        const payloadPreview = buildPayloadPreview(item, {
                            isGstInclusive: summary.isGstInclusive
                        });
                        const isNewItem =
                            inventoryStatus[item.id]?.exists === false &&
                            item.batchNumber &&
                            item.batchNumber !== 'TBD';

                        return (
                            <div key={item.id} id={`item-${item.id}`} className="scroll-mt-24">
                                {item.isSplit && item.children && expandedItem !== item.id ? (
                                    <div className="space-y-3">
                                        {/* Parent Summary Card - Show only when NOT expanded */}
                                        <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-4 flex items-center justify-between shadow-sm">
                                            <div className="flex items-center gap-3">
                                                <div className="p-2 bg-blue-100 rounded-lg text-blue-600">
                                                    <HiOutlineCog size={20} />
                                                </div>
                                                <div>
                                                    <h3 className="font-bold text-blue-900 leading-tight">{getDrugName(item.drugId)}</h3>
                                                    <p className="text-[10px] font-semibold text-blue-600 uppercase tracking-widest mt-0.5">
                                                        DISTRIBUTED INTO {item.children.length} BATCHES
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex gap-2">
                                                <button
                                                    onClick={() => {
                                                        setExpandedItem(item.id);
                                                        setTimeout(() => {
                                                            const el = document.getElementById(`item-${item.id}`);
                                                            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                        }, 100);
                                                    }}
                                                    className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-[11px] font-bold uppercase tracking-wider hover:bg-blue-700 transition-all shadow-md shadow-blue-200"
                                                >
                                                    Modify
                                                </button>
                                                <button
                                                    onClick={() => handleExpand(item.id)}
                                                    className="px-3 py-1.5 bg-white border border-blue-200 text-blue-600 rounded-lg text-[11px] font-bold uppercase tracking-wider hover:bg-blue-50 transition-all"
                                                >
                                                    Expand
                                                </button>
                                            </div>
                                        </div>

                                        {/* Children List */}
                                        <div className="flex flex-col gap-3 pl-6 border-l-2 border-dashed border-blue-100">
                                            {item.children.map((child: any, childIdx: number) => {
                                                const childSummary = computeLineSummary(
                                                    child,
                                                    poItems
                                                );
                                                const childPayloadPreview = buildPayloadPreview(
                                                    child,
                                                    { isGstInclusive: childSummary.isGstInclusive }
                                                );
                                                const isChildNew =
                                                    inventoryStatus[child.id]?.exists === false &&
                                                    child.batchNumber &&
                                                    child.batchNumber !== 'TBD';

                                                return (
                                                    <div
                                                        key={child.id}
                                                        id={`item-${child.id}`}
                                                        className="scroll-mt-24"
                                                    >
                                                        <ReceivingCard
                                                            item={child}
                                                            drugName={`↳ Batch ${childIdx + 1}`}
                                                            isExpanded={expandedItem === child.id}
                                                            isComplete={isItemComplete(child)}
                                                            inventoryStatus={inventoryStatus[child.id]}
                                                            onExpand={() => handleExpand(child.id)}
                                                            onUpdate={(updates) =>
                                                                handleUpdate(child.id, updates)
                                                            }
                                                            onScan={() => handleScan(child.id)}
                                                            financialSummary={childSummary}
                                                            payloadPreview={childPayloadPreview}
                                                            isNewItem={isChildNew}
                                                        />
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ) : (
                                    <ReceivingCard
                                        item={item}
                                        drugName={getDrugName(item.drugId)}
                                        isExpanded={expandedItem === item.id}
                                        isComplete={isItemComplete(item)}
                                        inventoryStatus={inventoryStatus[item.id]}
                                        onExpand={() => handleExpand(item.id)}
                                        onUpdate={(updates) => handleUpdate(item.id, updates)}
                                        onScan={() => handleScan(item.id)}
                                        onSplit={(splitData) =>
                                            splitData && handleBatchSplit(item.id, splitData)
                                        }
                                        financialSummary={summary}
                                        payloadPreview={payloadPreview}
                                        isNewItem={isNewItem}
                                    />
                                )}
                            </div>
                        );
                    })
                ) : (
                    <div className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-12 text-center">
                        <div className="flex flex-col items-center gap-3">
                            <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center text-gray-300">
                                <HiOutlineMagnifyingGlass size={32} />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-gray-900">No matching medicines found</h3>
                                <p className="text-sm text-gray-500">Try searching for a different name or batch number.</p>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {scanningItem && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden animate-in zoom-in-95 duration-300">
                        <div className="p-6">
                            <div className="flex items-center justify-between mb-6">
                                <h3 className="text-xl font-bold text-gray-900">Scan Barcode</h3>
                                <button onClick={() => setScanningItem(null)} className="text-gray-400 hover:text-gray-600 p-2">
                                    <HiOutlineXMark size={24} />
                                </button>
                            </div>
                            <BarcodeScannerModal
                                onClose={() => setScanningItem(null)}
                                onScan={handleBarcodeScanned}
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
