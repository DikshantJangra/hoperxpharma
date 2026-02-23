'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '@/lib/store/auth-store';
import type { WelcomeState, SubscriptionData } from '@/lib/types/welcome.types';
import { apiClient } from '@/lib/api/client';

/**
 * Premium Post-Payment Welcome Experience Hook
 * Detects eligibility and manages welcome state
 * 
 * Core principle: Backend truth drives the experience
 */
export function useWelcomeExperience() {
    const { user, primaryStore } = useAuthStore();
    const [welcomeState, setWelcomeState] = useState<WelcomeState>({
        shouldShow: false,
        isActive: false,
        currentSection: null,
        subscriptionData: null,
    });

    /**
     * Check welcome eligibility
     * Only shows if:
     * - Subscription is ACTIVE
     * - Welcome has not been shown for the CURRENT billing period
     * - Payment is verified
     */
    const checkEligibility = useCallback(async () => {
        // Skip if user doesn't exist or doesn't have a store yet
        if (!user || !primaryStore) {
            console.log('[Welcome] Skipping - no user or store yet');
            return;
        }

        try {
            // Fetch subscription state using apiClient (handles auth tokens automatically)
            const response = await apiClient.get('/subscriptions/status');
            const subscription = response.data;

            console.log('[Welcome] API Response:', subscription);

            // Check eligibility
            const isActive = subscription?.status === 'ACTIVE';
            const wasShown = subscription?.welcomeShown === true;
            const isVerified = subscription?.paymentVerified !== false;

            // Only re-show welcome if this is a genuinely new subscription period
            // AND the welcome was last shown BEFORE this period started
            // A 5-minute buffer prevents race conditions during payment processing
            const activatedAt = subscription.currentPeriodStart;
            const shownAt = subscription.welcomeShownAt;
            const BUFFER_MS = 5 * 60 * 1000; // 5 minutes
            const isFreshUpgrade = wasShown && shownAt && activatedAt
                && (new Date(activatedAt).getTime() - new Date(shownAt).getTime() > BUFFER_MS);

            const eligible = isActive && (!wasShown || isFreshUpgrade) && isVerified && !!subscription.id;

            console.log('[Welcome] Eligibility:', {
                isActive,
                wasShown,
                isFreshUpgrade,
                isVerified,
                hasId: !!subscription?.id,
                activatedAt,
                shownAt,
                eligible
            });

            if (eligible) {
                // Transform subscription data for display
                const subscriptionData: SubscriptionData = {
                    id: subscription.id,
                    planName: subscription.plan?.displayName || subscription.plan?.name || 'HopeRx Premium',
                    status: subscription.status,
                    activatedAt: subscription.currentPeriodStart || new Date().toISOString(),
                    billingCycle: subscription.billingCycle || 'monthly',
                    amount: subscription.billingCycle === 'yearly'
                        ? (subscription.plan?.yearlyPrice || subscription.plan?.price)
                        : (subscription.plan?.price || subscription.monthlyAmount),
                    currency: subscription.currency || 'INR',
                };

                setWelcomeState({
                    shouldShow: true,
                    isActive: false, // Not active yet, just eligible
                    currentSection: null,
                    subscriptionData,
                });

                // Immediately mark as shown in the backend to prevent re-triggering on next reload
                // The visual welcome still shows — this just updates the timestamp
                try {
                    await apiClient.post(`/subscriptions/${subscription.id}/mark-welcome-shown`);
                    console.log('[Welcome] Pre-marked as shown to prevent reload loop');
                } catch (e) {
                    console.warn('[Welcome] Pre-mark failed, will retry on complete:', e);
                }
            } else {
                console.log('[Welcome] User not eligible for welcome experience');
            }
        } catch (error) {
            console.error('[Welcome] Eligibility check failed:', error);
            setWelcomeState(prev => ({
                ...prev,
                error: 'Failed to verify welcome eligibility',
            }));
        }
    }, [user, primaryStore]);

    /**
     * Mark welcome as shown
     * Idempotent - safe to call multiple times
     */
    const markAsShown = useCallback(async () => {
        if (!welcomeState.subscriptionData) return;

        try {
            await apiClient.post(`/subscriptions/${welcomeState.subscriptionData.id}/mark-welcome-shown`);

            // Hide welcome regardless of API call result
            setWelcomeState(prev => ({
                ...prev,
                shouldShow: false,
                isActive: false,
                currentSection: null,
            }));
        } catch (error) {
            console.error('[Welcome] Mark as shown failed:', error);
            // Still hide welcome
            setWelcomeState(prev => ({
                ...prev,
                shouldShow: false,
                isActive: false,
            }));
        }
    }, [welcomeState.subscriptionData]);

    /**
     * Activate welcome (start showing)
     */
    const activateWelcome = useCallback(() => {
        setWelcomeState(prev => ({
            ...prev,
            isActive: true,
            currentSection: 'arrival',
        }));
    }, []);

    /**
     * Skip welcome
     */
    const skipWelcome = useCallback(() => {
        markAsShown();
    }, [markAsShown]);

    // Check eligibility on mount and when user updates (e.g. after payment)
    useEffect(() => {
        if (user && primaryStore) {
            checkEligibility();
        }
    }, [checkEligibility, user, primaryStore]);

    return {
        shouldShow: welcomeState.shouldShow,
        isActive: welcomeState.isActive,
        currentSection: welcomeState.currentSection,
        subscriptionData: welcomeState.subscriptionData,
        error: welcomeState.error,
        activateWelcome,
        markAsShown,
        skipWelcome,
    };
}
