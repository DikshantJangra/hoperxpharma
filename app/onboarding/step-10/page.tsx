"use client";

import { useState, useEffect } from "react";
import { useOnboarding } from "@/contexts/OnboardingContext";
import { useRouter } from "next/navigation";
import { FiArrowLeft, FiCheck, FiEdit, FiMapPin, FiShield, FiClock, FiUsers, FiTruck, FiArrowRight, FiAward, FiSettings, FiShoppingCart, FiDatabase, FiLink, FiPhone, FiMail } from "react-icons/fi";
import { onboardingApi } from "@/lib/api/onboarding";
import { toast } from "react-hot-toast";
import OnboardingCard from "@/components/onboarding/OnboardingCard";
import { useAuthStore } from "@/lib/store/auth-store";
import confetti from "canvas-confetti";

export default function Step10Page() {
    const { state, setCurrentStep, completeOnboarding } = useOnboarding();
    const router = useRouter();
    const { refreshUserData } = useAuthStore();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [expandedImport, setExpandedImport] = useState<string | null>(null);

    useEffect(() => {
        setCurrentStep(10);
    }, [setCurrentStep]);

    const handleFinish = async () => {
        setIsSubmitting(true);
        try {
            if (!state.data.storeIdentity.pharmacyName || !state.data.storeIdentity.address ||
                !state.data.storeIdentity.city || !state.data.storeIdentity.state ||
                !state.data.storeIdentity.pinCode || !state.data.storeIdentity.phoneNumber ||
                !state.data.storeIdentity.ownerFirstName || !state.data.storeIdentity.ownerLastName) {
                toast.error("Please complete Step 1 - Store Identity with all required fields including Owner Name");
                setIsSubmitting(false);
                return;
            }

            if (!state.data.storeIdentity.pinCode || !/^\d{6}$/.test(state.data.storeIdentity.pinCode.replace(/\s/g, ''))) {
                toast.error("Valid 6-digit PIN code is required");
                setIsSubmitting(false);
                return;
            }

            if (!state.data.storeIdentity.approvalPin || !/^\d{4}$/.test(state.data.storeIdentity.approvalPin)) {
                toast.error("Step 1: Valid 4-digit Approval PIN is required");
                setIsSubmitting(false);
                return;
            }

            // High quality phone validation (matching backend)
            const cleanPhone = (state.data.storeIdentity.phoneNumber || '').replace(/[\s\-()]/g, '').replace(/^(\+91|91|0)/, '');
            if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
                toast.error("Step 1: Valid 10-digit Indian mobile number is required");
                setIsSubmitting(false);
                return;
            }

            // Validate Suppliers
            for (let i = 0; i < (state.data.suppliers || []).length; i++) {
                const sup = state.data.suppliers[i];
                if (!sup.name) {
                    toast.error(`Supplier ${i + 1}: Name is required`);
                    setIsSubmitting(false);
                    return;
                }
                const supPhone = (sup.phone || '').replace(/[\s\-()]/g, '').replace(/^(\+91|91|0)/, '');
                if (!/^[6-9]\d{9}$/.test(supPhone)) {
                    toast.error(`Supplier "${sup.name}": Valid 10-digit mobile number is required`);
                    setIsSubmitting(false);
                    return;
                }
            }

            // Validate Users
            for (let i = 0; i < (state.data.users || []).length; i++) {
                const usr = state.data.users[i];
                if (!usr.firstName || !usr.lastName) {
                    toast.error(`User ${i + 1}: Name is required`);
                    setIsSubmitting(false);
                    return;
                }
                const usrPhone = (usr.phone || '').replace(/[\s\-()]/g, '').replace(/^(\+91|91|0)/, '');
                if (!/^[6-9]\d{9}$/.test(usrPhone)) {
                    toast.error(`User "${usr.firstName} ${usr.lastName}": Valid 10-digit mobile number is required`);
                    setIsSubmitting(false);
                    return;
                }
                if (!usr.pin || !/^\d{4}$/.test(usr.pin)) {
                    toast.error(`User "${usr.firstName} ${usr.lastName}": Valid 4-digit PIN is required`);
                    setIsSubmitting(false);
                    return;
                }
                if (!usr.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(usr.email)) {
                    toast.error(`User "${usr.firstName} ${usr.lastName}": Valid email is required`);
                    setIsSubmitting(false);
                    return;
                }
            }

            const licenses: any[] = [];

            // Add Drug License Form 20 if present
            if (state.data.licensing.dlNumberForm20) {
                licenses.push({
                    type: 'Drug License (Form 20)' as const,
                    licenseNumber: state.data.licensing.dlNumberForm20,
                    issuedBy: "State Authority",
                    issuedDate: state.data.licensing.dlValidityStart || new Date().toISOString(),
                    expiryDate: state.data.licensing.dlValidityEnd || new Date().toISOString(),
                    documentUrl: state.data.licensing.dlDocument || null,
                });
            }

            // Add Drug License Form 21 if present
            if (state.data.licensing.dlNumberForm21) {
                licenses.push({
                    type: 'Drug License (Form 21)' as const,
                    licenseNumber: state.data.licensing.dlNumberForm21,
                    issuedBy: "State Authority",
                    issuedDate: state.data.licensing.dlValidityStart || new Date().toISOString(),
                    expiryDate: state.data.licensing.dlValidityEnd || new Date().toISOString(),
                    documentUrl: state.data.licensing.dlDocument || null,
                });
            }

            // Fallback for generic Drug License if forms aren't used
            if (!state.data.licensing.dlNumberForm20 && !state.data.licensing.dlNumberForm21 && state.data.licensing.dlNumber) {
                licenses.push({
                    type: 'Drug License' as const,
                    licenseNumber: state.data.licensing.dlNumber,
                    issuedBy: "State Authority",
                    issuedDate: state.data.licensing.dlValidityStart || new Date().toISOString(),
                    expiryDate: state.data.licensing.dlValidityEnd || new Date().toISOString(),
                    documentUrl: state.data.licensing.dlDocument || null,
                });
            }
            if (state.data.licensing.gstin) {
                licenses.push({
                    type: 'GST' as const,
                    licenseNumber: state.data.licensing.gstin,
                    issuedBy: "GST Department",
                    issuedDate: new Date().toISOString(),
                    expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
                    documentUrl: state.data.licensing.gstCertificate || null,
                });
            }

            const operatingHours: any[] = state.data.timings?.is24x7 ? [] :
                (state.data.timings?.operatingDays || []).map(day => ({
                    dayOfWeek: day as any,
                    openTime: state.data.timings?.openTime || "09:00",
                    closeTime: state.data.timings?.closeTime || "21:00",
                    isClosed: false,
                    lunchStart: state.data.timings?.lunchBreak ? state.data.timings?.lunchStart : null,
                    lunchEnd: state.data.timings?.lunchBreak ? state.data.timings?.lunchEnd : null,
                }));

            const suppliers = (state.data.suppliers || []).map(sup => ({
                name: sup.name,
                phone: sup.phone,
                category: sup.category || 'Distributor',
                contactName: sup.name,
                gstin: sup.gstin || null,
                deliveryArea: sup.deliveryArea || null,
                creditTerms: sup.creditTerms || null,
            }));

            const users = (state.data.users || []).map(user => ({
                firstName: user.firstName,
                lastName: user.lastName,
                email: user.email,
                phone: user.phone,
                role: user.role,
                pin: user.pin,
                password: user.password,
            }));

            await onboardingApi.completeOnboarding({
                store: {
                    name: state.data.storeIdentity.pharmacyName,
                    displayName: state.data.storeIdentity.displayName || state.data.storeIdentity.pharmacyName,
                    businessType: Array.isArray(state.data.storeIdentity.businessType)
                        ? state.data.storeIdentity.businessType.join(',')
                        : (state.data.storeIdentity.businessType || "Retail Pharmacy"),
                    addressLine1: state.data.storeIdentity.address,
                    city: state.data.storeIdentity.city,
                    state: state.data.storeIdentity.state,
                    pinCode: state.data.storeIdentity.pinCode,
                    phoneNumber: state.data.storeIdentity.phoneNumber,
                    email: state.data.storeIdentity.email,
                    gstin: state.data.licensing.gstin,
                    dlNumber: state.data.licensing.dlNumber,
                    pan: state.data.licensing.pan,
                    is24x7: state.data.timings?.is24x7 || false,
                    homeDelivery: state.data.timings?.deliveryAvailable || false,
                    profilePic: state.data.storeIdentity.profilePic,
                    profileBio: state.data.storeIdentity.profileBio,
                    storeLogo: state.data.storeIdentity.storeLogo,
                    contactName: `${state.data.storeIdentity.ownerFirstName || ''} ${state.data.storeIdentity.ownerLastName || ''}`.trim(),
                    ownerFirstName: state.data.storeIdentity.ownerFirstName,
                    ownerLastName: state.data.storeIdentity.ownerLastName,
                    approvalPin: state.data.storeIdentity.approvalPin,
                },
                licenses,
                operatingHours,
                suppliers,
                users,
                pos: state.data.pos,
                inventory: state.data.inventory,
                integrations: state.data.integrations,
                imports: state.data.imports,
            });

            completeOnboarding();
            await refreshUserData();


            toast.success("Store setup completed successfully!");
            sessionStorage.setItem('show_welcome_blast', 'true');
            window.location.href = "/dashboard/overview";
        } catch (error: any) {
            console.error("Failed to complete onboarding:", error);
            const errorMessage = error?.response?.data?.message || error?.message || "Failed to create store. Please try again.";
            toast.error(errorMessage);
            setIsSubmitting(false);
        }
    };

    // Helpers
    const Field = ({ label, value, span2 }: { label: string; value?: string | null; span2?: boolean }) => (
        <div className={span2 ? "col-span-2" : ""}>
            <div className="text-[11px] text-gray-400 uppercase tracking-wider font-medium mb-0.5">{label}</div>
            <div className={`text-sm font-medium ${value ? 'text-gray-800' : 'text-gray-300 italic'}`}>
                {value || "—"}
            </div>
        </div>
    );

    const Pill = ({ children, color = "gray" }: { children: React.ReactNode; color?: string }) => {
        const colorMap: Record<string, string> = {
            emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
            blue: "bg-blue-50 text-blue-700 border-blue-200",
            purple: "bg-purple-50 text-purple-700 border-purple-200",
            amber: "bg-amber-50 text-amber-700 border-amber-200",
            gray: "bg-gray-50 text-gray-600 border-gray-200",
        };
        return <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${colorMap[color] || colorMap.gray}`}>{children}</span>;
    };

    const ReviewSection = ({ title, icon, step, children }: { title: string; icon: React.ReactNode; step: number; children: React.ReactNode }) => (
        <div className="p-4 border border-gray-100 rounded-xl bg-gray-50/30 hover:bg-white hover:shadow-md hover:shadow-emerald-500/5 hover:border-emerald-100 transition-all duration-300 group">
            <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                    <div className="text-emerald-500 bg-emerald-50 p-1.5 rounded-lg">{icon}</div>
                    <h3 className="font-semibold text-gray-800 text-sm">{title}</h3>
                </div>
                <button
                    onClick={() => router.push(`/onboarding/step-${step}`)}
                    className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 px-2 py-1 rounded-lg transition-colors flex items-center gap-1 text-xs font-medium opacity-0 group-hover:opacity-100"
                >
                    <FiEdit size={11} /> Edit
                </button>
            </div>
            {children}
        </div>
    );

    const si = state.data.storeIdentity;
    const lic = state.data.licensing;
    const tim = state.data.timings;
    const inv = state.data.inventory;
    const pos = state.data.pos;
    const sups = state.data.suppliers || [];
    const usrs = state.data.users || [];
    const intg = state.data.integrations;
    const imp = state.data.imports;

    // Compute active integrations
    const activeIntegrations = [
        intg?.whatsapp?.connected && 'WhatsApp',
        intg?.email?.connected && 'Email',
        intg?.sms?.connected && 'SMS',
        intg?.payment?.connected && 'Payments',
    ].filter(Boolean);

    // Compute import counts
    const importTotal = (imp?.inventory?.count || 0) + (imp?.patients?.count || 0) + (imp?.suppliers?.count || 0) + (imp?.sales?.count || 0);

    return (
        <OnboardingCard
            title="Review & Launch"
            description="Everything at a glance before you go live"
            icon={<FiCheck size={28} />}
        >
            <div className="space-y-4">
                {/* ── Summary Stats Bar ── */}
                <div className="grid grid-cols-4 gap-3">
                    {[
                        { label: "Steps Done", value: `${state.completedSteps.length}/10`, color: "text-emerald-600", bg: "bg-emerald-50 border-emerald-100", icon: <FiCheck size={14} /> },
                        { label: "Suppliers", value: sups.length, color: "text-blue-600", bg: "bg-blue-50 border-blue-100", icon: <FiTruck size={14} /> },
                        { label: "Team", value: usrs.length + 1, color: "text-purple-600", bg: "bg-purple-50 border-purple-100", icon: <FiUsers size={14} /> },
                        { label: "Imported", value: importTotal, color: "text-amber-600", bg: "bg-amber-50 border-amber-100", icon: <FiDatabase size={14} /> },
                    ].map(s => (
                        <div key={s.label} className={`p-3 rounded-xl text-center border ${s.bg}`}>
                            <div className={`text-xl font-bold ${s.color}`}>{s.value}</div>
                            <div className={`text-[10px] uppercase tracking-wider font-medium mt-0.5 flex items-center justify-center gap-1 ${s.color} opacity-70`}>
                                {s.icon} {s.label}
                            </div>
                        </div>
                    ))}
                </div>

                {/* ── Store Identity ── */}
                <ReviewSection title="Store Identity" icon={<FiMapPin size={16} />} step={1}>
                    <div className="flex gap-4 mb-4">
                        {si.storeLogo ? (
                            <img src={si.storeLogo} alt="Logo" className="w-16 h-16 rounded-xl object-contain border border-gray-100 bg-white p-1" />
                        ) : (
                            <div className="w-16 h-16 rounded-xl bg-gray-50 border border-dashed border-gray-200 flex items-center justify-center text-[10px] text-gray-400">
                                No Logo
                            </div>
                        )}
                        <div className="flex-1 grid grid-cols-2 gap-x-4 gap-y-2.5">
                            <Field label="Pharmacy Name" value={si.pharmacyName} />
                            <Field label="Display Name" value={si.displayName} />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                        <Field label="Admin / Owner" value={`${si.ownerFirstName || ''} ${si.ownerLastName || ''}`.trim()} />
                        <Field label="Phone" value={si.phoneNumber} />
                        <Field label="Email" value={si.email} />
                        <Field label="Business Type" value={Array.isArray(si.businessType) ? si.businessType.join(', ') : si.businessType} />
                        <Field label="Approval PIN" value={si.approvalPin ? '••••' : 'Not Set'} />
                        <Field label="Location" value={[si.city, si.state, si.pinCode].filter(Boolean).join(', ')} />
                        <Field label="Address" value={si.address} span2 />
                        {si.profileBio && <Field label="Bio" value={si.profileBio} span2 />}
                    </div>
                </ReviewSection>

                {/* ── Licensing ── */}
                <ReviewSection title="Licensing & Compliance" icon={<FiShield size={16} />} step={2}>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                        <Field label="Drug License (DL)" value={lic.dlNumber} />
                        <Field label="DL Validity" value={
                            lic.dlValidityStart && lic.dlValidityEnd
                                ? `${new Date(lic.dlValidityStart).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })} → ${new Date(lic.dlValidityEnd).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}`
                                : undefined
                        } />
                        <Field label="GSTIN" value={lic.gstin} />
                        <Field label="PAN" value={lic.pan} />
                    </div>
                </ReviewSection>

                {/* ── Timings ── */}
                <ReviewSection title="Operating Hours" icon={<FiClock size={16} />} step={3}>
                    <div className="space-y-2">
                        <div className="flex flex-wrap gap-1.5">
                            {tim?.is24x7 ? (
                                <Pill color="emerald">24×7 Open</Pill>
                            ) : (
                                <>
                                    <Pill color="blue">{tim?.openTime || "09:00"} – {tim?.closeTime || "21:00"}</Pill>
                                    {tim?.lunchBreak && <Pill color="amber">Lunch: {tim?.lunchStart} – {tim?.lunchEnd}</Pill>}
                                </>
                            )}
                            {tim?.deliveryAvailable && <Pill color="purple">🚚 Home Delivery</Pill>}
                        </div>
                        {tim?.operatingDays && tim.operatingDays.length > 0 && !tim.is24x7 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => {
                                    const isActive = tim.operatingDays?.some(d => d.toLowerCase().startsWith(day.toLowerCase()));
                                    return (
                                        <span key={day} className={`text-[10px] px-2 py-0.5 rounded-md font-medium ${isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-400 line-through'}`}>
                                            {day}
                                        </span>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </ReviewSection>

                {/* ── Inventory & POS (side by side) ── */}
                <div className="grid grid-cols-2 gap-4">
                    <ReviewSection title="Inventory" icon={<FiSettings size={16} />} step={4}>
                        <div className="space-y-1.5 text-xs">
                            <div className="flex justify-between"><span className="text-gray-500">Low Stock Alert</span><span className="font-medium text-gray-800">{inv?.lowStockThreshold ?? 10} units</span></div>
                            <div className="flex justify-between"><span className="text-gray-500">Near Expiry</span><span className="font-medium text-gray-800">{inv?.nearExpiryThreshold ?? 90} days</span></div>
                            <div className="flex justify-between"><span className="text-gray-500">Batch Tracking</span><span className="font-medium text-gray-800">{inv?.batchTracking !== false ? '✓' : '✗'}</span></div>
                            <div className="flex justify-between"><span className="text-gray-500">Default GST</span><span className="font-medium text-gray-800">{inv?.defaultGSTSlab || '12%'}</span></div>
                        </div>
                    </ReviewSection>

                    <ReviewSection title="Point of Sale" icon={<FiShoppingCart size={16} />} step={6}>
                        <div className="space-y-1.5 text-xs">
                            <div className="flex justify-between"><span className="text-gray-500">Invoice Format</span><span className="font-medium text-gray-800">{pos?.invoiceFormat || 'Auto'}</span></div>
                            <div className="flex justify-between"><span className="text-gray-500">Print Format</span><span className="font-medium text-gray-800">{pos?.printFormat || 'A4'}</span></div>
                            <div className="flex justify-between"><span className="text-gray-500">Credit Sales</span><span className="font-medium text-gray-800">{pos?.allowCreditSales ? '✓' : '✗'}</span></div>
                            {pos?.paymentMethods && pos.paymentMethods.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-1">
                                    {pos.paymentMethods.map(m => <Pill key={m}>{m}</Pill>)}
                                </div>
                            )}
                        </div>
                    </ReviewSection>
                </div>

                {/* ── Suppliers ── */}
                <ReviewSection title={`Suppliers (${sups.length})`} icon={<FiTruck size={16} />} step={5}>
                    {sups.length > 0 ? (
                        <div className="space-y-1.5">
                            {sups.slice(0, 5).map((s, i) => (
                                <div key={i} className="flex items-center justify-between text-xs bg-white border border-gray-100 rounded-lg px-3 py-2">
                                    <div>
                                        <span className="font-medium text-gray-800">{s.name}</span>
                                        {s.category && <span className="text-gray-400 ml-2">· {s.category}</span>}
                                    </div>
                                    <span className="text-gray-400 flex items-center gap-1"><FiPhone size={10} />{s.phone}</span>
                                </div>
                            ))}
                            {sups.length > 5 && <p className="text-xs text-gray-400 text-center pt-1">+{sups.length - 5} more</p>}
                        </div>
                    ) : (
                        <p className="text-xs text-gray-400 italic">No suppliers added yet</p>
                    )}
                </ReviewSection>

                {/* ── Team ── */}
                <ReviewSection title={`Team (${usrs.length + 1})`} icon={<FiUsers size={16} />} step={7}>
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-2">
                            <div className="flex items-center gap-2">
                                {si.profilePic ? (
                                    <img src={si.profilePic} alt="" className="w-6 h-6 rounded-full object-cover border border-emerald-200" />
                                ) : (
                                    <div className="w-6 h-6 rounded-full bg-emerald-200 flex items-center justify-center text-emerald-700 font-bold text-[10px]">
                                        {si.ownerFirstName?.charAt(0) || 'A'}
                                    </div>
                                )}
                                <span className="font-medium text-emerald-700">{si.ownerFirstName ? `${si.ownerFirstName} ${si.ownerLastName || ''}` : 'You'} (Owner)</span>
                            </div>
                            <Pill color="emerald">Admin</Pill>
                        </div>
                        {usrs.slice(0, 5).map((u, i) => (
                            <div key={i} className="flex items-center justify-between text-xs bg-white border border-gray-100 rounded-lg px-3 py-2">
                                <div>
                                    <span className="font-medium text-gray-800">{u.firstName} {u.lastName}</span>
                                    <span className="text-gray-400 ml-2">· {u.phone}</span>
                                </div>
                                <Pill color="blue">{u.role}</Pill>
                            </div>
                        ))}
                        {usrs.length > 5 && <p className="text-xs text-gray-400 text-center pt-1">+{usrs.length - 5} more</p>}
                    </div>
                </ReviewSection>

                {/* ── Integrations ── */}
                <ReviewSection title="Integrations" icon={<FiLink size={16} />} step={8}>
                    {activeIntegrations.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                            {activeIntegrations.map(name => <Pill key={name as string} color="emerald">✓ {name}</Pill>)}
                        </div>
                    ) : (
                        <p className="text-xs text-gray-400 italic">No integrations connected</p>
                    )}
                </ReviewSection>

                {/* ── Data Import Summary ── */}
                <ReviewSection title="Data Imports" icon={<FiDatabase size={16} />} step={9}>
                    <div className="grid grid-cols-4 gap-2 mb-2">
                        {[
                            { id: 'inventory', label: 'Inventory', count: imp?.inventory?.count || 0, done: imp?.inventory?.uploaded },
                            { id: 'patients', label: 'Patients', count: imp?.patients?.count || 0, done: imp?.patients?.uploaded },
                            { id: 'suppliers', label: 'Suppliers', count: imp?.suppliers?.count || 0, done: imp?.suppliers?.uploaded },
                            { id: 'sales', label: 'Sales', count: imp?.sales?.count || 0, done: imp?.sales?.uploaded },
                        ].map(d => (
                            <button
                                key={d.id}
                                onClick={() => setExpandedImport(expandedImport === d.id ? null : d.id)}
                                className={`text-center p-2 rounded-lg border text-xs transition-all ${d.done ? 'bg-emerald-50 border-emerald-200 hover:bg-emerald-100' : 'bg-gray-50 border-gray-100 cursor-default'} ${expandedImport === d.id ? 'ring-2 ring-emerald-500 ring-offset-1' : ''}`}
                                disabled={!d.done || d.count === 0}
                            >
                                <div className={`font-bold text-base ${d.done ? 'text-emerald-600' : 'text-gray-300'}`}>{d.count}</div>
                                <div className={`${d.done ? 'text-emerald-600' : 'text-gray-400'} font-medium flex items-center justify-center gap-1`}>
                                    {d.label}
                                    {d.done && d.count > 0 && (
                                        <svg className={`w-3 h-3 transition-transform ${expandedImport === d.id ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                        </svg>
                                    )}
                                </div>
                            </button>
                        ))}
                    </div>

                    {/* Expandable Preview */}
                    {expandedImport && (
                        <div className="mt-3 bg-white border border-gray-200 rounded-lg overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                            <div className="bg-gray-50 px-3 py-2 border-b border-gray-200 flex justify-between items-center">
                                <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide">
                                    {expandedImport.charAt(0).toUpperCase() + expandedImport.slice(1)} Preview
                                </span>
                                <span className="text-[10px] text-gray-500">
                                    Showing up to 20 records
                                </span>
                            </div>
                            <div className="max-h-48 overflow-y-auto w-full">
                                <table className="w-full text-left border-collapse">
                                    <thead className="bg-gray-50 sticky top-0 z-10 text-[10px] font-medium text-gray-500 uppercase tracking-wider">
                                        <tr>
                                            {expandedImport === 'inventory' && (
                                                <>
                                                    <th className="px-3 py-2">Product Name</th>
                                                    <th className="px-3 py-2">Batch</th>
                                                    <th className="px-3 py-2 text-right">Qty</th>
                                                    <th className="px-3 py-2 text-right">MRP</th>
                                                </>
                                            )}
                                            {expandedImport === 'patients' && (
                                                <>
                                                    <th className="px-3 py-2">Name</th>
                                                    <th className="px-3 py-2">Phone</th>
                                                    <th className="px-3 py-2">Gender</th>
                                                    <th className="px-3 py-2">City</th>
                                                </>
                                            )}
                                            {expandedImport === 'suppliers' && (
                                                <>
                                                    <th className="px-3 py-2">Name</th>
                                                    <th className="px-3 py-2">Phone</th>
                                                    <th className="px-3 py-2">GSTIN</th>
                                                    <th className="px-3 py-2">City</th>
                                                </>
                                            )}
                                            {expandedImport === 'sales' && (
                                                <>
                                                    <th className="px-3 py-2">Invoice #</th>
                                                    <th className="px-3 py-2">Date</th>
                                                    <th className="px-3 py-2">Patient</th>
                                                    <th className="px-3 py-2 text-right">Amount</th>
                                                </>
                                            )}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 bg-white">
                                        {(imp?.[expandedImport as keyof typeof imp]?.data || []).slice(0, 20).map((row: any, i: number) => (
                                            <tr key={i} className="hover:bg-gray-50 transition-colors text-xs text-gray-600">
                                                {expandedImport === 'inventory' && (
                                                    <>
                                                        <td className="px-3 py-1.5 font-medium text-gray-900 truncate max-w-[120px]">{row['Product Name'] || '—'}</td>
                                                        <td className="px-3 py-1.5 font-mono text-[10px]">{row['Batch Number'] || '—'}</td>
                                                        <td className="px-3 py-1.5 text-right">{row['Quantity'] || 0}</td>
                                                        <td className="px-3 py-1.5 text-right">₹{row['MRP'] || 0}</td>
                                                    </>
                                                )}
                                                {expandedImport === 'patients' && (
                                                    <>
                                                        <td className="px-3 py-1.5 font-medium text-gray-900">{row['Patient Name'] || '—'}</td>
                                                        <td className="px-3 py-1.5 font-mono">{row['Phone Number'] || '—'}</td>
                                                        <td className="px-3 py-1.5">{row['Gender'] || '—'}</td>
                                                        <td className="px-3 py-1.5 text-gray-400">{row['City'] || '—'}</td>
                                                    </>
                                                )}
                                                {expandedImport === 'suppliers' && (
                                                    <>
                                                        <td className="px-3 py-1.5 font-medium text-gray-900">{row['Supplier Name'] || '—'}</td>
                                                        <td className="px-3 py-1.5 font-mono">{row['Phone Number'] || '—'}</td>
                                                        <td className="px-3 py-1.5 text-[10px]">{row['GSTIN'] || '—'}</td>
                                                        <td className="px-3 py-1.5 text-gray-400">{row['City'] || '—'}</td>
                                                    </>
                                                )}
                                                {expandedImport === 'sales' && (
                                                    <>
                                                        <td className="px-3 py-1.5 font-medium text-gray-900">{row['Invoice Number'] || '—'}</td>
                                                        <td className="px-3 py-1.5 font-mono text-[10px]">{row['Date'] ? new Date(row['Date']).toLocaleDateString() : '—'}</td>
                                                        <td className="px-3 py-1.5 truncate max-w-[100px]">{row['Patient Name'] || '—'}</td>
                                                        <td className="px-3 py-1.5 text-right">₹{row['Amount'] || 0}</td>
                                                    </>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                {(!imp?.[expandedImport as keyof typeof imp]?.data || imp?.[expandedImport as keyof typeof imp]?.data?.length === 0) && (
                                    <div className="p-4 text-center text-gray-400 text-xs italic">
                                        No preview data available
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </ReviewSection>

                {/* ── Launch Card ── */}
                <div className="bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl p-6 text-center text-white shadow-lg shadow-emerald-500/20 relative overflow-hidden">
                    <div className="absolute top-0 right-0 -mt-4 -mr-4 w-24 h-24 bg-white/10 rounded-full blur-2xl"></div>

                    <div className="flex justify-center mb-3">
                        <div className="p-3 bg-white/20 rounded-full backdrop-blur-sm">
                            <FiAward size={28} className="text-white" />
                        </div>
                    </div>
                    <div className="font-bold text-lg mb-1">Ready to Launch!</div>
                    <p className="text-emerald-50 text-sm mb-5 max-w-sm mx-auto">
                        Your pharmacy is fully configured. Click below to enter your dashboard.
                    </p>
                    <button
                        onClick={handleFinish}
                        disabled={isSubmitting}
                        className="w-full py-3.5 bg-white text-emerald-600 rounded-xl font-bold text-sm hover:bg-emerald-50 transition-all shadow-lg transform hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-80 disabled:cursor-not-allowed disabled:transform-none flex items-center justify-center gap-2"
                    >
                        {isSubmitting ? (
                            <>
                                <div className="animate-spin rounded-full h-4 w-4 border-2 border-emerald-600 border-t-transparent"></div>
                                Creating your store...
                            </>
                        ) : (
                            <>
                                Enter Dashboard
                                <FiArrowRight className="w-4 h-4" />
                            </>
                        )}
                    </button>
                </div>

                {/* Back */}
                <div className="text-center">
                    <button
                        onClick={() => router.push("/onboarding/step-9")}
                        className="text-gray-400 hover:text-gray-600 text-sm font-medium transition-colors flex items-center justify-center gap-2 mx-auto"
                    >
                        <FiArrowLeft className="w-4 h-4" />
                        Back to Data Import
                    </button>
                </div>
            </div>
        </OnboardingCard>
    );
}
