"use client"
import { useState, useEffect } from 'react';
import { purchaseOrderApi } from '@/lib/api/purchaseOrders';
import { grnApi } from '@/lib/api/grn';
import { getApiBaseUrl } from '@/lib/config/env';
import { tokenManager } from '@/lib/api/client';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { usePremiumTheme } from '@/lib/hooks/usePremiumTheme';
import { HiOutlineArrowLeft, HiOutlinePrinter, HiOutlineDownload, HiOutlineMail, HiOutlineLocationMarker, HiOutlinePhone, HiOutlineIdentification, HiOutlineDocumentText, HiOutlineExclamationCircle } from 'react-icons/hi';
import { FiPackage, FiLayout } from 'react-icons/fi';
import { toast } from 'sonner';

interface OrderItem {
    id: string;
    drug: {
        name: string;
        strength: string;
        type: string;
    };
    quantity: number;
    unitPrice: number;
    discountPercent: number;
    gstPercent: number;
    total: number;
}

interface PurchaseOrder {
    id: string;
    poNumber: string;
    status: string;
    createdAt: string;
    expectedDeliveryDate?: string;
    supplier: {
        name: string;
        email: string;
        phone: string;
        address: string;
        gstin: string;
    };
    items: OrderItem[];
    subtotal: number;
    taxAmount: number;
    total: number;
    notes?: string;
}

