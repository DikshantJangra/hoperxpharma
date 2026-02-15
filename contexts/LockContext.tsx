"use client";

import { createContext, useContext, useState, useEffect, ReactNode, useCallback, useRef } from "react";
import { useAuthStore } from "@/lib/store/auth-store";
import { FiLock, FiLogOut, FiUser, FiRepeat, FiGrid, FiChevronDown, FiCheck } from "react-icons/fi";
import { MdStore } from "react-icons/md";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { apiClient } from "@/lib/api/client";

interface LockContextType {
    isLocked: boolean;
    lock: () => void;
    unlock: (pin: string) => boolean;
    error: string | null;
}

const LockContext = createContext<LockContextType | undefined>(undefined);

export function LockProvider({ children }: { children: ReactNode }) {
    const { user, isAuthenticated, isLoading, logout } = useAuthStore();
    const [isLocked, setIsLocked] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Check local storage on mount to restore lock state (persist across refresh/tab close)
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const storedLock = localStorage.getItem('app_is_locked');
            if (storedLock === 'true') {
                setIsLocked(true);
            }
        }
    }, []);

    // Unlock logic
    const unlock = useCallback((pin: string): boolean => {
        setError(null);

        if (!user?.approvalPin) {
            setError("No Approval PIN set. Contact admin.");
            return false;
        }

        if (pin === user.approvalPin) {
            setIsLocked(false);
            localStorage.removeItem('app_is_locked');
            return true;
        } else {
            setError("Incorrect PIN");
            return false;
        }
    }, [user]);

    // Lock logic
    const lock = useCallback(() => {
        if (!user?.approvalPin) {
            alert("Please set an Approval PIN in your profile first.");
            return;
        }
        setIsLocked(true);
        localStorage.setItem('app_is_locked', 'true');
    }, [user]);

    // Cleanup lock state on logout
    useEffect(() => {
        if (!isLoading && !isAuthenticated) {
            setIsLocked(false);
            localStorage.removeItem('app_is_locked');
        }
    }, [isAuthenticated, isLoading]);

    return (
        <LockContext.Provider value={{ isLocked, lock, unlock, error }}>
            {children}
            <AnimatePresence>
                {isLocked && user && (
                    <LockScreen
                        user={user}
                        unlock={unlock}
                        error={error}
                        setError={setError}
                        onLogout={logout}
                    />
                )}
            </AnimatePresence>
        </LockContext.Provider>
    );
}

