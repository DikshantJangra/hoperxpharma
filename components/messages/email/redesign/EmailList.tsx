'use client';

import React, { useState } from 'react';
import {
    FiSearch,
    FiRefreshCw,
    FiFilter,
    FiMoreVertical,
    FiStar,
    FiArchive,
    FiTrash2,
    FiCheck,
    FiRotateCcw,
    FiClock,
    FiEye,
    FiInbox
} from 'react-icons/fi';

interface EmailListProps {
    emails: any[];
    isLoading: boolean;
    activeTab: string;
    setActiveTab: (tab: string) => void;
    onSelectEmail: (email: any) => void;
    onRefresh: () => void;
    onSearch: (query: string) => void;
    onStar?: (email: any) => void;
    onArchive?: (email: any) => void;
    onDelete?: (email: any) => void;
    selectedEmailId?: string;
}

const EmailList: React.FC<EmailListProps> = ({
    emails,
    isLoading,
    activeTab,
    setActiveTab,
    onSelectEmail,
    onRefresh,
    onSearch,
    onStar,
    onArchive,
    onDelete,
    selectedEmailId
}) => {
    const [searchQuery, setSearchQuery] = useState('');

    const tabs = [
        { id: 'all', label: 'All' },
        { id: 'patients', label: 'Patients' },
        { id: 'prescribers', label: 'Prescribers' },
        { id: 'suppliers', label: 'Suppliers' },
        { id: 'campaigns', label: 'Campaigns' },
    ];

    return (
        <div className="flex-1 min-w-[380px] h-full bg-white border-r border-gray-200 flex flex-col relative z-0">
            {/* Search and Toolbar */}
            <div className="p-4 border-b border-gray-100 space-y-4">
                <div className="relative group">
                    <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-emerald-500 transition-colors" />
                    <input
                        type="text"
                        placeholder="Search messages..."
                        value={searchQuery}
                        onChange={(e) => {
                            setSearchQuery(e.target.value);
                            onSearch(e.target.value);
                        }}
                        className="w-full bg-gray-100 border-none rounded-xl py-2.5 pl-10 pr-4 text-sm focus:bg-white focus:ring-2 focus:ring-emerald-500/20 transition-all"
                    />
                </div>

                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                        <button className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 transition-colors">
                            <input type="checkbox" className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500" />
                        </button>
                        <button onClick={onRefresh} className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 transition-colors" title="Refresh">
                            <FiRefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                        </button>
                        <button className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 transition-colors" title="Filter">
                            <FiFilter className="w-4 h-4" />
                        </button>
                    </div>
                    <button className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 transition-colors">
                        <FiMoreVertical className="w-4 h-4" />
                    </button>
                </div>
            </div>

            {/* Pill Tabs */}
            <div className="px-4 py-2 border-b border-gray-100 flex items-center gap-2 overflow-x-auto no-scrollbar">
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all ${activeTab === tab.id
                            ? 'bg-emerald-100 text-emerald-700 shadow-sm'
                            : 'text-gray-500 hover:bg-gray-100'
                            }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Email List Rows */}
            <div className="flex-1 overflow-y-auto">
                {isLoading ? (
                    <div className="p-8 flex flex-col items-center justify-center space-y-3">
                        <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                        <p className="text-sm text-gray-500">Loading your inbox...</p>
                    </div>
                ) : emails.length === 0 ? (
                    <div className="p-12 flex flex-col items-center justify-center text-center">
                        <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-4">
                            <FiInbox className="w-8 h-8 text-gray-300" />
                        </div>
                        <h3 className="text-gray-900 font-medium">No messages found</h3>
                        <p className="text-gray-500 text-sm mt-1">Try adjusting your filters or search.</p>
                    </div>
                ) : (
                    emails.map((email) => (
                        <EmailRow
                            key={email.id}
                            email={email}
                            isSelected={selectedEmailId === email.id}
                            onClick={() => onSelectEmail(email)}
                            onStar={() => onStar?.(email)}
                            onArchive={() => onArchive?.(email)}
                            onDelete={() => onDelete?.(email)}
                        />
                    ))
                )}
            </div>
        </div>
    );
};

interface EmailRowProps {
    email: any;
    onClick: () => void;
    isSelected: boolean;
    onStar: () => void;
    onArchive: () => void;
    onDelete: () => void;
}

