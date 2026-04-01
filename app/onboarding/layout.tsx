"use client";

import { useState, useEffect, useRef } from "react";
import { OnboardingProvider, useOnboarding } from "@/contexts/OnboardingContext";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { FiCheck, FiUser, FiLogOut, FiChevronDown } from "react-icons/fi";
import { MdStore } from "react-icons/md";
import { useAuthStore } from "@/lib/store/auth-store";
import Logo from "@/components/ui/Logo";
import { usePremiumTheme } from "@/lib/hooks/usePremiumTheme"; // Import usePremiumTheme

function OnboardingLayoutContent({ children }: { children: React.ReactNode }) {
    const { state, isSaving, lastSaved, isModalOpen } = useOnboarding();
    const { user, logout, isOnboardingComplete } = useAuthStore();
    const router = useRouter();
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const [isProgressOpen, setIsProgressOpen] = useState(false);
    const pathname = usePathname();
    const { isPremium, tokens } = usePremiumTheme(); // Get isPremium and tokens

    const profileRef = useRef<HTMLDivElement>(null);
    const progressRef = useRef<HTMLDivElement>(null);

    // Redirect to dashboard if onboarding is already complete
    useEffect(() => {
        if (isOnboardingComplete && pathname !== '/onboarding/subscription') {
            router.push('/dashboard/overview');
        }
    }, [isOnboardingComplete, pathname, router]);

    // Click outside handler for dropdowns
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
                setIsProfileOpen(false);
            }
            if (progressRef.current && !progressRef.current.contains(event.target as Node)) {
                setIsProgressOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const steps = [
        { number: 1, title: "Identity", path: "/onboarding/step-1" },
        { number: 2, title: "Licensing", path: "/onboarding/step-2" },
        { number: 3, title: "Timings", path: "/onboarding/step-3" },
        { number: 4, title: "Inventory", path: "/onboarding/step-4" },
        { number: 5, title: "Suppliers", path: "/onboarding/step-5" },
        { number: 6, title: "Billing", path: "/onboarding/step-6" },
        { number: 7, title: "Users", path: "/onboarding/step-7" },
        { number: 8, title: "Integrations", path: "/onboarding/step-8" },
        { number: 9, title: "Import", path: "/onboarding/step-9" },
        { number: 10, title: "Review", path: "/onboarding/step-10" }
    ];

    const progress = (state.currentStep / 10) * 100;

    const isFullScreenPage = pathname === '/onboarding/welcome' || pathname === '/onboarding/business-type' || pathname === '/onboarding/subscription';

    if (isFullScreenPage) {
        return (
            <div className="min-h-screen bg-gray-50 relative font-sans">
                {/* Premium Mesh Background */}
                <div className="fixed inset-0 w-full h-full overflow-hidden pointer-events-none z-0">
                    <div className="absolute -top-[20%] -left-[10%] w-[50%] h-[50%] rounded-full bg-emerald-500/5 blur-3xl"></div>
                    <div className="absolute top-[20%] -right-[10%] w-[40%] h-[40%] rounded-full bg-emerald-500/5 blur-3xl"></div>
                    <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[60%] h-[30%] rounded-full bg-emerald-500/3 blur-3xl"></div>
                </div>

                <div className="relative z-10 w-full h-full">
                    {children}
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 relative font-sans">
            {/* Premium Mesh Background */}
            <div className="fixed inset-0 w-full h-full overflow-hidden pointer-events-none z-0">
                <div className="absolute -top-[20%] -left-[10%] w-[50%] h-[50%] rounded-full bg-emerald-500/5 blur-3xl"></div>
                <div className="absolute top-[20%] -right-[10%] w-[40%] h-[40%] rounded-full bg-emerald-500/5 blur-3xl"></div>
                <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[60%] h-[30%] rounded-full bg-emerald-500/3 blur-3xl"></div>
            </div>

            {/* Top Solid Mask - cleanly hides scrolling content in the gaps above and below the floating header */}
            <div className="fixed top-0 left-0 right-0 h-[104px] bg-gray-50 z-[30] hidden lg:block"></div>
            {/* Mobile Top Cover */}
            <div className="fixed top-0 left-0 right-0 h-4 bg-gray-50 z-[45] lg:hidden"></div>

            {/* Header */}
            <header
                className={`sticky top-4 z-40 mx-4 md:mx-auto md:max-w-5xl lg:max-w-6xl h-16 md:h-20 ${tokens.navbarGradient} rounded-2xl border ${!isPremium ? 'bg-white/80 border-gray-200 backdrop-blur-md' : tokens.navbar.border} flex items-center justify-between px-4 sm:px-6 ${isPremium ? 'shadow-2xl shadow-emerald-900/20' : 'shadow-lg shadow-gray-200/50'} transition-all ${isPremium ? tokens.motion.duration + ' ' + tokens.motion.easing : 'duration-300'} ${isModalOpen ? 'blur-sm pointer-events-none opacity-50' : ''}`}
                {...(isPremium ? { 'data-premium': 'true' } : {})}
            >
                <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-4 md:gap-6">
                        <Logo size="lg" showText={true} />
                        <div className={`hidden md:block h-6 w-px ${isPremium ? 'bg-white/20' : 'bg-gray-200'}`}></div>
                        
                        {/* Store Identity - Premium Style */}
                        <div className={`relative hidden md:block ${isPremium ? 'bg-white/10 backdrop-blur-md border border-white/20 rounded-lg' : 'bg-white border border-gray-200 rounded-lg shadow-sm'}`}>
                            <div className={`flex items-center gap-2 px-2 md:px-3 py-1.5 ${isPremium ? 'text-white' : 'text-gray-700'}`}>
                                <div className={`w-8 h-8 rounded-lg ${tokens.navbar.iconBg} flex items-center justify-center`}>
                                    <MdStore size={18} className={tokens.navbar.iconText} />
                                </div>
                                <div className="hidden md:block text-left min-w-0 max-w-[140px] lg:max-w-[200px]">
                                    <p className={`text-sm font-medium ${tokens.navbar.text} truncate`}>
                                        {state.data.storeIdentity.storeName || (state.data.storeIdentity as any).name || 'Onboarding Setup'}
                                    </p>
                                    <p className={`text-xs ${isPremium ? 'text-white/60' : 'text-gray-500'} truncate`}>
                                        {state.data.storeIdentity.city ? `${state.data.storeIdentity.city}, ${state.data.storeIdentity.state || ''}` : 'New Location'}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className="relative" ref={progressRef}>
                            <button
                                onClick={() => setIsProgressOpen(!isProgressOpen)}
                                className={`flex items-center gap-3 px-3 py-1.5 rounded-xl transition-all border ${
                                    isPremium 
                                    ? 'bg-white/10 backdrop-blur-md border border-white/20 hover:bg-white/20' 
                                    : 'bg-white/50 backdrop-blur-md border border-gray-200 hover:bg-white shadow-sm'
                                } text-left`}
                            >
                                <div className="text-right hidden sm:block">
                                    <p className={`text-xs font-semibold ${isPremium ? 'text-emerald-300' : 'text-emerald-600'} uppercase tracking-wider mb-0.5`}>Step {state.currentStep} of 10</p>
                                    <p className={`text-xs ${isPremium ? 'text-white/80' : 'text-gray-500'} font-medium`}>
                                        {steps.find(s => s.number === state.currentStep)?.title || "Onboarding"}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className={`w-20 md:w-28 h-1.5 ${isPremium ? 'bg-white/20' : 'bg-gray-100'} rounded-full overflow-hidden`}>
                                        <div
                                            className="h-full bg-emerald-500 rounded-full transition-all duration-700 ease-out shadow-[0_0_10px_rgba(16,185,129,0.4)]"
                                            style={{ width: `${progress}%` }}
                                        ></div>
                                    </div>
                                    {/* Removed dropdown arrow from here per user request, kept it minimal */}
                                </div>
                            </button>

                            {isProgressOpen && (
                                <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-gray-100 py-3 z-[60] animate-in fade-in slide-in-from-top-2 duration-200">
                                    <div className="px-4 pb-2 mb-2 border-b border-gray-50">
                                        <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Setup Progress</p>
                                    </div>
                                    <div className="max-h-[60vh] overflow-y-auto px-2 space-y-1">
                                        {steps.map((step) => {
                                            const isCompleted = state.completedSteps.includes(step.number);
                                            const isCurrent = step.number === state.currentStep;
                                            const isUpcoming = !isCompleted && !isCurrent;

                                            return (
                                                <button
                                                    key={step.number}
                                                    onClick={() => {
                                                        if (isCompleted || step.number <= state.currentStep) {
                                                            router.push(step.path);
                                                            setIsProgressOpen(false);
                                                        }
                                                    }}
                                                    disabled={isUpcoming}
                                                    className={`w-full flex items-center gap-3 p-2.5 rounded-xl transition-all ${isCurrent
                                                        ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                                                        : isUpcoming
                                                            ? "opacity-40 cursor-not-allowed"
                                                            : "hover:bg-gray-50 text-gray-600"
                                                        }`}
                                                >
                                                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${isCompleted ? "bg-emerald-500 text-white" : isCurrent ? "bg-emerald-200 text-emerald-700" : "bg-gray-100 text-gray-400"
                                                        }`}>
                                                        {isCompleted ? <FiCheck size={12} /> : step.number}
                                                    </div>
                                                    <span className="text-xs font-semibold">{step.title}</span>
                                                    {isCurrent && <div className="ml-auto w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Profile Icon */}
                        <div className="relative" ref={profileRef}>
                            <button
                                onClick={() => setIsProfileOpen(!isProfileOpen)}
                                className={`flex items-center gap-2 p-1 rounded-full md:rounded-xl transition-colors ${isPremium ? 'hover:bg-white/10' : 'hover:bg-gray-200/50'}`}
                            >
                                <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 overflow-hidden shrink-0">
                                    {state.data.storeIdentity.profilePic || user?.avatarUrl ? (
                                        <img src={state.data.storeIdentity.profilePic || user?.avatarUrl} alt="Profile" className="w-full h-full object-cover" />
                                    ) : (
                                        <FiUser size={20} />
                                    )}
                                </div>
                                <FiChevronDown size={16} className={`hidden md:block pr-1 ${isPremium ? 'text-white/60' : 'text-gray-400'} transition-transform ${isProfileOpen ? 'rotate-180' : ''}`} />
                            </button>

                            {isProfileOpen && (
                                <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-gray-100 py-2 z-[60] animate-in fade-in slide-in-from-top-2 duration-200">
                                    <div className="px-4 py-2 border-b border-gray-50 mb-1">
                                        <p className="text-xs font-bold text-gray-900 truncate">
                                            {state.data.storeIdentity.ownerFirstName ? `${state.data.storeIdentity.ownerFirstName} ${state.data.storeIdentity.ownerLastName || ''}` : `${user?.firstName} ${user?.lastName}`}
                                        </p>
                                        <p className="text-[10px] text-gray-500 truncate">{user?.email}</p>
                                    </div>
                                    <button
                                        onClick={async () => {
                                            await logout();
                                            router.push('/login');
                                        }}
                                        className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors"
                                    >
                                        <FiLogOut size={16} />
                                        Logout
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </header>

            {/* Main Content Wrapper */}
            <div className="relative z-10 pt-28 pb-24 px-4 sm:px-6">
                <div className="max-w-4xl mx-auto relative">
                    {/* Desktop Stepper */}
                    <div className="hidden lg:block sticky top-[96px] z-[35] pt-2 pb-8 mb-8">
                        <div className="flex items-center justify-between px-8 pt-5 pb-7 bg-white/80 backdrop-blur-xl rounded-2xl border border-white/60 shadow-[0_4px_24px_rgb(0,0,0,0.06)] relative z-10 transition-shadow">
                            {steps.map((step, idx) => {
                            const isCompleted = state.completedSteps.includes(step.number);
                            const isCurrent = step.number === state.currentStep;
                            const isUpcoming = !isCompleted && !isCurrent;

                            return (
                                <div key={step.number} className="flex flex-col items-center relative group">
                                    <button
                                        onClick={() => {
                                            if (isCompleted || step.number <= state.currentStep) {
                                                router.push(step.path);
                                            }
                                        }}
                                        disabled={isUpcoming}
                                        className={`
                                            w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-300 relative z-10
                                            ${isCompleted
                                                ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/30 scale-100"
                                                : isCurrent
                                                    ? "bg-white text-emerald-600 border-2 border-emerald-500 shadow-md scale-110"
                                                    : "bg-white text-gray-300 border-2 border-gray-100"
                                            }
                                        `}
                                    >
                                        {isCompleted ? <FiCheck size={14} /> : step.number}
                                    </button>

                                    <span className={`
                                        absolute -bottom-6 text-[10px] font-semibold tracking-wide whitespace-nowrap transition-colors duration-300
                                        ${isCurrent ? "text-emerald-600" : isCompleted ? "text-gray-600" : "text-gray-300"}
                                    `}>
                                        {step.title}
                                    </span>

                                    {/* Connector Line */}
                                    {idx < steps.length - 1 && (
                                        <div className="absolute top-4 left-1/2 w-[calc(100%_-_2rem)] h-[2px] -translate-y-1/2 pointer-events-none" style={{ left: '50%', width: 'calc(100% * 3)' }}>
                                            {/* Note: The width calculation here is tricky in flex-between. 
                                                Ideally, we'd use a grid or absolute positioning for perfect lines. 
                                                For now, relying on flex gap visual. 
                                                Actually, let's simplify: just show dots for cleanliness or use a different layout.
                                                Let's keep it simple and clean without lines for now to avoid layout breakage, 
                                                or just use a simple background line behind everything.
                                            */}
                                        </div>
                                    )}
                                </div>
                            );
                        })}

                        </div>
                    </div>

                    {/* Content */}
                    <div className="transition-all duration-500 ease-in-out">
                        {children}
                    </div>
                </div>
            </div>

            {/* Footer */}
            <div className={`fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-md border-t border-gray-100 py-4 z-40 transition-all duration-300 ${isModalOpen ? 'blur-sm pointer-events-none opacity-50' : ''}`}>
                <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-xs text-gray-400">
                    <div className="flex items-center gap-4">
                        <span>© 2024 HopeRxPharma</span>
                        <span className="hidden sm:inline">•</span>
                        <Link href="/privacy-policy" target="_blank" className="hidden sm:inline hover:text-emerald-500 transition-colors">Privacy Policy</Link>
                        <span className="hidden sm:inline">•</span>
                        <Link href="/terms-of-service" target="_blank" className="hidden sm:inline hover:text-emerald-500 transition-colors">Terms of Service</Link>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${isSaving ? 'bg-yellow-400 animate-pulse' : 'bg-emerald-500'}`}></div>
                        <span className="text-gray-500 font-medium">
                            {isSaving ? 'Saving...' : lastSaved ? `Saved ${lastSaved.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Auto-saving enabled'}
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
    return (
        <OnboardingProvider>
            <OnboardingLayoutContent>{children}</OnboardingLayoutContent>
        </OnboardingProvider>
    );
}
