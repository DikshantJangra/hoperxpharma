'use client';

import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api/client';
import { FiCheck, FiX, FiClock, FiDownload, FiAlertTriangle, FiRefreshCw, FiCreditCard, FiCalendar, FiHash, FiChevronDown, FiChevronUp } from 'react-icons/fi';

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
    metadata?: {
        basePrice?: number;
        gstRate?: number;
        gstAmount?: number;
        [key: string]: any;
    };
}

interface PaymentHistoryProps {
    storeId: string;
}

export function PaymentHistory({ storeId }: PaymentHistoryProps) {
    const [payments, setPayments] = useState<Payment[]>([]);
    const [loading, setLoading] = useState(true);
    const [pagination, setPagination] = useState({ total: 0, hasMore: false });
    const [expandedId, setExpandedId] = useState<string | null>(null);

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

    const getStatusConfig = (status: string) => {
        const configs: Record<string, {
            bg: string; text: string; border: string; label: string;
            icon: React.ReactNode; cardBorder: string; iconBg: string; iconColor: string;
        }> = {
            SUCCESS: {
                bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', label: 'Paid',
                icon: <FiCheck className="w-5 h-5" />, cardBorder: 'border-emerald-200 hover:border-emerald-300',
                iconBg: 'bg-emerald-50', iconColor: 'text-emerald-600',
            },
            PROCESSING: {
                bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', label: 'Processing',
                icon: <FiClock className="w-5 h-5 animate-spin-slow" />, cardBorder: 'border-amber-200',
                iconBg: 'bg-amber-50', iconColor: 'text-amber-600',
            },
            FAILED: {
                bg: 'bg-red-50', text: 'text-red-600', border: 'border-red-200', label: 'Failed',
                icon: <FiX className="w-5 h-5" />, cardBorder: 'border-red-200/60 hover:border-red-300',
                iconBg: 'bg-red-50', iconColor: 'text-red-500',
            },
            INITIATED: {
                bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', label: 'Initiated',
                icon: <FiClock className="w-5 h-5" />, cardBorder: 'border-blue-200',
                iconBg: 'bg-blue-50', iconColor: 'text-blue-600',
            },
            EXPIRED: {
                bg: 'bg-gray-100', text: 'text-gray-500', border: 'border-gray-200', label: 'Expired',
                icon: <FiClock className="w-5 h-5" />, cardBorder: 'border-gray-200',
                iconBg: 'bg-gray-100', iconColor: 'text-gray-400',
            },
        };
        return configs[status] || configs.INITIATED;
    };

    const getFailureMessage = (payment: Payment) => {
        if (payment.method === 'upi') return 'UPI payment was not completed or was declined.';
        if (payment.method === 'card') return 'Card payment was declined by your bank.';
        if (payment.method === 'netbanking') return 'Netbanking session expired or was cancelled.';
        return 'Payment could not be processed. No amount was charged.';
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
            time: date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        };
    };

    const getTimeAgo = (dateString: string) => {
        const diff = Date.now() - new Date(dateString).getTime();
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        if (days === 0) return 'Today';
        if (days === 1) return 'Yesterday';
        if (days < 7) return `${days} days ago`;
        if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
        return `${Math.floor(days / 30)} months ago`;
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

    // Separate successful and failed payments for summary
    const successCount = payments.filter(p => p.status === 'SUCCESS').length;
    const failedCount = payments.filter(p => p.status === 'FAILED').length;
    const totalPaid = payments
        .filter(p => p.status === 'SUCCESS')
        .reduce((sum, p) => sum + (p.amount || p.amountPaise / 100), 0);

    return (
        <div className="space-y-4">
            {/* Summary Bar */}
            <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-2xl border border-gray-100">
                <div className="flex-1">
                    <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Total Transactions</div>
                    <div className="text-lg font-black text-gray-900">{payments.length}</div>
                </div>
                <div className="w-px h-10 bg-gray-200" />
                <div className="flex-1">
                    <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Successful</div>
                    <div className="text-lg font-black text-emerald-600">{successCount}</div>
                </div>
                {failedCount > 0 && (
                    <>
                        <div className="w-px h-10 bg-gray-200" />
                        <div className="flex-1">
                            <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Failed</div>
                            <div className="text-lg font-black text-red-500">{failedCount}</div>
                        </div>
                    </>
                )}
                <div className="w-px h-10 bg-gray-200" />
                <div className="flex-1">
                    <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Total Paid</div>
                    <div className="text-lg font-black text-gray-900">{formatAmount(totalPaid, 'INR')}</div>
                </div>
            </div>

            {/* Payment List */}
            {payments.map((payment) => {
                const date = formatDate(payment.createdAt);
                const config = getStatusConfig(payment.status);
                const isFailed = payment.status === 'FAILED';
                const isExpanded = expandedId === payment.id;

                return (
                    <div
                        key={payment.id}
                        className={`group bg-white rounded-2xl border p-5 transition-all duration-300 ${config.cardBorder} ${isFailed ? 'opacity-75 hover:opacity-100' : 'hover:shadow-md'}`}
                    >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="flex items-start gap-4">
                                <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${config.iconBg} ${config.iconColor} border-transparent`}>
                                    {config.icon}
                                </div>
                                <div className="space-y-1.5">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h4 className={`font-bold ${isFailed ? 'text-gray-500 line-through decoration-red-300' : 'text-gray-900'}`}>
                                            {payment.planDisplayName}
                                        </h4>
                                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${config.bg} ${config.text} ${config.border}`}>
                                            {config.label}
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500 font-medium">
                                        <span className="flex items-center gap-1.5">
                                            <FiCalendar className="w-3 h-3" />
                                            {date.full} at {date.time}
                                        </span>
                                        <span className="w-1 h-1 bg-gray-300 rounded-full" />
                                        <span className="text-gray-400">{getTimeAgo(payment.createdAt)}</span>
                                    </div>

                                    {/* Failed payment message */}
                                    {isFailed && (
                                        <div className="flex items-start gap-2 mt-1.5 bg-red-50 rounded-xl px-3 py-2 border border-red-100">
                                            <FiAlertTriangle className="w-3.5 h-3.5 text-red-400 mt-0.5 shrink-0" />
                                            <span className="text-[11px] text-red-600 font-medium leading-relaxed">{getFailureMessage(payment)}</span>
                                        </div>
                                    )}

                                    {/* Expandable Details */}
                                    {isExpanded && (
                                        <div className="mt-2 space-y-2 text-xs text-gray-500 font-medium bg-gray-50 rounded-xl p-3 border border-gray-100">
                                            {/* GST Breakdown */}
                                            {!isFailed && (
                                                <div className="pb-2 mb-2 border-b border-gray-200/60 space-y-1">
                                                    <div className="flex justify-between items-center text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                                                        <span>Billing Breakdown</span>
                                                        <span className="text-emerald-500">18% GST Incl.</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>Base Price</span>
                                                        <span className="text-gray-900">{formatAmount(
                                                            payment.metadata?.basePrice
                                                                ? payment.metadata.basePrice
                                                                : (payment.amount || payment.amountPaise / 100),
                                                            payment.currency
                                                        )}</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>GST (CGST 9% + SGST 9%)</span>
                                                        <span className="text-gray-900">{formatAmount(
                                                            (payment.amount || payment.amountPaise / 100) - (
                                                                payment.metadata?.basePrice
                                                                    ? payment.metadata.basePrice
                                                                    : (payment.amount || payment.amountPaise / 100)
                                                            ),
                                                            payment.currency
                                                        )}</span>
                                                    </div>
                                                </div>
                                            )}

                                            <div className="space-y-1.5">
                                                <div className="flex items-center gap-2">
                                                    <FiHash className="w-3 h-3 text-gray-400" />
                                                    <span className="text-gray-400">Order:</span>
                                                    <span className="font-mono text-gray-600">{payment.razorpayOrderId}</span>
                                                </div>
                                                {payment.razorpayPaymentId && (
                                                    <div className="flex items-center gap-2">
                                                        <FiCreditCard className="w-3 h-3 text-gray-400" />
                                                        <span className="text-gray-400">TX:</span>
                                                        <span className="font-mono text-gray-600">{payment.razorpayPaymentId}</span>
                                                    </div>
                                                )}
                                                {payment.method && (
                                                    <div className="flex items-center gap-2">
                                                        <FiCreditCard className="w-3 h-3 text-gray-400" />
                                                        <span className="text-gray-400">Method:</span>
                                                        <span className="capitalize text-gray-600">{payment.method}</span>
                                                    </div>
                                                )}
                                                <div className="flex items-center gap-2">
                                                    <FiCalendar className="w-3 h-3 text-gray-400" />
                                                    <span className="text-gray-400">Cycle:</span>
                                                    <span className="text-gray-600">{payment.billingCycle?.charAt(0).toUpperCase() + payment.billingCycle?.slice(1).toLowerCase()}</span>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2 shrink-0">
                                <div className={`text-xl font-black tracking-tight ${isFailed ? 'text-gray-400 line-through decoration-red-300' : 'text-gray-900'}`}>
                                    {formatAmount(payment.amount || payment.amountPaise / 100, payment.currency)}
                                </div>
                                <div className="flex items-center gap-2">
                                    {payment.status === 'SUCCESS' && (
                                        <button
                                            onClick={() => handleDownloadInvoice(payment.id)}
                                            className="inline-flex items-center gap-2 px-3 py-1.5 bg-gray-50 text-gray-600 hover:bg-emerald-50 hover:text-emerald-700 rounded-lg text-xs font-bold transition-all border border-gray-200 hover:border-emerald-200"
                                        >
                                            <FiDownload className="w-3.5 h-3.5" />
                                            Invoice
                                        </button>
                                    )}
                                    <button
                                        onClick={() => setExpandedId(isExpanded ? null : payment.id)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-gray-400 hover:text-gray-600 rounded-lg text-xs font-bold transition-all hover:bg-gray-50"
                                    >
                                        {isExpanded ? <FiChevronUp className="w-3.5 h-3.5" /> : <FiChevronDown className="w-3.5 h-3.5" />}
                                    </button>
                                </div>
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
