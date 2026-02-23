"use client";

import React, { useState, useEffect } from 'react';
import { HiMail, HiRefresh } from 'react-icons/hi';
import { toast } from 'sonner';

interface EmailVerificationRequiredProps {
    email: string;
    onBack?: () => void;
}

export function EmailVerificationRequired({
    email,
    onBack
}: EmailVerificationRequiredProps) {
    const [isResending, setIsResending] = useState(false);
    const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
    const [countdown, setCountdown] = useState(0);
    const [canResend, setCanResend] = useState(true);

    // Fetch initial eligibility
    useEffect(() => {
        fetchEligibility();
    }, [email]);

    // Countdown timer
    useEffect(() => {
        if (countdown > 0) {
            const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
            return () => clearTimeout(timer);
        }
    }, [countdown]);

    const fetchEligibility = async () => {
        try {
            const response = await fetch(
                `${process.env.NEXT_PUBLIC_API_URL}/api/v1/auth/resend-eligibility?email=${encodeURIComponent(email)}`,
                {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                }
            );

            if (response.ok) {
                const data = await response.json();
                setAttemptsLeft(data.attemptsLeft);
                setCanResend(data.canResend);
            }
        } catch (error) {
            console.error('Failed to fetch eligibility:', error);
        }
    };

    const handleResend = async () => {
        if (!canResend || isResending || countdown > 0) return;

        setIsResending(true);

        try {
            const response = await fetch(
                `${process.env.NEXT_PUBLIC_API_URL}/api/v1/auth/resend-verification`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ email }),
                }
            );

            const data = await response.json();

            if (response.ok) {
                toast.success('Verification email sent!', {
                    description: 'Check your inbox for the verification link.',
                });
                setAttemptsLeft(data.attemptsLeft);
                setCountdown(60); // 60 second cooldown
                
                // If no attempts left, disable resend
                if (data.attemptsLeft === 0) {
                    setCanResend(false);
                }
            } else {
                // Handle specific error cases
                if (response.status === 429) {
                    toast.error('Daily limit reached', {
                        description: data.message,
                    });
                    setCanResend(false);
                } else if (response.status === 400 && data.message.includes('already verified')) {
                    toast.success('Email already verified!', {
                        description: 'You can now log in.',
                    });
                } else {
                    toast.error('Failed to send email', {
                        description: data.message || 'Please try again later.',
                    });
                }
            }
        } catch (error) {
            console.error('Resend error:', error);
            toast.error('Network error', {
                description: 'Please check your connection and try again.',
            });
        } finally {
            setIsResending(false);
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
            {/* Headline */}
            <div className="text-center space-y-3">
                <h2 className="text-[26px] font-black text-black/70 leading-tight">
                    Email verification required
                </h2>
            </div>

            {/* Email Display */}
            <div className="text-center space-y-4">
                <p className="text-[16px] text-black/60 leading-relaxed">
                    Please verify your email address before logging in:
                </p>

                <div className="inline-block px-4 py-2 bg-amber-50 rounded-lg border border-amber-200">
                    <p className="text-[17px] font-semibold text-amber-700">
                        {email}
                    </p>
                </div>

                <p className="text-[15px] text-black/50">
                    Check your inbox for the verification link
                </p>
            </div>

            {/* Resend Section */}
            <div className="text-center pt-4">
                {!canResend ? (
                    <div className="space-y-2">
                        <p className="text-sm text-red-600 font-medium">
                            Daily limit reached
                        </p>
                        <p className="text-xs text-black/40">
                            You can resend verification emails again tomorrow
                        </p>
                    </div>
                ) : countdown > 0 ? (
                    <p className="text-sm text-black/40">
                        Resend available in {countdown}s
                    </p>
                ) : (
                    <div className="space-y-2">
                        <button
                            onClick={handleResend}
                            disabled={isResending}
                            className="inline-flex items-center gap-2 text-[#12B981] hover:text-[#10A37F] font-medium text-sm transition-all duration-200 hover:gap-3 disabled:opacity-50"
                        >
                            <HiRefresh className={`text-lg transition-transform duration-500 ${isResending ? 'animate-[spin_0.6s_linear_infinite]' : ''}`} />
                            {isResending ? 'Sending...' : 'Resend verification email'}
                        </button>
                        
                        {attemptsLeft !== null && (
                            <p className="text-xs text-black/40">
                                {attemptsLeft} {attemptsLeft === 1 ? 'attempt' : 'attempts'} remaining today
                            </p>
                        )}
                    </div>
                )}
            </div>

            {/* Help Box */}
            <div className="mt-8 p-5 bg-[#F9FAFB] rounded-xl border border-[#F3F4F6]">
                <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 w-5 h-5 mt-0.5">
                        <svg className="w-full h-full text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                    </div>
                    <div className="flex-1 space-y-1">
                        <p className="text-sm font-medium text-black/70">
                            Didn't receive the email?
                        </p>
                        <ul className="text-[13px] text-black/50 space-y-1 leading-relaxed">
                            <li className="flex items-start gap-2">
                                <span className="text-amber-500 mt-0.5">•</span>
                                <span>Check your spam or junk folder</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-amber-500 mt-0.5">•</span>
                                <span>Make sure you entered the correct email</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-amber-500 mt-0.5">•</span>
                                <span>Emails can take up to 2 minutes to arrive</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-amber-500 mt-0.5">•</span>
                                <span>You can resend up to 3 times per day</span>
                            </li>
                        </ul>
                    </div>
                </div>
            </div>

            {/* Back Button */}
            {onBack && (
                <div className="text-center pt-2">
                    <button
                        onClick={onBack}
                        className="text-sm text-black/50 hover:text-black/70 transition-colors"
                    >
                        ← Back to login
                    </button>
                </div>
            )}

            {/* Support Link */}
            <p className="text-center text-[13px] text-black/50 pt-2">
                Need help?{' '}
                <a
                    href="mailto:support@hoperxpharma.com"
                    className="text-[#12B981] hover:text-[#10A37F] font-medium transition-colors"
                >
                    Contact support
                </a>
            </p>
        </div>
    );
}
