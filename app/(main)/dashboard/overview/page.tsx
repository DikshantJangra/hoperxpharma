"use client"
import { useEffect, useState } from "react"
import { FiDollarSign, FiAlertTriangle, FiClock, FiPackage, FiRefreshCw, FiCheck, FiX } from "react-icons/fi"
import { TbPrescription } from "react-icons/tb"
import { MdStore } from "react-icons/md"
import { useRouter } from "next/navigation"
import KPICard from "@/components/dashboard/overview/KPICard"
import SalesChart from "@/components/dashboard/overview/SalesChart"
import AIInsights from "@/components/dashboard/overview/AIInsights"
import QuickActions from "@/components/dashboard/overview/QuickActions"
import ActionQueues from "@/components/dashboard/overview/ActionQueues"
import SaltIntelligenceWidget from "@/components/dashboard/overview/SaltIntelligenceWidget"
import KeyboardShortcuts from "@/components/dashboard/KeyboardShortcuts"
import OfflineIndicator from "@/components/dashboard/overview/OfflineIndicator"
import { useAuthStore } from "@/lib/store/auth-store"
import { dashboardApi } from "@/lib/api/dashboard"
import { useImportStatus } from "@/hooks/useImportStatus"
import { motion, AnimatePresence } from "framer-motion"

const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0
    }).format(amount)
}

