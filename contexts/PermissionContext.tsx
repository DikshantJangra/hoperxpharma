"use client";
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authApi } from '@/lib/api/auth';
import { useAuthStore } from '@/lib/store/auth-store';

interface PermissionContextType {
    permissions: string[];
    loading: boolean;
    hasPermission: (permission: string) => boolean;
    hasAnyPermission: (permissions: string[]) => boolean;
    hasAllPermissions: (permissions: string[]) => boolean;
    refreshPermissions: () => Promise<void>;
}

const PermissionContext = createContext<PermissionContextType | undefined>(undefined);

interface PermissionProviderProps {
    children: ReactNode;
    initialPermissions?: string[];
}

export function PermissionProvider({ children, initialPermissions = [] }: PermissionProviderProps) {
    const [permissions, setPermissions] = useState<string[]>(initialPermissions);
    const [loading, setLoading] = useState(false);
    const [lastAttemptTime, setLastAttemptTime] = useState<number>(0);

    const refreshPermissions = async () => {
        // Cooldown: Don't retry more than once every 10 seconds if it's failing
        if (Date.now() - lastAttemptTime < 10000) {
            console.log('[PermissionContext] Skipping refresh due to cooldown');
            return;
        }

        try {
            setLoading(true);
            setLastAttemptTime(Date.now());
            const response = await authApi.getMyPermissions();
            if (response.success && response.data.permissions) {
                setPermissions(response.data.permissions);
            }
        } catch (error: any) {
            console.error('Failed to fetch permissions:', error);
            // If it's a rate limit, we might want a longer cooldown
            if (error?.status === 429) {
                setLastAttemptTime(Date.now() + 20000); // Wait 30s total (10s standard + 20s extra)
            }
        } finally {
            setLoading(false);
        }
    };

    const hasPermission = (permission: string): boolean => {
        return permissions.includes(permission);
    };

    const hasAnyPermission = (perms: string[]): boolean => {
        return perms.some(p => permissions.includes(p));
    };

    const hasAllPermissions = (perms: string[]): boolean => {
        return perms.every(p => permissions.includes(p));
    };

    const { isAuthenticated } = useAuthStore();

    // Fetch permissions on mount if not already loaded
    useEffect(() => {
        if (isAuthenticated && permissions.length === 0 && !loading) {
            refreshPermissions();
        }
    }, [isAuthenticated]);

    return (
        <PermissionContext.Provider
            value={{
                permissions,
                loading,
                hasPermission,
                hasAnyPermission,
                hasAllPermissions,
                refreshPermissions,
            }}
        >
            {children}
        </PermissionContext.Provider>
    );
}

export function usePermissions() {
    const context = useContext(PermissionContext);
    if (context === undefined) {
        throw new Error('usePermissions must be used within a PermissionProvider');
    }
    return context;
}

export function useHasPermission(permission: string): boolean {
    const { hasPermission } = usePermissions();
    return hasPermission(permission);
}

export function useHasAnyPermission(permissions: string[]): boolean {
    const { hasAnyPermission } = usePermissions();
    return hasAnyPermission(permissions);
}

export function useHasAllPermissions(permissions: string[]): boolean {
    const { hasAllPermissions } = usePermissions();
    return hasAllPermissions(permissions);
}
