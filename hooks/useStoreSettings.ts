'use client';

import { useState, useEffect } from 'react';
import { storesApi } from '@/lib/api/stores';

interface StoreSettings {
    allowNegativeStock: boolean;
    // Add more settings here as needed
}

const settingsCache: { data: StoreSettings | null; fetched: boolean } = {
    data: null,
    fetched: false,
};

/**
 * Hook to fetch and cache store settings.
 * Uses a module-level cache so the API is called only once per page session.
 */
export function useStoreSettings() {
    const [settings, setSettings] = useState<StoreSettings>(
        settingsCache.data || { allowNegativeStock: false }
    );
    const [isLoading, setIsLoading] = useState(!settingsCache.fetched);

    useEffect(() => {
        if (settingsCache.fetched && settingsCache.data) {
            setSettings(settingsCache.data);
            setIsLoading(false);
            return;
        }

        let cancelled = false;

        const fetchSettings = async () => {
            try {
                const data = await storesApi.getSettings() as any;
                const resolved: StoreSettings = {
                    allowNegativeStock: !!(data?.allowNegativeStock || data?.inventory?.allowNegativeStock),
                };
                settingsCache.data = resolved;
                settingsCache.fetched = true;
                if (!cancelled) {
                    setSettings(resolved);
                }
            } catch (error) {
                console.error('Failed to fetch store settings:', error);
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        fetchSettings();
        return () => { cancelled = true; };
    }, []);

    return { ...settings, isLoading };
}
