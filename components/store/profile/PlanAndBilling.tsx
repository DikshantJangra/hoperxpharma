'use client';

import { useEffect, useState } from "react";
import { useAuthStore } from "@/lib/store/auth-store";
import { userApi } from "@/lib/api/user";
import { apiClient } from "@/lib/api/client";
import { PaymentButton } from "@/components/payments/PaymentButton";
import { PaymentHistory } from "@/components/payments/PaymentHistory";
import {
    FiCheck, FiShield, FiClock, FiPlus, FiLock,
    FiTrendingUp, FiUsers, FiZap, FiAlertOctagon
} from "react-icons/fi";
import { FaCrown } from "react-icons/fa";
import {
    BUSINESS_VERTICALS,
    COMBO_BUNDLES,
    formatPrice,
    getVerticalPrice,
} from "@/lib/constants/pricing-constants";
import { ComboBundleSection } from "@/components/pricing/ComboBundle";
import { useBillingState } from "@/lib/hooks/useBillingState";
import { BillingState } from "@/lib/constants/billing-states";
import { HiCheckBadge } from "react-icons/hi2";
import { RetailPricingGrid } from "@/components/pricing/RetailPricingGrid";

export default function PlanAndBilling() {
    const { user } = useAuthStore();
    const [store, setStore] = useState<any>(null);
    const [plans, setPlans] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchData = async () => {
        try {
            const storeData = await userApi.getPrimaryStore();
            setStore(storeData);

            // Fetch plans from backend API
            try {
                const plansResponse = await apiClient.get('/subscriptions/plans');
                setPlans(plansResponse.data || []);
            } catch (planError) {
                console.error('[PlanAndBilling] Failed to fetch plans:', planError);
            }
        } catch (err) {
            console.error("Failed to load data", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    // Refetch when user changes (after payment success)
    useEffect(() => {
        if (user) {
            fetchData();
        }
    }, [user]);

    const { state: billingState, daysRemaining, isPaid, isTrialExpired, isPaymentOverdue } = useBillingState();

    // Get active verticals from subscription (new schema) or fallback
    const subscription = store?.subscription;

    // Get active verticals from subscription (new schema) or fallback
    const activeVerticalIds = subscription?.activeVerticals?.length > 0
        ? subscription.activeVerticals
        : ['retail']; // Default fallback

    // Map active vertical IDs to full vertical objects
    const activeVerticals = activeVerticalIds
        .map((id: string) => {
            const key = id.toUpperCase();
            return BUSINESS_VERTICALS[key];
        })
        .filter(Boolean);

    // Available verticals (not yet subscribed)
    const availableVerticals = Object.values(BUSINESS_VERTICALS)
        .filter(v => !activeVerticalIds.includes(v.id.toLowerCase()));

    // Billing info
    const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
    const monthlyAmount = subscription?.monthlyAmount || 0;

    if (loading) {
        return <div className="animate-pulse space-y-8">
            <div className="h-32 bg-gray-100 rounded-3xl"></div>
            <div className="h-64 bg-gray-100 rounded-3xl"></div>
            <div className="h-48 bg-gray-100 rounded-3xl"></div>
        </div>;
    }

    return (
        <div className="space-y-10 max-w-5xl mx-auto">
            {/* 1. Unified Subscription Management */}
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-2xl font-black text-gray-900 tracking-tight">Current Plan</h2>
                        <p className="text-sm text-gray-500">Manage your active subscription and service tiers</p>
                    </div>
                    {!isPaid && (
                        <div className="flex items-center gap-4 bg-gray-100/50 p-1.5 rounded-2xl border border-gray-200">
                            <button
                                onClick={() => setBillingCycle('monthly')}
                                className={`px-4 py-1.5 text-xs font-bold rounded-xl transition-all ${billingCycle === 'monthly' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                            >
                                Monthly
                            </button>
                            <button
                                onClick={() => setBillingCycle('yearly')}
                                className={`px-4 py-1.5 text-xs font-bold rounded-xl transition-all ${billingCycle === 'yearly' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-200' : 'text-gray-500 hover:text-gray-700'}`}
                            >
                                Yearly <span className="opacity-70 ml-1">(-20%)</span>
                            </button>
                        </div>
                    )}
                </div>

                {/* Subscribed Module Display */}
                {activeVerticals.map((vertical: typeof BUSINESS_VERTICALS.RETAIL) => {
                    // Filter plans for this billing cycle and remove duplicates by display name + price
                    const seenPlans = new Set();
                    const retailPlans = plans
                        .filter(p => {
                            // Match Starter, Growth, or Scale plans
                            const name = p.name?.toLowerCase() || '';
                            const isCorePlan = name === 'starter' || name === 'growth' || name === 'scale' || name.includes('retail');

                            // Since our new simplified model uses a single plan record for both cycles (with price/yearlyPrice)
                            // we show the plan regardless of billingCycle field if the UI toggle is used,
                            // or we filter if the DB has separate records.
                            // In this case, we prefer the single record approach.
                            return isCorePlan && p.isActive;
                        })
                        .sort((a, b) => parseFloat(a.price) - parseFloat(b.price));

                    return (
                        <div key={vertical.id} className="relative">
                            <div className={`bg-white rounded-[2.5rem] border-2 ${isPaid ? 'border-emerald-500/20 shadow-xl shadow-emerald-500/5' : 'border-amber-200'} p-8 md:p-10 transition-all`}>
                                {/* Elite Status Badge */}
                                <div className="absolute -top-3 left-10 px-4 py-1.5 bg-gray-900 text-white rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-2 shadow-lg">
                                    <div className={`w-1.5 h-1.5 rounded-full ${isPaid ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                                    {isPaid ? 'Account Standing: Active' : 'Trial Period: Action Required'}
                                </div>

                                <div className="flex flex-col lg:flex-row gap-10">
                                    {/* Brand / Vertical Identity */}
                                    <div className="lg:w-1/3 space-y-4">
                                        <div className="w-20 h-20 rounded-3xl bg-emerald-50 border border-emerald-100 flex items-center justify-center">
                                            <FaCrown className="w-10 h-10 text-emerald-600" />
                                        </div>
                                        <div>
                                            <h3 className="text-3xl font-black text-gray-900 tracking-tight leading-none mb-2">{vertical.displayName}</h3>
                                            <p className="text-gray-500 text-sm leading-relaxed">{vertical.description}</p>
                                        </div>
                                        {isPaid && monthlyAmount > 0 && (
                                            <div className="pt-4 space-y-2">
                                                <div className="flex items-center justify-between text-xs font-bold text-gray-400 uppercase tracking-widest">
                                                    <span>Next Invoice</span>
                                                    <span>{store?.subscription?.currentPeriodEnd ? new Date(store.subscription.currentPeriodEnd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '-'}</span>
                                                </div>
                                                <div className="text-2xl font-black text-gray-900">
                                                    {formatPrice(monthlyAmount)}
                                                    <span className="text-sm font-normal text-gray-400 ml-1">/ {billingCycle === 'yearly' ? 'year' : 'month'}</span>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Pricing Options or Active Details */}
                                    <div className="lg:w-2/3">
                                        {!isPaid && retailPlans.length > 0 ? (
                                            <div className="space-y-8">
                                                <RetailPricingGrid
                                                    plans={retailPlans}
                                                    storeId={store?.id || user?.storeUsers?.[0]?.storeId || ''}
                                                    billingCycle={billingCycle}
                                                    user={{
                                                        firstName: user?.firstName,
                                                        lastName: user?.lastName,
                                                        email: user?.email,
                                                        phoneNumber: user?.phoneNumber,
                                                    }}
                                                    onSuccess={async () => {
                                                        const { refreshUserData } = await import('@/lib/store/auth-store').then(m => m.useAuthStore.getState());
                                                        await refreshUserData();
                                                    }}
                                                />
                                            </div>
                                        ) : isPaid ? (
                                            <div className="h-full flex flex-col justify-center gap-6 bg-gray-50/50 rounded-[2rem] p-8 border border-gray-100">
                                                <div className="grid grid-cols-2 gap-8">
                                                    <div className="space-y-1">
                                                        <span className="text-[10px] uppercase font-black tracking-widest text-gray-400">Billing Cycle</span>
                                                        <p className="text-lg font-bold text-gray-900 capitalize">{billingCycle}</p>
                                                    </div>
                                                    <div className="space-y-1 text-right">
                                                        <span className="text-[10px] uppercase font-black tracking-widest text-gray-400">Renewal In</span>
                                                        <p className="text-lg font-bold text-emerald-600">{daysRemaining} Days</p>
                                                    </div>
                                                </div>
                                                <div className="pt-6 border-t border-gray-200 flex items-center gap-3 text-sm text-gray-500">
                                                    <FiShield size={18} className="text-emerald-500" />
                                                    <span>Subscription is protected and active. All premium features are unlocked.</span>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="h-full flex items-center justify-center text-gray-400 italic font-medium p-10 bg-gray-50 rounded-[2rem] border border-dashed border-gray-200">
                                                No plans currently available for selection.
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* 2. Unified Billing History Section */}
            <div className="pt-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div>
                        <h3 className="text-2xl font-black text-gray-900 tracking-tight">Billing History</h3>
                        <p className="text-sm text-gray-500">View and download your transaction history</p>
                    </div>
                </div>
                <div className="bg-white rounded-[2.5rem] p-4 border-2 border-gray-100 shadow-sm">
                    {store?.id && <PaymentHistory storeId={store.id} />}
                </div>
            </div>

            <p className="text-center text-[10px] text-gray-400 uppercase tracking-[0.2em] font-black pb-10">
                HopeRx Pharma Elite Billing System • Secure Tier 1 Infrastructure
            </p>
        </div>
    );
}