export default function OverviewPage() {
    const router = useRouter()
    const { user, primaryStore, hasStore } = useAuthStore()
    const {
        progress: importProgress,
        isImporting,
        isCompleted: importCompleted,
        isFailed: importFailed,
        summary: importSummary,
        duration: importDuration,
        dismissed: importDismissed,
        dismiss: dismissImport,
    } = useImportStatus();
    const [loading, setLoading] = useState(true)
    const [stats, setStats] = useState({
        revenue: 0,
        prescriptions: 0,
        prescriptionDetails: { active: 0, draft: 0, refill: 0 },
        readyForPickup: 0,
        criticalStock: 0,
        expiringSoon: 0,
        yesterdayRevenue: 0
    })

    useEffect(() => {
        const fetchDashboardData = async () => {
            // Don't fetch if user has no store
            if (!hasStore) {
                setLoading(false);
                return;
            }

            try {
                setLoading(true)

                // Fetch real dashboard stats
                const dashboardStats = await dashboardApi.getStats()

                setStats({
                    revenue: dashboardStats.revenue || 0,
                    prescriptions: dashboardStats.prescriptions || 0,
                    prescriptionDetails: dashboardStats.prescriptionDetails || { active: 0, draft: 0, refill: 0 },
                    readyForPickup: dashboardStats.readyForPickup || 0,
                    criticalStock: dashboardStats.criticalStock || 0,
                    expiringSoon: dashboardStats.expiringSoon || 0,
                    yesterdayRevenue: dashboardStats.yesterdayRevenue || 0
                })
            } catch (error) {
                console.error("Failed to fetch dashboard data:", error)
            } finally {
                setLoading(false)
            }
        }

        fetchDashboardData()
    }, [hasStore])

    // Welcome Blast Effect on first entry
    useEffect(() => {
        const shouldBlast = sessionStorage.getItem('show_welcome_blast');
        if (shouldBlast === 'true') {
            const triggerBlast = async () => {
                try {
                    const confetti = (await import('canvas-confetti')).default;

                    // Multiple side cannons
                    const duration = 3 * 1000;
                    const end = Date.now() + duration;

                    const frame = () => {
                        confetti({
                            particleCount: 7,
                            angle: 60,
                            spread: 55,
                            origin: { x: 0, y: 0.7 },
                            colors: ['#10B981', '#ffffff', '#FCD34D']
                        });
                        confetti({
                            particleCount: 7,
                            angle: 120,
                            spread: 55,
                            origin: { x: 1, y: 0.7 },
                            colors: ['#10B981', '#ffffff', '#FCD34D']
                        });

                        if (Date.now() < end) {
                            requestAnimationFrame(frame);
                        }
                    };
                    frame();

                    // One big central pop
                    confetti({
                        particleCount: 150,
                        spread: 80,
                        origin: { y: 0.6 },
                        colors: ['#10B981', '#ffffff', '#FCD34D']
                    });

                    // Second burst for extra celebration
                    setTimeout(() => {
                        confetti({
                            particleCount: 100,
                            spread: 60,
                            origin: { y: 0.5 },
                            colors: ['#10B981', '#34D399', '#ffffff']
                        });
                    }, 300);

                    sessionStorage.removeItem('show_welcome_blast');
                } catch (error) {
                    console.error('Failed to trigger confetti:', error);
                    sessionStorage.removeItem('show_welcome_blast');
                }
            };

            // Medium delay to ensure layout is ready and visible
            const timer = setTimeout(triggerBlast, 900);
            return () => clearTimeout(timer);
        }
    }, []);

    // Calculate revenue comparison
    const calculateComparison = (today: number, yesterday: number) => {
        if (yesterday === 0) {
            if (today > 0) return "+100%"
            return "0%"
        }
        const change = ((today - yesterday) / yesterday) * 100
        const sign = change >= 0 ? "+" : ""
        return `${sign}${change.toFixed(1)}%`
    }

    return (
        <>
            <KeyboardShortcuts />
            <OfflineIndicator />
            <div className="p-6 space-y-5 bg-[#f7fafc]" role="main" aria-label="Dashboard Overview">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
                    <div>
                        <h1 className="text-2xl font-semibold text-gray-800">Welcome back, {user?.firstName || 'User'}!</h1>
                        <div className="flex items-center gap-4 mt-2 text-sm text-gray-600">
                            <div className="flex items-center gap-2">
                                <MdStore size={16} className="text-emerald-600" />
                                <span>Store: <span className="font-medium text-gray-800">{primaryStore?.name || 'Loading...'}</span></span>
                            </div>
                            <span className="text-gray-400">•</span>
                            <span>Shift: <span className="font-medium text-gray-800">Morning</span></span>
                        </div>
                    </div>
                    <div className="text-right text-sm text-gray-600 hidden sm:block">
                        <p>Last sync: <span className="font-medium text-gray-800">{new Date().toLocaleTimeString()}</span></p>
                        <p className="text-xs text-emerald-600 mt-1">Auto-sync ON</p>
                    </div>
                </div>

                {/* Import In-Progress Banner */}
                <AnimatePresence>
                    {isImporting && (
                        <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="bg-blue-50 border border-blue-100 rounded-2xl p-4 flex items-center gap-4 text-blue-900 mb-2"
                        >
                            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-sm">
                                <FiRefreshCw className="animate-spin text-blue-600" />
                            </div>
                            <div className="flex-1">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-sm font-bold text-blue-900">Data Import In Progress...</h4>
                                    {importSummary && (
                                        <div className="flex gap-4">
                                            {importSummary.suppliers && (
                                                <div className="text-[10px] bg-blue-100/50 px-2 py-0.5 rounded-full text-blue-700 font-bold">
                                                    Suppliers: {importSummary.suppliers.successCount}/{importSummary.suppliers.total}
                                                </div>
                                            )}
                                            {importSummary.inventory && (
                                                <div className="text-[10px] bg-blue-100/50 px-2 py-0.5 rounded-full text-blue-700 font-bold">
                                                    Inventory: {importSummary.inventory.successCount}/{importSummary.inventory.total}
                                                </div>
                                            )}
                                            {importSummary.patients && (
                                                <div className="text-[10px] bg-blue-100/50 px-2 py-0.5 rounded-full text-blue-700 font-bold">
                                                    Patients: {importSummary.patients.successCount}/{importSummary.patients.total}
                                                </div>
                                            )}
                                            {importSummary.sales && (
                                                <div className="text-[10px] bg-blue-100/50 px-2 py-0.5 rounded-full text-blue-700 font-bold">
                                                    Sales: {importSummary.sales.successCount}/{importSummary.sales.total}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                                <p className="text-xs text-blue-700 mt-0.5">
                                    {importProgress?.patients?.status === 'IN_PROGRESS'
                                        ? `Importing patients${importProgress.patients.count ? ` (${importProgress.patients.count} records)` : ''}...`
                                        : importProgress?.sales?.status === 'IN_PROGRESS'
                                            ? 'Importing sales data...'
                                            : importProgress?.inventory?.status === 'IN_PROGRESS'
                                                ? 'Importing inventory...'
                                                : importProgress?.suppliers?.status === 'IN_PROGRESS'
                                                    ? 'Importing suppliers...'
                                                    : 'Processing background imports...'
                                    }
                                </p>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Import Completed Summary Banner */}
                <AnimatePresence>
                    {importCompleted && importSummary && !importDismissed && !isImporting && (
                        <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 mb-2"
                        >
                            <div className="flex items-start justify-between mb-3">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 bg-emerald-100 rounded-xl flex items-center justify-center">
                                        <FiCheck className="w-5 h-5 text-emerald-600" />
                                    </div>
                                    <div>
                                        <h4 className="text-sm font-bold text-emerald-900">Data Import Complete</h4>
                                        <p className="text-xs text-emerald-700 mt-0.5">
                                            Finished in {importDuration ? `${Math.round(importDuration)}s` : 'a moment'}
                                        </p>
                                    </div>
                                </div>
                                <button onClick={dismissImport} className="text-emerald-400 hover:text-emerald-600 transition-colors p-1">
                                    <FiX className="w-4 h-4" />
                                </button>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                {importSummary.suppliers && (
                                    <div className="bg-white rounded-xl p-3 border border-emerald-100">
                                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Suppliers</p>
                                        <p className="text-lg font-black text-gray-900 mt-0.5">{importSummary.suppliers.successCount}<span className="text-xs font-medium text-gray-400">/{importSummary.suppliers.total}</span></p>
                                        {importSummary.suppliers.failCount > 0 && <p className="text-[10px] text-red-500 font-semibold">{importSummary.suppliers.failCount} failed</p>}
                                    </div>
                                )}
                                {importSummary.inventory && (
                                    <div className="bg-white rounded-xl p-3 border border-emerald-100">
                                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Inventory</p>
                                        <p className="text-lg font-black text-gray-900 mt-0.5">{importSummary.inventory.successCount}<span className="text-xs font-medium text-gray-400">/{importSummary.inventory.total}</span></p>
                                        {importSummary.inventory.failCount > 0 && <p className="text-[10px] text-red-500 font-semibold">{importSummary.inventory.failCount} failed</p>}
                                    </div>
                                )}
                                {importSummary.patients && (
                                    <div className="bg-white rounded-xl p-3 border border-emerald-100">
                                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Patients</p>
                                        <p className="text-lg font-black text-gray-900 mt-0.5">{importSummary.patients.successCount}<span className="text-xs font-medium text-gray-400">/{importSummary.patients.total}</span></p>
                                        {importSummary.patients.failCount > 0 && <p className="text-[10px] text-red-500 font-semibold">{importSummary.patients.failCount} failed</p>}
                                    </div>
                                )}
                                {importSummary.sales && (
                                    <div className="bg-white rounded-xl p-3 border border-emerald-100">
                                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Sales</p>
                                        <p className="text-lg font-black text-gray-900 mt-0.5">{importSummary.sales.successCount}<span className="text-xs font-medium text-gray-400">/{importSummary.sales.total}</span></p>
                                        {importSummary.sales.failCount > 0 && <p className="text-[10px] text-red-500 font-semibold">{importSummary.sales.failCount} failed</p>}
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Import Failed Banner */}
                <AnimatePresence>
                    {importFailed && !importDismissed && !isImporting && (
                        <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            className="bg-red-50 border border-red-200 rounded-2xl p-5 mb-2"
                        >
                            <div className="flex items-start justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 bg-red-100 rounded-xl flex items-center justify-center">
                                        <FiAlertTriangle className="w-5 h-5 text-red-600" />
                                    </div>
                                    <div>
                                        <h4 className="text-sm font-bold text-red-900">Import Failed</h4>
                                        <p className="text-xs text-red-700 mt-0.5">{importProgress?.global?.error || 'A critical error occurred while importing your data.'}</p>
                                    </div>
                                </div>
                                <button onClick={dismissImport} className="text-red-400 hover:text-red-600 transition-colors p-1">
                                    <FiX className="w-4 h-4" />
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* KPI Bar */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4" data-tour="metrics-cards">
                    <KPICard
                        icon={<FiDollarSign size={20} />}
                        title="Revenue (Today)"
                        value={formatCurrency(stats.revenue)}
                        microtext={loading ? "Loading..." : `${calculateComparison(stats.revenue, stats.yesterdayRevenue)} vs yesterday`}
                        ctaLabel="View"
                        updated="Just now"
                        onAction={() => router.push('/pos/invoices')}
                        loading={loading}
                    />
                    <KPICard
                        icon={<TbPrescription size={20} />}
                        title="Prescriptions"
                        value={stats.prescriptions.toString()}
                        microtext={loading ? "Loading..." : "Pending review"}
                        ctaLabel="Open Queue"
                        tooltipContent={
                            <div className="space-y-1">
                                <div className="flex justify-between items-center text-emerald-300">
                                    <span>Active (Refills Left):</span>
                                    <span className="font-bold">{stats.prescriptionDetails?.active || 0}</span>
                                </div>
                                <div className="flex justify-between items-center text-amber-300">
                                    <span>Drafts/New:</span>
                                    <span className="font-bold">{stats.prescriptionDetails?.draft || 0}</span>
                                </div>
                            </div>
                        }
                        onAction={() => router.push('/prescriptions/all-prescriptions')}
                        loading={loading}
                    />
                    <KPICard
                        icon={<FiClock size={20} />}
                        title="Ready for Pickup"
                        value={stats.readyForPickup.toString()}
                        microtext={loading ? "Loading..." : "Waiting for patient"}
                        ctaLabel="Notify"
                        onAction={() => router.push('/prescriptions/ready')}
                        loading={loading}
                    />
                    <KPICard
                        icon={<FiAlertTriangle size={20} />}
                        title="Critical Stock"
                        value={stats.criticalStock.toString()}
                        microtext={loading ? "Loading..." : "Items below threshold"}
                        ctaLabel="Order"
                        variant={stats.criticalStock > 0 ? "critical" : "default"}
                        onAction={() => router.push('/inventory?filter=low_stock')}
                        loading={loading}
                    />
                    <KPICard
                        icon={<FiPackage size={20} />}
                        title="Expiring Soon"
                        value={stats.expiringSoon.toString()}
                        microtext={loading ? "Loading..." : "In next 30 days"}
                        ctaLabel="Manage"
                        variant={stats.expiringSoon > 0 ? "critical" : "default"}
                        onAction={() => router.push('/inventory?filter=expiring')}
                        loading={loading}
                    />
                </div>

                {/* Main Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                    <div className="lg:col-span-2">
                        <SalesChart />
                    </div>
                    <div >
                        <AIInsights />
                    </div>
                    <div className="lg:col-span-2">
                        <ActionQueues />
                    </div>
                    <div className="flex flex-col gap-5">
                        <SaltIntelligenceWidget />
                        <QuickActions />
                    </div>
                </div>

                {/* Keyboard hint */}
                <div className="hidden lg:block fixed bottom-6 right-6 bg-[#0f172a] text-white px-3 py-2 rounded-lg text-xs font-semibold" style={{ boxShadow: '0 10px 30px rgba(2,6,23,0.12)' }}>
                    Press <kbd className="px-1.5 py-0.5 bg-white/20 rounded mx-1">Shift</kbd> + <kbd className="px-1.5 py-0.5 bg-white/20 rounded mx-1">?</kbd> for shortcuts
                </div>
            </div>
        </>
    )
}
