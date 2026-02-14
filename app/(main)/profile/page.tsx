"use client";

import { useState, useEffect } from "react";
import { FiUser, FiMail, FiPhone, FiMapPin, FiBriefcase, FiCalendar, FiEdit2, FiSave, FiCamera, FiX, FiAward, FiClock, FiCheckCircle, FiLock, FiUnlock, FiShield } from "react-icons/fi";
import { HiOutlineShoppingBag } from "react-icons/hi";
import { toast } from "sonner";

import { useAuthStore } from "@/lib/store/auth-store";
import { userApi, getUserInitials, getStoreGSTIN } from "@/lib/api/user";
import { apiClient } from "@/lib/api/client";
import { useRouter } from "next/navigation";

import { usePremiumTheme } from "@/lib/hooks/usePremiumTheme";
import { useBillingState } from "@/lib/hooks/useBillingState";
import { BillingState } from "@/lib/constants/billing-states";

export default function ProfilePage() {
    const router = useRouter();
    const { isPremium } = usePremiumTheme();
    const { user, primaryStore, isAuthenticated, isLoading, refreshUserData } = useAuthStore();
    const { state: billingState, daysRemaining } = useBillingState();
    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [editedData, setEditedData] = useState({
        firstName: "",
        lastName: "",
        phoneNumber: ""
    });

    // Avatar upload state
    const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
    const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

    // User Statistics State
    const [userStats, setUserStats] = useState({
        daysSinceJoining: 0,
        totalSales: 0,
        prescriptionsVerified: 0,
        accuracyRate: 0,
        timeSavedHours: 0
    });

    // Password change state
    const [showPasswordChange, setShowPasswordChange] = useState(false);
    const [passwordData, setPasswordData] = useState({
        currentPassword: "",
        newPassword: "",
        confirmPassword: ""
    });
    const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);


    // Redirect if not authenticated
    useEffect(() => {
        if (!isLoading && !isAuthenticated) {
            router.replace('/login');
        }
    }, [isAuthenticated, isLoading, router]);

    // Initialize edited data when user loads
    useEffect(() => {
        if (user) {
            setEditedData({
                firstName: user.firstName || "",
                lastName: user.lastName || "",
                phoneNumber: user.phoneNumber || ""
            });
        }
    }, [user]);

    // Store edit state
    const [isEditingStore, setIsEditingStore] = useState(false);
    const [editedStoreData, setEditedStoreData] = useState({
        displayName: "",
        email: "",
        phoneNumber: "",
        gstin: "",
        dlNumber: "",
        dlNumberForm20: "",
        dlNumberForm21: "",
        pan: "",
        addressLine1: "",
        addressLine2: "",
        city: "",
        state: "",
        pinCode: ""
    });

    // Helper to render subscription badge based on status
    const renderSubscriptionBadge = () => {
        if (billingState === BillingState.PAID_ACTIVE) {
            return (
                <div className="flex items-center gap-1.5 px-3 py-1 bg-emerald-100 text-emerald-700 rounded-full border border-emerald-200">
                    <FiAward className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-bold uppercase tracking-wide">Pro Member</span>
                </div>
            );
        }

        if (billingState === BillingState.TRIAL_ACTIVE) {
            return (
                <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-700 rounded-full border border-amber-200" title={`${daysRemaining} days remaining`}>
                        <FiClock className="w-3.5 h-3.5" />
                        <span className="text-xs font-bold uppercase tracking-wide">Free Trial</span>
                    </div>
                    <button
                        onClick={() => router.push('/store/billing')}
                        className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 hover:underline flex items-center gap-1"
                    >
                        Upgrade Now &rarr;
                    </button>
                </div>
            );
        }

        if (billingState === BillingState.TRIAL_EXPIRED || billingState === BillingState.PAYMENT_OVERDUE) {
            return (
                <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 px-3 py-1 bg-rose-50 text-rose-700 rounded-full border border-rose-200">
                        <FiX className="w-3.5 h-3.5" />
                        <span className="text-xs font-bold uppercase tracking-wide">Plan Ended</span>
                    </div>
                    <button
                        onClick={() => router.push('/store/billing')}
                        className="text-xs font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
                    >
                        Renew Now &rarr;
                    </button>
                </div>
            );
        }

        // Default: Free Plan / No Plan
        return null;
    };

    // Initialize store data when primaryStore loads
    useEffect(() => {
        if (primaryStore) {
            let f20 = "";
            let f21 = "";

            // Check licenses array first (New System)
            if (primaryStore.licenses && primaryStore.licenses.length > 0) {
                const l20 = primaryStore.licenses.find((l: any) => l.type === 'Drug License (Form 20)');
                const l21 = primaryStore.licenses.find((l: any) => l.type === 'Drug License (Form 21)');
                if (l20) f20 = l20.number;
                if (l21) f21 = l21.number;
            }

            // Fallback to dlNumber parsing (Legacy System)
            if (!f20 && !f21 && primaryStore.dlNumber) {
                const parts = primaryStore.dlNumber.split(' | ');
                parts.forEach(part => {
                    if (part.startsWith('FORM 20: ')) f20 = part.replace('FORM 20: ', '');
                    if (part.startsWith('FORM 21: ')) f21 = part.replace('FORM 21: ', '');
                    // Handle old cases where it might be just the number without prefix
                    else if (!f20 && !f21) f20 = primaryStore.dlNumber || "";
                });
            }

            setEditedStoreData({
                displayName: primaryStore.displayName || "",
                email: primaryStore.email || "",
                phoneNumber: primaryStore.phoneNumber || "",
                gstin: primaryStore.gstin || "",
                dlNumber: primaryStore.dlNumber || "",
                dlNumberForm20: f20,
                dlNumberForm21: f21,
                pan: primaryStore.pan || "",
                addressLine1: primaryStore.addressLine1 || "",
                addressLine2: primaryStore.addressLine2 || "",
                city: primaryStore.city || "",
                state: primaryStore.state || "",
                pinCode: primaryStore.pinCode || ""
            });
        }
    }, [primaryStore]);

    // Initialize avatar from user profile if API fetch is pending/failed
    useEffect(() => {
        if (user?.faceDataUrl && !avatarUrl) {
            setAvatarUrl(user.faceDataUrl);
        }
    }, [user]);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await userApi.updateUserProfile(editedData);
            await refreshUserData();
            setIsEditing(false);
        } catch (error) {
            console.error('Failed to update profile:', error);
            alert('Failed to update profile. Please try again.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleSaveStore = async () => {
        setIsSaving(true);
        try {
            // Call store update API
            const response = await apiClient.patch(`/stores/${primaryStore?.id}`, editedStoreData);

            if (!response || response.success === false) {
                throw new Error(response?.message || 'Failed to update store');
            }

            await refreshUserData();
            setIsEditingStore(false);
        } catch (error) {
            console.error('Failed to update store:', error);
            alert('Failed to update store. Please try again.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleCancel = () => {
        if (user) {
            setEditedData({
                firstName: user.firstName || "",
                lastName: user.lastName || "",
                phoneNumber: user.phoneNumber || ""
            });
        }
        setIsEditing(false);
    };

    const handleCancelStore = () => {
        if (primaryStore) {
            let f20 = "";
            let f21 = "";
            if (primaryStore.dlNumber) {
                const parts = primaryStore.dlNumber.split(' | ');
                parts.forEach(part => {
                    if (part.startsWith('FORM 20: ')) f20 = part.replace('FORM 20: ', '');
                    if (part.startsWith('FORM 21: ')) f21 = part.replace('FORM 21: ', '');
                    else if (!f20 && !f21) f20 = primaryStore.dlNumber || "";
                });
            }
            setEditedStoreData({
                displayName: primaryStore.displayName || "",
                email: primaryStore.email || "",
                phoneNumber: primaryStore.phoneNumber || "",
                gstin: primaryStore.gstin || "",
                dlNumber: primaryStore.dlNumber || "",
                dlNumberForm20: f20,
                dlNumberForm21: f21,
                pan: primaryStore.pan || "",
                addressLine1: primaryStore.addressLine1 || "",
                addressLine2: primaryStore.addressLine2 || "",
                city: primaryStore.city || "",
                state: primaryStore.state || "",
                pinCode: primaryStore.pinCode || ""
            });
        }
        setIsEditingStore(false);
    };

    // Fetch user's avatar on mount
    useEffect(() => {
        const fetchAvatar = async () => {
            if (!user) return;

            try {
                console.log('[Avatar] Fetching avatar for user:', user.id);

                const response = await apiClient.get('/avatar/me');

                if (response) {
                    // apiClient returns the response body directly
                    const data = response;
                    console.log('[Avatar] Fetch response data:', data);

                    if (data.success && data.avatarUrl) {
                        console.log('[Avatar] Setting avatar URL:', data.avatarUrl);
                        setAvatarUrl(data.avatarUrl);
                    } else {
                        console.log('[Avatar] No avatar found for user');
                    }
                } else {
                    console.log('[Avatar] No avatar found (null response)');
                }
            } catch (error) {
                console.error('[Avatar] Failed to fetch avatar:', error);
            }
        };

        fetchAvatar();
    }, [user]);

    // Fetch user stats on mount
    useEffect(() => {
        const fetchStats = async () => {
            if (!user) return;
            try {
                const response = await apiClient.get('/users/me/stats');
                if (response && response.success) {
                    setUserStats(response.data);
                }
            } catch (error) {
                console.error('Failed to fetch user stats:', error);
            }
        };

        fetchStats();
    }, [user]);

    const handlePasswordChange = async (e: React.FormEvent) => {
        e.preventDefault();

        if (passwordData.newPassword !== passwordData.confirmPassword) {
            toast.error("New passwords do not match!");
            return;
        }

        if (passwordData.newPassword.length < 8) {
            toast.error("Password must be at least 8 characters long");
            return;
        }

        setIsUpdatingPassword(true);
        try {
            await userApi.changePassword({
                currentPassword: passwordData.currentPassword,
                newPassword: passwordData.newPassword
            });
            setShowPasswordChange(false);
            setPasswordData({
                currentPassword: "",
                newPassword: "",
                confirmPassword: ""
            });
            toast.success("Password updated successfully!");
        } catch (error: any) {
            console.error('Failed to update password:', error);
            toast.error(error.message || 'Failed to update password. Please check your current password.');
        } finally {
            setIsUpdatingPassword(false);
        }
    };

    // Handle avatar upload
    const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        console.log('[Avatar Upload] Starting upload for file:', file.name, file.type, file.size);

        // Validate file type
        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
        if (!allowedTypes.includes(file.type)) {
            alert('Please upload a valid image file (JPEG, PNG, or WebP)');
            return;
        }

        // Validate file size (5 MB max)
        const maxSize = 5 * 1024 * 1024; // 5 MB
        if (file.size > maxSize) {
            alert('File size must be less than 5 MB');
            return;
        }

        setIsUploadingAvatar(true);

        try {
            console.log('[Avatar Upload] Step 1: Requesting presigned URL...');

            // Step 1: Request presigned URL
            const requestResponse = await apiClient.post('/avatar/request-upload');

            if (!requestResponse || !requestResponse.data) {
                throw new Error('Failed to request upload URL');
            }

            const { uploadUrl, tempKey } = requestResponse.data;

            console.log('[Avatar Upload] Step 2: Uploading to R2...', tempKey);

            // Step 2: Upload file directly to R2
            // NOTE: Using native fetch here because this is an external URL (S3/R2)
            // and we don't want to attach our API headers
            const uploadResponse = await fetch(uploadUrl, {
                method: 'PUT',
                body: file,
                headers: {
                    'Content-Type': file.type
                }
            });

            if (!uploadResponse.ok) {
                console.error('[Avatar Upload] R2 upload failed:', uploadResponse.status);
                throw new Error('Failed to upload file to storage');
            }

            console.log('[Avatar Upload] Step 3: Processing upload...');

            // Step 3: Complete upload processing
            const completeResponse = await apiClient.post('/avatar/complete-upload', { tempKey });

            if (!completeResponse) {
                throw new Error('Failed to process avatar');
            }

            const result = completeResponse;
            console.log('[Avatar Upload] Upload complete! Result:', result);

            if (result.success && result.avatarUrl) {
                console.log('[Avatar Upload] Setting new avatar URL:', result.avatarUrl);
                setAvatarUrl(result.avatarUrl);
                // Optionally refresh user data
                await refreshUserData();
                console.log('[Avatar Upload] Avatar updated successfully!');
            }
        } catch (error) {
            console.error('[Avatar Upload] Upload failed:', error);
            alert(error instanceof Error ? error.message : 'Failed to upload avatar. Please try again.');
        } finally {
            setIsUploadingAvatar(false);
            // Reset file input
            event.target.value = '';
        }
    };

    if (!isAuthenticated) return null;

    const fullName = user ? `${user.firstName} ${user.lastName}`.trim() : "User";
    const initials = user ? getUserInitials(user) : "?";
    const joinDate = user ? new Date(user.createdAt).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' }) : "-";
    const gstin = primaryStore ? getStoreGSTIN(primaryStore) : "-";
    const isAdmin = user?.role === "ADMIN";

    const isPro = primaryStore?.businessType && primaryStore.businessType !== 'Free';

    // Helper to render role badge
    const RoleBadge = ({ role }: { role: string }) => {
        const isAdmin = role === 'ADMIN';
        return (
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${isAdmin ? 'bg-purple-100 text-purple-700 border border-purple-200' : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}>
                {isAdmin ? <FiCheckCircle className="w-3 h-3" /> : <FiUser className="w-3 h-3" />}
                {role}
            </span>
        );
    }

    // Helper to render stat boxes
    const StatBox = ({ icon, label, value, subValue, color }: { icon: React.ReactNode, label: string, value: string | number, subValue: string, color: string }) => (
        <div className={`p-4 rounded-xl bg-white border border-slate-100 shadow-sm hover:shadow-md transition-all`}>
            <div className="flex items-start justify-between mb-3">
                <div className={`p-2 bg-${color}-50 rounded-lg`}>
                    {icon}
                </div>
                <span className={`text-[10px] font-bold text-${color}-600 bg-${color}-50 px-1.5 py-0.5 rounded uppercase tracking-wider`}>
                    {subValue}
                </span>
            </div>
            <p className="text-2xl font-bold text-slate-900">{value}</p>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">{label}</p>
        </div>
    );

    return (
        <div className="min-h-screen bg-[#f8fafc] pb-20">
            {/* Header */}
            <div className="bg-white border-b border-[#e2e8f0] p-6">
                <div className="max-w-4xl mx-auto">
                    <h1 className={`text-2xl font-bold ${isPremium ? 'text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 to-teal-600' : 'text-[#0f172a]'} mb-2`}>My Profile</h1>
                    <p className="text-sm text-[#64748b]">Manage your personal information and preferences</p>
                </div>
            </div>

            <div className="max-w-4xl mx-auto px-6 py-8">
                {/* Profile Card */}
                <div className={`rounded-xl overflow-hidden mb-6 border transition-all ${isPremium
                    ? 'bg-white/80 backdrop-blur-xl border-white/20 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_20px_40px_-5px_rgba(16,185,129,0.1)] hover:border-emerald-500/20'
                    : 'bg-white border-[#e2e8f0]'
                    }`}>
                    {/* Cover */}
                    <div className={`h-32 ${isPremium ? 'bg-gradient-to-r from-emerald-500/20 via-teal-500/20 to-emerald-500/20 backdrop-blur-3xl' : 'bg-gradient-to-r from-emerald-600 to-emerald-500'}`}></div>

                    {/* Profile Info */}
                    <div className="px-8 pb-8">
                        <div className="flex items-end justify-between -mt-16 mb-6">
                            <div className="relative">
                                {avatarUrl ? (
                                    <img
                                        src={avatarUrl}
                                        alt="Profile avatar"
                                        className={`w-32 h-32 rounded-full border-4 border-white shadow-lg object-cover ${isPremium ? 'ring-4 ring-emerald-500/20' : ''}`}
                                    />
                                ) : (
                                    <div className={`w-32 h-32 rounded-full border-4 border-white shadow-lg flex items-center justify-center text-4xl font-bold ${isPremium ? 'bg-gradient-to-br from-emerald-100 to-teal-50 text-emerald-600 ring-4 ring-emerald-500/20' : 'bg-white text-emerald-600'}`}>
                                        {isLoading ? "..." : initials}
                                    </div>
                                )}
                                <input
                                    type="file"
                                    id="avatar-upload"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={handleAvatarUpload}
                                    className="hidden"
                                    disabled={isUploadingAvatar}
                                />
                                <label
                                    htmlFor="avatar-upload"
                                    className={`absolute bottom-2 right-2 p-2 bg-white rounded-full shadow-lg border border-[#e2e8f0] hover:bg-[#f8fafc] transition-colors cursor-pointer ${isUploadingAvatar ? 'opacity-50 cursor-not-allowed' : ''}`}
                                >
                                    {isUploadingAvatar ? (
                                        <div className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
                                    ) : (
                                        <FiCamera className="w-4 h-4 text-[#64748b]" />
                                    )}
                                </label>
                            </div>

                            <div className="flex gap-2">
                                {isEditing && (
                                    <button
                                        onClick={handleCancel}
                                        className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg font-medium hover:bg-gray-200 transition-colors flex items-center gap-2"
                                    >
                                        <FiX className="w-4 h-4" />
                                        Cancel
                                    </button>
                                )}
                                <button
                                    onClick={() => (isEditing ? handleSave() : setIsEditing(true))}
                                    disabled={isSaving}
                                    className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-medium hover:bg-emerald-700 transition-colors flex items-center gap-2 disabled:opacity-50"
                                >
                                    {isSaving ? (
                                        <>
                                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                            Saving...
                                        </>
                                    ) : isEditing ? (
                                        <>
                                            <FiSave className="w-4 h-4" />
                                            Save Changes
                                        </>
                                    ) : (
                                        <>
                                            <FiEdit2 className="w-4 h-4" />
                                            Edit Profile
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>

                        <div className="space-y-6">
                            {/* Name & Role */}
                            <div>
                                {isEditing ? (
                                    <>
                                        <div className="grid grid-cols-2 gap-4 mb-2">
                                            <div>
                                                <label className="block text-sm font-semibold text-[#0f172a] mb-2">First Name</label>
                                                <input
                                                    type="text"
                                                    value={editedData.firstName}
                                                    onChange={(e) => setEditedData({ ...editedData, firstName: e.target.value })}
                                                    className="w-full px-4 py-3 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-sm font-semibold text-[#0f172a] mb-2">Last Name</label>
                                                <input
                                                    type="text"
                                                    value={editedData.lastName}
                                                    onChange={(e) => setEditedData({ ...editedData, lastName: e.target.value })}
                                                    className="w-full px-4 py-3 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                                />
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3 mb-1">
                                            <h2 className="text-2xl font-bold text-[#0f172a]">{isLoading ? "Loading..." : fullName}</h2>
                                            {renderSubscriptionBadge()}
                                        </div>
                                    </>
                                ) : (
                                    <div className="flex items-center gap-3 mb-1">
                                        <h2 className="text-2xl font-bold text-[#0f172a]">{isLoading ? "Loading..." : fullName}</h2>
                                        {renderSubscriptionBadge()}
                                    </div>
                                )}
                                <p className="text-[#64748b]">{user?.role || "-"}</p>
                            </div>

                            {/* Contact Information */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div>
                                    <label className="text-sm font-semibold text-[#0f172a] mb-2 flex items-center gap-2">
                                        <FiMail className="w-4 h-4" />
                                        Email
                                    </label>
                                    <p className="text-[#475569]">{user?.email || "-"}</p>
                                    <p className="text-xs text-[#94a3b8] mt-1">Email cannot be changed</p>
                                </div>

                                <div>
                                    <label className="text-sm font-semibold text-[#0f172a] mb-2 flex items-center gap-2">
                                        <FiPhone className="w-4 h-4" />
                                        Phone
                                    </label>
                                    {isEditing ? (
                                        <input
                                            type="tel"
                                            value={editedData.phoneNumber}
                                            onChange={(e) => setEditedData({ ...editedData, phoneNumber: e.target.value })}
                                            className="w-full px-4 py-3 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                    ) : (
                                        <p className="text-[#475569]">{user?.phoneNumber || "-"}</p>
                                    )}
                                </div>

                                <div>
                                    <label className="text-sm font-semibold text-[#0f172a] mb-2 flex items-center gap-2">
                                        <FiCalendar className="w-4 h-4" />
                                        Joined
                                    </label>
                                    <p className="text-[#475569]">{joinDate}</p>
                                </div>

                                <div>
                                    <label className="text-sm font-semibold text-[#0f172a] mb-2 flex items-center gap-2">
                                        <FiUser className="w-4 h-4" />
                                        User ID
                                    </label>
                                    <p className="text-[#475569] font-mono text-sm">{user?.id.substring(0, 12)}...</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Impact & Performance Section */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                    <StatBox
                        icon={<FiCheckCircle className="w-5 h-5 text-emerald-500" />}
                        label="Prescriptions Verified"
                        value={userStats.prescriptionsVerified}
                        subValue="Verified"
                        color="emerald"
                    />
                    <StatBox
                        icon={<FiAward className="w-5 h-5 text-blue-500" />}
                        label="Accuracy Rate"
                        value={`${userStats.accuracyRate}%`}
                        subValue="Precision"
                        color="blue"
                    />
                    <StatBox
                        icon={<FiCalendar className="w-5 h-5 text-purple-500" />}
                        label="Days Since Joining"
                        value={userStats.daysSinceJoining}
                        subValue="Engagement"
                        color="purple"
                    />
                    <StatBox
                        icon={<HiOutlineShoppingBag className="w-5 h-5 text-amber-500" />}
                        label="Total Sales Made"
                        value={userStats.totalSales}
                        subValue="Performance"
                        color="amber"
                    />
                </div>

                {/* Secondary Stats/Time Saved (Minimal) */}
                <div className={`mb-6 p-4 rounded-xl border flex items-center justify-between ${isPremium ? 'bg-emerald-50/30 border-emerald-100' : 'bg-slate-50 border-slate-200'
                    }`}>
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-emerald-100 rounded-lg text-emerald-600">
                            <FiClock className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Time Saved by Verification</p>
                            <p className="text-sm font-semibold text-slate-900">approximately {userStats.timeSavedHours} hours saved</p>
                        </div>
                    </div>
                </div>

                {/* Security Section (Password Change) */}
                <div className={`rounded-xl border p-6 mb-6 transition-all ${isPremium
                    ? 'bg-white/80 backdrop-blur-xl border-white/20 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_20px_40px_-5px_rgba(16,185,129,0.1)] hover:border-emerald-500/20'
                    : 'bg-white border-[#e2e8f0]'
                    }`}>
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-bold text-[#0f172a] flex items-center gap-2">
                            <FiShield className="w-5 h-5 text-emerald-600" />
                            Security & Access
                        </h3>
                        {!showPasswordChange && (
                            <button
                                onClick={() => setShowPasswordChange(true)}
                                className="text-sm font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1.5"
                            >
                                <FiLock className="w-4 h-4" />
                                {user?.hasPassword === false ? 'Set Account Password' : 'Change Password'}
                            </button>
                        )}
                    </div>

                    {!showPasswordChange ? (
                        <div className="bg-slate-50 border border-slate-100 rounded-lg p-4">
                            <p className="text-sm text-slate-600">
                                {user?.hasPassword === false
                                    ? "You're currently using a third-party login (Google/Link). Setting a password allows you to sign in with email/password too."
                                    : "Keep your account secure by using a strong, unique password. We recommend updating it every few months."}
                            </p>
                        </div>
                    ) : (
                        <form onSubmit={handlePasswordChange} className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Current Password</label>
                                    <input
                                        type="password"
                                        placeholder="Required for security"
                                        className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                                        value={passwordData.currentPassword}
                                        onChange={(e) => setPasswordData({ ...passwordData, currentPassword: e.target.value })}
                                    />
                                    <p className="text-[10px] text-slate-400 mt-1">Leave empty if setting for the first time</p>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">New Password</label>
                                    <input
                                        type="password"
                                        placeholder="Min 8 characters"
                                        required
                                        className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                                        value={passwordData.newPassword}
                                        onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Confirm New Password</label>
                                    <input
                                        type="password"
                                        placeholder="Match new password"
                                        required
                                        className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                                        value={passwordData.confirmPassword}
                                        onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div className="flex justify-end gap-3 mt-4 pt-4 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setShowPasswordChange(false)}
                                    className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isUpdatingPassword}
                                    className="px-4 py-2 bg-emerald-600 text-white text-sm font-bold rounded-lg hover:bg-emerald-700 transition-colors shadow-sm disabled:opacity-50 flex items-center gap-2"
                                >
                                    {isUpdatingPassword ? (
                                        <>
                                            <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                            Updating...
                                        </>
                                    ) : (
                                        <>
                                            <FiUnlock className="w-4 h-4" />
                                            Update Password
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    )}
                </div>



                {/* Primary Store Information */}
                {primaryStore && (
                    <div className={`rounded-xl border p-6 mb-6 transition-all ${isPremium
                        ? 'bg-white/80 backdrop-blur-xl border-white/20 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_20px_40px_-5px_rgba(16,185,129,0.1)] hover:border-emerald-500/20'
                        : 'bg-white border-[#e2e8f0]'
                        }`}>
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-lg font-bold text-[#0f172a] flex items-center gap-2">
                                <HiOutlineShoppingBag className="w-5 h-5 text-emerald-600" />
                                Primary Pharmacy
                            </h3>
                            {isAdmin && (
                                <div className="flex gap-2">
                                    {isEditingStore && (
                                        <button
                                            onClick={handleCancelStore}
                                            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg font-medium hover:bg-gray-200 transition-colors flex items-center gap-2"
                                        >
                                            <FiX className="w-4 h-4" />
                                            Cancel
                                        </button>
                                    )}
                                    <button
                                        onClick={() => (isEditingStore ? handleSaveStore() : setIsEditingStore(true))}
                                        disabled={isSaving}
                                        className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-medium hover:bg-emerald-700 transition-colors flex items-center gap-2 disabled:opacity-50"
                                    >
                                        {isSaving ? (
                                            <>
                                                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                                Saving...
                                            </>
                                        ) : isEditingStore ? (
                                            <>
                                                <FiSave className="w-4 h-4" />
                                                Save Changes
                                            </>
                                        ) : (
                                            <>
                                                <FiEdit2 className="w-4 h-4" />
                                                Edit Store
                                            </>
                                        )}
                                    </button>
                                </div>
                            )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="md:col-span-2">
                                <label className="text-sm font-semibold text-[#0f172a] mb-1 block">Store Name</label>
                                <div className="flex items-center gap-2">
                                    {isEditingStore ? (
                                        <input
                                            type="text"
                                            value={editedStoreData.displayName}
                                            onChange={(e) => setEditedStoreData({ ...editedStoreData, displayName: e.target.value })}
                                            className="flex-1 px-4 py-3 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                    ) : (
                                        <>
                                            <p className="text-[#475569] font-medium">{primaryStore.displayName || primaryStore.name}</p>
                                            {primaryStore.businessType && (
                                                <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 text-xs font-semibold rounded-full border border-emerald-200">
                                                    {primaryStore.businessType}
                                                </span>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>
                            <div>
                                <label className="text-sm font-semibold text-[#0f172a] mb-1 block">Phone</label>
                                {isEditingStore ? (
                                    <input
                                        type="tel"
                                        value={editedStoreData.phoneNumber}
                                        onChange={(e) => setEditedStoreData({ ...editedStoreData, phoneNumber: e.target.value })}
                                        placeholder="+91..."
                                        className="w-full px-4 py-3 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                ) : (
                                    <p className="text-[#475569]">{primaryStore.phoneNumber}</p>
                                )}
                            </div>
                            <div>
                                <label className="text-sm font-semibold text-[#0f172a] mb-1 block">Email</label>
                                {isEditingStore ? (
                                    <input
                                        type="email"
                                        value={editedStoreData.email}
                                        onChange={(e) => setEditedStoreData({ ...editedStoreData, email: e.target.value })}
                                        className="w-full px-4 py-3 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                ) : (
                                    <p className="text-[#475569]">{primaryStore.email}</p>
                                )}
                            </div>
                            <div>
                                <label className="text-sm font-semibold text-[#0f172a] mb-1 block">GSTIN</label>
                                {isEditingStore ? (
                                    <input
                                        type="text"
                                        value={editedStoreData.gstin}
                                        onChange={(e) => setEditedStoreData({ ...editedStoreData, gstin: e.target.value })}
                                        placeholder="Enter GSTIN"
                                        className="w-full px-4 py-3 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                                    />
                                ) : (
                                    <p className="text-[#475569] font-mono">{primaryStore.gstin}</p>
                                )}
                            </div>
                            <div className="md:col-span-2 space-y-2">
                                <label className="text-sm font-semibold text-[#0f172a] block">Drug License Numbers (Form 20 & 21)</label>
                                <div className={`grid grid-cols-1 md:grid-cols-2 gap-0 border border-[#cbd5e1] rounded-lg overflow-hidden bg-white ${isEditingStore ? 'focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-500' : ''}`}>
                                    <div className={`p-0 ${isEditingStore ? 'border-b md:border-b-0 md:border-r border-slate-100' : ''}`}>
                                        <div className="px-4 py-1.5 bg-slate-50 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-100">Form 20</div>
                                        {isEditingStore ? (
                                            <input
                                                type="text"
                                                value={editedStoreData.dlNumberForm20}
                                                onChange={(e) => {
                                                    const f20 = e.target.value.toUpperCase();
                                                    const dlNum = [
                                                        f20 ? `FORM 20: ${f20}` : null,
                                                        editedStoreData.dlNumberForm21 ? `FORM 21: ${editedStoreData.dlNumberForm21}` : null
                                                    ].filter(Boolean).join(' | ');
                                                    setEditedStoreData({ ...editedStoreData, dlNumberForm20: f20, dlNumber: dlNum });
                                                }}
                                                placeholder="License No."
                                                className="w-full px-4 py-2 focus:outline-none font-mono text-sm"
                                            />
                                        ) : (
                                            <p className="px-4 py-2 text-[#475569] font-mono text-sm">{editedStoreData.dlNumberForm20 || '-'}</p>
                                        )}
                                    </div>
                                    <div className="p-0">
                                        <div className="px-4 py-1.5 bg-slate-50 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-100">Form 21</div>
                                        {isEditingStore ? (
                                            <input
                                                type="text"
                                                value={editedStoreData.dlNumberForm21}
                                                onChange={(e) => {
                                                    const f21 = e.target.value.toUpperCase();
                                                    const dlNum = [
                                                        editedStoreData.dlNumberForm20 ? `FORM 20: ${editedStoreData.dlNumberForm20}` : null,
                                                        f21 ? `FORM 21: ${f21}` : null
                                                    ].filter(Boolean).join(' | ');
                                                    setEditedStoreData({ ...editedStoreData, dlNumberForm21: f21, dlNumber: dlNum });
                                                }}
                                                placeholder="License No."
                                                className="w-full px-4 py-2 focus:outline-none font-mono text-sm"
                                            />
                                        ) : (
                                            <p className="px-4 py-2 text-[#475569] font-mono text-sm">{editedStoreData.dlNumberForm21 || '-'}</p>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="text-sm font-semibold text-[#0f172a] mb-1 block">PAN</label>
                                {isEditingStore ? (
                                    <input
                                        type="text"
                                        value={editedStoreData.pan}
                                        onChange={(e) => setEditedStoreData({ ...editedStoreData, pan: e.target.value })}
                                        placeholder="Enter PAN"
                                        className="w-full px-4 py-3 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                                    />
                                ) : (
                                    <p className="text-[#475569] font-mono">{primaryStore.pan || '-'}</p>
                                )}
                            </div>
                            <div className="md:col-span-2">
                                <label className="text-sm font-semibold text-[#0f172a] mb-1 flex items-center gap-2">
                                    <FiMapPin className="w-4 h-4" />
                                    Address
                                </label>
                                {isEditingStore ? (
                                    <div className="space-y-3">
                                        <input
                                            type="text"
                                            value={editedStoreData.addressLine1}
                                            onChange={(e) => setEditedStoreData({ ...editedStoreData, addressLine1: e.target.value })}
                                            placeholder="Address Line 1"
                                            className="w-full px-4 py-3 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                        <input
                                            type="text"
                                            value={editedStoreData.addressLine2}
                                            onChange={(e) => setEditedStoreData({ ...editedStoreData, addressLine2: e.target.value })}
                                            placeholder="Address Line 2 (Optional)"
                                            className="w-full px-4 py-3 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                        <div className="grid grid-cols-3 gap-3">
                                            <input
                                                type="text"
                                                value={editedStoreData.city}
                                                onChange={(e) => setEditedStoreData({ ...editedStoreData, city: e.target.value })}
                                                placeholder="City"
                                                className="w-full px-4 py-3 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                            />
                                            <input
                                                type="text"
                                                value={editedStoreData.state}
                                                onChange={(e) => setEditedStoreData({ ...editedStoreData, state: e.target.value })}
                                                placeholder="State"
                                                className="w-full px-4 py-3 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                            />
                                            <input
                                                type="text"
                                                value={editedStoreData.pinCode}
                                                onChange={(e) => setEditedStoreData({ ...editedStoreData, pinCode: e.target.value })}
                                                placeholder="PIN Code"
                                                className="w-full px-4 py-3 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <p className="text-[#475569]">
                                        {primaryStore.addressLine1}
                                        {primaryStore.addressLine2 && `, ${primaryStore.addressLine2}`}
                                        <br />
                                        {primaryStore.city}, {primaryStore.state} - {primaryStore.pinCode}
                                    </p>
                                )}
                            </div>
                            <div className="md:col-span-2 flex gap-4">
                                {primaryStore.is24x7 && (
                                    <span className="px-3 py-1 bg-emerald-50 text-emerald-700 rounded-full text-sm font-medium">
                                        ✓ 24x7 Service
                                    </span>
                                )}
                                {primaryStore.homeDelivery && (
                                    <span className="px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-sm font-medium">
                                        ✓ Home Delivery
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* Activity Stats */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {[{ label: 'Prescriptions Verified', value: '0', unit: '' }, { label: 'Accuracy Rate', value: '0%', unit: '' }, { label: 'Days Since Joining', value: user ? Math.floor((Date.now() - new Date(user.createdAt).getTime()) / (1000 * 60 * 60 * 24)) : 0, unit: '' }].map((stat, i) => (
                        <div key={i} className={`p-6 rounded-xl border transition-all ${isPremium
                            ? 'bg-white/80 backdrop-blur-xl border-white/20 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_20px_40px_-5px_rgba(16,185,129,0.1)] hover:border-emerald-500/20'
                            : 'bg-white border-[#e2e8f0]'
                            }`}>
                            <div className={`text-3xl font-bold mb-1 ${isPremium ? 'text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 to-teal-600' : 'text-emerald-600'}`}>
                                {stat.value}
                            </div>
                            <div className="text-sm text-[#64748b]">{stat.label}</div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
