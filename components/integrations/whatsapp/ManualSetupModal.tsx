'use client';

import { useState } from 'react';
import { FaTimes, FaCheckCircle, FaExclamationCircle } from 'react-icons/fa';
import { whatsappApi } from '@/lib/api/whatsapp';

interface ManualSetupModalProps {
    storeId: string;
    onClose: () => void;
    onSuccess: () => void;
}

export default function ManualSetupModal({ storeId, onClose, onSuccess }: ManualSetupModalProps) {
    const [token, setToken] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);

    const handleConnect = async () => {
        if (!token.trim()) {
            setError('Please enter a system user token');
            return;
        }

        setLoading(true);
        setError('');

        try {
            await whatsappApi.manualSetup(storeId, token.trim());
            setSuccess(true);
            setTimeout(() => onSuccess(), 1500);
        } catch (err: any) {
            setError(err.message || 'Failed to connect');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <div onClick={onClose} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />

            <div className="relative bg-white rounded-3xl shadow-2xl overflow-hidden max-w-2xl w-full border border-slate-100 animate-in fade-in zoom-in duration-200">
                {/* Header */}
                <div className="bg-slate-50 px-8 py-6 border-b border-slate-100 flex items-center justify-between">
                    <div>
                        <h2 className="text-xl font-black text-slate-900 tracking-tight">
                            Manual Setup
                        </h2>
                        <p className="text-[10px] font-black uppercase tracking-widest text-amber-600 mt-1">Advanced Administrative Access</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-slate-200/50 rounded-xl transition-colors text-slate-400"
                    >
                        <FaTimes className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-8 max-h-[80vh] overflow-y-auto custom-scrollbar">
                    {!success ? (
                        <div className="space-y-6">
                            <div className="flex items-start gap-4 p-5 bg-amber-50 rounded-2xl border border-amber-100">
                                <FaExclamationCircle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
                                <p className="text-[12px] font-bold text-amber-800 leading-relaxed">
                                    <span className="text-amber-600 font-black">Admins Only:</span> Use this if you prefer to generate a System User token
                                    in Facebook Business Manager manually. This bypasses the standard login flow.
                                </p>
                            </div>

                            <div className="space-y-4">
                                <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100">
                                    <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-4">Step-by-Step Guide:</h3>
                                    <ol className="space-y-3">
                                        {[
                                            { step: 1, text: "Go to Business Settings", link: "https://business.facebook.com" },
                                            { step: 2, text: "Navigate to System Users and create an admin user." },
                                            { step: 3, text: "Assign 'whatsapp_business_management' & 'whatsapp_business_messaging' permissions." },
                                            { step: 4, text: "Generate a Long-Lived Token and paste it below." }
                                        ].map((item, idx) => (
                                            <li key={idx} className="flex gap-3 text-[13px] font-bold text-slate-600 leading-tight">
                                                <span className="w-5 h-5 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[10px] text-slate-400 font-black flex-shrink-0">{item.step}</span>
                                                <span>
                                                    {item.text} {item.link && <a href={item.link} target="_blank" className="text-emerald-600 underline">Meta Business</a>}
                                                </span>
                                            </li>
                                        ))}
                                    </ol>
                                </div>

                                <div className="space-y-3">
                                    <label className="block text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 px-1">
                                        System User Access Token
                                    </label>
                                    <textarea
                                        value={token}
                                        onChange={(e) => {
                                            setToken(e.target.value);
                                            setError('');
                                        }}
                                        placeholder="EAAW..."
                                        rows={4}
                                        className="w-full px-5 py-4 font-mono text-sm border-2 border-slate-50 rounded-2xl focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-all bg-slate-50 placeholder:text-slate-200 text-slate-900 resize-none"
                                    />
                                </div>
                            </div>

                            {error && (
                                <div className="p-4 bg-red-50 border border-red-100 rounded-2xl">
                                    <p className="text-xs font-bold text-red-600 text-center">{error}</p>
                                </div>
                            )}

                            <div className="flex flex-col gap-3 pt-2">
                                <button
                                    onClick={handleConnect}
                                    disabled={loading || !token.trim()}
                                    className="w-full h-14 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-100 disabled:text-slate-300 text-white rounded-2xl transition-all font-black text-xs uppercase tracking-widest shadow-xl shadow-emerald-600/20 active:scale-[0.98]"
                                >
                                    {loading ? 'Validating Token...' : 'Connect WhatsApp'}
                                </button>

                                <div className="flex items-center justify-between px-2">
                                    <button
                                        onClick={onClose}
                                        className="text-[11px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-600 transition-colors"
                                    >
                                        Cancel
                                    </button>
                                    <a
                                        href="/privacy-policy/whatsapp"
                                        target="_blank"
                                        className="text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-emerald-600 transition-colors"
                                    >
                                        Privacy Policy
                                    </a>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="text-center py-10 space-y-4">
                            <div className="w-20 h-20 bg-emerald-50 rounded-3xl flex items-center justify-center mx-auto mb-4 border border-emerald-100">
                                <FaCheckCircle className="w-10 h-10 text-emerald-600" />
                            </div>
                            <h3 className="text-xl font-black text-slate-900 tracking-tight">
                                Successfully Linked!
                            </h3>
                            <p className="text-sm font-bold text-slate-500">
                                The system user token has been validated and your connection is now active.
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
