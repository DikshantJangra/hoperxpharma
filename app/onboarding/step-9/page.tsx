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
}

type ImportStatus = 'idle' | 'uploading' | 'done' | 'error';

interface TypeState {
    status: ImportStatus;
    result: ImportResult | null;
    errorMessage: string | null;
}

const initialTypeState: TypeState = { status: 'idle', result: null, errorMessage: null };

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
                result: { total: imp.count, success: imp.count, errors: 0, fileName: `${label} (restored)` },
                errorMessage: null,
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

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !importingType) return;

        const type = importingType;
        const typeKey = type.toUpperCase();

        // Set uploading state
        setTypeStates(prev => ({
            ...prev,
            [type]: { status: 'uploading', result: null, errorMessage: null }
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
                    },
                    errorMessage: null,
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
        <OnboardingCard
            title="Data Import"
            description="Import your existing data (optional — you can do this later)"
            icon={<FiDatabase size={28} />}
        >
            <div className="space-y-4">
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
                                    <button
                                        onClick={() => handleClearResult(item.title)}
                                        className="absolute top-3 right-3 text-gray-400 hover:text-gray-600 transition-colors"
                                        title="Re-upload"
                                    >
                                        <FiX className="w-4 h-4" />
                                    </button>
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
                                    {ts.result.errorDetails && ts.result.errorDetails.length > 0 && (
                                        <details className="mt-3">
                                            <summary className="text-xs text-amber-600 cursor-pointer hover:text-amber-700 font-medium">
                                                View {ts.result.errors} error{ts.result.errors !== 1 ? 's' : ''}
                                            </summary>
                                            <div className="mt-2 max-h-32 overflow-y-auto space-y-1">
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
                                /* ── Loading State ── */
                                <div className="border-2 border-dashed border-emerald-300 rounded-xl p-6 text-center bg-emerald-50/30">
                                    <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-500 mx-auto mb-2 flex items-center justify-center animate-pulse">
                                        <FiLoader className="w-5 h-5 animate-spin" />
                                    </div>
                                    <p className="text-sm font-medium text-emerald-600">Analyzing your file...</p>
                                    <p className="text-xs text-emerald-400 mt-1">This may take a moment</p>
                                </div>
                            ) : (
                                /* ── Default Upload Zone ── */
                                <div
                                    onClick={() => handleUploadClick(item.title)}
                                    className="border-2 border-dashed border-gray-200 rounded-xl p-6 text-center hover:border-emerald-400 hover:bg-emerald-50/10 transition-all cursor-pointer group/upload"
                                >
                                    <div className="w-10 h-10 rounded-full bg-gray-50 text-gray-400 mx-auto mb-2 flex items-center justify-center group-hover/upload:bg-emerald-100 group-hover/upload:text-emerald-500 transition-colors">
                                        <FiUpload className="w-5 h-5" />
                                    </div>
                                    <p className="text-sm font-medium text-gray-600 group-hover/upload:text-emerald-600 transition-colors">Click to upload CSV or Excel file</p>
                                    <p className="text-xs text-gray-400 mt-1">Supports .csv, .xlsx, .xls</p>
                                </div>
                            )}
                        </div>
                    );
                })}

                <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 mt-4">
                    <p className="text-sm text-amber-700 leading-relaxed">
                        <span className="font-semibold">Tip:</span> Download the guide first to see the required format. You can also import data anytime from the Settings menu.
                    </p>
                </div>

                {/* Navigation */}
                <div className="pt-4 flex justify-between items-center">
                    <button
                        onClick={handleBack}
                        className="px-6 py-2.5 text-gray-500 font-medium hover:text-gray-700 hover:bg-gray-50 rounded-lg transition-colors flex items-center gap-2"
                    >
                        <FiArrowLeft className="w-4 h-4" />
                        Back
                    </button>
                    <button
                        onClick={handleNext}
                        className="px-8 py-3.5 bg-emerald-500 text-white rounded-xl font-semibold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/30 hover:shadow-emerald-500/40 transform hover:-translate-y-0.5 active:translate-y-0 flex items-center gap-2"
                    >
                        Continue to Review
                        <FiArrowRight className="w-5 h-5" />
                    </button>
                </div>
            </div>
        </OnboardingCard>
    );
}
