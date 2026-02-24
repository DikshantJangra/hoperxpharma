'use client';

import { useState } from 'react';
import { FaTimes, FaWhatsapp, FaCheckCircle, FaExclamationCircle, FaPaperPlane, FaPhoneAlt } from 'react-icons/fa';
import { whatsappApi } from '@/lib/api/whatsapp';

interface SendTestMessageModalProps {
    storeId: string;
    onClose: () => void;
}

const COUNTRY_CODES = [
    { code: '+91', country: 'IN', name: 'India' },
    { code: '+1', country: 'US', name: 'USA/Canada' },
    { code: '+44', country: 'GB', name: 'UK' },
    { code: '+971', country: 'AE', name: 'UAE' },
    { code: '+61', country: 'AU', name: 'Australia' },
    { code: '+65', country: 'SG', name: 'Singapore' },
];

export default function SendTestMessageModal({
    storeId,
    onClose,
}: SendTestMessageModalProps) {
    const [countryCode, setCountryCode] = useState('+91');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [messageType, setMessageType] = useState<'text' | 'template'>('template');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);

    const validatePhoneNumber = (num: string) => {
        // E.164 format: +[country code][number]
        return /^\+\d{10,15}$/.test(num);
    };

    const handleSend = async () => {
        const fullNumber = `${countryCode}${phoneNumber.replace(/\D/g, '')}`;

        if (phoneNumber.length < 8) {
            setError('Please enter a valid phone number');
            return;
        }

        setLoading(true);
        setError('');

        try {
            await whatsappApi.sendTestMessage(storeId, fullNumber, messageType);
            setSuccess(true);
            setTimeout(() => onClose(), 2500);
        } catch (err: any) {
            setError(err.message || 'Failed to send message');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 text-slate-900">
            <div onClick={onClose} className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" />

            <div className="relative bg-white rounded-[2rem] shadow-2xl overflow-hidden max-w-md w-full border border-slate-100 animate-in fade-in zoom-in duration-200">
                {/* Header */}
                <div className="bg-emerald-600 px-8 py-8 text-white relative">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="p-2 bg-white/20 rounded-xl">
                            <FaPaperPlane className="w-5 h-5 text-white" />
                        </div>
                        <h2 className="text-2xl font-black tracking-tight">Send Test Message</h2>
                    </div>
                    <p className="text-emerald-100 text-xs font-bold uppercase tracking-widest opacity-80 underline underline-offset-4 decoration-emerald-400">Sandbox Test Mode</p>

                    <button
                        onClick={onClose}
                        className="absolute top-6 right-6 p-2 hover:bg-white/10 rounded-full transition-colors"
                    >
                        <FaTimes className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-8 space-y-6 max-h-[70vh] overflow-y-auto custom-scrollbar">
                    {!success ? (
                        <>
                            {/* SANDBOX ALERT */}
                            <div className="bg-amber-50 border-2 border-amber-100 rounded-2xl p-4 flex gap-3">
                                <div className="mt-0.5">
                                    <FaExclamationCircle className="w-4 h-4 text-amber-500" />
                                </div>
                                <div className="space-y-1">
                                    <p className="text-[11px] font-black text-amber-800 uppercase tracking-wider">Crucial Sandbox Rule</p>
                                    <p className="text-[10px] font-bold text-amber-700 leading-relaxed italic">
                                        In Sandbox mode, Meta will ONLY deliver messages to your phone if you have first sent the <span className="text-amber-900 font-black">Join Code</span> (e.g., "join blue-forest") to the Meta Test Number from your phone.
                                    </p>
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">
                                        Recipient Phone Number
                                    </label>
                                    <div className="flex gap-2">
                                        <div className="relative w-[120px]">
                                            <select
                                                value={countryCode}
                                                onChange={(e) => setCountryCode(e.target.value)}
                                                className="w-full h-14 pl-4 pr-8 bg-slate-50 border-2 border-slate-100 rounded-2xl text-slate-900 font-bold appearance-none focus:border-emerald-500 outline-none transition-all cursor-pointer"
                                            >
                                                {COUNTRY_CODES.map(c => (
                                                    <option key={c.code} value={c.code}>
                                                        {c.country} {c.code}
                                                    </option>
                                                ))}
                                            </select>
                                            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                                                <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20"><path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" /></svg>
                                            </div>
                                        </div>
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
                                                className="w-full h-14 pl-12 pr-5 bg-slate-50 border-2 border-slate-100 rounded-2xl text-slate-900 font-bold focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-all placeholder:text-slate-300"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">
                                        Message Type
                                    </label>
                                    <div className="grid grid-cols-2 gap-3">
                                        <button
                                            type="button"
                                            onClick={() => setMessageType('template')}
                                            className={`p-4 rounded-2xl border-2 transition-all text-left ${messageType === 'template'
                                                ? 'border-emerald-500 bg-emerald-50/50'
                                                : 'border-slate-100 bg-slate-50 hover:border-slate-200'
                                                }`}
                                        >
                                            <p className={`text-[11px] font-black uppercase tracking-wider mb-1 ${messageType === 'template' ? 'text-emerald-600' : 'text-slate-500'
                                                }`}>Template</p>
                                            <p className="text-[9px] font-bold text-slate-400 leading-tight">Best for starting new chats (Recommended)</p>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setMessageType('text')}
                                            className={`p-4 rounded-2xl border-2 transition-all text-left ${messageType === 'text'
                                                ? 'border-emerald-500 bg-emerald-50/50'
                                                : 'border-slate-100 bg-slate-50 hover:border-slate-200'
                                                }`}
                                        >
                                            <p className={`text-[11px] font-black uppercase tracking-wider mb-1 ${messageType === 'text' ? 'text-emerald-600' : 'text-slate-500'
                                                }`}>Plain Text</p>
                                            <p className="text-[9px] font-bold text-slate-400 leading-tight">Only works if a chat is already open</p>
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Message Preview */}
                            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-100">
                                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-2">
                                    Preview
                                </label>
                                <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 flex gap-3">
                                    <div className="w-8 h-8 bg-emerald-100 rounded-full flex-shrink-0 flex items-center justify-center">
                                        <FaWhatsapp className="w-4 h-4 text-emerald-600" />
                                    </div>
                                    <div>
                                        <p className="text-xs font-bold text-slate-900 mb-1">HopeRx Pharma</p>
                                        <p className="text-[11px] text-slate-600 leading-relaxed italic">
                                            {messageType === 'template'
                                                ? 'Hello! Your HopeRx Pharmacy WhatsApp integration is active and working. (Template: hello_world)'
                                                : 'HopeRx WhatsApp setup successful! Your connection is working.'
                                            }
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {error && (
                                <div className="p-4 bg-red-50 border border-red-100 rounded-2xl flex items-center gap-3">
                                    <FaExclamationCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
                                    <p className="text-[11px] font-bold text-red-600 leading-tight">{error}</p>
                                </div>
                            )}

                            <button
                                onClick={handleSend}
                                disabled={loading || !phoneNumber}
                                className="w-full h-14 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-100 disabled:text-slate-300 text-white rounded-2xl transition-all font-black text-xs uppercase tracking-widest shadow-xl shadow-emerald-600/20 flex items-center justify-center gap-3 active:scale-[0.98]"
                            >
                                {loading ? (
                                    <>
                                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                        <span>Sending...</span>
                                    </>
                                ) : (
                                    <>
                                        <FaPaperPlane className="w-3 h-3" />
                                        <span>Send Test Message</span>
                                    </>
                                )}
                            </button>
                        </>
                    ) : (
                        <div className="py-12 text-center space-y-4">
                            <div className="w-20 h-20 bg-emerald-50 rounded-[2rem] flex items-center justify-center mx-auto mb-6 border-2 border-emerald-100 animate-bounce">
                                <FaCheckCircle className="w-10 h-10 text-emerald-600" />
                            </div>
                            <h3 className="text-2xl font-black text-slate-900 tracking-tight">Message Sent!</h3>
                            <p className="text-sm font-bold text-slate-500 max-w-[200px] mx-auto leading-relaxed">
                                Check the phone number {phoneNumber} for your message.
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
