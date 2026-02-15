"use client";

import { useEffect, useRef, useState } from "react";
import { useOnboarding } from "@/contexts/OnboardingContext";
import { useRouter } from "next/navigation";
import { FiArrowRight, FiArrowLeft, FiUpload, FiDatabase, FiFileText, FiCheckCircle, FiAlertTriangle, FiX, FiLoader } from "react-icons/fi";
import OnboardingCard from "@/components/onboarding/OnboardingCard";
import { onboardingApi } from "@/lib/api/onboarding";
import toast from "react-hot-toast";

interface ImportResult {
    total: number;
    success: number;
    errors: number;
    fileName: string;
    errorDetails?: { row: number; errors: string[] }[];
    data?: any[];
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
    const { state, setCurrentStep, markStepComplete, updateImports } = useOnboarding();
    const router = useRouter();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [importingType, setImportingType] = useState<string | null>(null);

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
        setTypeStates(prev => ({
            ...prev,
            [type]: { ...initialTypeState }
        }));
    };

    const togglePreview = (type: string) => {
        setTypeStates(prev => ({
            ...prev,
            [type]: { ...prev[type], isPreviewOpen: !prev[type].isPreviewOpen }
        }));
    };

    const REQUIRED_FIELDS: Record<string, string[]> = {
        Inventory: ['Product Name', 'Batch Number', 'Expiry Date', 'MRP', 'Purchase Rate', 'Quantity'],
        Patients: ['Patient Name', 'Phone Number', 'Email'],
        Suppliers: ['Supplier Name', 'Phone Number', 'GSTIN'],
        Sales: ['Invoice Number', 'Date', 'Product Name', 'Quantity', 'Amount']
    };

    const [previewModal, setPreviewModal] = useState<{ isOpen: boolean; type: string | null; data: any[] }>({
        isOpen: false,
        type: null,
        data: []
    });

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

        // Set uploading state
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
                        data: result.validData || []
                    },
                    errorMessage: null,
                    isPreviewOpen: true // Auto-open inline preview on success
                }
            }));

            // Persist to onboarding context so it auto-saves to backend
            const importKey = type.toLowerCase() as 'inventory' | 'patients' | 'suppliers' | 'sales';
            updateImports({
                [importKey]: { uploaded: true, count: result.success || result.total || 0, data: result.validData }
            });

            if (result.success > 0) {
                toast.success(`${result.success} of ${result.total} ${type.toLowerCase()} records imported`);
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
                    {/* General Warning */}
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex gap-3 text-sm text-amber-800">
                        <FiAlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-500" />
                        <p>
                            <span className="font-bold">Important:</span> download the guide for each type. Even though our system is smart, matching column names exactly as listed in the guide ensures the best results.
                        </p>
                    </div>

                    <input
                        type="file"
                        ref={fileInputRef}
                        className="hidden"
                        accept=".csv,.xlsx,.xls"
                        onChange={handleFileChange}
                    />

                    {importItems.map((item) => {
                        const ts = typeStates[item.title];
                        const isUploading = ts.status === 'uploading';
                        const isDone = ts.status === 'done' && ts.result;
                        const isError = ts.status === 'error';

                        return (
                            <div key={item.title} className={`p-5 border rounded-xl transition-all duration-300 group bg-white ${isDone ? 'border-emerald-300 shadow-md shadow-emerald-500/10' :
                                isError ? 'border-red-200 shadow-md shadow-red-500/5' :
                                    'border-gray-200 hover:border-emerald-200 hover:shadow-lg hover:shadow-emerald-500/5'
                                }`}>
                                {/* Header Row */}
                                <div className="flex items-start justify-between mb-4">
                                    <div className="flex items-center gap-3">
                                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center transition-transform duration-300 ${isDone ? 'bg-emerald-100 text-emerald-600' :
                                            isError ? 'bg-red-50 text-red-500' :
                                                'bg-emerald-50 text-emerald-600 group-hover:scale-110'
                                            }`}>
                                            {isDone ? <FiCheckCircle size={20} /> : isError ? <FiAlertTriangle size={20} /> : item.icon}
                                        </div>
                                        <div>
                                            <h3 className="font-semibold text-gray-900">{item.title}</h3>
                                            <p className="text-sm text-gray-500 mt-0.5">{item.description}</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => handleDownloadInstructions(item.title)}
                                        className="px-3 py-1.5 border border-gray-200 text-gray-600 rounded-lg font-medium text-xs hover:bg-gray-50 hover:text-gray-900 transition-colors flex items-center gap-1.5 shrink-0"
                                    >
                                        <FiFileText className="w-3.5 h-3.5" />
                                        Guide
                                    </button>
                                </div>

                                {/* Upload Area / Result Area */}
                                {isDone && ts.result ? (
                                    /* ── Success Result Card ── */
                                    <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4 relative">
                                        <div className="absolute top-3 right-3 flex items-center gap-2">
                                            <button
                                                onClick={() => togglePreview(item.title)}
                                                className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 bg-white border border-emerald-200 rounded px-2 py-1 transition-colors"
                                            >
                                                {ts.isPreviewOpen ? 'Hide Preview' : 'Preview'}
                                            </button>
                                            <button
                                                onClick={() => handleClearResult(item.title)}
                                                className="text-gray-400 hover:text-gray-600 transition-colors bg-white border border-transparent hover:border-gray-200 rounded px-2 py-1"
                                                title="Re-upload"
                                            >
                                                <FiX className="w-4 h-4" />
                                            </button>
                                        </div>
                                        <div className="flex items-center gap-3 mb-3">
                                            <FiCheckCircle className="w-5 h-5 text-emerald-500 shrink-0" />
                                            <div>
                                                <p className="text-sm font-semibold text-emerald-700">Import Complete</p>
                                                <p className="text-xs text-emerald-600/70">{ts.result.fileName}</p>
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-3 gap-3">
                                            <div className="bg-white rounded-lg px-3 py-2 text-center border border-emerald-100">
                                                <p className="text-lg font-bold text-gray-800">{ts.result.total}</p>
                                                <p className="text-[10px] uppercase tracking-wider text-gray-400 font-medium">Total</p>
                                            </div>
                                            <div className="bg-white rounded-lg px-3 py-2 text-center border border-emerald-100">
                                                <p className="text-lg font-bold text-emerald-600">{ts.result.success}</p>
                                                <p className="text-[10px] uppercase tracking-wider text-gray-400 font-medium">Valid</p>
                                            </div>
                                            <div className={`bg-white rounded-lg px-3 py-2 text-center border ${ts.result.errors > 0 ? 'border-amber-200' : 'border-emerald-100'}`}>
                                                <p className={`text-lg font-bold ${ts.result.errors > 0 ? 'text-amber-500' : 'text-gray-400'}`}>{ts.result.errors}</p>
                                                <p className="text-[10px] uppercase tracking-wider text-gray-400 font-medium">Errors</p>
                                            </div>
                                        </div>

                                        {/* Inline Required Fields Preview */}
                                        {ts.isPreviewOpen && ts.result.data && ts.result.data.length > 0 && (
                                            <div className="mt-3 bg-white border border-emerald-100 rounded-lg overflow-hidden animate-in fade-in slide-in-from-top-1 duration-200">
                                                <div className="bg-emerald-50/50 px-3 py-1.5 border-b border-emerald-100 flex justify-between items-center">
                                                    <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wide">
                                                        Required Fields Preview
                                                    </span>
                                                    <button
                                                        onClick={() => openPreview(item.title, ts.result?.data || [])}
                                                        className="text-[10px] font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-emerald-50 transition-colors"
                                                    >
                                                        Full Screen View <FiArrowRight className="w-2.5 h-2.5" />
                                                    </button>
                                                </div>
                                                <div className="overflow-x-auto">
                                                    <table className="w-full text-[11px] text-left">
                                                        <thead className="bg-gray-50 text-gray-500 font-medium">
                                                            <tr>
                                                                {REQUIRED_FIELDS[item.title].map(key => (
                                                                    <th key={key} className="px-3 py-2 truncate border-b border-gray-100 font-semibold">
                                                                        {key}
                                                                    </th>
                                                                ))}
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-gray-50">
                                                            {ts.result.data.slice(0, 3).map((row, idx) => (
                                                                <tr key={idx} className="hover:bg-gray-50/50">
                                                                    {REQUIRED_FIELDS[item.title].map((key, vIdx) => (
                                                                        <td key={vIdx} className="px-3 py-2 text-gray-600 truncate max-w-[120px]">
                                                                            {row[key] !== undefined ? String(row[key]) : <span className="text-gray-300 italic">N/A</span>}
                                                                        </td>
                                                                    ))}
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                                {ts.result.data.length > 3 && (
                                                    <div className="px-3 py-1.5 bg-gray-50/30 border-t border-gray-100 text-center">
                                                        <p className="text-[10px] text-gray-400 italic">
                                                            And {ts.result.data.length - 3} more records...
                                                        </p>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {ts.result.errorDetails && ts.result.errorDetails.length > 0 && (
                                            <details className="mt-3">
                                                <summary className="text-xs text-amber-600 cursor-pointer hover:text-amber-700 font-medium select-none">
                                                    View {ts.result.errors} error{ts.result.errors !== 1 ? 's' : ''}
                                                </summary>
                                                <div className="mt-2 max-h-32 overflow-y-auto space-y-1 bg-amber-50/50 rounded p-2">
                                                    {ts.result.errorDetails.slice(0, 10).map((err, i) => (
                                                        <p key={i} className="text-xs text-gray-500">
                                                            <span className="font-medium text-gray-700">Row {err.row}:</span>{' '}
                                                            {err.errors.join(', ')}
                                                        </p>
                                                    ))}
                                                    {ts.result.errorDetails.length > 10 && (
                                                        <p className="text-xs text-gray-400 italic">...and {ts.result.errorDetails.length - 10} more</p>
                                                    )}
                                                </div>
                                            </details>
                                        )}
                                    </div>
                                ) : isError ? (
                                    /* ── Error Card ── */
                                    <div className="bg-red-50/60 border border-red-200 rounded-xl p-4 relative">
                                        <button
                                            onClick={() => handleClearResult(item.title)}
                                            className="absolute top-3 right-3 text-gray-400 hover:text-gray-600 transition-colors"
                                            title="Retry"
                                        >
                                            <FiX className="w-4 h-4" />
                                        </button>
                                        <div className="flex items-center gap-3">
                                            <FiAlertTriangle className="w-5 h-5 text-red-500 shrink-0" />
                                            <div>
                                                <p className="text-sm font-semibold text-red-700">Import Failed</p>
                                                <p className="text-xs text-red-500 mt-0.5">{ts.errorMessage}</p>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => { handleClearResult(item.title); handleUploadClick(item.title); }}
                                            className="mt-3 text-xs text-red-600 hover:text-red-700 font-medium underline underline-offset-2"
                                        >
                                            Try again
                                        </button>
                                    </div>
                                ) : isUploading ? (
                                    /* ── Uploading State ── */
                                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-8 flex flex-col items-center justify-center animate-pulse">
                                        <FiLoader className="w-8 h-8 text-emerald-500 animate-spin mb-3" />
                                        <p className="text-sm font-medium text-gray-600">Processing file...</p>
                                        <p className="text-xs text-gray-400 mt-1">This may take a moment</p>
                                    </div>
                                ) : (
                                    /* ── Idle State (Upload prompt) ── */
                                    <div
                                        onClick={() => handleUploadClick(item.title)}
                                        className="mt-2 border border-dashed border-gray-200 rounded-lg p-6 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-gray-50 hover:border-emerald-200 hover:text-emerald-600 transition-all group-hover:border-emerald-200/50"
                                    >
                                        <div className="w-10 h-10 bg-gray-50 rounded-full flex items-center justify-center mb-2 group-hover:bg-white text-gray-400 group-hover:text-emerald-500 transition-colors">
                                            <FiUpload size={18} />
                                        </div>
                                        <p className="text-sm font-medium text-gray-600 group-hover:text-emerald-700">Click to upload {item.title}</p>
                                        <p className="text-xs text-gray-400 mt-1 group-hover:text-emerald-600/70">Support: .csv, .xlsx</p>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>

                <div className="flex justify-between items-center pt-6 mt-6 border-t border-gray-100">
                    <button
                        onClick={handleBack}
                        className="px-6 py-2.5 text-gray-600 hover:text-gray-900 font-medium flex items-center gap-2 hover:bg-gray-50 rounded-lg transition-colors"
                    >
                        <FiArrowLeft className="w-4 h-4" /> Back
                    </button>
                    <button
                        onClick={handleNext}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-8 py-2.5 rounded-lg font-semibold shadow-lg shadow-emerald-600/20 hover:shadow-emerald-600/30 transition-all flex items-center gap-2"
                    >
                        Review & Launch <FiArrowRight className="w-4 h-4" />
                    </button>
                </div>
            </OnboardingCard>

            {/* Data Preview Modal */}
            {previewModal.isOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl h-[80vh] flex flex-col animate-in zoom-in-95 duration-200">
                        {/* Modal Header */}
                        <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 rounded-t-xl">
                            <div>
                                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
                                        <FiDatabase size={16} />
                                    </div>
                                    Data Preview: {previewModal.type}
                                </h3>
                                <p className="text-xs text-gray-500 mt-1 ml-10">
                                    Displaying first {Math.min(previewModal.data.length, 50)} records found in your file.
                                </p>
                            </div>
                            <button
                                onClick={closePreview}
                                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                            >
                                <FiX size={20} />
                            </button>
                        </div>

                        {/* Scrollable Table Area */}
                        <div className="flex-1 overflow-auto bg-white p-0 relative">
                            {previewModal.data && previewModal.data.length > 0 ? (
                                <table className="w-full text-sm text-left border-collapse">
                                    <thead className="bg-gray-50 sticky top-0 z-10 shadow-sm">
                                        <tr>
                                            <th className="px-4 py-3 border-b border-gray-200 bg-gray-50 w-12 text-center text-gray-400 font-medium">#</th>
                                            {Object.keys(previewModal.data[0]).map((key) => (
                                                <th key={key} className="px-4 py-3 border-b border-gray-200 font-semibold text-gray-700 whitespace-nowrap min-w-[150px]">
                                                    {key}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {previewModal.data.slice(0, 50).map((row, idx) => (
                                            <tr key={idx} className="hover:bg-emerald-50/30 transition-colors group">
                                                <td className="px-4 py-3 text-gray-400 text-xs text-center border-r border-gray-50 bg-gray-50/30 group-hover:bg-emerald-50/30">
                                                    {idx + 1}
                                                </td>
                                                {Object.values(row).map((val: any, vIdx) => (
                                                    <td key={vIdx} className="px-4 py-3 text-gray-600 whitespace-nowrap max-w-[300px] truncate border-r border-transparent">
                                                        {typeof val === 'object' ? JSON.stringify(val) : String(val)}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            ) : (
                                <div className="flex flex-col items-center justify-center h-full text-gray-400">
                                    <FiDatabase size={48} className="mb-4 opacity-20" />
                                    <p>No valid data found to preview.</p>
                                </div>
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/50 rounded-b-xl flex justify-end">
                            <button
                                onClick={closePreview}
                                className="px-5 py-2 bg-white border border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors shadow-sm"
                            >
                                Close Preview
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
