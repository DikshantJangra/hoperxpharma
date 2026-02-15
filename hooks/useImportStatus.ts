import { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '@/lib/store/auth-store';
import { apiClient } from '@/lib/api-client';

export interface ImportStatus {
    status: 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
    count?: number;
    successCount?: number;
    failCount?: number;
    updatedAt?: string;
    error?: string;
}

export interface ImportSummaryItem {
    total: number;
    successCount: number;
    failCount: number;
}

export interface ImportSummary {
    suppliers: ImportSummaryItem | null;
    inventory: ImportSummaryItem | null;
    patients: ImportSummaryItem | null;
    sales: ImportSummaryItem | null;
}

export interface ImportProgress {
    suppliers?: ImportStatus;
    inventory?: ImportStatus;
    patients?: ImportStatus;
    sales?: ImportStatus;
    global?: ImportStatus & { duration?: number };
    isImporting?: boolean;
    summary?: ImportSummary;
}

export function useImportStatus() {
    const [progress, setProgress] = useState<ImportProgress | null>(null);
    const [dismissed, setDismissed] = useState(false);
    const { isAuthenticated } = useAuthStore();

    // Load dismissal state on mount
    useEffect(() => {
        const isDismissed = localStorage.getItem('import_banner_dismissed') === 'true';
        setDismissed(isDismissed);
    }, []);

    const fetchProgress = useCallback(async () => {
        try {
            const response = await apiClient.get('/onboarding/progress');
            const onboardingProgress = response.data;
            if (onboardingProgress?.data?.importStatus) {
                const newProgress = onboardingProgress.data.importStatus as ImportProgress;

                if (newProgress.isImporting) {
                    localStorage.removeItem('import_banner_dismissed');
                    setDismissed(false);
                }
                setProgress(newProgress);
            }
        } catch (error) {
            console.error('Failed to fetch import status', error);
        }
    }, []);

    useEffect(() => {
        if (!isAuthenticated) return;

        fetchProgress();

        const interval = setInterval(() => {
            fetchProgress();
        }, progress?.isImporting ? 3000 : 30000);

        return () => clearInterval(interval);
    }, [isAuthenticated, progress?.isImporting, fetchProgress]);

    const isCompleted = progress?.global?.status === 'COMPLETED' && !progress?.isImporting;
    const isFailed = progress?.global?.status === 'FAILED';
    const hasSummary = !!(progress?.summary);

    const handleDismiss = () => {
        setDismissed(true);
        localStorage.setItem('import_banner_dismissed', 'true');
    };

    return {
        progress,
        isImporting: progress?.isImporting || false,
        isCompleted,
        isFailed,
        hasSummary,
        summary: progress?.summary || null,
        duration: progress?.global?.duration || null,
        dismissed,
        dismiss: handleDismiss,
        refresh: fetchProgress,
    };
}
