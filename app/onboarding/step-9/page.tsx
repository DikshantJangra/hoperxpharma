"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useOnboarding } from "@/contexts/OnboardingContext";
import { useRouter } from "next/navigation";
import { FiArrowRight, FiArrowLeft, FiUpload, FiDatabase, FiFileText, FiCheckCircle, FiAlertTriangle, FiX, FiLoader, FiMaximize2 } from "react-icons/fi";
import OnboardingCard from "@/components/onboarding/OnboardingCard";
import { onboardingApi } from "@/lib/api/onboarding";
import { toast } from "sonner";

interface ImportResult {
    total: number;
    success: number;
    errors: number;
    fileName: string;
    errorDetails?: { row: number; errors: string[] }[];
    data?: any[];
    rows?: any[]; // All rows with status
}

type ImportStatus = 'idle' | 'uploading' | 'done' | 'error';

interface TypeState {
    status: ImportStatus;
    result: ImportResult | null;
    errorMessage: string | null;
    isPreviewOpen?: boolean;
}

const initialTypeState: TypeState = { status: 'idle', result: null, errorMessage: null, isPreviewOpen: false };

export default function Step9Page() {
    const { state, setCurrentStep, markStepComplete, updateImports, setModalOpen } = useOnboarding();
    const router = useRouter();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [importingType, setImportingType] = useState<string | null>(null);

    // Correction Modal State
    const [correctionModal, setCorrectionModal] = useState<{
        isOpen: boolean;
        type: string | null;
        rows: any[];
    }>({ isOpen: false, type: null, rows: [] });

    // Restore typeStates from persisted onboarding imports
    const buildTypeState = (key: 'inventory' | 'patients' | 'suppliers' | 'sales', label: string): TypeState => {
        const imp = state.data.imports?.[key];
        if (imp?.uploaded && imp.count > 0) {
            return {
                status: 'done',
                result: {
                    total: imp.count,
                    success: imp.count,
                    errors: 0,
                    fileName: `${label} (restored)`,
                    data: imp.data
                },
                errorMessage: null,
                isPreviewOpen: false
            };
        }
        return { ...initialTypeState };
    };

    const [typeStates, setTypeStates] = useState<Record<string, TypeState>>({
        Inventory: buildTypeState('inventory', 'Inventory'),
        Patients: buildTypeState('patients', 'Patients'),
        Suppliers: buildTypeState('suppliers', 'Suppliers'),
        Sales: buildTypeState('sales', 'Sales'),
    });

    // Re-sync when onboarding state loads from API
    const [hasRestoredFromApi, setHasRestoredFromApi] = useState(false);
    useEffect(() => {
        if (hasRestoredFromApi) return;
        const imp = state.data.imports;
        if (!imp) return;
        const anyUploaded = imp.inventory?.uploaded || imp.patients?.uploaded || imp.suppliers?.uploaded || imp.sales?.uploaded;
        if (anyUploaded) {
            setTypeStates({
                Inventory: buildTypeState('inventory', 'Inventory'),
                Patients: buildTypeState('patients', 'Patients'),
                Suppliers: buildTypeState('suppliers', 'Suppliers'),
                Sales: buildTypeState('sales', 'Sales'),
            });
            setHasRestoredFromApi(true);
        }
    }, [state.data.imports]);

    useEffect(() => {
        setCurrentStep(9);
    }, [setCurrentStep]);

    const handleNext = () => {
        markStepComplete(9);
        router.push("/onboarding/step-10");
    };

    const handleBack = () => {
        router.push("/onboarding/step-8");
    };

    const handleDownloadInstructions = async (type: string) => {
        try {
            const blob = await onboardingApi.getImportInstructions(type.toUpperCase());
            const url = window.URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `${type.toLowerCase()}_import_guide.pdf`);
            document.body.appendChild(link);
            link.click();
            link.parentNode?.removeChild(link);
            toast.success(`${type} import guide downloaded`);
        } catch (error) {
            console.error('Guide download error:', error);
            toast.error('Failed to download guide');
        }
    };

    const handleUploadClick = (type: string) => {
        setImportingType(type);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
            fileInputRef.current.click();
        }
    };

    const handleClearResult = (type: string) => {
        // Reset local UI state
        setTypeStates(prev => ({
            ...prev,
            [type]: { ...initialTypeState }
        }));
        // Also clear from onboarding context so it's not submitted on completion
        const importKey = type.toLowerCase() as 'inventory' | 'patients' | 'suppliers' | 'sales';
        updateImports({
            [importKey]: { uploaded: false, count: 0, data: [] }
        });
    };

    const togglePreview = (type: string) => {
        setTypeStates(prev => ({
            ...prev,
            [type]: { ...prev[type], isPreviewOpen: !prev[type].isPreviewOpen }
        }));
    };

    const REQUIRED_FIELDS: Record<string, string[]> = {
        Inventory: ['Product Name', 'Batch Number', 'Expiry Date', 'MRP', 'Purchase Rate', 'Quantity'],
        Patients: ['Patient Name', 'Phone Number'],
        Suppliers: ['Supplier Name', 'Phone Number'],
        Sales: ['Invoice Number', 'Date', 'Patient Name', 'Product Name', 'Quantity', 'Amount']
    };

    const [previewModal, setPreviewModal] = useState<{ isOpen: boolean; type: string | null; data: any[] }>({
        isOpen: false,
        type: null,
        data: []
    });

    // Handle global blur effect for layout (but NOT for preview modal as per user request to keep navbar visible)
    useEffect(() => {
        setModalOpen(correctionModal.isOpen);
        return () => setModalOpen(false); // Cleanup on unmount
    }, [correctionModal.isOpen, setModalOpen]);

    const openPreview = (type: string, data: any[]) => {
        setPreviewModal({ isOpen: true, type, data });
    };

    const closePreview = () => {
        setPreviewModal({ ...previewModal, isOpen: false });
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !importingType) return;

        const type = importingType;
        const typeKey = type.toUpperCase();

        setTypeStates(prev => ({
            ...prev,
            [type]: { status: 'uploading', result: null, errorMessage: null, isPreviewOpen: false }
        }));

        try {
            const response = await onboardingApi.importData(typeKey, file);
            const result = response.data || response;

            setTypeStates(prev => ({
                ...prev,
                [type]: {
                    status: 'done',
                    result: {
                        total: result.total || 0,
                        success: result.success || 0,
                        errors: result.errors || 0,
                        fileName: file.name,
                        errorDetails: result.errorDetails || [],
                        data: result.validData || [],
                        rows: result.rows || []
                    },
                    errorMessage: null,
                    isPreviewOpen: result.errors === 0
                }
            }));

            // Persist to onboarding context ONLY if there are 0 errors
            // If there are errors, we wait for user to fix or acknowledge
            if (result.errors === 0) {
                const importKey = type.toLowerCase() as 'inventory' | 'patients' | 'suppliers' | 'sales';
                updateImports({
                    [importKey]: { uploaded: true, count: result.success || result.total || 0, data: result.validData }
                });
                toast.success(`${result.success} records imported successfully`);
            } else {
                toast.error(`${result.errors} records need correction before import`);
            }
        } catch (error: any) {
            console.error('Import error:', error);
            setTypeStates(prev => ({
                ...prev,
                [type]: {
                    status: 'error',
                    result: null,
                    errorMessage: error.message || `Failed to import ${type}`,
                    isPreviewOpen: false
                }
            }));
            toast.error(error.message || `Failed to import ${type}`);
        } finally {
            setImportingType(null);
        }
    };

    const openCorrectionModal = (type: string) => {
        const ts = typeStates[type];
        if (ts.result?.rows) {
            setCorrectionModal({
                isOpen: true,
                type,
                rows: ts.result.rows
            });
        }
    };

    const closeCorrectionModal = () => {
        setCorrectionModal({ isOpen: false, type: null, rows: [] });
    };

    const handleCorrectionSave = () => {
        const { type, rows } = correctionModal;
        if (!type || !rows) return;

        // Process fixed rows
        const validRows = rows.filter(r => r.success).map(r => r.data);
        const errorCount = rows.filter(r => !r.success).length;

        if (errorCount > 0) {
            toast.error(`Still have ${errorCount} errors to fix`);
            return;
        }

        // Transform if necessary (backend already does this usually, but keep consistent)
        // Here we just update the state
        const importKey = type.toLowerCase() as 'inventory' | 'patients' | 'suppliers' | 'sales';

        setTypeStates(prev => ({
            ...prev,
            [type]: {
                ...prev[type],
                result: {
                    ...prev[type].result!,
                    success: validRows.length,
                    errors: 0,
                    data: validRows,
                    errorDetails: []
                }
            }
        }));

        updateImports({
            [importKey]: { uploaded: true, count: validRows.length, data: validRows }
        });

        toast.success(`Corrected data saved for ${type}`);
        closeCorrectionModal();
    };

    const importItems = [
        { title: "Inventory", description: "Import your product catalog & stock", icon: <FiFileText size={20} /> },
        { title: "Patients", description: "Import patient records", icon: <FiFileText size={20} /> },
        { title: "Suppliers", description: "Import supplier information", icon: <FiFileText size={20} /> },
        { title: "Sales", description: "Import past transactions", icon: <FiFileText size={20} /> }
    ];

    return (
        <>
            <OnboardingCard
                title="Data Import"
                description="Import your existing data (optional — you can do this later)"
                icon={<FiDatabase size={28} />}
            >
                <div className="space-y-4">
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex gap-3 text-sm text-amber-800">
                        <FiAlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-500" />
                        <p>
                            <span className="font-bold">Important:</span> Quality data ensures a smooth launch. Our smart checker will highlight any rows that need attention.
                        </p>
                    </div>

                    <input type="file" ref={fileInputRef} className="hidden" accept=".csv,.xlsx,.xls" onChange={handleFileChange} />

                    {importItems.map((item) => {
                        const ts = typeStates[item.title];
                        const isUploading = ts.status === 'uploading';
                        const isDone = ts.status === 'done' && ts.result;
                        const isError = ts.status === 'error';
                        const hasErrors = isDone && ts.result && ts.result.errors > 0;

                        return (
                            <div key={item.title} className={`p-5 border rounded-xl transition-all duration-300 group bg-white ${isDone ? (hasErrors ? 'border-amber-300 bg-amber-50/10' : 'border-emerald-300 bg-emerald-50/5') :
                                isError ? 'border-red-200 bg-red-50/5' :
                                    'border-gray-200 hover:border-emerald-200 hover:shadow-lg'
                                }`}>
                                <div className="flex items-start justify-between mb-4">
                                    <div className="flex items-center gap-3">
                                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center transition-transform duration-300 ${isDone ? (hasErrors ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600') :
                                            isError ? 'bg-red-50 text-red-500' : 'bg-emerald-50 text-emerald-600 group-hover:scale-110'
                                            }`}>
                                            {isDone ? (hasErrors ? <FiAlertTriangle size={20} /> : <FiCheckCircle size={20} />) : isError ? <FiAlertTriangle size={20} /> : item.icon}
                                        </div>
                                        <div>
                                            <h3 className="font-semibold text-gray-900">{item.title}</h3>
                                            <p className="text-sm text-gray-500 mt-0.5">{item.description}</p>
                                        </div>
                                    </div>
                                    <button onClick={() => handleDownloadInstructions(item.title)} className="px-3 py-1.5 border border-gray-200 text-gray-600 rounded-lg font-medium text-xs hover:bg-gray-50 flex items-center gap-1.5 shrink-0 transition-colors">
                                        <FiFileText className="w-3.5 h-3.5" /> Guide
                                    </button>
                                </div>

                                {isDone && ts.result ? (
                                    <div className={`rounded-xl p-4 relative ${hasErrors ? 'bg-amber-50/60 border border-amber-200' : 'bg-emerald-50/60 border border-emerald-200'}`}>
                                        <div className="absolute top-3 right-3 flex items-center gap-2">
                                            {hasErrors ? (
                                                <button onClick={() => openCorrectionModal(item.title)} className="text-xs font-bold text-amber-700 bg-white border border-amber-200 rounded-lg px-4 py-2 hover:bg-amber-50 transition-all shadow-sm flex items-center gap-2">
                                                    Action Required: Fix Errors <FiArrowRight size={14} />
                                                </button>
                                            ) : (
                                                <div className="flex gap-2">
                                                    <button onClick={() => togglePreview(item.title)} className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 bg-white border border-emerald-200 rounded px-2 py-1 transition-colors">
                                                        {ts.isPreviewOpen ? 'Hide' : 'Preview'}
                                                    </button>
                                                    <button onClick={() => openPreview(item.title, ts.result?.data || [])} className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 bg-white border border-emerald-200 rounded px-2 py-1 transition-colors flex items-center gap-1">
                                                        <FiMaximize2 size={12} /> View Full
                                                    </button>
                                                </div>
                                            )}
                                            <button onClick={() => handleClearResult(item.title)} className="text-gray-400 hover:text-gray-600 transition-colors bg-white border border-transparent hover:border-gray-200 rounded px-2 py-1">
                                                <FiX className="w-4 h-4" />
                                            </button>
                                        </div>

                                        <div className="flex items-center gap-3 mb-4">
                                            {hasErrors ? <FiAlertTriangle className="w-5 h-5 text-amber-500" /> : <FiCheckCircle className="w-5 h-5 text-emerald-500" />}
                                            <div>
                                                <p className={`text-sm font-bold ${hasErrors ? 'text-amber-800' : 'text-emerald-800'}`}>{hasErrors ? 'Validation Issues Found' : 'Import Ready'}</p>
                                                <p className="text-xs opacity-70">{ts.result.fileName}</p>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-3 gap-3">
                                            <div className="bg-white/80 rounded-lg px-3 py-2 text-center border border-black/5">
                                                <p className="text-lg font-bold text-gray-800">{ts.result.total}</p>
                                                <p className="text-[10px] uppercase tracking-wider text-gray-400 font-medium">Total</p>
                                            </div>
                                            <div className="bg-white/80 rounded-lg px-3 py-2 text-center border border-black/5">
                                                <p className="text-lg font-bold text-emerald-600">{ts.result.success}</p>
                                                <p className="text-[10px] uppercase tracking-wider text-gray-400 font-medium">Valid</p>
                                            </div>
                                            <div className="bg-white/80 rounded-lg px-3 py-2 text-center border border-black/5">
                                                <p className={`text-lg font-bold ${ts.result.errors > 0 ? 'text-red-500' : 'text-gray-400'}`}>{ts.result.errors}</p>
                                                <p className="text-[10px] uppercase tracking-wider text-gray-400 font-medium">Bad Rows</p>
                                            </div>
                                        </div>

                                        {ts.isPreviewOpen && ts.result.data && ts.result.data.length > 0 && (
                                            <div className="mt-3 bg-white border border-emerald-100 rounded-lg overflow-hidden animate-in fade-in slide-in-from-top-1">
                                                <div className="overflow-x-auto">
                                                    <table className="w-full text-[11px] text-left">
                                                        <thead className="bg-gray-50 text-gray-500">
                                                            <tr>
                                                                {REQUIRED_FIELDS[item.title].map(key => <th key={key} className="px-3 py-2 border-b border-gray-100 font-semibold">{key}</th>)}
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-gray-50">
                                                            {ts.result.data.slice(0, 3).map((row, idx) => (
                                                                <tr key={idx}>
                                                                    {REQUIRED_FIELDS[item.title].map((key, vIdx) => (
                                                                        <td key={vIdx} className="px-3 py-2 text-gray-600 truncate max-w-[120px]">
                                                                            {row[key] !== undefined ? String(row[key]) : <span className="text-gray-300 italic">—</span>}
                                                                        </td>
                                                                    ))}
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ) : isError ? (
                                    <div className="bg-red-50/60 border border-red-200 rounded-xl p-4 relative">
                                        <button onClick={() => handleClearResult(item.title)} className="absolute top-3 right-3 text-gray-400 hover:text-gray-600"><FiX size={16} /></button>
                                        <div className="flex items-center gap-3">
                                            <FiAlertTriangle className="w-5 h-5 text-red-500" />
                                            <div>
                                                <p className="text-sm font-semibold text-red-700">Import Failed</p>
                                                <p className="text-xs text-red-500 mt-0.5">{ts.errorMessage}</p>
                                            </div>
                                        </div>
                                    </div>
                                ) : isUploading ? (
                                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-10 flex flex-col items-center justify-center animate-pulse">
                                        <FiLoader className="w-8 h-8 text-emerald-500 animate-spin mb-3" />
                                        <p className="text-sm font-medium text-gray-600">Checking data quality...</p>
                                    </div>
                                ) : (
                                    <div onClick={() => handleUploadClick(item.title)} className="mt-2 border border-dashed border-gray-200 rounded-lg p-8 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-emerald-50/30 hover:border-emerald-200 transition-all group">
                                        <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-white text-gray-400 group-hover:text-emerald-500 transition-colors">
                                            <FiUpload size={20} />
                                        </div>
                                        <p className="text-sm font-medium text-gray-600 group-hover:text-emerald-700">Click to upload {item.title}</p>
                                        <p className="text-xs text-gray-400 mt-1">.csv or .xlsx accepted</p>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>

                <div className="flex justify-between items-center pt-6 mt-6 border-t border-gray-100">
                    <button onClick={handleBack} className="px-6 py-2.5 text-gray-600 hover:text-gray-900 font-medium flex items-center gap-2 hover:bg-gray-50 rounded-lg transition-colors">
                        <FiArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button onClick={handleNext} className="bg-emerald-600 hover:bg-emerald-700 text-white px-8 py-2.5 rounded-lg font-semibold shadow-lg transition-all flex items-center gap-2">
                        Review & Launch <FiArrowRight className="w-4 h-4" />
                    </button>
                </div>
            </OnboardingCard>

            {/* Correction Modal */}
            {correctionModal.isOpen && (
                <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-in fade-in duration-300">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl h-[85vh] flex flex-col animate-in zoom-in-95 duration-200 border border-white/20">
                        <div className="px-8 py-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 rounded-t-2xl">
                            <div>
                                <h3 className="text-xl font-bold text-gray-900 flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
                                        <FiAlertTriangle size={20} />
                                    </div>
                                    Data Correction: {correctionModal.type}
                                </h3>
                                <p className="text-sm text-gray-500 mt-1 ml-13">
                                    Correct the highlighted errors below or re-upload a fixed file.
                                </p>
                            </div>
                            <button onClick={closeCorrectionModal} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-colors">
                                <FiX size={24} />
                            </button>
                        </div>

                        <div className="flex-1 overflow-auto bg-white">
                            <table className="w-full text-sm text-left border-collapse">
                                <thead className="bg-gray-50 sticky top-0 z-10 shadow-sm">
                                    <tr>
                                        <th className="px-4 py-4 border-b border-gray-200 bg-gray-50 w-16 text-center text-gray-400 font-bold uppercase text-[10px] tracking-wider">Row</th>
                                        <th className="px-4 py-4 border-b border-gray-200 bg-gray-50 w-64 font-bold text-gray-700 uppercase text-[10px] tracking-wider">Validation Errors</th>
                                        {REQUIRED_FIELDS[correctionModal.type!].map((key) => (
                                            <th key={key} className="px-4 py-4 border-b border-gray-200 font-bold text-gray-700 uppercase text-[10px] tracking-wider min-w-[200px]">
                                                {key}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {correctionModal.rows.map((row, idx) => (
                                        <tr key={idx} className={row.success ? 'bg-white' : 'bg-red-50/30'}>
                                            <td className="px-4 py-4 text-gray-400 text-xs text-center border-r border-gray-50 bg-gray-50/10 font-mono">
                                                {row.rowIndex}
                                            </td>
                                            <td className="px-4 py-4 border-r border-gray-50">
                                                {row.success ? (
                                                    <span className="text-emerald-500 flex items-center gap-1.5 text-xs font-bold">
                                                        <FiCheckCircle size={14} /> Ready
                                                    </span>
                                                ) : (
                                                    <div className="space-y-1">
                                                        {row.errors.map((err: string, eIdx: number) => (
                                                            <div key={eIdx} className="text-[11px] text-red-600 font-medium flex items-start gap-1">
                                                                <span className="mt-1 w-1 h-1 bg-red-500 rounded-full shrink-0"></span>
                                                                {err}
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </td>
                                            {REQUIRED_FIELDS[correctionModal.type!].map((key) => {
                                                const value = row.original[Object.keys(row.original).find(k => k.toLowerCase().replace(/[^a-z0-9]/g, '') === key.toLowerCase().replace(/[^a-z0-9]/g, '')) || key];
                                                return (
                                                    <td key={key} className="px-4 py-4 whitespace-nowrap border-r border-transparent">
                                                        <div className={`px-3 py-2 rounded-lg border text-sm transition-all ${row.success ? 'border-gray-100 bg-gray-50/30' : 'border-red-200 bg-white ring-1 ring-red-100'}`}>
                                                            {value || <span className="text-gray-300 italic">Empty</span>}
                                                        </div>
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="px-8 py-5 border-t border-gray-100 bg-gray-50/80 rounded-b-2xl flex justify-between items-center">
                            <div className="text-sm text-gray-500">
                                <span className="font-bold text-red-500">{correctionModal.rows.filter(r => !r.success).length} rows</span> still need attention.
                            </div>
                            <div className="flex gap-4">
                                <button
                                    onClick={() => handleUploadClick(correctionModal.type!)}
                                    className="px-6 py-2.5 bg-white border border-gray-300 text-gray-700 font-bold rounded-xl hover:bg-gray-50 transition-all flex items-center gap-2"
                                >
                                    <FiUpload size={18} /> Re-upload Fixed File
                                </button>
                                <button
                                    onClick={handleCorrectionSave}
                                    disabled={correctionModal.rows.some(r => !r.success)}
                                    className="px-8 py-2.5 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 transition-all shadow-lg disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                                >
                                    Proceed with Valid Data <FiArrowRight size={18} />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Existing Preview Modal */}
            {previewModal.isOpen && (typeof document !== 'undefined') &&
                // Use Portal to escape any stacking contexts in the parent layout
                (createPortal(
                    <div className="fixed inset-x-0 bottom-0 top-16 z-[9999] bg-white flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-300 shadow-2xl">
                        <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 shadow-sm z-10 shrink-0">
                            <div>
                                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center"><FiDatabase size={16} /></div>
                                    Data Preview: {previewModal.type}
                                </h3>
                                <p className="text-xs text-gray-500 mt-1 ml-10">Displaying all {previewModal.data.length} records found in file.</p>
                            </div>
                            <button onClick={closePreview} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"><FiX size={24} /></button>
                        </div>
                        <div className="flex-1 overflow-auto bg-white p-0 relative">
                            {previewModal.data && previewModal.data.length > 0 ? (
                                <table className="w-full text-sm text-left border-collapse">
                                    <thead className="bg-gray-50 sticky top-0 z-10 shadow-sm">
                                        <tr>
                                            <th className="px-4 py-3 border-b border-gray-200 bg-gray-50 w-12 text-center text-gray-400 font-medium">#</th>
                                            {Object.keys(previewModal.data[0]).map((key) => <th key={key} className="px-4 py-3 border-b border-gray-200 font-semibold text-gray-700 whitespace-nowrap min-w-[150px] capitalize">{key.replace(/([A-Z])/g, ' $1').trim()}</th>)}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {previewModal.data.map((row, idx) => (
                                            <tr key={idx} className="hover:bg-emerald-50/30 transition-colors group">
                                                <td className="px-4 py-3 text-gray-400 text-xs text-center border-r border-gray-50 bg-gray-50/30 group-hover:bg-emerald-50/30">{idx + 1}</td>
                                                {Object.keys(previewModal.data[0]).map((key) => (
                                                    <td key={key} className="px-4 py-3 text-gray-600 whitespace-nowrap max-w-[300px] truncate border-r border-transparent">
                                                        {row[key] !== undefined && row[key] !== null ? String(row[key]) : <span className="text-gray-300 italic">—</span>}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            ) : (
                                <div className="flex flex-col items-center justify-center h-full text-gray-400"><FiDatabase size={48} className="mb-4 opacity-20" /><p>No valid data found to preview.</p></div>
                            )}
                        </div>
                        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/50 flex justify-between items-center z-10 shrink-0 mb-safe">
                            <div className="text-xs text-gray-400">
                                Showing {previewModal.data.length} rows
                            </div>
                            <button onClick={closePreview} className="px-6 py-2.5 bg-emerald-600 text-white font-semibold rounded-xl hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-500/20 active:translate-y-0.5">Close Preview</button>
                        </div>
                    </div>,
                    document.body
                ))
            }
        </>
    );
}
