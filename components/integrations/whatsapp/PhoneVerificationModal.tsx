'use client';

import { useState } from 'react';
import { FaTimes, FaCheckCircle } from 'react-icons/fa';
import { whatsappApi } from '@/lib/api/whatsapp';

interface PhoneVerificationModalProps {
    storeId: string;
    phoneNumber: string;
    onClose: () => void;
    onSuccess: () => void;
    onDisconnect?: () => void;
}

export default function PhoneVerificationModal({
    storeId,
    phoneNumber,
    onClose,
    onSuccess,
    onDisconnect,
}: PhoneVerificationModalProps) {
    const [code, setCode] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const isTestNumber = phoneNumber?.includes('1555') || phoneNumber === '15551778030';

    const handleDisconnect = async () => {
        if (!confirm('Are you sure you want to disconnect and start over? This will remove the current connection attempt.')) {
            return;
        }

        setLoading(true);
        try {
            await whatsappApi.disconnect(storeId);
            if (onDisconnect) {
                onDisconnect();
            } else {
                onClose();
            }
        } catch (err: any) {
            setError(err.message || 'Failed to disconnect');
        } finally {
            setLoading(false);
        }
    };

    const handleVerify = async () => {
        if (code.length !== 6) {
            setError('Please enter a 6-digit code');
            return;
        }

        setLoading(true);
        setError('');

        try {
            await whatsappApi.verifyPhone(storeId, code);
            setSuccess(true);
            setTimeout(() => onSuccess(), 1500);
        } catch (err: any) {
            setError(err.message || 'Verification failed');
        } finally {
            setLoading(false);
        }
    };

    const handleCodeChange = (value: string) => {
        // Only allow digits
        const digits = value.replace(/\D/g, '').slice(0, 6);
        setCode(digits);
        setError('');
    };

    const handleResend = async () => {
        setLoading(true);
        setError('');
        try {
            await whatsappApi.requestCode(storeId, 'SMS');
            setError('New code sent via Meta SMS!');
        } catch (err: any) {
            setError(err.message || 'Failed to resend code');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <div onClick={onClose} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />

            <div className="relative bg-white rounded-3xl shadow-2xl overflow-hidden max-w-md w-full border border-slate-100 animate-in fade-in zoom-in duration-200">
                {/* Header */}
                <div className="bg-slate-50 px-8 py-6 border-b border-slate-100 flex items-center justify-between">
                    <div>
                        <h2 className="text-xl font-black text-slate-900 tracking-tight">
                            Verify Phone Number
                        </h2>
                        <p className="text-[10px] font-black uppercase tracking-widest text-emerald-600 mt-1">META BUSINESS VERIFICATION</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-slate-200/50 rounded-xl transition-colors text-slate-400"
                    >
                        <FaTimes className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-8">
                    {!success ? (
                        <div className="space-y-6">
                            <div className="text-center">
                                <p className="text-sm font-bold text-slate-500 mb-2">
                                    Meta sent a 6-digit code to:
                                </p>
                                <p className="text-2xl font-black text-slate-900 tracking-tight">
                                    {phoneNumber}
                                </p>
                            </div>

                            {isTestNumber && (
                                <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl">
                                    <p className="text-[11px] font-black text-emerald-700 text-center uppercase tracking-widest">
                                        Developer Mode: Test number detected. You can use any 6-digit code (e.g. 000000).
                                    </p>
                                </div>
                            )}

                            <div className="space-y-3">
                                <label className="block text-center text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                                    Verification Code
                                </label>
                                <input
                                    type="text"
                                    value={code}
                                    onChange={(e) => handleCodeChange(e.target.value)}
                                    placeholder="000000"
                                    className="w-full h-16 text-center text-3xl font-black tracking-[0.5em] border-2 border-slate-100 rounded-2xl focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-all bg-slate-50 placeholder:text-slate-200 text-slate-900"
                                    maxLength={6}
                                    autoFocus
                                />
                            </div>

                            {error && (
                                <div className={`p-4 border rounded-2xl ${error.includes('Sent') || error.includes('sent') ? 'bg-emerald-50 border-emerald-100' : 'bg-red-50 border-red-100'}`}>
                                    <p className={`text-xs font-bold text-center ${error.includes('Sent') || error.includes('sent') ? 'text-emerald-600' : 'text-red-600'}`}>{error}</p>
                                </div>
                            )}

                            <div className="px-5 py-4 bg-amber-50 rounded-2xl border border-amber-100">
                                <p className="text-[11px] font-bold text-amber-800 leading-relaxed text-center">
                                    <span className="text-amber-600 font-black">Note:</span> If this number is currently used on a personal WhatsApp account,
                                    you'll need to remove that account from the phone or use a different number.
                                </p>
                            </div>

                            <div className="flex flex-col gap-3 pt-2">
                                <button
                                    onClick={handleVerify}
                                    disabled={loading || code.length !== 6}
                                    className="w-full h-14 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-100 disabled:text-slate-300 text-white rounded-2xl transition-all font-black text-xs uppercase tracking-widest shadow-xl shadow-emerald-600/20 active:scale-[0.98]"
                                >
                                    {loading ? (
                                        <div className="flex items-center justify-center gap-2">
                                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                            <span>Verifying...</span>
                                        </div>
                                    ) : 'Verify Code'}
                                </button>

                                <div className="flex items-center justify-between px-2">
                                    <button
                                        onClick={onClose}
                                        className="text-[11px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-600 transition-colors"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={handleDisconnect}
                                        disabled={loading}
                                        className="text-[11px] font-black uppercase tracking-widest text-red-500 hover:text-red-600 disabled:text-slate-300 transition-colors"
                                    >
                                        Disconnect & Start Over
                                    </button>
                                    <button
                                        onClick={handleResend}
                                        disabled={loading}
                                        className="text-[11px] font-black uppercase tracking-widest text-emerald-600 hover:text-emerald-700 disabled:text-slate-300 transition-colors"
                                    >
                                        Resend via SMS
                                    </button>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="text-center py-10 space-y-4">
                            <div className="w-20 h-20 bg-emerald-50 rounded-3xl flex items-center justify-center mx-auto mb-4 border border-emerald-100">
                                <FaCheckCircle className="w-10 h-10 text-emerald-600" />
                            </div>
                            <h3 className="text-xl font-black text-slate-900 tracking-tight">
                                Phone Verified!
                            </h3>
                            <p className="text-sm font-bold text-slate-500">
                                Your WhatsApp Business account is now active and ready for messaging.
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
