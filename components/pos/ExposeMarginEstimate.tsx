'use client';

import { useState, useEffect, useMemo } from 'react';
import { toast } from 'sonner';
import { FiPackage, FiX, FiCheckCircle } from 'react-icons/fi';
import { useAuthStore } from '@/lib/store/auth-store';
import SecureMarginReveal from '@/components/common/SecureMarginReveal';
import * as salesLedgerApi from '@/lib/api/salesLedger';
import { MarginStats } from '@/types/finance';

interface ExposeMarginEstimateProps {
    items: any[];
    additionalDiscount?: number;
}

export default function ExposeMarginEstimate({ items, additionalDiscount = 0 }: ExposeMarginEstimateProps) {
    const { user } = useAuthStore();
    const [marginStats, setMarginStats] = useState<MarginStats | null>(null);
    const [loading, setLoading] = useState(false);
    const [show, setShow] = useState(false);



    // CRITICAL FIX: Create stable tracking values for dependencies
    // Use useMemo to ensure these only change when actual values change
    const batchIdsHash = useMemo(() => {
        if (!items || items.length === 0) return '';
        return items.map(item => item.batchId || 'MISSING').join('|');
    }, [items]);

    const qtyPriceHash = useMemo(() => {
        if (!items || items.length === 0) return '';
        return items.map(item => `${item.qty || 0}@${item.price || item.mrp || 0}-${item.discount || 0}`).join('|');
    }, [items]);

    // Track total item count to detect deletions/additions
    const itemsCount = items?.length || 0;

    // Auto-update when items change, but only if visible
    // CRITICAL: Track batchIds to ensure margin updates when batch selection changes
    useEffect(() => {
        if (!show || !items || items.length === 0) return;

        const timer = setTimeout(() => {
            handleEstimate(true); // silent update
        }, 800); // 800ms debounce

        return () => clearTimeout(timer);
    }, [
        batchIdsHash,  // ✅ Stable tracking of batch changes
        qtyPriceHash,  // ✅ Stable tracking of quantity/price changes
        itemsCount,    // ✅ Stable tracking of item count
        additionalDiscount, // ✅ Track overall discount changes
        show
    ]);

    const handleEstimate = async (silent = false) => {
        if (!silent) setLoading(true);
        if (!show) setShow(true);

        try {
            // Sanitize payload: Ensure Price and Unit are correct
            // The Basket often stores 'qty' in Base Units (Tablets), but 'unit' might default to 'Strip'.
            // We need to calculate the REAL unit price (Per Tablet) if that's what's being sold.

            // Filter out items without batchId BEFORE sending to backend
            const validItems = items.filter(item => {
                if (!item.batchId) {
                    console.error('❌ Skipping item without batchId in margin estimation:', {
                        name: item.name,
                        id: item.id,
                        drugId: item.drugId
                    });
                    return false;
                }
                return true;
            });

            if (validItems.length === 0) {
                if (!silent) toast.error('No valid items for margin calculation');
                return;
            }

            const payload = validItems.map(item => {
                const conversionFactor = Number(item.conversionFactor) || 1;
                let effectivePrice = Number(item.price);

                if (!effectivePrice || isNaN(effectivePrice)) {
                    if (item.lineTotal && item.qty) {
                        effectivePrice = Number(item.lineTotal) / Number(item.qty);
                    } else if (item.mrp) {
                        effectivePrice = Number(item.mrp) / conversionFactor;
                    } else {
                        effectivePrice = 0;
                    }
                }

                // ✅ FIX: Apply item discount to price
                const itemDiscount = Number(item.discount) || 0;
                if (itemDiscount > 0) {
                    effectivePrice = (effectivePrice * item.qty - itemDiscount) / item.qty;
                }

                console.log('📊 [MARGIN] Item:', item.name, '| Qty:', item.qty, '| Price:', effectivePrice, '| MRP:', item.mrp, '| Discount:', item.discount);

                return {
                    batchId: item.batchId,
                    qty: item.qty,
                    unit: item.unit || item.displayUnit,
                    price: effectivePrice,
                    mrp: item.mrp,
                    discount: 0, // Already applied to price
                    gstRate: item.gstRate,
                    conversionFactor: item.conversionFactor,
                    unitsPerPack: item.unitsPerPack || item.tabletsPerStrip,
                    name: item.name,
                    drugId: item.drugId || item.id,
                    id: item.id
                };
            });

            console.log('📤 [MARGIN] Sending payload:', JSON.stringify(payload, null, 2));
            console.log('💰 [MARGIN] Additional discount from POS:', additionalDiscount);
            const stats = await salesLedgerApi.estimateMargin(payload);
            console.log('📥 [MARGIN] Received stats:', stats);

            if (stats && additionalDiscount > 0) {
                console.log('⚠️ [MARGIN] Adjusting for additional discount:', additionalDiscount);
                const adjustedTotalMargin = (stats.totalMargin || 0) - additionalDiscount;
                const adjustedStats: MarginStats = {
                    ...stats,
                    totalMargin: adjustedTotalMargin,
                    netMarginPercent: stats.totalRevenue > 0
                        ? Number(((adjustedTotalMargin / stats.totalRevenue) * 100).toFixed(2))
                        : stats.netMarginPercent,
                };
                console.log('📊 [MARGIN] Adjusted stats:', adjustedStats);
                setMarginStats(adjustedStats);
            } else {
                console.log('✅ [MARGIN] No adjustment needed, using raw stats');
                setMarginStats(stats);
            }
        } catch (e: any) {
            console.error('❌ [MARGIN] Error:', e);
            console.error('❌ [MARGIN] Error message:', e.message);
            console.error('❌ [MARGIN] Error response:', e.response?.data);
            if (!silent) toast.error('Failed to estimate margin: ' + (e.response?.data?.message || e.message));
            // Don't clear stats on silent fail to avoid flicker
        } finally {
            setLoading(false);
        }
    };

    // Only render for Owner/Admin and if items exist
    if (!user || !['OWNER', 'ADMIN'].includes(user.role)) return null;
    if (!items || items.length === 0) return null;

    if (!show) {
        return (
            <div className="mt-3">
                <button
                    onClick={() => handleEstimate(false)}
                    className="w-full text-xs font-semibold text-emerald-600/80 hover:text-emerald-800 flex items-center justify-center gap-2 transition-all hover:bg-emerald-50 py-3 rounded-lg border border-emerald-100/50 border-dashed"
                    title="Provisional Estimate (Private)"
                >
                    <FiPackage className="w-3.5 h-3.5" /> Check Potential Margin
                </button>
            </div>
        )
    }

    return (
        <div className="mt-4 mb-2 p-3 bg-emerald-50/50 rounded-lg border border-emerald-100/50 animate-in fade-in slide-in-from-top-1 select-none">
            <div className="flex items-center justify-between mb-3 border-b border-emerald-100/50 pb-2">
                <div className="flex items-center gap-1.5">
                    <FiCheckCircle className="w-3 h-3 text-emerald-600" />
                    <span className="text-xs font-semibold text-emerald-800">Provisional Profit</span>
                </div>
                <button
                    onClick={() => { setShow(false); setMarginStats(null); }}
                    className="text-emerald-400 hover:text-emerald-700 p-0.5"
                >
                    <FiX size={12} />
                </button>
            </div>

            {loading ? (
                <div className="flex flex-col gap-2">
                    <div className="h-6 w-24 bg-emerald-200/50 rounded animate-pulse"></div>
                    <div className="h-4 w-16 bg-emerald-100/50 rounded animate-pulse"></div>
                </div>
            ) : marginStats ? (
                <div className="flex items-end justify-between gap-4">
                    <div>
                        <div className="text-[10px] text-emerald-600/70 font-medium mb-0.5">Estimated Profit</div>
                        <SecureMarginReveal
                            value={marginStats.totalMargin}
                            label=""
                            blurIntensity='medium'
                        />
                    </div>
                    <div className="text-right">
                        <div className="text-[10px] text-emerald-600/70 font-medium mb-0.5">Margin %</div>
                        <SecureMarginReveal
                            value={marginStats.netMarginPercent}
                            label=""
                            isCurrency={false}
                            blurIntensity='medium'
                        />
                    </div>
                </div>
            ) : (
                <span className="text-xs text-red-400">Unavailable</span>
            )}

            <div className="mt-2 text-[9px] text-center text-emerald-600/40 italic flex justify-between px-2">
                <span>Simple Margin (Revenue - Cost)</span>
            </div>
        </div>
    )
}
