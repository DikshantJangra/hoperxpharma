'use client';

import { useEffect, useMemo } from 'react';
import { useAuthStore } from '@/lib/store/auth-store';
import { useRouter, usePathname } from 'next/navigation';
import { LoadingScreen } from '@/components/LoadingScreen';

/**
 * AuthProvider - Manages authentication state and route protection
 * 
 * CRITICAL FIX: To prevent "Rendered more hooks than during previous render" in Next.js 15,
 * we must ALWAYS render {children} in the layout tree. Replacing {children} with 
 * <LoadingScreen /> unmounts Next.js's internal router providers, leading to fiber corruption.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
    const { checkAuth, isAuthenticated, isLoading, hasStore, user } = useAuthStore();
    const router = useRouter();
    const pathname = usePathname();

    // Initial Auth Check on Mount
    useEffect(() => {
        checkAuth();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // Derived onboarding status - replaces unstable local state
    const onboardingComplete = isAuthenticated && hasStore;

    // Monitor authentication state and handle redirects
    useEffect(() => {
        if (isLoading || !pathname) return;

        const publicRoutes = ['/', '/login', '/signup', '/verify-magic-link', '/auth/callback'];
        const isPublicRoute = publicRoutes.includes(pathname) || pathname.startsWith('/setup') || pathname.startsWith('/magic-link');
        const isOnboardingRoute = pathname.startsWith('/onboarding');
        const isDashboardRoute = pathname.startsWith('/dashboard') || pathname.startsWith('/(main)');
        const isAdmin = user?.role === 'ADMIN';
        const { isOnboardingComplete } = useAuthStore.getState(); // Get fresh state

        // 1. Redirect unauthenticated users away from private routes
        if (!isAuthenticated && !isPublicRoute) {
            console.log('🔒 Unauthenticated access to private route -> Redirecting to login');
            router.replace('/login');
            return;
        }

        // 2. Handle authenticated users
        if (isAuthenticated) {
            // A. If on a public route, redirect to dashboard or onboarding
            // EXCEPT for /setup routes which should always be accessible manually
            if (isPublicRoute && !pathname.startsWith('/setup')) {
                if (isOnboardingComplete) {
                    console.log('✅ Auth + Onboarding complete -> Redirecting to dashboard');
                    router.replace('/dashboard/overview');
                } else if (isAdmin) {
                    console.log('⏳ Auth but pending onboarding (Admin) -> Redirecting to onboarding');
                    router.replace('/onboarding');
                }
            }
            // B. If an Admin is on dashboard but hasn't finished onboarding, force onboarding
            else if (isDashboardRoute && isAdmin && !isOnboardingComplete) {
                console.log('⚠️ Admin with pending onboarding on dashboard -> Redirecting to onboarding');
                router.replace('/onboarding');
            }
            // C. If onboarding is complete but user is on onboarding route, move to dashboard
            else if (isOnboardingRoute && isOnboardingComplete) {
                console.log('✨ Onboarding already complete -> Moving to dashboard');
                router.replace('/dashboard/overview');
            }
        }
    }, [isAuthenticated, isLoading, user, pathname, router]);

    // Determine if we should show the loading screen overlay
    const showLoadingOverlay = useMemo(() => {
        if (!pathname) return true;

        const publicRoutes = ['/', '/login', '/signup', '/verify-magic-link', '/auth/callback'];
        const isPublicRoute = publicRoutes.includes(pathname) || pathname.startsWith('/setup') || pathname.startsWith('/magic-link');

        // Skip loading screen for public landing pages to ensure fast SEO/First Paint
        if (isPublicRoute) return false;

        // Show loading if auth is still processing
        // OR if authenticated but store association (crucial for dashboard) is still being determined
        return isLoading;
    }, [isLoading, pathname]);

    return (
        <>
            {/* 
                STABILITY FIX: We ALWAYS render children to keep the React Context for the router alive.
                Unmounting children in Root Layout causes Next.js 15 App Router to throw 
                "Rendered more hooks than during the previous render".
            */}
            {children}

            {showLoadingOverlay && (
                <div className="fixed inset-0 z-[99999] bg-white">
                    <LoadingScreen />
                </div>
            )}
        </>
    );
}
