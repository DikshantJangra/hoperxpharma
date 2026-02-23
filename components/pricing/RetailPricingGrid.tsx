import { useRef, useState, useEffect } from 'react';
import { FiCheck, FiZap, FiStar, FiShield, FiTrendingUp, FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { PaymentButton } from '@/components/payments/PaymentButton';
import { formatPrice } from '@/lib/constants/pricing-constants';
import { motion, AnimatePresence } from 'framer-motion';

interface Plan {
    id: string;
    name: string;
    displayName: string;
    description: string;
    price: string | number;
    billingCycle: 'monthly' | 'yearly';
}

interface RetailPricingGridProps {
    plans: Plan[];
    storeId: string;
    user: any;
    billingCycle: 'monthly' | 'yearly';
    onSuccess: () => void;
}

export function RetailPricingGrid({
    plans,
    storeId,
    user,
    billingCycle,
    onSuccess
}: RetailPricingGridProps) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const [canScrollLeft, setCanScrollLeft] = useState(false);
    const [canScrollRight, setCanScrollRight] = useState(true);

    // Sort plans by price
    const sortedPlans = [...plans].sort((a, b) => parseFloat(a.price as string) - parseFloat(b.price as string));

    const checkScroll = () => {
        if (scrollRef.current) {
            const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
            setCanScrollLeft(scrollLeft > 20);
            setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 20);
        }
    };

    useEffect(() => {
        checkScroll();
        window.addEventListener('resize', checkScroll);
        return () => window.removeEventListener('resize', checkScroll);
    }, [sortedPlans]);

    const scroll = (direction: 'left' | 'right') => {
        if (scrollRef.current) {
            const scrollAmount = direction === 'left' ? -400 : 400;
            scrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
            setTimeout(checkScroll, 500);
        }
    };

    // Identify special tiers
    const getTierDetails = (plan: Plan) => {
        const name = plan.displayName.toLowerCase();
        const price = parseFloat(plan.price as string);

        if (price <= 10) return {
            tier: 'Offer',
            icon: <FiZap className="w-5 h-5 text-amber-500" />,
            color: 'amber',
            badge: 'Exclusive Entry',
            features: ['Full POS Access', 'Inventory Management', 'Basic Reports', 'Email Support']
        };

        if (name.includes('starter')) return {
            tier: 'Starter',
            icon: <FiTrendingUp className="w-5 h-5 text-blue-500" />,
            color: 'blue',
            badge: 'Essentials',
            features: ['Unlimited Billing', 'Expiry Tracking', 'Customer CRM', 'WhatsApp Integration']
        };

        if (name.includes('professional') || name.includes('pro')) return {
            tier: 'Professional',
            icon: <FiStar className="w-5 h-5 text-purple-500" />,
            color: 'purple',
            badge: 'Most Popular',
            features: ['AI Inventory Forecast', 'Multi-user Access', 'Advanced Analytics', 'Loyalty Program', '24/7 Priority Support']
        };

        if (name.includes('enterprise')) return {
            tier: 'Enterprise',
            icon: <FiShield className="w-5 h-5 text-emerald-500" />,
            color: 'emerald',
            badge: 'Scale Ready',
            features: ['Multi-store Sync', 'HQ Dashboard', 'Advanced API Access', 'Custom GST Reports', 'Dedicated Account Manager']
        };

        return {
            tier: 'Growth',
            icon: <FiZap className="w-5 h-5 text-gray-500" />,
            color: 'gray',
            badge: 'Advanced',
            features: ['All Starter Features', 'Advanced Reports']
        };
    };

    return (
        <div className="relative group/slider">
            {/* Scroll Buttons */}
            <AnimatePresence>
                {canScrollLeft && (
                    <motion.button
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -10 }}
                        onClick={() => scroll('left')}
                        className="absolute -left-6 top-1/2 -translate-y-1/2 z-20 w-12 h-12 bg-white rounded-2xl shadow-xl border border-gray-100 flex items-center justify-center text-gray-900 hover:bg-gray-50 transition-colors hidden md:flex"
                    >
                        <FiChevronLeft className="w-6 h-6" />
                    </motion.button>
                )}
            </AnimatePresence>

            <AnimatePresence>
                {canScrollRight && (
                    <motion.button
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 10 }}
                        onClick={() => scroll('right')}
                        className="absolute -right-6 top-1/2 -translate-y-1/2 z-20 w-12 h-12 bg-white rounded-2xl shadow-xl border border-gray-100 flex items-center justify-center text-gray-900 hover:bg-gray-50 transition-colors hidden md:flex"
                    >
                        <FiChevronRight className="w-6 h-6" />
                    </motion.button>
                )}
            </AnimatePresence>

            {/* Slider Container */}
            <div
                ref={scrollRef}
                onScroll={checkScroll}
                className="flex gap-6 overflow-x-auto pb-8 pt-4 no-scrollbar snap-x snap-mandatory px-4 -mx-4 scroll-smooth"
                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
                {sortedPlans.map((plan, index) => {
                    const details = getTierDetails(plan);
                    const isOffer = parseFloat(plan.price as string) <= 10;
                    const isPro = details.tier === 'Professional';

                    return (
                        <motion.div
                            key={plan.id}
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ delay: index * 0.05 }}
                            className={`relative flex-shrink-0 w-[320px] snap-center flex flex-col bg-white rounded-[2.5rem] border-2 transition-all duration-500 ${isPro ? 'border-purple-500 shadow-2xl shadow-purple-500/10' :
                                isOffer ? 'border-amber-400 shadow-xl shadow-amber-500/10' :
                                    'border-gray-100 hover:border-gray-200 hover:shadow-lg'
                                }`}
                        >
                            {/* Status Badge */}
                            <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest min-w-max bg-gray-900 text-white shadow-lg flex items-center gap-1.5">
                                <span className={
                                    details.color === 'emerald' ? 'text-emerald-400' :
                                        details.color === 'purple' ? 'text-purple-400' :
                                            details.color === 'amber' ? 'text-amber-400' :
                                                'text-blue-400'
                                }>
                                    {details.badge}
                                </span>
                            </div>

                            <div className="p-8 flex-1">
                                <div className="flex items-center justify-between mb-8">
                                    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${details.color === 'emerald' ? 'bg-emerald-50' :
                                        details.color === 'purple' ? 'bg-purple-50' :
                                            details.color === 'amber' ? 'bg-amber-50' :
                                                'bg-blue-50'
                                        }`}>
                                        {details.icon}
                                    </div>
                                    <div className="text-right">
                                        <div className="text-3xl font-black text-gray-900 leading-none">
                                            {formatPrice(billingCycle === 'yearly' && (plan as any).yearlyPrice ? parseFloat((plan as any).yearlyPrice) : parseFloat(plan.price as string))}
                                            <span className="text-[10px] font-bold text-emerald-600 block mt-1">+ 18% GST</span>
                                        </div>
                                        <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">
                                            /{billingCycle === 'yearly' ? 'year' : 'month'}
                                        </div>
                                    </div>
                                </div>

                                <h4 className="text-xl font-black text-gray-900 mb-3">{plan.displayName}</h4>
                                <p className="text-sm text-gray-500 mb-8 min-h-[60px] leading-relaxed line-clamp-3">{plan.description}</p>

                                <div className="space-y-4 mb-8">
                                    {details.features.map((feature, i) => (
                                        <div key={i} className="flex items-start gap-3">
                                            <div className={`mt-1 w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${isPro ? 'bg-purple-100' : 'bg-gray-100'
                                                }`}>
                                                <FiCheck className={`w-2.5 h-2.5 ${isPro ? 'text-purple-600' : 'text-gray-500'}`} />
                                            </div>
                                            <span className="text-[11px] font-bold text-gray-600 leading-tight">{feature}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="p-6 pt-0 mt-auto">
                                <PaymentButton
                                    planId={plan.id}
                                    storeId={storeId}
                                    billingCycle={billingCycle}
                                    amount={billingCycle === 'yearly' && (plan as any).yearlyPrice ? parseFloat((plan as any).yearlyPrice) * 1.18 : parseFloat(plan.price as string) * 1.18}
                                    planName={plan.displayName}
                                    user={user}
                                    onSuccess={onSuccess}
                                    className={`w-full py-4 rounded-2xl font-black text-sm transition-all flex items-center justify-center gap-2 group shadow-xl ${isPro ? 'bg-purple-600 hover:bg-purple-700 text-white shadow-purple-500/20' :
                                        isOffer ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-amber-500/20' :
                                            'bg-gray-900 hover:bg-black text-white'
                                        }`}
                                >
                                    Activate {details.tier}
                                    <FiChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                                </PaymentButton>
                            </div>
                        </motion.div>
                    );
                })}
            </div>

            {/* Pagination Dots (Visual Only) */}
            <div className="flex justify-center gap-2 mt-2">
                {sortedPlans.map((_, i) => (
                    <div key={i} className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${i === 0 ? 'bg-gray-900 w-4' : 'bg-gray-200'}`} />
                ))}
            </div>

            <style jsx global>{`
                .no-scrollbar::-webkit-scrollbar {
                    display: none;
                }
                .no-scrollbar {
                    -ms-overflow-style: none;
                    scrollbar-width: none;
                }
            `}</style>
        </div>
    );
}
