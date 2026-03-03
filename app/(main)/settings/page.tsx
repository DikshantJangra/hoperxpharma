"use client";

import { useEffect, useState } from "react";
import { FiBell, FiLock, FiGlobe, FiMoon, FiMail, FiSmartphone, FiShield, FiDatabase, FiCheck, FiPackage, FiAlertCircle, FiSettings, FiShoppingCart } from "react-icons/fi";
import { usePremiumTheme } from '@/lib/hooks/usePremiumTheme';
import { storesApi, StoreSettings } from "@/lib/api/stores";
import { toast } from "sonner";

export default function SettingsPage() {
    const { isPremium } = usePremiumTheme();
    const [isLoading, setIsLoading] = useState(true);
    const [settings, setSettings] = useState<Partial<StoreSettings>>({});
    const [uiPrefs, setUiPrefs] = useState({
        emailNotifications: true,
        smsNotifications: false,
        pushNotifications: true,
        lowStockAlerts: true,
        expiryAlerts: true,
        salesReports: false,
        darkMode: false,
        language: "en",
        timezone: "Asia/Kolkata",
        twoFactor: false,
        autoBackup: true
    });

    useEffect(() => {
        const isDark = localStorage.getItem('darkMode') === 'true';
        setUiPrefs(prev => ({ ...prev, darkMode: isDark }));
        
        const fetchSettings = async () => {
            try {
                const data = await storesApi.getSettings();
                setSettings(data);
            } catch (error) {
                console.error("Failed to fetch settings:", error);
                toast.error("Failed to load store settings");
            } finally {
                setIsLoading(false);
            }
        };

        fetchSettings();
    }, []);

    const updateStoreSetting = async (key: keyof StoreSettings, value: any) => {
        try {
            const updated = await storesApi.updateSettings({ [key]: value });
            setSettings(updated);
            toast.success("Setting updated successfully");
        } catch (error) {
            console.error("Failed to update setting:", error);
            toast.error("Failed to update setting");
        }
    };

    const toggleUiSetting = (key: keyof typeof uiPrefs) => {
        const newValue = !uiPrefs[key];
        if (key === 'darkMode') {
            localStorage.setItem('darkMode', String(newValue));
            document.documentElement.classList.toggle('dark', newValue);
        }
        setUiPrefs({ ...uiPrefs, [key]: newValue });
    };

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-10 h-10 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin"></div>
                    <p className="text-sm text-gray-500 animate-pulse">Loading settings...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#f8fafc] pb-20">
            {/* Header */}
            <div className="bg-white border-b border-[#e2e8f0] p-6">
                <div className="max-w-4xl mx-auto">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="p-2 bg-emerald-50 rounded-lg">
                            <FiSettings className="w-5 h-5 text-emerald-600" />
                        </div>
                        <h1 className={`text-2xl font-bold ${isPremium ? 'text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 to-teal-600' : 'text-[#0f172a]'}`}>Settings</h1>
                    </div>
                    <p className="text-sm text-[#64748b]">Manage your account preferences, business rules and configurations</p>
                </div>
            </div>

            <div className="max-w-4xl mx-auto px-6 py-8 space-y-8">
                {/* Inventory Management */}
                <div className={`p-6 rounded-2xl border transition-all ${isPremium
                    ? 'bg-white/80 backdrop-blur-xl border-white/20 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_20px_40px_-5px_rgba(16,185,129,0.1)] hover:border-emerald-500/20'
                    : 'bg-white border-[#e2e8f0]'
                    }`}>
                    <div className="flex items-center gap-3 mb-6">
                        <div className={`p-3 rounded-xl ${isPremium ? 'bg-gradient-to-br from-emerald-50 to-emerald-100 ring-1 ring-emerald-500/10' : 'bg-emerald-100'}`}>
                            <FiPackage className={`w-5 h-5 ${isPremium ? 'text-emerald-600 drop-shadow-sm' : 'text-emerald-600'}`} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-[#0f172a]">Inventory Management</h2>
                            <p className="text-sm text-[#64748b]">Core rules for stock and batch handling</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                            <div className="flex items-center gap-2 mb-3">
                                <FiAlertCircle className="text-orange-500 w-4 h-4" />
                                <span className="text-sm font-semibold text-gray-700">Stock Thresholds</span>
                            </div>
                            <div className="space-y-4">
                                <div>
                                    <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1">Low Stock Alert (Units)</label>
                                    <input
                                        type="number"
                                        value={settings.lowStockThreshold || ''}
                                        onChange={(e) => updateStoreSetting('lowStockThreshold', parseInt(e.target.value))}
                                        className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-all"
                                    />
                                </div>
                                <div>
                                    <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1">Near Expiry Alert (Days)</label>
                                    <input
                                        type="number"
                                        value={settings.nearExpiryThreshold || ''}
                                        onChange={(e) => updateStoreSetting('nearExpiryThreshold', parseInt(e.target.value))}
                                        className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-all"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                            <div className="flex items-center gap-2 mb-3">
                                <FiGlobe className="text-blue-500 w-4 h-4" />
                                <span className="text-sm font-semibold text-gray-700">Accounting Defaults</span>
                            </div>
                            <div className="space-y-4">
                                <div>
                                    <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1">Default GST Slab (%)</label>
                                    <select
                                        value={settings.defaultGSTSlab || '12'}
                                        onChange={(e) => updateStoreSetting('defaultGSTSlab', e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-all"
                                    >
                                        <option value="0">0% (GST Exempt)</option>
                                        <option value="5">5%</option>
                                        <option value="12">12%</option>
                                        <option value="18">18%</option>
                                        <option value="28">28%</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1">Default Base Unit</label>
                                    <select
                                        value={settings.defaultUoM || 'TABLET'}
                                        onChange={(e) => updateStoreSetting('defaultUoM', e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-all"
                                    >
                                        <option value="TABLET">Tablets</option>
                                        <option value="CAPSULE">Capsules</option>
                                        <option value="ML">ml (Syrup)</option>
                                        <option value="TUBE">Tubes</option>
                                        <option value="VIAL">Vials</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <SettingToggle
                            label="Allow Negative Stock"
                            description="Permit sales even when book stock reaches zero (Dangerous but flexible)"
                            icon={<FiAlertCircle className="w-4 h-4" />}
                            checked={settings.allowNegativeStock}
                            onChange={() => updateStoreSetting("allowNegativeStock", !settings.allowNegativeStock)}
                            critical={true}
                        />
                        <SettingToggle
                            label="Batch-level Tracking"
                            description="Enforce tracking by batch numbers and expiry dates for all inventory"
                            icon={<FiDatabase className="w-4 h-4" />}
                            checked={settings.batchTracking}
                            onChange={() => updateStoreSetting("batchTracking", !settings.batchTracking)}
                        />
                        <SettingToggle
                            label="Auto-generate Item Codes"
                            description="Automatically create unique shelf codes for newly added drugs"
                            icon={<FiSettings className="w-4 h-4" />}
                            checked={settings.autoGenerateCodes}
                            onChange={() => updateStoreSetting("autoGenerateCodes", !settings.autoGenerateCodes)}
                        />
                    </div>
                </div>

                {/* Billing & POS */}
                <div className={`p-6 rounded-2xl border transition-all ${isPremium
                    ? 'bg-white/80 backdrop-blur-xl border-white/20 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_20px_40px_-5px_rgba(16,185,129,0.1)] hover:border-emerald-500/20'
                    : 'bg-white border-[#e2e8f0]'
                    }`}>
                    <div className="flex items-center gap-3 mb-6">
                        <div className={`p-3 rounded-xl ${isPremium ? 'bg-gradient-to-br from-blue-50 to-blue-100 ring-1 ring-blue-500/10' : 'bg-blue-100'}`}>
                            <FiShoppingCart className={`w-5 h-5 ${isPremium ? 'text-blue-600 drop-shadow-sm' : 'text-blue-600'}`} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-[#0f172a]">Billing & POS</h2>
                            <p className="text-sm text-[#64748b]">Configure checkout and invoice behaviors</p>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <SettingToggle
                            label="Automatic Rounding"
                            description="Round final invoice amount to nearest whole number"
                            checked={settings.autoRounding}
                            onChange={() => updateStoreSetting("autoRounding", !settings.autoRounding)}
                        />
                        <SettingToggle
                            label="GST-Ready Billing"
                            description="Include GST breakdown and HSN codes on all printed invoices"
                            checked={settings.enableGSTBilling}
                            onChange={() => updateStoreSetting("enableGSTBilling", !settings.enableGSTBilling)}
                        />

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                            <div>
                                <label className="block text-sm font-semibold text-[#0f172a] mb-2">Invoice Prefix/Format</label>
                                <input
                                    type="text"
                                    placeholder="e.g. INV-{YY}{MM}-{SEQ}"
                                    value={settings.invoiceFormat || ''}
                                    onChange={(e) => updateStoreSetting('invoiceFormat', e.target.value)}
                                    className="w-full px-4 py-3 border border-[#cbd5e1] rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-sm"
                                />
                                <p className="text-[10px] text-gray-500 mt-1 pl-1">Supports {'{YY}'}, {'{MM}'}, {'{SEQ}'}</p>
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-[#0f172a] mb-2">Payment UPI ID</label>
                                <input
                                    type="text"
                                    placeholder="yourname@upi"
                                    value={settings.upiId || ''}
                                    onChange={(e) => updateStoreSetting('upiId', e.target.value)}
                                    className="w-full px-4 py-3 border border-[#cbd5e1] rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-sm"
                                />
                                <p className="text-[10px] text-gray-500 mt-1 pl-1">Used for generating payment QR on invoices</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-semibold text-[#0f172a] mb-2">Print Format</label>
                                <select
                                    value={settings.printFormat || 'A5'}
                                    onChange={(e) => updateStoreSetting('printFormat', e.target.value)}
                                    className="w-full px-4 py-3 border border-[#cbd5e1] rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-sm"
                                >
                                    <option value="THERMAL_80MM">Thermal (80mm)</option>
                                    <option value="A5">A5 Sheet</option>
                                    <option value="A4">A4 Sheet</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-[#0f172a] mb-2">Workbench Mode</label>
                                <select
                                    value={settings.workbenchMode || 'STANDARD'}
                                    onChange={(e) => updateStoreSetting('workbenchMode', e.target.value)}
                                    className="w-full px-4 py-3 border border-[#cbd5e1] rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-sm"
                                >
                                    <option value="STANDARD">Standard POS</option>
                                    <option value="SPEED">Speed Mode (Keyboard only)</option>
                                    <option value="PRESCRIPTION">Prescription-First</option>
                                </select>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Notifications & UX Preferences */}
                <div className={`p-6 rounded-2xl border transition-all ${isPremium
                    ? 'bg-white/80 backdrop-blur-xl border-white/20 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_20px_40px_-5px_rgba(16,185,129,0.1)] hover:border-emerald-500/20'
                    : 'bg-white border-[#e2e8f0]'
                    }`}>
                    <div className="flex items-center gap-3 mb-6">
                        <div className={`p-3 rounded-xl ${isPremium ? 'bg-gradient-to-br from-purple-50 to-purple-100 ring-1 ring-purple-500/10' : 'bg-purple-100'}`}>
                            <FiBell className={`w-5 h-5 ${isPremium ? 'text-purple-600 drop-shadow-sm' : 'text-purple-600'}`} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-[#0f172a]">Notifications & Preferences</h2>
                            <p className="text-sm text-[#64748b]">Manage personal alerts and appearance</p>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <SettingToggle
                            label="Email Notifications"
                            description="Receive system alerts and weekly reports via email"
                            icon={<FiMail className="w-4 h-4" />}
                            checked={uiPrefs.emailNotifications}
                            onChange={() => toggleUiSetting("emailNotifications")}
                        />
                        <SettingToggle
                            label="SMS Notifications"
                            description="Critical alerts via SMS (Consumes SMS credits)"
                            icon={<FiSmartphone className="w-4 h-4" />}
                            checked={uiPrefs.smsNotifications}
                            onChange={() => toggleUiSetting("smsNotifications")}
                        />
                        <SettingToggle
                            label="Dark Mode"
                            description="Switch to a comfortable eye-friendly theme"
                            icon={<FiMoon className="w-4 h-4" />}
                            checked={uiPrefs.darkMode}
                            onChange={() => toggleUiSetting("darkMode")}
                        />
                    </div>
                </div>

                {/* Security & Data */}
                <div className={`p-6 rounded-2xl border transition-all ${isPremium
                    ? 'bg-white/80 backdrop-blur-xl border-white/20 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_20px_40px_-5px_rgba(16,185,129,0.1)] hover:border-emerald-500/20'
                    : 'bg-white border-[#e2e8f0]'
                    }`}>
                    <div className="flex items-center gap-3 mb-6">
                        <div className={`p-3 rounded-xl ${isPremium ? 'bg-gradient-to-br from-red-50 to-red-100 ring-1 ring-red-500/10' : 'bg-red-100'}`}>
                            <FiShield className={`w-5 h-5 ${isPremium ? 'text-red-600 drop-shadow-sm' : 'text-red-600'}`} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-[#0f172a]">Security & Data</h2>
                            <p className="text-sm text-[#64748b]">Protect your account and export information</p>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <ComingSoonToggle
                            label="Two-Factor Authentication"
                            description="Add an extra layer of security requiring a code from your phone"
                            icon={<FiLock className="w-4 h-4" />}
                        />

                        <div className="pt-4 flex flex-wrap gap-3">
                            <ComingSoonButton label="Change Password" />
                            <ComingSoonButton label="Export Business Data (.csv)" />
                            <button className="px-5 py-2.5 bg-red-50 text-red-600 rounded-xl font-semibold hover:bg-red-100 transition-all border border-red-100">
                                Delete Account
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function SettingToggle({ label, description, icon, checked, onChange, critical = false }: any) {
    const { isPremium } = usePremiumTheme();
    return (
        <div className={`flex items-center justify-between p-4 border rounded-xl transition-all ${isPremium
            ? 'bg-white/50 border-emerald-500/10 hover:bg-white hover:border-emerald-500/30 hover:shadow-sm'
            : 'border-[#e2e8f0] hover:border-[#cbd5e1]'
            }`}>
            <div className="flex items-start gap-4 flex-1">
                {icon && <div className={`mt-1 ${critical ? 'text-orange-500' : 'text-[#64748b]'}`}>{icon}</div>}
                <div>
                    <div className="font-bold text-[#0f172a] text-sm flex items-center gap-2">
                        {label}
                        {critical && <span className="text-[10px] px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full font-bold uppercase tracking-widest">Crucial</span>}
                    </div>
                    <div className="text-xs text-[#64748b] leading-relaxed mt-0.5">{description}</div>
                </div>
            </div>
            <button
                onClick={onChange}
                className={`relative w-12 h-6 rounded-full transition-all duration-300 shadow-inner group ${checked
                    ? isPremium ? "bg-gradient-to-r from-emerald-500 to-teal-500 shadow-emerald-500/20" : "bg-emerald-500"
                    : "bg-[#cbd5e1]"
                    }`}
            >
                <div
                    className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-all duration-300 flex items-center justify-center shadow-md ${checked ? "translate-x-6 scale-110" : "scale-100"
                        }`}
                >
                    {isPremium && checked && <FiCheck size={10} className="text-emerald-600" />}
                </div>
            </button>
        </div>
    );
}

function ComingSoonToggle({ label, description, icon }: any) {
    const { isPremium } = usePremiumTheme();
    return (
        <div className={`flex items-center justify-between p-4 border rounded-xl transition-all opacity-60 ${isPremium
            ? 'bg-white/50 border-slate-200/50 hover:bg-white/70'
            : 'border-[#e2e8f0] bg-slate-50'
            }`}>
            <div className="flex items-start gap-4 flex-1">
                {icon && <div className="mt-1 text-[#cbd5e1]">{icon}</div>}
                <div>
                    <div className="font-bold text-[#0f172a] text-sm flex items-center gap-2">
                        {label}
                        <span className="text-[10px] px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full font-bold uppercase tracking-widest">Coming Soon</span>
                    </div>
                    <div className="text-xs text-[#64748b] leading-relaxed mt-0.5">{description}</div>
                </div>
            </div>
            <div className="w-12 h-6 rounded-full bg-[#cbd5e1] shadow-inner" />
        </div>
    );
}

function ComingSoonButton({ label }: any) {
    return (
        <button disabled className="px-5 py-2.5 bg-slate-50 border border-[#cbd5e1] text-[#94a3b8] rounded-xl font-semibold cursor-not-allowed opacity-60 flex items-center gap-2">
            {label}
            <span className="text-[10px] px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full font-bold uppercase tracking-widest">Soon</span>
        </button>
    );
}
