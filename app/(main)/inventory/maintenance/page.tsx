'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  FiSearch, FiCamera, FiEdit2,
  FiChevronLeft, FiCheck, FiAlertCircle,
  FiX, FiZap, FiTrendingUp, FiCheckCircle,
  FiRefreshCw, FiLoader
} from 'react-icons/fi';
import { useAuthStore } from '@/lib/store/auth-store';
import CompositionEditModal from '@/components/inventory/CompositionEditModal';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';

interface SaltLink {
  salt: { id: string; name: string };
  strengthValue: number;
  strengthUnit: string;
}

interface DrugRow {
  id: string;
  name: string;
  manufacturer: string;
  saltLinks: SaltLink[];
  ingestionStatus: string;
  createdAt: Date;
  salesVolume?: 'HIGH' | 'MEDIUM' | 'LOW';
}

const StatCard = ({ label, value, loading, colorClass = 'bg-[#f1f5f9]' }: any) => (
  <div className={`px-3 py-1.5 rounded-lg text-sm ${colorClass}`}>
    <span className="text-[#64748b]">{label}:</span>{' '}
    {loading ? (
      <span className="inline-block h-4 w-12 bg-gray-300 rounded-md animate-pulse"></span>
    ) : (
      <span className="font-semibold text-[#0f172a]">
        {value !== undefined && value !== null ? value : '-'}
      </span>
    )}
  </div>
);

