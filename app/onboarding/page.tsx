"use client";

import { useOnboarding } from "@/contexts/OnboardingContext";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

export default function OnboardingPage() {
    const { state, canNavigateToStep } = useOnboarding();
    const router = useRouter();
    const hasRedirected = useRef(false);

    useEffect(() => {
        // Prevent multiple redirects
        if (hasRedirected.current) return;
        hasRedirected.current = true;

        // If onboarding is complete, redirect to dashboard
        if (state.isComplete) {
            router.replace('/dashboard/overview');
            return;
        }

        // Redirect logic for incomplete onboarding
        if (state.completedSteps.length > 0 || state.currentStep > 1 || (state.data?.storeIdentity?.businessType && state.data.storeIdentity.businessType.length > 0)) {
            // Validate the current step is reachable
            const targetStep = Math.max(1, state.currentStep);
            if (canNavigateToStep(targetStep)) {
                router.replace(`/onboarding/step-${targetStep}`);
            } else {
                // Find the first incomplete step
                for (let step = 1; step <= 10; step++) {
                    if (!state.completedSteps.includes(step)) {
                        router.replace(`/onboarding/step-${step}`);
                        break;
                    }
                }
            }
        } else if (!state.mode) {
            router.push('/onboarding/welcome');
        } else if (state.mode === 'DEMO') {
            router.push('/dashboard/overview');
        } else {
            // Redirect to saved step with validation
            const targetStep = state.currentStep;
            if (canNavigateToStep(targetStep)) {
                router.push(`/onboarding/step-${targetStep}`);
            } else {
                router.push('/onboarding/step-1');
            }
        }
    }, [state.isComplete, state.currentStep, state.mode, state.completedSteps, canNavigateToStep, router]);

    return (
        <div className="min-h-screen flex items-center justify-center">
            <div className="text-center">
                <div className="w-16 h-16 border-4 border-[#0ea5a3] border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                <p className="text-[#64748b]">Resuming your setup...</p>
            </div>
        </div>
    );
}
