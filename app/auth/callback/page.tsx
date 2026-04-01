'use client';

import { useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/lib/store/auth-store';
import { authApi } from '@/lib/api/auth';
import { toast } from "sonner";
import { motion } from 'framer-motion';

function CallbackContent() {
    const router = useRouter();
    const searchParams = useSearchParams();

    useEffect(() => {
        if (!searchParams) return;

        const error = searchParams.get('error');
        if (error) {
            toast.error('Authentication failed. Please try again.');
            router.replace('/login');
            return;
        }

        const accessToken = searchParams.get('accessToken');
        const refreshToken = searchParams.get('refreshToken');
        const token = searchParams.get('token'); // Legacy magic link support

        const handleCallback = async () => {
            try {
                // OAuth flow: accessToken + refreshToken in URL
                if (accessToken && refreshToken) {
                    // Call set-session to establish httpOnly cookies
                    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/set-session`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ accessToken, refreshToken })
                    });

                    if (!response.ok) throw new Error('Failed to establish session');

                    // Store access token in memory
                    const { tokenManager } = await import('@/lib/api/client');
                    tokenManager.saveTokens(accessToken);

                    // Clear tokens from URL (replace entry)
                    window.history.replaceState({}, '', '/auth/callback');
                }
                // Magic link flow: single token in URL (cookies already set by backend)
                else if (token) {
                    const { tokenManager } = await import('@/lib/api/client');
                    tokenManager.saveTokens(token);
                } else {
                    router.replace('/login');
                    return;
                }

                authApi.setLoggedInCookie();

                toast.success('Successfully logged in!');

                // After callback, we MUST refresh the auth store to get the user profile
                const { useAuthStore } = await import('@/lib/store/auth-store');
                await useAuthStore.getState().checkAuth();
                const state = useAuthStore.getState();

                if (state.isOnboardingComplete) {
                    router.replace('/dashboard/overview');
                } else {
                    try {
                        const { onboardingApi } = await import('@/lib/api/onboarding');
                        const progress = await onboardingApi.getProgress();
                        if (progress && (progress.completedSteps?.length > 0 || (progress.currentStep && progress.currentStep > 1) || progress.mode || (progress.data?.storeIdentity?.businessType && progress.data.storeIdentity.businessType.length > 0))) {
                            router.replace(`/onboarding/step-${Math.max(1, progress.currentStep || 1)}`);
                        } else {
                            router.replace('/onboarding/welcome');
                        }
                    } catch (e) {
                         router.replace('/onboarding/welcome');
                    }
                }
            } catch (err) {
                console.error('Callback error:', err);
                toast.error('Login processing failed');
                router.replace('/login');
            }
        };

        handleCallback();
    }, [searchParams, router]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-white via-emerald-50/30 to-white relative overflow-hidden">
            <div className="flex flex-col items-center text-center px-4">
                {/* Animated Rx Logo */}
                <div className="relative mb-8 flex justify-center items-center w-[120px] h-[120px]">
                    <div className="absolute w-full h-full rounded-full bg-[#12B981]/15"></div>
                    <span
                        className="animate-ping absolute inline-flex h-[80px] w-[80px] rounded-full bg-[#12B981]/75"
                        style={{ animationDuration: '2s' }}
                    ></span>
                    <span
                        className="animate-ping absolute inline-flex h-[80px] w-[80px] rounded-full bg-[#12B981]/75"
                        style={{ animationDuration: '2s', animationDelay: '1s' }}
                    ></span>
                    <div className="relative flex justify-center items-center font-bold text-white text-[32px] w-[80px] h-[80px] rounded-full bg-gradient-to-br from-emerald-500 to-emerald-600 shadow-lg">
                        <span className="absolute" style={{ transform: 'translate(-8px, -1px)' }}>R</span>
                        <span className="absolute" style={{ transform: 'translate(8px, 1px)' }}>X</span>
                    </div>
                </div>

                {/* Brand Name */}
                <h1 className="text-[36px] font-bold tracking-tighter mb-4">
                    <span className="text-[#A0A0A0]">Hope</span>
                    <span className="text-[#12B981] relative">
                        Rx
                        <span className="absolute -bottom-1.5 left-0 right-0 h-[3px] bg-[#12B981] rounded-full"></span>
                        <span className="absolute -bottom-3 left-0 right-0 h-[3px] bg-[#12B981] rounded-full"></span>
                    </span>
                    <span className="text-[#A0A0A0]">Pharma</span>
                </h1>

                {/* Tagline */}
                <div className="max-w-2xl mb-6">
                    <p className="text-2xl font-bold text-slate-800 mb-3 animate-pulse">
                        Securely signing you in...
                    </p>
                    <p className="text-lg text-slate-600 leading-relaxed">
                        Bank-grade encryption • Secure session • Your data is protected
                    </p>
                </div>

                {/* Loading dots */}
                <div className="flex gap-2">
                    <div className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                    <div className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                    <div className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                </div>
            </div>

            {/* Status Link */}
            <div className="absolute bottom-12 left-0 right-0 flex justify-center">
                <a
                    href="https://hoperxpharma.instatus.com/history/1"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="relative group text-[10px] tracking-[0.2em] text-[#B0B0B0] hover:text-emerald-600 transition-colors uppercase font-medium inline-block"
                >
                    Check System Status
                    <motion.span
                        className="absolute -bottom-1 left-0 w-full h-[1px] bg-[#D0D0D0] group-hover:bg-emerald-600 origin-left"
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: [0, 1, 0, 1] }}
                        transition={{
                            duration: 1.5,
                            times: [0, 0.4, 0.6, 1],
                            delay: 0.2,
                            ease: "easeInOut"
                        }}
                    />
                </a>
            </div>
        </div>
    );
}

export default function AuthCallbackPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-white via-emerald-50/30 to-white">
                <div className="relative flex justify-center items-center w-[80px] h-[80px]">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#12B981]/75" style={{ animationDuration: '2s' }}></span>
                    <div className="relative flex justify-center items-center font-bold text-white text-[32px] w-full h-full rounded-full bg-gradient-to-br from-emerald-500 to-emerald-600 shadow-lg">
                        <span className="absolute" style={{ transform: 'translate(-8px, -1px)' }}>R</span>
                        <span className="absolute" style={{ transform: 'translate(8px, 1px)' }}>X</span>
                    </div>
                </div>
            </div>
        }>
            <CallbackContent />
        </Suspense>
    );
}
