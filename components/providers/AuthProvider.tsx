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
        // Skip auth check on public routes to avoid unnecessary 401 errors
        if (!pathname) return;
        
        const publicRoutes = ['/', '/login', '/signup', '/verify-magic-link', '/auth/callback', '/reset-password', '/forgot-password'];
        const isPublicRoute = publicRoutes.includes(pathname) || pathname.startsWith('/setup') || pathname.startsWith('/magic-link');
        
        if (isPublicRoute) {
            // On public routes, just set loading to false without checking auth
            // This prevents unnecessary 401 errors from expired sessions
            useAuthStore.setState({ isLoading: false });
        } else {
            // Only check auth on protected routes
            checkAuth();
        }
    }, [pathname, checkAuth]);

    // Derived onboarding status from store
    const { isOnboardingComplete } = useAuthStore();
    // CRITICAL: Onboarding is only 'complete' if the DB flag is true AND the user has at least one associated store.
    // This prevents the redirect loop where a complete flag is set but no store access exists (causing 403s on dashboard).
    const onboardingComplete = isAuthenticated && isOnboardingComplete && hasStore;

    // Monitor authentication state and handle redirects
    useEffect(() => {
        console.log('[AuthProvider] Effect triggered:', { isLoading, pathname, isAuthenticated, hasStore, onboardingComplete, userRole: user?.role });

        // Skip all logic if user is logging out
        const isLoggingOut = typeof sessionStorage !== 'undefined' && sessionStorage.getItem('isLoggingOut') === 'true';
        if (isLoggingOut) {
            console.log('[AuthProvider] Logout in progress - skipping all redirects');
            return;
        }

        if (isLoading || !pathname) {
            console.log('[AuthProvider] Skipping - still loading or no pathname');
            return;
        }

        const publicRoutes = ['/', '/login', '/signup', '/verify-magic-link', '/auth/callback', '/reset-password', '/forgot-password'];
        const isPublicRoute = publicRoutes.includes(pathname) || pathname.startsWith('/setup') || pathname.startsWith('/magic-link');
        const isOnboardingRoute = pathname.startsWith('/onboarding');
        const isDashboardRoute = pathname.startsWith('/dashboard') || pathname.startsWith('/(main)');
        const isAdmin = user?.role?.toUpperCase() === 'ADMIN';

        console.log('[AuthProvider] Route checks:', { isPublicRoute, isOnboardingRoute, isDashboardRoute, isAdmin });

        // 1. Redirect unauthenticated users away from private routes
        if (!isAuthenticated && !isPublicRoute) {
            // CRITICAL: Only redirect once - check if we're already redirecting
            const isRedirecting = sessionStorage.getItem('auth_redirecting');
            if (!isRedirecting && pathname !== '/login') {
                console.log('🔒 Unauthenticated access to private route -> Redirecting to login');
                sessionStorage.setItem('auth_redirecting', 'true');
                router.replace('/login');
                // Clear flag after redirect completes
                setTimeout(() => sessionStorage.removeItem('auth_redirecting'), 1000);
            }
            return;
        }

        // Clear redirect flag if authenticated
        if (isAuthenticated) {
            sessionStorage.removeItem('auth_redirecting');
        }

        // 2. Handle authenticated users
        if (isAuthenticated) {
            console.log('[AuthProvider] User is authenticated, checking routing logic');
            // A. If on a public route, redirect to dashboard or onboarding
            // EXCEPT for /setup routes and landing page (/) which should always be accessible
            if (isPublicRoute && !pathname.startsWith('/setup') && pathname !== '/') {
                if (onboardingComplete) {
                    console.log('✅ Auth + Onboarding complete -> Redirecting to dashboard');
                    router.replace('/dashboard/overview');
                } else if (isAdmin) {
                    console.log('⏳ Auth but pending onboarding (Admin) -> Redirecting to onboarding');
                    router.replace('/onboarding');
                }
            }
            // B. If an Admin is on dashboard but hasn't finished onboarding, force onboarding
            else if (isDashboardRoute && isAdmin && !onboardingComplete) {
                console.log('⚠️ Admin with pending onboarding on dashboard -> Redirecting to onboarding');
                router.replace('/onboarding');
            }
            // C. If onboarding is complete but user is on onboarding route, move to dashboard
            else if (isOnboardingRoute && onboardingComplete) {
                console.log('✨ Onboarding already complete -> Moving to dashboard');
                router.replace('/dashboard/overview');
            } else {
                console.log('[AuthProvider] No redirect needed - user is on correct route');
            }
        }
    }, [isAuthenticated, isLoading, user, pathname, router, onboardingComplete, hasStore]);

    // Determine if we should show the loading screen overlay
    const showLoadingOverlay = useMemo(() => {
        if (!pathname) return true;

        const publicRoutes = ['/', '/login', '/signup', '/verify-magic-link', '/auth/callback', '/reset-password', '/forgot-password'];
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
