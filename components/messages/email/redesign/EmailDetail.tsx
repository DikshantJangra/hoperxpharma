'use client';

import React, { useState } from 'react';
import {
    FiArrowLeft,
    FiCornerUpLeft,
    FiCornerUpRight,
    FiArchive,
    FiTrash2,
    FiMoreHorizontal,
    FiExternalLink,
    FiUser,
    FiPaperclip,
    FiCheckCircle,
    FiEye,
    FiMousePointer
} from 'react-icons/fi';

interface EmailDetailProps {
    email: any;
    onClose: () => void;
    onReply: (content?: string) => void;
    onArchive?: (email: any) => void;
    onDelete?: (email: any) => void;
}

const EmailDetail: React.FC<EmailDetailProps> = ({
    email,
    onClose,
    onReply,
    onArchive,
    onDelete
}) => {
    const [isReplyExpanded, setIsReplyExpanded] = useState(false);
    const [replyContent, setReplyContent] = useState('');

    const recipient = Array.isArray(email.to) ? email.to[0] : email.to;
    const recipientStr = recipient || 'Unknown';

    return (
        <div className="flex-1 h-full bg-white flex flex-col animate-in slide-in-from-right duration-300 overflow-hidden">
            {/* Detail Header */}
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-4">
                    <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full text-gray-500 lg:hidden">
                        <FiArrowLeft />
                    </button>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => onArchive?.(email)}
                            className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 transition-colors"
                        >
                            <FiArchive className="w-5 h-5" />
                        </button>
                        <button
                            onClick={() => onDelete?.(email)}
                            className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 transition-colors"
                        >
                            <FiTrash2 className="w-5 h-5" />
                        </button>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => onReply()}
                        className="flex items-center gap-2 px-4 py-2 hover:bg-gray-100 rounded-lg text-gray-600 font-medium transition-colors text-sm"
                    >
                        <FiCornerUpLeft />
                        <span>Reply</span>
                    </button>
                    <button className="p-2 hover:bg-gray-100 rounded-lg text-gray-500 transition-colors">
                        <FiMoreHorizontal className="w-5 h-5" />
                    </button>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto">
                <div className="max-w-4xl mx-auto px-8 py-8 space-y-8">
                    {/* Subject Line */}
                    <h1 className="text-2xl font-bold text-gray-900 leading-tight">
                        {email.subject}
                    </h1>

                    {/* Contact Info Card */}
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-100">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 text-lg font-bold">
                                {recipientStr.charAt(0).toUpperCase()}
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="font-semibold text-gray-900">{recipientStr}</span>
                                    {Array.isArray(email.to) && email.to.length > 1 && (
                                        <span className="text-[10px] text-gray-400">+{email.to.length - 1} more</span>
                                    )}
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase tracking-wider">
                                        Patient
                                    </span>
                                </div>
                                <p className="text-xs text-gray-500">To: you@hoperx.com • {new Date(email.sentAt).toLocaleTimeString()}</p>
                            </div>
                        </div>
                        <button className="flex items-center gap-2 text-emerald-600 hover:text-emerald-700 font-semibold text-sm transition-colors group">
                            <FiUser className="group-hover:scale-110 transition-transform" />
                            <span>View in CRM</span>
                            <FiExternalLink className="w-3 h-3" />
                        </button>
                    </div>

                    {/* Email Content */}
                    <div className="prose prose-sm max-w-none text-gray-800 leading-relaxed min-h-[300px]">
                        {/* If it's HTML, we'd use dangerouslySetInnerHTML here. For now, rendering text. */}
                        {email.bodyHtml ? (
                            <div dangerouslySetInnerHTML={{ __html: email.bodyHtml }} />
                        ) : (
                            <p className="whitespace-pre-wrap">{email.bodyText || "No content available."}</p>
                        )}
                    </div>

                    {/* Attachments Section */}
                    {email.attachments && email.attachments.length > 0 && (
                        <div className="pt-8 border-t border-gray-100">
                            <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
                                <FiPaperclip className="text-gray-400" />
                                Attachments ({email.attachments.length})
                            </h3>
                            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                                {email.attachments.map((att: any, idx: number) => (
                                    <div key={idx} className="flex items-center gap-3 p-3 bg-white border border-gray-200 rounded-xl hover:border-emerald-300 hover:shadow-sm cursor-pointer transition-all">
                                        <div className="w-8 h-8 rounded bg-gray-50 flex items-center justify-center">
                                            <FiPaperclip className="text-gray-400 text-sm" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs font-medium text-gray-900 truncate">{att.filename}</p>
                                            <p className="text-[10px] text-gray-500 uppercase">{att.contentType?.split('/')[1] || 'FILE'}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Activity Timeline */}
                    <div className="pt-12 border-t border-gray-100 shrink-0">
                        <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-6 px-1">Email Journey</h3>
                        <div className="flex items-center gap-1">
                            <TimelineStep icon={<FiCheckCircle />} label="Sent" time={new Date(email.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} active />
                            <TimelineConnector active />
                            <TimelineStep icon={<FiCheckCircle />} label="Delivered" time="15:32" active />
                            <TimelineConnector active={!!email.openedAt} />
                            <TimelineStep icon={<FiEye />} label="Opened" time={email.openedAt ? new Date(email.openedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'} active={!!email.openedAt} />
                            <TimelineConnector active={!!email.clickedAt} />
                            <TimelineStep icon={<FiMousePointer />} label="Clicked" time={email.clickedAt ? new Date(email.clickedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'} active={!!email.clickedAt} />
                        </div>
                    </div>

                    {/* Inline Reply Placeholder */}
                    <div className="pt-8 pb-12">
                        {!isReplyExpanded ? (
                            <div
                                onClick={() => setIsReplyExpanded(true)}
                                className="p-4 bg-gray-50 border border-gray-200 rounded-2xl text-gray-400 text-sm cursor-text hover:bg-gray-100 transition-all flex items-center gap-3"
                            >
                                <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700">
                                    <FiCornerUpLeft className="w-4 h-4" />
                                </div>
                                <span>Click here to <span className="text-emerald-600 font-semibold">Reply</span>...</span>
                            </div>
                        ) : (
                            <div className="bg-white border-2 border-emerald-500 rounded-2xl overflow-hidden shadow-xl animate-in zoom-in-95 duration-200">
                                <div className="bg-gray-50 px-4 py-2 border-b border-gray-100 flex items-center justify-between">
                                    <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Replying to {recipientStr}</span>
                                    <button onClick={() => setIsReplyExpanded(false)} className="text-gray-400 hover:text-gray-600">✕</button>
                                </div>
                                <textarea
                                    autoFocus
                                    className="w-full p-4 text-sm focus:outline-none min-h-[150px] resize-none"
                                    placeholder="Write your message..."
                                    value={replyContent}
                                    onChange={(e) => setReplyContent(e.target.value)}
                                />
                                <div className="p-3 bg-gray-50 flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <button className="p-2 hover:bg-gray-200 rounded-lg text-gray-500"><FiPaperclip /></button>
                                    </div>
                                    <button
                                        onClick={() => {
                                            onReply(replyContent);
                                            setIsReplyExpanded(false);
                                            setReplyContent('');
                                        }}
                                        className="px-6 py-2 bg-emerald-500 text-white font-bold rounded-lg hover:bg-emerald-600 transition-colors shadow-sm"
                                    >
                                        Send Reply
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

const TimelineStep = ({ icon, label, time, active }: { icon: React.ReactNode, label: string, time: string, active: boolean }) => (
    <div className="flex flex-col items-center gap-2 group">
        <div className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all duration-300 ${active ? 'bg-emerald-100 border-emerald-500 text-emerald-600 scale-110 shadow-sm' : 'bg-gray-50 border-gray-200 text-gray-300'}`}>
            {icon}
        </div>
        <div className="text-center group-hover:translate-y-[-2px] transition-transform">
            <p className={`text-[10px] font-bold ${active ? 'text-gray-900' : 'text-gray-400'}`}>{label}</p>
            <p className="text-[9px] text-gray-400">{time}</p>
        </div>
    </div>
);

const TimelineConnector = ({ active }: { active: boolean }) => (
    <div className="flex-1 h-[2px] mb-8 bg-gray-100 relative overflow-hidden">
        <div className={`absolute inset-0 bg-emerald-500 transition-all duration-500 ${active ? 'w-full' : 'w-0'}`} />
    </div>
);

export default EmailDetail;
