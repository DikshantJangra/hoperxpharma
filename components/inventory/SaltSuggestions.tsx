'use client';

import React, { useState, useEffect } from 'react';
import { FiCheck, FiLoader, FiZap } from 'react-icons/fi';
import { SaltSuggestionService, SuggestedSalt } from '@/lib/salt-intelligence/salt-suggestion-service';

interface SaltSuggestionsProps {
  medicineName: string;
  onSelect: (salt: SuggestedSalt) => void;
  onManualEntry: () => void;
  storeId?: string;
}

export default function SaltSuggestions({
  medicineName,
  onSelect,
  onManualEntry,
  storeId,
}: SaltSuggestionsProps) {
  const [suggestions, setSuggestions] = useState<SuggestedSalt[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (medicineName && medicineName.trim().length >= 3) {
      loadSuggestions();
    }
  }, [medicineName]);

  const loadSuggestions = async () => {
    setLoading(true);
    try {
      const results = await SaltSuggestionService.suggestSalts(medicineName);
      setSuggestions(results);
    } catch (err) {
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = async (salt: SuggestedSalt) => {
    if (storeId) {
      try {
        await SaltSuggestionService.recordUserChoice(medicineName, salt, storeId);
      } catch (err) { }
    }
    onSelect(salt);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-6 gap-3 bg-white rounded-2xl border border-[#e2e8f0]">
        <FiLoader className="h-5 w-5 animate-spin text-[#0ea5a3]" />
        <span className="text-xs font-bold text-[#64748b] uppercase tracking-widest">Querying Intelligence...</span>
      </div>
    );
  }

  if (suggestions.length === 0) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 px-1">
        <div className="w-6 h-6 bg-[#0ea5a3]/10 rounded-lg flex items-center justify-center text-[#0ea5a3]">
          <FiZap className="w-3.5 h-3.5" />
        </div>
        <h3 className="text-xs font-bold text-[#64748b] uppercase tracking-widest">Global Catalog Suggestions</h3>
      </div>

      <div className="grid grid-cols-1 gap-2">
        {suggestions.map((salt, index) => (
          <button
            key={index}
            onClick={() => handleSelect(salt)}
            className="flex items-center justify-between p-4 bg-white border border-[#e2e8f0] rounded-2xl hover:border-[#0ea5a3] hover:shadow-sm transition-all text-left group"
          >
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[#0f172a] tracking-tight">{salt.name}</span>
                {salt.strength && (
                  <span className="text-[10px] font-bold text-[#0ea5a3] bg-[#0ea5a3]/10 border border-[#0ea5a3]/20 px-2 py-0.5 rounded-full uppercase tracking-tighter">
                    {salt.strength}{salt.unit}
                  </span>
                )}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-tighter ${salt.confidence === 'HIGH' ? 'text-emerald-600 bg-emerald-50 border border-emerald-100' : 'text-[#64748b] bg-[#f1f5f9] border border-[#e2e8f0]'
                  }`}>
                  {salt.confidence} Match
                </span>
                <span className="text-[10px] text-[#94a3b8] font-medium uppercase tracking-widest">• Verified Source</span>
              </div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-[#f8fafc] text-[#cbd5e1] flex items-center justify-center group-hover:bg-[#0ea5a3] group-hover:text-white transition-all">
              <FiCheck className="w-4 h-4" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
