'use client';

import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api/client';
import { FiCheck, FiX, FiClock, FiDownload } from 'react-icons/fi';

interface Payment {
    id: string;
    amount: number;
    amountPaise: number;
    currency: string;
    status: string;
    method: string | null;
    razorpayOrderId: string;
    razorpayPaymentId: string | null;
    planName: string;
    planDisplayName: string;
    billingCycle: string;
    createdAt: string;
    completedAt: string | null;
}

interface PaymentHistoryProps {
    storeId: string;
}

export function PaymentHistory({ storeId }: PaymentHistoryProps) {
    const [payments, setPayments] = useState<Payment[]>([]);
    const [loading, setLoading] = useState(true);
    const [pagination, setPagination] = useState({ total: 0, hasMore: false });

    useEffect(() => {
        fetchPayments();
    }, [storeId]);

    const fetchPayments = async () => {
        try {
            const response = await apiClient.get(`/subscriptions/payments?storeId=${storeId}&limit=20`);
            const data = response.data?.data || response.data;
            setPayments(data?.payments || []);
            setPagination(data?.pagination || { total: 0, hasMore: false });
        } catch (error: any) {
            console.error('[PaymentHistory] Failed to fetch payment history:', error);
            setPayments([]);
        } finally {
            setLoading(false);
        }
    };

    const getStatusBadge = (status: string) => {
        const badges = {
            SUCCESS: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', label: 'Paid' },
            PROCESSING: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', label: 'Processing' },
            FAILED: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', label: 'Failed' },
            INITIATED: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', label: 'Initiated' },
            EXPIRED: { bg: 'bg-gray-100', text: 'text-gray-500', border: 'border-gray-200', label: 'Expired' },
        };
        const badge = badges[status as keyof typeof badges] || badges.INITIATED;

        return (
            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${badge.bg} ${badge.text} ${badge.border}`}>
                {badge.label}
            </span>
        );
    };

    const formatAmount = (amount: number, currency: string) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: currency,
            minimumFractionDigits: 0,
        }).format(amount);
    };

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        return {
            full: date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
            time: date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
        };
    };

    const handleDownloadInvoice = async (paymentId: string) => {
        try {
            const response = await apiClient.post(`/subscriptions/payments/${paymentId}/invoice`, {}, {
                responseType: 'blob'
            });

            const url = window.URL.createObjectURL(response);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `INV-${paymentId.slice(0, 8).toUpperCase()}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
        } catch (error: any) {
            console.error('Failed to download invoice:', error);
            alert('Failed to download invoice. Please try again.');
        }
    };

    if (loading) {
        return (
            <div className="space-y-4">
                {[1, 2, 3].map(i => (
                    <div key={i} className="animate-pulse bg-gray-50 rounded-2xl h-24 border border-gray-100" />
                ))}
            </div>
        );
    }

    if (payments.length === 0) {
        return (
            <div className="bg-gray-50/50 rounded-3xl border-2 border-dashed border-gray-200 p-12 text-center">
                <div className="w-16 h-16 bg-white rounded-2xl shadow-sm border border-gray-100 flex items-center justify-center mx-auto mb-4">
                    <FiClock className="w-8 h-8 text-gray-300" />
                </div>
                <h4 className="text-gray-900 font-bold mb-1">No transaction history</h4>
                <p className="text-gray-500 text-sm max-w-xs mx-auto">Once you make a payment, your invoices will appear here.</p>
            </div>
        );
    }

    return (
        <div className="space-y-3">
            {payments.map((payment) => {
                const date = formatDate(payment.createdAt);
                return (
                    <div
                        key={payment.id}
                        className="group bg-white rounded-2xl border border-gray-200 p-5 hover:border-emerald-300 hover:shadow-md transition-all duration-300"
                    >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="flex items-start gap-4">
                                <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${payment.status === 'SUCCESS' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-gray-50 text-gray-400 border-gray-100'
                                    }`}>
                                    <FiCheck size={20} className={payment.status === 'SUCCESS' ? 'opacity-100' : 'opacity-30'} />
                                </div>
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <h4 className="font-bold text-gray-900">
                                            {payment.planDisplayName}
                                        </h4>
                                        {getStatusBadge(payment.status)}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-3 text-xs text-mutedColor font-medium">
                                        <span className="flex items-center gap-1.5">
                                            <FiClock className="w-3.5 h-3.5" />
                                            {date.full} at {date.time}
                                        </span>
                                        <span className="w-1 h-1 bg-gray-300 rounded-full" />
                                        <span className="px-1.5 py-0.5 bg-gray-100 rounded text-gray-600">
                                            {payment.billingCycle?.toUpperCase()}
                                        </span>
                                        {payment.method && (
                                            <>
                                                <span className="w-1 h-1 bg-gray-300 rounded-full" />
                                                <span className="capitalize">{payment.method}</span>
                                            </>
                                        )}
                                    </div>
                                    {payment.razorpayPaymentId && (
                                        <div className="text-[10px] text-gray-400 font-mono flex items-center gap-1">
                                            <span className="uppercase opacity-70">TX:</span> {payment.razorpayPaymentId}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2 shrink-0">
                                <div className="text-xl font-black text-gray-900 tracking-tight">
                                    {formatAmount(payment.amount, payment.currency)}
                                </div>
                                {payment.status === 'SUCCESS' && (
                                    <button
                                        onClick={() => handleDownloadInvoice(payment.id)}
                                        className="inline-flex items-center gap-2 px-3 py-1.5 bg-gray-50 text-gray-600 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg text-xs font-bold transition-all border border-gray-200 hover:border-emerald-200"
                                    >
                                        <FiDownload className="w-3.5 h-3.5" />
                                        Download PDF
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                );
            })}

            {pagination.hasMore && (
                <button
                    onClick={fetchPayments}
                    className="w-full py-4 text-sm font-bold text-gray-500 hover:text-gray-900 transition-colors bg-gray-50/50 hover:bg-gray-100/50 rounded-2xl border-2 border-dashed border-gray-200 mt-4"
                >
                    View Older Transactions
                </button>
            )}

            <div className="text-center pt-4">
                <p className="text-[10px] text-gray-400 uppercase tracking-widest font-bold">
                    Transactions managed by HopeRx Billing System
                </p>
            </div>
        </div>
    );
}
