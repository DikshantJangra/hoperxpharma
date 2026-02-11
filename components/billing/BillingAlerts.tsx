'use client';

import { useState, useEffect } from 'react';
import { useBillingState } from '@/lib/hooks/useBillingState';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { FiAlertCircle, FiClock, FiZap, FiX, FiArrowRight } from 'react-icons/fi';
import { FaCrown } from 'react-icons/fa';

/**
 * Premium Billing Alerts
 * Shows seductive, high-end notifications 7, 3, and 1 day before expiry.
 */
export default function BillingAlerts() {
    const router = useRouter();
    const { daysRemaining, isPaid, isTrial } = useBillingState();
    const [visible, setVisible] = useState(false);
    const [dismissed, setDismissed] = useState(false);

    useEffect(() => {
        // Only show if trial or subscription is about to end
        // Trigger on days: 7, 3, 1
        const relevantDays = [7, 3, 1];
        if (relevantDays.includes(daysRemaining) && !dismissed) {
            setVisible(true);
        } else {
            setVisible(false);
        }
    }, [daysRemaining, dismissed]);

    if (!visible) return null;

    const getAlertContent = () => {
        switch (daysRemaining) {
            case 7:
                return {
                    title: "A Week of Excellence Left",
                    description: "Your premium journey is reaching a milestone. Keep the momentum going without interruption.",
                    icon: <FaCrown className="w-5 h-5" />,
                    color: "from-emerald-500 to-teal-600",
                    cta: "Secure My Access"
                };
            case 3:
                return {
                    title: "Don't Break the Flow",
                    description: "Only 72 hours left of uninterrupted pharmacy operations. Your data and speed are precious.",
                    icon: <FiZap className="w-5 h-5 text-amber-300 animate-pulse" />,
                    color: "from-amber-500 to-orange-600",
                    cta: "Renew Now"
                };
            case 1:
                return {
                    title: "Final 24 Hours",
                    description: "Your premium access evaporates tomorrow. Don't let your pharmacy slow down.",
                    icon: <FiClock className="w-5 h-5 text-white animate-spin-slow" />,
                    color: "from-rose-500 to-red-600",
                    cta: "Instant Renewal"
                };
            default:
                return null;
        }
    };

    const content = getAlertContent();
    if (!content) return null;

    return (
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0, y: -20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -20, scale: 0.95 }}
                className="fixed top-20 right-6 z-[60] max-w-sm w-full"
            >
                <div className={`relative overflow-hidden bg-gradient-to-r ${content.color} rounded-2xl shadow-2xl p-5 text-white border border-white/20 backdrop-blur-xl`}>
                    {/* Background Glow */}
                    <div className="absolute top-0 right-0 -mr-8 -mt-8 w-32 h-32 bg-white/10 rounded-full blur-3xl" />
                    <div className="absolute bottom-0 left-0 -ml-8 -mb-8 w-24 h-24 bg-black/10 rounded-full blur-2xl" />

                    <div className="relative z-10 flex gap-4">
                        <div className="w-12 h-12 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0 shadow-inner">
                            {content.icon}
                        </div>
                        <div className="flex-1 min-w-0">
                            <h4 className="font-bold text-lg tracking-tight mb-1">{content.title}</h4>
                            <p className="text-white/80 text-sm leading-relaxed mb-4">
                                {content.description}
                            </p>
                            <div className="flex items-center gap-3">
                                <button
                                    onClick={() => router.push('/store/billing')}
                                    className="bg-white text-gray-900 px-4 py-2 rounded-xl text-xs font-bold hover:bg-white/90 transition-all flex items-center gap-2 group"
                                >
                                    {content.cta}
                                    <FiArrowRight className="group-hover:translate-x-1 transition-transform" />
                                </button>
                                <button
                                    onClick={() => setDismissed(true)}
                                    className="text-white/60 hover:text-white text-xs font-medium transition-colors"
                                >
                                    Later
                                </button>
                            </div>
                        </div>
                        <button
                            onClick={() => setDismissed(true)}
                            className="text-white/40 hover:text-white p-1 h-fit transition-colors"
                        >
                            <FiX size={18} />
                        </button>
                    </div>
                </div>
            </motion.div>
        </AnimatePresence>
    );
}
