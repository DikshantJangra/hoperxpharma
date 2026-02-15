"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { HiArrowLeft, HiEye, HiEyeOff } from "react-icons/hi";
import { toast } from 'react-hot-toast';
import { IoMdBriefcase } from 'react-icons/io';
import { FiArrowRight } from "react-icons/fi";
import { MdOutlineMailLock } from "react-icons/md";
import { PiPassword } from "react-icons/pi";
import { AuthChoiceScreen } from "@/components/auth/AuthChoiceScreen";
import { EmailLinkForm } from "@/components/auth/EmailLinkForm";
import { useKeyboardNavigation } from "@/hooks/useKeyboardNavigation";

type AuthMethod = null | 'google' | 'link' | 'password';

export default function Signup() {
    const [authMethod, setAuthMethod] = useState<AuthMethod>(null);
    const router = useRouter();

    // Expanded signup state to capture real user data
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [phoneNumber, setPhoneNumber] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [err, setErr] = useState("");
    const [loading, setLoading] = useState(false);
    const [showPass, setShowPass] = useState(false);
    const { handleKeyDown } = useKeyboardNavigation();

    const handleMethodSelect = (method: 'google' | 'magic' | 'password') => {
        if (method === 'google') {
            const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';
            window.location.href = `${apiUrl}/auth/google?intent=signup`;
        } else if (method === 'magic') {
            setAuthMethod('link');
        } else if (method === 'password') {
            setAuthMethod('password');
        }
    };

    const signupuser = async (e: React.FormEvent) => {
        e.preventDefault();

        if (loading) return;

        setErr("");

        if (!email || !password || !firstName || !phoneNumber) {
            setErr("All fields are required.");
            return;
        }

        if (phoneNumber.length !== 10 || !/^[6-9]\d{9}$/.test(phoneNumber)) {
            setErr("Please enter a valid 10-digit phone number.");
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            setErr("Please enter a valid email.");
            return;
        }

        if (password.length < 8) {
            setErr("Password must be at least 8 characters.");
            return;
        }

        setLoading(true);

        try {
            const { authApi } = await import('@/lib/api/auth');
            const toast = (await import('react-hot-toast')).default;

            await authApi.signup({
                firstName,
                lastName,
                phoneNumber,
                email,
                password,
            });

            toast.success('Account created! Please login.');

            setTimeout(() => {
                router.push('/login');
            }, 1500);
        } catch (error: any) {
            const toast = (await import('react-hot-toast')).default;
            console.error('Signup error:', error);

            if (error.statusCode === 409) {
                setErr("User already exists with this email or phone.");
                toast.error("User already exists!");
            } else {
                setErr(error.message || "Signup failed! Please try again.");
                toast.error(error.message || "Signup failed!");
            }
        } finally {
            setLoading(false);
        }
    };


    return (
        <div className="min-h-screen w-full bg-[#FAFAFA] flex items-center justify-center p-6">
            <div className="w-full max-w-md bg-white rounded-2xl shadow-lg px-10 py-10">

                {/* Logo and Brand - Always visible */}
                <div className="flex flex-col items-center text-center mb-8">
                    <div className="relative mb-4 flex justify-center items-center w-[98px] h-[98px]">
                        {/* Animated rings */}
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
                {authMethod === null ? (
                    /* Choice Screen */
                    <AuthChoiceScreen mode="signup" onSelectMethod={handleMethodSelect} />
                ) : authMethod === 'link' ? (
                    /* Email Link Form - Inline */
                    <EmailLinkForm mode="signup" onBack={() => setAuthMethod(null)} />
                ) : authMethod === 'password' ? (
                    /* Password Signup Form - Simplified */
                    <div className="animate-in fade-in slide-in-from-right-4 duration-300">
                        <div className="text-center space-y-2 mb-6">
                            <div className="flex justify-center mb-1">
                                <span className="px-3 py-1 text-[10px] font-bold uppercase tracking-widest rounded-full bg-blue-50 text-blue-600">
                                    Signup
                                </span>
                            </div>
                            <h2 className="text-[24px] font-black text-black/70">Create your account</h2>
                            <p className="text-black/50 text-sm">Enter your email and password</p>
                        </div>

                        <form onSubmit={signupuser} className="space-y-4" onKeyDown={handleKeyDown}>
                            {/* Name Section */}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="block text-black/70 text-xs font-semibold ml-1 text-left uppercase tracking-wider">
                                        First Name
                                    </label>
                                    <input
                                        type="text"
                                        value={firstName}
                                        onChange={(e) => setFirstName(e.target.value)}
                                        className="w-full px-4 py-2.5 bg-black/5 border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:bg-white border focus:border-emerald-500/50 transition-all text-[15px] font-medium placeholder:text-gray-400"
                                        placeholder="John"
                                        required
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="block text-black/70 text-xs font-semibold ml-1 text-left uppercase tracking-wider">
                                        Last Name
                                    </label>
                                    <input
                                        type="text"
                                        value={lastName}
                                        onChange={(e) => setLastName(e.target.value)}
                                        className="w-full px-4 py-2.5 bg-black/5 border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:bg-white border focus:border-emerald-500/50 transition-all text-[15px] font-medium placeholder:text-gray-400"
                                        placeholder="Doe"
                                    />
                                </div>
                            </div>

                            {/* Phone Number */}
                            <div className="space-y-1.5">
                                <label className="block text-black/70 text-xs font-semibold ml-1 text-left uppercase tracking-wider">
                                    Phone Number
                                </label>
                                <div className="relative">
                                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 font-bold text-[13px] border-r border-gray-300 pr-2">
                                        +91
                                    </div>
                                    <input
                                        type="tel"
                                        value={phoneNumber}
                                        onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                                        className="w-full pl-14 pr-4 py-2.5 bg-black/5 border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:bg-white border focus:border-emerald-500/50 transition-all text-[15px] font-medium tracking-widest placeholder:text-gray-400 placeholder:tracking-normal"
                                        placeholder="00000 00000"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Email */}
                            <div className="space-y-1.5">
                                <label className="block text-black/70 text-xs font-semibold ml-1 text-left uppercase tracking-wider">
                                    Email Address
                                </label>
                                <div className="relative">
                                    <MdOutlineMailLock className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
                                    <span className="absolute left-10 top-1/2 -translate-y-1/2 h-5 w-px bg-gray-300"></span>
                                    <input
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        className="w-full pl-12 pr-4 py-2.5 bg-black/5 border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:bg-white border focus:border-emerald-500/50 transition-all text-[15px] font-medium placeholder:text-gray-400"
                                        placeholder="pharmacy@example.com"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Password */}
                            <div className="space-y-1.5">
                                <label className="block text-black/70 text-xs font-semibold ml-1 text-left uppercase tracking-wider">
                                    Password
                                </label>
                                <div className="relative">
                                    <PiPassword className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
                                    <span className="absolute left-10 top-1/2 -translate-y-1/2 h-5 w-px bg-gray-300"></span>
                                    <input
                                        type={showPass ? "text" : "password"}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        className="w-full pl-12 pr-12 py-2.5 bg-black/5 border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:bg-white border focus:border-emerald-500/50 transition-all text-[15px] font-medium placeholder:text-gray-400"
                                        placeholder="Min. 8 characters"
                                        required
                                    />
                                    <div className="absolute right-4 top-1/2 -translate-y-1/2 cursor-pointer" onClick={() => setShowPass(!showPass)}>
                                        {showPass ? <HiEyeOff className="text-[#000000]/20" size={18} /> : <HiEye className="text-[#000000]/20" size={18} />}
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
                                <span className="flex items-center justify-center gap-2">
                                    {loading ? "Creating account..." : "Create account"}
                                    {!loading && <FiArrowRight />}
                                </span>
                            </button>
                        </form>

                        {/* Back Button - At Bottom */}
                        <div className="text-center mt-6">
                            <button
                                onClick={() => setAuthMethod(null)}
                                className="flex items-center gap-1.5 text-gray-600 hover:text-gray-900 transition-colors w-full justify-center"
                            >
                                <HiArrowLeft size={16} />
                                <span className="text-xs font-medium">Back</span>
                            </button>
                        </div>
                    </div>
                ) : null}
            </div>
        </div>
    );
}
