'use client';

import React, { useMemo } from 'react';
import { HiOutlineCheckCircle, HiOutlineExclamationCircle, HiOutlineInformationCircle } from 'react-icons/hi2';
import { FiPackage, FiAlertTriangle } from 'react-icons/fi';

interface ReceivingBreakdownSummaryProps {
    items: any[];
    totals: {
        grossAmount: number;
        discountAmount: number;
        taxableAmount: number;
        taxAmount: number;
        totalAmount: number;
        breakdown: Record<number, { taxable: number; tax: number }>;
        rows: any[];
    };
    po: any;
    invoiceDetails: {
        invoiceNo: string;
        invoiceDate: string;
        notes: string;
    };
    inventoryStatus?: Record<string, { exists: boolean; currentStock: number; lastBatch?: any }>;
}

export default function ReceivingBreakdownSummary({
    items,
    totals,
    po,
    invoiceDetails,
    inventoryStatus = {}
}: ReceivingBreakdownSummaryProps) {
    
    // Helper function to get drug name
    const getDrugName = (drugId: string) => {
        if (!po || !po.items) return 'Unknown';
        const poItem = po.items.find((pi: any) => pi.drugId === drugId);
        if (!poItem || !poItem.drug) return 'Unknown';
        return `${poItem.drug.name}${poItem.drug.strength ? ` ${poItem.drug.strength}` : ''}`;
    };
    
    // Flatten items to include children of split batches
    const flattenedItems = useMemo(() => {
        const result: any[] = [];
        items.forEach(item => {
            if (item.isSplit && item.children) {
                item.children.forEach((child: any) => {
                    result.push({
                        ...child,
                        parentItem: item,
                        drugName: getDrugName(item.drugId)
                    });
                });
            } else if (!item.isSplit) {
                result.push({
                    ...item,
                    drugName: getDrugName(item.drugId)
                });
            }
        });
        return result;
    }, [items, po]);

    const formatCurrency = (amount: number | string | null | undefined) => {
        const num = Number(amount);
        return `₹${(isNaN(num) ? 0 : num).toFixed(2)}`;
    };
    const formatDate = (dateStr: string) => {
        if (!dateStr) return 'N/A';
        const date = new Date(dateStr);
        return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    };

    // Validation status
    const validationStatus = useMemo(() => {
        const issues: string[] = [];
        const warnings: string[] = [];
        
        if (!invoiceDetails.invoiceNo) issues.push('Invoice number is required');
        if (!invoiceDetails.invoiceDate) issues.push('Invoice date is required');
        
        flattenedItems.forEach(item => {
            if (!item.batchNumber || item.batchNumber === 'TBD') {
                issues.push(`${item.drugName}: Batch number is TBD`);
            }
            if (!item.expiryDate) {
                issues.push(`${item.drugName}: Expiry date is missing`);
            } else {
                const expiryDate = new Date(item.expiryDate);
                const today = new Date();
                if (expiryDate < today) {
                    issues.push(`${item.drugName}: Expiry date is in the past`);
                }
                // Warn if expiring within 6 months
                const sixMonthsFromNow = new Date();
                sixMonthsFromNow.setMonth(sixMonthsFromNow.getMonth() + 6);
                if (expiryDate < sixMonthsFromNow) {
                    warnings.push(`${item.drugName}: Expires within 6 months`);
                }
            }
            if (!item.mrp || item.mrp <= 0) {
                issues.push(`${item.drugName}: MRP is required`);
            }
            if (!item.receivedQty || item.receivedQty <= 0) {
                warnings.push(`${item.drugName}: No quantity received`);
            }
        });
        
        return { issues, warnings, isValid: issues.length === 0 };
    }, [flattenedItems, invoiceDetails]);

    return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            {/* Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-gray-200">
                <div className="flex items-center justify-between">
                    <div>
                        <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                            <HiOutlineInformationCircle className="h-6 w-6 text-blue-600" />
                            Pre-Completion Breakdown
                        </h3>
                        <p className="text-sm text-gray-600 mt-1">
                            Review what will be saved to the system before completing
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        {validationStatus.isValid ? (
                            <div className="flex items-center gap-2 px-4 py-2 bg-emerald-100 text-emerald-700 rounded-lg">
                                <HiOutlineCheckCircle className="h-5 w-5" />
                                <span className="text-sm font-semibold">Ready to Complete</span>
                            </div>
                        ) : (
                            <div className="flex items-center gap-2 px-4 py-2 bg-red-100 text-red-700 rounded-lg">
                                <HiOutlineExclamationCircle className="h-5 w-5" />
                                <span className="text-sm font-semibold">{validationStatus.issues.length} Issues Found</span>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="p-6 space-y-6">
                {/* Validation Issues */}
                {(validationStatus.issues.length > 0 || validationStatus.warnings.length > 0) && (
                    <div className="space-y-3">
                        {validationStatus.issues.length > 0 && (
                            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                                <div className="flex items-start gap-3">
                                    <HiOutlineExclamationCircle className="h-5 w-5 text-red-600 mt-0.5 flex-shrink-0" />
                                    <div className="flex-1">
                                        <h4 className="text-sm font-semibold text-red-900 mb-2">Issues that must be fixed:</h4>
                                        <ul className="space-y-1">
                                            {validationStatus.issues.map((issue, idx) => (
                                                <li key={idx} className="text-sm text-red-700">• {issue}</li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        )}
                        {validationStatus.warnings.length > 0 && (
                            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                                <div className="flex items-start gap-3">
                                    <FiAlertTriangle className="h-5 w-5 text-yellow-600 mt-0.5 flex-shrink-0" />
                                    <div className="flex-1">
                                        <h4 className="text-sm font-semibold text-yellow-900 mb-2">Warnings:</h4>
                                        <ul className="space-y-1">
                                            {validationStatus.warnings.map((warning, idx) => (
                                                <li key={idx} className="text-sm text-yellow-700">• {warning}</li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Invoice Details */}
                <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                    <h4 className="text-sm font-semibold text-gray-900 mb-3 uppercase tracking-wider">Invoice Details</h4>
                    <div className="grid grid-cols-3 gap-4">
                        <div>
                            <span className="text-xs text-gray-500 uppercase tracking-wider">Invoice Number</span>
                            <p className="text-sm font-medium text-gray-900 mt-1">{invoiceDetails.invoiceNo || 'Not provided'}</p>
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 uppercase tracking-wider">Invoice Date</span>
                            <p className="text-sm font-medium text-gray-900 mt-1">{formatDate(invoiceDetails.invoiceDate)}</p>
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 uppercase tracking-wider">PO Number</span>
                            <p className="text-sm font-medium text-gray-900 mt-1">{po.poNumber}</p>
                        </div>
                    </div>
                    {invoiceDetails.notes && (
                        <div className="mt-3 pt-3 border-t border-gray-200">
                            <span className="text-xs text-gray-500 uppercase tracking-wider">Notes</span>
                            <p className="text-sm text-gray-700 mt-1">{invoiceDetails.notes}</p>
                        </div>
                    )}
                </div>

                {/* Items Breakdown */}
                <div>
                    <h4 className="text-sm font-semibold text-gray-900 mb-3 uppercase tracking-wider flex items-center gap-2">
                        <FiPackage className="h-4 w-4" />
                        Items to be Received ({flattenedItems.length})
                    </h4>
                    <div className="border border-gray-200 rounded-lg overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Item</th>
                                        <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Batch</th>
                                        <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Expiry</th>
                                        <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">Packs</th>
                                        <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">Free</th>
                                        <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">Pack Size</th>
                                        <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">Total Units</th>
                                        <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">Price/Pack</th>
                                        <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">MRP</th>
                                        <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">Line Total</th>
                                        <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-100">
                                    {flattenedItems.map((item, idx) => {
                                        const itemTotal = totals.rows.find(r => r.id === item.id);
                                        const invStatus = inventoryStatus[item.drugId];
                                        
                                        return (
                                            <tr key={item.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}>
                                                <td className="px-4 py-3">
                                                    <div className="text-sm font-medium text-gray-900">{item.drugName}</div>
                                                    {item.location && (
                                                        <div className="text-xs text-gray-500 mt-0.5">Location: {item.location}</div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span className={`text-sm font-mono ${item.batchNumber === 'TBD' ? 'text-red-600 font-semibold' : 'text-gray-900'}`}>
                                                        {item.batchNumber || 'N/A'}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 text-sm text-gray-700">
                                                    {formatDate(item.expiryDate)}
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <div className="text-sm font-medium text-gray-900">{item.receivedQty || 0}</div>
                                                    <div className="text-xs text-gray-500">{item.packUnit || 'packs'}</div>
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <div className="text-sm text-emerald-600 font-medium">{item.freeQty || 0}</div>
                                                    {item.freeQty > 0 && <div className="text-xs text-gray-500">{item.packUnit || 'packs'}</div>}
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <div className="text-sm text-gray-900">{itemTotal?.packSize || item.packSize || 1}</div>
                                                    <div className="text-xs text-gray-500">units/pack</div>
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <div className="text-sm font-semibold text-blue-600">
                                                        {itemTotal?.totalUnits || ((item.receivedQty + item.freeQty) * (item.packSize || 1))}
                                                    </div>
                                                    <div className="text-xs text-gray-500">units</div>
                                                </td>
                                                <td className="px-4 py-3 text-right text-sm text-gray-900">
                                                    {formatCurrency(item.unitPrice || 0)}
                                                </td>
                                                <td className="px-4 py-3 text-right text-sm text-gray-900">
                                                    {formatCurrency(item.mrp || 0)}
                                                </td>
                                                <td className="px-4 py-3 text-right text-sm font-semibold text-gray-900">
                                                    {itemTotal ? formatCurrency(itemTotal.total) : formatCurrency(0)}
                                                    {item.freeQty > 0 && (
                                                        <div className="text-xs text-emerald-600 mt-0.5">
                                                            +{item.freeQty} free
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-center">
                                                    {invStatus?.exists ? (
                                                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
                                                            Add to Stock
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                                                            New Item
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* Financial Summary */}
                <div className="bg-gradient-to-br from-emerald-50 to-teal-50 rounded-lg p-5 border border-emerald-200">
                    <h4 className="text-sm font-semibold text-emerald-900 mb-4 uppercase tracking-wider">Financial Summary</h4>
                    <div className="space-y-2">
                        <div className="flex justify-between items-center">
                            <span className="text-sm text-gray-700">Gross Amount</span>
                            <span className="text-sm font-medium text-gray-900">{formatCurrency(totals.grossAmount)}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-sm text-gray-700">Discount</span>
                            <span className="text-sm font-medium text-red-600">- {formatCurrency(totals.discountAmount)}</span>
                        </div>
                        <div className="flex justify-between items-center pt-2 border-t border-emerald-200">
                            <span className="text-sm font-medium text-gray-800">Taxable Amount</span>
                            <span className="text-sm font-semibold text-gray-900">{formatCurrency(totals.taxableAmount)}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-sm text-gray-700">GST</span>
                            <span className="text-sm font-medium text-gray-900">+ {formatCurrency(totals.taxAmount)}</span>
                        </div>
                        <div className="flex justify-between items-center pt-3 border-t-2 border-emerald-300">
                            <span className="text-base font-bold text-emerald-900">Grand Total</span>
                            <span className="text-xl font-bold text-emerald-700">{formatCurrency(totals.totalAmount)}</span>
                        </div>
                    </div>
                </div>

                {/* What will happen */}
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <h4 className="text-sm font-semibold text-blue-900 mb-3 flex items-center gap-2">
                        <HiOutlineInformationCircle className="h-5 w-5" />
                        What will happen when you complete:
                    </h4>
                    <ul className="space-y-2 text-sm text-blue-800">
                        <li className="flex items-start gap-2">
                            <span className="text-blue-600 mt-0.5">•</span>
                            <span><strong>{flattenedItems.length} batch(es)</strong> will be added to your inventory</span>
                        </li>
                        <li className="flex items-start gap-2">
                            <span className="text-blue-600 mt-0.5">•</span>
                            <span>Purchase Order <strong>{po.poNumber}</strong> will be marked as received</span>
                        </li>
                        <li className="flex items-start gap-2">
                            <span className="text-blue-600 mt-0.5">•</span>
                            <span>Supplier invoice <strong>{invoiceDetails.invoiceNo}</strong> will be recorded</span>
                        </li>
                        <li className="flex items-start gap-2">
                            <span className="text-blue-600 mt-0.5">•</span>
                            <span>Total value of <strong>{formatCurrency(totals.totalAmount)}</strong> will be added to your accounts</span>
                        </li>
                        <li className="flex items-start gap-2">
                            <span className="text-blue-600 mt-0.5">•</span>
                            <span>All items will become available for sale immediately</span>
                        </li>
                    </ul>
                </div>
            </div>
        </div>
    );
}