const EmailRow: React.FC<EmailRowProps> = ({ email, onClick, isSelected, onStar, onArchive, onDelete }) => {
    // Helper to get contact type and color
    // In a real app, this would come from the database/contact record
    const getContactMeta = (to: string) => {
        const lower = to.toLowerCase();
        if (lower.includes('doctor') || lower.includes('dr.')) return { type: 'prescriber', color: 'border-purple-400' };
        if (lower.includes('pharmacy') || lower.includes('supplier')) return { type: 'supplier', color: 'border-orange-400' };
        return { type: 'patient', color: 'border-emerald-400' };
    };

    const recipient = Array.isArray(email.to) ? email.to[0] : email.to;
    const recipientStr = recipient || 'Unknown';
    const meta = getContactMeta(recipientStr);
    const initials = recipientStr.includes('@')
        ? recipientStr.split('@')[0].substring(0, 2).toUpperCase()
        : recipientStr.substring(0, 2).toUpperCase();

    return (
        <div
            onClick={onClick}
            className={`group flex items-start gap-4 p-4 cursor-pointer border-b border-gray-50 relative transition-all duration-150 ${isSelected ? 'bg-emerald-50/50' : 'hover:bg-gray-50'
                }`}
        >
            {/* Selected Indicator */}
            {isSelected && <div className="absolute left-0 top-0 bottom-0 w-1 bg-emerald-500" />}

            {/* Avatar with Ring */}
            <div className="relative shrink-0">
                <div className={`w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-sm font-semibold text-gray-600 border-2 ${meta.color}`}>
                    {initials}
                </div>
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-0.5">
                    <span className={`text-sm ${email.status === 'SENT' ? 'text-gray-900' : 'font-bold text-gray-900'} truncate`}>
                        {recipientStr}
                        {Array.isArray(email.to) && email.to.length > 1 && (
                            <span className="ml-1 text-[10px] text-gray-400">+{email.to.length - 1}</span>
                        )}
                    </span>
                    <span className="text-[10px] text-gray-400 font-medium">
                        {new Date(email.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                </div>

                <h4 className="text-xs font-semibold text-gray-800 truncate mb-0.5">
                    {email.subject}
                </h4>

                <div className="flex items-center gap-2">
                    <p className="text-xs text-gray-500 truncate flex-1">
                        {email.bodyText || "No preview available..."}
                    </p>
                    <StatusChip status={email.status} />
                </div>
            </div>

            {/* Hover Actions */}
            <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity bg-white p-1 rounded-lg shadow-sm border border-gray-100">
                <ActionButton icon={<FiStar className="w-3.5 h-3.5" />} onClick={(e) => { e.stopPropagation(); onStar(); }} />
                <ActionButton icon={<FiArchive className="w-3.5 h-3.5" />} onClick={(e) => { e.stopPropagation(); onArchive(); }} />
                <ActionButton icon={<FiTrash2 className="w-3.5 h-3.5" />} onClick={(e) => { e.stopPropagation(); onDelete(); }} />
            </div>
        </div>
    );
};

const StatusChip = ({ status }: { status: string }) => {
    const styles: any = {
        SENT: 'bg-emerald-50 text-emerald-600 border-emerald-100',
        FAILED: 'bg-red-50 text-red-600 border-red-100',
        SCHEDULED: 'bg-amber-50 text-amber-600 border-amber-100',
        OPENED: 'bg-blue-50 text-blue-600 border-blue-100',
        DELIVERED: 'bg-gray-50 text-gray-600 border-gray-100',
    };

    const icons: any = {
        SENT: <FiCheck className="w-2.5 h-2.5" />,
        FAILED: <FiRotateCcw className="w-2.5 h-2.5" />,
        SCHEDULED: <FiClock className="w-2.5 h-2.5" />,
        OPENED: <FiEye className="w-2.5 h-2.5" />,
    };

    return (
        <span className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider border ${styles[status] || styles.DELIVERED}`}>
            {icons[status]}
            {status}
        </span>
    );
};

const ActionButton = ({ icon, onClick }: { icon: React.ReactNode, onClick?: (e: any) => void }) => (
    <button onClick={onClick} className="p-1.5 hover:bg-gray-50 text-gray-400 hover:text-emerald-500 rounded transition-colors">
        {icon}
    </button>
);

export default EmailList;
