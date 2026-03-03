'use client';

import React, { useState, useEffect } from 'react';
import {
    FiMaximize2,
    FiMinimize2,
    FiX,
    FiMoreHorizontal,
    FiType,
    FiBold,
    FiItalic,
    FiUnderline,
    FiList,
    FiLink,
    FiSmile,
    FiImage,
    FiPaperclip,
    FiSend,
    FiChevronDown,
    FiZap,
    FiFileText,
    FiPlus,
    FiSearch,
    FiActivity,
    FiHeart,
    FiBox
} from 'react-icons/fi';

interface ComposeModalProps {
    isOpen: boolean;
    onClose: () => void;
    accounts: any[];
    onSend: (data: any) => void;
    initialData?: {
        to?: any[];
        subject?: string;
        body?: string;
    };
}

const ComposeModal: React.FC<ComposeModalProps> = ({
    isOpen,
    onClose,
    accounts,
    onSend,
    initialData
}) => {
    const [isMaximized, setIsMaximized] = useState(false);
    const [to, setTo] = useState<any[]>([]);
    const [subject, setSubject] = useState('');
    const [body, setBody] = useState('');
    const [showTemplates, setShowTemplates] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [isBulk, setIsBulk] = useState(false);

    // Load initial data when modal opens
    useEffect(() => {
        if (isOpen && initialData) {
            if (initialData.to && initialData.to.length > 0) {
                setTo(initialData.to);
            }
            if (initialData.subject) {
                setSubject(initialData.subject);
            }
            if (initialData.body) {
                setBody(initialData.body);
            }
        }
    }, [isOpen, initialData]);

    useEffect(() => {
        setIsBulk(to.length >= 5);
    }, [to]);

    if (!isOpen) return null;

    const mockSearchResults = [
        { name: 'Dr. Sarah Wilson', email: 'sarah.w@hospital.com', type: 'prescriber' },
        { name: 'John Doe', email: 'john.doe@gmail.com', type: 'patient' },
        { name: 'Global Pharma Corp', email: 'orders@globalpharma.com', type: 'supplier' },
    ];

    const getTypeStyle = (type: string) => {
        switch (type) {
            case 'prescriber': return 'bg-purple-100 text-purple-700 border-purple-200';
            case 'supplier': return 'bg-orange-100 text-orange-700 border-orange-200';
            default: return 'bg-emerald-100 text-emerald-700 border-emerald-200';
        }
    };

    const getTypeIcon = (type: string) => {
        switch (type) {
            case 'prescriber': return <FiHeart className="w-3 h-3" />;
            case 'supplier': return <FiBox className="w-3 h-3" />;
            default: return <FiActivity className="w-3 h-3" />;
        }
    };

    return (
        <div
            className={`fixed bottom-0 right-8 z-50 bg-white shadow-2xl rounded-t-2xl border border-gray-200 flex flex-col transition-all duration-300 overflow-hidden ${isMaximized
                ? 'w-[calc(100%-4rem)] h-[calc(100%-2rem)] left-8 top-12'
                : 'w-[600px] h-[600px]'
                }`}
        >
            {/* Header */}
            <div className="bg-emerald-900 text-white px-4 py-3 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                    <span className="text-sm font-bold">{isBulk ? 'Bulk Campaign' : 'New Message'}</span>
                    {isBulk && <span className="px-2 py-0.5 bg-emerald-700 rounded-full text-[10px] uppercase font-bold tracking-wider">Active</span>}
                </div>
                <div className="flex items-center gap-3">
                    <button onClick={() => setIsMaximized(!isMaximized)} className="hover:bg-emerald-800 p-1 rounded transition-colors">
                        {isMaximized ? <FiMinimize2 /> : <FiMaximize2 />}
                    </button>
                    <button onClick={onClose} className="hover:bg-emerald-800 p-1 rounded transition-colors">
                        <FiX />
                    </button>
                </div>
            </div>

            <div className="flex-1 flex flex-col min-h-0 relative">
                {/* Recipient Smart Chips */}
                <div className="px-4 py-2 border-b border-gray-50 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
                    <SmartChip
                        label="Recent Customers"
                        count={12}
                        onClick={() => setTo([...to, { name: 'John Doe', email: 'john.doe@gmail.com', type: 'patient' }])}
                    />
                    <SmartChip
                        label="Active Patients"
                        count={45}
                        onClick={() => setTo([...to, { name: 'Sarah Patient', email: 'sarah@example.com', type: 'patient' }])}
                    />
                    <SmartChip
                        label="Frequent Prescribers"
                        count={8}
                        onClick={() => setTo([...to, { name: 'Dr. Smith', email: 'dr.smith@hospital.com', type: 'prescriber' }])}
                    />
                    <SmartChip
                        label="Active Suppliers"
                        count={6}
                        onClick={() => setTo([...to, { name: 'MediPlus', email: 'orders@mediplus.com', type: 'supplier' }])}
                    />
                </div>

                {/* Fields */}
                <div className="flex-1 overflow-y-auto px-4 py-2 space-y-2">
                    <div className="flex items-start gap-3 border-b border-gray-100 py-3">
                        <span className="text-sm text-gray-400 font-medium py-1">To</span>
                        <div className="flex-1 flex flex-wrap gap-2 items-center min-h-[32px]">
                            {to.map((recipient, i) => (
                                <div key={i} className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${getTypeStyle(recipient.type)} animate-in zoom-in-95 duration-200`}>
                                    {getTypeIcon(recipient.type)}
                                    <span>{recipient.name}</span>
                                    <button onClick={() => setTo(to.filter((_, idx) => idx !== i))} className="hover:scale-110 transition-transform">
                                        <FiX className="w-3 h-3" />
                                    </button>
                                </div>
                            ))}
                            <input
                                className="flex-1 text-sm focus:outline-none bg-transparent min-w-[120px]"
                                placeholder={to.length === 0 ? "Search patients, doctors, suppliers..." : ""}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                        <div className="flex items-center gap-3 text-xs text-gray-400 font-medium py-1">
                            <button className="hover:text-emerald-600">Cc</button>
                            <button className="hover:text-emerald-600">Bcc</button>
                        </div>
                    </div>

                    <div className="border-b border-gray-100 py-3">
                        <input
                            className="w-full text-sm font-semibold focus:outline-none placeholder:font-normal"
                            placeholder="Subject"
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                        />
                    </div>

                    {/* Search Result Overlay (Mock) */}
                    {searchQuery && (
                        <div className="absolute top-[120px] left-4 right-4 bg-white shadow-xl rounded-xl border border-gray-100 z-20 py-2 max-h-[300px] overflow-y-auto">
                            <p className="px-4 py-1 text-[10px] font-bold text-gray-400 uppercase tracking-widest">Suggestions</p>
                            {mockSearchResults.map((res, i) => (
                                <button
                                    key={i}
                                    onClick={() => {
                                        setTo([...to, res]);
                                        setSearchQuery('');
                                    }}
                                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-emerald-50 transition-colors border-b border-gray-50 last:border-0"
                                >
                                    <div className="flex items-center gap-3 text-left">
                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center border ${getTypeStyle(res.type)}`}>
                                            {getTypeIcon(res.type)}
                                        </div>
                                        <div>
                                            <p className="text-sm font-bold text-gray-900">{res.name}</p>
                                            <p className="text-xs text-gray-500">{res.email}</p>
                                        </div>
                                    </div>
                                    <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border ${getTypeStyle(res.type)}`}>
                                        {res.type}
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Body */}
                    <textarea
                        className="w-full min-h-[300px] text-sm focus:outline-none resize-none py-4 leading-relaxed"
                        placeholder="Write your email here..."
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                    />
                </div>

                {/* Toolbar Footer */}
                <div className="shrink-0 border-t border-gray-100">
                    {/* Quick Actions / Merge Tags Row */}
                    <div className="px-4 py-2 flex items-center gap-2 border-b border-gray-50 overflow-x-auto no-scrollbar">
                        <button className="flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-700 rounded-lg text-xs font-bold hover:bg-emerald-100 transition-colors">
                            <FiZap className="w-3 h-3" />
                            Merge Tags
                        </button>
                        <button
                            onClick={() => setShowTemplates(true)}
                            className="flex items-center gap-1.5 px-3 py-1 bg-blue-50 text-blue-700 rounded-lg text-xs font-bold hover:bg-blue-100 transition-colors"
                        >
                            <FiFileText className="w-3 h-3" />
                            Templates
                        </button>
                        <div className="h-4 w-[1px] bg-gray-200 mx-1" />
                        <MergeTag label="Patient Name" />
                        <MergeTag label="Medication" />
                        <MergeTag label="Order ID" />
                    </div>

                    {/* Editor Toolbar */}
                    <div className="px-4 py-3 flex items-center justify-between bg-white">
                        <div className="flex items-center gap-1">
                            <div className="flex items-center bg-gray-100 rounded-lg p-1 mr-2">
                                <EditorButton icon={<FiBold />} />
                                <EditorButton icon={<FiItalic />} />
                                <EditorButton icon={<FiUnderline />} />
                            </div>
                            <EditorButton icon={<FiList />} />
                            <EditorButton icon={<FiLink />} />
                            <EditorButton icon={<FiSmile />} />
                            <EditorButton icon={<FiImage />} />
                            <EditorButton icon={<FiPaperclip />} />
                        </div>

                        <div className="flex items-center gap-2">
                            <div className="flex items-center mr-2">
                                <button className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-600 text-white pl-5 pr-3 py-2.5 rounded-l-xl font-bold transition-all active:scale-95 text-sm shadow-sm">
                                    {isBulk ? `Send Campaign (${to.length})` : 'Send'}
                                    <FiSend className="w-4 h-4 ml-1" />
                                </button>
                                <button className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2.5 rounded-r-xl border-l border-emerald-400 transition-all font-bold">
                                    <FiChevronDown />
                                </button>
                            </div>
                            <button className="p-2.5 text-blue-500 hover:bg-blue-50 rounded-xl transition-all" title="AI Assist">
                                <FiZap className="w-5 h-5 fill-blue-500" />
                            </button>
                        </div>
                    </div>
                </div>

                {/* Templates Slide-in Panel */}
                {showTemplates && (
                    <div className="absolute top-0 right-0 bottom-0 w-80 bg-white shadow-2xl border-l border-gray-100 z-30 animate-in slide-in-from-right duration-300 flex flex-col">
                        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
                            <h3 className="font-bold text-gray-900">Email Templates</h3>
                            <button onClick={() => setShowTemplates(false)} className="text-gray-400 hover:text-gray-600">
                                <FiX />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 space-y-3">
                            <TemplateCard title="Prescription Refill Reminder" preview="Hello {{patient_name}}, this is a reminder that your..." />
                            <TemplateCard title="Doctor Referral Follow-up" preview="Dear Dr. {{doctor_name}}, we are following up on..." />
                            <TemplateCard title="Pending Order Update" preview="Your order #{{order_id}} is currently being..." />
                            <TemplateCard title="New Patient Welcome" preview="Welcome to HopeRx Pharmacy! We are glad to..." />
                        </div>
                        <div className="p-4 border-t border-gray-100">
                            <button className="w-full py-2.5 flex items-center justify-center gap-2 border-2 border-dashed border-gray-200 text-gray-400 font-bold rounded-xl hover:border-emerald-300 hover:text-emerald-500 transition-all">
                                <FiPlus />
                                <span>Create New</span>
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

const SmartChip = ({ label, count, onClick }: { label: string, count: number, onClick: () => void }) => (
    <button onClick={onClick} className="flex items-center gap-2 px-3 py-1.5 border border-gray-100 hover:border-emerald-300 hover:bg-emerald-50 rounded-full transition-all whitespace-nowrap group">
        <span className="text-xs font-semibold text-gray-600 group-hover:text-emerald-700">{label}</span>
        <span className="text-[10px] bg-gray-100 group-hover:bg-emerald-100 px-1.5 rounded-full text-gray-500 group-hover:text-emerald-700">{count}</span>
    </button>
);

const EditorButton = ({ icon }: { icon: React.ReactNode }) => (
    <button className="p-2 text-gray-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-all">
        {React.cloneElement(icon as React.ReactElement, { className: 'w-4 h-4' })}
    </button>
);

const MergeTag = ({ label }: { label: string }) => (
    <button className="text-[10px] font-bold text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 px-2 py-0.5 rounded transition-all whitespace-nowrap">
        {`{{${label.toLowerCase().replace(' ', '_')}}}`}
    </button>
);

const TemplateCard = ({ title, preview }: { title: string, preview: string }) => (
    <div className="group p-3 border border-gray-100 rounded-xl hover:border-emerald-500 hover:shadow-sm transition-all cursor-pointer bg-white relative">
        <h4 className="text-xs font-bold text-gray-900 group-hover:text-emerald-600 transition-colors truncate">{title}</h4>
        <p className="text-[10px] text-gray-400 mt-1 line-clamp-2">{preview}</p>
        <div className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <FiPlus className="w-3 h-3 text-emerald-500" />
        </div>
    </div>
);

export default ComposeModal;
