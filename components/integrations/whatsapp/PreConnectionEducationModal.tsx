import { useState, useEffect } from 'react';
import { FaWhatsapp, FaCheckCircle, FaExclamationCircle, FaTimes, FaLock } from 'react-icons/fa';

interface PreConnectionEducationModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConnectEmbedded: () => void;
    onConnectManual: () => void;
    onNeedHelp: () => void;
}

export default function PreConnectionEducationModal({
    isOpen,
    onClose,
    onConnectEmbedded,
    onConnectManual,
    onNeedHelp,
}: PreConnectionEducationModalProps) {
    const [step, setStep] = useState<'education' | 'selection'>('education');

    // Reset step when modal opens
    useEffect(() => {
        if (isOpen) setStep('education');
    }, [isOpen]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <div className="relative bg-white rounded-[2rem] shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden border border-slate-100 flex flex-col animate-in fade-in zoom-in duration-300">
                {/* Header */}
                <div className="bg-slate-50 border-b border-slate-100 px-8 py-7 flex items-center justify-between z-10">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-sm border border-slate-100">
                            <FaWhatsapp className="w-7 h-7 text-emerald-600" />
                        </div>
                        <div>
                            <h2 className="text-xl font-black text-slate-900 tracking-tight">
                                {step === 'education' ? 'WhatsApp Business' : 'Access Method'}
                            </h2>
                            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-600 mt-0.5">Integration Education</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-slate-200/50 rounded-xl transition-colors text-slate-400"
                    >
                        <FaTimes className="w-4 h-4" />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto px-8 py-8 custom-scrollbar space-y-8">
                    {step === 'education' ? (
                        <>
                            {/* Important Note */}
                            <div className="bg-amber-50 border border-amber-100 rounded-3xl p-6">
                                <div className="flex gap-4">
                                    <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center border border-amber-100 shadow-sm flex-shrink-0">
                                        <FaExclamationCircle className="w-5 h-5 text-amber-500" />
                                    </div>
                                    <div>
                                        <h3 className="text-[13px] font-black text-amber-900 uppercase tracking-wide mb-1">
                                            Business Account Required
                                        </h3>
                                        <p className="text-[13px] font-bold text-amber-800 leading-relaxed">
                                            Personal WhatsApp numbers are not supported for high-volume healthcare messaging.
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* How it Works */}
                            <div className="space-y-6">
                                <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Knowledge Base</h3>

                                <div className="grid gap-4">
                                    {[
                                        { t: "Official Handshake", d: "Customers see your professional business name and verified number." },
                                        { t: "The 24h Window", d: "Conversations are free-form within 24 hours of customer reply." },
                                        { t: "Template System", d: "Prescription alerts require one-time approval from Meta." },
                                        { t: "Direct Billing", d: "HopeRx is free; WhatsApp conversation fees are paid directly to Meta." }
                                    ].map((item, idx) => (
                                        <div key={idx} className="flex gap-4 p-5 bg-slate-50 rounded-2xl border border-slate-100">
                                            <div className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[11px] font-black text-slate-400 flex-shrink-0">
                                                {idx + 1}
                                            </div>
                                            <div>
                                                <h4 className="text-[13px] font-black text-slate-900 uppercase tracking-tight mb-1">{item.t}</h4>
                                                <p className="text-[13px] font-bold text-slate-500 leading-relaxed">{item.d}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Benefits */}
                            <div className="bg-emerald-50 border border-emerald-100 rounded-3xl p-6">
                                <h3 className="text-[13px] font-black text-emerald-900 uppercase tracking-wide mb-4 flex items-center gap-2">
                                    <FaCheckCircle className="w-4 h-4 text-emerald-600" />
                                    Core Capabilities
                                </h3>
                                <div className="grid grid-cols-2 gap-4">
                                    {[
                                        "Instant RX Alerts",
                                        "Digital Invoicing",
                                        "Real-time Patient Chat",
                                        "Unified Dashboard"
                                    ].map((benefit, i) => (
                                        <div key={i} className="flex items-center gap-2 text-[12px] font-bold text-emerald-800">
                                            <div className="w-5 h-5 bg-emerald-100 rounded-full flex items-center justify-center flex-shrink-0">
                                                <span className="text-[10px]">✓</span>
                                            </div>
                                            {benefit}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </>
                    ) : (
                        <>
                            {/* STEP 2: SELECTION */}
                            <div className="space-y-6">
                                <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Connection Engine</h3>

                                <div className="grid md:grid-cols-2 gap-5">
                                    {/* Option 1: Embedded Signup */}
                                    <button
                                        onClick={onConnectEmbedded}
                                        className="flex flex-col items-start p-7 border-2 border-slate-50 hover:border-emerald-500 bg-white hover:bg-emerald-50/20 rounded-3xl transition-all group text-left h-full shadow-sm hover:shadow-xl hover:shadow-emerald-500/10 active:scale-[0.98]"
                                    >
                                        <div className="mb-5 p-3 bg-emerald-100 rounded-2xl group-hover:bg-emerald-200 transition-colors">
                                            <FaWhatsapp className="w-7 h-7 text-emerald-700" />
                                        </div>
                                        <div className="mb-2">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600">Recommended</span>
                                            <h4 className="font-black text-slate-900 text-xl tracking-tight">Facebook Login</h4>
                                        </div>
                                        <p className="text-[12px] font-bold text-slate-500 mb-6 flex-grow leading-relaxed">
                                            Handshake directly with Meta. Best for most businesses to connect in under 2 minutes.
                                        </p>
                                        <div className="w-full flex items-center justify-center h-12 bg-emerald-600 text-white text-[11px] font-black uppercase tracking-widest rounded-2xl group-hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-600/20">
                                            Start Handshake
                                        </div>
                                    </button>

                                    {/* Option 2: Manual Setup */}
                                    <button
                                        onClick={onConnectManual}
                                        className="flex flex-col items-start p-7 border-2 border-slate-50 hover:border-slate-300 bg-white hover:bg-slate-50 rounded-3xl transition-all group text-left h-full shadow-sm active:scale-[0.98]"
                                    >
                                        <div className="mb-5 p-3 bg-slate-100 rounded-2xl group-hover:bg-slate-200 transition-colors">
                                            <FaLock className="w-7 h-7 text-slate-600" />
                                        </div>
                                        <div className="mb-2">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Advanced</span>
                                            <h4 className="font-black text-slate-900 text-xl tracking-tight">Manual Token</h4>
                                        </div>
                                        <p className="text-[12px] font-bold text-slate-500 mb-6 flex-grow leading-relaxed">
                                            Already have a System User Token? Securely link your existing WABA manually.
                                        </p>
                                        <div className="w-full flex items-center justify-center h-12 bg-slate-100 text-slate-600 text-[11px] font-black uppercase tracking-widest rounded-2xl group-hover:bg-slate-200 transition-all">
                                            Internal Setup
                                        </div>
                                    </button>
                                </div>
                            </div>

                            <div className="bg-blue-50 border border-blue-100 rounded-3xl p-6">
                                <h4 className="text-[10px] font-black uppercase tracking-widest text-blue-600 mb-3">Prep Checklist:</h4>
                                <div className="grid grid-cols-2 gap-y-3 gap-x-6 text-[11px] font-black text-blue-900 uppercase tracking-tight">
                                    <div className="flex items-center gap-2">• Meta Business Manager</div>
                                    <div className="flex items-center gap-2">• Credit Card for Meta</div>
                                    <div className="flex items-center gap-2">• Digital-ready Number</div>
                                    <div className="flex items-center gap-2">• Full Admin Access</div>
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* Footer */}
                <div className="bg-slate-50 border-t border-slate-100 px-8 py-6 flex items-center justify-between z-10">
                    <button
                        onClick={onNeedHelp}
                        className="text-[11px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-900 transition-colors"
                    >
                        {step === 'education' ? "NO BUSINESS ACCOUNT?" : "NEED SETUP HELP?"}
                    </button>
                    <div className="flex gap-4">
                        <button
                            onClick={step === 'selection' ? () => setStep('education') : onClose}
                            className="text-[11px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-600"
                        >
                            {step === 'selection' ? 'Back' : 'Cancel'}
                        </button>

                        {step === 'education' && (
                            <button
                                onClick={() => setStep('selection')}
                                className="h-12 px-6 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-[11px] font-black uppercase tracking-widest shadow-xl shadow-emerald-600/20 transition-all flex items-center gap-3 active:scale-[0.95]"
                            >
                                <span>I understand, Proceed</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Footer Privacy Link */}
                <div className="py-3 bg-white border-t border-slate-50 text-center">
                    <a
                        href="/privacy-policy/whatsapp"
                        target="_blank"
                        className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-300 hover:text-emerald-500 transition-colors"
                    >
                        BANK-GRADE ENCRYPTION & PRIVACY STANDARDS
                    </a>
                </div>
            </div>
        </div>
    );
}
