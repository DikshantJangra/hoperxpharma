"use client";

import { useEffect, useState } from "react";
import { useOnboarding } from "@/contexts/OnboardingContext";
import { useRouter } from "next/navigation";
import { FiArrowRight, FiLink, FiCheckCircle, FiShield, FiLock } from "react-icons/fi";
import { FcGoogle } from "react-icons/fc";
import { MdEmail, MdWhatsapp } from "react-icons/md";
import OnboardingCard from "@/components/onboarding/OnboardingCard";
import { toast } from "sonner";

import { useSearchParams } from "next/navigation";
import { emailApi } from "@/lib/api/email";

export default function Step8Page() {
    const { state, updateIntegrations, setCurrentStep, markStepComplete, reloadData } = useOnboarding();
    const router = useRouter();
    const searchParams = useSearchParams();

    const [isConnecting, setIsConnecting] = useState(false);
    const isConnected = state.data.integrations.email?.connected;

    useEffect(() => {
        setCurrentStep(8);
    }, [setCurrentStep]);

    // Handle OAuth success/error from query params
    useEffect(() => {
        if (!searchParams) return;

        const success = searchParams.get("success");
        const email = searchParams.get("email");
        const error = searchParams.get("error");

        if (success === "gmail_connected") {
            toast.success(`Gmail Connected: ${email}`);
            // Force reload data from backend to sync state
            reloadData();
            // Clean up URL
            router.replace("/onboarding/step-8");
        } else if (error) {
            toast.error(`Connection failed: ${error}`);
            router.replace("/onboarding/step-8");
        }
    }, [searchParams, reloadData, router]);

    const handleNext = () => {
        markStepComplete(8);
        router.push("/onboarding/step-9");
    };

    const handleBack = () => {
        router.push("/onboarding/step-7");
    };

    const handleGoogleConnect = async () => {
        setIsConnecting(true);
        try {
            // Get the authorization URL from backend
            // We pass the current path as returnPath to come back here
            const response = await emailApi.getGmailAuthUrl("/onboarding/step-8");
            if (response && response.authUrl) {
                // Redirect to Google
                window.location.href = response.authUrl;
            } else {
                throw new Error("Failed to get auth URL from server");
            }
        } catch (err: any) {
            console.error("Gmail OAuth Error:", err);
            toast.error(err.message || "Failed to start Google connection");
            setIsConnecting(false);
        }
    };

    const handleDisconnect = () => {
        updateIntegrations({
            email: {
                connected: false,
                provider: "GMAIL"
            }
        });
    };

    return (
        <OnboardingCard
            title="Business Integrations"
            description="Securely link your pharmacy's professional communication channels"
            icon={<FiLink size={24} className="text-emerald-500" />}
        >
            <div className="space-y-6" onKeyDown={(e) => {
                if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type !== 'submit') {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const inputs = Array.from(form.querySelectorAll('input, select, textarea'));
                    const currentIndex = inputs.indexOf(e.target as HTMLElement);
                    const nextInput = inputs[currentIndex + 1] as HTMLElement;
                    if (nextInput) nextInput.focus();
                }
            }}>
                {/* Gmail Section */}
                <div className={`relative overflow-hidden p-6 border-2 rounded-2xl transition-all duration-500 ${isConnected
                    ? "border-emerald-500 bg-emerald-50/10 shadow-lg shadow-emerald-500/5"
                    : "border-gray-100 bg-white hover:border-emerald-200"
                    }`}>

                    {/* Security Badge - Top Right */}
                    <div className="absolute top-4 right-4 flex items-center gap-1.5 px-2 py-1 bg-white/50 backdrop-blur-sm border border-gray-100 rounded-full shadow-sm">
                        <FiShield className="text-emerald-500" size={12} />
                        <span className="text-[9px] font-black text-gray-500 uppercase tracking-widest">End-to-End Encrypted</span>
                    </div>

                    <div className="flex items-start gap-5 mb-8">
                        <div className={`relative w-14 h-14 rounded-2xl flex items-center justify-center transition-transform hover:scale-110 duration-300 ${isConnected ? "bg-emerald-500 text-white shadow-xl shadow-emerald-500/20" : "bg-emerald-50 text-emerald-500 border border-emerald-100"}`}>
                            <MdEmail size={28} />
                            {isConnected && (
                                <div className="absolute -bottom-1 -right-1 bg-white p-0.5 rounded-full shadow-md">
                                    <FiCheckCircle className="text-emerald-500" size={16} />
                                </div>
                            )}
                        </div>
                        <div>
                            <h3 className="font-black text-xl text-gray-900 tracking-tight">Email Service Provider</h3>
                            <p className="text-sm font-medium text-gray-400">Powered by Google Cloud API</p>
                        </div>
                    </div>

                    {!isConnected ? (
                        <div className="space-y-6">
                            <div className="grid grid-cols-1 gap-3">
                                {[
                                    { title: "Automated Communications", desc: "Send order updates and digital receipts automatically.", icon: <FiCheckCircle size={14} className="text-emerald-500" /> },
                                    { title: "Store Authentication", desc: "Establish a verified sender identity for your pharmacy.", icon: <FiCheckCircle size={14} className="text-emerald-500" /> },
                                    { title: "Secure Data Isolation", desc: "No personal emails are accessed or stored on our servers.", icon: <FiLock size={14} className="text-emerald-500" /> }
                                ].map((item, idx) => (
                                    <div key={idx} className="flex gap-3 p-3 bg-gray-50/50 rounded-xl border border-gray-100/50 hover:bg-white hover:shadow-md transition-all group">
                                        <div className="mt-0.5 group-hover:scale-110 transition-transform">{item.icon}</div>
                                        <div>
                                            <p className="text-xs font-bold text-gray-800">{item.title}</p>
                                            <p className="text-[10px] text-gray-400 leading-relaxed">{item.desc}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Business vs Personal Prompt */}
                            <div className="p-4 bg-amber-50/50 border border-amber-100 rounded-2xl">
                                <p className="text-[11px] font-bold text-amber-800 uppercase tracking-wider mb-2">Recommendation</p>
                                <p className="text-xs text-amber-700 leading-relaxed">
                                    We recommend using a <strong>Google Workspace (Business)</strong> email for your pharmacy to ensure higher sending limits and professional branding.
                                </p>
                            </div>

                            <button
                                onClick={handleGoogleConnect}
                                disabled={isConnecting}
                                className="group relative w-full overflow-hidden flex items-center justify-center gap-3 py-4 bg-white border-2 border-gray-100 rounded-2xl font-black text-gray-700 hover:border-emerald-500 hover:bg-emerald-50/50 transition-all active:scale-[0.98] disabled:opacity-50"
                            >
                                {isConnecting ? (
                                    <div className="w-5 h-5 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                                ) : (
                                    <div className="relative">
                                        <FcGoogle size={24} className="group-hover:scale-110 transition-transform" />
                                    </div>
                                )}
                                <span className="text-sm">
                                    {isConnecting ? "AUTHORIZING..." : "CONNECT PHARMACY GMAIL"}
                                </span>
                            </button>

                            <p className="text-center text-[10px] text-gray-400 font-medium">
                                <span className="text-emerald-500 font-black italic">Hoperx Pharma</span> uses industry-standard <span className="underline">OAuth 2.0</span> protocol. We never see or store your Google password.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-4 animate-in fade-in zoom-in duration-500">
                            <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-emerald-500 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20">
                                            <FiCheckCircle size={20} />
                                        </div>
                                        <div>
                                            <p className="text-[10px] uppercase font-bold tracking-widest text-emerald-600">Securely Connected</p>
                                            <p className="text-sm font-black text-gray-900">{state.data.integrations.email?.email || "Connected Account"}</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={handleDisconnect}
                                        className="px-4 py-2 text-[10px] font-black text-red-500 border border-red-100 rounded-xl bg-white hover:bg-red-50 hover:border-red-200 transition-all uppercase tracking-widest shadow-sm active:scale-95"
                                    >
                                        Revoke Access
                                    </button>
                                </div>
                            </div>

                            {/* Live Test Section */}
                            <div className="p-5 border-2 border-emerald-100 bg-white rounded-2xl shadow-sm">
                                <div className="flex items-center gap-3 mb-4">
                                    <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-500 flex items-center justify-center">
                                        <MdEmail size={18} />
                                    </div>
                                    <h4 className="text-sm font-black text-gray-800 uppercase tracking-tight">Live Test</h4>
                                </div>
                                <p className="text-xs text-gray-500 leading-relaxed mb-4">
                                    Verify your connection by sending a professional test email to your registration address (<span className="text-gray-900 font-bold">{state.data.storeIdentity.email}</span>).
                                </p>
                                <button
                                    onClick={async () => {
                                        try {
                                            toast.loading("Sending test email...", { id: "test-email" });
                                            // emailApi.sendTestEmail should be implemented in emailApi
                                            await emailApi.sendTestEmail();
                                            toast.success("Test email sent! Check your inbox.", { id: "test-email" });
                                        } catch (err) {
                                            toast.error("Failed to send test email.", { id: "test-email" });
                                        }
                                    }}
                                    className="w-full py-3 bg-gray-900 text-white rounded-xl font-black text-xs uppercase tracking-widest hover:bg-gray-800 transition-all active:scale-95 flex items-center justify-center gap-2"
                                >
                                    <MdEmail size={14} />
                                    Send Experience Email
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* WhatsApp Section */}
                <div className="relative group p-6 border-2 border-dashed border-gray-100 rounded-2xl bg-gray-50/30 transition-all hover:bg-gray-50/50">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-5">
                            <div className="w-14 h-14 rounded-2xl bg-gray-100 text-gray-400 flex items-center justify-center border border-gray-200 group-hover:grayscale-0 transition-all">
                                <MdWhatsapp size={28} />
                            </div>
                            <div>
                                <h3 className="font-black text-xl text-gray-400 tracking-tight">WhatsApp Business</h3>
                                <div className="flex items-center gap-2 mt-1">
                                    <span className="px-2 py-0.5 bg-gray-200 rounded text-[9px] font-black text-gray-500 uppercase tracking-widest">Enterprise Only</span>
                                    <FiLock size={12} className="text-gray-300" />
                                </div>
                            </div>
                        </div>
                        <div className="text-[10px] font-black text-emerald-500/40 uppercase tracking-tighter italic">Phase 2</div>
                    </div>
                </div>

                {/* Trust Badges */}
                <div className="pt-4 flex items-center justify-center gap-8 border-t border-gray-50 opacity-60">
                    <div className="flex items-center gap-1.5">
                        <FiShield className="text-emerald-500" size={14} />
                        <span className="text-[10px] font-bold text-gray-500 uppercase">HIPAA Compliant</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <FiLock className="text-emerald-500" size={14} />
                        <span className="text-[10px] font-bold text-gray-500 uppercase">256-bit AES</span>
                    </div>
                </div>

                {/* Navigation */}
                <div className="pt-6 flex justify-between items-center">
                    <button
                        onClick={handleBack}
                        className="text-sm font-bold text-gray-400 hover:text-gray-600 transition-colors"
                    >
                        Back
                    </button>
                    <div className="flex gap-3">
                        {!isConnected && (
                            <button
                                onClick={handleNext}
                                className="px-6 py-3.5 text-gray-500 font-bold hover:text-gray-700 hover:bg-gray-50 rounded-xl transition-colors"
                            >
                                Skip for Now
                            </button>
                        )}
                        <button
                            onClick={handleNext}
                            className={`flex items-center gap-2 px-8 py-3.5 rounded-xl font-bold transition-all ${isConnected
                                ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/20 hover:scale-105"
                                : "bg-emerald-50 text-emerald-600 border border-emerald-100 hover:bg-emerald-100/50"
                                }`}
                        >
                            {isConnected ? "Continue" : "Continue without Gmail"}
                            <FiArrowRight />
                        </button>
                    </div>
                </div>
            </div>
        </OnboardingCard>
    );
}
