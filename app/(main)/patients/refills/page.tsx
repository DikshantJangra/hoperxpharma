"use client";

import { useState, useEffect } from "react";
import { FiClock, FiCheck, FiX, FiPhone, FiCalendar, FiAlertTriangle, FiRefreshCw, FiSearch, FiFilter, FiPackage, FiChevronRight } from "react-icons/fi";
import { MdLocalPharmacy, MdWhatsapp } from "react-icons/md";
import { patientsApi } from "@/lib/api/patients";
import { useAuthStore } from "@/lib/store/auth-store";
import RefillModal from "@/components/patients/RefillModal";
import { toast } from "react-hot-toast";

const RefillCardSkeleton = () => (
    <div className="bg-white border border-[#e2e8f0] rounded-xl p-6 animate-pulse">
        <div className="flex items-start justify-between mb-4">
            <div className="flex-1 space-y-2">
                <div className="h-6 bg-gray-200 rounded w-1/2"></div>
                <div className="h-4 bg-gray-100 rounded w-3/4"></div>
            </div>
            <div className="flex gap-2">
                <div className="h-10 w-24 bg-gray-200 rounded-lg"></div>
            </div>
        </div>
        <div className="h-20 bg-gray-100 rounded-lg mb-4"></div>
        <div className="border-t border-[#e2e8f0] pt-4 flex items-center justify-between">
            <div className="h-4 bg-gray-100 rounded w-1/3"></div>
            <div className="h-8 bg-gray-200 rounded-lg w-1/4"></div>
        </div>
    </div>
)

const StatCardSkeleton = () => (
    <div className="bg-white border border-[#e2e8f0] rounded-xl p-6 animate-pulse">
        <div className="flex items-center justify-between mb-2">
            <div className="h-4 bg-gray-200 rounded w-1/3"></div>
            <div className="w-5 h-5 bg-gray-200 rounded-full"></div>
        </div>
        <div className="h-8 bg-gray-300 rounded w-1/4"></div>
    </div>
)


