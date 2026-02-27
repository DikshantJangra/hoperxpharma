'use client';

import React from 'react';
import {
    FiMail,
    FiSend,
    FiFileText,
    FiInbox,
    FiStar,
    FiClock,
    FiSettings,
    FiHelpCircle,
    FiPlus,
    FiChevronDown,
    FiHeart,
    FiActivity,
    FiBox,
    FiArchive,
    FiTriangle
} from 'react-icons/fi';
import { IoMdImages } from 'react-icons/io';

interface EmailSidebarProps {
    activeSection: string;
    setActiveSection: (section: string) => void;
    accounts: any[];
    primaryAccount: any;
    unreadCount?: number;
    onCompose: () => void;
}

const EmailSidebar: React.FC<EmailSidebarProps> = ({
    activeSection,
    setActiveSection,
    accounts,
    primaryAccount,
    unreadCount,
    onCompose
}) => {
    return (
        <div className="w-[260px] h-screen bg-white border-r border-gray-200 flex flex-col shrink-0">
            {/* Account Switcher */}
            <div className="p-4 border-b border-gray-100">
                <div className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded-lg cursor-pointer group transition-colors">
                    <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 font-bold overflow-hidden">
                        {primaryAccount?.email?.charAt(0).toUpperCase() || 'H'}
                    </div>
                    <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-semibold text-gray-900 truncate">HopeRx Mail</h3>
                        <p className="text-xs text-gray-500 truncate">{primaryAccount?.email}</p>
                    </div>
                    <FiChevronDown className="w-4 h-4 text-gray-400 group-hover:text-gray-600 transition-colors" />
                </div>
            </div>

            <div className="flex-1 overflow-y-auto pt-4 px-3 space-y-6">
                {/* Compose Button */}
                <button
                    onClick={onCompose}
                    className="w-full flex items-center justify-center gap-2 py-3 px-6 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 text-white font-bold shadow-md hover:shadow-lg transform transition-all active:scale-95 group"
                >
                    <FiPlus className="w-5 h-5 group-hover:rotate-90 transition-transform duration-300" />
                    <span>Compose</span>
                </button>

                {/* Primary Views */}
                <div className="space-y-1">
                    <SidebarItem
                        icon={<FiInbox />}
                        label="Inbox"
                        active={activeSection === 'inbox'}
                        onClick={() => setActiveSection('inbox')}
                        badge={unreadCount}
                    />
                    <SidebarItem
                        icon={<FiSend />}
                        label="Sent"
                        active={activeSection === 'sent'}
                        onClick={() => setActiveSection('sent')}
                    />
                    <SidebarItem
                        icon={<FiFileText />}
                        label="Drafts"
                        active={activeSection === 'drafts'}
                        onClick={() => setActiveSection('drafts')}
                    />
                    <SidebarItem
                        icon={<FiClock />}
                        label="Scheduled"
                        active={activeSection === 'scheduled'}
                        onClick={() => setActiveSection('scheduled')}
                    />
                    <SidebarItem
                        icon={<FiStar />}
                        label="Starred"
                        active={activeSection === 'starred'}
                        onClick={() => setActiveSection('starred')}
                    />
                    <SidebarItem
                        icon={<FiArchive />}
                        label="All Mail"
                        active={activeSection === 'all'}
                        onClick={() => setActiveSection('all')}
                    />
                </div>

                {/* Smart Folders */}
                <div className="space-y-1">
                    <p className="px-3 text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Smart Lists</p>
                    <SidebarItem
                        icon={<FiActivity className="text-emerald-500" />}
                        label="Patients"
                        active={activeSection === 'patients'}
                        onClick={() => setActiveSection('patients')}
                        small
                    />
                    <SidebarItem
                        icon={<FiHeart className="text-purple-500" />}
                        label="Prescribers"
                        active={activeSection === 'prescribers'}
                        onClick={() => setActiveSection('prescribers')}
                        small
                    />
                    <SidebarItem
                        icon={<FiBox className="text-orange-500" />}
                        label="Suppliers"
                        active={activeSection === 'suppliers'}
                        onClick={() => setActiveSection('suppliers')}
                        small
                    />
                    <SidebarItem
                        icon={<IoMdImages className="text-blue-500" />}
                        label="Bulk Campaigns"
                        active={activeSection === 'campaigns'}
                        onClick={() => setActiveSection('campaigns')}
                        small
                    />
                </div>

                {/* Labels */}
                <div className="space-y-1">
                    <div className="flex items-center justify-between px-3 mb-2">
                        <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Labels</p>
                        <FiChevronDown className="w-3 h-3 text-gray-400" />
                    </div>
                    <LabelItem color="bg-red-400" label="Urgent" />
                    <LabelItem color="bg-blue-400" label="Follow-up" />
                    <LabelItem color="bg-emerald-400" label="Prescription" />
                    <LabelItem color="bg-orange-400" label="Supplier Order" />
                </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-gray-100 bg-gray-50/50">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                        <FooterIcon icon={<FiSettings />} onClick={() => setActiveSection('settings')} hasNotification />
                        <FooterIcon icon={<FiHelpCircle />} onClick={() => { }} />
                    </div>
                    <div className="w-24 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500 w-[65%]" />
                    </div>
                </div>
            </div>
        </div>
    );
};

interface SidebarItemProps {
    icon: React.ReactNode;
    label: string;
    active?: boolean;
    onClick: () => void;
    badge?: number;
    small?: boolean;
}

const SidebarItem: React.FC<SidebarItemProps> = ({ icon, label, active, onClick, badge, small }) => {
    return (
        <button
            onClick={onClick}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-full transition-all duration-150 ${active
                ? 'bg-emerald-50 text-emerald-700 font-semibold shadow-sm'
                : 'text-gray-600 hover:bg-gray-100 active:bg-gray-200'
                }`}
        >
            <div className="flex items-center gap-3">
                <span className={`${active ? 'text-emerald-600' : 'text-gray-400'} ${small ? 'w-4 h-4' : 'w-5 h-5'} flex items-center justify-center`}>
                    {icon}
                </span>
                <span className={`${small ? 'text-xs' : 'text-sm'}`}>{label}</span>
            </div>
            {badge !== undefined && badge > 0 && (
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${active ? 'bg-emerald-200 text-emerald-800' : 'bg-gray-200 text-gray-600'}`}>
                    {badge}
                </span>
            )}
        </button>
    );
};

const LabelItem = ({ color, label }: { color: string, label: string }) => (
    <button className="w-full flex items-center gap-3 px-3 py-1.5 rounded-lg text-xs text-gray-600 hover:bg-gray-100 transition-colors">
        <div className={`w-2 h-2 rounded-full ${color}`} />
        <span>{label}</span>
    </button>
);

const FooterIcon = ({ icon, onClick, hasNotification }: { icon: React.ReactNode, onClick: () => void, hasNotification?: boolean }) => (
    <button onClick={onClick} className="p-2 text-gray-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-all relative">
        {icon}
        {hasNotification && (
            <span className="absolute top-2 right-2 w-1.5 h-1.5 bg-emerald-500 rounded-full border border-white" />
        )}
    </button>
);

export default EmailSidebar;
