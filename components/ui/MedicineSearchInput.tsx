'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { FiSearch, FiX, FiPlus, FiLoader, FiCheck } from 'react-icons/fi';
import { medicineSearch } from '@/lib/search/medicineSearch';
import type { MedicineSearchResult } from '@/types/medicine';

interface MedicineSearchInputProps {
    onSelect: (medicine: any) => void;
    onAddCustom?: (name: string) => void;
    placeholder?: string;
    className?: string;
    value?: string;
}

export default function MedicineSearchInput({
    onSelect,
    onAddCustom,
    placeholder = "Search medicines...",
    className = "",
    value = ""
}: MedicineSearchInputProps) {
    const [query, setQuery] = useState(value);
    const [results, setResults] = useState<MedicineSearchResult[]>([]);
    const [loading, setLoading] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);
    const debounceTimer = useRef<NodeJS.Timeout | null>(null);

    // Sync internal query with external value if provided
    useEffect(() => {
        if (value && value !== query) {
            setQuery(value);
        }
    }, [value]);

    // Handle clicks outside to close dropdown
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Perform search
    const performSearch = useCallback(async (searchQuery: string) => {
        if (!searchQuery || searchQuery.trim().length < 2) {
            setResults([]);
            setLoading(false);
            return;
        }

        setLoading(true);
        try {
            const searchResults = await medicineSearch.search(searchQuery, { limit: 10 });
            setResults(searchResults);
            setIsOpen(true);
        } catch (error) {
            console.error('Search failed:', error);
            setResults([]);
        } finally {
            setLoading(false);
        }
    }, []);

    // Debounce search
    useEffect(() => {
        if (debounceTimer.current) clearTimeout(debounceTimer.current);

        if (query.length >= 2) {
            debounceTimer.current = setTimeout(() => {
                performSearch(query);
            }, 300);
        } else {
            setResults([]);
            setIsOpen(false);
        }

        return () => {
            if (debounceTimer.current) clearTimeout(debounceTimer.current);
        };
    }, [query, performSearch]);

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (!isOpen) return;

        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                setSelectedIndex(prev => Math.min(prev + 1, results.length));
                break;
            case 'ArrowUp':
                e.preventDefault();
                setSelectedIndex(prev => Math.max(prev - 1, 0));
                break;
            case 'Enter':
                e.preventDefault();
                if (selectedIndex < results.length) {
                    handleSelect(results[selectedIndex]);
                } else if (onAddCustom && query) {
                    onAddCustom(query);
                    setIsOpen(false);
                }
                break;
            case 'Escape':
                setIsOpen(false);
                break;
        }
    };

    const handleSelect = (medicine: any) => {
        onSelect(medicine);
        setQuery(medicine.name);
        setIsOpen(false);
    };

    return (
        <div className={`relative ${className}`} ref={containerRef}>
            <div className="relative">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                    {loading ? <FiLoader className="w-4 h-4 animate-spin" /> : <FiSearch className="w-4 h-4" />}
                </div>
                <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onFocus={() => query.length >= 2 && setIsOpen(true)}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    className="w-full pl-9 pr-9 py-2 text-sm border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0ea5a3] bg-white transition-all font-medium"
                />
                {query && (
                    <button
                        type="button"
                        onClick={() => { setQuery(''); setResults([]); setIsOpen(false); }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                        <FiX className="w-4 h-4" />
                    </button>
                )}
            </div>

            {/* Dropdown Results */}
            {isOpen && (results.length > 0 || onAddCustom) && (
                <div className="absolute z-50 w-full mt-1 bg-white border border-[#e2e8f0] rounded-xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="max-h-60 overflow-y-auto">
                        {results.map((medicine, index) => (
                            <button
                                key={medicine.id}
                                type="button"
                                onClick={() => handleSelect(medicine)}
                                className={`w-full px-4 py-2.5 text-left text-sm transition-colors border-b border-[#f1f5f9] last:border-0 ${index === selectedIndex ? 'bg-[#0ea5a3]/5 text-[#0ea5a3] font-medium' : 'hover:bg-[#f8fafc] text-[#334155]'
                                    }`}
                            >
                                <div className="font-semibold text-sm">{medicine.name}</div>
                                <div className="text-[10px] text-gray-500 truncate mt-0.5">
                                    {medicine.composition && <span>{medicine.composition} • </span>}
                                    {medicine.manufacturerName || (medicine as any).manufacturer}
                                </div>
                            </button>
                        ))}

                        {onAddCustom && (
                            <button
                                type="button"
                                onClick={() => { onAddCustom(query); setIsOpen(false); }}
                                className={`w-full px-4 py-3 text-left text-sm flex items-center gap-2 transition-colors border-t border-[#e2e8f0] bg-[#f8fafc] ${selectedIndex === results.length ? 'text-[#0ea5a3] bg-[#0ea5a3]/5 font-bold' : 'text-gray-600 hover:bg-[#f1f5f9]'
                                    }`}
                            >
                                <div className="w-6 h-6 rounded-full bg-white border border-[#e2e8f0] flex items-center justify-center shadow-sm">
                                    <FiPlus className="w-3.5 h-3.5" />
                                </div>
                                <span>Add "<span className="font-bold underline text-[#0ea5a3]">{query}</span>" as new medicine</span>
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
