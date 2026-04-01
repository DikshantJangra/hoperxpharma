"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
    FiCheck, FiZap, FiTrendingUp, FiShield, FiArrowRight, FiClock,
    FiUsers, FiBarChart2, FiMail, FiMessageSquare, FiFileText,
    FiPackage, FiDollarSign, FiPhone, FiStar, FiAward, FiArrowLeft
} from "react-icons/fi";
import { toast } from "sonner";
import { useOnboarding } from "@/contexts/OnboardingContext";
import { onboardingApi } from "@/lib/api/onboarding";
import { useAuthStore } from "@/lib/store/auth-store";
import { apiClient } from "@/lib/api/client";
import { PaymentButton } from "@/components/payments/PaymentButton";

import Logo from "@/components/ui/Logo";

// ── UI Visual Mapping (Frontend Only - Not in DB) ──
const PLAN_VISUALS: Record<string, any> = {
    starter: {
        tagline: "For independent pharmacies",
        badge: null,
        gradient: "from-slate-600 to-slate-700",
        borderColor: "#64748b",
        features: [
            { icon: <FiPackage />, text: "Full Inventory Management", hl: false },
            { icon: <FiDollarSign />, text: "Billing & Point of Sale", hl: false },
            { icon: <FiUsers />, text: "Up to 500 patients", hl: false },
            { icon: <FiBarChart2 />, text: "Reports & Analytics", hl: false },
            { icon: <FiFileText />, text: "GST Invoicing & Returns", hl: false },
            { icon: <FiShield />, text: "1 GB Cloud Storage", hl: false },
            { icon: <FiMail />, text: "Email Support", hl: false },
        ]
    },
    growth: {
        tagline: "For growing pharmacies",
        badge: "RECOMMENDED",
        gradient: "from-emerald-500 to-teal-600",
        borderColor: "#10B981",
        features: [
            { icon: <FiCheck />, text: "Everything in Starter", hl: true },
            { icon: <FiUsers />, text: "Unlimited patients", hl: false },
            { icon: <FiShield />, text: "Multi-store (up to 3)", hl: true },
            { icon: <FiMessageSquare />, text: "WhatsApp Integration", hl: true },
            { icon: <FiMail />, text: "Email Automation", hl: true },
            { icon: <FiBarChart2 />, text: "Advanced Analytics & Insights", hl: false },
            { icon: <FiPackage />, text: "Smart Inventory Alerts", hl: false },
            { icon: <FiFileText />, text: "Audit Logs & Compliance", hl: true },
            { icon: <FiPhone />, text: "Priority Support", hl: false },
            { icon: <FiShield />, text: "5 GB Cloud Storage", hl: false },
        ]
    },
    scale: {
        tagline: "For pharmacy chains",
        badge: "BEST VALUE",
        gradient: "from-purple-500 to-indigo-600",
        borderColor: "#8B5CF6",
        features: [
            { icon: <FiCheck />, text: "Everything in Growth", hl: true },
            { icon: <FiUsers />, text: "Unlimited stores & users", hl: false },
            { icon: <FiZap />, text: "AI Demand Forecasting", hl: true },
            { icon: <FiBarChart2 />, text: "Custom Reports & Dashboards", hl: false },
            { icon: <FiFileText />, text: "API Access & Integrations", hl: true },
            { icon: <FiAward />, text: "Dedicated Account Manager", hl: true },
            { icon: <FiShield />, text: "Unlimited Cloud Storage", hl: false },
            { icon: <FiPhone />, text: "24/7 Phone Support", hl: false },
            { icon: <FiStar />, text: "Custom Feature Development", hl: true },
        ]
    }
};

interface Plan {
    id: string;
    name: string;
    displayName: string;
    description: string;
    price: number;
    yearlyPrice: number;
}

