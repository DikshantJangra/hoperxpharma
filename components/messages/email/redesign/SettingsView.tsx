import React, { useState, useEffect } from 'react';
import {
    FiPlus,
    FiMail,
    FiCheckCircle,
    FiAlertCircle,
    FiTrash2,
    FiRefreshCw,
    FiStar,
    FiShield,
    FiBell,
    FiTarget,
    FiLayout,
    FiFileText,
    FiEdit2,
    FiSave
} from 'react-icons/fi';
import { SiGmail } from 'react-icons/si';
import { apiClient } from '@/lib/api/client';

interface SettingsViewProps {
    accounts: any[];
    onAddAccount: () => void;
    onSetPrimary: (id: string) => void;
    onDelete: (id: string) => void;
    onReconnect: (id: string) => void;
}

const SettingsView: React.FC<SettingsViewProps> = ({
    accounts,
    onAddAccount,
    onSetPrimary,
    onDelete,
    onReconnect
}) => {
    const [activeTab, setActiveTab] = useState('accounts');
    const [signature, setSignature] = useState('Best regards,\nHopeRx Pharmacy Team\nwww.hoperx.com');
    const [isSavingSignature, setIsSavingSignature] = useState(false);
    const [trackingSettings, setTrackingSettings] = useState({
        opens: true,
        clicks: true,
        receipts: false
    });
    const [templates, setTemplates] = useState<any[]>([]);
    const [templatesLoading, setTemplatesLoading] = useState(false);

    useEffect(() => {
        if (activeTab === 'templates') {
            fetchTemplates();
        }
    }, [activeTab]);

    const fetchTemplates = async () => {
        setTemplatesLoading(true);
        try {
            const response = await apiClient.get('/email/templates');
            if (response.success) {
                setTemplates(response.data.templates || []);
            }
        } catch (error) {
            console.error('Failed to fetch templates:', error);
        } finally {
            setTemplatesLoading(false);
        }
    };

    const handleSaveSignature = async () => {
        setIsSavingSignature(true);
        // Simulate API call
        await new Promise(r => setTimeout(r, 800));
        setIsSavingSignature(false);
        alert('Signature saved successfully!');
    };

    const renderContent = () => {
        switch (activeTab) {
            case 'accounts':
                return (
                    <section className="space-y-6">
                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-bold text-gray-900">Connected Accounts</h2>
                            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full">{accounts.length} Active</span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {accounts.map((acc) => (
                                <AccountCard
                                    key={acc.id}
                                    account={acc}
                                    onSetPrimary={() => onSetPrimary(acc.id)}
                                    onDelete={() => onDelete(acc.id)}
                                    onReconnect={() => onReconnect(acc.id)}
                                />
                            ))}

                            <button
                                onClick={onAddAccount}
                                className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-gray-200 rounded-2xl hover:border-emerald-500 hover:bg-emerald-50 group transition-all h-[200px]"
                            >
                                <div className="w-12 h-12 rounded-full bg-white shadow-sm border border-gray-100 flex items-center justify-center text-gray-400 group-hover:text-emerald-500 group-hover:scale-110 transition-all mb-4">
                                    <FiPlus className="w-6 h-6" />
                                </div>
                                <p className="font-bold text-gray-900">Connect Gmail Account</p>
                                <p className="text-xs text-gray-400 mt-1 text-center px-4">Direct Google OAuth integration for high deliverability.</p>
                            </button>
                        </div>
                    </section>
                );
            case 'signature':
                return (
                    <section className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm space-y-6">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                                <FiMail />
                            </div>
                            <h3 className="font-bold text-gray-900">Email Signature</h3>
                        </div>
                        <p className="text-sm text-gray-500">This signature will be appended to the end of all outgoing emails.</p>
                        <div className="space-y-4">
                            <textarea
                                value={signature}
                                onChange={(e) => setSignature(e.target.value)}
                                className="w-full h-40 p-4 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-all text-sm font-sans"
                                placeholder="Enter your signature here..."
                            />
                            <div className="bg-gray-50 p-4 rounded-xl border border-dashed border-gray-200">
                                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Live Preview</p>
                                <div className="text-sm text-gray-600 whitespace-pre-wrap">
                                    -- <br />
                                    {signature}
                                </div>
                            </div>
                            <button
                                onClick={handleSaveSignature}
                                disabled={isSavingSignature}
                                className="flex items-center justify-center gap-2 w-full py-3 bg-emerald-500 text-white font-bold rounded-xl hover:bg-emerald-600 transition-all shadow-md active:scale-[0.98] disabled:opacity-50"
                            >
                                {isSavingSignature ? <FiRefreshCw className="animate-spin" /> : <FiSave />}
                                {isSavingSignature ? 'Saving...' : 'Save Signature'}
                            </button>
                        </div>
                    </section>
                );
            case 'templates':
                return (
                    <section className="space-y-6">
                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-bold text-gray-900">Message Templates</h2>
                            <button className="flex items-center gap-2 px-4 py-2 bg-emerald-500 text-white text-sm font-bold rounded-lg hover:bg-emerald-600 transition-all">
                                <FiPlus /> New Template
                            </button>
                        </div>
                        {templatesLoading ? (
                            <div className="flex justify-center py-12">
                                <FiRefreshCw className="w-8 h-8 text-emerald-500 animate-spin" />
                            </div>
                        ) : templates.length === 0 ? (
                            <div className="text-center py-12 bg-white rounded-2xl border border-gray-100">
                                <FiFileText className="w-12 h-12 text-gray-200 mx-auto mb-4" />
                                <p className="text-gray-500 font-medium">No templates found</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {templates.map(t => (
                                    <div key={t.id} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
                                        <div className="flex items-start justify-between mb-4">
                                            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                                                <FiFileText />
                                            </div>
                                            <div className="flex gap-2">
                                                <button className="p-1.5 text-gray-400 hover:text-emerald-500 hover:bg-emerald-50 rounded-lg"><FiEdit2 className="w-4 h-4" /></button>
                                                <button className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg"><FiTrash2 className="w-4 h-4" /></button>
                                            </div>
                                        </div>
                                        <h4 className="font-bold text-gray-900 mb-1">{t.name}</h4>
                                        <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider mb-2">{t.category}</p>
                                        <p className="text-xs text-gray-500 line-clamp-2">{t.subject}</p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                );
            case 'tracking':
                return (
                    <section className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm space-y-8 max-w-2xl">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                                <FiTarget />
                            </div>
                            <h3 className="font-bold text-gray-900">Email Tracking Preferences</h3>
                        </div>
                        <div className="space-y-6">
                            <ToggleRow
                                label="Open Tracking"
                                description="Know exactly when your emails are opened by recipients."
                                active={trackingSettings.opens}
                                onClick={() => setTrackingSettings(s => ({ ...s, opens: !s.opens }))}
                            />
                            <ToggleRow
                                label="Link Tracking"
                                description="Track which links were clicked in your messages."
                                active={trackingSettings.clicks}
                                onClick={() => setTrackingSettings(s => ({ ...s, clicks: !s.clicks }))}
                            />
                            <ToggleRow
                                label="Read Receipts"
                                description="Request a confirmation when the email is read (provider support varies)."
                                active={trackingSettings.receipts}
                                onClick={() => setTrackingSettings(s => ({ ...s, receipts: !s.receipts }))}
                            />
                        </div>
                    </section>
                );
            case 'notifications':
                return (
                    <section className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm space-y-8 max-w-2xl">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                                <FiBell />
                            </div>
                            <h3 className="font-bold text-gray-900">Notification Settings</h3>
                        </div>
                        <div className="space-y-6">
                            <ToggleRow label="Desktop Notifications" description="Show alerts when new emails arrive." active />
                            <ToggleRow label="Failed Delivery Alerts" description="Get notified immediately if an email fails to send." active />
                            <ToggleRow label="Patient Replies" description="Alerts when a patient responds to an email." active />
                        </div>
                    </section>
                );
            default:
                return null;
        }
    };

    return (
        <div className="flex-1 h-full bg-gray-50 overflow-y-auto">
            <div className="max-w-5xl mx-auto p-12 space-y-12 pb-24">
                <header>
                    <h1 className="text-3xl font-bold text-gray-900">Email Settings</h1>
                    <p className="text-gray-500 mt-2">Manage your connected accounts, signatures, and tracking preferences.</p>
                </header>

                {/* Tabs */}
                <div className="flex items-center gap-2 bg-white p-1 rounded-xl shadow-sm w-fit border border-gray-100 sticky top-0 z-10">
                    <SettingsTab label="Connected Accounts" active={activeTab === 'accounts'} onClick={() => setActiveTab('accounts')} />
                    <SettingsTab label="Signature" active={activeTab === 'signature'} onClick={() => setActiveTab('signature')} />
                    <SettingsTab label="Templates" active={activeTab === 'templates'} onClick={() => setActiveTab('templates')} />
                    <SettingsTab label="Notifications" active={activeTab === 'notifications'} onClick={() => setActiveTab('notifications')} />
                    <SettingsTab label="Tracking" active={activeTab === 'tracking'} onClick={() => setActiveTab('tracking')} />
                </div>

                {renderContent()}
            </div>
        </div>
    );
};

const SettingsTab = ({ label, active, onClick }: { label: string, active?: boolean, onClick: () => void }) => (
    <button
        onClick={onClick}
        className={`px-5 py-2 rounded-lg text-sm font-bold transition-all ${active ? 'bg-emerald-500 text-white shadow-md' : 'text-gray-500 hover:text-gray-900'}`}
    >
        {label}
    </button>
);

const AccountCard = ({ account, onSetPrimary, onDelete, onReconnect }: { account: any, onSetPrimary: () => void, onDelete: () => void, onReconnect: () => void }) => (
    <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow relative">
        <div className="flex items-start justify-between">
            <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-emerald-50 flex items-center justify-center border border-emerald-100">
                    <SiGmail className="w-6 h-6 text-emerald-600" />
                </div>
                <div>
                    <div className="flex items-center gap-2">
                        <h4 className="font-bold text-gray-900 truncate max-w-[150px]">{account.email}</h4>
                        {account.isPrimary && (
                            <span className="px-2 py-0.5 bg-emerald-500 text-white text-[9px] font-bold uppercase rounded-full">Primary</span>
                        )}
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5">Connected via Google OAuth</p>
                </div>
            </div>
            <div className={`w-3 h-3 rounded-full ${account.status === 'ERROR' ? 'bg-red-500 animate-pulse' : 'bg-emerald-500'}`} />
        </div>

        <div className="mt-8 flex items-center gap-2">
            <button
                onClick={onReconnect}
                className="flex-1 py-1.5 flex items-center justify-center gap-2 bg-gray-50 hover:bg-emerald-50 text-gray-600 hover:text-emerald-700 rounded-lg text-xs font-bold border border-gray-100 hover:border-emerald-200 transition-all"
            >
                <FiRefreshCw className="w-3 h-3" />
                Test
            </button>
            {!account.isPrimary && (
                <button
                    onClick={onSetPrimary}
                    className="flex-1 py-1.5 flex items-center justify-center gap-2 bg-gray-50 hover:bg-gray-100 text-gray-600 rounded-lg text-xs font-bold border border-gray-100 transition-all"
                >
                    <FiStar className="w-3 h-3" />
                    Primary
                </button>
            )}
            <button
                onClick={onDelete}
                className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
            >
                <FiTrash2 className="w-4 h-4" />
            </button>
        </div>
    </div>
);

const ToggleRow = ({ label, description, active, onClick }: { label: string, description: string, active?: boolean, onClick?: () => void }) => (
    <div className="flex items-center justify-between group" onClick={onClick}>
        <div className="cursor-pointer">
            <p className="text-sm font-bold text-gray-900">{label}</p>
            <p className="text-[10px] text-gray-400">{description}</p>
        </div>
        <div className={`w-10 h-6 rounded-full p-1 transition-colors cursor-pointer ${active ? 'bg-emerald-500' : 'bg-gray-200'}`}>
            <div className={`w-4 h-4 bg-white rounded-full shadow-sm transition-transform ${active ? 'translate-x-4' : 'translate-x-0'}`} />
        </div>
    </div>
);

export default SettingsView;
