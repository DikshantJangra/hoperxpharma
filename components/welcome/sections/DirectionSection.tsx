'use client';

import { useEffect } from 'react';
import { FiArrowRight, FiCheckCircle, FiShield, FiStar } from 'react-icons/fi';
import type { WelcomeSectionProps } from '@/lib/types/welcome.types';
import { getAnimationClass, animationClasses } from '@/lib/animations/welcomeAnimations';

/**
 * Section 4: Direction (Classic Premium Redesign)
 * Purpose: Final Launch Sequence
 */
export function DirectionSection({
    isActive,
    onComplete
}: WelcomeSectionProps) {
    useEffect(() => {
        if (isActive) {
            const handleKeyDown = (e: KeyboardEvent) => {
                if (e.code === 'Enter' || e.code === 'Space') {
                    e.preventDefault();
                    onComplete();
                }
            };
            window.addEventListener('keydown', handleKeyDown);
            return () => window.removeEventListener('keydown', handleKeyDown);
        }
    }, [isActive, onComplete]);

    if (!isActive) return null;

    return (
        <div className="flex flex-col items-center justify-center min-h-screen p-8 bg-neutral-950 font-mono selection:bg-emerald-500/30 relative">
            <div className="relative z-10 w-full max-w-2xl text-center">
                <div className={`mb-12 ${getAnimationClass(animationClasses.fadeInDown)}`}>
                    <h1 className="text-3xl md:text-6xl font-bold text-white uppercase tracking-tighter mb-4">
                        SYSTEM_READY<span className="text-emerald-500">_</span>
                    </h1>
                    <p className="text-neutral-500 text-sm md:text-base max-w-md mx-auto">
                        Environment provisioned. All professional modules are online and linked to your private cloud.
                    </p>
                </div>

                <div className="space-y-4 mb-12">
                    {[
                        { label: "SECURITY_PROTOCOL", value: "ENFORCED" },
                        { label: "DATA_ISOLATION", value: "VERIFIED" },
                        { label: "CLOUD_REDUNDANCY", value: "ENABLED" }
                    ].map((item, i) => (
                        <div
                            key={i}
                            className={`flex justify-between items-center border-b border-neutral-800 pb-2 ${getAnimationClass(animationClasses.fadeIn)}`}
                            style={{ animationDelay: `${500 + i * 200}ms` }}
                        >
                            <span className="text-neutral-500 text-sm">&gt; {item.label}</span>
                            <span className="text-emerald-500 font-bold text-sm tracking-widest">{item.value}</span>
                        </div>
                    ))}
                </div>

                <div className={`${getAnimationClass(animationClasses.fadeInUp)}`} style={{ animationDelay: '1200ms' }}>
                    <button
                        onClick={onComplete}
                        className="group relative w-full py-5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold uppercase tracking-[0.2em] rounded-sm transition-all flex items-center justify-center gap-4 shadow-[0_0_30px_rgba(16,185,129,0.2)]"
                    >
                        Launch Workspace
                        <FiArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                    </button>
                    <p className="mt-4 text-neutral-600 text-[10px] uppercase tracking-widest animate-pulse">
                        Press ENTER to initialize
                    </p>
                </div>
            </div>

            {/* Privacy Reassurance */}
            <div
                className={`absolute bottom-8 text-neutral-800 text-[10px] tracking-widest uppercase ${getAnimationClass(animationClasses.fadeIn)}`}
                style={{ animationDelay: '2000ms' }}
            >
                End-of-transmission // session_token: {Math.random().toString(36).substring(7).toUpperCase()}
            </div>
        </div>
    );
}
