"use client";

import { useState, useEffect } from "react";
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

import Logo from "@/components/ui/Logo";

// ── Razorpay helpers ──
const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve, reject) => {
        if ((window as any).Razorpay) { resolve(true); return; }
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.onload = () => resolve(true);
        script.onerror = () => reject(new Error('Failed to load Razorpay'));
        document.body.appendChild(script);
    });
};

const initiatePaymentFlow = async (planId: string, storeId: string | undefined, billingCycle: string, opts: any = {}) => {
    // 1. Create order via backend payment service
    // If storeId is undefined, the backend will use onboardingData to create a minimal store.
    const orderRes = await apiClient.post('/payments/create-order', {
        planId,
        storeId,
        billingCycle,
        onboardingData: opts.onboardingData
    });
    const order = orderRes.data;

    // 2. Load Razorpay
    await loadRazorpayScript();
    const keyRes = await apiClient.get('/payments/razorpay-key');

    // 3. Open Razorpay checkout
    const rzpResponse: any = await new Promise((resolve, reject) => {
        const rzp = new (window as any).Razorpay({
            key: keyRes.data.keyId,
            amount: Math.round(order.amountPaise), // Ensure it's an integer
            currency: order.currency || 'INR',
            name: 'HopeRx Pharma',
            description: order.planName || 'Subscription',
            order_id: order.razorpayOrderId,
            handler: (res: any) => resolve(res),
            modal: { ondismiss: () => reject(new Error('Payment cancelled by user')) },
            prefill: opts.prefill || {},
            theme: { color: opts.themeColor || '#10B981' },
        });
        rzp.open();
    });

    // 4. Verify signature via backend
    await apiClient.post('/payments/verify', {
        razorpay_order_id: rzpResponse.razorpay_order_id,
        razorpay_payment_id: rzpResponse.razorpay_payment_id,
        razorpay_signature: rzpResponse.razorpay_signature,
    });

    // 5. Poll for final confirmed status
    const paymentId = order.paymentId;
    for (let i = 0; i < 20; i++) {
        await new Promise(r => setTimeout(r, 2000));
        try {
            const statusRes = await apiClient.get(`/payments/${paymentId}/status`);
            if (statusRes.data.status === 'SUCCESS') return { success: true, data: statusRes.data };
            if (['FAILED', 'EXPIRED'].includes(statusRes.data.status)) return { success: false, data: statusRes.data };
        } catch { /* keep polling */ }
    }
    return { success: false, data: { status: 'TIMEOUT' } };
};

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
    const { state, completeOnboarding } = useOnboarding();
    const { refreshUserData, primaryStore } = useAuthStore();
    const [plans, setPlans] = useState<Plan[]>([]);
    const [loadingPlans, setLoadingPlans] = useState(true);
    const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
    const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("yearly");
    const [isCreatingStore, setIsCreatingStore] = useState(false);
    const [isProcessingPayment, setIsProcessingPayment] = useState(false);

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
                const growthPlan = mappedPlans.find((p: any) => p.name === 'growth');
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
                addressLine1: si.address, city: si.city, state: si.state, pinCode: si.pinCode,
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
        if (primaryStore?.id) {
            // Already have a store, but ensure it's marked complete
            try { await onboardingApi.markComplete(); } catch (e) { console.error("Mark complete failed:", e); }
            return primaryStore.id;
        }

        setIsCreatingStore(true);
        try {
            const payload = getOnboardingPayload();
            await onboardingApi.completeOnboarding(payload);
            completeOnboarding();
            await refreshUserData();
            return useAuthStore.getState().primaryStore?.id || null;
        } catch (error: any) {
            console.error("Failed to create store:", error);
            // If store already created but onboarding record stale
            if (error?.message?.includes('already exists') || error?.status === 409) {
                try {
                    await onboardingApi.markComplete();
                    completeOnboarding();
                    await refreshUserData();
                    return useAuthStore.getState().primaryStore?.id || null;
                } catch (e) { }
            }
            toast.error(error?.message || "Failed to create store.");
            return null;
        } finally {
            setIsCreatingStore(false);
        }
    };

    // ── Subscribe: Pay first, then Dashboard ──
    const handleSubscribe = async (plan: Plan) => {
        setIsProcessingPayment(true);
        try {
            const visual = PLAN_VISUALS[plan.name] || PLAN_VISUALS['starter'];
            toast.loading(`Opening secure checkout for ${plan.displayName}...`, { id: 'payment' });

            const result = await initiatePaymentFlow(
                plan.id,
                primaryStore?.id, // Can be undefined, backend will handle it
                billingCycle,
                {
                    onboardingData: !primaryStore?.id ? getOnboardingPayload() : undefined,
                    prefill: {
                        name: `${state.data.storeIdentity.ownerFirstName || ''} ${state.data.storeIdentity.ownerLastName || ''}`.trim(),
                        email: state.data.storeIdentity.email,
                        contact: state.data.storeIdentity.phoneNumber
                    },
                    themeColor: visual.borderColor
                }
            );

            if (result.success) {
                // IMPORTANT: Set session key IMMEDIATELY for the blast
                sessionStorage.setItem('show_welcome_blast', 'true');
                toast.success("Payment successful! Welcome to HopeRx 🎉", { id: 'payment' });

                // Refresh data and redirect
                await refreshUserData();
                completeOnboarding(); // Mark onboarding as done in local state

                // Small delay to ensure sessionStorage is persistence and toast is seen
                setTimeout(() => {
                    router.push("/dashboard/overview");
                }, 800);
            } else {
                toast.error("Payment verification failed. Please try again.", { id: 'payment' });
            }
        } catch (error: any) {
            if (error.message === "Payment cancelled by user") {
                toast.info("Payment cancelled. You can try again or start a free trial.", { id: 'payment' });
            } else {
                toast.error(error.message || "Something went wrong.", { id: 'payment' });
            }
        } finally {
            setIsProcessingPayment(false);
        }
    };

    const handleTryFree = async () => {
        setIsCreatingStore(true);
        try {
            const storeId = await ensureStoreExists();
            if (storeId) {
                toast.success("Welcome aboard! Your 14-day trial has started 🚀");
                sessionStorage.setItem('show_welcome_blast', 'true');
                setTimeout(() => router.push("/dashboard/overview"), 600);
            }
        } finally {
            setIsCreatingStore(false);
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

    const isWorking = isCreatingStore || isProcessingPayment;

    return (
        <div className="min-h-screen bg-gradient-to-b from-gray-50 via-white to-gray-50">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
                {/* ── Main Logo ── */}
                <div className="flex justify-center mb-12">
                    <Logo size="xl" showText={true} />
                </div>

                {/* ── Ready to Launch Card ── */}
                <div className="bg-gradient-to-br from-emerald-500 to-teal-600 rounded-2xl p-8 text-center text-white shadow-xl shadow-emerald-500/20 relative overflow-hidden mb-10">
                    <div className="absolute top-0 right-0 -mt-4 -mr-4 w-24 h-24 bg-white/10 rounded-full blur-2xl" />
                    <div className="absolute bottom-0 left-0 -mb-4 -ml-4 w-20 h-20 bg-white/10 rounded-full blur-xl" />
                    <div className="relative z-10">
                        <div className="flex justify-center mb-3">
                            <div className="p-3 bg-white/20 rounded-full backdrop-blur-sm">
                                <FiAward size={28} className="text-white" />
                            </div>
                        </div>
                        <h1 className="font-bold text-2xl mb-1">Ready to Launch!</h1>
                        <p className="text-emerald-100 text-sm max-w-lg mx-auto">
                            Your pharmacy setup is complete. Choose a plan to unlock all features and start serving your patients.
                        </p>
                    </div>
                </div>

                {/* ── Billing Toggle ── */}
                <div className="flex items-center justify-center gap-3 mb-8">
                    <span className={`text-sm font-medium transition-colors ${billingCycle === "monthly" ? "text-gray-900" : "text-gray-400"}`}>
                        Monthly
                    </span>
                    <button
                        onClick={() => setBillingCycle(billingCycle === "monthly" ? "yearly" : "monthly")}
                        className={`relative w-14 h-7 rounded-full transition-all duration-300 ${billingCycle === "yearly" ? "bg-emerald-500" : "bg-gray-300"
                            }`}
                    >
                        <div className={`absolute top-1 left-1 w-5 h-5 bg-white rounded-full transition-transform shadow-sm ${billingCycle === "yearly" ? "translate-x-7" : ""
                            }`} />
                    </button>
                    <span className={`text-sm font-medium transition-colors ${billingCycle === "yearly" ? "text-gray-900" : "text-gray-400"}`}>
                        Yearly
                    </span>
                    {billingCycle === "yearly" && (
                        <span className="ml-1 px-2.5 py-1 bg-emerald-50 text-emerald-600 text-[10px] font-bold rounded-full border border-emerald-100 uppercase tracking-wider">
                            20% Discount
                        </span>
                    )}
                </div>

                {/* ── Plans Grid ── */}
                <div className="grid md:grid-cols-3 gap-6 mb-10 items-stretch">
                    {plans.map((plan) => {
                        const visual = PLAN_VISUALS[plan.name] || PLAN_VISUALS['starter'];
                        const price = billingCycle === "yearly" ? plan.yearlyPrice : plan.price;
                        const isSelected = selectedPlanId === plan.id;

                        return (
                            <div
                                key={plan.id}
                                onClick={() => setSelectedPlanId(plan.id)}
                                className={`relative flex flex-col p-7 rounded-2xl border-2 cursor-pointer transition-all duration-300 bg-white ${isSelected ? "shadow-2xl scale-[1.03] z-10" : "border-gray-200 hover:border-gray-300 hover:shadow-lg opacity-90 hover:opacity-100"
                                    }`}
                                style={{ borderColor: isSelected ? visual.borderColor : undefined }}
                            >
                                {visual.badge && (
                                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                                        <span className={`bg-gradient-to-r ${visual.gradient} text-white text-[10px] font-black px-4 py-1 rounded-full shadow-lg tracking-widest uppercase`}>
                                            {visual.badge}
                                        </span>
                                    </div>
                                )}

                                <div className="text-center mb-6">
                                    <h3 className="text-2xl font-black text-gray-900 mb-1">{plan.displayName}</h3>
                                    <p className="text-xs text-gray-400 font-bold uppercase tracking-tight">{visual.tagline}</p>
                                </div>

                                <div className="text-center mb-8">
                                    <div className="flex items-baseline justify-center gap-1">
                                        <span className="text-4xl font-black text-gray-900">
                                            ₹{Number(price).toLocaleString('en-IN')}
                                        </span>
                                        <span className="text-sm text-gray-400 font-bold uppercase">/mo</span>
                                    </div>
                                    <p className="text-[10px] text-gray-500 font-medium mt-1">
                                        + 18% GST
                                    </p>
                                    <p className="text-[10px] text-gray-400 font-medium mt-0.5 uppercase tracking-wider">
                                        {billingCycle === 'yearly' ? `Billed ₹${(Number(price) * 12 * 1.18).toLocaleString('en-IN')} annually` : 'Billed monthly'}
                                    </p>
                                </div>

                                <div className="h-px bg-gray-100 mb-6" />

                                <ul className="space-y-4 mb-8 flex-grow">
                                    {visual.features.map((f: any, i: number) => (
                                        <li key={i} className="flex items-start gap-3 text-sm">
                                            <div className={`mt-0.5 flex-shrink-0 ${f.hl ? "text-emerald-500" : "text-gray-400"}`}>
                                                {f.icon}
                                            </div>
                                            <span className={`${f.hl ? "text-gray-900 font-bold" : "text-gray-600 font-medium"} leading-tight`}>
                                                {f.text}
                                            </span>
                                        </li>
                                    ))}
                                </ul>

                                <button
                                    onClick={(e) => { e.stopPropagation(); handleSubscribe(plan); }}
                                    disabled={isWorking}
                                    className={`w-full py-4 rounded-xl font-black text-sm transition-all duration-300 transform active:scale-95 disabled:opacity-50 disabled:pointer-events-none ${isSelected
                                        ? `bg-gradient-to-r ${visual.gradient} text-white shadow-xl hover:shadow-2xl`
                                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                                        }`}
                                >
                                    {isProcessingPayment && isSelected ? (
                                        <span className="flex items-center justify-center gap-2">
                                            <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/40 border-t-white" />
                                            SECUREING PAYMENT...
                                        </span>
                                    ) : (
                                        <span className="flex items-center justify-center gap-2 tracking-widest uppercase">
                                            Get {plan.displayName}
                                            <FiArrowRight className="w-4 h-4" />
                                        </span>
                                    )}
                                </button>
                            </div>
                        );
                    })}
                </div>

                {/* ── Footer Actions ── */}
                <div className="flex flex-col items-center gap-6 mt-12 py-8 border-t border-gray-100">
                    <div className="flex flex-wrap justify-center gap-8">
                        {[
                            { icon: <FiShield />, text: "Secure Checkout" },
                            { icon: <FiClock />, text: "14-Day Free Trial" },
                            { icon: <FiTrendingUp />, text: "Cancel Anytime" }
                        ].map((badge, i) => (
                            <div key={i} className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-widest">
                                {badge.icon}
                                <span>{badge.text}</span>
                            </div>
                        ))}
                    </div>

                    <div className="space-y-4 text-center">
                        <button
                            onClick={handleTryFree}
                            disabled={isWorking}
                            className="text-gray-500 hover:text-emerald-600 text-sm font-medium transition-colors flex items-center justify-center gap-2 mx-auto"
                        >
                            Skip for now — Start Free Trial
                            <FiArrowRight className="w-4 h-4" />
                        </button>

                        <button
                            onClick={() => router.push("/onboarding/step-10")}
                            disabled={isWorking}
                            className="text-gray-400 hover:text-gray-600 text-sm font-medium transition-colors flex items-center justify-center gap-2 mx-auto"
                        >
                            <FiArrowLeft className="w-4 h-4" />
                            Back to Review
                        </button>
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

