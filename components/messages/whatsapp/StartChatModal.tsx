'use client';

import { useState } from 'react';
import { FaPhoneAlt, FaPaperPlane, FaTimes, FaUser, FaExclamationCircle } from 'react-icons/fa';
import { whatsappApi } from '@/lib/api/whatsapp';

interface StartChatModalProps {
    storeId: string;
    onClose: () => void;
    onSuccess: (conversationId: string) => void;
}

const COUNTRY_CODES = [
    { code: '+91', country: 'IN', name: 'India' },
    { code: '+1', country: 'US', name: 'USA/Canada' },
    { code: '+44', country: 'GB', name: 'UK' },
    { code: '+971', country: 'AE', name: 'UAE' },
];

export default function StartChatModal({ storeId, onClose, onSuccess }: StartChatModalProps) {
    const [countryCode, setCountryCode] = useState('+91');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleStart = async () => {
        if (phoneNumber.length < 8) {
            setError('Enter a valid phone number');
            return;
        }

        const fullNumber = `${countryCode}${phoneNumber.replace(/\D/g, '')}`;
        setLoading(true);
        setError('');

        try {
            // To start a new chat in WhatsApp Cloud API, we typically send a template
            // But we can also just create the conversation if we have consent
            // For simplicity and immediate feedback, we use the send-test-message logic
            // which creates a conversation in our DB.
            const response = await whatsappApi.sendTestMessage(storeId, fullNumber, 'template');

            if (response.success) {
                // In our updated backend, sendTestMessage creates/returns the conversation indirectly
                // We'll reload the conversations on the main page
                onSuccess(fullNumber);
                onClose();
            }
        } catch (err: any) {
            setError(err.message || 'Failed to start chat');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div onClick={onClose} className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" />

            <div className="relative bg-white rounded-[2rem] shadow-2xl overflow-hidden max-w-md w-full border border-slate-100 animate-in fade-in zoom-in duration-200">
                <div className="bg-emerald-600 px-8 py-8 text-white relative">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-white/20 rounded-xl">
                            <FaPaperPlane className="w-5 h-5 text-white" />
                        </div>
                        <h2 className="text-2xl font-black tracking-tight">Start New Chat</h2>
                    </div>
                    <button
                        onClick={onClose}
                        className="absolute top-6 right-6 p-2 hover:bg-white/10 rounded-full transition-colors"
                    >
                        <FaTimes className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-8 space-y-6">
                    <div className="bg-amber-50 border-2 border-amber-100 rounded-2xl p-4 flex gap-3">
                        <FaExclamationCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        <p className="text-[10px] font-bold text-amber-700 leading-relaxed italic">
                            Meta requires you to send an approved <span className="font-black">Template</span> to start a new chat if the patient hasn't messaged you recently.
                        </p>
                    </div>

                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">
                                Patient Phone Number
                            </label>
                            <div className="flex gap-2">
                                <select
                                    value={countryCode}
                                    onChange={(e) => setCountryCode(e.target.value)}
                                    className="w-[100px] h-14 bg-slate-50 border-2 border-slate-100 rounded-2xl text-slate-900 font-bold px-4 outline-none focus:border-emerald-500 transition-all cursor-pointer"
                                >
                                    {COUNTRY_CODES.map(c => (
                                        <option key={c.code} value={c.code}>{c.country} {c.code}</option>
                                    ))}
                                </select>
                                <div className="relative flex-1">
                                    <div className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400">
                                        <FaPhoneAlt className="w-4 h-4" />
                                    </div>
                                    <input
                                        type="text"
                                        value={phoneNumber}
                                        onChange={(e) => {
                                            setPhoneNumber(e.target.value.replace(/\D/g, ''));
                                            setError('');
                                        }}
                                        placeholder="98765 43210"
                                        className="w-full h-14 pl-12 pr-5 bg-slate-50 border-2 border-slate-100 rounded-2xl text-slate-900 font-bold focus:border-emerald-500 outline-none transition-all"
                                    />
                                </div>
                            </div>
                        </div>

                        {error && (
                            <div className="text-red-500 text-[10px] font-black uppercase text-center">{error}</div>
                        )}

                        <button
                            onClick={handleStart}
                            disabled={loading || !phoneNumber}
                            className={`w-full h-14 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-black text-sm tracking-widest uppercase transition-all shadow-xl shadow-emerald-600/20 active:scale-95 flex items-center justify-center gap-3 disabled:bg-slate-100 disabled:text-slate-300 disabled:shadow-none`}
                        >
                            {loading ? (
                                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            ) : (
                                <>
                                    <FaPaperPlane className="w-4 h-4" />
                                    Initiate Chat
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
