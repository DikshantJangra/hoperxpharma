'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { FiSearch, FiClock, FiX, FiAlertCircle, FiPackage } from 'react-icons/fi';
import { useMedicineSearch } from '@/hooks/useMedicineSearch';
import { useMedicineCache } from '@/hooks/useMedicineCache';
import { medicineSearch } from '@/lib/search/medicineSearch';
import { apiClient } from '@/lib/api/client';
import { useAuthStore } from '@/lib/store/auth-store';
import type { Medicine } from '@/types/medicine';

interface MedicineCommandPaletteProps {
    isOpen: boolean;
    onClose: () => void;
    onSelect: (medicine: Medicine) => void;
}

export default function MedicineCommandPalette({
    isOpen,
    onClose,
    onSelect
}: MedicineCommandPaletteProps) {
    const { user, primaryStore } = useAuthStore();
    const storeId = user?.storeUsers?.[0]?.storeId || primaryStore?.id || '';
    
    const {
        query,
        setQuery,
        results,
        loading,
        indexLoaded,
        recentMedicines,
        addToRecent
    } = useMedicineSearch();

    const { syncStatus } = useMedicineCache();

    const [selectedIndex, setSelectedIndex] = useState(0);
    const [customDrugs, setCustomDrugs] = useState<Medicine[]>([]);
    const [loadingCustomDrugs, setLoadingCustomDrugs] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const resultsRef = useRef<HTMLDivElement>(null);

    // Focus input when opened
    useEffect(() => {
        if (isOpen && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isOpen]);

    // Search custom drugs when query changes
    useEffect(() => {
        const searchCustomDrugs = async () => {
            if (!query || query.trim().length < 2 || !storeId) {
                setCustomDrugs([]);
                return;
            }

            setLoadingCustomDrugs(true);
            try {
                const response = await apiClient.get(`/drugs?storeId=${storeId}&status=ACTIVE`);
                const drugs = response.data || response || [];
                
                // Filter drugs by query
                const filtered = drugs.filter((drug: any) => {
                    const searchStr = query.toLowerCase();
                    return (
                        drug.name?.toLowerCase().includes(searchStr) ||
                        drug.genericName?.toLowerCase().includes(searchStr) ||
                        drug.manufacturer?.toLowerCase().includes(searchStr)
                    );
                }).map((drug: any) => ({
                    id: drug.id,
                    name: drug.name,
                    genericName: drug.genericName,
                    price: drug.price || 0,
                    manufacturerName: drug.manufacturer,
                    packSize: `${drug.packSize || 1} ${drug.defaultUnit || 'Unit'}`,
                    composition: drug.saltLinks?.map((s: any) => 
                        `${s.name || s.saltName} ${s.strengthValue || ''}${s.strengthUnit || ''}`
                    ).join(', '),
                    form: drug.form,
                    discontinued: false,
                    isCustom: true
                }));
                
                setCustomDrugs(filtered);
            } catch (error) {
                console.error('Failed to search custom drugs:', error);
                setCustomDrugs([]);
            } finally {
                setLoadingCustomDrugs(false);
            }
        };

        const timer = setTimeout(searchCustomDrugs, 200);
        return () => clearTimeout(timer);
    }, [query, storeId]);

    // Reset selection when results change
    useEffect(() => {
        setSelectedIndex(0);
    }, [results, customDrugs]);

    // Keyboard navigation
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!isOpen) return;

            const displayItems = query ? [...customDrugs, ...results] : recentMedicines;
            const maxIndex = displayItems.length - 1;

            switch (e.key) {
                case 'ArrowDown':
                    e.preventDefault();
                    setSelectedIndex(prev => Math.min(prev + 1, maxIndex));
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    setSelectedIndex(prev => Math.max(prev - 1, 0));
                    break;
                case 'Enter':
                    e.preventDefault();
                    if (displayItems[selectedIndex]) {
                        handleSelect(displayItems[selectedIndex]);
                    }
                    break;
                case 'Escape':
                    e.preventDefault();
                    onClose();
                    break;
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, query, results, customDrugs, recentMedicines, selectedIndex, onClose]);

    // Scroll selected item into view
    useEffect(() => {
        if (resultsRef.current) {
            const selectedElement = resultsRef.current.children[selectedIndex] as HTMLElement;
            if (selectedElement) {
                selectedElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
        }
    }, [selectedIndex]);

    const handleSelect = useCallback((medicine: Medicine) => {
        addToRecent(medicine);
        onSelect(medicine);
        onClose();
        setQuery('');
    }, [addToRecent, onSelect, onClose, setQuery]);

    if (!isOpen) return null;

    const displayItems = query ? [...customDrugs, ...results] : recentMedicines;
    const showRecent = !query && recentMedicines.length > 0;
    const hasCustomDrugs = customDrugs.length > 0;

    return (
        <>
            {/* Backdrop */}
            <div
                className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 animate-in fade-in duration-200"
                onClick={onClose}
            />

            {/* Command Palette */}
            <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] pointer-events-none">
                <div className="w-full max-w-2xl mx-4 pointer-events-auto animate-in slide-in-from-top-4 fade-in duration-300">
                    <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
                        {/* Search Input */}
                        <div className="flex items-center gap-3 px-4 py-4 border-b border-gray-100">
                            <FiSearch className="text-gray-400" size={20} />
                            <input
                                ref={inputRef}
                                type="text"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Search medicines by name, composition, or manufacturer..."
                                className="flex-1 text-base outline-none placeholder:text-gray-400"
                            />
                            {query && (
                                <button
                                    onClick={() => setQuery('')}
                                    className="p-1 hover:bg-gray-100 rounded-md transition-colors"
                                >
                                    <FiX className="text-gray-400" size={18} />
                                </button>
                            )}
                            <kbd className="hidden sm:inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-gray-500 bg-gray-100 rounded border border-gray-200">
                                ESC
                            </kbd>
                        </div>

                        {/* Loading State */}
                        {!indexLoaded && (
                            <div className="px-4 py-8 text-center">
                                <div className="inline-flex items-center gap-2 text-sm text-gray-500">
                                    <div className="w-4 h-4 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                                    Loading medicine catalog...
                                </div>
                            </div>
                        )}

                        {/* Searching State */}
                        {indexLoaded && (loading || loadingCustomDrugs) && query && (
                            <div className="px-4 py-8 text-center">
                                <div className="inline-flex items-center gap-2 text-sm text-gray-500">
                                    <div className="w-4 h-4 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                                    Searching for "{query}"...
                                </div>
                            </div>
                        )}

                        {/* Results */}
                        {indexLoaded && !loading && !loadingCustomDrugs && (
                            <div className="max-h-[60vh] overflow-y-auto" ref={resultsRef}>
                                {/* Custom Drugs Section */}
                                {hasCustomDrugs && (
                                    <>
                                        <div className="px-4 py-2 text-xs font-medium text-emerald-700 uppercase tracking-wide bg-emerald-50 sticky top-0 flex items-center gap-2">
                                            <FiPackage size={14} />
                                            Your Custom Items ({customDrugs.length})
                                        </div>
                                        {customDrugs.map((medicine, index) => (
                                            <button
                                                key={`custom-${medicine.id}`}
                                                onClick={() => handleSelect(medicine)}
                                                className={`w-full px-4 py-3 text-left transition-colors border-b border-gray-50 ${index === selectedIndex
                                                    ? 'bg-emerald-50 border-l-2 border-l-emerald-500'
                                                    : 'hover:bg-gray-50'
                                                    }`}
                                            >
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center gap-2">
                                                            <div className="font-medium text-gray-900 truncate">
                                                                {medicine.name}
                                                            </div>
                                                            <span className="shrink-0 px-1.5 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-700 rounded uppercase">
                                                                Custom
                                                            </span>
                                                        </div>
                                                        {medicine.composition && (
                                                            <div className="text-sm text-gray-600 truncate mt-0.5">
                                                                {medicine.composition}
                                                            </div>
                                                        )}
                                                        <div className="flex items-center gap-3 mt-1.5 text-xs text-gray-500">
                                                            {medicine.manufacturerName && <span className="truncate">{medicine.manufacturerName}</span>}
                                                            {medicine.manufacturerName && <span>•</span>}
                                                            <span className="shrink-0">{medicine.packSize}</span>
                                                        </div>
                                                    </div>
                                                    <div className="shrink-0 text-right">
                                                        <div className="font-semibold text-emerald-600">
                                                            ₹{medicine.price?.toFixed(2) || '0.00'}
                                                        </div>
                                                    </div>
                                                </div>
                                            </button>
                                        ))}
                                    </>
                                )}

                                {/* Section Header for Catalog */}
                                {(showRecent || results.length > 0) && (
                                    <div className="px-4 py-2 text-xs font-medium text-gray-500 uppercase tracking-wide bg-gray-50 sticky top-0">
                                        {showRecent ? (
                                            <div className="flex items-center gap-2">
                                                <FiClock size={14} />
                                                Recent
                                            </div>
                                        ) : (
                                            `Master Catalog (${results.length} result${results.length !== 1 ? 's' : ''})`
                                        )}
                                    </div>
                                )}

                                {/* Medicine Items */}
                                {(showRecent ? recentMedicines : results).map((medicine, index) => {
                                    const adjustedIndex = hasCustomDrugs && !showRecent ? index + customDrugs.length : index;
                                    return (
                                        <button
                                            key={medicine.id}
                                            onClick={() => handleSelect(medicine)}
                                            className={`w-full px-4 py-3 text-left transition-colors border-b border-gray-50 last:border-0 ${adjustedIndex === selectedIndex
                                                ? 'bg-emerald-50 border-l-2 border-l-emerald-500'
                                                : 'hover:bg-gray-50'
                                                }`}
                                        >
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="flex-1 min-w-0">
                                                    <div className="font-medium text-gray-900 truncate">
                                                        {medicine.name}
                                                    </div>
                                                    {medicine.composition && (
                                                        <div className="text-sm text-gray-600 truncate mt-0.5">
                                                            {medicine.composition}
                                                        </div>
                                                    )}
                                                    <div className="flex items-center gap-3 mt-1.5 text-xs text-gray-500">
                                                        <span className="truncate">{medicine.manufacturerName}</span>
                                                        <span>•</span>
                                                        <span className="shrink-0">{medicine.packSize}</span>
                                                    </div>
                                                </div>
                                                <div className="shrink-0 text-right">
                                                    <div className="font-semibold text-emerald-600">
                                                        ₹{medicine.price?.toFixed(2) || '0.00'}
                                                    </div>
                                                    {medicine.discontinued && (
                                                        <div className="text-xs text-red-600 mt-1">
                                                            Discontinued
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })}

                                {/* Empty State */}
                                {displayItems.length === 0 && query && !loading && (
                                    <div className="px-4 py-12 text-center">
                                        <FiAlertCircle className="mx-auto text-gray-300 mb-3" size={32} />
                                        <p className="text-sm text-gray-500">
                                            No medicines found for "{query}"
                                        </p>
                                        <p className="text-xs text-gray-400 mt-1">
                                            Try searching by brand name, salt, or manufacturer
                                        </p>
                                    </div>
                                )}

                                {/* No Recent */}
                                {displayItems.length === 0 && !query && (
                                    <div className="px-4 py-12 text-center">
                                        <FiSearch className="mx-auto text-gray-300 mb-3" size={32} />
                                        <p className="text-sm text-gray-500">
                                            Start typing to search medicines
                                        </p>
                                        <p className="text-xs text-gray-400 mt-1">
                                            Search by name, composition, or manufacturer
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Footer */}
                        <div className="px-4 py-2 bg-gray-50 border-t border-gray-100">
                            <div className="flex items-center justify-between text-xs text-gray-500">
                                <div className="flex items-center gap-4">
                                    <div className="flex items-center gap-1.5">
                                        <kbd className="px-1.5 py-0.5 bg-white rounded border border-gray-200">↑↓</kbd>
                                        <span>Navigate</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <kbd className="px-1.5 py-0.5 bg-white rounded border border-gray-200">↵</kbd>
                                        <span>Select</span>
                                    </div>
                                </div>
                                {indexLoaded && (
                                    <div className="text-gray-400">
                                        {medicineSearch.getTotalCount().toLocaleString()} medicines
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