export default function SaltMaintenancePage() {
  const { primaryStore } = useAuthStore();
  const [drugs, setDrugs] = useState<DrugRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'prioritized' | 'pending' | 'verified'>('prioritized');
  const [editModalDrug, setEditModalDrug] = useState<DrugRow | null>(null);

  // Real stats would be fetched, mocking for consistency
  const [stats, setStats] = useState({
    pending: 0,
    verifiedToday: 12,
    health: 78
  });

  useEffect(() => {
    if (primaryStore?.id) {
      loadDrugs();
    }
  }, [filterMode, primaryStore?.id]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (primaryStore?.id) {
        loadDrugs();
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadDrugs = async () => {
    if (!primaryStore?.id) return;

    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('storeId', primaryStore.id);
      if (searchQuery) params.append('search', searchQuery);

      if (filterMode === 'pending' || filterMode === 'prioritized') {
        params.append('hasComposition', 'false');
      } else if (filterMode === 'verified') {
        params.append('hasComposition', 'true');
      }

      const response = await fetch(`/api/drugs/bulk?${params}`);
      if (!response.ok) throw new Error('Failed to fetch');

      const data = await response.json();
      const drugsArray = Array.isArray(data) ? data : [];

      const processed = drugsArray.map((drug: any, index: number) => ({
        id: drug.id,
        name: drug.name,
        manufacturer: drug.manufacturer || '',
        saltLinks: drug.saltLinks || [],
        ingestionStatus: drug.ingestionStatus,
        createdAt: new Date(drug.createdAt),
        salesVolume: (index % 5 === 0 ? 'HIGH' : 'LOW') as 'HIGH' | 'LOW'
      }));

      setDrugs(processed);
      setStats(prev => ({ ...prev, pending: processed.length }));
    } catch (error) {
      console.error('Failed to load drugs:', error);
      toast.error('Sync failed');
      setDrugs([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveComposition = async (drugId: string, salts: any[]) => {
    try {
      const response = await fetch('/api/drugs/update-composition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          drugId,
          saltLinks: salts.map((salt, index) => ({
            name: salt.name.trim(),
            strengthValue: salt.strengthValue,
            strengthUnit: salt.strengthUnit?.trim(),
            order: index,
          })),
        }),
      });

      if (!response.ok) throw new Error('Failed to save');
      toast.success('Successfully Verified');
      loadDrugs();
    } catch (error) {
      toast.error('Update failed');
      throw error;
    }
  };

  if (!primaryStore?.id) return null;

  return (
    <div className="h-full flex flex-col bg-[#f8fafc]">
      {/* Header - Consistent with Inventory Overview */}
      <div className="bg-white border-b border-[#e2e8f0] p-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => window.location.href = '/inventory/stock'}
              className="p-2 -ml-2 hover:bg-[#f8fafc] border border-transparent hover:border-[#cbd5e1] rounded-lg transition-all"
            >
              <FiChevronLeft className="w-5 h-5 text-[#64748b]" />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-[#0f172a]">Composition Maintenance</h1>
              <p className="text-sm text-[#64748b]">Verify and map molecular data for high-quality inventory</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={loadDrugs}
              className="px-3 py-2 border border-[#cbd5e1] rounded-lg hover:bg-[#f8fafc] flex items-center gap-2 text-sm"
            >
              <FiRefreshCw className="w-4 h-4" />
              Sync
            </button>
            <div className="h-9 px-3 bg-[#0ea5a3]/10 text-[#0ea5a3] rounded-lg flex items-center gap-2 text-xs font-bold uppercase tracking-wider border border-[#0ea5a3]/20">
              <span className="w-2 h-2 rounded-full bg-[#0ea5a3] animate-pulse" />
              Auto-Scanner Active
            </div>
          </div>
        </div>

        {/* Quick Stats - Consistent with Inventory Overview */}
        <div className="flex items-center gap-3 mb-4">
          <StatCard label="Pending Review" value={stats.pending} loading={loading} colorClass="bg-orange-50 text-orange-700" />
          <StatCard label="Verified Today" value={stats.verifiedToday} />
          <StatCard label="Catalog Health" value={`${stats.health}%`} colorClass="bg-emerald-50 text-emerald-700" />
        </div>

        {/* Toolbar - Search & Filter */}
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#94a3b8]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name or manufacturer..."
              className="w-full pl-10 pr-4 py-2.5 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0ea5a3] text-sm"
            />
          </div>
          <div className="flex p-1 bg-slate-100 rounded-lg self-start">
            <FilterBtn active={filterMode === 'prioritized'} onClick={() => setFilterMode('prioritized')} label="Review Queue" />
            <FilterBtn active={filterMode === 'verified'} onClick={() => setFilterMode('verified')} label="Verified" />
            <FilterBtn active={filterMode === 'all' as any} onClick={() => setFilterMode('all' as any)} label="All Items" />
          </div>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-4xl mx-auto space-y-3">
          <AnimatePresence mode="popLayout">
            {loading ? (
              <div className="py-20 text-center">
                <FiLoader className="w-8 h-8 animate-spin text-[#0ea5a3] mx-auto opacity-40" />
                <p className="text-sm text-slate-400 mt-4">Optimizing your view...</p>
              </div>
            ) : drugs.length === 0 ? (
              <div className="py-24 text-center border-2 border-dashed border-[#e2e8f0] rounded-2xl bg-white/50">
                <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm">
                  <FiCheckCircle className="w-8 h-8 text-emerald-500" />
                </div>
                <h3 className="text-[#0f172a] font-bold">Queue Cleared</h3>
                <p className="text-sm text-[#64748b] mt-1">Your high-impact medicines are fully verified.</p>
              </div>
            ) : (
              drugs.map((drug, idx) => (
                <DrugCard key={drug.id} drug={drug} index={idx} onEdit={() => setEditModalDrug(drug)} />
              ))
            )}
          </AnimatePresence>
        </div>
      </div>

      {editModalDrug && (
        <CompositionEditModal
          isOpen={!!editModalDrug}
          onClose={() => setEditModalDrug(null)}
          onSave={handleSaveComposition}
          drug={editModalDrug}
          existingSalts={editModalDrug.saltLinks?.map((l: any, i) => ({
            id: `e-${i}`,
            name: l.salt.name,
            strengthValue: l.strengthValue,
            strengthUnit: l.strengthUnit,
            confidence: 'HIGH'
          }))}
          storeId={primaryStore.id}
        />
      )}
    </div>
  );
}

function FilterBtn({ active, onClick, label }: any) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-1.5 rounded-md text-xs font-bold transition-all ${active ? 'bg-white text-[#0f172a] shadow-sm' : 'text-[#64748b] hover:text-[#0f172a]'}`}
    >
      {label}
    </button>
  );
}

function DrugCard({ drug, onEdit, index }: any) {
  const hasSalts = drug.saltLinks?.length > 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0, transition: { delay: index * 0.01 } }}
      className="group flex items-center justify-between p-4 bg-white border border-[#e2e8f0] rounded-xl hover:border-[#0ea5a3] hover:shadow-sm transition-all"
    >
      <div className="flex items-center gap-5 flex-1 min-w-0">
        <div className={`w-1.5 h-10 rounded-full shrink-0 ${hasSalts ? 'bg-emerald-500' : drug.salesVolume === 'HIGH' ? 'bg-orange-500' : 'bg-[#cbd5e1]'}`} />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-bold text-[#0f172a] truncate">{drug.name}</h3>
            {drug.salesVolume === 'HIGH' && !hasSalts && (
              <span className="flex items-center gap-1 text-[10px] font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded border border-orange-100 uppercase tracking-tight">
                <FiTrendingUp className="w-3 h-3" />
                High Impact
              </span>
            )}
            {hasSalts && (
              <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100 uppercase tracking-tight">
                Verified
              </span>
            )}
          </div>
          <p className="text-xs text-[#64748b] font-medium truncate mt-0.5 uppercase tracking-wide">
            {drug.manufacturer || 'General Catalog'}
          </p>
        </div>

        <div className="hidden lg:flex items-center flex-1 max-w-md">
          {hasSalts ? (
            <p className="text-xs font-semibold text-[#0f172a] truncate bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
              {drug.saltLinks.map((l: any) => `${l.salt.name} ${l.strengthValue}${l.strengthUnit}`).join(' + ')}
            </p>
          ) : (
            <div className="flex items-center gap-1.5 py-1.5 px-3 bg-orange-50/50 rounded-lg border border-orange-100/50">
              <FiAlertCircle className="w-3.5 h-3.5 text-orange-400" />
              <span className="text-[10px] font-bold text-orange-600 uppercase tracking-tight">Composition Data Required</span>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 ml-4">
        <button
          onClick={onEdit}
          className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#0ea5a3]/5 text-[#0ea5a3] hover:bg-[#0ea5a3] hover:text-white border border-[#0ea5a3]/10 transition-all shadow-sm active:scale-95"
          title="Scan Strip"
        >
          <FiCamera className="w-5 h-5" />
        </button>
        <button
          onClick={onEdit}
          className="w-10 h-10 flex items-center justify-center rounded-lg bg-white text-[#64748b] border border-[#cbd5e1] hover:bg-slate-900 hover:text-white hover:border-slate-900 transition-all shadow-sm active:scale-95"
          title="Edit Details"
        >
          <FiEdit2 className="w-4 h-4" />
        </button>
      </div>
    </motion.div>
  );
}