export default function PatientRefillsPage() {
    const { primaryStore } = useAuthStore();
    const [filter, setFilter] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [refills, setRefills] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [showRefillModal, setShowRefillModal] = useState<any>(null);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (primaryStore?.id) {
                loadRefills();
            }
        }, 300); // Debounce search
        return () => clearTimeout(timer);
    }, [filter, searchQuery, primaryStore?.id]);

    const loadRefills = async () => {
        try {
            setIsLoading(true);
            setError(null);

            console.log("Loading refills for store:", primaryStore?.id, "filter:", filter, "search:", searchQuery);

            const response = await patientsApi.getRefillsDue({
                status: filter === "all" ? undefined : filter,
                search: searchQuery
            });

            console.log("Refills API response:", response);

            // Handle both envelope and direct data structures to be resilient
            if (response && response.success) {
                const data = response.data?.refills || response.data || [];
                setRefills(Array.isArray(data) ? data : []);
            } else if (Array.isArray(response)) {
                // Fallback if API returns raw array
                setRefills(response);
            } else {
                const errorMsg = response?.message || "Invalid response format from server";
                console.error("Refills API error:", errorMsg);
                setError(errorMsg);
            }
        } catch (err: any) {
            console.error("Error loading refills:", err);

            // Handle ApiRequestError structure
            const status = err.statusCode || err.status;
            if (status === 401) {
                setError("Session expired. Please log in again.");
            } else {
                setError(err.message || "Failed to load refills. Please check your connection.");
            }
            setRefills([]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleProcessRefill = (refill: any) => {
        console.log("Processing refill for:", refill);
        // Open RefillModal with full record
        setShowRefillModal(refill);
    };

    const handleSyncRefills = async () => {
        try {
            setIsLoading(true);
            console.log("Starting refill sync...");
            const response = await patientsApi.syncRefills();
            console.log("Sync response:", response);

            if (response && (response.success || response.createdCount !== undefined)) {
                const count = response.data?.createdCount ?? response.createdCount ?? 0;
                toast.success(`Sync complete! Created ${count} records.`);
                await loadRefills();
            } else {
                toast.error(response?.message || "Failed to sync refills");
            }
        } catch (err: any) {
            console.error("Error syncing refills:", err);
            toast.error(err.message || "An error occurred during sync");
        } finally {
            setIsLoading(false);
        }
    };

    const handleWhatsAppReminder = (refill: any) => {
        const patient = refill.patient;
        const message = `Hello ${patient.firstName}, this is a reminder from ${primaryStore?.name || 'your pharmacy'} regarding your refill for prescription ${refill.prescriptionId}. Your medication is due for refill on ${new Date(refill.expectedRefillDate).toLocaleDateString()}. Would you like us to prepare it for you?`;
        const waUrl = `https://wa.me/${patient.phoneNumber.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
        window.open(waUrl, '_blank');
        toast.success("WhatsApp reminder opened");
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case "overdue": return "bg-red-50 text-red-700 border-red-100";
            case "due": return "bg-amber-50 text-amber-700 border-amber-100";
            case "upcoming": return "bg-blue-50 text-blue-700 border-blue-100";
            default: return "bg-emerald-50 text-emerald-700 border-emerald-100";
        }
    };

    const getStatusLabel = (status: string) => {
        switch (status) {
            case "overdue": return "Overdue";
            case "due": return "Due Now";
            case "upcoming": return "Upcoming";
            default: return "Active";
        }
    };

    // We trust the backend search and filtering, no need to double-filter here
    // as it can break medication-based search results
    const filteredRefills = refills;

    const stats = {
        overdue: refills.filter(r => r.status === "overdue").length,
        due: refills.filter(r => r.status === "due").length,
        upcoming: refills.filter(r => r.status === "upcoming").length,
        revenue: refills.reduce((sum, r) => sum + (r.estimatedValue || 0), 0),
        total: refills.length
    };

    return (
        <div className="min-h-screen bg-[#f8fafc] pb-20 font-outfit">
            {/* Header */}
            <div className="bg-white border-b border-[#e2e8f0] p-6 sticky top-0 z-10">
                <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-[#0f172a] mb-2">Prescription Refills</h1>
                        <p className="text-sm text-[#64748b]">Manage recurring prescriptions and auto-refills</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={handleSyncRefills}
                            disabled={isLoading}
                            className="flex items-center gap-2 px-4 py-2 bg-slate-50 text-[#0f172a] hover:bg-slate-100 rounded-xl text-sm font-bold transition-all disabled:opacity-50"
                            title="Sync all active prescriptions"
                        >
                            <FiRefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                            <span className="hidden sm:inline">Sync Data</span>
                        </button>
                        <button
                            onClick={loadRefills}
                            className="p-2 text-[#64748b] hover:text-[#0ea5a3] transition-colors bg-slate-50 rounded-full"
                            title="Refresh list"
                        >
                            <FiRefreshCw className={isLoading ? "animate-spin" : ""} />
                        </button>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-6 py-8">
                {/* Stats Cards */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
                    {isLoading ? (
                        <><StatCardSkeleton /><StatCardSkeleton /><StatCardSkeleton /><StatCardSkeleton /></>
                    ) : (
                        <>
                            <div className="bg-white border border-[#e2e8f0] rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="w-10 h-10 bg-red-50 rounded-xl flex items-center justify-center">
                                        <FiAlertTriangle className="w-5 h-5 text-red-500" />
                                    </div>
                                    <span className="text-[10px] font-bold text-[#64748b] uppercase tracking-wider">Overdue</span>
                                </div>
                                <div className="text-3xl font-black text-red-600">{stats.overdue}</div>
                            </div>

                            <div className="bg-white border border-[#e2e8f0] rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center">
                                        <FiClock className="w-5 h-5 text-amber-500" />
                                    </div>
                                    <span className="text-[10px] font-bold text-[#64748b] uppercase tracking-wider">Due Now</span>
                                </div>
                                <div className="text-3xl font-black text-amber-600">{stats.due}</div>
                            </div>

                            <div className="bg-white border border-[#e2e8f0] rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center">
                                        <FiCalendar className="w-5 h-5 text-blue-500" />
                                    </div>
                                    <span className="text-[10px] font-bold text-[#64748b] uppercase tracking-wider">Upcoming</span>
                                </div>
                                <div className="text-3xl font-black text-blue-600">{stats.upcoming}</div>
                            </div>

                            <div className="bg-[#0f172a] rounded-2xl p-6 shadow-lg shadow-slate-200">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center">
                                        <span className="text-lg font-bold text-[#2dd46c]">₹</span>
                                    </div>
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Est. Revenue</span>
                                </div>
                                <div className="text-2xl font-black text-white">₹{stats.revenue.toLocaleString()}</div>
                            </div>
                        </>
                    )}
                </div>

                {/* Filters & Search */}
                <div className="bg-white border border-[#e2e8f0] rounded-2xl p-6 mb-8 shadow-sm">
                    <div className="flex flex-col lg:flex-row gap-6">
                        <div className="flex-1 relative">
                            <FiSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-[#64748b] w-5 h-5" />
                            <input
                                type="text"
                                placeholder="Search by patient, phone, or specific medicine..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-transparent rounded-xl focus:bg-white focus:ring-2 focus:ring-[#0ea5a3]/50 focus:border-[#0ea5a3] transition-all text-sm outline-none"
                                disabled={isLoading}
                            />
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {[
                                { id: "all", label: "All Refills", icon: FiFilter },
                                { id: "overdue", label: "Overdue", icon: FiAlertTriangle, color: "red" },
                                { id: "due", label: "Due Now", icon: FiClock, color: "amber" },
                                { id: "upcoming", label: "Upcoming", icon: FiCalendar, color: "blue" }
                            ].map((btn) => (
                                <button
                                    key={btn.id}
                                    onClick={() => setFilter(btn.id)}
                                    className={`px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 transition-all ${filter === btn.id
                                        ? "bg-[#0f172a] text-white shadow-lg shadow-slate-200"
                                        : "bg-slate-50 text-[#64748b] hover:bg-slate-100 hover:text-[#0f172a]"
                                        }`}
                                    disabled={isLoading}
                                >
                                    <btn.icon className={filter === btn.id ? "text-white" : ""} size={16} />
                                    {btn.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Refills List */}
                <div className="grid grid-cols-1 gap-6">
                    {error && (
                        <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-sm flex items-center justify-between animate-in slide-in-from-top-4 duration-300">
                            <div className="flex items-center gap-3">
                                <FiAlertTriangle />
                                <span>{error}</span>
                            </div>
                            <button onClick={loadRefills} className="font-bold hover:underline">Retry</button>
                        </div>
                    )}

                    {isLoading ? (
                        <>
                            <RefillCardSkeleton />
                            <RefillCardSkeleton />
                            <RefillCardSkeleton />
                        </>
                    ) : filteredRefills.length > 0 ? (
                        filteredRefills.map((refill) => (
                            <div key={refill.id} className="bg-white border border-[#e2e8f0] rounded-3xl overflow-hidden hover:shadow-xl hover:shadow-slate-200/50 transition-all group flex flex-col md:flex-row">
                                {/* Left Section: Patient Info */}
                                <div className="p-8 md:w-1/3 bg-slate-50/50 border-r border-[#f1f5f9]">
                                    <div className="flex items-center gap-4 mb-6">
                                        <div className="w-14 h-14 bg-white border-2 border-slate-100 rounded-full flex items-center justify-center text-[#0ea5a3] font-black text-xl shadow-sm">
                                            {refill.patient?.firstName?.[0]}{refill.patient?.lastName?.[0]}
                                        </div>
                                        <div>
                                            <h3 className="text-xl font-black text-[#0f172a] group-hover:text-[#0ea5a3] transition-colors leading-none">
                                                {refill.patient?.firstName} {refill.patient?.lastName}
                                            </h3>
                                            <div className="flex items-center gap-2 mt-2 text-sm text-[#64748b]">
                                                <FiPhone size={14} className="text-[#25D366]" />
                                                <span className="font-medium">{refill.patient?.phoneNumber}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-4">
                                        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
                                            <p className="text-[10px] font-bold text-[#94a3b8] uppercase tracking-widest mb-2 flex items-center justify-between">
                                                Patient Adherence
                                                <span className={`px-1.5 py-0.5 rounded-md text-[8px] ${(refill.adherenceRate || 0) > 0.8 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                                                    }`}>
                                                    {Math.round((refill.adherenceRate || 0) * 100)}%
                                                </span>
                                            </p>
                                            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full transition-all duration-1000 ${(refill.adherenceRate || 0) > 0.8 ? 'bg-[#2dd46c]' : (refill.adherenceRate || 0) > 0.5 ? 'bg-amber-400' : 'bg-red-500'
                                                        }`}
                                                    style={{ width: `${Math.round((refill.adherenceRate || 0) * 100)}%` }}
                                                />
                                            </div>
                                        </div>

                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => handleWhatsAppReminder(refill)}
                                                className="flex-1 py-2.5 bg-[#25D366] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#128C7E] shadow-lg shadow-green-100 transition-all hover:scale-[1.02] active:scale-[0.98]"
                                            >
                                                <MdWhatsapp size={18} /> Remind
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* Right Section: Medication & Sales Info */}
                                <div className="p-8 flex-1 flex flex-col justify-between">
                                    <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                                        <div className="flex items-center gap-3">
                                            <span className={`px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-widest ${getStatusColor(refill.status)} border`}>
                                                {getStatusLabel(refill.status)}
                                            </span>
                                            {refill.estimatedValue >= 1000 && (
                                                <span className="px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-widest bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center gap-1">
                                                    <FiCheck size={10} /> High Value
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[10px] font-bold text-[#94a3b8] uppercase tracking-widest mb-1">Estimated Value</p>
                                            <p className="text-xl font-black text-[#0f172a]">₹{refill.estimatedValue?.toLocaleString()}</p>
                                        </div>
                                    </div>

                                    <div className="mb-8">
                                        <p className="text-[10px] font-bold text-[#94a3b8] uppercase tracking-widest mb-3">Medications in cycle</p>
                                        <div className="flex flex-wrap gap-2">
                                            {refill.prescription?.prescriptionItems?.map((item: any) => (
                                                <div key={item.id} className="bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl flex items-center gap-2">
                                                    <FiPackage className="text-[#0ea5a3]/50" size={14} />
                                                    <span className="text-sm font-bold text-[#475569]">{item.drug?.name}</span>
                                                    <span className="text-[10px] bg-white border border-slate-100 px-1.5 py-0.5 rounded-lg text-slate-500">{item.quantityPrescribed} unit</span>
                                                </div>
                                            ))}
                                            {(!refill.prescription?.prescriptionItems || refill.prescription.prescriptionItems.length === 0) && (
                                                <span className="text-xs text-slate-400 italic">No specific medicines listed in adherence record</span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between gap-6 pt-6 border-t border-slate-100">
                                        <div className="flex items-center gap-6">
                                            <div className="flex flex-col">
                                                <span className="text-[10px] font-bold text-[#94a3b8] uppercase tracking-widest mb-1">Expected On</span>
                                                <span className="text-sm font-bold text-[#0f172a] flex items-center gap-2">
                                                    <FiCalendar className="text-blue-500" />
                                                    {new Date(refill.expectedRefillDate).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                                                </span>
                                            </div>
                                            <div className="h-8 w-px bg-slate-100 hidden sm:block" />
                                            <div className="flex flex-col hidden sm:flex">
                                                <span className="text-[10px] font-bold text-[#94a3b8] uppercase tracking-widest mb-1">Refill Cycle</span>
                                                <span className="text-sm font-bold text-slate-600">30 Days</span>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => handleProcessRefill(refill)}
                                            className="px-8 py-3 bg-[#0f172a] text-white rounded-2xl text-sm font-black hover:bg-[#1e293b] shadow-xl shadow-slate-200 transition-all hover:scale-[1.02] active:scale-[0.98] flex items-center gap-3"
                                        >
                                            Process Refill <FiChevronRight />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="bg-white border-2 border-dashed border-[#e2e8f0] rounded-3xl p-20 text-center">
                            <div className="w-24 h-24 bg-slate-50 rounded-3xl flex items-center justify-center mx-auto mb-6 transform rotate-3">
                                <MdLocalPharmacy className="w-12 h-12 text-[#cbd5e1]" />
                            </div>
                            <h3 className="text-2xl font-black text-[#0f172a] mb-3">Your refill list is empty</h3>
                            <p className="text-[#64748b] text-sm max-w-sm mx-auto mb-8 font-medium">We couldn't find any pending refills. This may be because all prescriptions are up to date or no adherence records have been synced yet. Click <strong>Sync All Prescriptions</strong> below to analyze your data.</p>
                            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                                <button
                                    onClick={loadRefills}
                                    className="px-8 py-3 bg-white border-2 border-[#e2e8f0] rounded-2xl text-sm font-black text-[#0f172a] hover:bg-slate-50 transition-all"
                                >
                                    Check for Updates
                                </button>
                                <button
                                    onClick={handleSyncRefills}
                                    disabled={isLoading}
                                    className="px-8 py-3 bg-[#0ea5a3] text-white rounded-2xl text-sm font-black hover:bg-[#0d9391] shadow-lg shadow-teal-100 transition-all flex items-center gap-2 disabled:opacity-50"
                                >
                                    <FiRefreshCw size={16} className={isLoading ? "animate-spin" : ""} /> Sync All Prescriptions
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Refill Modal */}
            {showRefillModal && (
                <RefillModal
                    refillRecord={showRefillModal}
                    onClose={(refreshed) => {
                        setShowRefillModal(null);
                        if (refreshed) loadRefills();
                    }}
                />
            )}
        </div>
    );
}