export default function SubscriptionPage() {
    const router = useRouter();
    const { state, completeOnboarding, setIsSubmitting, setIdempotencyKey, clearOnboardingData, isSubmitting: contextIsSubmitting } = useOnboarding();
    const { refreshUserData, primaryStore, user: authUser } = useAuthStore();
    const [plans, setPlans] = useState<Plan[]>([]);
    const [loadingPlans, setLoadingPlans] = useState(true);
    const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
    const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("yearly");
    const [isCreatingStore, setIsCreatingStore] = useState(false);
    const hasCreatedStore = useRef(false);

    // ── Fetch plans from DB ──
    useEffect(() => {
        const fetchPlans = async () => {
            try {
                const res = await apiClient.get('/subscriptions/plans');
                const fetchedPlans = res.data;

                // Use plans directly from DB
                const mappedPlans: Plan[] = fetchedPlans.map((p: any) => ({
                    id: p.id,
                    name: p.name,
                    displayName: p.displayName,
                    description: p.description,
                    price: p.price,
                    yearlyPrice: p.yearlyPrice || Math.round(p.price * 0.8) // Use DB yearlyPrice or fallback to 20% discount
                }));

                setPlans(mappedPlans);
                const growthPlan = mappedPlans.find((p: Plan) => p.name === 'growth');
                setSelectedPlanId(growthPlan?.id || mappedPlans[0]?.id || null);
            } catch (err) {
                console.error("Failed to fetch plans:", err);
                toast.error("Failed to load subscription plans.");
            } finally {
                setLoadingPlans(false);
            }
        };
        fetchPlans();
    }, []);

    // ── Helper to Prepare Onboarding Data ──
    const getOnboardingPayload = () => {
        const si = state.data.storeIdentity;
        const lic = state.data.licensing;

        const licenses: any[] = [];
        if (lic.dlNumberForm20) licenses.push({ type: 'Drug License (Form 20)', licenseNumber: lic.dlNumberForm20, issuedBy: "State Authority", issuedDate: lic.dlValidityStart || new Date().toISOString(), expiryDate: lic.dlValidityEnd || new Date().toISOString(), documentUrl: lic.dlDocument || null });
        if (lic.dlNumberForm21) licenses.push({ type: 'Drug License (Form 21)', licenseNumber: lic.dlNumberForm21, issuedBy: "State Authority", issuedDate: lic.dlValidityStart || new Date().toISOString(), expiryDate: lic.dlValidityEnd || new Date().toISOString(), documentUrl: lic.dlDocument || null });
        if (!lic.dlNumberForm20 && !lic.dlNumberForm21 && lic.dlNumber) licenses.push({ type: 'Drug License', licenseNumber: lic.dlNumber, issuedBy: "State Authority", issuedDate: lic.dlValidityStart || new Date().toISOString(), expiryDate: lic.dlValidityEnd || new Date().toISOString(), documentUrl: lic.dlDocument || null });
        if (lic.gstin) licenses.push({ type: 'GST', licenseNumber: lic.gstin, issuedBy: "GST Department", issuedDate: new Date().toISOString(), expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(), documentUrl: lic.gstCertificate || null });

        const operatingHours = state.data.timings?.is24x7 ? [] :
            (state.data.timings?.operatingDays || []).map(day => ({
                dayOfWeek: day as any,
                openTime: state.data.timings?.openTime || "09:00",
                closeTime: state.data.timings?.closeTime || "21:00",
                isClosed: false,
                lunchStart: state.data.timings?.lunchBreak ? state.data.timings?.lunchStart : null,
                lunchEnd: state.data.timings?.lunchBreak ? state.data.timings?.lunchEnd : null,
            }));

        return {
            store: {
                name: (si as any).storeName || si.pharmacyName,
                displayName: (si as any).storeName || si.pharmacyName || si.displayName,
                businessType: Array.isArray(si.businessType) ? si.businessType.join(',') : (si.businessType || "Retail Pharmacy"),
                addressLine1: si.address, city: si.city, state: si.state, pinCode: si.pinCode, landmark: si.landmark,
                phoneNumber: si.phoneNumber, email: si.email,
                gstin: lic.gstin, dlNumber: lic.dlNumber, pan: lic.pan,
                is24x7: state.data.timings?.is24x7 || false,
                homeDelivery: state.data.timings?.deliveryAvailable || false,
                profilePic: si.profilePic, profileBio: si.profileBio, storeLogo: si.storeLogo,
                contactName: `${si.ownerFirstName || ''} ${si.ownerLastName || ''}`.trim(),
                ownerFirstName: si.ownerFirstName, ownerLastName: si.ownerLastName,
                approvalPin: si.approvalPin,
            },
            licenses, operatingHours,
            suppliers: (state.data.suppliers || []).map(s => ({ ...s, category: s.category || 'Distributor' })),
            users: state.data.users || [],
            pos: state.data.pos, inventory: state.data.inventory,
            integrations: state.data.integrations, imports: state.data.imports,
        };
    };

    // ── Legacy Sync Store Creation (For Trial) ──
    const ensureStoreExists = async (): Promise<string | null> => {
        // Prevent duplicate store creation
        if (hasCreatedStore.current) {
            console.log("[Subscription] Store creation already in progress, skipping...");
            return primaryStore?.id || useAuthStore.getState().primaryStore?.id || null;
        }
        
        if (primaryStore?.id) {
            // Already have a store, but ensure it's marked complete
            try { await onboardingApi.markComplete(); } catch (e) { console.error("Mark complete failed:", e); }
            return primaryStore.id;
        }

        hasCreatedStore.current = true;
        setIsCreatingStore(true);
        setIsSubmitting(true);
        
        // Generate idempotency key
        const key = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        setIdempotencyKey(key);
        
        try {
            const payload = {
                ...getOnboardingPayload(),
                idempotencyKey: key
            };
            await onboardingApi.completeOnboarding(payload);
            completeOnboarding();
            await refreshUserData();
            // Clear onboarding data after successful store creation
            clearOnboardingData();
            return useAuthStore.getState().primaryStore?.id || null;
        } catch (error: any) {
            console.error("Failed to create store:", error);
            // If store already created but onboarding record stale
            if (error?.message?.includes('already exists') || error?.status === 409) {
                try {
                    await onboardingApi.markComplete();
                    completeOnboarding();
                    await refreshUserData();
                    clearOnboardingData();
                    return useAuthStore.getState().primaryStore?.id || null;
                } catch (e) { }
            }
            toast.error(error?.message || "Failed to create store.");
            hasCreatedStore.current = false;
            return null;
        } finally {
            setIsCreatingStore(false);
            setIsSubmitting(false);
            setIdempotencyKey(null);
        }
    };

    // ── Subscribe: Pay first, then Dashboard ──
    const handlePaymentSuccess = async () => {
        // Prevent multiple calls
        if (hasCreatedStore.current) {
            console.log("[Subscription] Payment already processed, skipping...");
            router.push("/dashboard/overview");
            return;
        }
        
        hasCreatedStore.current = true;
        
        // IMPORTANT: Set session key IMMEDIATELY for the blast
        sessionStorage.setItem('show_welcome_blast', 'true');
        toast.success("Payment successful! Welcome to HopeRx 🎉");

        // Refresh data and redirect
        await refreshUserData();
        completeOnboarding(); // Mark onboarding as done in local state
        clearOnboardingData(); // Clear onboarding data after completion

        // Small delay to ensure sessionStorage is persistence and toast is seen
        setTimeout(() => {
            router.push("/dashboard/overview");
        }, 800);
    };

    const handlePaymentError = (error: any) => {
        console.error('[Subscription] Payment error:', error);
        toast.error(error?.message || "Payment failed. Please try again.");
    };

    const handleTryFree = async () => {
        // Prevent multiple clicks
        if (isCreatingStore || contextIsSubmitting) {
            return;
        }
        
        setIsCreatingStore(true);
        setIsSubmitting(true);
        
        try {
            const storeId = await ensureStoreExists();
            if (storeId) {
                toast.success("Welcome aboard! Your 14-day trial has started 🚀");
                sessionStorage.setItem('show_welcome_blast', 'true');
                setTimeout(() => router.push("/dashboard/overview"), 600);
            }
        } finally {
            setIsCreatingStore(false);
            setIsSubmitting(false);
        }
    };

    if (loadingPlans) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <div className="flex flex-col items-center gap-3">
                    <div className="animate-spin rounded-full h-10 w-10 border-4 border-emerald-100 border-t-emerald-600" />
                    <p className="text-gray-500 font-medium animate-pulse">Loading plans...</p>
                </div>
            </div>
        );
    }

    const isWorking = isCreatingStore || contextIsSubmitting;

    const storeName = (state.data.storeIdentity as Record<string, unknown>).storeName as string || state.data.storeIdentity.pharmacyName || 'Your Pharmacy';
    const ownerName = state.data.storeIdentity.ownerFirstName || 'there';
    const storeInitial = storeName.charAt(0).toUpperCase();

    return (
        <div className="min-h-screen bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 relative">
            {/* Glassmorphic ambient blobs */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute -top-40 -right-40 w-[30rem] h-[30rem] bg-emerald-400/15 rounded-full blur-3xl" />
                <div className="absolute top-1/2 -left-32 w-96 h-96 bg-teal-300/10 rounded-full blur-3xl" />
                <div className="absolute -bottom-20 right-1/4 w-[25rem] h-[25rem] bg-emerald-300/10 rounded-full blur-3xl" />
            </div>

            <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">

                {/* ── Centered Personalized Header ── */}
                <div className="text-center mb-16">
                    {/* Store Avatar */}
                    <div className="flex justify-center mb-4">
                        <div className="w-16 h-16 rounded-2xl bg-white/15 backdrop-blur-xl border border-white/20 shadow-2xl flex items-center justify-center overflow-hidden">
                            {state.data.storeIdentity.profilePic || authUser?.avatarUrl ? (
                                <img src={state.data.storeIdentity.profilePic || authUser?.avatarUrl} alt="Store" className="w-full h-full object-cover" />
                            ) : (
                                <span className="text-2xl font-black text-white/90">{storeInitial}</span>
                            )}
                        </div>
                    </div>
                    <h1 className="text-2xl md:text-4xl font-black text-white tracking-tight mb-2">
                        Ready to launch, {ownerName}!
                    </h1>
                    <p className="text-emerald-100/80 text-sm md:text-base font-medium max-w-xl mx-auto">
                        <span className="inline-flex items-center gap-1.5 font-bold text-white">
                            <FiStar className="w-4 h-4 text-yellow-300" />
                            {storeName}
                        </span>{' '}
                        is fully set up. <br /> Pick a plan to go live and start serving patients.
                    </p>
                </div>

                {/* ── Billing Toggle ── */}
                <div className="flex items-center justify-center gap-3 mb-10">
                    <span className={`text-sm font-bold transition-colors ${billingCycle === "monthly" ? "text-white" : "text-emerald-200/50"}`}>
                        Monthly
                    </span>
                    <button
                        onClick={() => setBillingCycle(billingCycle === "monthly" ? "yearly" : "monthly")}
                        className={`relative w-14 h-7 rounded-full transition-all duration-300 ${billingCycle === "yearly" ? "bg-white shadow-lg shadow-white/20" : "bg-white/20 border border-white/10"}`}
                    >
                        <div className={`absolute top-1 left-1 w-5 h-5 rounded-full transition-transform shadow-sm ${billingCycle === "yearly" ? "bg-emerald-600 translate-x-7" : "bg-white"}`} />
                    </button>
                    <span className={`text-sm font-bold transition-colors ${billingCycle === "yearly" ? "text-white" : "text-emerald-200/50"}`}>
                        Yearly
                    </span>
                    {billingCycle === "yearly" && (
                        <span className="ml-1.5 px-2.5 py-1 bg-yellow-400 text-yellow-900 text-[10px] font-black rounded-full uppercase tracking-wider shadow-lg shadow-yellow-400/20">
                            Save 20%
                        </span>
                    )}
                </div>

                {/* ── Plans Grid ── */}
                <div className="grid md:grid-cols-3 gap-8 lg:gap-12 mb-20 items-stretch mt-12">
                    {plans.map((plan, index) => {
                        const visual = PLAN_VISUALS[plan.name] || PLAN_VISUALS['starter'];
                        const price = billingCycle === "yearly" ? plan.yearlyPrice : plan.price;
                        const isGrowthPlan = plan.name?.toLowerCase() === 'growth';

                        return (
                            <div
                                key={plan.id}
                                className={`relative flex flex-col p-8 rounded-[2rem] transition-all duration-500 bg-white group select-none min-h-[640px]
                                    shadow-xl shadow-black/10 border border-white/20
                                    ${isGrowthPlan 
                                        ? "scale-110 z-10 ring-2 ring-emerald-400/30 shadow-2xl shadow-emerald-900/10" 
                                        : "z-0"
                                    }
                                    hover:scale-[1.12] hover:shadow-2xl hover:shadow-emerald-900/20 hover:ring-2 hover:ring-emerald-400 hover:z-20`}
                            >
                                {visual.badge && (
                                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                                        <span className={`bg-gradient-to-r ${visual.gradient} text-white text-[10px] font-black px-4 py-1 rounded-full shadow-lg tracking-widest uppercase`}>
                                            {visual.badge}
                                        </span>
                                    </div>
                                )}

                                <div className="text-center mb-6 mt-2">
                                    <h3 className="text-2xl font-black text-gray-900 mb-1">{plan.displayName}</h3>
                                    <p className="text-[11px] text-gray-400 font-bold uppercase tracking-tight">{visual.tagline}</p>
                                </div>

                                <div className="text-center mb-8">
                                    <div className="flex items-baseline justify-center gap-1">
                                        <span className="text-4xl font-black text-gray-900 transition-transform duration-500 group-hover:scale-110">
                                            ₹{Number(price).toLocaleString('en-IN')}
                                        </span>
                                        <span className="text-xs text-gray-400 font-bold uppercase">/mo</span>
                                    </div>
                                    <p className="text-[10px] text-gray-500 font-medium mt-1">+ 18% GST</p>
                                    <p className="text-[10px] text-gray-400 font-medium mt-0.5 uppercase tracking-wider">
                                        {billingCycle === 'yearly' ? `Billed ₹${(Number(price) * 12 * 1.18).toLocaleString('en-IN')} annually` : 'Billed monthly'}
                                    </p>
                                </div>

                                <div className="h-px bg-gray-100 mb-6" />

                                <ul className="space-y-4 mb-8 flex-grow">
                                    {visual.features.map((f: any, i: number) => (
                                        <li key={i} className="flex items-start gap-3 text-sm">
                                            <div className={`mt-0.5 flex-shrink-0 transition-transform duration-500 ${f.hl ? "text-emerald-500 group-hover:scale-125" : "text-gray-400"}`}>
                                                {f.icon}
                                            </div>
                                            <span className={`${f.hl ? "text-gray-900 font-bold" : "text-gray-600 font-medium"} leading-tight`}>
                                                {f.text}
                                            </span>
                                        </li>
                                    ))}
                                </ul>

                                <PaymentButton
                                    planId={plan.id}
                                    storeId={primaryStore?.id || ''}
                                    onboardingData={!primaryStore?.id ? getOnboardingPayload() : undefined}
                                    billingCycle={billingCycle}
                                    amount={price}
                                    planName={plan.displayName}
                                    user={{
                                        firstName: state.data.storeIdentity.ownerFirstName,
                                        lastName: state.data.storeIdentity.ownerLastName,
                                        email: state.data.storeIdentity.email,
                                        phoneNumber: state.data.storeIdentity.phoneNumber,
                                    }}
                                    onSuccess={handlePaymentSuccess}
                                    onError={handlePaymentError}
                                    className={`w-full py-4 rounded-xl font-black text-sm transition-all duration-300 transform active:scale-95 disabled:opacity-50 disabled:pointer-events-none 
                                        ${isGrowthPlan 
                                            ? `bg-gradient-to-r ${visual.gradient} text-white shadow-lg` 
                                            : `bg-gray-100 text-gray-600 group-hover:bg-gradient-to-r ${visual.gradient} group-hover:text-white group-hover:shadow-xl`
                                        }`}
                                >
                                    <span className="flex items-center justify-center gap-2 tracking-widest uppercase">
                                        Get {plan.displayName}
                                        <FiArrowRight className="w-4 h-4" />
                                    </span>
                                </PaymentButton>
                            </div>
                        );
                    })}
                </div>

                {/* ── Footer Actions ── */}
                <div className="flex flex-col items-center gap-6 pt-8 border-t border-white/15">
                    <div className="flex flex-wrap justify-center gap-6 md:gap-10">
                        {[
                            { icon: <FiShield />, text: "Secure Checkout" },
                            { icon: <FiClock />, text: "14-Day Free Trial" },
                            { icon: <FiTrendingUp />, text: "Cancel Anytime" }
                        ].map((badge, i) => (
                            <div key={i} className="flex items-center gap-2 text-xs font-bold text-emerald-200/60 uppercase tracking-widest">
                                {badge.icon}
                                <span>{badge.text}</span>
                            </div>
                        ))}
                    </div>

                    <div className="space-y-4 text-center pb-4">
                        <button
                            onClick={handleTryFree}
                            disabled={isWorking}
                            className="text-white/70 hover:text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 mx-auto"
                        >
                            Skip for now — Start Free Trial
                            <FiArrowRight className="w-4 h-4" />
                        </button>

                        <button
                            onClick={() => router.push("/onboarding/step-10")}
                            disabled={isWorking}
                            className="text-emerald-200/40 hover:text-white text-sm font-medium transition-colors flex items-center justify-center gap-2 mx-auto"
                        >
                            <FiArrowLeft className="w-4 h-4" />
                            Back to Review
                        </button>
                    </div>

                    {/* Powered by HopeRxPharma */}
                    <div className="flex flex-col items-center gap-1.5 pt-4 pb-2 opacity-50 hover:opacity-80 transition-opacity">
                        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-200/60">Powered by</span>
                        <Logo size="sm" showText={true} isWhite={true} />
                    </div>
                </div>
            </div>

            {isCreatingStore && (
                <div className="fixed inset-0 bg-white/60 backdrop-blur-sm z-[100] flex items-center justify-center">
                    <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 p-8 flex flex-col items-center gap-4 text-center max-w-sm mx-4">
                        <div className="animate-spin rounded-full h-12 w-12 border-4 border-emerald-100 border-t-emerald-600" />
                        <h3 className="text-xl font-black text-gray-900">Setting up your pharmacy...</h3>
                        <p className="text-gray-500 text-sm font-medium">Please wait while we prepare your dashboard. This usually takes less than 10 seconds.</p>
                    </div>
                </div>
            )}
        </div>
    );
}

