"use client";

import { useState, useEffect } from "react";
import { useOnboarding } from "@/contexts/OnboardingContext";
import { useRouter } from "next/navigation";
import { FiInfo, FiArrowRight, FiHome, FiMapPin, FiType, FiPhone, FiMail, FiUser, FiFileText, FiShield, FiRefreshCw } from "react-icons/fi";
import OnboardingCard from "@/components/onboarding/OnboardingCard";
import AssetUploader from "@/components/store/profile/AssetUploader";
import { useKeyboardNavigation } from "@/hooks/useKeyboardNavigation";
import { useAuthStore } from "@/lib/store/auth-store";

const INDIAN_STATES = [
    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
    "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka",
    "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
    "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
    "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
    "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry"
];



export default function Step1Page() {
    const { state, updateStoreIdentity, setCurrentStep, markStepComplete, canNavigateToStep } = useOnboarding();
    const { user: currentUser } = useAuthStore();
    const router = useRouter();

    useEffect(() => {
        // Validate navigation - redirect back if trying to skip ahead
        if (!canNavigateToStep(1)) {
            // Find first incomplete step
            for (let step = 1; step <= 10; step++) {
                if (!state.completedSteps.includes(step)) {
                    router.replace(`/onboarding/step-${step}`);
                    return;
                }
            }
        }
        
        if (state.currentStep !== 1) {
            setCurrentStep(1);
        }
    }, [state.currentStep, state.completedSteps, setCurrentStep, canNavigateToStep, router]);

    const [formData, setFormData] = useState({
        storeName: (state.data.storeIdentity as any).storeName || (state.data.storeIdentity as any).pharmacyName || (state.data.storeIdentity as any).displayName || "",
        address: state.data.storeIdentity.address || "",
        city: state.data.storeIdentity.city || "",
        pinCode: state.data.storeIdentity.pinCode || "",
        state: state.data.storeIdentity.state || "",
        landmark: state.data.storeIdentity.landmark || "",
        storeLogo: state.data.storeIdentity.storeLogo || "",
        phoneNumber: state.data.storeIdentity.phoneNumber || "",
        email: state.data.storeIdentity.email || "",
        ownerFirstName: state.data.storeIdentity.ownerFirstName || "",
        ownerLastName: state.data.storeIdentity.ownerLastName || "",
        profilePic: state.data.storeIdentity.profilePic || "",
        profileBio: state.data.storeIdentity.profileBio || "",
        approvalPin: state.data.storeIdentity.approvalPin || ""
    });

    const [errors, setErrors] = useState<Record<string, string>>({});
    const [isEditingName, setIsEditingName] = useState(false);

    // Enable enhanced keyboard navigation
    const { handleKeyDown } = useKeyboardNavigation();

    // Auto-fill from current user if empty
    useEffect(() => {
        if (currentUser) {
            setFormData(prev => {
                let changed = false;
                const next = { ...prev };
                if (!next.email && currentUser.email) {
                    next.email = currentUser.email;
                    changed = true;
                }
                if (!next.ownerFirstName && currentUser.firstName) {
                    next.ownerFirstName = currentUser.firstName;
                    changed = true;
                }
                if (!next.ownerLastName && currentUser.lastName) {
                    next.ownerLastName = currentUser.lastName;
                    changed = true;
                }
                return changed ? next : prev;
            });
        }
    }, [currentUser]);

    // Sync with context when data loads
    useEffect(() => {
        if (state.data.storeIdentity) {
            setFormData(prev => {
                const identity = state.data.storeIdentity as any;
                const next = {
                    ...prev,
                    storeName: identity.storeName || identity.pharmacyName || identity.displayName || prev.storeName,
                    address: state.data.storeIdentity.address || prev.address,
                    city: state.data.storeIdentity.city || prev.city,
                    pinCode: state.data.storeIdentity.pinCode || prev.pinCode,
                    state: state.data.storeIdentity.state || prev.state,
                    landmark: state.data.storeIdentity.landmark || prev.landmark,
                    storeLogo: state.data.storeIdentity.storeLogo || prev.storeLogo,
                    phoneNumber: state.data.storeIdentity.phoneNumber || prev.phoneNumber,
                    email: state.data.storeIdentity.email || prev.email,
                    ownerFirstName: state.data.storeIdentity.ownerFirstName || prev.ownerFirstName,
                    ownerLastName: state.data.storeIdentity.ownerLastName || prev.ownerLastName,
                    profilePic: state.data.storeIdentity.profilePic || prev.profilePic,
                    profileBio: state.data.storeIdentity.profileBio || prev.profileBio,
                    approvalPin: state.data.storeIdentity.approvalPin || prev.approvalPin
                };

                if (JSON.stringify(prev) === JSON.stringify(next)) {
                    return prev;
                }
                return next;
            });
        }
    }, [state.data.storeIdentity]);

    // Auto-save on field change
    useEffect(() => {
        const timer = setTimeout(() => {
            updateStoreIdentity(formData);
        }, 500);
        return () => clearTimeout(timer);
    }, [formData]);

    // Auto-detect state from PIN code
    useEffect(() => {
        if (formData.pinCode.length === 6) {
            // Simple PIN to state mapping (first 2 digits)
            const pinPrefix = formData.pinCode.substring(0, 2);
            const stateMap: Record<string, string> = {
                "11": "Delhi", "12": "Haryana", "13": "Punjab", "14": "Himachal Pradesh", "15": "Jammu and Kashmir",
                "16": "Chandigarh", "17": "Punjab", "18": "Haryana", "19": "Uttar Pradesh", "20": "Uttar Pradesh",
                "21": "Uttar Pradesh", "22": "Uttar Pradesh", "23": "Uttar Pradesh", "24": "Uttar Pradesh", "25": "Uttar Pradesh",
                "26": "Uttarakhand", "27": "Uttar Pradesh", "28": "Uttar Pradesh", "30": "Rajasthan", "31": "Rajasthan",
                "32": "Rajasthan", "33": "Rajasthan", "34": "Rajasthan", "35": "Gujarat", "36": "Gujarat",
                "37": "Gujarat", "38": "Gujarat", "39": "Gujarat", "40": "Maharashtra", "41": "Maharashtra",
                "42": "Maharashtra", "43": "Maharashtra", "44": "Maharashtra", "45": "Karnataka", "46": "Karnataka",
                "47": "Karnataka", "48": "Karnataka", "49": "Karnataka", "50": "Telangana", "51": "Andhra Pradesh",
                "52": "Andhra Pradesh", "53": "Andhra Pradesh", "56": "Karnataka", "57": "Karnataka", "58": "Karnataka",
                "59": "Karnataka", "60": "Tamil Nadu", "61": "Tamil Nadu", "62": "Tamil Nadu", "63": "Tamil Nadu",
                "64": "Tamil Nadu", "67": "Kerala", "68": "Kerala", "69": "Kerala", "70": "West Bengal",
                "71": "West Bengal", "72": "West Bengal", "73": "West Bengal", "74": "West Bengal", "75": "West Bengal",
                "76": "Odisha", "77": "Odisha", "78": "Assam", "79": "Assam", "80": "Bihar", "81": "Bihar",
                "82": "Bihar", "83": "Bihar", "84": "Bihar", "85": "Jharkhand", "86": "Jharkhand", "87": "Madhya Pradesh",
                "88": "Chhattisgarh"
            };

            const detectedState = stateMap[pinPrefix];
            if (detectedState && !formData.state) {
                setFormData(prev => ({ ...prev, state: detectedState }));
            }
        }
    }, [formData.pinCode]);

    // Auto-generate PIN helper
    const generateApprovalPin = () => {
        const pin = Math.floor(1000 + Math.random() * 9000).toString();
        setFormData(prev => ({ ...prev, approvalPin: pin }));
    };

    const validate = () => {
        const newErrors: Record<string, string> = {};

        // Trim all string values in formData for validation and storage
        const trimmedData = {
            ...formData,
            storeName: formData.storeName.trim(),
            address: formData.address.trim(),
            city: formData.city.trim(),
            landmark: formData.landmark.trim(),
            email: formData.email.trim(),
            ownerFirstName: (formData.ownerFirstName || "").trim(),
            ownerLastName: (formData.ownerLastName || "").trim(),
            profileBio: (formData.profileBio || "").trim()
        };

        if (!trimmedData.storeName || trimmedData.storeName.length < 3) {
            newErrors.storeName = "Store name must be at least 3 characters";
        } else if (trimmedData.storeName.length > 100) {
            newErrors.storeName = "Store name cannot exceed 100 characters";
        }

        if (!trimmedData.address || trimmedData.address.length < 10) {
            newErrors.address = "Please provide a complete address (min 10 characters)";
        } else if (trimmedData.address.length > 500) {
            newErrors.address = "Address is too long (max 500 characters)";
        }

        if (!trimmedData.city) {
            newErrors.city = "City is required";
        } else if (trimmedData.city.length > 50) {
            newErrors.city = "City name is too long";
        }

        if (!trimmedData.pinCode || !/^\d{6}$/.test(trimmedData.pinCode)) {
            newErrors.pinCode = "Please enter a valid 6-digit PIN code";
        }

        if (!trimmedData.state) {
            newErrors.state = "State is required";
        }

        if (!trimmedData.phoneNumber) {
            newErrors.phoneNumber = "Phone number is required";
        } else if (trimmedData.phoneNumber.length !== 10) {
            newErrors.phoneNumber = "Phone number must be exactly 10 digits";
        } else if (!/^[6-9]\d{9}$/.test(trimmedData.phoneNumber)) {
            newErrors.phoneNumber = "Phone number must start with 6, 7, 8, or 9";
        }

        if (!trimmedData.email) {
            newErrors.email = "Store email is required";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedData.email)) {
            newErrors.email = "Please enter a valid email address";
        }

        if (!trimmedData.ownerFirstName || trimmedData.ownerFirstName.length < 2) {
            newErrors.ownerFirstName = "First name is required";
        }

        if (!trimmedData.ownerLastName || trimmedData.ownerLastName.length < 1) {
            newErrors.ownerLastName = "Last name is required";
        }

        if (!trimmedData.approvalPin || trimmedData.approvalPin.length !== 4) {
            newErrors.approvalPin = "A 4-digit approval PIN is required";
        } else if (!/^\d{4}$/.test(trimmedData.approvalPin)) {
            newErrors.approvalPin = "PIN must be numeric";
        }


        setErrors(newErrors);

        // Update state with trimmed data if valid
        if (Object.keys(newErrors).length === 0) {
            setFormData(trimmedData);
            return true;
        }
        return false;
    };

    const handleNext = () => {
        if (validate()) {
            updateStoreIdentity(formData);
            markStepComplete(1);
            router.push("/onboarding/step-2");
        }
    };

    return (
        <OnboardingCard
            title="Store Identity Setup"
            description="Let's start by setting up your pharmacy's basic information"
            icon={<FiHome size={28} />}
        >
            <div
                className="space-y-6"
                onKeyDown={handleKeyDown}
            >
                {/* Store Name */}
                <div className="group">
                    <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1 flex justify-between">
                        <span>Store Name <span className="text-red-500">*</span></span>
                        <span className={`text-[10px] ${formData.storeName.length > 90 ? 'text-amber-500' : 'text-gray-400'}`}>
                            {formData.storeName.length}/100
                        </span>
                    </label>
                    <div className="relative transition-all duration-200 focus-within:ring-2 focus-within:ring-emerald-500/20 rounded-xl">
                        <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-emerald-500 transition-colors">
                            <FiHome size={18} />
                        </div>
                        <input
                            type="text"
                            value={formData.storeName}
                            onChange={(e) => setFormData({ ...formData, storeName: e.target.value })}
                            maxLength={100}
                            className={`w-full pl-11 pr-4 py-3 bg-gray-50 border rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white transition-all text-sm text-gray-900 placeholder:text-gray-400 ${errors.storeName ? "border-red-500" : "border-gray-200"}`}
                            placeholder="e.g., Hope Medical Store"
                        />
                    </div>
                    {errors.storeName && <p className="mt-1 ml-1 text-xs text-red-500">{errors.storeName}</p>}
                    <p className="mt-1 ml-1 text-xs text-gray-500">This name will appear on invoices, receipts, and all official documents</p>
                </div>


                {/* Phone Number */}
                <div className="group">
                    <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">
                        Phone Number <span className="text-red-500">*</span>
                        <span className="ml-2 text-xs font-normal text-gray-400">
                            ({formData.phoneNumber.length}/10 digits)
                        </span>
                    </label>
                    <div className="relative transition-all duration-200 focus-within:ring-2 focus-within:ring-emerald-500/20 rounded-xl">
                        <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-emerald-500 transition-colors">
                            <FiPhone size={18} />
                        </div>
                        <div className="absolute left-11 top-1/2 -translate-y-1/2 text-gray-500 font-medium text-sm border-r border-gray-200 pr-2">
                            +91
                        </div>
                        <input
                            type="tel"
                            value={formData.phoneNumber}
                            onChange={(e) => {
                                const val = e.target.value.replace(/\D/g, "").slice(0, 10);
                                setFormData({ ...formData, phoneNumber: val });
                            }}
                            placeholder="9876543210"
                            maxLength={10}
                            className={`w-full pl-24 pr-16 py-3 bg-gray-50 border rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white transition-all text-sm text-gray-900 placeholder:text-gray-400 ${errors.phoneNumber ? "border-red-500" : formData.phoneNumber.length === 10 ? "border-emerald-500" : "border-gray-200"}`}
                        />
                        {formData.phoneNumber.length === 10 && !errors.phoneNumber && (
                            <div className="absolute right-4 top-1/2 -translate-y-1/2 text-emerald-500">
                                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                </svg>
                            </div>
                        )}
                    </div>
                    {errors.phoneNumber && <p className="mt-1 ml-1 text-xs text-red-500">{errors.phoneNumber}</p>}
                    {!errors.phoneNumber && formData.phoneNumber.length > 0 && formData.phoneNumber.length < 10 && (
                        <p className="mt-1 ml-1 text-xs text-amber-600">Enter {10 - formData.phoneNumber.length} more digit{10 - formData.phoneNumber.length !== 1 ? 's' : ''}</p>
                    )}
                </div>

                {/* Store Email */}
                <div className="group">
                    <div className="flex justify-between items-center mb-1.5 ml-1">
                        <label className="text-gray-700 text-xs font-semibold">
                            Pharmacy Business Email <span className="text-red-500">*</span>
                        </label>
                        {currentUser?.email && (
                            <div className="flex items-center gap-1.5 cursor-pointer" onClick={() => setFormData({ ...formData, email: currentUser.email })}>
                                <div className={`w-3 h-3 rounded-full border flex items-center justify-center ${formData.email.toLowerCase() === currentUser.email.toLowerCase() ? 'bg-emerald-500 border-emerald-500' : 'border-gray-300'}`}>
                                    {formData.email.toLowerCase() === currentUser.email.toLowerCase() && <div className="w-1 h-1 bg-white rounded-full" />}
                                </div>
                                <span className="text-[10px] text-gray-500 hover:text-emerald-600 transition-colors">Same as registration</span>
                            </div>
                        )}
                    </div>
                    <div className="relative transition-all duration-200 focus-within:ring-2 focus-within:ring-emerald-500/20 rounded-xl">
                        <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-emerald-500 transition-colors">
                            <FiMail size={18} />
                        </div>
                        <input
                            type="email"
                            value={formData.email}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                            placeholder="pharmacy@example.com"
                            className={`w-full pl-11 pr-4 py-3 bg-gray-50 border rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white transition-all text-sm text-gray-900 placeholder:text-gray-400 ${errors.email ? "border-red-500" : "border-gray-200"}`}
                        />
                    </div>
                    {errors.email && <p className="mt-1 ml-1 text-xs text-red-500">{errors.email}</p>}
                    <p className="mt-1 ml-1 text-xs text-gray-500">Business communications and invoices will be sent here</p>
                </div>

                {/* Address */}
                <div className="group">
                    <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1 flex justify-between">
                        <span>Complete Address <span className="text-red-500">*</span></span>
                        <span className={`text-[10px] ${formData.address.length > 450 ? 'text-amber-500' : 'text-gray-400'}`}>
                            {formData.address.length}/500
                        </span>
                    </label>
                    <div className="relative transition-all duration-200 focus-within:ring-2 focus-within:ring-emerald-500/20 rounded-xl">
                        <div className="absolute left-4 top-4 text-gray-400 group-focus-within:text-emerald-500 transition-colors">
                            <FiMapPin size={18} />
                        </div>
                        <textarea
                            value={formData.address}
                            onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                            placeholder="Building number, street name, area..."
                            rows={3}
                            maxLength={500}
                            className={`w-full pl-11 pr-4 py-3 bg-gray-50 border rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white transition-all text-sm text-gray-900 placeholder:text-gray-400 ${errors.address ? "border-red-500" : "border-gray-200"}`}
                        />
                    </div>
                    {errors.address && <p className="mt-1 ml-1 text-xs text-red-500">{errors.address}</p>}
                </div>

                {/* City, PIN, State */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="group">
                        <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">
                            City <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            value={formData.city}
                            onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                            placeholder="Mumbai"
                            maxLength={50}
                            className={`w-full px-4 py-3 bg-gray-50 border rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white transition-all text-sm text-gray-900 placeholder:text-gray-400 ${errors.city ? "border-red-500" : "border-gray-200"}`}
                        />
                        {errors.city && <p className="mt-1 ml-1 text-xs text-red-500">{errors.city}</p>}
                    </div>

                    <div className="group">
                        <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">
                            PIN Code <span className="text-red-500">*</span>
                            <span className="ml-2 text-xs font-normal text-gray-400">
                                ({formData.pinCode.length}/6 digits)
                            </span>
                        </label>
                        <div className="relative">
                            <input
                                type="text"
                                value={formData.pinCode}
                                onChange={(e) => setFormData({ ...formData, pinCode: e.target.value.replace(/\D/g, "").slice(0, 6) })}
                                placeholder="400001"
                                maxLength={6}
                                className={`w-full px-4 py-3 bg-gray-50 border rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white transition-all text-sm text-gray-900 placeholder:text-gray-400 ${errors.pinCode ? "border-red-500" : formData.pinCode.length === 6 ? "border-emerald-500" : "border-gray-200"}`}
                            />
                            {formData.pinCode.length === 6 && !errors.pinCode && (
                                <div className="absolute right-4 top-1/2 -translate-y-1/2 text-emerald-500">
                                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                    </svg>
                                </div>
                            )}
                        </div>
                        {errors.pinCode && <p className="mt-1 ml-1 text-xs text-red-500">{errors.pinCode}</p>}
                        {!errors.pinCode && formData.pinCode.length > 0 && formData.pinCode.length < 6 && (
                            <p className="mt-1 ml-1 text-xs text-amber-600">Enter {6 - formData.pinCode.length} more digit{6 - formData.pinCode.length !== 1 ? 's' : ''}</p>
                        )}
                    </div>

                    <div className="group">
                        <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">
                            State <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                            <select
                                value={formData.state}
                                onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                                className={`w-full px-4 py-3 bg-gray-50 border rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white transition-all text-sm text-gray-900 appearance-none ${errors.state ? "border-red-500" : "border-gray-200"}`}
                            >
                                <option value="">Select state</option>
                                {INDIAN_STATES.map((state) => (
                                    <option key={state} value={state}>{state}</option>
                                ))}
                            </select>
                            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                            </div>
                        </div>
                        {errors.state && <p className="mt-1 ml-1 text-xs text-red-500">{errors.state}</p>}
                    </div>
                </div>

                {/* Landmark */}
                <div className="group">
                    <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1 flex justify-between">
                        <span>Landmark <span className="text-gray-400 font-normal">(Optional)</span></span>
                        <span className={`text-[10px] ${formData.landmark.length >= 100 ? 'text-red-500' : 'text-gray-400'}`}>
                            {formData.landmark.length}/100
                        </span>
                    </label>
                    <input
                        type="text"
                        value={formData.landmark}
                        onChange={(e) => setFormData({ ...formData, landmark: e.target.value })}
                        placeholder="Near City Hospital"
                        maxLength={100}
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white transition-all text-sm text-gray-900 placeholder:text-gray-400"
                    />
                </div>

                {/* Personal Profile Setup */}
                <div className="pt-6 border-t border-gray-100">
                    <div className="flex items-center gap-2 mb-6">
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                            <FiUser size={18} />
                        </div>
                        <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">Personal Profile Setup</h3>
                    </div>

                    {isEditingName ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6 relative">
                            <div className="group">
                                <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">
                                    First Name <span className="text-red-500">*</span>
                                </label>
                                <div className="relative transition-all duration-200 focus-within:ring-2 focus-within:ring-emerald-500/20 rounded-xl">
                                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-emerald-500 transition-colors">
                                        <FiUser size={18} />
                                    </div>
                                    <input
                                        type="text"
                                        value={formData.ownerFirstName}
                                        onChange={(e) => setFormData({ ...formData, ownerFirstName: e.target.value })}
                                        className={`w-full pl-11 pr-4 py-3 bg-gray-50 border rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white transition-all text-sm text-gray-900 placeholder:text-gray-400 ${errors.ownerFirstName ? "border-red-500" : "border-gray-200"}`}
                                        placeholder="e.g. John"
                                    />
                                </div>
                                {errors.ownerFirstName && <p className="mt-1 ml-1 text-xs text-red-500">{errors.ownerFirstName}</p>}
                            </div>

                            <div className="group">
                                <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1 flex justify-between">
                                    <span>Last Name <span className="text-red-500">*</span></span>
                                    <button
                                        type="button"
                                        onClick={() => setIsEditingName(false)}
                                        className="text-[10px] text-emerald-600 font-medium hover:text-emerald-700"
                                    >
                                        Done
                                    </button>
                                </label>
                                <div className="relative transition-all duration-200 focus-within:ring-2 focus-within:ring-emerald-500/20 rounded-xl">
                                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-emerald-500 transition-colors">
                                        <FiUser size={18} />
                                    </div>
                                    <input
                                        type="text"
                                        value={formData.ownerLastName}
                                        onChange={(e) => setFormData({ ...formData, ownerLastName: e.target.value })}
                                        className={`w-full pl-11 pr-4 py-3 bg-gray-50 border rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white transition-all text-sm text-gray-900 placeholder:text-gray-400 ${errors.ownerLastName ? "border-red-500" : "border-gray-200"}`}
                                        placeholder="e.g. Doe"
                                    />
                                </div>
                                {errors.ownerLastName && <p className="mt-1 ml-1 text-xs text-red-500">{errors.ownerLastName}</p>}
                            </div>
                        </div>
                    ) : (
                        <div className="flex justify-between items-center bg-gray-50 p-4 rounded-xl border border-gray-100 mb-6">
                            <div className="flex items-center gap-3">
                                {formData.profilePic ? (
                                    <img 
                                        src={formData.profilePic} 
                                        alt="Profile" 
                                        className="w-10 h-10 rounded-full object-cover border-2 border-emerald-100"
                                    />
                                ) : (
                                    <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold text-lg">
                                        {formData.ownerFirstName?.charAt(0)?.toUpperCase() || currentUser?.firstName?.charAt(0)?.toUpperCase() || 'U'}
                                    </div>
                                )}
                                <div>
                                    <p className="text-sm font-bold text-gray-900">
                                        {formData.ownerFirstName} {formData.ownerLastName}
                                    </p>
                                    <p className="text-xs text-gray-500">
                                        {formData.storeName ? `${formData.storeName} • Store Owner` : 'Store Owner'}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsEditingName(true)}
                                className="px-3 py-1.5 text-xs font-medium text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors border border-emerald-100"
                            >
                                Edit Details
                            </button>
                        </div>
                    )}

                    <div className="group mb-6">
                        <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1 flex justify-between">
                            <span>Approval PIN <span className="text-red-500">*</span></span>
                            <span className="text-[10px] text-gray-400 font-normal opacity-80">Used for authorizing sensitive actions</span>
                        </label>
                        <div className="flex gap-2">
                            <div className="relative flex-1 transition-all duration-200 focus-within:ring-2 focus-within:ring-emerald-500/20 rounded-xl">
                                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-emerald-500 transition-colors">
                                    <FiShield className="w-[18px] h-[18px]" />
                                </div>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    value={formData.approvalPin || ''}
                                    onChange={(e) => {
                                        const val = e.target.value.replace(/\D/g, "").slice(0, 4);
                                        setFormData({ ...formData, approvalPin: val });
                                    }}
                                    className={`w-full pl-11 pr-4 py-3 bg-gray-50 border rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white transition-all text-sm text-gray-900 placeholder:text-gray-400 font-mono tracking-widest ${errors.approvalPin ? "border-red-500" : "border-gray-200"}`}
                                    placeholder="••••"
                                    autoComplete="off"
                                />
                            </div>
                            <button
                                onClick={generateApprovalPin}
                                className="px-4 py-3 bg-emerald-50 text-emerald-600 border border-emerald-100 rounded-xl font-medium hover:bg-emerald-100 transition-colors flex items-center gap-2 group-active:scale-95 transform transition-transform"
                                title="Generate Random PIN"
                                type="button"
                            >
                                <FiRefreshCw size={18} />
                            </button>
                        </div>
                        {errors.approvalPin && <p className="mt-1 ml-1 text-xs text-red-500">{errors.approvalPin}</p>}
                        {!errors.approvalPin && formData.approvalPin && formData.approvalPin.length >= 1 && formData.approvalPin.length < 4 && (
                            <p className="mt-1 ml-1 text-xs text-amber-600">Enter {4 - formData.approvalPin.length} more digit{4 - formData.approvalPin.length !== 1 ? 's' : ''}</p>
                        )}
                    </div>

                    <div className="flex flex-col md:flex-row gap-6 items-stretch">
                        {/* Profile Picture */}
                        <div className="flex-1 group flex flex-col">
                            <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">
                                Your Profile Picture <span className="text-gray-400 font-normal">(Optional)</span>
                            </label>
                            <div className="bg-white p-1 rounded-xl border border-gray-100 flex-1 flex flex-col justify-center min-h-[160px]">
                                <AssetUploader
                                    type="profile"
                                    currentUrl={formData.profilePic}
                                    onUploadComplete={(url) => setFormData({ ...formData, profilePic: url })}
                                    mode="onboarding"
                                />
                            </div>
                        </div>

                        {/* Profile Bio/Optional Details */}
                        <div className="flex-1 group flex flex-col">
                            <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1 flex justify-between">
                                <span>A Little About You <span className="text-gray-400 font-normal">(Optional)</span></span>
                                <span className={`text-[10px] ${formData.profileBio && formData.profileBio.length >= 100 ? 'text-amber-500' : 'text-gray-400'}`}>
                                    {formData.profileBio?.length || 0}/200
                                </span>
                            </label>
                            <div className="relative transition-all duration-200 focus-within:ring-2 focus-within:ring-emerald-500/20 rounded-xl flex-1 flex flex-col">
                                <div className="absolute left-4 top-4 text-gray-400 group-focus-within:text-emerald-500 transition-colors">
                                    <FiFileText size={18} />
                                </div>
                                <textarea
                                    value={formData.profileBio}
                                    onChange={(e) => setFormData({ ...formData, profileBio: e.target.value })}
                                    placeholder="Pharmacist with 10 years experience..."
                                    className="w-full pl-11 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:bg-white transition-all text-sm text-gray-900 placeholder:text-gray-400 flex-1 min-h-[160px] resize-none"
                                    maxLength={200}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Store Logo */}
                <div className="pt-6 border-t border-gray-100">
                    <div className="flex items-center gap-2 mb-6">
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                            <FiType size={18} />
                        </div>
                        <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">Store Branding</h3>
                    </div>

                    <div className="group">
                        <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">
                            Store Logo <span className="text-gray-400 font-normal">(Optional)</span>
                        </label>
                        <div className="bg-white p-1 rounded-xl">
                            <AssetUploader
                                type="logo"
                                currentUrl={formData.storeLogo}
                                onUploadComplete={(url) => setFormData({ ...formData, storeLogo: url })}
                                mode="onboarding"
                            />
                        </div>
                    </div>
                </div>

                {/* Info Box */}
                <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-4 flex gap-3">
                    <FiInfo className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />
                    <div className="text-sm text-blue-700">
                        <strong className="font-semibold">Why do we need this?</strong>
                        <p className="mt-1 text-blue-600/80 leading-relaxed">This information will be used on invoices, labels, receipts, and for compliance purposes. Your state will be auto-detected from the PIN code.</p>
                    </div>
                </div>

                {/* Navigation */}
                <div className="pt-4 flex justify-end">
                    <button
                        onClick={handleNext}
                        className="px-8 py-3.5 rounded-xl font-semibold transition-all flex items-center gap-2 bg-emerald-500 text-white hover:bg-emerald-600 shadow-lg shadow-emerald-500/30 hover:shadow-emerald-500/40 transform hover:-translate-y-0.5 active:translate-y-0"
                    >
                        Continue to Licensing
                        <FiArrowRight className="w-5 h-5" />
                    </button>
                </div>
            </div>
        </OnboardingCard>
    );
}
