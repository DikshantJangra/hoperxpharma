'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { usePremiumTheme } from '@/lib/hooks/usePremiumTheme';
import { useWelcomeExperience } from '@/lib/hooks/useWelcomeExperience';
import type { PremiumWelcomeProps, WelcomeSection } from '@/lib/types/welcome.types';
import { injectWelcomeAnimations } from '@/lib/animations/welcomeAnimations';

import { ArrivalSection } from './sections/ArrivalSection';
import { ConfirmationSection } from './sections/ConfirmationSection';
import { CapabilitySection } from './sections/CapabilitySection';
import { DirectionSection } from './sections/DirectionSection';

/**
 * Premium Post-Payment Welcome Experience
 * 
 * A state-driven, backend-truth-aligned, one-time affirmation experience
 * that builds trust and certainty after payment.
 * 
 * This is not onboarding. This is affirmation.
 */
export function PremiumWelcome({
    subscriptionData,
    onComplete,
    onSkip,
}: PremiumWelcomeProps) {
    const { isPremium } = usePremiumTheme();
    const [currentSection, setCurrentSection] = useState<WelcomeSection>('arrival');

    // Inject animations on mount
    useEffect(() => {
        injectWelcomeAnimations();
    }, []);

    // Section progression
    const router = useRouter();
    const { markAsShown } = useWelcomeExperience();

    // Section progression
    const handleSectionComplete = useCallback(async () => {
        switch (currentSection) {
            case 'arrival':
                // Change URL to dashboard/overview when experience starts
                router.replace('/dashboard/overview', { scroll: false });
                setCurrentSection('confirmation');
                break;
            case 'confirmation':
                setCurrentSection('capability');
                break;
            case 'capability':
                setCurrentSection('direction');
                break;
            case 'direction':
                // Party popper effect!
                const confetti = (await import('canvas-confetti')).default;

                // Multiple bursts for "blast" effect - extended to 6s
                const duration = 6 * 1000;
                const end = Date.now() + duration;

                const frame = () => {
                    // Left cannon
                    confetti({
                        particleCount: 3,
                        angle: 60,
                        spread: 60,
                        origin: { x: 0, y: 0.8 },
                        colors: ['#10b981', '#059669', '#34d399', '#ffffff', '#fcd34d'],
                        zIndex: 10000 // Ensure it's above everything
                    });
                    // Right cannon
                    confetti({
                        particleCount: 3,
                        angle: 120,
                        spread: 60,
                        origin: { x: 1, y: 0.8 },
                        colors: ['#10b981', '#059669', '#34d399', '#ffffff', '#fcd34d'],
                        zIndex: 10000
                    });

                    if (Date.now() < end) {
                        requestAnimationFrame(frame);
                    }
                };
                frame();

                // Extra central blast!
                confetti({
                    particleCount: 150,
                    spread: 70,
                    origin: { y: 0.6 },
                    colors: ['#10b981', '#ffffff', '#fcd34d'],
                    zIndex: 10000
                });

                // Small delay to let the party start before closing (extended to 1s)
                setTimeout(async () => {
                    try {
                        await markAsShown();
                        if (onComplete) onComplete();
                    } catch (error) {
                        console.error('Failed to complete welcome flow:', error);
                        if (onComplete) onComplete();
                    }
                }, 1000);
                break;
        }
    }, [currentSection, onComplete, markAsShown, router]);

    // Allow clicking background to skip (in direction section only)
    const handleBackgroundClick = useCallback(() => {
        if (currentSection === 'direction' && onSkip) {
            onSkip();
        }
    }, [currentSection, onSkip]);

    return (
        <div
            className="fixed inset-0 z-50 bg-neutral-950 overflow-hidden font-sans antialiased text-white selection:bg-emerald-500/30"
            onClick={handleBackgroundClick}
        >
            {/* Minimal noise texture for authenticity */}
            <div className="absolute inset-0 opacity-[0.05] pointer-events-none bg-[url('https://grainy-gradients.vercel.app/noise.svg')]" />

            {/* Global System Header */}
            <div className="absolute top-0 left-0 w-full p-6 flex justify-between items-center z-10 font-mono text-xs md:text-sm tracking-widest uppercase text-neutral-500">
                <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-emerald-500 box-shadow-glow" />
                    <span className="text-emerald-500 font-bold">HOPE_RX</span>
                </div>
                <div>
                    SECURE_MODE
                </div>
            </div>

            {/* Content */}
            <div onClick={(e) => e.stopPropagation()}>
                <ArrivalSection
                    isActive={currentSection === 'arrival'}
                    onComplete={handleSectionComplete}
                />

                <ConfirmationSection
                    isActive={currentSection === 'confirmation'}
                    onComplete={handleSectionComplete}
                    subscriptionData={subscriptionData}
                />

                <CapabilitySection
                    isActive={currentSection === 'capability'}
                    onComplete={handleSectionComplete}
                    isPremium={isPremium}
                />

                <DirectionSection
                    isActive={currentSection === 'direction'}
                    onComplete={handleSectionComplete}
                    isPremium={isPremium}
                />
            </div>
        </div>
    );
}