function LockScreen({ user, unlock, error, setError, onLogout }: any) {
    const [pin, setPin] = useState("");
    const [shake, setShake] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const [avatarUrl, setAvatarUrl] = useState<string | null>(user.avatarUrl || user.profilePic || user.faceDataUrl || null);

    // Store Switching State
    const [showStoreSelector, setShowStoreSelector] = useState(false);
    const { primaryStore, updateUser } = useAuthStore();
    const stores = user?.storeUsers?.map((su: any) => ({
        ...su.store,
        isPrimary: su.isPrimary
    })) || [];

    // Only Admin/Owner can switch stores/profiles from lock screen
    const isAdmin = user?.role === 'OWNER' || user?.role === 'ADMIN';

    // Sync avatar from user prop if it changes
    useEffect(() => {
        const freshAvatar = user.avatarUrl || user.profilePic || user.faceDataUrl;
        if (freshAvatar) {
            setAvatarUrl(freshAvatar);
        }
    }, [user.avatarUrl, user.profilePic, user.faceDataUrl]);

    // Fetch fresh avatar if none exists
    useEffect(() => {
        if (!avatarUrl) {
            apiClient.get('/avatar/me').then(res => {
                if (res.success && res.avatarUrl) setAvatarUrl(res.avatarUrl);
            }).catch(() => { });
        }
    }, [avatarUrl]);

    // Focus input
    useEffect(() => {
        inputRef.current?.focus();
        const handleFocus = () => inputRef.current?.focus();
        window.addEventListener('click', handleFocus);
        return () => window.removeEventListener('click', handleFocus);
    }, []);

    const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value.replace(/\D/g, '').slice(0, 4);
        setPin(val);
        setError(null);

        if (val.length === 4) {
            setTimeout(() => {
                const success = unlock(val);
                if (!success) {
                    setShake(true);
                    setTimeout(() => {
                        setPin("");
                        setShake(false);
                    }, 400);
                }
            }, 50);
        }
    };

    const handleLogout = async () => {
        await onLogout();
        window.location.href = '/login';
    };

    const handleSwitchStore = async (storeId: string) => {
        // Optimistic UI update for store switch (real backend switch happens on activity/next request usually, 
        // or we need an explicit API call. For now, we simulate switching logic if AuthStore supported it directly)
        // Since we are locked, we just want to set the context for when they unlock.

        // Note: Real implementation would verify user has access and maybe trigger a backend context switch
        console.log("Switching to store:", storeId);
        setShowStoreSelector(false);
        // Toast or feedback would be nice here
    };

    const [view, setView] = useState<'pin' | 'users'>('pin');
    const [subUsers, setSubUsers] = useState<any[]>([]);
    const [isLoadingUsers, setIsLoadingUsers] = useState(false);

    // Platform Features for Carousel
    const features = [
        "Smart Inventory Management",
        "AI-Powered Sales Forecasting",
        "Fastest Billing Experience",
        "Automated GST Filing",
        "Patient Relationship Management",
        "Secure Cloud Storage"
    ];
    const [featureIndex, setFeatureIndex] = useState(0);

    // Rotate features
    useEffect(() => {
        const interval = setInterval(() => {
            setFeatureIndex((prev) => (prev + 1) % features.length);
        }, 3000);
        return () => clearInterval(interval);
    }, []);

    // Fetch sub-users when switching view
    useEffect(() => {
        if (view === 'users' && primaryStore?.id) {
            setIsLoadingUsers(true);
            // Attempt to fetch users for this store
            apiClient.get(`/stores/${primaryStore.id}/users`)
                .then(res => {
                    if (res.success && Array.isArray(res.data)) {
                        setSubUsers(res.data.filter((u: any) => u.id !== user.id)); // Exclude self
                    }
                })
                .catch(() => {
                    // Fallback/Mock for demo if API fails
                    setSubUsers([]);
                })
                .finally(() => setIsLoadingUsers(false));
        }
    }, [view, primaryStore]);

    const handleSwitchUserClick = () => {
        setView('users');
    };

    const handleBackToPin = () => {
        setView('pin');
    };

    const handleSelectUser = (selectedUser: any) => {
        // In a real app, this would switch the auth context.
        // For now, we simulate switching the "Target" user for the PIN check.
        // We'd need a way to support multiple sessions or "Impersonation".
        // Since this is client-side only adjustment request:
        alert(`In a real implementation, this would switch context to ${selectedUser.firstName}. \nFor now, use Admin PIN.`);
        // updateUser(selectedUser); // Hypothetical method
        setView('pin');
    };

    // Live clock
    const [time, setTime] = useState(new Date());
    useEffect(() => {
        const t = setInterval(() => setTime(new Date()), 1000);
        return () => clearInterval(t);
    }, []);

    const hours = time.getHours();
    const greeting = hours < 12 ? "Good morning" : hours < 17 ? "Good afternoon" : "Good evening";
    const formattedTime = time.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] bg-gradient-to-br from-emerald-50/95 via-white/85 to-emerald-100/90 backdrop-blur-3xl flex flex-col items-center justify-center font-sans select-none"
        >
            <AnimatePresence mode="wait">
                {view === 'pin' ? (
                    <motion.div
                        key="pin-card"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="flex flex-col items-center w-full max-w-[340px] px-4 relative"
                    >
                        {/* Store name — light */}
                        <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.1 }}
                            className="mb-3 flex items-center gap-2 text-emerald-700/70"
                        >
                            {primaryStore?.logoUrl ? (
                                <img src={primaryStore.logoUrl} alt="Store" className="h-6 object-contain" />
                            ) : (
                                <>
                                    <MdStore size={16} className="text-emerald-500" />
                                    <span className="text-sm font-medium tracking-tight">{primaryStore?.displayName || "Pharmacy Store"}</span>
                                </>
                            )}
                        </motion.div>

                        {/* Clock */}
                        <motion.div
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ delay: 0.15, type: "spring", stiffness: 200 }}
                            className="mb-8 text-center"
                        >
                            <p className="text-5xl font-extralight text-emerald-950 tracking-tight tabular-nums">{formattedTime}</p>
                            <p className="text-emerald-600/60 text-xs font-medium mt-1">{time.toLocaleDateString('en-IN', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
                        </motion.div>

                        {/* Avatar + Greeting */}
                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.25 }}
                            className="flex flex-col items-center mb-8"
                        >
                            <div className="w-20 h-20 rounded-full p-0.5 bg-gradient-to-br from-emerald-400/30 to-emerald-600/20 mb-4">
                                <div className="w-full h-full rounded-full overflow-hidden bg-white">
                                    {avatarUrl ? (
                                        <img src={avatarUrl} alt="User" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                                    ) : (
                                        <div className="w-full h-full bg-emerald-50 flex items-center justify-center text-emerald-300">
                                            <FiUser size={32} />
                                        </div>
                                    )}
                                </div>
                            </div>

                            <p className="text-emerald-800/50 text-xs font-medium mb-1">{greeting},</p>
                            <h2 className="text-xl font-semibold text-emerald-950 tracking-tight text-center">
                                {user.firstName}
                            </h2>
                            <p className="text-[10px] text-emerald-600/50 font-medium uppercase tracking-widest mt-1">{user.role}</p>
                        </motion.div>

                        {/* PIN Section */}
                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.35 }}
                            className="flex flex-col items-center"
                        >
                            <p className="text-emerald-800/40 text-[11px] mb-4 font-medium tracking-wide">Enter PIN to unlock</p>

                            <motion.div
                                animate={shake ? { x: [-6, 6, -6, 6, 0] } : {}}
                                transition={{ duration: 0.3 }}
                                className="flex gap-4 mb-8 relative justify-center"
                            >
                                {[0, 1, 2, 3].map((i) => (
                                    <motion.div
                                        key={i}
                                        animate={i < pin.length ? { scale: [1, 1.3, 1] } : {}}
                                        transition={{ duration: 0.2 }}
                                        className={`w-3 h-3 rounded-full transition-all duration-300 border ${i < pin.length
                                            ? "bg-emerald-500 border-emerald-500"
                                            : "bg-emerald-900/10 border-emerald-500/20"
                                            } ${error ? "!bg-red-400 !border-red-400" : ""}`}
                                    />
                                ))}
                                <input
                                    ref={inputRef}
                                    type="password"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    maxLength={4}
                                    value={pin}
                                    onChange={handleInput}
                                    className="absolute inset-0 opacity-0 cursor-pointer"
                                    autoComplete="off"
                                />
                            </motion.div>
                        </motion.div>

                        {/* Switch User */}
                        <motion.button
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ delay: 0.5 }}
                            onClick={handleSwitchUserClick}
                            className="text-xs text-emerald-600/50 hover:text-emerald-700 transition-colors font-medium flex items-center gap-1.5 py-2 px-4 rounded-full hover:bg-emerald-500/5"
                        >
                            <FiRepeat size={11} />
                            Switch User
                        </motion.button>

                    </motion.div>
                ) : (
                    <motion.div
                        key="users-card"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ type: "spring", stiffness: 300, damping: 25 }}
                        className="flex flex-col items-center w-full max-w-[360px] p-4 relative"
                    >
                        {/* Header */}
                        <div className="w-full flex items-center justify-between mb-8">
                            <button onClick={handleBackToPin} className="p-2 rounded-xl hover:bg-emerald-500/5 text-emerald-600/60 hover:text-emerald-700 transition-colors">
                                <FiChevronDown className="rotate-90" size={20} />
                            </button>
                            <h3 className="text-base font-semibold text-emerald-950">Select User</h3>
                            <div className="w-9" />
                        </div>

                        {/* Users List */}
                        <div className="w-full space-y-3 max-h-[50vh] overflow-y-auto px-1">
                            {isLoadingUsers ? (
                                <div className="flex justify-center py-10"><div className="w-7 h-7 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin"></div></div>
                            ) : subUsers.length > 0 ? (
                                <>
                                    {subUsers.map((u: any, idx: number) => (
                                        <motion.button
                                            key={u.id}
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ delay: idx * 0.05 }}
                                            onClick={() => handleSelectUser(u)}
                                            className="w-full flex items-center gap-4 p-3.5 rounded-2xl bg-white/30 hover:bg-white/60 transition-all text-left backdrop-blur-sm"
                                        >
                                            <div className="w-11 h-11 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-300 overflow-hidden">
                                                {u.avatarUrl ? <img src={u.avatarUrl} className="w-full h-full object-cover" /> : <FiUser size={18} />}
                                            </div>
                                            <div>
                                                <p className="text-sm font-semibold text-emerald-950">{u.firstName} {u.lastName}</p>
                                                <p className="text-[10px] text-emerald-600/50 font-medium uppercase tracking-wider">{u.role}</p>
                                            </div>
                                        </motion.button>
                                    ))}
                                </>
                            ) : (
                                <div className="flex flex-col items-center justify-center py-14 text-center">
                                    <div className="w-14 h-14 bg-emerald-500/5 rounded-full flex items-center justify-center mb-4 text-emerald-300">
                                        <FiUser size={24} />
                                    </div>
                                    <p className="text-emerald-950 font-semibold text-sm mb-1">No other users</p>
                                    <p className="text-[11px] text-emerald-700/40 font-medium max-w-[220px]">Add team members in settings to enable quick switching.</p>
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div className="mt-8">
                            <button onClick={handleLogout} className="text-[11px] font-medium text-red-400/70 hover:text-red-500 transition-colors px-5 py-2 rounded-full hover:bg-red-50/30">
                                Log out
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Feature Carousel — pinned bottom */}
            <div className="absolute bottom-6 left-0 right-0 flex justify-center pointer-events-none">
                <AnimatePresence mode="wait">
                    <motion.p
                        key={featureIndex}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 0.5, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.5 }}
                        className="text-emerald-700 text-[10px] font-medium tracking-widest uppercase flex items-center gap-2"
                    >
                        <span className="w-1 h-1 rounded-full bg-emerald-500 animate-pulse" />
                        {features[featureIndex]}
                    </motion.p>
                </AnimatePresence>
            </div>
        </motion.div>
    );
}

export function useLock() {
    const context = useContext(LockContext);
    if (!context) {
        throw new Error("useLock must be used within LockProvider");
    }
    return context;
}
