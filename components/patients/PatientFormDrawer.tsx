'use client';

import { Fragment, useState, useEffect } from 'react';
import { Dialog, Transition } from '@headlessui/react';
import { FiX, FiUser, FiHeart, FiLock } from 'react-icons/fi';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { patientsApi } from '@/lib/api/patients';
import { useAuthStore } from '@/lib/store/auth-store';
import { toast } from "sonner";

// --- Zod Schema for Validation ---
const patientSchema = z.object({
    firstName: z.string().min(1, "First name is required"),
    lastName: z.string().optional(),
    phone: z.string().regex(/^\d{10}$/, "Phone must be 10 digits"),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER'], {
        message: "Please select a gender"
    }),
    dateOfBirth: z.string().optional(),
    email: z.string().email("Invalid email").optional().or(z.literal('')),
    address: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    pincode: z.string().optional(),
    bloodGroup: z.string().optional(),
    allergies: z.string().optional(),
    chronicConditions: z.string().optional(),
    emergencyContactName: z.string().optional(),
    emergencyContactPhone: z.string().optional(),
    insuranceProvider: z.string().optional(),
    insuranceNumber: z.string().optional(),
    consentSms: z.boolean().optional(),
    consentData: z.boolean().optional(),
    creditEnabled: z.boolean().optional(),
    creditLimit: z.string().optional(),
    manualTrustLevel: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional().or(z.literal('')),
});

type PatientFormValues = z.infer<typeof patientSchema>;

interface PatientFormDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    initialData?: any | null; // Patient data for edit mode
    onSaved?: (patient: any) => void;
}