export default function OrderDetailsPage() {
    const { isPremium } = usePremiumTheme();
    const params = useParams();
    const router = useRouter();
    const [order, setOrder] = useState<PurchaseOrder | null>(null);
    const [grns, setGrns] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');
    const [showSidebar, setShowSidebar] = useState(true);
    const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
    const [isSendingEmail, setIsSendingEmail] = useState(false);
    const [showEmailPreview, setShowEmailPreview] = useState(false);
    const [emailTo, setEmailTo] = useState('');

    useEffect(() => {
        if (params && params.id) {
            fetchOrderDetails(params.id as string);
        }
    }, [params]);

    const fetchOrderDetails = async (id: string) => {
        try {
            // Fetch PO details - purchaseOrderApi already unwraps response.data
            const order = await purchaseOrderApi.getPOById(id);

            console.log('Order received:', order);

            // Check if we got valid data
            if (!order || !order.id) {
                console.error('Invalid order data:', order);
                setError('Order not found');
                setIsLoading(false);
                return;
            }

            // Transform supplier data to match frontend expectations
            if (order.supplier) {
                order.supplier.phone = order.supplier.phoneNumber || '';
                order.supplier.address = [
                    order.supplier.addressLine1,
                    order.supplier.addressLine2,
                    order.supplier.city,
                    order.supplier.state,
                    order.supplier.pinCode
                ].filter(Boolean).join(', ');
            }

            setOrder(order);

            // Fetch GRN data if order is received or partially received
            if (order.status === 'RECEIVED' || order.status === 'PARTIALLY_RECEIVED') {
                const grnData = await grnApi.getGRNsByPOId(id);
                // The API client might already unwrap the response data array
                setGrns(Array.isArray(grnData) ? grnData : (grnData.data || []));
            }
        } catch (err: any) {
            console.error('Error fetching order:', err);
            setError(err.message || 'Failed to load order');
        } finally {
            setIsLoading(false);
        }
    };

    const formatCurrency = (amount: number) => `₹${Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const formatDate = (dateStr: string) => new Date(dateStr).toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });

    const getStatusBadge = (status: string) => {
        const statusConfig: any = {
            DRAFT: { bg: 'bg-gray-100', text: 'text-gray-700', label: 'Draft' },
            PENDING_APPROVAL: { bg: 'bg-yellow-100', text: 'text-yellow-700', label: 'Pending' },
            APPROVED: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Approved' },
            SENT: { bg: 'bg-purple-100', text: 'text-purple-700', label: 'Sent' },
            PARTIALLY_RECEIVED: { bg: 'bg-orange-100', text: 'text-orange-700', label: 'Partial' },
            RECEIVED: { bg: 'bg-green-100', text: 'text-green-700', label: 'Received' },
            CANCELLED: { bg: 'bg-red-100', text: 'text-red-700', label: 'Cancelled' },
        };
        const config = statusConfig[status] || statusConfig.DRAFT;
        return (
            <span className={`inline-flex px-3 py-1 text-sm font-medium rounded-full ${config.bg} ${config.text}`}>
                {config.label}
            </span>
        );
    };

    const handleGeneratePDF = async () => {
        if (!order && grns.length === 0) return;
        setIsGeneratingPDF(true);
        try {
            const endpoint = grns.length > 0 ? `/grn/${grns[0].id}/pdf` : `/purchase-orders/${order!.id}/pdf`;
            const token = tokenManager.getAccessToken();
            const response = await fetch(`${getApiBaseUrl()}${endpoint}`, {
                method: 'GET',
                headers: token ? { 'Authorization': `Bearer ${token}` } : {},
                credentials: 'include',
            });
            if (!response.ok) {
                const errJson = await response.json().catch(() => ({}));
                throw new Error(errJson?.message || errJson?.error?.message || 'Failed to generate PDF');
            }
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${grns.length > 0 ? `GRN-${grns[0].grnNumber}` : `PO-${order!.poNumber}`}.pdf`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
            toast.success('PDF downloaded successfully');
        } catch (error: any) {
            toast.error(error?.message || 'Failed to generate PDF');
        } finally {
            setIsGeneratingPDF(false);
        }
    };

    const handleSendEmail = async () => {
        if (!order && grns.length === 0) return;
        if (!emailTo) {
            toast.error('Please enter an email address');
            return;
        }
        setIsSendingEmail(true);
        try {
            const endpoint = grns.length > 0 ? `/grn/${grns[0].id}/email` : `/purchase-orders/${order!.id}/send-email`;
            const token = tokenManager.getAccessToken();
            const response = await fetch(`${getApiBaseUrl()}${endpoint}`, {
                method: 'POST',
                headers: {
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
                body: JSON.stringify(grns.length > 0 ? { to: emailTo } : { recipientEmail: emailTo }),
            });
            if (!response.ok) {
                const errJson = await response.json().catch(() => ({}));
                throw new Error(errJson?.message || errJson?.error?.message || 'Failed to send email');
            }
            toast.success(`Email sent to ${emailTo}`);
            setShowEmailPreview(false);
        } catch (error: any) {
            toast.error(error?.message || 'Failed to send email');
        } finally {
            setIsSendingEmail(false);
        }
    };

    if (isLoading) {
        return (
            <div className="p-6 flex items-center justify-center min-h-screen">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
            </div>
        );
    }

    if (error || !order) {
        return (
            <div className="p-6 text-center">
                <div className="text-red-600 mb-4">{error || 'Order not found'}</div>
                <Link href="/orders" className="text-blue-600 hover:underline">
                    Back to Orders
                </Link>
            </div>
        );
    }

    return (
        <div className={`p-6 min-h-screen transition-colors ${isPremium ? 'bg-slate-50' : 'bg-gray-50'}`}>
            {/* Header */}
            <div className={`flex items-center justify-between mb-6 p-4 rounded-xl transition-all ${isPremium
                ? 'bg-white/80 backdrop-blur-xl border border-white/20 shadow-sm'
                : ''
                }`}>
                <div className="flex items-center gap-4">
                    <button onClick={() => router.back()} className="p-2 hover:bg-slate-200 rounded-full transition-colors">
                        <HiOutlineArrowLeft className="h-6 w-6 text-slate-600" />
                    </button>
                    <div>
                        <div className="flex items-center gap-3">
                            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Order {order.poNumber}</h1>
                            {getStatusBadge(order.status)}
                        </div>
                        <div className="flex items-center gap-2 text-sm text-slate-500 mt-1 font-medium">
                            <span>Created on {formatDate(order.createdAt)}</span>
                            {order.expectedDeliveryDate && (
                                <>
                                    <span>•</span>
                                    <span>Expected by {formatDate(order.expectedDeliveryDate)}</span>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* Top Action Buttons */}
                <div className="flex items-center gap-3">
                    {/* Receive Order Button - Only show for APPROVED/SENT orders */}
                    {(order.status === 'APPROVED' || order.status === 'SENT') && (
                        <Link
                            href={`/orders/pending/${order.id}/receive`}
                            className="px-6 py-2.5 bg-emerald-600 text-white font-bold rounded-lg shadow-lg shadow-emerald-200/50 hover:bg-emerald-700 transition-all flex items-center gap-2"
                        >
                            <FiPackage className="h-4 w-4" />
                            <span>Receive Order</span>
                        </Link>
                    )}
                    
                    <button
                        onClick={handleGeneratePDF}
                        disabled={isGeneratingPDF}
                        className="px-4 py-2 bg-white border border-slate-200 text-slate-700 font-medium rounded-lg shadow-sm hover:bg-slate-50 hover:text-emerald-600 hover:border-emerald-200 transition-all flex items-center gap-2 disabled:opacity-50"
                        title="Print / Download PDF"
                    >
                        {isGeneratingPDF ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-emerald-600"></div> : <HiOutlinePrinter className="h-4 w-4" />}
                        <span className="hidden sm:inline">{isGeneratingPDF ? 'Generating...' : 'PDF'}</span>
                    </button>
                    {(order.status === 'RECEIVED' || order.status === 'PARTIALLY_RECEIVED') && (
                        <>
                            <button
                                onClick={() => {
                                    setEmailTo(order.supplier?.email || '');
                                    setShowEmailPreview(true);
                                }}
                                disabled={!order.supplier?.email}
                                className="px-4 py-2 bg-white border border-slate-200 text-slate-700 font-medium rounded-lg shadow-sm hover:bg-slate-50 hover:text-blue-600 hover:border-blue-200 transition-all flex items-center gap-2 disabled:opacity-50"
                                title={!order.supplier?.email ? 'No supplier email' : 'Send via Email'}
                            >
                                <HiOutlineMail className="h-4 w-4" />
                                <span className="hidden sm:inline">Email</span>
                            </button>
                            <button
                                onClick={() => {/* Trigger WhatsApp */ }}
                                className="px-4 py-2 bg-emerald-600 border border-emerald-600 text-white font-medium rounded-lg shadow-sm hover:bg-emerald-700 transition-all flex items-center gap-2"
                                title="Send via WhatsApp"
                            >
                                <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24">
                                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.878-.788-1.472-1.761-1.645-2.059-.173-.298-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.015c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.437-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
                                </svg>
                                <span className="hidden sm:inline">WhatsApp</span>
                            </button>
                            <button
                                onClick={() => setShowSidebar(!showSidebar)}
                                className={`p-2.5 rounded-lg border transition-colors ${showSidebar ? 'bg-emerald-50 border-emerald-200 text-emerald-600' : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'}`}
                                title="Toggle Sidebar"
                            >
                                <FiLayout size={20} />
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Main Layout Grid */}
            <div className={`grid gap-6 relative items-start transition-all ${showSidebar ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1'}`}>

                {/* Left Column: GRN Banner + Main Items Table (Takes up 2 cols) */}
                <div className={`space-y-6 ${showSidebar ? 'lg:col-span-2' : 'col-span-1'}`}>

                    {/* GRN Overview Banner (if received) */}
                    {grns.length > 0 && (
                        <div className="bg-emerald-600 rounded-2xl p-6 text-white shadow-lg shadow-emerald-200/50 flex flex-wrap items-center justify-between gap-6">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-md">
                                    <FiPackage size={24} />
                                </div>
                                <div>
                                    <p className="text-[10px] uppercase font-bold tracking-widest opacity-80">Shipment Received</p>
                                    <h2 className="text-xl font-black tracking-tight">Receipt #{grns[0].grnNumber}</h2>
                                </div>
                            </div>
                            <div className="flex gap-8">
                                <div>
                                    <p className="text-[10px] uppercase font-bold tracking-widest opacity-80">Invoice No</p>
                                    <p className="text-sm font-bold">{grns[0].supplierInvoiceNo || 'N/A'}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] uppercase font-bold tracking-widest opacity-80">Received At</p>
                                    <p className="text-sm font-bold">{formatDate(grns[0].createdAt)}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] uppercase font-bold tracking-widest opacity-80">Total Items</p>
                                    <p className="text-sm font-bold">{grns[0].items?.length || 0}</p>
                                </div>
                            </div>
                        </div>
                    )}
                    {/* 1. Full Width Items Table */}
                    <div className={`rounded-xl border transition-all overflow-hidden ${isPremium
                        ? 'bg-white/80 backdrop-blur-xl border-white/20 shadow-sm'
                        : 'bg-white shadow-sm border-gray-200'
                        }`}>
                        <div className="px-6 py-4 border-b border-gray-200">
                            <h2 className="text-lg font-semibold text-gray-900">
                                {(order.status === 'RECEIVED' || order.status === 'PARTIALLY_RECEIVED') && grns.length > 0
                                    ? 'Received Items'
                                    : 'Order Items'}
                            </h2>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className={`border-b border-gray-200 ${isPremium ? 'bg-slate-50/50' : 'bg-slate-50'}`}>
                                    <tr className="border-b border-slate-200">
                                        <th className="px-6 py-4 text-left text-[10px] font-bold text-slate-500 uppercase tracking-widest">Item Details</th>
                                        <th className="px-6 py-4 text-right text-[10px] font-bold text-slate-500 uppercase tracking-widest">Quantity</th>
                                        <th className="px-6 py-4 text-right text-[10px] font-bold text-slate-500 uppercase tracking-widest">MRP</th>
                                        <th className="px-6 py-4 text-right text-[10px] font-bold text-slate-500 uppercase tracking-widest">Purchase Rate</th>
                                        <th className="px-6 py-4 text-right text-[10px] font-bold text-slate-500 uppercase tracking-widest">Discount</th>
                                        <th className="px-6 py-4 text-right text-[10px] font-bold text-slate-500 uppercase tracking-widest">Tax (GST)</th>
                                        <th className="px-6 py-4 text-right text-[10px] font-bold text-slate-500 uppercase tracking-widest whitespace-nowrap">Net Total</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-100">
                                    {(order.status === 'RECEIVED' || order.status === 'PARTIALLY_RECEIVED') && grns.length > 0 ? (
                                        // Show GRN items for received orders
                                        grns.flatMap((grn: any) => {
                                            // Identify parent and standalone items
                                            const parentItems = grn.items.filter((item: any) =>
                                                item.isSplit || (item.children && item.children.length > 0)
                                            );

                                            const standaloneItems = grn.items.filter((item: any) =>
                                                !item.parentItemId && !item.isSplit
                                            );

                                            const formatExpiry = (dateString: string) => {
                                                if (!dateString) return '';
                                                const date = new Date(dateString);
                                                const month = String(date.getMonth() + 1).padStart(2, '0');
                                                const year = date.getFullYear();
                                                return `${month}/${year}`;
                                            };

                                            const renderRow = (item: any, isChild = false, parentItem: any = null) => {
                                                const ps = Number(item.packSize) || 1;
                                                const receivedUnits = Number(item.receivedQty) || 0;
                                                const freeUnits = Number(item.freeQty) || 0;

                                                const receivedPacks = receivedUnits / ps;
                                                const freePacks = freeUnits / ps;

                                                const packUnit = item.packUnit || 'Strip';
                                                const baseUnit = item.drug?.baseUnit || 'Tablets'; // Get actual base unit

                                                const rawRate = Number(item.unitPrice || 0);
                                                const gstPercent = Number(item.gstPercent || 0);
                                                const isInclusive = item.isGstInclusive || false;
                                                const exclusiveRate = isInclusive && gstPercent > 0 ? rawRate / (1 + gstPercent / 100) : rawRate;

                                                let drugName = item.drug?.name;
                                                let drugStrength = item.drug?.strength;
                                                let drugType = item.drug?.type;

                                                if (!drugName) {
                                                    const poItem = order.items.find((poi: any) => poi.drugId === item.drugId);
                                                    if (poItem && poItem.drug) {
                                                        drugName = poItem.drug.name;
                                                        drugStrength = poItem.drug.strength;
                                                        drugType = poItem.drug.type;
                                                    }
                                                }

                                                return (
                                                    <tr key={item.id} className={`hover:bg-slate-50/50 transition-colors ${isChild ? 'bg-slate-50/30' : ''}`}>
                                                        <td className="px-6 py-4">
                                                            <div className={`font-semibold ${isChild ? 'pl-8 text-slate-700' : 'text-slate-900'} flex items-center gap-2`}>
                                                                {isChild && <span className="text-slate-300">↳</span>}
                                                                {drugName || 'Unknown Item'}
                                                            </div>
                                                            <div className={`text-xs text-slate-500 mt-0.5 ${isChild ? 'pl-8' : ''}`}>
                                                                {drugStrength} {drugStrength && drugType ? '•' : ''} {drugType}
                                                                <span className="ml-2 text-[10px] px-1.5 py-0.5 bg-slate-100 rounded text-slate-600">Pack of {ps}</span>
                                                            </div>
                                                            {(item.batchNumber || item.expiryDate) && !item.isSplit && (
                                                                <div className={`text-[10px] uppercase tracking-wider font-bold mt-2 flex gap-3 ${isChild ? 'pl-8' : ''}`}>
                                                                    {item.batchNumber && (
                                                                        <span className="flex items-center gap-1 text-indigo-600">
                                                                            <span className="text-slate-400">Batch:</span> {item.batchNumber}
                                                                        </span>
                                                                    )}
                                                                    {item.expiryDate && (
                                                                        <span className="flex items-center gap-1 text-amber-600">
                                                                            <span className="text-slate-400">Exp:</span> {formatExpiry(item.expiryDate)}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-6 py-4 text-right">
                                                            <div className="text-sm font-bold text-slate-900">
                                                                {item.isSplit ? (
                                                                    <span>-</span>
                                                                ) : (
                                                                    <>
                                                                        {receivedPacks} {packUnit}{receivedPacks !== 1 ? 's' : ''}
                                                                        <div className="text-[10px] text-slate-500 font-medium tracking-tight">({receivedUnits} {baseUnit})</div>
                                                                    </>
                                                                )}
                                                            </div>
                                                            {freeUnits > 0 && (
                                                                <div className="text-[10px] text-emerald-600 font-bold uppercase mt-1">
                                                                    +{freePacks} Free {packUnit}s
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-6 py-4 text-right">
                                                            {item.mrp ? (
                                                                <div className="text-sm font-bold text-slate-900">{formatCurrency(item.mrp)}</div>
                                                            ) : <span className="text-slate-300">-</span>}
                                                        </td>
                                                        <td className="px-6 py-4 text-right">
                                                            <div className="text-sm font-bold text-slate-900">{formatCurrency(exclusiveRate * ps)}</div>
                                                            <div className="text-[10px] text-slate-500 font-medium">/ {packUnit}</div>
                                                            {isInclusive && (
                                                                <div className="text-[10px] text-emerald-600 font-bold uppercase mt-0.5">
                                                                    Inc: {formatCurrency(rawRate * ps)}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-6 py-4 text-right">
                                                            {item.discountPercent > 0 ? (
                                                                <div className="inline-block py-1 px-2 bg-emerald-50 text-emerald-700 rounded-lg">
                                                                    <div className="text-xs font-bold text-center">{item.discountPercent}%</div>
                                                                    <div className="text-[8px] uppercase tracking-tighter text-center opacity-70">
                                                                        {item.discountType === 'AFTER_GST' ? 'Post-Tax' : 'Pre-Tax'}
                                                                    </div>
                                                                </div>
                                                            ) : <span className="text-slate-300">-</span>}
                                                        </td>
                                                        <td className="px-6 py-4 text-right">
                                                            <div className="text-sm font-bold text-slate-900">{gstPercent}%</div>
                                                            <div className="text-[10px] text-slate-500 font-medium uppercase tracking-widest">Tax</div>
                                                        </td>
                                                        <td className="px-6 py-4 text-right">
                                                            <div className="text-base font-black text-slate-900">{formatCurrency(item.lineTotal || item.total)}</div>
                                                            <div className="text-[10px] text-slate-400 font-medium leading-none">Net Total</div>
                                                        </td>
                                                    </tr>
                                                );
                                            };

                                            return [
                                                ...standaloneItems.map((item: any) => renderRow(item)),
                                                ...parentItems.flatMap((parent: any) => {
                                                    const children = parent.children || [];
                                                    // Header Row for Split
                                                    const totalUnits = children.reduce((sum: number, c: any) => sum + (Number(c.receivedQty) || 0), 0);
                                                    const totalFree = children.reduce((sum: number, c: any) => sum + (Number(c.freeQty) || 0), 0);
                                                    const poItem = order.items.find((p: any) => p.drugId === parent.drugId);
                                                    const drugName = parent.drug?.name || poItem?.drug?.name || 'Unknown Item';

                                                    return [
                                                        <tr key={`split-parent-${parent.id}`} className="bg-slate-100/50">
                                                            <td colSpan={7} className="px-6 py-3">
                                                                <div className="flex items-center justify-between">
                                                                    <div className="flex items-center gap-3">
                                                                        <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center">
                                                                            <FiPackage size={18} />
                                                                        </div>
                                                                        <div>
                                                                            <div className="text-sm font-bold text-slate-900 uppercase tracking-tight">{drugName}</div>
                                                                            <div className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest">
                                                                                Split into {children.length} Batch{children.length > 1 ? 'es' : ''}
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                    <div className="text-right">
                                                                        <div className="text-sm font-bold text-slate-900">Total: {totalUnits} Units</div>
                                                                        <div className="text-[10px] text-slate-500 font-medium">({totalUnits / (Number(parent.packSize) || 1)} Packs)</div>
                                                                    </div>
                                                                </div>
                                                            </td>
                                                        </tr>,
                                                        ...children.map((child: any) => renderRow(child, true, parent))
                                                    ];
                                                })
                                            ];
                                        })
                                    ) : (
                                        // PO Items (Before Receiving)
                                        order.items.map((item: any) => {
                                            const ps = Number(item.packSize) || 1;
                                            // In PO, quantity is the number of packs
                                            const orderedPacks = Number(item.quantity) || 0;
                                            const orderedUnits = orderedPacks * ps;
                                            const packUnit = item.packUnit || 'Strip';

                                            // unitPrice is the price per pack in the database
                                            const rawRate = Number(item.unitPrice || 0);
                                            const gstPercent = Number(item.gstPercent || 0);
                                            const isInclusive = item.isGstInclusive || false;
                                            const exclusiveRate = isInclusive && gstPercent > 0 ? rawRate / (1 + gstPercent / 100) : rawRate;

                                            return (
                                                <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                                                    <td className="px-6 py-4">
                                                        <div className="font-semibold text-slate-900">{item.drug?.name || 'Unknown Item'}</div>
                                                        <div className="text-xs text-slate-500 mt-1">
                                                            {item.drug?.strength} {item.drug?.strength && item.drug?.type ? '•' : ''} {item.drug?.type}
                                                            <span className="ml-2 text-[10px] px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-medium tracking-tight">Pack of {ps}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        <div className="text-sm font-bold text-slate-900">
                                                            {orderedPacks} {packUnit}{orderedPacks !== 1 ? 's' : ''}
                                                        </div>
                                                        <div className="text-[10px] font-medium text-slate-400">({orderedUnits} {item.drug?.baseUnit || 'Tablets'})</div>
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        {item.mrp ? (
                                                            <div className="text-sm font-bold text-slate-900">{formatCurrency(item.mrp)}</div>
                                                        ) : <span className="text-slate-300">-</span>}
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        <div className="text-sm font-bold text-slate-900">{formatCurrency(exclusiveRate)}</div>
                                                        <div className="text-[10px] text-slate-500 font-medium whitespace-nowrap">/ {packUnit}</div>
                                                        {isInclusive && (
                                                            <div className="text-[10px] text-emerald-600 font-bold uppercase mt-0.5 whitespace-nowrap">
                                                                Inc: {formatCurrency(rawRate)}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        {item.discountPercent > 0 ? (
                                                            <div className="inline-block py-1 px-2 bg-emerald-50 text-emerald-700 rounded-lg text-xs font-bold">
                                                                -{item.discountPercent}%
                                                            </div>
                                                        ) : <span className="text-slate-300">-</span>}
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        <div className="text-sm font-bold text-slate-900">{gstPercent}%</div>
                                                        <div className="text-[10px] text-slate-500 font-medium uppercase tracking-widest">Tax</div>
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        <div className="text-base font-black text-slate-900">
                                                            {formatCurrency(
                                                                item.lineTotal ||
                                                                (() => {
                                                                    const gross = orderedPacks * exclusiveRate;
                                                                    const disc = gross * (Number(item.discountPercent || 0) / 100);
                                                                    const taxable = gross - disc;
                                                                    return taxable * (1 + gstPercent / 100);
                                                                })()
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Financial Summary Card - Below Items Table */}
                    <div className={`rounded-xl border p-6 transition-all ${isPremium
                        ? 'bg-white/80 backdrop-blur-xl border-white/20 shadow-sm'
                        : 'bg-white shadow-sm border-gray-200'
                        }`}>
                        <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest mb-5 flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            Financial Summary
                        </h3>
                        <div className="space-y-4">
                            {(order.status === 'RECEIVED' || order.status === 'PARTIALLY_RECEIVED') && (grns && grns.length > 0) ? (
                                // GRN Summary uses pre-calculated totals
                                <>
                                    <div className="flex justify-between items-center text-sm font-medium text-slate-600">
                                        <span>Taxable Subtotal</span>
                                        <span className="text-slate-900">{formatCurrency(grns.reduce((sum: number, grn: any) => sum + Number(grn.subtotal || 0), 0))}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-sm font-medium text-red-600">
                                        <span>Tax (GST)</span>
                                        <span>+{formatCurrency(grns.reduce((sum: number, grn: any) => sum + Number(grn.taxAmount || 0), 0))}</span>
                                    </div>
                                    <div className="border-t border-slate-100 pt-5 mt-5">
                                        <div className="flex justify-between items-end">
                                            <span className="text-base font-black text-slate-900">Total Amount</span>
                                            <span className="text-3xl font-black text-emerald-600 tracking-tight">{formatCurrency(grns.reduce((sum: number, grn: any) => sum + Number(grn.total || 0), 0))}</span>
                                        </div>
                                    </div>

                                    {/* Merged Tax Analysis Table */}
                                    <div className="mt-6 pt-4 border-t border-slate-100">
                                        <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-3">Tax Analysis</h4>
                                        <div className="overflow-hidden rounded-lg border border-slate-200">
                                            <table className="min-w-full divide-y divide-slate-200 text-xs">
                                                <thead className="bg-slate-50">
                                                    <tr>
                                                        <th className="px-3 py-2 text-left font-medium text-slate-500">GST Rate</th>
                                                        <th className="px-3 py-2 text-right font-medium text-slate-500">Taxable Value</th>
                                                        <th className="px-3 py-2 text-right font-medium text-slate-500">Tax Amount</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="bg-white divide-y divide-slate-200">
                                                    {(() => {
                                                        const breakdown: any = {};
                                                        grns.forEach((grn: any) => {
                                                            grn.items.forEach((item: any) => {
                                                                if (item.isSplit) return;
                                                                const rate = Number(item.gstPercent) || 0;
                                                                if (!breakdown[rate]) breakdown[rate] = { taxable: 0, tax: 0 };
                                                                const lineTotal = Number(item.lineTotal || item.total) || 0;
                                                                const taxable = lineTotal / (1 + rate / 100);
                                                                const tax = lineTotal - taxable;
                                                                breakdown[rate].taxable += taxable;
                                                                breakdown[rate].tax += tax;
                                                            });
                                                        });
                                                        return Object.entries(breakdown)
                                                            .sort((a, b) => Number(a[0]) - Number(b[0]))
                                                            .map(([rate, data]: [string, any]) => (
                                                                <tr key={rate}>
                                                                    <td className="px-3 py-2 text-slate-900 font-bold">{rate}%</td>
                                                                    <td className="px-3 py-2 text-right text-slate-600">{formatCurrency(data.taxable)}</td>
                                                                    <td className="px-3 py-2 text-right text-emerald-600 font-bold">{formatCurrency(data.tax)}</td>
                                                                </tr>
                                                            ));
                                                    })()}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                // PO Summary calculates from scratch
                                <>
                                    {(() => {
                                        let subtotal = 0;
                                        let taxAmount = 0;
                                        for (const item of order.items as any[]) {
                                            const ps = Number(item.packSize) || 1;
                                            const qtyPacks = Number(item.quantity || 0);
                                            const unitPrice = Number(item.unitPrice || 0);
                                            const discountPercent = Number(item.discountPercent || 0);
                                            const gstPercent = Number(item.gstPercent || 0);
                                            const isInclusive = (item as any).isGstInclusive || false;

                                            const effectiveUnitPrice = isInclusive && gstPercent > 0
                                                ? unitPrice / (1 + gstPercent / 100)
                                                : unitPrice;

                                            const gross = qtyPacks * effectiveUnitPrice * (1 - discountPercent / 100);
                                            subtotal += gross;
                                            taxAmount += gross * gstPercent / 100;
                                        }
                                        const total = subtotal + taxAmount;
                                        return (
                                            <>
                                                <div className="flex justify-between items-center text-sm font-medium text-slate-600">
                                                    <span>Taxable Subtotal</span>
                                                    <span className="text-slate-900">{formatCurrency(subtotal)}</span>
                                                </div>
                                                <div className="flex justify-between items-center text-sm font-medium text-red-600">
                                                    <span>Tax (GST)</span>
                                                    <span>+{formatCurrency(taxAmount)}</span>
                                                </div>
                                                <div className="border-t border-slate-100 pt-5 mt-5">
                                                    <div className="flex justify-between items-end">
                                                        <span className="text-base font-black text-slate-900">Total Amount</span>
                                                        <span className="text-3xl font-black text-slate-900 tracking-tight">{formatCurrency(total)}</span>
                                                    </div>
                                                </div>
                                            </>
                                        );
                                    })()}
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* Right Column: Sidebar (Sticky) - Includes Supplier, Invoice, Discrepancies, and Financial Summary */}
                {showSidebar && (
                    <div className="lg:col-span-1 space-y-6 sticky top-6 animate-in slide-in-from-right duration-200">

                        {/* Supplier Card */}
                        <div className={`rounded-xl border p-6 transition-all ${isPremium
                            ? 'bg-white/80 backdrop-blur-xl border-white/20 shadow-sm'
                            : 'bg-white shadow-sm border-gray-200'
                            }`}>
                            <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest mb-4 border-b border-slate-100 pb-3 flex items-center gap-2">
                                <HiOutlineLocationMarker className="h-5 w-5 text-slate-400" />
                                Supplier Details
                            </h3>
                            <div className="space-y-4">
                                <div className="font-bold text-lg text-slate-900">{order.supplier?.name || "Unknown Supplier"}</div>
                                <div className="space-y-3 text-sm text-slate-600">
                                    <div className="flex items-start gap-3">
                                        <HiOutlineLocationMarker className="h-4 w-4 text-slate-400 mt-0.5 flex-shrink-0" />
                                        <span className="leading-snug">{order.supplier?.address || "No address"}</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <HiOutlineMail className="h-4 w-4 text-slate-400 flex-shrink-0" />
                                        <span>{order.supplier?.email || "No email"}</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <HiOutlinePhone className="h-4 w-4 text-slate-400 flex-shrink-0" />
                                        <span className="font-medium">{order.supplier?.phone || "No phone"}</span>
                                    </div>
                                    <div className="flex items-center gap-3 pt-2 border-t border-slate-50">
                                        <HiOutlineIdentification className="h-4 w-4 text-slate-400 flex-shrink-0" />
                                        <span>GSTIN: <span className="font-bold text-slate-900 tracking-wide">{order.supplier?.gstin || "N/A"}</span></span>
                                    </div>
                                </div>
                            </div>

                        </div>

                        {/* Invoice & Attachments Card */}
                        {(grns && grns.length > 0) && (
                            <div className={`rounded-xl border p-6 transition-all ${isPremium
                                ? 'bg-white/80 backdrop-blur-xl border-white/20 shadow-sm'
                                : 'bg-white shadow-sm border-gray-200'
                                }`}>
                                <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest mb-4 border-b border-slate-100 pb-3 flex items-center gap-2">
                                    <HiOutlineDocumentText className="h-5 w-5 text-slate-400" />
                                    Invoice Info
                                </h3>
                                <div className="space-y-5">
                                    <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded-lg border border-slate-100">
                                        {grns[0]?.supplierInvoiceNo && (
                                            <div>
                                                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Invoice No</p>
                                                <p className="font-black text-slate-900 text-base">{grns[0].supplierInvoiceNo}</p>
                                            </div>
                                        )}
                                        {grns[0]?.supplierInvoiceDate && (
                                            <div>
                                                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Invoice Date</p>
                                                <p className="font-bold text-slate-700">{formatDate(grns[0].supplierInvoiceDate)}</p>
                                            </div>
                                        )}
                                    </div>

                                    {/* Order & GRN Notes */}
                                    {(order.notes || grns[0]?.notes) && (
                                        <div className="pt-3 border-t border-slate-100 space-y-3">
                                            {order.notes && (
                                                <div>
                                                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">PO Notes</p>
                                                    <p className="text-sm text-slate-700 italic bg-amber-50/50 p-3 rounded-lg border border-amber-100/50">{order.notes}</p>
                                                </div>
                                            )}
                                            {grns[0]?.notes && (
                                                <div>
                                                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Received Notes</p>
                                                    <p className="text-sm text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-200/50 leading-relaxed max-h-32 overflow-y-auto">{grns[0].notes}</p>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Attachments Section */}
                                    {((order as any).attachments?.length > 0 || (grns.some((grn: any) => grn.attachments?.length > 0))) && (
                                        <div className="pt-4 border-t border-slate-100">
                                            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-3">Attachments</p>
                                            <div className="space-y-2">
                                                {/* PO Attachments */}
                                                {(order as any).attachments?.map((attachment: any) => (
                                                    <div key={attachment.id} className="group flex items-center justify-between p-2.5 bg-white rounded-lg border border-slate-200 hover:border-slate-300 hover:shadow-sm transition-all">
                                                        <div className="flex items-center gap-3 flex-1 min-w-0">
                                                            <div className="p-1.5 bg-slate-50 rounded-md border border-slate-100 group-hover:bg-slate-100 transition-colors">
                                                                <HiOutlineDocumentText className="h-4 w-4 text-slate-500" />
                                                            </div>
                                                            <div className="flex-1 min-w-0">
                                                                <div className="text-sm font-semibold text-slate-700 truncate">{attachment.fileName}</div>
                                                                <div className="text-[10px] font-medium text-slate-400 mt-0.5">PO • {(attachment.compressedSize / 1024).toFixed(0)} KB</div>
                                                            </div>
                                                        </div>
                                                        <a href={attachment.url} target="_blank" rel="noopener noreferrer" className="ml-3 p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-all" title="Download">
                                                            <HiOutlineDownload className="h-4 w-4" />
                                                        </a>
                                                    </div>
                                                ))}
                                                {/* GRN Attachments */}
                                                {grns.map((grn: any) =>
                                                    grn.attachments?.map((attachment: any) => (
                                                        <div key={attachment.id} className="group flex items-center justify-between p-2.5 bg-white rounded-lg border border-slate-200 hover:border-slate-300 hover:shadow-sm transition-all">
                                                            <div className="flex items-center gap-3 flex-1 min-w-0">
                                                                <div className="p-1.5 bg-emerald-50 rounded-md border border-emerald-100 group-hover:bg-emerald-100 transition-colors">
                                                                    <HiOutlineDocumentText className="h-4 w-4 text-emerald-600" />
                                                                </div>
                                                                <div className="flex-1 min-w-0">
                                                                    <div className="text-sm font-semibold text-slate-700 truncate">{attachment.fileName}</div>
                                                                    <div className="text-[10px] font-medium text-slate-400 mt-0.5">Invoice • {(attachment.compressedSize / 1024).toFixed(0)} KB</div>
                                                                </div>
                                                            </div>
                                                            <a href={attachment.url} target="_blank" rel="noopener noreferrer" className="ml-3 p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-all" title="Download">
                                                                <HiOutlineDownload className="h-4 w-4" />
                                                            </a>
                                                        </div>
                                                    ))
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Discrepancies Card */}
                        {grns[0]?.discrepancies && grns[0].discrepancies.length > 0 && (
                            <div className={`rounded-xl border p-6 transition-all ${isPremium
                                ? 'bg-red-50/50 backdrop-blur-xl border-red-100 shadow-sm'
                                : 'bg-red-50 shadow-sm border-red-100'
                                }`}>
                                <h3 className="text-sm font-black text-red-900 uppercase tracking-widest mb-4 border-b border-red-200/50 pb-3 flex items-center gap-2">
                                    <HiOutlineExclamationCircle className="h-5 w-5 text-red-500" />
                                    Discrepancies
                                </h3>
                                <div className="space-y-4">
                                    {grns[0].discrepancies.map((discrepancy: any) => (
                                        <div key={discrepancy.id} className="p-3 bg-white rounded-lg border border-red-100 shadow-sm">
                                            <div className="flex items-start gap-3">
                                                <div className="p-1.5 bg-red-50 rounded-md">
                                                    <HiOutlineExclamationCircle className="h-4 w-4 text-red-600" />
                                                </div>
                                                <div className="flex-1 min-w-0 pt-0.5">
                                                    <p className="text-sm font-bold text-slate-900 leading-snug">{discrepancy.reason}</p>
                                                    {discrepancy.description && (
                                                        <p className="text-xs font-medium text-slate-600 mt-1 pb-2 border-b border-slate-100">{discrepancy.description}</p>
                                                    )}
                                                    {discrepancy.resolution && (
                                                        <div className="mt-2 text-[10px] font-bold">
                                                            <span className="text-slate-400 uppercase tracking-wider mr-1">Fix:</span>
                                                            <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">{discrepancy.resolution}</span>
                                                        </div>
                                                    )}
                                                    {discrepancy.debitNoteValue && (
                                                        <div className="mt-2 text-xs font-black text-red-700 bg-red-50 px-2 py-1 rounded inline-block">
                                                            Debit Note: ₹{Number(discrepancy.debitNoteValue).toFixed(2)}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Email Preview Modal */}
            {showEmailPreview && order && (
                <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-hidden flex flex-col border border-slate-200 animate-in zoom-in-95 duration-200">
                        {/* Modal Header */}
                        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                            <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
                                <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
                                    <HiOutlineMail className="h-5 w-5" />
                                </div>
                                Send {grns.length > 0 ? 'Receipt Note' : 'Purchase Order'}
                            </h2>
                            <button
                                onClick={() => setShowEmailPreview(false)}
                                className="p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 rounded-lg transition-colors"
                            >
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-6 overflow-y-auto space-y-6">
                            {/* Recipient Input */}
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-2">Recipient Email <span className="text-red-500">*</span></label>
                                <input
                                    type="email"
                                    value={emailTo}
                                    onChange={(e) => setEmailTo(e.target.value)}
                                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 text-slate-900 font-medium rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all outline-none"
                                    placeholder="supplier@example.com"
                                    autoFocus
                                />
                            </div>

                            {/* Preview Card */}
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-2">Email Preview</label>
                                <div className="bg-white border text-sm text-slate-700 border-slate-200 rounded-xl overflow-hidden shadow-sm">
                                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                                        <div className="flex items-center gap-2 text-slate-900 font-medium truncate">
                                            <span className="text-slate-400 font-normal">Subject:</span>
                                            {grns.length > 0 ? `GRN ${grns[0].grnNumber} - Receipt Confirmation` : `Purchase Order ${order.poNumber}`}
                                        </div>
                                    </div>
                                    <div className="p-4 space-y-4">
                                        <p>Dear {order.supplier?.name || 'Supplier'},</p>
                                        <p>
                                            {grns.length > 0
                                                ? `Please find attached the Goods Receipt Note documenting the successful delivery of products as per Invoice ${grns[0].supplierInvoiceNo || 'N/A'}.`
                                                : `We would like to place the following purchase order. Please review the attached PO document and confirm receipt.`
                                            }
                                        </p>

                                        <div className="bg-slate-50 rounded-lg p-3 border border-slate-100 text-xs text-slate-600">
                                            <div className="flex justify-between items-center py-1">
                                                <span>Document Type:</span>
                                                <span className="font-bold text-slate-900">{grns.length > 0 ? 'Goods Receipt Note' : 'Purchase Order'}</span>
                                            </div>
                                            <div className="flex justify-between items-center py-1 border-t border-slate-100 mt-1">
                                                <span>Reference No:</span>
                                                <span className="font-bold text-slate-900">{grns.length > 0 ? grns[0].grnNumber : order.poNumber}</span>
                                            </div>
                                        </div>

                                        <div className="flex items-start gap-3 p-3 bg-blue-50 border border-blue-100 rounded-lg">
                                            <HiOutlineDocumentText className="w-5 h-5 text-blue-500 mt-0.5" />
                                            <div>
                                                <p className="text-sm font-bold text-blue-900">{grns.length > 0 ? `GRN-${grns[0].grnNumber}.pdf` : `PO-${order.poNumber}.pdf`}</p>
                                                <p className="text-xs text-blue-700 mt-0.5">A professional PDF will be automatically generated and attached to this email.</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-3 rounded-b-2xl">
                            <button
                                onClick={() => setShowEmailPreview(false)}
                                disabled={isSendingEmail}
                                className="px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-200 hover:text-slate-900 rounded-xl transition-colors disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleSendEmail}
                                disabled={isSendingEmail || !emailTo}
                                className="px-6 py-2.5 text-sm font-semibold bg-blue-600 text-white shadow-sm shadow-blue-200 hover:bg-blue-700 hover:shadow disabled:bg-slate-300 disabled:text-slate-500 rounded-xl transition-all flex items-center gap-2"
                            >
                                {isSendingEmail ? (
                                    <>
                                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                                        Sending...
                                    </>
                                ) : (
                                    <>
                                        <HiOutlineMail className="h-4 w-4" />
                                        Send Email
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}