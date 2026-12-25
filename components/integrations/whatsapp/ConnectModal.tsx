'use client';

import { useState, useEffect } from 'react';
import { FaTimes, FaCheckCircle, FaExclamationCircle, FaWhatsapp, FaShieldAlt, FaLock, FaFacebook } from 'react-icons/fa';
import { HiShieldCheck } from 'react-icons/hi';
import { whatsappApi } from '@/lib/api/whatsapp';

interface ConnectModalProps {
    storeId: string;
    onClose: () => void;
    onSuccess: () => void;
    onSwitchToManual: () => void;
}

// Declare FB on window
declare global {
    interface Window {
        FB: any;
        fbAsyncInit: () => void;
    }
}

export default function ConnectModal({ storeId, onClose, onSuccess, onSwitchToManual }: ConnectModalProps) {
    const [step, setStep] = useState<'intro' | 'connecting' | 'finalizing' | 'success' | 'error'>('intro');
    const [error, setError] = useState('');
    const [sdkLoaded, setSdkLoaded] = useState(false);

    const FACEBOOK_APP_ID = process.env.NEXT_PUBLIC_FACEBOOK_APP_ID;
    const isLocalhost = typeof window !== 'undefined' && window.location.hostname === 'localhost';
    const isNotHttps = typeof window !== 'undefined' && window.location.protocol !== 'https:';

    // Load Facebook SDK
    useEffect(() => {
        if (!FACEBOOK_APP_ID) return;

        // Ensure root element exists for FB
        if (!document.getElementById('fb-root')) {
            const fbRoot = document.createElement('div');
            fbRoot.id = 'fb-root';
            document.body.appendChild(fbRoot);
        }

        window.fbAsyncInit = function () {
            try {
                window.FB.init({
                    appId: FACEBOOK_APP_ID,
                    cookie: true,
                    xfbml: false,
                    version: 'v21.0'
                });
                setSdkLoaded(true);
                console.log('[WhatsApp] Facebook SDK Initialized');
            } catch (err) {
                console.error('[WhatsApp] SDK Init Error:', err);
                setError('SDK Initialization Failed');
            }
        };

        // Standard Meta Async Loader
        (function (d, s, id) {
            const fjs = d.getElementsByTagName(s)[0];
            if (d.getElementById(id)) {
                if (window.FB) setSdkLoaded(true);
                return;
            }
            const js = d.createElement(s) as HTMLScriptElement;
            js.id = id;
            // Modern URL template including appId and version helps with dependency resolution
            js.src = `https://connect.facebook.net/en_US/sdk.js#xfbml=0&version=v21.0&appId=${FACEBOOK_APP_ID}`;
            js.async = true;
            js.defer = true;

            js.onload = () => console.log('[WhatsApp] SDK Tag Loaded');
            js.onerror = () => {
                setError('Failed to load Facebook SDK');
                setStep('error');
            };

            if (fjs && fjs.parentNode) {
                fjs.parentNode.insertBefore(js, fjs);
            } else {
                d.head.appendChild(js);
            }
        }(document, 'script', 'facebook-jssdk'));
    }, [FACEBOOK_APP_ID]);

    const handleConnect = async () => {
        console.log('[WhatsApp] handleConnect called');

        if (!sdkLoaded || !window.FB) {
            setError('Facebook SDK not ready. Please refresh.');
            setStep('error');
            return;
        }

        setStep('connecting');
        setError('');

        console.log('[WhatsApp] Checking login status...');
        window.FB.getLoginStatus(function (statusResponse: any) {
            console.log('[WhatsApp] FB status response:', statusResponse);

            window.FB.login(function (response: any) {
                console.log('[WhatsApp] FB.login response:', response);
                if (response.authResponse) {
                    const accessToken = response.authResponse.accessToken;
                    console.log('[WhatsApp] Got access token, calling backend...');

                    (async () => {
                        try {
                            console.log('[WhatsApp] Calling whatsappApi.connect...');
                            await whatsappApi.connect(storeId, accessToken);

                            console.log('[WhatsApp] Connect successful, finalizing...');
                            setStep('finalizing');

                            const result = await whatsappApi.finalize(storeId);
                            console.log('[WhatsApp] Finalize result:', result);

                            if (result.status === 'ACTIVE' || result.status === 'NEEDS_VERIFICATION') {
                                setStep('success');
                                setTimeout(() => onSuccess(), 2000);
                            } else {
                                throw new Error(result.message || 'Setup incomplete');
                            }
                        } catch (err: any) {
                            console.error('[WhatsApp] Connection error:', err);
                            setError(err.message || 'Failed to finalize connection');
                            setStep('error');
                        }
                    })();
                } else {
                    console.log('[WhatsApp] User cancelled login or denied permissions');
                    setStep('intro');
                }
            }, {
                scope: 'public_profile,business_management,whatsapp_business_management,whatsapp_business_messaging',
                return_scopes: true,
                auth_type: 'rerequest'
            });
        });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div onClick={onClose} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />

            <div className="relative bg-white rounded-3xl shadow-2xl overflow-hidden max-w-md w-full border border-slate-100 animate-in fade-in zoom-in duration-200">
                {/* Header */}
                <div className="bg-slate-50 px-8 py-8 border-b border-slate-100 relative">
                    <button
                        onClick={onClose}
                        className="absolute top-6 right-6 p-2 hover:bg-slate-200/50 rounded-xl transition-colors text-slate-400"
                    >
                        <FaTimes className="w-4 h-4" />
                    </button>

                    <div className="flex items-center gap-5">
                        <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center relative shadow-sm border border-slate-100">
                            <FaWhatsapp className="w-8 h-8 text-emerald-600" />
                            <div className="absolute -top-1.5 -right-1.5 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center border-4 border-white shadow-sm">
                                <HiShieldCheck className="w-3.5 h-3.5 text-white" />
                            </div>
                        </div>
                        <div>
                            <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                                WhatsApp API
                            </h2>
                            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-600 mt-1">META BUSINESS PARTNER</p>
                        </div>
                    </div>
                </div>

                <div className="p-8">
                    <div key={step}>
                        {step === 'intro' && (
                            <div key="intro" className="space-y-6">
                                {!FACEBOOK_APP_ID ? (
                                    <div className="p-6 bg-amber-50 rounded-2xl border border-amber-100">
                                        <h3 className="text-sm font-black text-amber-900 mb-2 tracking-tight">Configuration Required</h3>
                                        <p className="text-xs font-bold text-amber-800/80 mb-5 leading-relaxed">
                                            Facebook App ID is not configured. Redirecting to manual setup for administrative control.
                                        </p>
                                        <button
                                            onClick={onSwitchToManual}
                                            className="w-full h-12 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black uppercase tracking-widest transition-all shadow-lg shadow-amber-600/20 active:scale-[0.98]"
                                        >
                                            Use Manual Token
                                        </button>
                                    </div>
                                ) : (
                                    <>
                                        {/* Trust Indicators */}
                                        <div className="space-y-3">
                                            {[
                                                { icon: FaFacebook, title: "Meta Business Integration", desc: "Official API handshake secure link" },
                                                { icon: FaLock, title: "AES-256 Encryption", desc: "Secure token storage standards" },
                                                { icon: FaShieldAlt, title: "Healthcare Grade", desc: "HIPAA-ready transmission protocols" }
                                            ].map((item, idx) => (
                                                <div key={idx} className="flex items-center gap-4 p-4 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition-colors">
                                                    <div className="w-11 h-11 bg-white rounded-xl flex items-center justify-center border border-slate-100 shadow-sm text-slate-600">
                                                        <item.icon className="w-5 h-5" />
                                                    </div>
                                                    <div className="flex-1">
                                                        <h4 className="font-black text-slate-900 text-[11px] uppercase tracking-wider">{item.title}</h4>
                                                        <p className="text-slate-500 text-[12px] font-bold mt-0.5">{item.desc}</p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>

                                        {/* Actions */}
                                        <div className="space-y-3 pt-2">
                                            <button
                                                onClick={handleConnect}
                                                disabled={!sdkLoaded}
                                                className="w-full h-14 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-100 disabled:text-slate-300 text-white rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-3 transition-all shadow-xl shadow-emerald-600/20 active:scale-[0.98]"
                                            >
                                                {sdkLoaded ? (
                                                    <>
                                                        <FaFacebook className="w-5 h-5" />
                                                        <span>Continue with Facebook</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <div className="w-4 h-4 border-2 border-slate-300 border-t-slate-500 rounded-full animate-spin" />
                                                        <span className="text-slate-400">Loading Meta SDK...</span>
                                                    </>
                                                )}
                                            </button>
                                            <button
                                                onClick={onClose}
                                                className="w-full h-11 text-slate-400 hover:text-slate-600 hover:bg-slate-50 font-black text-[10px] uppercase tracking-[0.2em] rounded-xl transition-all"
                                            >
                                                Cancel Setup
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        )}

                        {(step === 'connecting' || step === 'finalizing') && (
                            <div key="loading" className="text-center py-10">
                                <div className="w-20 h-20 mx-auto mb-6 relative">
                                    {/* Outer rotating ring */}
                                    <div className="absolute inset-0 border-4 border-emerald-200 rounded-full animate-spin" style={{ animationDuration: '3s' }} />
                                    {/* Inner rotating ring */}
                                    <div className="absolute inset-2 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" style={{ animationDuration: '1.5s' }} />
                                    {/* Center icon with pulse */}
                                    <div className="absolute inset-0 flex items-center justify-center">
                                        <div className="w-12 h-12 bg-emerald-600 rounded-full flex items-center justify-center animate-pulse">
                                            <FaWhatsapp className="w-6 h-6 text-white" />
                                        </div>
                                    </div>
                                </div>
                                <h3 className="text-lg font-semibold text-slate-900 mb-2">
                                    {step === 'connecting' ? 'Connecting to Meta...' : 'Finalizing Setup...'}
                                </h3>
                                <p className="text-sm text-slate-600">
                                    {step === 'connecting' ? 'Authenticating with Facebook Business' : 'Configuring WhatsApp Business API'}
                                </p>
                                <div className="mt-4 flex items-center justify-center gap-1">
                                    <div className="w-2 h-2 bg-emerald-600 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                                    <div className="w-2 h-2 bg-emerald-600 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                                    <div className="w-2 h-2 bg-emerald-600 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                                </div>
                            </div>
                        )}

                        {step === 'success' && (
                            <div key="success" className="text-center py-10">
                                <div className="w-16 h-16 bg-emerald-600 rounded-xl flex items-center justify-center mx-auto mb-5">
                                    <FaCheckCircle className="w-8 h-8 text-white" />
                                </div>
                                <h3 className="text-lg font-semibold text-slate-900 mb-1">Connected Successfully</h3>
                                <p className="text-sm text-slate-600">WhatsApp Business is now active</p>
                            </div>
                        )}

                        {step === 'error' && (
                            <div key="error" className="space-y-5">
                                <div className="p-4 bg-red-50 rounded-lg border border-red-200">
                                    <div className="flex items-center gap-2 text-red-600 mb-2">
                                        <FaExclamationCircle className="w-5 h-5" />
                                        <h3 className="text-sm font-semibold">Connection Failed</h3>
                                    </div>
                                    <p className="text-red-700 text-xs">
                                        {error || "Unable to verify credentials. Please check your Meta Business settings."}
                                    </p>
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => setStep('intro')}
                                        className="flex-1 h-10 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-semibold transition-colors"
                                    >
                                        Try Again
                                    </button>
                                    <button
                                        onClick={onClose}
                                        className="px-5 h-10 border border-slate-300 text-slate-700 rounded-lg text-sm font-semibold hover:bg-slate-50 transition-colors"
                                    >
                                        Close
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="bg-slate-50 px-6 py-3 border-t border-slate-200 flex items-center justify-center gap-6 text-slate-500">
                    <div className="flex items-center gap-2">
                        <FaLock className="w-3.5 h-3.5" />
                        <span className="text-xs font-medium">256-bit Encrypted</span>
                    </div>
                    <div className="w-px h-3 bg-slate-300" />
                    <div className="flex items-center gap-2">
                        <FaShieldAlt className="w-3.5 h-3.5" />
                        <span className="text-xs font-medium">HIPAA Ready</span>
                    </div>
                </div>
            </div>
        </div>
    );
}
