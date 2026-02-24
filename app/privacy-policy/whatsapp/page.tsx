'use client';

import React from 'react';
import { FaWhatsapp, FaShieldAlt, FaTrashAlt, FaLock, FaUserCheck } from 'react-icons/fa';

export default function WhatsAppPrivacyPolicy() {
    return (
        <div className="min-h-screen bg-slate-50 py-16 px-4 sm:px-6 lg:px-8">
            <div className="max-w-4xl mx-auto">
                {/* Header Section */}
                <div className="bg-emerald-600 rounded-t-2xl p-8 text-white relative overflow-hidden">
                    <div className="absolute right-0 top-0 opacity-10 transform translate-x-1/4 -translate-y-1/4">
                        <FaWhatsapp className="w-64 h-64" />
                    </div>
                    <div className="relative z-10">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="bg-white p-2 rounded-lg">
                                <FaWhatsapp className="text-emerald-600 w-8 h-8" />
                            </div>
                            <span className="font-bold tracking-tight text-xl">HopeRxPharma</span>
                        </div>
                        <h1 className="text-4xl font-extrabold mb-2">WhatsApp Business API Privacy Policy</h1>
                        <p className="text-emerald-100 flex items-center gap-2">
                            <FaShieldAlt /> Enterprise-grade Data Protection & Meta Compliance
                        </p>
                    </div>
                </div>

                {/* Main Content */}
                <div className="bg-white shadow-xl rounded-b-2xl p-8 sm:p-12">
                    <div className="prose prose-slate max-w-none">
                        <p className="text-slate-500 font-medium">Last updated: February 24, 2026</p>

                        <div className="bg-emerald-50 border-l-4 border-emerald-500 p-6 my-8 rounded-r-lg">
                            <p className="text-emerald-800 m-0 font-medium italic">
                                This policy specifically governs how HopeRxPharma ("we", "us", "our") manages data through our WhatsApp Business API integration
                                and Meta Graph API services as a Tech Provider for pharmacies.
                            </p>
                        </div>

                        <section className="mb-12">
                            <h2 className="flex items-center gap-3 text-2xl font-bold text-slate-800 border-b pb-2 mb-6">
                                <FaLock className="text-emerald-600" /> 1. Encryption & Data Security
                            </h2>
                            <div className="grid md:grid-cols-2 gap-6">
                                <div className="bg-slate-50 p-6 rounded-xl border border-slate-100">
                                    <h3 className="text-lg font-bold text-slate-700 mb-2">In-Transit (E2EE)</h3>
                                    <p className="text-slate-600 text-sm">
                                        All messages sent via the WhatsApp Business API are protected by End-to-End Encryption (E2EE) provided by Meta.
                                        HopeRxPharma does not have the technical ability to intercept or read messages during transit.
                                    </p>
                                </div>
                                <div className="bg-slate-50 p-6 rounded-xl border border-slate-100">
                                    <h3 className="text-lg font-bold text-slate-700 mb-2">At-Rest (Vault)</h3>
                                    <p className="text-slate-600 text-sm">
                                        Your Business Access Tokens and WhatsApp Account metadata are stored using **AES-256-GCM authenticated encryption**.
                                        We use field-level encryption to ensure even database-level access cannot reveal your integration credentials.
                                    </p>
                                </div>
                            </div>
                        </section>

                        <section className="mb-12">
                            <h2 className="flex items-center gap-3 text-2xl font-bold text-slate-800 border-b pb-2 mb-6">
                                <FaUserCheck className="text-emerald-600" /> 2. Data We Process
                            </h2>
                            <p className="text-slate-600">To facilitate your pharmacy's communication, we process the following:</p>
                            <ul className="space-y-4">
                                <li className="flex items-start gap-4">
                                    <div className="bg-emerald-100 p-2 rounded-full mt-1">
                                        <div className="w-2 h-2 bg-emerald-600 rounded-full" />
                                    </div>
                                    <div>
                                        <strong className="text-slate-800">Messaging Logs:</strong> We store metadata (sender, receiver, timestamp) and message bodies
                                        temporarily to display your chat history in the HopeRx Inbox.
                                    </div>
                                </li>
                                <li className="flex items-start gap-4">
                                    <div className="bg-emerald-100 p-2 rounded-full mt-1">
                                        <div className="w-2 h-2 bg-emerald-600 rounded-full" />
                                    </div>
                                    <div>
                                        <strong className="text-slate-800">Phone Directory:</strong> Patient phone numbers are synchronized to allow you to initiate
                                        outbound notifications for prescriptions and billing.
                                    </div>
                                </li>
                                <li className="flex items-start gap-4">
                                    <div className="bg-emerald-100 p-2 rounded-full mt-1">
                                        <div className="w-2 h-2 bg-emerald-600 rounded-full" />
                                    </div>
                                    <div>
                                        <strong className="text-slate-800">Template Assets:</strong> We store your approved Meta Message Templates to enable
                                        one-click notification sending.
                                    </div>
                                </li>
                            </ul>
                        </section>

                        <section className="mb-12">
                            <h2 className="flex items-center gap-3 text-2xl font-bold text-slate-800 border-b pb-2 mb-6">
                                <FaShieldAlt className="text-emerald-600" /> 3. Meta Compliance & Access
                            </h2>
                            <p className="text-slate-600">
                                HopeRxPharma strictly adheres to the **WhatsApp Business Solution Terms** and the **Meta Developer Policies**.
                            </p>
                            <div className="bg-amber-50 border border-amber-200 rounded-xl p-6">
                                <ul className="m-0 space-y-2 text-sm text-amber-800">
                                    <li>• We never sell or lease your business data or patient contact list to third parties.</li>
                                    <li>• We do not use your WhatsApp data for advertisements or marketing profiling.</li>
                                    <li>• Access to your WhatsApp Business Account (WABA) is restricted solely to the API services you authorize.</li>
                                </ul>
                            </div>
                        </section>

                        <section className="mb-12">
                            <h2 className="flex items-center gap-3 text-2xl font-bold text-slate-800 border-b pb-2 mb-6">
                                <FaTrashAlt className="text-emerald-600" /> 4. Data Deletion (The "Right to be Forgotten")
                            </h2>
                            <p className="text-slate-600">
                                In compliance with GDPR and Meta's technical requirements, we provide a clear data deletion path:
                            </p>
                            <div className="bg-slate-900 text-white p-8 rounded-2xl shadow-lg">
                                <h4 className="text-emerald-400 font-bold mb-4 uppercase tracking-wider text-sm">How to request deletion:</h4>
                                <ol className="space-y-4 m-0 list-none p-0">
                                    <li className="flex gap-4">
                                        <span className="bg-slate-800 w-8 h-8 rounded-full flex items-center justify-center font-bold text-emerald-500">1</span>
                                        <span>Email <strong>hoperxpharma@gmail.com</strong> with the subject "WhatsApp Data Deletion Request".</span>
                                    </li>
                                    <li className="flex gap-4">
                                        <span className="bg-slate-800 w-8 h-8 rounded-full flex items-center justify-center font-bold text-emerald-500">2</span>
                                        <span>Provide your Store ID and the Phone ID connected or just use account email address.</span>
                                    </li>
                                    <li className="flex gap-4">
                                        <span className="bg-slate-800 w-8 h-8 rounded-full flex items-center justify-center font-bold text-emerald-500">3</span>
                                        <span>Upon verification, all API tokens, message caches, and patient synchronization records will be purged within <strong>48-72 hours</strong>.</span>
                                    </li>
                                </ol>
                            </div>
                        </section>

                        <div className="border-t pt-8 mt-16 text-center text-slate-400 text-sm">
                            <p>© 2026 HopeRxPharma • A Product of Advanced Health Systems</p>
                            <p>Compliance ID: HRX-WA-2026-V1</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
