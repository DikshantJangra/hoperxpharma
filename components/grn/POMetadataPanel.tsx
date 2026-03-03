'use client';

import React, { useState } from 'react';
import { HiOutlineChevronDown, HiOutlineChevronUp, HiOutlinePaperClip, HiOutlineEnvelope, HiOutlineChatBubbleLeftRight, HiOutlineCheckCircle, HiOutlineXCircle } from 'react-icons/hi2';
import { FiCalendar, FiUser, FiClock } from 'react-icons/fi';

interface POMetadataPanelProps {
    po: any;
}

export default function POMetadataPanel({ po }: POMetadataPanelProps) {
    const [isExpanded, setIsExpanded] = useState(false);

    const formatDate = (dateStr: string) => {
        if (!dateStr) return 'N/A';
        const date = new Date(dateStr);
        return date.toLocaleDateString('en-IN', { 
            day: '2-digit', 
            month: 'short', 
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const hasAttachments = po.attachments && po.attachments.length > 0;
    const emailSent = po.emailSentAt || po.sentAt;
    const whatsappSent = po.whatsappSentAt;

    return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            {/* Header - Always Visible */}
            <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="w-full px-6 py-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
            >
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center">
                        <HiOutlinePaperClip className="h-5 w-5 text-blue-600" />
                    </div>
                    <div className="text-left">
                        <h3 className="text-sm font-semibold text-gray-900">Purchase Order Details</h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                            {hasAttachments && `${po.attachments.length} attachment(s)`}
                            {hasAttachments && (emailSent || whatsappSent) && ' • '}
                            {emailSent && 'Email sent'}
                            {emailSent && whatsappSent && ' • '}
                            {whatsappSent && 'WhatsApp sent'}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    {/* Quick Status Indicators */}
                    <div className="flex items-center gap-1">
                        {hasAttachments && (
                            <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center">
                                <HiOutlinePaperClip className="h-3.5 w-3.5 text-blue-600" />
                            </div>
                        )}
                        {emailSent && (
                            <div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center">
                                <HiOutlineEnvelope className="h-3.5 w-3.5 text-emerald-600" />
                            </div>
                        )}
                        {whatsappSent && (
                            <div className="w-6 h-6 rounded-full bg-green-100 flex items-center justify-center">
                                <HiOutlineChatBubbleLeftRight className="h-3.5 w-3.5 text-green-600" />
                            </div>
                        )}
                    </div>
                    {isExpanded ? (
                        <HiOutlineChevronUp className="h-5 w-5 text-gray-400" />
                    ) : (
                        <HiOutlineChevronDown className="h-5 w-5 text-gray-400" />
                    )}
                </div>
            </button>

            {/* Expanded Content */}
            {isExpanded && (
                <div className="px-6 pb-6 space-y-4 border-t border-gray-100 pt-4 animate-in slide-in-from-top-2">
                    {/* PO Basic Info */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div>
                            <span className="text-xs text-gray-500 uppercase tracking-wider flex items-center gap-1">
                                <FiCalendar className="h-3 w-3" />
                                Created
                            </span>
                            <p className="text-sm font-medium text-gray-900 mt-1">
                                {formatDate(po.createdAt)}
                            </p>
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 uppercase tracking-wider flex items-center gap-1">
                                <FiUser className="h-3 w-3" />
                                Created By
                            </span>
                            <p className="text-sm font-medium text-gray-900 mt-1">
                                {po.createdBy?.name || po.createdBy?.firstName || 'System'}
                            </p>
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 uppercase tracking-wider flex items-center gap-1">
                                <FiClock className="h-3 w-3" />
                                Expected Delivery
                            </span>
                            <p className="text-sm font-medium text-gray-900 mt-1">
                                {po.expectedDeliveryDate ? formatDate(po.expectedDeliveryDate) : 'Not specified'}
                            </p>
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 uppercase tracking-wider">Status</span>
                            <p className="text-sm font-medium text-gray-900 mt-1">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                                    po.status === 'SENT' ? 'bg-blue-100 text-blue-700' :
                                    po.status === 'PARTIALLY_RECEIVED' ? 'bg-yellow-100 text-yellow-700' :
                                    'bg-gray-100 text-gray-700'
                                }`}>
                                    {po.status}
                                </span>
                            </p>
                        </div>
                    </div>

                    {/* Supplier Info */}
                    <div className="bg-gray-50 rounded-lg p-4">
                        <h4 className="text-xs font-semibold text-gray-700 uppercase tracking-wider mb-3">Supplier Information</h4>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <span className="text-xs text-gray-500">Name</span>
                                <p className="text-sm font-medium text-gray-900 mt-0.5">{po.supplier?.name || 'N/A'}</p>
                            </div>
                            <div>
                                <span className="text-xs text-gray-500">GSTIN</span>
                                <p className="text-sm font-mono text-gray-900 mt-0.5">{po.supplier?.gstin || 'N/A'}</p>
                            </div>
                            {po.supplier?.contact?.email && (
                                <div>
                                    <span className="text-xs text-gray-500">Email</span>
                                    <p className="text-sm text-gray-900 mt-0.5">{po.supplier.contact.email}</p>
                                </div>
                            )}
                            {po.supplier?.contact?.phone && (
                                <div>
                                    <span className="text-xs text-gray-500">Phone</span>
                                    <p className="text-sm text-gray-900 mt-0.5">{po.supplier.contact.phone}</p>
                                </div>
                            )}
                        </div>
                        {po.paymentTerms && (
                            <div className="mt-3 pt-3 border-t border-gray-200">
                                <span className="text-xs text-gray-500">Payment Terms</span>
                                <p className="text-sm text-gray-900 mt-0.5">{po.paymentTerms}</p>
                            </div>
                        )}
                    </div>

                    {/* Communication Status */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className={`p-4 rounded-lg border-2 ${emailSent ? 'bg-emerald-50 border-emerald-200' : 'bg-gray-50 border-gray-200'}`}>
                            <div className="flex items-center gap-2 mb-2">
                                {emailSent ? (
                                    <HiOutlineCheckCircle className="h-5 w-5 text-emerald-600" />
                                ) : (
                                    <HiOutlineXCircle className="h-5 w-5 text-gray-400" />
                                )}
                                <span className="text-sm font-semibold text-gray-900">Email</span>
                            </div>
                            {emailSent ? (
                                <div>
                                    <p className="text-xs text-gray-600">Sent on</p>
                                    <p className="text-sm font-medium text-gray-900 mt-0.5">{formatDate(emailSent)}</p>
                                </div>
                            ) : (
                                <p className="text-xs text-gray-500">Not sent</p>
                            )}
                        </div>

                        <div className={`p-4 rounded-lg border-2 ${whatsappSent ? 'bg-green-50 border-green-200' : 'bg-gray-50 border-gray-200'}`}>
                            <div className="flex items-center gap-2 mb-2">
                                {whatsappSent ? (
                                    <HiOutlineCheckCircle className="h-5 w-5 text-green-600" />
                                ) : (
                                    <HiOutlineXCircle className="h-5 w-5 text-gray-400" />
                                )}
                                <span className="text-sm font-semibold text-gray-900">WhatsApp</span>
                            </div>
                            {whatsappSent ? (
                                <div>
                                    <p className="text-xs text-gray-600">Sent on</p>
                                    <p className="text-sm font-medium text-gray-900 mt-0.5">{formatDate(whatsappSent)}</p>
                                </div>
                            ) : (
                                <p className="text-xs text-gray-500">Not sent</p>
                            )}
                        </div>
                    </div>

                    {/* Attachments */}
                    {hasAttachments && (
                        <div>
                            <h4 className="text-xs font-semibold text-gray-700 uppercase tracking-wider mb-3">Attachments from PO</h4>
                            <div className="space-y-2">
                                {po.attachments.map((att: any) => (
                                    <div
                                        key={att.id}
                                        className="flex items-center justify-between px-4 py-3 bg-gray-50 rounded-lg border border-gray-200 hover:border-blue-300 hover:bg-blue-50 transition-colors"
                                    >
                                        <div className="flex items-center gap-3">
                                            <HiOutlinePaperClip className="h-5 w-5 text-gray-400" />
                                            <div>
                                                <p className="text-sm font-medium text-gray-900">{att.fileName || att.name || 'Attachment'}</p>
                                                {att.uploadedAt && (
                                                    <p className="text-xs text-gray-500 mt-0.5">
                                                        Uploaded {formatDate(att.uploadedAt)}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                        {att.url && (
                                            <a
                                                href={att.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="px-3 py-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-100 rounded-lg transition-colors"
                                            >
                                                View
                                            </a>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Notes */}
                    {po.notes && (
                        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                            <h4 className="text-xs font-semibold text-yellow-900 uppercase tracking-wider mb-2">PO Notes</h4>
                            <p className="text-sm text-yellow-800">{po.notes}</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
