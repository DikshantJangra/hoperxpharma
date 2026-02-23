"use client";

import { useState, useEffect } from "react";
import { useOnboarding } from "@/contexts/OnboardingContext";
import { useRouter } from "next/navigation";
import { FiArrowRight, FiArrowLeft, FiTruck, FiPlus, FiUser, FiPhone, FiTag, FiFileText, FiEdit2, FiTrash2, FiMail, FiMapPin, FiCreditCard, FiDatabase } from "react-icons/fi";
import OnboardingCard from "@/components/onboarding/OnboardingCard";

const INDIAN_STATES = [
    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
    "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka",
    "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram",
    "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
    "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
    "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry"
];

export default function Step5Page() {
    const { state, addSupplier, removeSupplier, setCurrentStep, markStepComplete } = useOnboarding();
    const router = useRouter();

    const [showForm, setShowForm] = useState(state.data.suppliers.length === 0);
    const [editIndex, setEditIndex] = useState<number | null>(null);
    const [formData, setFormData] = useState({
        name: "",
        phone: "",
        email: "",
        category: "Distributor",
        gstin: "",
        dlNumber: "",
        pan: "",
        addressLine1: "",
        addressLine2: "",
        city: "",
        state: "",
        pinCode: "",
        deliveryArea: "",
        creditTerms: "Net 30",
        creditLimit: ""
    });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [showOptionalFields, setShowOptionalFields] = useState(false);

    // Validation functions
    const validatePhone = (phone: string) => {
        if (!phone) return "Phone number is required";
        const cleanPhone = phone.replace(/[\s\-()]/g, '').replace(/^(\+91|91|0)/, '');
        if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
            return "Valid 10-digit Indian mobile number is required (starting with 6-9)";
        }
        return "";
    };

    const validateEmail = (email: string) => {
        if (!email) return ""; // Email is optional
        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
        return emailRegex.test(email) ? "" : "Please enter a valid email address";
    };

    const validateGSTIN = (gstin: string) => {
        if (!gstin) return ""; // GSTIN is optional
        const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
        return gstin.length === 15 && gstinRegex.test(gstin) ? "" : "Invalid GSTIN format (e.g., 27AAAAA0000A1Z5)";
    };

    const validatePAN = (pan: string) => {
        if (!pan) return ""; // PAN is optional
        const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
        return pan.length === 10 && panRegex.test(pan) ? "" : "Invalid PAN format (e.g., ABCDE1234F)";
    };

    const validatePinCode = (pinCode: string) => {
        if (!pinCode) return ""; // PIN is optional
        const pinRegex = /^[0-9]{6}$/;
        return pinRegex.test(pinCode) ? "" : "PIN code must be exactly 6 digits";
    };

    const handleFieldChange = (field: string, value: string) => {
        setFormData({ ...formData, [field]: value });
        // Clear error when user starts typing
        if (errors[field]) {
            setErrors(prev => {
                const newErrors = { ...prev };
                delete newErrors[field];
                return newErrors;
            });
        }
    };

    useEffect(() => {
        setCurrentStep(5);
    }, [setCurrentStep]);

    // Auto-detect state from PIN code
    useEffect(() => {
        if (formData.pinCode.length === 6) {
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

    const handleAdd = () => {
        const newErrors: Record<string, string> = {};

        // Required field validations with trimming
        const trimmedData = {
            ...formData,
            name: formData.name.trim(),
            phone: formData.phone.trim(),
            email: formData.email.trim(),
            addressLine1: formData.addressLine1.trim(),
            addressLine2: formData.addressLine2.trim(),
            city: formData.city.trim(),
            deliveryArea: formData.deliveryArea.trim(),
            contactName: formData.name.trim(), // Use supplier name as contact name
            whatsapp: formData.phone.trim() // Use phone as WhatsApp
        };

        if (!trimmedData.name) {
            newErrors.name = "Supplier name is required";
        } else if (trimmedData.name.length > 100) {
            newErrors.name = "Name is too long";
        }

        const phoneError = validatePhone(trimmedData.phone);
        if (phoneError) {
            newErrors.phone = phoneError;
        }

        // Optional field validations
        const emailError = validateEmail(trimmedData.email);
        if (emailError) newErrors.email = emailError;

        const gstinError = validateGSTIN(trimmedData.gstin);
        if (gstinError) newErrors.gstin = gstinError;

        const panError = validatePAN(trimmedData.pan);
        if (panError) newErrors.pan = panError;

        const pinCodeError = validatePinCode(trimmedData.pinCode);
        if (pinCodeError) newErrors.pinCode = pinCodeError;

        if (trimmedData.addressLine1.length > 255) newErrors.addressLine1 = "Address is too long";
        if (trimmedData.addressLine2.length > 255) newErrors.addressLine2 = "Address is too long";
        if (trimmedData.city.length > 100) newErrors.city = "City name is too long";
        if (trimmedData.deliveryArea.length > 255) newErrors.deliveryArea = "Area name is too long";

        if (trimmedData.deliveryArea.length > 255) newErrors.deliveryArea = "Area name is too long";

        // Check for duplicates
        const isDuplicateName = state.data.suppliers.some((s, i) =>
            s.name.toLowerCase() === trimmedData.name.toLowerCase() && i !== editIndex
        );
        if (isDuplicateName) {
            newErrors.name = "Supplier with this name already exists";
        }

        const isDuplicatePhone = state.data.suppliers.some((s, i) =>
            s.phone === trimmedData.phone && i !== editIndex
        );
        if (isDuplicatePhone) {
            newErrors.phone = "Supplier with this phone number already exists";
        }

        if (trimmedData.gstin) {
            const isDuplicateGST = state.data.suppliers.some((s, i) =>
                s.gstin === trimmedData.gstin && i !== editIndex
            );
            if (isDuplicateGST) {
                newErrors.gstin = "Supplier with this GSTIN already exists";
            }
        }

        if (Object.keys(newErrors).length > 0) {
            setErrors(newErrors);
            return;
        }

        if (editIndex !== null) {
            removeSupplier(editIndex);
            addSupplier(trimmedData);
            setEditIndex(null);
        } else {
            addSupplier(trimmedData);
        }

        // Reset form
        setFormData({
            name: "",
            phone: "",
            email: "",
            category: "Distributor",
            gstin: "",
            dlNumber: "",
            pan: "",
            addressLine1: "",
            addressLine2: "",
            city: "",
            state: "",
            pinCode: "",
            deliveryArea: "",
            creditTerms: "Net 30",
            creditLimit: ""
        });
        setErrors({});
        setShowForm(false);
        setShowOptionalFields(false);
    };

    const handleEdit = (index: number) => {
        const supplier = state.data.suppliers[index];
        setFormData({
            name: supplier.name || "",
            phone: supplier.phone || "",
            email: supplier.email || "",
            category: supplier.category || "Distributor",
            gstin: supplier.gstin || "",
            dlNumber: supplier.dlNumber || "",
            pan: supplier.pan || "",
            addressLine1: supplier.addressLine1 || "",
            addressLine2: supplier.addressLine2 || "",
            city: supplier.city || "",
            state: supplier.state || "",
            pinCode: supplier.pinCode || "",
            deliveryArea: supplier.deliveryArea || "",
            creditTerms: supplier.creditTerms || "Net 30",
            creditLimit: supplier.creditLimit || ""
        });
        setErrors({});
        setEditIndex(index);
        setShowForm(true);
        setShowOptionalFields(true); // Show all fields when editing
    };

    const handleDelete = (index: number) => {
        if (confirm('Are you sure you want to remove this supplier?')) {
            removeSupplier(index);
        }
    };

    const handleSkip = () => {
        markStepComplete(5);
        router.push("/onboarding/step-6");
    };

    const handleNext = () => {
        markStepComplete(5);
        router.push("/onboarding/step-6");
    };

    const handleBack = () => {
        router.push("/onboarding/step-4");
    };

    return (
        <OnboardingCard
            title="Supplier Setup"
            description="Add your suppliers (optional - you can add more details later)"
            icon={<FiTruck size={28} />}
        >
            <div className="space-y-6">
                {/* Bulk Import Info Tip */}
                <div className="bg-emerald-50/50 border border-emerald-100 rounded-2xl p-4 flex items-start gap-4 animate-fade-in">
                    <div className="w-10 h-10 bg-white rounded-xl shadow-sm flex items-center justify-center text-emerald-500 shrink-0">
                        <FiDatabase size={20} />
                    </div>
                    <div>
                        <div className="text-sm font-bold text-emerald-900 leading-tight">Smart Import Available</div>
                        <p className="text-[11px] text-emerald-700 mt-1 leading-relaxed">
                            Add a few key suppliers here. If you have a large list, you can skip this and bulk import everything <strong>Step 9 (Smart Import)</strong>.
                        </p>
                    </div>
                </div>

                {/* Supplier List */}
                {state.data.suppliers.length > 0 && (
                    <div className="space-y-3 animate-fade-in-up">
                        {state.data.suppliers.map((supplier, idx) => (
                            <div key={idx} className="p-4 bg-gray-50 rounded-xl border border-gray-100 flex items-center justify-between group hover:border-emerald-200 transition-colors">
                                <div>
                                    <div className="font-semibold text-gray-900 flex items-center gap-2">
                                        <FiUser className="text-emerald-500" size={16} />
                                        {supplier.name}
                                    </div>
                                    <div className="text-sm text-gray-500 mt-1 flex items-center gap-3 flex-wrap">
                                        <span className="flex items-center gap-1"><FiUser size={12} /> {supplier.contactName}</span>
                                        <span className="w-1 h-1 bg-gray-300 rounded-full"></span>
                                        <span className="flex items-center gap-1"><FiPhone size={12} /> {supplier.phone}</span>
                                        {supplier.email && (
                                            <>
                                                <span className="w-1 h-1 bg-gray-300 rounded-full"></span>
                                                <span className="flex items-center gap-1"><FiMail size={12} /> {supplier.email}</span>
                                            </>
                                        )}
                                        {supplier.city && supplier.state && (
                                            <>
                                                <span className="w-1 h-1 bg-gray-300 rounded-full"></span>
                                                <span className="flex items-center gap-1"><FiMapPin size={12} /> {supplier.city}, {supplier.state}</span>
                                            </>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => handleEdit(idx)}
                                        className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                        title="Edit"
                                    >
                                        <FiEdit2 size={16} />
                                    </button>
                                    <button
                                        onClick={() => handleDelete(idx)}
                                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                        title="Delete"
                                    >
                                        <FiTrash2 size={16} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* Add Supplier Form */}
                {showForm ? (
                    <div className="bg-gray-50 rounded-xl p-5 border border-gray-100 animate-fade-in-up">
                        <div className="space-y-6" onKeyDown={(e) => {
                            if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type !== 'submit') {
                                e.preventDefault();
                                const form = e.currentTarget;
                                const inputs = Array.from(form.querySelectorAll('input, select, textarea'));
                                const currentIndex = inputs.indexOf(e.target as HTMLElement);
                                const nextInput = inputs[currentIndex + 1] as HTMLElement;
                                if (nextInput) nextInput.focus();
                            }
                        }}>
                            {/* Section 1: Basic Information */}
                            <div>
                                <h3 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4 pb-2 border-b border-gray-200">
                                    Basic Information
                                </h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="group">
                                        <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">Supplier Name <span className="text-red-500">*</span></label>
                                        <div className="relative transition-all duration-200 focus-within:ring-2 focus-within:ring-emerald-500/20 rounded-xl">
                                            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-emerald-500 transition-colors">
                                                <FiTruck size={18} />
                                            </div>
                                            <input
                                                type="text"
                                                value={formData.name}
                                                onChange={(e) => handleFieldChange('name', e.target.value)}
                                                maxLength={100}
                                                className={`w-full pl-11 pr-4 py-3 bg-white border rounded-xl focus:outline-none focus:border-emerald-500 transition-all text-sm text-gray-900 ${errors.name ? 'border-red-500' : 'border-gray-200'}`}
                                                placeholder="e.g. MediCore Distributors"
                                            />
                                        </div>
                                        {errors.name && <p className="text-xs text-red-500 mt-1 ml-1">{errors.name}</p>}
                                    </div>

                                    <div className="group">
                                        <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">Phone <span className="text-red-500">*</span></label>
                                        <div className="relative transition-all duration-200 focus-within:ring-2 focus-within:ring-emerald-500/20 rounded-xl">
                                            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-emerald-500 transition-colors">
                                                <FiPhone size={18} />
                                            </div>
                                            <input
                                                type="tel"
                                                value={formData.phone}
                                                onChange={(e) => {
                                                    const value = e.target.value.replace(/[^0-9]/g, '');
                                                    if (value.length <= 10) handleFieldChange('phone', value);
                                                }}
                                                className={`w-full pl-11 pr-4 py-3 bg-white border rounded-xl focus:outline-none transition-all text-sm text-gray-900 ${errors.phone ? 'border-red-500 focus:border-red-500' : 'border-gray-200 focus:border-emerald-500'}`}
                                                placeholder="9876543210"
                                                maxLength={10}
                                            />
                                        </div>
                                        {errors.phone && <p className="text-xs text-red-500 mt-1 ml-1">{errors.phone}</p>}
                                        <p className="text-xs text-gray-500 mt-1 ml-1">Will also be used for WhatsApp</p>
                                    </div>

                                    <div className="group">
                                        <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">Email</label>
                                        <div className="relative transition-all duration-200 focus-within:ring-2 focus-within:ring-emerald-500/20 rounded-xl">
                                            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-emerald-500 transition-colors">
                                                <FiMail size={18} />
                                            </div>
                                            <input
                                                type="email"
                                                value={formData.email}
                                                onChange={(e) => handleFieldChange('email', e.target.value)}
                                                className={`w-full pl-11 pr-4 py-3 bg-white border rounded-xl focus:outline-none focus:border-emerald-500 transition-all text-sm text-gray-900 ${errors.email ? 'border-red-500' : 'border-gray-200'}`}
                                                placeholder="supplier@example.com"
                                            />
                                        </div>
                                        {errors.email && <p className="text-xs text-red-500 mt-1 ml-1">{errors.email}</p>}
                                    </div>

                                    <div className="group">
                                        <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">Category</label>
                                        <div className="relative">
                                            <select
                                                value={formData.category}
                                                onChange={(e) => handleFieldChange('category', e.target.value)}
                                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-emerald-500 transition-all text-sm text-gray-900 appearance-none"
                                            >
                                                <option value="Distributor">Distributor</option>
                                                <option value="Manufacturer">Manufacturer</option>
                                                <option value="Wholesaler">Wholesaler</option>
                                            </select>
                                            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Show More Toggle */}
                            <button
                                type="button"
                                onClick={() => setShowOptionalFields(!showOptionalFields)}
                                className="w-full py-2.5 text-sm font-medium text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors flex items-center justify-center gap-2"
                            >
                                {showOptionalFields ? 'Hide' : 'Show'} Additional Details (Optional)
                                <svg className={`w-4 h-4 transition-transform ${showOptionalFields ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path>
                                </svg>
                            </button>

                            {/* Optional Fields */}
                            {showOptionalFields && (
                                <>
                                {/* Tax & Compliance */}
                                <div>
                                    <h3 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4 pb-2 border-b border-gray-200">
                                        Tax & Compliance
                                    </h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="group">
                                            <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">GSTIN</label>
                                            <input
                                                type="text"
                                                value={formData.gstin}
                                                onChange={(e) => handleFieldChange('gstin', e.target.value.toUpperCase())}
                                                className={`w-full px-4 py-3 bg-white border rounded-xl focus:outline-none focus:border-emerald-500 transition-all text-sm text-gray-900 ${errors.gstin ? 'border-red-500' : 'border-gray-200'}`}
                                                placeholder="27AAAAA0000A1Z5"
                                                maxLength={15}
                                            />
                                            {errors.gstin && <p className="text-xs text-red-500 mt-1 ml-1">{errors.gstin}</p>}
                                        </div>

                                        <div className="group">
                                            <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">Drug License No.</label>
                                            <input
                                                type="text"
                                                value={formData.dlNumber}
                                                onChange={(e) => handleFieldChange('dlNumber', e.target.value)}
                                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-emerald-500 transition-all text-sm text-gray-900"
                                                placeholder="DL/ABC/12345"
                                            />
                                        </div>

                                        <div className="group">
                                            <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">PAN</label>
                                            <input
                                                type="text"
                                                value={formData.pan}
                                                onChange={(e) => handleFieldChange('pan', e.target.value.toUpperCase())}
                                                className={`w-full px-4 py-3 bg-white border rounded-xl focus:outline-none focus:border-emerald-500 transition-all text-sm text-gray-900 ${errors.pan ? 'border-red-500' : 'border-gray-200'}`}
                                                placeholder="AAAAA0000A"
                                                maxLength={10}
                                            />
                                            {errors.pan && <p className="text-xs text-red-500 mt-1 ml-1">{errors.pan}</p>}
                                        </div>
                                    </div>
                                </div>

                                {/* Address */}
                                <div>
                                <h3 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4 pb-2 border-b border-gray-200">
                                    Address
                                </h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="md:col-span-2">
                                        <div className="flex justify-between items-center mb-1.5 ml-1">
                                            <label className="block text-gray-700 text-xs font-semibold">Address Line 1</label>
                                            <span className="text-[10px] text-gray-400 font-medium">{formData.addressLine1.length}/255</span>
                                        </div>
                                        <input
                                            type="text"
                                            value={formData.addressLine1}
                                            onChange={(e) => handleFieldChange('addressLine1', e.target.value)}
                                            maxLength={255}
                                            className={`w-full px-4 py-3 bg-white border rounded-xl focus:outline-none focus:border-emerald-500 transition-all text-sm text-gray-900 ${errors.addressLine1 ? 'border-red-500' : 'border-gray-200'}`}
                                            placeholder="Building, Street"
                                        />
                                    </div>

                                    <div className="md:col-span-2">
                                        <div className="flex justify-between items-center mb-1.5 ml-1">
                                            <label className="block text-gray-700 text-xs font-semibold">Address Line 2</label>
                                            <span className="text-[10px] text-gray-400 font-medium">{formData.addressLine2.length}/255</span>
                                        </div>
                                        <input
                                            type="text"
                                            value={formData.addressLine2}
                                            onChange={(e) => handleFieldChange('addressLine2', e.target.value)}
                                            maxLength={255}
                                            className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-emerald-500 transition-all text-sm text-gray-900"
                                            placeholder="Area, Landmark"
                                        />
                                    </div>

                                    <div>
                                        <div className="flex justify-between items-center mb-1.5 ml-1">
                                            <label className="block text-gray-700 text-xs font-semibold">City</label>
                                            <span className="text-[10px] text-gray-400 font-medium">{formData.city.length}/100</span>
                                        </div>
                                        <input
                                            type="text"
                                            value={formData.city}
                                            onChange={(e) => handleFieldChange('city', e.target.value)}
                                            maxLength={100}
                                            className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-emerald-500 transition-all text-sm text-gray-900"
                                            placeholder="Mumbai"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">PIN Code</label>
                                        <input
                                            type="text"
                                            value={formData.pinCode}
                                            onChange={(e) => {
                                                const value = e.target.value.replace(/[^0-9]/g, '');
                                                if (value.length <= 6) handleFieldChange('pinCode', value);
                                            }}
                                            className={`w-full px-4 py-3 bg-white border rounded-xl focus:outline-none focus:border-emerald-500 transition-all text-sm text-gray-900 ${errors.pinCode ? 'border-red-500' : 'border-gray-200'}`}
                                            placeholder="400001"
                                            maxLength={6}
                                        />
                                        {errors.pinCode && <p className="text-xs text-red-500 mt-1 ml-1">{errors.pinCode}</p>}
                                    </div>

                                    <div>
                                        <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">State</label>
                                        <div className="relative">
                                            <select
                                                value={formData.state}
                                                onChange={(e) => handleFieldChange('state', e.target.value)}
                                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-emerald-500 transition-all text-sm text-gray-900 appearance-none"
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
                                    </div>

                                    <div>
                                        <div className="flex justify-between items-center mb-1.5 ml-1">
                                            <label className="block text-gray-700 text-xs font-semibold">Delivery Area</label>
                                            <span className="text-[10px] text-gray-400 font-medium">{formData.deliveryArea.length}/255</span>
                                        </div>
                                        <input
                                            type="text"
                                            value={formData.deliveryArea}
                                            onChange={(e) => handleFieldChange('deliveryArea', e.target.value)}
                                            maxLength={255}
                                            className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-emerald-500 transition-all text-sm text-gray-900"
                                            placeholder="e.g. South Mumbai, Bandra"
                                        />
                                    </div>
                                </div>
                                </div>

                                {/* Business Terms */}
                                <div>
                                    <h3 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4 pb-2 border-b border-gray-200">
                                        Business Terms
                                    </h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="group">
                                            <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">Payment Terms</label>
                                            <div className="relative">
                                                <select
                                                    value={formData.creditTerms}
                                                    onChange={(e) => handleFieldChange('creditTerms', e.target.value)}
                                                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-emerald-500 transition-all text-sm text-gray-900 appearance-none"
                                                >
                                                    <option value="Net 0">Net 0 (Immediate)</option>
                                                    <option value="Net 7">Net 7 Days</option>
                                                    <option value="Net 15">Net 15 Days</option>
                                                    <option value="Net 30">Net 30 Days</option>
                                                    <option value="Net 45">Net 45 Days</option>
                                                    <option value="Net 60">Net 60 Days</option>
                                                </select>
                                                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="group">
                                            <label className="block text-gray-700 text-xs font-semibold mb-1.5 ml-1">Credit Limit (₹)</label>
                                            <div className="relative transition-all duration-200 focus-within:ring-2 focus-within:ring-emerald-500/20 rounded-xl">
                                                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-emerald-500 transition-colors">
                                                    <FiCreditCard size={18} />
                                                </div>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="1"
                                                    value={formData.creditLimit}
                                                    onChange={(e) => handleFieldChange('creditLimit', e.target.value)}
                                                    className="w-full pl-11 pr-4 py-3 bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-emerald-500 transition-all text-sm text-gray-900"
                                                    placeholder="50000"
                                                />
                                            </div>
                                            <p className="text-xs text-gray-500 mt-1 ml-1">Leave empty for no credit limit</p>
                                        </div>
                                    </div>
                                </div>
                                </>
                            )}

                            {/* Info Note */}
                            <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-3 text-xs text-blue-700">
                                <strong>Note:</strong> Only supplier name and phone are required. You can add more details later from the Suppliers page.
                            </div>

                            {/* Actions */}
                            <div className="flex gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowForm(false);
                                        setEditIndex(null);
                                        setErrors({});
                                    }}
                                    className="flex-1 px-4 py-3 border border-gray-200 text-gray-600 rounded-xl font-medium hover:bg-gray-100 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleAdd}
                                    className="flex-1 px-4 py-3 bg-emerald-500 text-white rounded-xl font-medium hover:bg-emerald-600 transition-colors shadow-lg shadow-emerald-500/20"
                                >
                                    {editIndex !== null ? 'Update Supplier' : 'Add Supplier'}
                                </button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <button
                        onClick={() => setShowForm(true)}
                        className="w-full px-4 py-4 border-2 border-dashed border-gray-200 text-gray-500 rounded-xl font-medium hover:border-emerald-500 hover:text-emerald-500 hover:bg-emerald-50/10 transition-all flex items-center justify-center gap-2 group"
                    >
                        <div className="w-8 h-8 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center group-hover:bg-emerald-100 group-hover:text-emerald-500 transition-colors">
                            <FiPlus size={18} />
                        </div>
                        Add Another Supplier
                    </button>
                )}

                {/* Navigation */}
                <div className="pt-4 flex justify-between items-center">
                    <button
                        type="button"
                        onClick={handleBack}
                        className="px-6 py-2.5 text-gray-500 font-medium hover:text-gray-700 hover:bg-gray-50 rounded-lg transition-colors flex items-center gap-2"
                    >
                        <FiArrowLeft className="w-4 h-4" />
                        Back
                    </button>
                    <div className="flex gap-3">
                        {state.data.suppliers.length === 0 && !showForm && (
                            <button
                                type="button"
                                onClick={handleSkip}
                                className="px-6 py-3 text-gray-500 font-medium hover:text-gray-700 hover:bg-gray-50 rounded-xl transition-colors"
                            >
                                Skip for Now
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={handleNext}
                            className="px-8 py-3.5 bg-emerald-500 text-white rounded-xl font-semibold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/30 hover:shadow-emerald-500/40 transform hover:-translate-y-0.5 active:translate-y-0 flex items-center gap-2"
                        >
                            Continue to POS
                            <FiArrowRight className="w-5 h-5" />
                        </button>
                    </div>
                </div>
            </div>
        </OnboardingCard>
    );
}
