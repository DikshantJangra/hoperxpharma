"use client";

import { useEffect } from "react";
import { FiAlertTriangle } from "react-icons/fi";

export default function OnboardingErrorBoundary({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        console.error("Onboarding Error Boundary caught:", error);
    }, [error]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 flex-col p-6 text-center">
            <div className="w-20 h-20 bg-red-50 text-red-500 rounded-full flex items-center justify-center mb-6 shadow-sm border border-red-100">
                <FiAlertTriangle size={36} />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Something went wrong</h1>
            <p className="text-gray-500 max-w-md mb-8">
                We encountered an unexpected error while loading your onboarding progress. 
                Don't worry, any completed steps are saved!
            </p>
            <div className="flex gap-4">
                <button
                    onClick={() => window.location.href = '/'}
                    className="px-6 py-2.5 bg-white text-gray-600 border border-gray-200 rounded-xl font-medium hover:bg-gray-50 transition-colors"
                >
                    Go Back Home
                </button>
                <button
                    onClick={() => reset()}
                    className="px-6 py-2.5 bg-emerald-600 text-white rounded-xl font-semibold hover:bg-emerald-700 transition-colors shadow-lg shadow-emerald-600/20"
                >
                    Try Again
                </button>
            </div>
        </div>
    );
}
