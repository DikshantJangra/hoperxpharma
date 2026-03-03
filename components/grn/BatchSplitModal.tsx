'use client';

import React, { useState, useEffect, useRef } from 'react';
import { HiOutlineXMark, HiOutlinePlus, HiOutlineTrash, HiOutlineCog } from 'react-icons/hi2';
import { motion, AnimatePresence } from 'framer-motion';
import { useKeyboardNavigation } from '@/hooks/useKeyboardNavigation';
import { inventoryApi } from '@/lib/api/inventory';

interface BatchSplitModalProps {
    item: any;
    drugName: string;
    onSplit: (splitData: any[]) => void;
    onClose: () => void;
}

export default function BatchSplitModal({ item, drugName, onSplit, onClose }: BatchSplitModalProps) {
    const [attemptedSubmit, setAttemptedSubmit] = useState(false);
    const [batchStatus, setBatchStatus] = useState<Record<number, any>>({});
    const batchCheckTimeouts = useRef<Map<number, NodeJS.Timeout>>(new Map());

    const [splits, setSplits] = useState([
        {
            receivedQty: Math.floor(item.receivedQty / 2),
            freeQty: 0,
            batchNumber: item.batchNumber || '',
            expiryDate: item.expiryDate || '',
            location: item.location || '',
            mrp: item.mrp || 0,
            unitPrice: item.unitPrice,
            discountPercent: item.discountPercent,
            discountType: item.discountType || 'BEFORE_GST',
            gstPercent: item.gstPercent,
            isGstInclusive: item.isGstInclusive || false,
            manufacturerBarcode: item.manufacturerBarcode || ''
        },
        {
            receivedQty: item.receivedQty - Math.floor(item.receivedQty / 2),
            freeQty: 0,
            batchNumber: item.batchNumber || '',
            expiryDate: item.expiryDate || '',
            location: item.location || '',
            mrp: item.mrp || 0,
            unitPrice: item.unitPrice,
            discountPercent: item.discountPercent,
            discountType: item.discountType || 'BEFORE_GST',
            gstPercent: item.gstPercent,
            isGstInclusive: item.isGstInclusive || false,
            manufacturerBarcode: item.manufacturerBarcode || ''
        }
    ]);

    const { handleKeyDown } = useKeyboardNavigation();

    useEffect(() => {
        return () => {
            batchCheckTimeouts.current.forEach(timeout => clearTimeout(timeout));
            batchCheckTimeouts.current.clear();
        };
    }, []);

    const checkBatchInInventory = (index: number, batchNumber: string) => {
        const existing = batchCheckTimeouts.current.get(index);
        if (existing) clearTimeout(existing);

        if (!batchNumber || batchNumber === 'TBD' || batchNumber.length < 2) {
            setBatchStatus(prev => {
                const updated = { ...prev };
                delete updated[index];
                return updated;
            });
            return;
        }

        const timeout = setTimeout(async () => {
            try {
                const result = await inventoryApi.checkBatch(item.drugId, batchNumber);
                if (result.success) {
                    setBatchStatus(prev => ({
                        ...prev,
                        [index]: result.data || { exists: false }
                    }));
                }
            } catch (error) {
                setBatchStatus(prev => ({ ...prev, [index]: { exists: false } }));
            }
        }, 500);

        batchCheckTimeouts.current.set(index, timeout);
    };

    const totalQty = splits.reduce((sum, split) => sum + parseInt(split.receivedQty.toString()), 0);
    const totalFreeQty = splits.reduce((sum, split) => sum + parseInt(split.freeQty.toString()), 0);

    const errors = [];
    if (totalQty !== Number(item.receivedQty)) errors.push(`Total must be ${item.receivedQty} (curr: ${totalQty})`);
    if (totalFreeQty !== Number(item.freeQty || 0)) errors.push(`Total free must be ${item.freeQty || 0} (curr: ${totalFreeQty})`);
    if (splits.some(s => !s.batchNumber?.trim())) errors.push('Batch numbers required');
    if (splits.some(s => !s.expiryDate || new Date(s.expiryDate).getFullYear() === 1970)) errors.push('Valid expiry dates required');
    if (splits.some(s => s.receivedQty <= 0 && s.freeQty <= 0)) errors.push('Quantity > 0 required');
    const batchNumbers = splits.map(s => s.batchNumber).filter(b => b);
    if (new Set(batchNumbers).size !== batchNumbers.length) errors.push('Batch numbers must be unique');

    const isValid = errors.length === 0;

    const addSplit = () => {
        setSplits([...splits, {
            receivedQty: 0,
            freeQty: 0,
            batchNumber: item.batchNumber || '',
            expiryDate: item.expiryDate || '',
            location: item.location || '',
            mrp: item.mrp || 0,
            unitPrice: item.unitPrice,
            discountPercent: item.discountPercent,
            discountType: item.discountType || 'BEFORE_GST',
            gstPercent: item.gstPercent,
            isGstInclusive: item.isGstInclusive || false,
            manufacturerBarcode: item.manufacturerBarcode || ''
        }]);
    };

    const removeSplit = (index: number) => {
        if (splits.length > 2) {
            setSplits(splits.filter((_, i) => i !== index));
        }
    };

    const updateSplit = (index: number, field: string, value: any) => {
        const newSplits = [...splits];
        newSplits[index] = { ...newSplits[index], [field]: value };
        setSplits(newSplits);
        if (field === 'batchNumber' && typeof value === 'string') checkBatchInInventory(index, value);
    };

    const handleSplit = () => {
        setAttemptedSubmit(true);
        if (isValid) onSplit(splits);
    };

    return (
        <div className="fixed inset-0 z-[60] flex justify-end" onKeyDown={handleKeyDown}>
            {/* Backdrop */}
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={onClose}
                className="absolute inset-0 bg-gray-900/40 backdrop-blur-sm"
            />

            {/* Slide-over Content */}
            <motion.div
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="relative w-full max-w-lg bg-white shadow-2xl flex flex-col h-full"
            >
                {/* Header */}
                <div className="p-6 border-b border-gray-100 bg-white sticky top-0 z-10">
                    <div className="flex items-center justify-between mb-2">
                        <h2 className="text-xl font-black text-gray-900 tracking-tight">SPLIT BATCH</h2>
                        <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                            <HiOutlineXMark size={24} className="text-gray-500" />
                        </button>
                    </div>
                    <div className="flex items-center gap-2 px-3 py-2 bg-blue-50/50 rounded-xl border border-blue-100/50">
                        <div className="p-1.5 bg-blue-500 rounded-lg text-white">
                            <HiOutlinePlus size={14} />
                        </div>
                        <span className="text-xs font-bold text-blue-700 truncate">{drugName}</span>
                    </div>
                </div>

                {/* Main Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {/* Summary Card */}
                    <div className="bg-gray-900 rounded-2xl p-4 text-white shadow-lg">
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Total Ordered</p>
                                <p className="text-lg font-black">{item.receivedQty} <span className="text-xs font-normal text-gray-400 font-sans">units</span></p>
                            </div>
                            <div>
                                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Allocated</p>
                                <p className={`text-lg font-black ${totalQty === item.receivedQty ? 'text-emerald-400' : 'text-amber-400'}`}>
                                    {totalQty} <span className="text-xs font-normal opacity-60 font-sans">units</span>
                                </p>
                            </div>
                        </div>
                        {item.freeQty > 0 && (
                            <div className="mt-4 pt-4 border-t border-white/10 flex justify-between items-center">
                                <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">Free Items</span>
                                <span className={`text-sm font-bold ${totalFreeQty === item.freeQty ? 'text-emerald-400' : 'text-amber-400'}`}>
                                    {totalFreeQty} / {item.freeQty} units
                                </span>
                            </div>
                        )}
                    </div>

                    {attemptedSubmit && errors.length > 0 && (
                        <div className="bg-red-50 border border-red-100 rounded-xl p-4 animate-in fade-in slide-in-from-top-2">
                            <ul className="text-xs text-red-600 font-bold space-y-1">
                                {errors.map((error, idx) => (
                                    <li key={idx} className="flex items-center gap-2">
                                        <div className="w-1.5 h-1.5 bg-red-500 rounded-full" />
                                        {error}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    <div className="space-y-4">
                        {splits.map((split, index) => (
                            <div key={index} className="group bg-white border-2 border-gray-100 rounded-2xl p-4 hover:border-blue-200 transition-all shadow-sm hover:shadow-md">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-2">
                                        <span className="w-8 h-8 flex items-center justify-center bg-gray-900 text-white rounded-lg font-black text-sm">
                                            {index + 1}
                                        </span>
                                        <h3 className="font-bold text-gray-900">Batch Entry</h3>
                                    </div>
                                    {splits.length > 2 && (
                                        <button onClick={() => removeSplit(index)} className="p-2 text-gray-400 hover:text-red-500 transition-colors">
                                            <HiOutlineTrash size={18} />
                                        </button>
                                    )}
                                </div>

                                <div className="space-y-4">
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 ml-1">Received Qty</label>
                                            <input
                                                type="number"
                                                value={split.receivedQty}
                                                onChange={(e) => updateSplit(index, 'receivedQty', parseInt(e.target.value) || 0)}
                                                className="w-full h-11 px-4 bg-gray-50 border-2 border-transparent rounded-xl font-bold focus:bg-white focus:border-blue-500 transition-all outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 ml-1">Free Qty</label>
                                            <input
                                                type="number"
                                                value={split.freeQty}
                                                onChange={(e) => updateSplit(index, 'freeQty', parseInt(e.target.value) || 0)}
                                                className="w-full h-11 px-4 bg-gray-50 border-2 border-transparent rounded-xl font-bold focus:bg-white focus:border-blue-500 transition-all outline-none"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 ml-1">Batch Number</label>
                                        <div className="relative">
                                            <input
                                                type="text"
                                                value={split.batchNumber}
                                                onChange={(e) => updateSplit(index, 'batchNumber', e.target.value)}
                                                placeholder="Enter batch ID..."
                                                className="w-full h-11 px-4 bg-gray-50 border-2 border-transparent rounded-xl font-bold focus:bg-white focus:border-blue-500 transition-all outline-none pr-24"
                                            />
                                            {batchStatus[index] && (
                                                <div className="absolute right-2 top-1/2 -translate-y-1/2">
                                                    <span className={`text-[9px] font-black px-2 py-1 rounded-lg uppercase tracking-wider ${batchStatus[index].exists ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'
                                                        }`}>
                                                        {batchStatus[index].exists ? 'Stocked' : 'New'}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 ml-1">Expiry</label>
                                            <input
                                                type="text"
                                                placeholder="MM/YYYY"
                                                className="w-full h-11 px-4 bg-gray-50 border-2 border-transparent rounded-xl font-bold focus:bg-white focus:border-blue-500 transition-all outline-none"
                                                maxLength={7}
                                                defaultValue={split.expiryDate ? (() => {
                                                    const date = new Date(split.expiryDate);
                                                    return `${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
                                                })() : ''}
                                                onBlur={(e) => {
                                                    const val = e.target.value;
                                                    if (val.match(/^(0?[1-9]|1[0-2])\/(\d{4})$/)) {
                                                        const [m, y] = val.split('/');
                                                        const d = new Date(parseInt(y), parseInt(m), 0).toISOString().split('T')[0];
                                                        updateSplit(index, 'expiryDate', d);
                                                    }
                                                }}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 ml-1">MRP</label>
                                            <input
                                                type="number"
                                                value={split.mrp}
                                                onChange={(e) => updateSplit(index, 'mrp', parseFloat(e.target.value) || 0)}
                                                className="w-full h-11 px-4 bg-gray-50 border-2 border-transparent rounded-xl font-bold focus:bg-white focus:border-blue-500 transition-all outline-none"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 ml-1">Purchase Rate</label>
                                            <input
                                                type="number"
                                                value={split.unitPrice}
                                                onChange={(e) => updateSplit(index, 'unitPrice', parseFloat(e.target.value) || 0)}
                                                className="w-full h-11 px-4 bg-gray-50 border-2 border-transparent rounded-xl font-bold focus:bg-white focus:border-blue-500 transition-all outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 ml-1">Discount %</label>
                                            <input
                                                type="number"
                                                value={split.discountPercent}
                                                onChange={(e) => updateSplit(index, 'discountPercent', parseFloat(e.target.value) || 0)}
                                                className="w-full h-11 px-4 bg-gray-50 border-2 border-transparent rounded-xl font-bold focus:bg-white focus:border-blue-500 transition-all outline-none"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 ml-1">GST %</label>
                                            <select
                                                value={split.gstPercent}
                                                onChange={(e) => updateSplit(index, 'gstPercent', parseFloat(e.target.value))}
                                                className="w-full h-11 px-4 bg-gray-50 border-2 border-transparent rounded-xl font-bold focus:bg-white focus:border-blue-500 transition-all outline-none"
                                            >
                                                <option value={0}>0%</option>
                                                <option value={5}>5%</option>
                                                <option value={12}>12%</option>
                                                <option value={18}>18%</option>
                                                <option value={28}>28%</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 ml-1">Location</label>
                                            <input
                                                type="text"
                                                value={split.location}
                                                onChange={(e) => updateSplit(index, 'location', e.target.value)}
                                                placeholder="Shelf/Rack"
                                                className="w-full h-11 px-4 bg-gray-50 border-2 border-transparent rounded-xl font-bold focus:bg-white focus:border-blue-500 transition-all outline-none"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5 ml-1">GST Type</label>
                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={() => updateSplit(index, 'isGstInclusive', false)}
                                                className={`flex-1 h-11 px-4 rounded-xl font-bold text-sm transition-all ${
                                                    !split.isGstInclusive
                                                        ? 'bg-blue-500 text-white border-2 border-blue-500'
                                                        : 'bg-gray-50 text-gray-600 border-2 border-transparent hover:border-gray-200'
                                                }`}
                                            >
                                                Exclusive
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => updateSplit(index, 'isGstInclusive', true)}
                                                className={`flex-1 h-11 px-4 rounded-xl font-bold text-sm transition-all ${
                                                    split.isGstInclusive
                                                        ? 'bg-blue-500 text-white border-2 border-blue-500'
                                                        : 'bg-gray-50 text-gray-600 border-2 border-transparent hover:border-gray-200'
                                                }`}
                                            >
                                                Inclusive
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}

                        <button
                            onClick={addSplit}
                            className="w-full p-4 border-2 border-dashed border-gray-200 rounded-2xl text-gray-400 font-bold hover:border-blue-300 hover:text-blue-500 hover:bg-blue-50/30 transition-all flex items-center justify-center gap-2 group"
                        >
                            <HiOutlinePlus className="w-5 h-5 group-hover:rotate-90 transition-transform" />
                            ADD ANOTHER BATCH
                        </button>
                    </div>
                </div>

                {/* Footer Actions */}
                <div className="p-6 border-t border-gray-100 bg-white sticky bottom-0">
                    <button
                        onClick={handleSplit}
                        disabled={attemptedSubmit && !isValid}
                        className="w-full h-14 bg-gray-900 text-white rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-blue-600 active:scale-[0.98] transition-all shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        Confirm Split
                    </button>
                    <p className="text-center text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-4">
                        Press ESC to cancel
                    </p>
                </div>
            </motion.div>
        </div>
    );
}