"use client";

import { Suspense, useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { HiArrowLeft, HiEye, HiEyeOff } from "react-icons/hi";
import { FiArrowRight, FiCheckCircle } from "react-icons/fi";
import { PiPassword } from "react-icons/pi";
import { useKeyboardNavigation } from "@/hooks/useKeyboardNavigation";

type ViewMode = 'loading' | 'choose' | 'reset' | 'success' | 'error';

function ResetPasswordForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { handleKeyDown } = useKeyboardNavigation();

    const [viewMode, setViewMode] = useState<ViewMode>('loading');
    const [token, setToken] = useState<string>("");
    const [email, setEmail] = useState<string>("");
    const [firstName, setFirstName] = useState<string>("");
    
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showNewPass, setShowNewPass] = useState(false);
    const [showConfirmPass, setShowConfirmPass] = useState(false);
    
    const [err, setErr] = useState("");
    const [loading, setLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");

    // Verify token on mount
    useEffect(() => {
        const tokenParam = searchParams?.get('token');
        
        if (!tokenParam) {
            setViewMode('error');
            setErrorMessage('Invalid reset link. Please request a new password reset.');
            return;
        }

        setToken(tokenParam);
        verifyToken(tokenParam);
    }, [searchParams]);

    const verifyToken = async (tokenValue: string) => {
        try {
            const res = await fetch(
                `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'}/auth/verify-reset-token?token=${tokenValue}`
            );

            const data = await res.json();

            if (res.ok && data.success) {
                setEmail(data.email);
                setFirstName(data.firstName || '');
                setViewMode('choose');
            } else {
                setViewMode('error');
                setErrorMessage(data.message || 'Invalid or expired reset link.');
            }
        } catch (error) {
            setViewMode('error');
            setErrorMessage('Failed to verify reset link. Please try again.');
        }
    };

    const handleDirectLogin = async () => {
        setLoading(true);
        setErr("");

        try {
            const { toast } = await import('sonner');
            const res = await fetch(
                `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'}/auth/login-with-reset-token`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ token })
                }
            );

            const data = await res.json();

            if (res.ok && data.success) {
                toast.success('Login successful!');
                
                // Store user data & access token
                const [{ useAuthStore }, { tokenManager }, { authApi }] = await Promise.all([
                    import('@/lib/store/auth-store'),
                    import('@/lib/api/client'),
                    import('@/lib/api/auth'),
                ]);
                if (data.accessToken) {
                    tokenManager.saveTokens(data.accessToken, data.refreshToken);
                }
                authApi.setLoggedInCookie();
                useAuthStore.setState({ user: data.user, isAuthenticated: true, isLoading: false });
                useAuthStore.getState().refreshUserData().catch(() => {});

                setTimeout(() => {
                    router.push('/dashboard/overview');
                }, 500);
            } else {
                setErr(data.message || 'Login failed. Please try resetting your password instead.');
                toast.error(data.message || 'Login failed');
            }
        } catch (error: any) {
            const { toast } = await import('sonner');
            setErr('An error occurred. Please try again.');
            toast.error('Login failed');
        } finally {
            setLoading(false);
        }
    };

    const handleResetPassword = async (e: React.FormEvent) => {
        e.preventDefault();
        
        if (loading) return;

        setErr("");
        setLoading(true);

        if (!newPassword || !confirmPassword) {
            setErr("Both password fields are required.");
            setLoading(false);
            return;
        }

        if (newPassword !== confirmPassword) {
            setErr("Passwords do not match.");
            setLoading(false);
            return;
        }

        if (newPassword.length < 8) {
            setErr("Password must be at least 8 characters long.");
            setLoading(false);
            return;
        }

        try {
            const { toast } = await import('sonner');
            const res = await fetch(
                `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1'}/auth/reset-password`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ token, newPassword })
                }
            );

            const data = await res.json();

            if (res.ok && data.success) {
                setViewMode('success');
                toast.success('Password reset successful!');
            } else {
                setErr(data.message || 'Failed to reset password.');
                toast.error(data.message || 'Failed to reset password');
            }
        } catch (error: any) {
            const { toast } = await import('sonner');
            setErr('An error occurred. Please try again.');
            toast.error('Failed to reset password');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen w-full flex items-center justify-center p-6 bg-dotted-brand">
            <div className="w-full max-w-md glass-card rounded-2xl px-10 py-10">
                
                {/* Logo and Brand - Always visible */}
                <div className="flex flex-col items-center text-center mb-8">
                    <div className="relative mb-4 flex justify-center items-center w-[98px] h-[98px]">
                        <div className="absolute w-full h-full rounded-full bg-[#12B981]/15 animate-ping" style={{ animationDuration: '3s' }}></div>
                        <div className="absolute w-full h-full rounded-full bg-[#12B981]/10 animate-ping" style={{ animationDuration: '4s', animationDelay: '0.5s' }}></div>
                        <div className="absolute w-full h-full rounded-full bg-[#12B981]/15"></div>
                        <div className="relative flex justify-center items-center font-bold text-white text-[26px] w-[66px] h-[66px] rounded-full bg-[#12B981]">
                            <span className="absolute" style={{ transform: 'translate(-6.5px, -1px)' }}>R</span>
                            <span className="absolute" style={{ transform: 'translate(6.5px, 1px)' }}>x</span>
                        </div>
                    </div>

                    <h1 className="text-[32px] font-bold tracking-tighter mb-3">
                        <span className="text-[#A0A0A0]">Hope</span>
                        <span className="text-[#12B981] relative">
                            Rx
                            <span className="absolute -bottom-1.5 left-0 right-0 h-[3px] bg-[#12B981] rounded-full"></span>
                            <span className="absolute -bottom-3 left-0 right-0 h-[3px] bg-[#12B981] rounded-full"></span>
                        </span>
                        <span className="text-[#A0A0A0]">Pharma</span>
                    </h1>
                </div>

                {/* Content Area */}
                {viewMode === 'loading' && (
                    <div className="flex justify-center items-center py-12">
                        <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
                    </div>
                )}

                {viewMode === 'error' && (
                    <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
                        <div className="text-center space-y-4 mb-6">
                            <div className="flex justify-center mb-2">
                                <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center">
                                    <span className="text-3xl">⚠️</span>
                                </div>
                            </div>
                            <h2 className="text-[24px] font-black text-black/70">Link Invalid</h2>
                            <p className="text-black/50 text-sm">{errorMessage}</p>
                        </div>

                        <Link
                            href="/login"
                            className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm py-3 rounded-lg transition-colors shadow-lg shadow-emerald-500/30 flex items-center justify-center gap-2"
                        >
                            Back to Login
                        </Link>
                    </div>
                )}

                {viewMode === 'choose' && (
                    <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
                        <div className="text-center space-y-2 mb-6">
                            <div className="flex justify-center mb-1">
                                <span className="px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-full bg-emerald-100 text-emerald-600">
                                    Password Reset
                                </span>
                            </div>
                            <h2 className="text-[24px] font-black text-black/70">
                                {firstName ? `Hi ${firstName}!` : 'Choose an Option'}
                            </h2>
                            <p className="text-black/50 text-sm">How would you like to proceed?</p>
                        </div>

                        <div className="space-y-3 mb-6">
                            <button
                                onClick={handleDirectLogin}
                                disabled={loading}
                                className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm py-3 rounded-lg transition-colors disabled:opacity-50 shadow-lg shadow-emerald-500/30 flex items-center justify-center gap-2"
                            >
                                {loading ? "Logging in..." : "Sign in directly (Magic Link)"}
                                {!loading && <FiArrowRight />}
                            </button>

                            <button
                                onClick={() => setViewMode('reset')}
                                disabled={loading}
                                className="w-full bg-white hover:bg-gray-50 text-gray-700 font-semibold text-sm py-3 rounded-lg transition-colors border border-gray-300 disabled:opacity-50"
                            >
                                Reset my password
                            </button>
                        </div>

                        {err && (
                            <div className="text-center mb-4">
                                <p className="text-red-600 text-xs">{err}</p>
                            </div>
                        )}

                        <div className="text-center">
                            <Link
                                href="/login"
                                className="flex items-center gap-1.5 text-gray-600 hover:text-gray-900 transition-colors w-full justify-center"
                            >
                                <HiArrowLeft size={16} />
                                <span className="text-xs font-medium">Back to login</span>
                            </Link>
                        </div>
                    </div>
                )}

                {viewMode === 'reset' && (
                    <div className="animate-in fade-in slide-in-from-right-4 duration-300">
                        <div className="text-center space-y-2 mb-6">
                            <div className="flex justify-center mb-1">
                                <span className="px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-full bg-emerald-100 text-emerald-600">
                                    New Password
                                </span>
                            </div>
                            <h2 className="text-[24px] font-black text-black/70">Create New Password</h2>
                            <p className="text-black/50 text-sm">Choose a strong password</p>
                        </div>

                        <form onSubmit={handleResetPassword} className="space-y-4" onKeyDown={handleKeyDown}>
                            <div>
                                <label className="block text-black/70 text-sm font-medium mb-1.5 text-left">
                                    New Password
                                </label>
                                <div className="relative">
                                    <PiPassword className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
                                    <span className="absolute left-10 top-1/2 -translate-y-1/2 h-5 w-px bg-gray-300"></span>
                                    <input
                                        type={showNewPass ? "text" : "password"}
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        className="w-full pl-12 pr-12 py-2.5 border-transparent rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400 bg-black/5 text-gray-700 placeholder:text-gray-400 text-[15px]"
                                        placeholder="Enter new password"
                                        required
                                    />
                                    <div className="absolute right-4 top-1/2 -translate-y-1/2 cursor-pointer" onClick={() => setShowNewPass(!showNewPass)}>
                                        {showNewPass ? <HiEyeOff className="text-[#000000]/20" size={18} /> : <HiEye className="text-[#000000]/20" size={18} />}
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="block text-black/70 text-sm font-medium mb-1.5 text-left">
                                    Confirm Password
                                </label>
                                <div className="relative">
                                    <PiPassword className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
                                    <span className="absolute left-10 top-1/2 -translate-y-1/2 h-5 w-px bg-gray-300"></span>
                                    <input
                                        type={showConfirmPass ? "text" : "password"}
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        className="w-full pl-12 pr-12 py-2.5 border-transparent rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400 bg-black/5 text-gray-700 placeholder:text-gray-400 text-[15px]"
                                        placeholder="Confirm new password"
                                        required
                                    />
                                    <div className="absolute right-4 top-1/2 -translate-y-1/2 cursor-pointer" onClick={() => setShowConfirmPass(!showConfirmPass)}>
                                        {showConfirmPass ? <HiEyeOff className="text-[#000000]/20" size={18} /> : <HiEye className="text-[#000000]/20" size={18} />}
                                    </div>
                                </div>
                            </div>

                            <div className="h-5 text-center">
                                {err && <p className="text-red-600 text-xs">{err}</p>}
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm py-3 rounded-lg transition-colors disabled:opacity-50 shadow-lg shadow-emerald-500/30 flex items-center justify-center gap-2"
                            >
                                {loading ? "Resetting..." : "Reset Password"}
                                {!loading && <FiArrowRight />}
                            </button>
                        </form>

                        <div className="text-center mt-6">
                            <button
                                onClick={() => setViewMode('choose')}
                                className="flex items-center gap-1.5 text-gray-600 hover:text-gray-900 transition-colors w-full justify-center"
                            >
                                <HiArrowLeft size={16} />
                                <span className="text-xs font-medium">Back</span>
                            </button>
                        </div>
                    </div>
                )}

                {viewMode === 'success' && (
                    <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
                        <div className="text-center space-y-4 mb-6">
                            <div className="flex justify-center mb-2">
                                <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center">
                                    <FiCheckCircle className="text-emerald-600" size={32} />
                                </div>
                            </div>
                            <h2 className="text-[24px] font-black text-black/70">Password Reset!</h2>
                            <p className="text-black/50 text-sm">
                                Your password has been successfully reset. You can now log in with your new password.
                            </p>
                        </div>

                        <Link
                            href="/login"
                            className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm py-3 rounded-lg transition-colors shadow-lg shadow-emerald-500/30 flex items-center justify-center gap-2"
                        >
                            Go to Login
                            <FiArrowRight />
                        </Link>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function ResetPassword() {
    return (
        <Suspense fallback={
        <div className="min-h-screen w-full flex items-center justify-center p-6 bg-dotted-brand">
                <div className="w-full max-w-md glass-card rounded-2xl px-10 py-10 flex justify-center items-center">
                    <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
                </div>
            </div>
        }>
            <ResetPasswordForm />
        </Suspense>
    );
}
