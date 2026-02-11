'use client';

import { useState, useEffect } from 'react';
import { useBillingState } from '@/lib/hooks/useBillingState';
import { useRouter, usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { FiZap, FiShield, FiClock, FiStar, FiChevronRight, FiX, FiLock, FiCheck, FiArrowUpRight } from 'react-icons/fi';
import { useAuthStore } from '@/lib/store/auth-store';

/**
 * Seductive Premium Subscription Expiry Modal
 * Redesigned for a high-end, inviting, and professional feel.
 */
export default function SubscriptionExpiryModal() {
    const router = useRouter();
    const pathname = usePathname();
    const { daysRemaining } = useBillingState();
    const { isLoading } = useAuthStore();
    const [isOpen, setIsOpen] = useState(false);

    useEffect(() => {
        if (isLoading) return;
        const isExpired = daysRemaining <= 0;
        const isNotOnBillingPage = pathname ? !pathname.includes('/store/billing') : true;

        if (isExpired && isNotOnBillingPage) {
            setIsOpen(true);
        } else {
            setIsOpen(false);
        }
    }, [daysRemaining, pathname, isLoading]);

    if (!isOpen) return null;

    return (
        <AnimatePresence>
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 sm:p-0">
                {/* Sharp Dark Backdrop (No Blur) */}
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setIsOpen(false)}
                    className="absolute inset-0 bg-[#061e1b]/95"
                />

                {/* Structured Premium Modal */}
                <motion.div
                    initial={{ opacity: 0, scale: 0.98, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98, y: 10 }}
                    className="relative max-w-lg w-full bg-white rounded-3xl shadow-[0_30px_60px_rgba(0,0,0,0.5)] overflow-hidden border border-emerald-900/10"
                >
                    {/* Brand Header Section */}
                    <div className="bg-[#0b2b26] p-8 pb-16 relative overflow-hidden">
                        {/* Technical Grid Pattern Overlay */}
                        <div className="absolute inset-0 opacity-[0.03] pointer-events-none"
                            style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 0)', backgroundSize: '24px 24px' }} />

                        <div className="relative z-10 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-xl bg-emerald-500 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20">
                                    <FiStar className="w-5 h-5" />
                                </div>
                                <span className="text-emerald-500 font-black text-[10px] uppercase tracking-[0.35em]">Elite Status Paused</span>
                            </div>
                            <button
                                onClick={() => setIsOpen(false)}
                                className="w-9 h-9 rounded-xl bg-white/5 flex items-center justify-center text-white/40 hover:text-white hover:bg-white/10 transition-all"
                            >
                                <FiX className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="relative z-10 mt-10">
                            <h2 className="text-4xl font-black text-white tracking-tight leading-tight">
                                Elevate Your <span className="text-emerald-400 italic">Legacy.</span>
                            </h2>
                            <p className="text-white/50 font-medium mt-4 text-lg leading-relaxed max-w-sm">
                                Your pharmacy has evolved beyond limits. Continue the momentum with the power that fuels your growth.
                            </p>
                        </div>
                    </div>

                    {/* Features & Value Proposition */}
                    <div className="bg-white -mt-8 rounded-t-[2.5rem] relative z-20 p-8 pt-12">
                        <div className="grid grid-cols-1 gap-1 border-b border-gray-100 pb-8 mb-8">
                            {[
                                { title: "Automated GST Intelligence", desc: "Digital reports & effortless compliance", icon: <FiShield /> },
                                { title: "AI-Powered Inventory Forecasts", desc: "Intelligence that predicts your stock needs", icon: <FiArrowUpRight /> },
                                { title: "Smart Instant WhatsApp Billing", desc: "Digital receipts sent directly to customers", icon: <FiZap /> }
                            ].map((item, i) => (
                                <div key={i} className="flex items-start gap-4 p-4 rounded-2xl hover:bg-gray-50/50 transition-colors group">
                                    <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0 group-hover:bg-emerald-100 transition-colors">
                                        {item.icon}
                                    </div>
                                    <div>
                                        <h4 className="text-[15px] font-black text-gray-900 tracking-tight">{item.title}</h4>
                                        <p className="text-[11px] text-gray-500 font-semibold">{item.desc}</p>
                                    </div>
                                    <div className="ml-auto w-5 h-5 text-emerald-500 opacity-40">
                                        <FiCheck />
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Preferred Tier Highlighter */}
                        <div className="bg-[#f8faf9] rounded-3xl p-5 border border-emerald-100 flex items-center justify-between gap-6 mb-8">
                            <div className="flex-1">
                                <div className="text-[9px] font-black text-emerald-600 uppercase tracking-[0.2em] mb-1">Business Choice</div>
                                <h3 className="text-lg font-black text-gray-900">HopeRx Professional</h3>
                            </div>
                            <div className="text-right shrink-0">
                                <div className="text-2xl font-[900] text-gray-900">₹999<span className="text-sm font-bold text-gray-400">/mo</span></div>
                            </div>
                        </div>

                        {/* CTA Section - Refined Size */}
                        <div className="space-y-4">
                            <button
                                onClick={() => router.push('/store/billing')}
                                className="w-full py-4 bg-emerald-600 text-white rounded-2xl font-black text-lg shadow-[0_15px_30px_-5px_rgba(16,185,129,0.3)] hover:bg-emerald-500 hover:shadow-emerald-500/40 hover:-translate-y-0.5 active:translate-y-0 transition-all flex items-center justify-center gap-3 group"
                            >
                                Activate Elite Access
                                <FiArrowUpRight className="w-5 h-5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                            </button>

                            <div className="flex items-center justify-center gap-4 text-[9px] font-black text-gray-400 uppercase tracking-[0.2em]">
                                <span className="flex items-center gap-1.5">
                                    <FiLock className="w-3 h-3" />
                                    Secure Activation
                                </span>
                                <span className="w-1 h-1 bg-gray-200 rounded-full" />
                                <span className="flex items-center gap-1.5">
                                    <FiZap className="w-3 h-3 text-amber-500" />
                                    Zero Downtime
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Aesthetic Brand Bar */}
                    <div className="h-1.5 w-full flex">
                        <div className="flex-1 bg-emerald-400" />
                        <div className="flex-1 bg-emerald-600" />
                        <div className="flex-1 bg-[#0b2b26]" />
                    </div>
                </motion.div>
            </div>
        </AnimatePresence>
    );
}