export default function PatientFormDrawer({
    isOpen,
    onClose,
    initialData,
    onSaved
}: PatientFormDrawerProps) {
    const { primaryStore } = useAuthStore();
    const isEditMode = !!initialData;
    const [activeTab, setActiveTab] = useState<'basic' | 'clinical'>('basic');
    const [isDirty, setIsDirty] = useState(false);

    const {
        register,
        handleSubmit,
        reset,
        watch,
        formState: { errors, isSubmitting, dirtyFields }
    } = useForm<PatientFormValues>({
        resolver: zodResolver(patientSchema),
        defaultValues: {
            lastName: '',
            consentSms: true,
            consentData: false,
            creditEnabled: false,
        }
    });

    // Watch for changes to detect dirty state
    useEffect(() => {
        const subscription = watch(() => {
            setIsDirty(Object.keys(dirtyFields).length > 0);
        });
        return () => subscription.unsubscribe();
    }, [watch, dirtyFields]);

    // Reset form when drawer opens/closes or data changes
    useEffect(() => {
        if (isOpen && initialData) {
            // Transform API data to form data
            const primaryInsurance = initialData.insurance?.[0];

            reset({
                firstName: initialData.firstName || '',
                lastName: initialData.lastName || '',
                phone: initialData.phoneNumber || '',
                dateOfBirth: initialData.dateOfBirth ? initialData.dateOfBirth.split('T')[0] : '',
                gender: ((initialData.gender as string)?.toUpperCase() || 'OTHER') as any,
                email: initialData.email || '',
                address: initialData.addressLine1 || '',
                city: initialData.city || '',
                state: initialData.state || '',
                pincode: initialData.pinCode || '',
                bloodGroup: initialData.bloodGroup || '',
                allergies: initialData.allergies?.join(', ') || '',
                chronicConditions: initialData.chronicConditions?.join(', ') || '',
                emergencyContactName: initialData.emergencyContactName || '',
                emergencyContactPhone: initialData.emergencyContactPhone || '',
                insuranceProvider: primaryInsurance?.provider || '',
                insuranceNumber: primaryInsurance?.policyNumber || '',
                consentSms: true,
                consentData: false,
                creditEnabled: initialData.creditEnabled || false,
                creditLimit: initialData.creditLimit ? String(initialData.creditLimit) : '',
                manualTrustLevel: initialData.manualTrustLevel || undefined,
            });
        } else if (isOpen && !initialData) {
            reset({
                firstName: '',
                lastName: '',
                phone: '',
                consentSms: true,
                consentData: false,
                creditEnabled: false,
                creditLimit: '',
            });
        }
        setActiveTab('basic');
        setIsDirty(false);
    }, [isOpen, initialData, reset]);

    // Handle close with dirty check
    const handleClose = () => {
        if (isDirty) {
            if (confirm('You have unsaved changes. Are you sure you want to close?')) {
                onClose();
            }
        } else {
            onClose();
        }
    };

    // Transform form data to API format
    const transformToApiFormat = (data: PatientFormValues) => {
        return {
            storeId: primaryStore?.id,
            firstName: data.firstName.trim(),
            lastName: (data.lastName || '').trim(),
            dateOfBirth: data.dateOfBirth || undefined,
            gender: data.gender,
            phoneNumber: data.phone,
            email: data.email || undefined,
            addressLine1: data.address || undefined,
            city: data.city || undefined,
            state: data.state || undefined,
            pinCode: data.pincode || undefined,
            bloodGroup: data.bloodGroup || undefined,
            allergies: data.allergies ? data.allergies.split(',').map(a => a.trim()).filter(Boolean) : [],
            chronicConditions: data.chronicConditions ? data.chronicConditions.split(',').map(c => c.trim()).filter(Boolean) : [],
            emergencyContactName: data.emergencyContactName || undefined,
            emergencyContactPhone: data.emergencyContactPhone || undefined,
            creditEnabled: data.creditEnabled ?? false,
            creditLimit: data.creditLimit ? Number(data.creditLimit) : undefined,
            manualTrustLevel: data.manualTrustLevel || undefined,
        };
    };

    const onSubmit = async (data: PatientFormValues) => {
        if (!primaryStore?.id) {
            toast.error('Store not found. Please log in again.');
            return;
        }

        try {
            const apiData = transformToApiFormat(data);

            let savedPatient: any;
            if (isEditMode) {
                savedPatient = await patientsApi.updatePatient(initialData.id, apiData);
                toast.success('Patient updated successfully');
            } else {
                const createResponse: any = await patientsApi.createPatient(apiData);
                savedPatient = createResponse?.data || createResponse;
                const fullName = [savedPatient?.firstName, savedPatient?.lastName].filter(Boolean).join(' ');
                toast.success(`Patient created${fullName ? ` • ${fullName}` : ''}`);
            }

            const patientId = isEditMode ? initialData.id : savedPatient?.id;

            // Handle consents for new patients
            if (!isEditMode && patientId) {
                if (data.consentData) {
                    await patientsApi.createConsent({
                        patientId,
                        type: 'Data Processing',
                        status: 'Active',
                    });
                }

                if (data.consentSms) {
                    await patientsApi.createConsent({
                        patientId,
                        type: 'Marketing',
                        status: 'Active',
                    });
                }
            }

            // Handle insurance if newly provided or changed
            const existingInsurance = initialData?.insurance?.[0];
            const providerChanged =
                data.insuranceProvider?.trim() !== (existingInsurance?.provider || '') ||
                data.insuranceNumber?.trim() !== (existingInsurance?.policyNumber || '');

            if (data.insuranceProvider?.trim() && data.insuranceNumber?.trim() && patientId && (!isEditMode || providerChanged)) {
                await patientsApi.addInsurance(patientId, {
                    provider: data.insuranceProvider.trim(),
                    policyNumber: data.insuranceNumber.trim(),
                    validFrom: new Date().toISOString(),
                    validTo: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
                    status: 'active',
                });
            }

            if (onSaved) {
                onSaved(isEditMode ? (savedPatient?.id ? savedPatient : { ...initialData, ...apiData }) : savedPatient);
            }

            onClose();
        } catch (err: any) {
            console.error('Error saving patient:', err);
            const errorMessage = err?.response?.data?.message || err?.message || err?.data?.message || 'Failed to save patient';
            toast.error(errorMessage);
        }
    };

    // Keyboard shortcuts
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!isOpen) return;

            // Cmd/Ctrl + Enter to submit
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                handleSubmit(onSubmit)();
            }

            // Escape to close
            if (e.key === 'Escape') {
                e.preventDefault();
                handleClose();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, isDirty, handleSubmit]);

    return (
        <Transition.Root show={isOpen} as={Fragment}>
            <Dialog as="div" className="relative z-[9999]" onClose={handleClose}>
                {/* Backdrop - Minimal/No blur */}
                <Transition.Child
                    as={Fragment}
                    enter="ease-in-out duration-300"
                    enterFrom="opacity-0"
                    enterTo="opacity-100"
                    leave="ease-in-out duration-300"
                    leaveFrom="opacity-100"
                    leaveTo="opacity-0"
                >
                    <div className="fixed inset-0 bg-black/10 transition-opacity" />
                </Transition.Child>

                <div className="fixed inset-0 overflow-hidden pt-16">
                    <div className="absolute inset-0 overflow-hidden">
                        <div className="pointer-events-none fixed inset-y-0 right-0 flex max-w-full pt-16">
                            <Transition.Child
                                as={Fragment}
                                enter="transform transition ease-in-out duration-300"
                                enterFrom="translate-x-full"
                                enterTo="translate-x-0"
                                leave="transform transition ease-in-out duration-300"
                                leaveFrom="translate-x-0"
                                leaveTo="translate-x-full"
                            >
                                <Dialog.Panel className="pointer-events-auto w-screen max-w-2xl h-full">
                                    <form onSubmit={handleSubmit(onSubmit)} className="flex h-full flex-col bg-white shadow-2xl">

                                        {/* --- Header --- */}
                                        <div className="bg-gradient-to-r from-emerald-600 to-teal-600 px-6 py-5 border-b border-emerald-500/20">
                                            <div className="flex items-start justify-between">
                                                <div>
                                                    <Dialog.Title className="text-xl font-bold leading-6 text-white">
                                                        {isEditMode ? 'Edit Patient' : 'Register New Patient'}
                                                    </Dialog.Title>
                                                    <p className="mt-1 text-xs text-emerald-50">
                                                        {isEditMode
                                                            ? "Update patient information"
                                                            : "Quick registration - just the essentials to get started"}
                                                    </p>
                                                </div>
                                                <div className="ml-3 flex h-7 items-center">
                                                    <button
                                                        type="button"
                                                        className="relative rounded-lg p-1.5 text-emerald-100 hover:text-white hover:bg-white/10 focus:outline-none transition-all"
                                                        onClick={handleClose}
                                                    >
                                                        <FiX className="h-5 w-5" aria-hidden="true" />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>

                                        {/* --- Tabs --- */}
                                        <div className="border-b border-gray-200">
                                            <nav className="-mb-px flex" aria-label="Tabs">
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveTab('basic')}
                                                    className={`w-1/2 py-4 px-1 text-center border-b-2 text-sm font-medium transition-colors ${activeTab === 'basic'
                                                        ? 'border-emerald-500 text-emerald-600'
                                                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                                                        }`}
                                                >
                                                    <FiUser className="w-4 h-4 inline-block mr-2 -mt-1" />
                                                    Basic Info
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveTab('clinical')}
                                                    className={`w-1/2 py-4 px-1 text-center border-b-2 text-sm font-medium transition-colors ${activeTab === 'clinical'
                                                        ? 'border-emerald-500 text-emerald-600'
                                                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                                                        }`}
                                                >
                                                    <FiHeart className="w-4 h-4 inline-block mr-2 -mt-1" />
                                                    Clinical Data
                                                </button>
                                            </nav>
                                        </div>

                                        {/* --- Scrollable Content --- */}
                                        <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
                                            {activeTab === 'basic' ? (
                                                <div className="space-y-5">
                                                    {/* Essential Info Card */}
                                                    <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
                                                        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Essential Information</h3>
                                                        
                                                        {/* Name Row */}
                                                        <div className="grid grid-cols-2 gap-4 mb-4">
                                                            <div>
                                                                <label className="block text-sm font-semibold text-gray-900 mb-1.5">
                                                                    First Name <span className="text-red-500">*</span>
                                                                </label>
                                                                <input
                                                                    {...register('firstName')}
                                                                    type="text"
                                                                    className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2.5 px-3 border"
                                                                    placeholder="e.g. Rajesh"
                                                                    autoFocus
                                                                />
                                                                {errors.firstName && (
                                                                    <p className="mt-1 text-xs text-red-500 font-medium">{errors.firstName.message}</p>
                                                                )}
                                                            </div>
                                                            <div>
                                                                <label className="block text-sm font-semibold text-gray-900 mb-1.5">
                                                                    Last Name <span className="text-red-500">*</span>
                                                                </label>
                                                                <input
                                                                    {...register('lastName')}
                                                                    type="text"
                                                                    className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2.5 px-3 border"
                                                                    placeholder="e.g. Kumar"
                                                                />
                                                                {errors.lastName && (
                                                                    <p className="mt-1 text-xs text-red-500 font-medium">{errors.lastName.message}</p>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {/* Phone */}
                                                        <div className="mb-4">
                                                            <label className="block text-sm font-semibold text-gray-900 mb-1.5">
                                                                Mobile Number <span className="text-red-500">*</span>
                                                            </label>
                                                            <input
                                                                {...register('phone')}
                                                                type="tel"
                                                                maxLength={10}
                                                                onInput={(e) => {
                                                                    const target = e.target as HTMLInputElement;
                                                                    target.value = target.value.replace(/[^0-9]/g, '');
                                                                }}
                                                                className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2.5 px-3 border"
                                                                placeholder="9876543210"
                                                            />
                                                            {errors.phone && (
                                                                <p className="mt-1 text-xs text-red-500 font-medium">{errors.phone.message}</p>
                                                            )}
                                                        </div>

                                                        {/* Gender Pills */}
                                                        <div>
                                                            <label className="block text-sm font-semibold text-gray-900 mb-2">
                                                                Gender <span className="text-red-500">*</span>
                                                            </label>
                                                            <div className="flex gap-3">
                                                                {['MALE', 'FEMALE', 'OTHER'].map((g) => (
                                                                    <label key={g} className="flex-1 cursor-pointer">
                                                                        <input
                                                                            type="radio"
                                                                            {...register('gender')}
                                                                            value={g}
                                                                            className="peer sr-only"
                                                                        />
                                                                        <div className={`rounded-lg border-2 py-2.5 text-center text-sm font-semibold transition-all capitalize ${
                                                                            errors.gender 
                                                                                ? 'border-red-300 bg-red-50 text-red-600 hover:bg-red-100 peer-checked:border-emerald-600 peer-checked:bg-emerald-50 peer-checked:text-emerald-700'
                                                                                : 'border-gray-200 text-gray-600 hover:bg-gray-50 peer-checked:border-emerald-600 peer-checked:bg-emerald-50 peer-checked:text-emerald-700'
                                                                        }`}>
                                                                            {g.toLowerCase()}
                                                                        </div>
                                                                    </label>
                                                                ))}
                                                            </div>
                                                            {errors.gender && (
                                                                <p className="mt-1.5 text-xs text-red-600 font-semibold flex items-center gap-1">
                                                                    <span>⚠</span> {errors.gender.message}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Optional Details Card */}
                                                    <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
                                                        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Additional Details (Optional)</h3>
                                                        
                                                        <div className="space-y-4">
                                                            {/* DOB */}
                                                            <div>
                                                                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                                                                    Date of Birth
                                                                </label>
                                                                <input
                                                                    {...register('dateOfBirth')}
                                                                    type="date"
                                                                    className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2.5 px-3 border"
                                                                />
                                                            </div>

                                                            {/* Email */}
                                                            <div>
                                                                <label className="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
                                                                <input
                                                                    {...register('email')}
                                                                    type="email"
                                                                    className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2.5 px-3 border"
                                                                    placeholder="patient@example.com"
                                                                />
                                                                {errors.email && (
                                                                    <p className="mt-1 text-xs text-red-500 font-medium">{errors.email.message}</p>
                                                                )}
                                                            </div>

                                                            {/* Address */}
                                                            <div>
                                                                <label className="block text-sm font-medium text-gray-700 mb-1.5">Address</label>
                                                                <textarea
                                                                    {...register('address')}
                                                                    rows={2}
                                                                    className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2 px-3 border"
                                                                    placeholder="Street address"
                                                                />
                                                            </div>

                                                            {/* City, State, Pincode */}
                                                            <div className="grid grid-cols-3 gap-3">
                                                                <div>
                                                                    <label className="block text-sm font-medium text-gray-700 mb-1.5">City</label>
                                                                    <input
                                                                        {...register('city')}
                                                                        type="text"
                                                                        className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2.5 px-3 border"
                                                                    />
                                                                </div>
                                                                <div>
                                                                    <label className="block text-sm font-medium text-gray-700 mb-1.5">State</label>
                                                                    <input
                                                                        {...register('state')}
                                                                        type="text"
                                                                        className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2.5 px-3 border"
                                                                    />
                                                                </div>
                                                                <div>
                                                                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Pincode</label>
                                                                    <input
                                                                        {...register('pincode')}
                                                                        type="text"
                                                                        className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2.5 px-3 border"
                                                                        placeholder="110001"
                                                                    />
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Credit & Trust Card */}
                                                    <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
                                                        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Credit & Trust (Optional)</h3>
                                                        <div className="space-y-4">
                                                            <div className="flex items-start gap-3">
                                                                <input 
                                                                    type="checkbox" 
                                                                    {...register('creditEnabled')} 
                                                                    className="mt-1 h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500" 
                                                                />
                                                                <div className="flex-1">
                                                                    <p className="text-sm font-semibold text-gray-900">Enable Credit/Pay Later</p>
                                                                    <p className="text-xs text-gray-500 mt-0.5">Allow this patient to purchase on credit</p>
                                                                </div>
                                                            </div>
                                                            <div className="grid grid-cols-2 gap-4 pl-7">
                                                                <div>
                                                                    <label className="block text-xs font-medium text-gray-700 mb-1.5">Credit Limit</label>
                                                                    <input
                                                                        {...register('creditLimit')}
                                                                        type="number"
                                                                        className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2 px-3 border"
                                                                        placeholder="₹ 0"
                                                                    />
                                                                </div>
                                                                <div>
                                                                    <label className="block text-xs font-medium text-gray-700 mb-1.5">Trust Level</label>
                                                                    <select
                                                                        {...register('manualTrustLevel')}
                                                                        className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2 px-3 border"
                                                                    >
                                                                        <option value="">Not set</option>
                                                                        <option value="LOW">Low</option>
                                                                        <option value="MEDIUM">Medium</option>
                                                                        <option value="HIGH">High</option>
                                                                    </select>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* SMS Consent */}
                                                    <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
                                                        <div className="flex items-start gap-3">
                                                            <input
                                                                type="checkbox"
                                                                {...register('consentSms')}
                                                                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                                                            />
                                                            <div className="flex-1">
                                                                <p className="text-sm font-medium text-gray-900">Enable SMS/WhatsApp Alerts</p>
                                                                <p className="text-xs text-gray-500 mt-0.5">Send order updates and reminders</p>
                                                            </div>
                                                        </div>
                                                    </div>

                                                </div>
                                            ) : (
                                                <div className="space-y-5">
                                                    {/* Clinical Info Card */}
                                                    <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
                                                        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Clinical Information</h3>
                                                        <div className="space-y-4">
                                                            {/* Blood Group */}
                                                            <div>
                                                                <label className="block text-sm font-medium text-gray-700 mb-1.5">Blood Group</label>
                                                                <select
                                                                    {...register('bloodGroup')}
                                                                    className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2.5 px-3 border"
                                                                >
                                                                    <option value="">Select</option>
                                                                    <option value="A+">A+</option>
                                                                    <option value="A-">A-</option>
                                                                    <option value="B+">B+</option>
                                                                    <option value="B-">B-</option>
                                                                    <option value="O+">O+</option>
                                                                    <option value="O-">O-</option>
                                                                    <option value="AB+">AB+</option>
                                                                    <option value="AB-">AB-</option>
                                                                </select>
                                                            </div>

                                                            {/* Allergies */}
                                                            <div>
                                                                <label className="block text-sm font-medium text-gray-700 mb-1.5">Known Allergies</label>
                                                                <textarea
                                                                    {...register('allergies')}
                                                                    rows={3}
                                                                    className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2 px-3 border"
                                                                    placeholder="e.g. Penicillin, Peanuts (comma-separated)"
                                                                />
                                                            </div>

                                                            {/* Chronic Conditions */}
                                                            <div>
                                                                <label className="block text-sm font-medium text-gray-700 mb-1.5">Chronic Conditions</label>
                                                                <textarea
                                                                    {...register('chronicConditions')}
                                                                    rows={3}
                                                                    className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2 px-3 border"
                                                                    placeholder="e.g. Type 2 Diabetes, Hypertension (comma-separated)"
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Emergency Contact Card */}
                                                    <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
                                                        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Emergency Contact</h3>
                                                        <div className="space-y-4">
                                                            <div>
                                                                <label className="block text-sm font-medium text-gray-700 mb-1.5">Contact Name</label>
                                                                <input
                                                                    {...register('emergencyContactName')}
                                                                    type="text"
                                                                    className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2.5 px-3 border"
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="block text-sm font-medium text-gray-700 mb-1.5">Phone Number</label>
                                                                <input
                                                                    {...register('emergencyContactPhone')}
                                                                    type="tel"
                                                                    className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2.5 px-3 border"
                                                                    placeholder="9876543210"
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Insurance Card */}
                                                    <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
                                                        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Insurance Information</h3>
                                                        <div className="space-y-4">
                                                            <div>
                                                                <label className="block text-sm font-medium text-gray-700 mb-1.5">Insurance Provider</label>
                                                                <input
                                                                    {...register('insuranceProvider')}
                                                                    type="text"
                                                                    className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2.5 px-3 border"
                                                                    placeholder="e.g. Star Health"
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="block text-sm font-medium text-gray-700 mb-1.5">Policy Number</label>
                                                                <input
                                                                    {...register('insuranceNumber')}
                                                                    type="text"
                                                                    className="block w-full rounded-lg border-gray-300 shadow-sm focus:border-emerald-500 focus:ring-emerald-500 text-sm py-2.5 px-3 border"
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Data Consent */}
                                                    <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
                                                        <div className="flex items-start gap-3">
                                                            <input
                                                                type="checkbox"
                                                                {...register('consentData')}
                                                                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                                                            />
                                                            <span className="text-xs text-gray-700 leading-relaxed">
                                                                I consent to the collection and processing of my health data as per DPDPA regulations
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        {/* --- Footer --- */}
                                        <div className="flex flex-shrink-0 justify-between items-center px-6 py-4 bg-white border-t border-gray-200 shadow-lg">
                                            <div className="text-xs max-w-md">
                                                {Object.keys(errors).length > 0 ? (
                                                    <div className="text-red-600 font-semibold">
                                                        <div className="flex items-center gap-1.5 mb-1.5">
                                                            <span className="text-base">⚠</span> 
                                                            <span>Fix {Object.keys(errors).length} error{Object.keys(errors).length > 1 ? 's' : ''}:</span>
                                                        </div>
                                                        <ul className="text-[11px] space-y-1 ml-5 list-disc">
                                                            {errors.firstName && <li className="text-red-600">First name required</li>}
                                                            {errors.lastName && <li className="text-red-600">Last name required</li>}
                                                            {errors.phone && <li className="text-red-600">{errors.phone.message}</li>}
                                                            {errors.gender && <li className="text-red-600">{errors.gender.message}</li>}
                                                            {errors.email && <li className="text-red-600">{errors.email.message}</li>}
                                                            {Object.keys(errors).map(key => {
                                                                if (!['firstName', 'lastName', 'phone', 'gender', 'email'].includes(key)) {
                                                                    return <li key={key} className="text-red-600">{key}: {(errors as any)[key]?.message || 'Invalid'}</li>;
                                                                }
                                                                return null;
                                                            })}
                                                        </ul>
                                                    </div>
                                                ) : isDirty ? (
                                                    <span className="text-amber-600 font-medium">● Unsaved changes</span>
                                                ) : (
                                                    <span className="text-gray-400">Esc to close • ⌘↵ to save</span>
                                                )}
                                            </div>
                                            <div className="flex gap-3">
                                                <button
                                                    type="button"
                                                    className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 shadow-sm hover:bg-gray-50 focus:outline-none transition-colors"
                                                    onClick={handleClose}
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    type="submit"
                                                    disabled={isSubmitting}
                                                    className="inline-flex justify-center items-center rounded-lg border border-transparent bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow-lg hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                                                >
                                                    {isSubmitting ? (
                                                        <>
                                                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                                                            Saving...
                                                        </>
                                                    ) : (
                                                        isEditMode ? 'Update Patient' : 'Create Patient'
                                                    )}
                                                </button>
                                            </div>
                                        </div>
                                    </form>
                                </Dialog.Panel>
                            </Transition.Child>
                        </div>
                    </div>
                </div>
            </Dialog>
        </Transition.Root >
    );
}
