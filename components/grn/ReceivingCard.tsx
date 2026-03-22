import React, { useState, useEffect } from 'react';
import { HiCheck, HiOutlineQrCode, HiOutlineCog, HiOutlineMinus, HiOutlinePlus, HiChevronDown, HiChevronUp, HiOutlineMagnifyingGlass, HiOutlineArchiveBox, HiOutlineTag, HiOutlineArrowsRightLeft, HiOutlineXMark, HiOutlineTrash, HiOutlineArrowRight } from 'react-icons/hi2';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';

// Minimal Shorthand for UI Components
const Label = ({ children, className }: { children: React.ReactNode, className?: string }) => (
    <span className={`block font-medium ${className}`}>{children}</span>
);

interface ReceivingCardProps {
    item: any;
    drugName: string;
    isExpanded: boolean;
    isComplete: boolean;
    inventoryStatus?: any;
    onExpand: () => void;
    onUpdate: (updates: any) => void;
    onScan: () => void;
    onSplit?: (splitData?: any[]) => void;
    financialSummary?: {
        orderedQty: number;
        prevReceivedQty: number;
        receivedQty: number;
        freeQty: number;
        remainingQty: number;
        rawUnitPrice: number;
        baseUnitPrice: number;
        discountPercent: number;
        discountType: string;
        gstPercent: number;
        isGstInclusive: boolean;
        isDiscountInclusive: boolean;
        packSize: number;
        receivedPacks: number;
        gross: number;
        discount: number;
        taxable: number;
        tax: number;
        total: number;
    };
    payloadPreview?: Record<string, any>;
    isNewItem?: boolean;
}

export default function ReceivingCard({
    item,
    drugName,
    isExpanded,
    isComplete,
    inventoryStatus,
    onExpand,
    onUpdate,
    onScan,
    onSplit,
    financialSummary,
    payloadPreview,
    isNewItem
}: ReceivingCardProps) {
    const [isEditingSplit, setIsEditingSplit] = useState(false);
    const [transientSplits, setTransientSplits] = useState<any[]>([]);
    const [showPricing, setShowPricing] = useState(false);
    const [showBatchInfo, setShowBatchInfo] = useState(false);
    const [expiryInput, setExpiryInput] = useState('');
    const [showPayloadPreview, setShowPayloadPreview] = useState(false);
    const [priceUnit, setPriceUnit] = useState<'pack' | 'base'>('pack'); // Toggle for price entry
    const [displayPrice, setDisplayPrice] = useState(''); // Display price in selected unit
    const [isTypingPrice, setIsTypingPrice] = useState(false); // Track if user is actively typing
    const [mrpUnit, setMrpUnit] = useState<'pack' | 'base'>('pack'); // Toggle for MRP entry
    const [displayMrp, setDisplayMrp] = useState(''); // Display MRP in selected unit
    const [isTypingMrp, setIsTypingMrp] = useState(false); // Track if user is actively typing MRP

    // --- UNIT HELPERS ---
    const getBaseUnit = () => {
        if (item.drug?.baseUnit) return item.drug.baseUnit.toLowerCase();
        if (item.drug?.form) {
            const form = item.drug.form.toLowerCase();
            if (form.includes('tablet') || form.includes('capsule')) return 'tablet';
            if (form.includes('syrup') || form.includes('suspension')) return 'ml';
            if (form.includes('cream') || form.includes('ointment')) return 'gm';
            if (form.includes('injection')) return 'ml';
        }
        return 'unit';
    };

    const getPackUnit = () => {
        let packUnit = item.unit || item.packUnit || 'Strip';
        const baseUnit = getBaseUnit();
        packUnit = packUnit.toLowerCase();

        if (packUnit === baseUnit || packUnit === 'tablet' || packUnit === 'capsule' || packUnit === 'unit') {
            if (item.drug?.form) {
                const form = item.drug.form.toLowerCase();
                if (form.includes('tablet') || form.includes('capsule')) return 'strip';
                if (form.includes('syrup') || form.includes('suspension')) return 'bottle';
                if (form.includes('cream') || form.includes('ointment')) return 'tube';
                if (form.includes('injection')) return 'vial';
            }
            return 'pack';
        }
        return packUnit;
    };

    const getBaseUnitForSplit = () => getBaseUnit();

    const getPackUnitForSplit = (splitUnit: string) => {
        let packUnit = splitUnit || 'strip';
        const baseUnit = getBaseUnit();
        packUnit = packUnit.toLowerCase();

        if (packUnit === baseUnit || packUnit === 'tablet' || packUnit === 'capsule' || packUnit === 'unit') {
            if (item.drug?.form) {
                const form = item.drug.form.toLowerCase();
                if (form.includes('tablet') || form.includes('capsule')) return 'strip';
                if (form.includes('syrup') || form.includes('suspension')) return 'bottle';
                if (form.includes('cream') || form.includes('ointment')) return 'tube';
                if (form.includes('injection')) return 'vial';
            }
            return 'pack';
        }
        return packUnit;
    };
    // --------------------

    // Sync display price when item.unitPrice changes or priceUnit toggles
    // BUT NOT when user is actively typing
    useEffect(() => {
        if (isTypingPrice) return; // Don't update while user is typing

        const packSize = Number(item.packSize) || 1;
        // IMPORTANT: item.unitPrice from PO is stored as price PER BASE UNIT (per tablet/ml/gm)
        const storedBasePrice = Number(item.unitPrice);

        // Only update if there's an actual value (not 0, not undefined, not null)
        if (!storedBasePrice || storedBasePrice === 0) {
            setDisplayPrice('');
            return;
        }

        if (priceUnit === 'pack') {
            // Convert base unit price to pack price for display
            setDisplayPrice(parseFloat((storedBasePrice * packSize).toFixed(2)).toString());
        } else {
            // Show base unit price directly (already stored as per base unit)
            setDisplayPrice(parseFloat(storedBasePrice.toFixed(2)).toString());
        }
    }, [item.unitPrice, item.packSize, priceUnit, isTypingPrice]);

    // Sync display MRP when item.mrp changes or mrpUnit toggles
    // BUT NOT when user is actively typing
    useEffect(() => {
        if (isTypingMrp) return; // Don't update while user is typing

        const packSize = Number(item.packSize) || 1;
        const storedBaseMrp = Number(item.mrp);

        // Only update if there's an actual value (not 0, not undefined, not null)
        if (!storedBaseMrp || storedBaseMrp === 0) {
            setDisplayMrp('');
            return;
        }

        if (mrpUnit === 'pack') {
            // Convert base unit MRP to pack MRP for display
            setDisplayMrp(parseFloat((storedBaseMrp * packSize).toFixed(2)).toString());
        } else {
            // Show base unit MRP directly
            setDisplayMrp(parseFloat(storedBaseMrp.toFixed(2)).toString());
        }
    }, [item.mrp, item.packSize, mrpUnit, isTypingMrp]);

    const handlePriceChange = (value: string) => {
        setIsTypingPrice(true);
        setDisplayPrice(value);

        const packSize = Number(item.packSize) || 1;
        const enteredPrice = parseFloat(value);

        // If empty or invalid, clear the field
        if (!value || value === '' || isNaN(enteredPrice)) {
            handleFieldChange('unitPrice', '');
            return;
        }

        // Always store as base unit price (per tablet/ml/gm)
        let baseUnitPrice = 0;
        if (priceUnit === 'pack') {
            // User entered pack price, convert to base unit price
            baseUnitPrice = packSize > 0 ? enteredPrice / packSize : enteredPrice;
        } else {
            // User entered base unit price directly
            baseUnitPrice = enteredPrice;
        }

        handleFieldChange('unitPrice', baseUnitPrice.toString());
    };

    const handlePriceBlur = () => {
        // When user finishes typing, mark as not typing
        setIsTypingPrice(false);
    };

    const handleMrpChange = (value: string) => {
        setIsTypingMrp(true);
        setDisplayMrp(value);

        const packSize = Number(item.packSize) || 1;
        const enteredMrp = parseFloat(value);

        // If empty or invalid, clear the field
        if (!value || value === '' || isNaN(enteredMrp)) {
            handleFieldChange('mrp', '');
            return;
        }

        // Always store as base unit MRP
        let baseUnitMrp = 0;
        if (mrpUnit === 'pack') {
            // User entered pack MRP, convert to base unit MRP
            baseUnitMrp = packSize > 0 ? enteredMrp / packSize : enteredMrp;
        } else {
            // User entered base unit MRP directly
            baseUnitMrp = enteredMrp;
        }

        handleFieldChange('mrp', baseUnitMrp.toString());
    };

    const handleMrpBlur = () => {
        // When user finishes typing, mark as not typing
        setIsTypingMrp(false);
    };

    const startEditingSplit = () => {
        if (item.children && item.children.length > 0) {
            setTransientSplits(item.children.map((child: any) => ({
                ...child,
                expiryInput: formatToMMYYYY(child.expiryDate)
            })));
        } else {
            // First split: Distribute quantities and copy ALL metadata from parent
            const halfRecv = Math.floor((item.receivedQty || 0) / 2);
            const halfFree = Math.floor((item.freeQty || 0) / 2);

            const baseSplit = {
                unit: item.unit || item.packUnit || 'Strip',
                packSize: item.packSize || '1',
                receivedQty: '', // Reset receivedQty so they can enter new logic
                batchNumber: item.batchNumber || '',
                expiryDate: item.expiryDate || '',
                expiryInput: formatToMMYYYY(item.expiryDate),
                mrp: item.mrp || 0,
                unitPrice: item.unitPrice || 0,
                discountPercent: item.discountPercent || 0,
                discountType: item.discountType || 'BEFORE_GST',
                gstPercent: item.gstPercent || 0,
                isGstInclusive: item.isGstInclusive ?? false,
                isDiscountInclusive: item.isDiscountInclusive ?? false,
                location: item.location || '',
                hsnCode: item.hsnCode || item.drug?.hsnCode || '',
                mrpUnit: mrpUnit,
                priceUnit: priceUnit,
                displayMrp: displayMrp || '',
                displayPrice: displayPrice || '',
                isTypingMrp: false,
                isTypingPrice: false
            };

            setTransientSplits([
                { ...baseSplit, receivedQty: halfRecv, freeQty: halfFree },
                { ...baseSplit, receivedQty: (item.receivedQty || 0) - halfRecv, freeQty: (item.freeQty || 0) - halfFree }
            ]);
        }
        setIsEditingSplit(true);
    };

    const formatToMMYYYY = (dateStr: string) => {
        if (!dateStr) return '';
        const date = new Date(dateStr);
        if (isNaN(date.getTime()) || date.getFullYear() === 1970) return '';
        return `${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
    };

    const handleExpiryChange = (value: string, callback: (formattedPattern: string, dateValue: string) => void) => {
        let val = value.replace(/\D/g, '');
        if (val.length === 1 && parseInt(val) > 1) val = `0${val}20`;
        else if (val.length === 3 && !val.startsWith('20', 2)) {
            const month = val.slice(0, 2);
            val = `${month}20${val.slice(2)}`;
        }
        let formatted = val;
        if (val.length >= 2) formatted = val.slice(0, 2) + '/' + val.slice(2, 6);
        if (formatted.length > 7) formatted = formatted.substring(0, 7);
        let dateStr = '';
        if (formatted.match(/^(0[1-9]|1[0-2])\/(\d{4})$/)) {
            const [month, year] = formatted.split('/');
            const lastDay = new Date(parseInt(year), parseInt(month), 0).getDate();
            dateStr = `${year}-${month.padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
        }
        callback(formatted, dateStr);
    };

    const handleReceivedChange = (value: string) => {
        const qty = value === '' ? 0 : parseInt(value);
        const ordered = item.orderedQty || 0;
        if (ordered > 0 && !item.parentItemId && !item.isSplit && qty > ordered) {
            const excess = qty - ordered;
            onUpdate({ receivedQty: ordered, freeQty: (item.freeQty || 0) + excess });
        } else if (!item.isSplit) {
            onUpdate({ receivedQty: qty });
        }
    };

    const handleFieldChange = (field: string, value: any) => {
        if (field === 'freeQty' && Number(item.receivedQty || 0) <= 0) {
            toast.warning("Set Received Quantity first!");
            return;
        }
        let finalValue = value;
        if (['freeQty', 'mrp', 'unitPrice', 'discountPercent', 'gstPercent', 'receivedQty', 'packSize'].includes(field)) {
            if (value === '' || value === null || value === undefined) finalValue = field === 'packSize' ? '1' : 0;
            else {
                const parsed = ['freeQty', 'mrp', 'unitPrice', 'discountPercent', 'gstPercent', 'receivedQty', 'packSize'].includes(field) ? parseFloat(value) : value;
                finalValue = Math.max(0, isNaN(parsed as any) ? 0 : parsed);
            }
        }

        const updates: any = { [field]: finalValue };

        // Sync unit → packUnit (DB field name)
        if (field === 'unit') {
            updates.packUnit = finalValue;
        }

        if (!item.isSplit) onUpdate(updates);
    };

    const updateSplit = (index: number, field: string, value: any) => {
        const newSplits = [...transientSplits];
        if (field === 'freeQty' && Number(newSplits[index].receivedQty || 0) <= 0) {
            toast.warning("Set Quantity first!");
            return;
        }
        let finalValue = value;
        if (['receivedQty', 'freeQty', 'mrp', 'unitPrice', 'discountPercent', 'gstPercent', 'receivedQty', 'packSize'].includes(field)) {
            if (value === '' || value === null || value === undefined) finalValue = field === 'packSize' ? '1' : 0;
            else {
                const parsed = ['receivedQty', 'freeQty', 'receivedQty', 'packSize'].includes(field) ? parseInt(value) : parseFloat(value);
                finalValue = Math.max(0, isNaN(parsed) ? 0 : parsed);
            }
        }

        const updatedSplit = { ...newSplits[index], [field]: finalValue };

        // Standardize: receivedQty stores Parent Units (e.g. Stips/Boxes) to match orderedQty
        if (field === 'receivedQty' || field === 'packSize') {
            const pQty = field === 'receivedQty' ? finalValue : (updatedSplit.receivedQty || 0);
            updatedSplit.receivedQty = (Number(pQty) || 0);
        }

        if (field === 'packSize' && finalValue !== "") {
            const newPackSize = Number(finalValue) || 1;
            if (updatedSplit.mrpUnit === 'pack') {
                updatedSplit.displayMrp = updatedSplit.mrp ? parseFloat((updatedSplit.mrp * newPackSize).toFixed(2)).toString() : '';
            }
            if (updatedSplit.priceUnit === 'pack') {
                updatedSplit.displayPrice = updatedSplit.unitPrice ? parseFloat((updatedSplit.unitPrice * newPackSize).toFixed(2)).toString() : '';
            }
        }

        newSplits[index] = updatedSplit;
        setTransientSplits(newSplits);
    };

    const handleSplitMrpChange = (index: number, value: string) => {
        const newSplits = [...transientSplits];
        newSplits[index].displayMrp = value;
        newSplits[index].isTypingMrp = true;

        const packSize = Number(newSplits[index].packSize) || 1;
        const enteredMrp = parseFloat(value);

        if (!value || value === '' || isNaN(enteredMrp)) {
            newSplits[index].mrp = 0;
        } else {
            let baseUnitMrp = 0;
            if (newSplits[index].mrpUnit === 'pack') {
                baseUnitMrp = packSize > 0 ? enteredMrp / packSize : enteredMrp;
            } else {
                baseUnitMrp = enteredMrp;
            }
            newSplits[index].mrp = baseUnitMrp;
        }
        setTransientSplits(newSplits);
    };

    const handleSplitPriceChange = (index: number, value: string) => {
        const newSplits = [...transientSplits];
        newSplits[index].displayPrice = value;
        newSplits[index].isTypingPrice = true;

        const packSize = Number(newSplits[index].packSize) || 1;
        const enteredPrice = parseFloat(value);

        if (!value || value === '' || isNaN(enteredPrice)) {
            newSplits[index].unitPrice = 0;
        } else {
            let baseUnitPrice = 0;
            if (newSplits[index].priceUnit === 'pack') {
                baseUnitPrice = packSize > 0 ? enteredPrice / packSize : enteredPrice;
            } else {
                baseUnitPrice = enteredPrice;
            }
            newSplits[index].unitPrice = baseUnitPrice;
        }
        setTransientSplits(newSplits);
    };

    const setSplitUnitToggle = (index: number, field: 'mrpUnit' | 'priceUnit', unit: 'pack' | 'base') => {
        const newSplits = [...transientSplits];
        newSplits[index][field] = unit;

        const packSize = Number(newSplits[index].packSize) || 1;

        if (field === 'mrpUnit') {
            const storedBaseMrp = Number(newSplits[index].mrp) || 0;
            if (unit === 'pack') {
                newSplits[index].displayMrp = storedBaseMrp ? parseFloat((storedBaseMrp * packSize).toFixed(2)).toString() : '';
            } else {
                newSplits[index].displayMrp = storedBaseMrp ? parseFloat(storedBaseMrp.toFixed(2)).toString() : '';
            }
        } else {
            const storedBasePrice = Number(newSplits[index].unitPrice) || 0;
            if (unit === 'pack') {
                newSplits[index].displayPrice = storedBasePrice ? parseFloat((storedBasePrice * packSize).toFixed(2)).toString() : '';
            } else {
                newSplits[index].displayPrice = storedBasePrice ? parseFloat(storedBasePrice.toFixed(2)).toString() : '';
            }
        }
        setTransientSplits(newSplits);
    };

    const addSplit = () => {
        const lastSplit = transientSplits.length > 0 ? transientSplits[transientSplits.length - 1] : null;
        setTransientSplits([...transientSplits, {
            receivedQty: 0,
            freeQty: 0,
            packSize: lastSplit ? lastSplit.packSize : '1',
            unit: lastSplit ? lastSplit.unit : 'Unit',
            batchNumber: lastSplit ? lastSplit.batchNumber : '',
            expiryDate: lastSplit ? lastSplit.expiryDate : '',
            expiryInput: lastSplit ? lastSplit.expiryInput : '',
            mrp: lastSplit ? lastSplit.mrp : (item.mrp || 0),
            unitPrice: lastSplit ? lastSplit.unitPrice : (item.unitPrice || 0),
            discountPercent: lastSplit ? lastSplit.discountPercent : (item.discountPercent || 0),
            discountType: lastSplit ? lastSplit.discountType : 'BEFORE_GST',
            gstPercent: lastSplit ? lastSplit.gstPercent : (item.gstPercent || 0),
            isGstInclusive: lastSplit ? lastSplit.isGstInclusive : (item.isGstInclusive ?? false),
            isDiscountInclusive: lastSplit ? lastSplit.isDiscountInclusive : (item.isDiscountInclusive ?? false),
            location: lastSplit ? lastSplit.location : (item.location || ''),
            mrpUnit: lastSplit ? lastSplit.mrpUnit : mrpUnit,
            priceUnit: lastSplit ? lastSplit.priceUnit : priceUnit,
            displayMrp: lastSplit ? lastSplit.displayMrp : displayMrp,
            displayPrice: lastSplit ? lastSplit.displayPrice : displayPrice,
            isTypingMrp: false,
            isTypingPrice: false,
            manufacturerBarcode: '',
            hsnCode: lastSplit ? lastSplit.hsnCode : (item.hsnCode || '')
        }]);
    };

    const removeSplit = (index: number) => {
        if (transientSplits.length > 1) setTransientSplits(transientSplits.filter((_, i) => i !== index));
    };

    const getTotalSplitQty = () => transientSplits.reduce((sum, s) => sum + (parseInt(s.receivedQty) || 0), 0);
    const getTotalSplitFree = () => transientSplits.reduce((sum, s) => sum + (parseInt(s.freeQty) || 0), 0);

    const isSplitValid = () => {
        const batchNumbers = transientSplits.map(s => s.batchNumber?.trim().toUpperCase()).filter(b => b);
        const uniqueBatches = new Set(batchNumbers);
        return getTotalSplitQty() === (item.receivedQty || 0) &&
            getTotalSplitFree() === (item.freeQty || 0) &&
            transientSplits.every(s => s.batchNumber && s.batchNumber.trim() !== '' && s.expiryDate) &&
            batchNumbers.length === uniqueBatches.size;
    };

    const isMandatoryComplete = () => {
        if (item.isSplit && item.children) {
            return item.children.every((c: any) => (c.receivedQty || 0) > 0 && c.batchNumber && c.expiryDate && (c.mrp || 0) > 0);
        }
        return (item.receivedQty || 0) > 0 && item.batchNumber && item.batchNumber !== 'TBD' && item.expiryDate && (item.mrp || 0) > 0;
    };

    return (
        <div className={`group transition-all duration-300 rounded-xl border-2 overflow-hidden ${isComplete ? 'border-emerald-100 bg-emerald-50/20 shadow-sm opacity-90' : isExpanded ? 'border-blue-500 shadow-xl bg-white ring-4 ring-blue-50' : 'border-gray-100 bg-white hover:border-blue-200 hover:shadow-md'}`}>
            <div className={`px-5 py-4 cursor-pointer flex items-center justify-between gap-4 transition-colors ${isExpanded ? 'bg-blue-50/30' : 'hover:bg-gray-50/50'}`} onClick={onExpand}>
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3">
                        {isComplete ? (
                            <div className="w-6 h-6 bg-emerald-500 rounded-full flex items-center justify-center flex-shrink-0"><HiCheck className="w-4 h-4 text-white" /></div>
                        ) : (
                            <div className={`w-6 h-6 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-colors ${isExpanded ? 'border-blue-500' : 'border-gray-300'}`}><span className={`w-2 h-2 rounded-full ${isExpanded ? 'bg-blue-500' : 'hidden'}`} /></div>
                        )}
                        <h3 className={`text-base font-semibold truncate ${isComplete ? 'text-emerald-900' : 'text-gray-900'}`}>{drugName}</h3>
                        {item.isSplit && (
                            <span className="flex items-center gap-1.5 bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-lg text-[10px] font-bold border border-indigo-100 uppercase tracking-tight">
                                <HiOutlineArrowsRightLeft className="w-3 h-3" />
                                Split Batch
                            </span>
                        )}
                        {drugName.includes('↳') && (
                            <span className="flex items-center gap-1.5 bg-blue-50 text-blue-600 px-2 py-0.5 rounded-lg text-[10px] font-bold border border-blue-100 uppercase tracking-tight">
                                Distributed Batch
                            </span>
                        )}
                        {inventoryStatus?.exists && (
                            <span className="flex items-center gap-1 bg-blue-50 text-blue-600 px-2.5 py-1 rounded-lg text-[10px] font-semibold"><span className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-pulse" />IN STOCK</span>
                        )}
                    </div>
                    {item.drug?.genericName && <p className="text-[11px] text-gray-500 mt-1 ml-9 truncate italic opacity-70">{item.drug.genericName}</p>}
                    <div className="flex items-center gap-5 mt-2 ml-9">
                        <div className="flex flex-col">
                            <span className="text-[9px] text-gray-400 uppercase font-medium tracking-wider">Ordered</span>
                            <span className="text-sm font-medium text-gray-600">
                                {(() => {
                                    const ps = Number(item.packSize) || 1;
                                    const op = Number(item.orderedQty) || 0; // Ordered Packs
                                    const tu = op * ps; // Total units
                                    const bu = getBaseUnit();
                                    const pu = getPackUnit();
                                    // Make sure op is shown as an integer or rounded if necessary, to match Received display style
                                    return ps > 1 ? `${tu} ${bu}s (${op} ${pu}s)` : `${op} ${pu}s`;
                                })()}
                            </span>
                        </div>
                        <div className="h-6 w-px bg-gray-100" />
                        <div className="flex flex-col">
                            <span className="text-[9px] text-gray-400 uppercase font-medium tracking-wider">Received</span>
                            <span className={`text-sm font-semibold ${item.receivedQty > 0 || item.isSplit ? 'text-emerald-600' : 'text-gray-400'}`}>
                                {(() => {
                                    const ps = Number(item.packSize) || 1;
                                    let rq = Number(item.receivedQty) || 0;

                                    // If parent of split, sum children for display
                                    if (item.isSplit && item.children) {
                                        rq = item.children.reduce((sum: number, c: any) => sum + (Number(c.receivedQty) || 0), 0);
                                    }

                                    const tu = rq * ps;
                                    const bu = getBaseUnit();
                                    const pu = getPackUnit();
                                    return ps > 1 ? `${tu} ${bu}s (${rq} ${pu}s)` : `${rq} ${pu}s`;
                                })()}
                            </span>
                        </div>
                        {item.freeQty > 0 && (
                            <>
                                <div className="h-6 w-px bg-gray-100" />
                                <div className="flex flex-col">
                                    <span className="text-[9px] text-emerald-500 uppercase font-medium tracking-wider">Free</span>
                                    <span className="text-sm font-semibold text-emerald-500">+{item.freeQty}</span>
                                </div>
                            </>
                        )}
                    </div>
                    {financialSummary && (
                        <div className="mt-1.5 ml-9 flex flex-wrap items-center gap-4">
                            <span className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">
                                Prev: {financialSummary.prevReceivedQty || 0} units
                            </span>
                            <span className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold">
                                Remaining: {financialSummary.remainingQty} units ({(financialSummary.remainingQty / (Number(item.packSize) || 1)).toFixed(1)} {getPackUnit()}s)
                            </span>
                        </div>
                    )}
                    {isNewItem && (
                        <div className="mt-1.5 ml-9 inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold uppercase tracking-widest border border-emerald-100">
                            NEW INVENTORY ITEM
                        </div>
                    )}
                </div>
                <div className="flex items-center gap-3">
                    {onSplit && (
                        item.isSplit ? (
                            <button
                                onClick={(e) => { e.stopPropagation(); startEditingSplit(); }}
                                className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold transition-all border-2 rounded-xl text-blue-600 bg-blue-50 hover:bg-white border-blue-100 shadow-sm"
                            >
                                <HiOutlineCog className="w-3.5 h-3.5 animate-spin-slow" />
                                MODIFY SPLIT
                            </button>
                        ) : (
                            <button
                                onClick={(e) => { e.stopPropagation(); startEditingSplit(); }}
                                className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold transition-all border-2 border-dashed rounded-xl text-slate-400 hover:text-blue-600 hover:bg-blue-50 hover:border-blue-200"
                            >
                                <HiOutlinePlus className="w-3.5 h-3.5" />
                                SPLIT BATCH
                            </button>
                        )
                    )}
                    <button onClick={(e) => { e.stopPropagation(); onExpand(); }} className={`p-2 rounded-lg transition-all ${isExpanded ? 'bg-blue-100 text-blue-600' : 'text-gray-400 hover:bg-gray-100 group-hover:text-blue-500'}`}>{isExpanded ? <HiChevronUp size={20} /> : <HiChevronDown size={20} />}</button>
                </div>
            </div>

            {isExpanded && (
                <div className="px-6 py-6 border-t border-gray-100 animate-in fade-in slide-in-from-top-2 duration-200">
                    {isEditingSplit ? (
                        <div className="space-y-6">
                            {/* Summary Header - Structured & Professional */}
                            <div className="flex flex-col gap-4 bg-gradient-to-br from-blue-600/5 to-indigo-600/10 p-5 rounded-2xl border border-blue-100 shadow-sm">
                                <div className="flex items-center justify-between">
                                    <div className="space-y-0.5">
                                        <h3 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
                                            <HiOutlineArrowsRightLeft className="w-5 h-5 text-blue-600" />
                                            Multi-Batch Distribution
                                        </h3>
                                        <p className="text-xs text-slate-500 font-medium tracking-tight">Allocate stock across unique batches</p>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{transientSplits.length} BATCHES</span>
                                        <button onClick={addSplit} className="h-10 px-5 bg-blue-600 text-white rounded-xl font-bold text-[11px] shadow-lg shadow-blue-500/20 hover:shadow-blue-500/30 transition-all flex items-center gap-2 active:scale-95"><HiOutlinePlus size={16} />ADD BATCH</button>
                                    </div>
                                </div>

                                {/* Distribution Progress Bar */}
                                <div className="space-y-2">
                                    <div className="flex justify-between text-[10px] font-bold tracking-widest uppercase">
                                        <span className={getTotalSplitQty() === (item.receivedQty || 0) ? 'text-emerald-600' : 'text-blue-500'}>
                                            ALLOCATED: {getTotalSplitQty()} / {item.receivedQty || 0}
                                        </span>
                                        <span className={getTotalSplitQty() === (item.receivedQty || 0) ? 'text-emerald-600' : 'text-amber-600/70'}>
                                            {getTotalSplitQty() === (item.receivedQty || 0) ? 'READY' : `${(item.receivedQty || 0) - getTotalSplitQty()} REMAINING`}
                                        </span>
                                    </div>
                                    <div className="h-2 w-full bg-slate-200/50 rounded-full overflow-hidden border border-slate-100">
                                        <div
                                            className={`h-full transition-all duration-500 ease-out rounded-full ${getTotalSplitQty() === (item.receivedQty || 0) ? 'bg-emerald-500' : 'bg-blue-600'}`}
                                            style={{ width: `${Math.min(100, (getTotalSplitQty() / (item.receivedQty || 1)) * 100)}%` }}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-4">
                                {transientSplits.map((split, idx) => (
                                    <div key={idx} className="bg-slate-50/50 p-5 rounded-2xl border border-slate-100 relative group/batch transition-all hover:bg-white hover:border-blue-100">
                                        <div className="absolute -left-3 top-6 w-8 h-8 bg-blue-600 text-white rounded-lg flex items-center justify-center text-[10px] font-bold shadow-md z-10">{idx + 1}</div>

                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                                            {/* LEFT SECTION: Unit & Pack Details */}
                                            <div className="lg:col-span-5 grid grid-cols-2 gap-4 bg-white p-4 rounded-xl border border-slate-100 shadow-sm items-end">
                                                <div className="col-span-2 flex items-center gap-2 mb-1 pb-1 border-b border-slate-50">
                                                    <div className="w-6 h-6 bg-blue-50 text-blue-600 rounded flex items-center justify-center"><HiOutlineArchiveBox size={14} /></div>
                                                    <span className="text-[10px] font-bold text-slate-800 uppercase tracking-widest">Setup</span>
                                                </div>

                                                <div className="col-span-2 space-y-1.5">
                                                    <Label className="text-[9px] text-slate-400 font-bold uppercase tracking-widest ml-1">Pack</Label>
                                                    <div className="text-sm font-medium text-slate-900">
                                                        {split.unit || 'Strip'} of {split.packSize || 10}
                                                    </div>
                                                    <div className="text-[9px] text-slate-400 ml-1">
                                                        {split.packSize || 10} {getBaseUnitForSplit()}s each {split.unit || 'Strip'}
                                                    </div>
                                                </div>

                                                <div className="space-y-1.5 col-span-2">
                                                    <Label className="text-[10px] text-blue-500 font-bold uppercase tracking-widest ml-1">Received Quantity ({split.unit || 'Units'})</Label>
                                                    <input
                                                        type="number"
                                                        value={split.receivedQty || ''}
                                                        onChange={(e) => updateSplit(idx, 'receivedQty', e.target.value)}
                                                        className="w-full h-10 px-3 text-base font-bold text-blue-600 bg-blue-50/30 border border-blue-100 rounded-xl outline-none text-center focus:bg-white focus:border-blue-500"
                                                        placeholder="0"
                                                    />
                                                </div>
                                            </div>

                                            {/* RIGHT SECTION: Batch & Commercials */}
                                            <div className="lg:col-span-7 grid grid-cols-3 gap-4 bg-white p-4 rounded-xl border border-slate-100 shadow-sm relative">
                                                <div className="col-span-3 flex items-center justify-between mb-1 pb-1 border-b border-slate-50">
                                                    <div className="flex items-center gap-2">
                                                        <div className="w-6 h-6 bg-indigo-50 text-indigo-600 rounded flex items-center justify-center"><HiOutlineTag size={14} /></div>
                                                        <span className="text-[10px] font-bold text-slate-800 uppercase tracking-widest">Identify & Commercials</span>
                                                    </div>
                                                    {transientSplits.length > 1 && (
                                                        <button
                                                            onClick={() => removeSplit(idx)}
                                                            className="text-slate-300 hover:text-red-500 transition-colors p-1"
                                                        >
                                                            <HiOutlineMinus size={16} />
                                                        </button>
                                                    )}
                                                </div>

                                                <div className="space-y-1.5">
                                                    <Label className="text-[9px] text-slate-400 font-bold uppercase tracking-widest ml-1">Batch Number *</Label>
                                                    <input
                                                        type="text"
                                                        value={split.batchNumber}
                                                        onChange={(e) => updateSplit(idx, 'batchNumber', e.target.value.toUpperCase())}
                                                        className={`w-full h-10 px-3 font-mono font-semibold text-sm bg-slate-50 border rounded-xl outline-none transition-all focus:bg-white ${transientSplits.filter(s => s.batchNumber?.trim().toUpperCase() === split.batchNumber?.trim().toUpperCase()).length > 1 ? 'border-red-200 text-red-600' : 'border-slate-200 focus:border-blue-500'}`}
                                                        placeholder="BATCH #"
                                                    />
                                                </div>

                                                <div className="space-y-1.5">
                                                    <Label className="text-[9px] text-slate-400 font-bold uppercase tracking-widest ml-1">Expiry *</Label>
                                                    <input
                                                        type="text"
                                                        value={split.expiryInput || ''}
                                                        onChange={(e) => handleExpiryChange(e.target.value, (f, d) => { const n = [...transientSplits]; n[idx] = { ...n[idx], expiryInput: f, expiryDate: d || n[idx].expiryDate }; setTransientSplits(n); })}
                                                        className="w-full h-10 px-3 text-sm font-semibold bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-blue-500"
                                                        placeholder="MM/YYYY"
                                                        maxLength={7}
                                                    />
                                                </div>

                                                <div className="space-y-1.5">
                                                    <Label className="text-[9px] text-emerald-600 font-bold uppercase tracking-widest ml-1">Free Units</Label>
                                                    <input
                                                        type="number"
                                                        value={split.freeQty || ''}
                                                        onChange={(e) => updateSplit(idx, 'freeQty', e.target.value)}
                                                        className="w-full h-10 px-3 text-sm font-bold text-emerald-600 bg-emerald-50/30 border border-emerald-100 rounded-xl outline-none text-center focus:bg-white focus:border-emerald-500"
                                                    />
                                                </div>

                                                <div className="space-y-1.5">
                                                    <div className="flex items-center justify-between mb-1">
                                                        <Label className="text-[9px] text-slate-400 font-bold uppercase tracking-widest ml-1">MRP *</Label>
                                                        <div className="flex items-center gap-1 bg-slate-100 rounded p-0.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => setSplitUnitToggle(idx, 'mrpUnit', 'pack')}
                                                                className={`px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider rounded transition-all ${split.mrpUnit === 'pack' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                                                            >
                                                                Per {getPackUnitForSplit(split.unit)}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setSplitUnitToggle(idx, 'mrpUnit', 'base')}
                                                                className={`px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider rounded transition-all ${split.mrpUnit === 'base' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                                                            >
                                                                Per {getBaseUnitForSplit()}
                                                            </button>
                                                        </div>
                                                    </div>
                                                    <div className="relative">
                                                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs">₹</span>
                                                        <input
                                                            type="number"
                                                            value={split.displayMrp !== undefined ? split.displayMrp : split.mrp || ''}
                                                            onChange={(e) => handleSplitMrpChange(idx, e.target.value)}
                                                            onFocus={() => { const ns = [...transientSplits]; ns[idx].isTypingMrp = true; setTransientSplits(ns); }}
                                                            onBlur={() => { const ns = [...transientSplits]; ns[idx].isTypingMrp = false; setTransientSplits(ns); }}
                                                            onWheel={(e) => e.currentTarget.blur()}
                                                            className="w-full h-10 pl-6 pr-3 text-sm font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-blue-500"
                                                            step="0.01"
                                                            placeholder="0.00"
                                                        />
                                                    </div>
                                                    {split.mrpUnit === 'pack' && Number(split.packSize) > 1 && split.displayMrp && split.displayMrp !== '' && (
                                                        <p className="text-[9px] text-slate-500 mt-0.5 ml-1 leading-tight">
                                                            = ₹{((parseFloat(split.displayMrp) || 0) / (Number(split.packSize) || 1)).toFixed(2)} per {getBaseUnitForSplit()}
                                                        </p>
                                                    )}
                                                </div>

                                                <div className="space-y-1.5">
                                                    <div className="flex items-center justify-between mb-1">
                                                        <Label className="text-[9px] text-slate-400 font-bold uppercase tracking-widest ml-1">Purchase Rate *</Label>
                                                        <div className="flex items-center gap-1 bg-slate-100 rounded p-0.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => setSplitUnitToggle(idx, 'priceUnit', 'pack')}
                                                                className={`px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider rounded transition-all ${split.priceUnit === 'pack' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                                                            >
                                                                Per {getPackUnitForSplit(split.unit)}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setSplitUnitToggle(idx, 'priceUnit', 'base')}
                                                                className={`px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider rounded transition-all ${split.priceUnit === 'base' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                                                            >
                                                                Per {getBaseUnitForSplit()}
                                                            </button>
                                                        </div>
                                                    </div>
                                                    <div className="relative">
                                                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs">₹</span>
                                                        <input
                                                            type="number"
                                                            value={split.displayPrice !== undefined ? split.displayPrice : split.unitPrice || ''}
                                                            onChange={(e) => handleSplitPriceChange(idx, e.target.value)}
                                                            onFocus={() => { const ns = [...transientSplits]; ns[idx].isTypingPrice = true; setTransientSplits(ns); }}
                                                            onBlur={() => { const ns = [...transientSplits]; ns[idx].isTypingPrice = false; setTransientSplits(ns); }}
                                                            onWheel={(e) => e.currentTarget.blur()}
                                                            className="w-full h-10 pl-6 pr-3 text-sm font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-blue-500"
                                                            step="0.01"
                                                            placeholder="0.00"
                                                        />
                                                    </div>
                                                    {split.priceUnit === 'pack' && Number(split.packSize) > 1 && split.displayPrice && split.displayPrice !== '' && (
                                                        <p className="text-[9px] text-slate-500 mt-0.5 ml-1 leading-tight">
                                                            = ₹{((parseFloat(split.displayPrice) || 0) / (Number(split.packSize) || 1)).toFixed(2)} per {getBaseUnitForSplit()}
                                                        </p>
                                                    )}
                                                </div>

                                                <div className="space-y-1.5 col-span-2">
                                                    <Label className="text-[9px] text-slate-400 font-bold uppercase tracking-widest ml-1">Discount %</Label>
                                                    <div className="flex gap-2">
                                                        <input
                                                            type="number"
                                                            value={split.discountPercent || ''}
                                                            onChange={(e) => updateSplit(idx, 'discountPercent', e.target.value)}
                                                            className="flex-1 h-10 px-3 text-sm font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-blue-500"
                                                            step="0.01"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => updateSplit(idx, 'isDiscountInclusive', !split.isDiscountInclusive)}
                                                            className={`px-4 h-10 rounded-xl border transition-all text-xs font-bold uppercase tracking-tight ${split.isDiscountInclusive
                                                                ? 'bg-amber-50 border-amber-200 text-amber-700'
                                                                : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                                                                }`}
                                                            title={split.isDiscountInclusive ? "Discount is inclusive in price" : "Discount is exclusive from price"}
                                                        >
                                                            {split.isDiscountInclusive ? 'Inc' : 'Exc'}
                                                        </button>
                                                    </div>
                                                </div>

                                                <div className="space-y-1.5 col-span-3">
                                                    <Label className="text-[9px] text-slate-400 font-bold uppercase tracking-widest ml-1">GST % *</Label>
                                                    <div className="flex gap-2">
                                                        <select
                                                            value={split.gstPercent !== undefined && split.gstPercent !== null ? split.gstPercent : 5}
                                                            onChange={(e) => updateSplit(idx, 'gstPercent', parseFloat(e.target.value))}
                                                            className="flex-1 h-10 px-3 text-sm font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-blue-500"
                                                        >
                                                            {[0, 5, 12, 18, 28].map(r => <option key={r} value={r}>{r}% GST</option>)}
                                                        </select>
                                                        <button
                                                            type="button"
                                                            onClick={() => updateSplit(idx, 'isGstInclusive', !split.isGstInclusive)}
                                                            className={`px-4 h-10 rounded-xl border transition-all text-xs font-bold uppercase tracking-tight ${split.isGstInclusive
                                                                ? 'bg-amber-50 border-amber-200 text-amber-700'
                                                                : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                                                                }`}
                                                            title={split.isGstInclusive ? "Price includes GST" : "Price excludes GST"}
                                                        >
                                                            {split.isGstInclusive ? 'Inc' : 'Exc'}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="flex items-center justify-between pt-6 border-t border-slate-100 px-2">
                                <div className="flex items-center gap-3">
                                    <button onClick={() => setIsEditingSplit(false)} className="h-10 px-6 text-xs font-bold text-slate-500 hover:bg-slate-50 rounded-xl transition-all flex items-center gap-2">
                                        <HiOutlineXMark size={18} />
                                        CANCEL
                                    </button>
                                    <button onClick={() => setTransientSplits([])} className="h-10 px-6 text-xs font-bold text-red-500 hover:bg-red-50 rounded-xl transition-all flex items-center gap-2">
                                        <HiOutlineTrash size={18} />
                                        REMOVE ALL
                                    </button>
                                </div>

                                <button
                                    onClick={async () => {
                                        if (isSplitValid() && onSplit) {
                                            const s = transientSplits.map(x => ({
                                                batchNumber: x.batchNumber?.trim().toUpperCase(),
                                                expiryDate: x.expiryDate,
                                                receivedQty: Number(x.receivedQty) || 0,
                                                freeQty: Number(x.freeQty) || 0,
                                                mrp: Number(x.mrp) || 0,
                                                unitPrice: Number(x.unitPrice) || 0,
                                                discountPercent: Number(x.discountPercent) || 0,
                                                discountType: x.discountType || 'BEFORE_GST',
                                                gstPercent: Number(x.gstPercent) || 0,
                                                isGstInclusive: x.isGstInclusive ?? false,
                                                isDiscountInclusive: x.isDiscountInclusive ?? false,
                                                manufacturerBarcode: x.manufacturerBarcode || '',
                                                location: x.location || '',
                                                packSize: Number(x.packSize) || 1,
                                                unit: x.unit || 'Unit'
                                            }));
                                            try { await onSplit(s); setIsEditingSplit(false); } catch (err) { }
                                        }
                                    }}
                                    disabled={!isSplitValid()}
                                    className={`h-11 px-10 text-xs font-bold text-white rounded-xl shadow-lg transition-all uppercase tracking-widest flex items-center gap-3 ${isSplitValid() ? 'bg-gradient-to-r from-blue-600 to-indigo-600 shadow-blue-500/20 hover:scale-[1.01] hover:shadow-blue-500/40' : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'}`}
                                >
                                    APPLY DISTRIBUTION
                                    <HiOutlineArrowRight size={18} />
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-7">
                            {item.isSplit ? (
                                <div className="bg-blue-50/30 border border-blue-100 rounded-[2rem] p-8 flex items-center justify-between shadow-sm relative overflow-hidden group/header">
                                    <div className="absolute top-0 right-0 w-32 h-32 bg-blue-100/20 rounded-full -mr-16 -mt-16 blur-3xl group-hover/header:bg-blue-200/30 transition-all duration-700" />
                                    <div className="flex items-center gap-5 relative z-10">
                                        <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center text-blue-600 shadow-md border border-blue-50 group-hover/header:scale-110 transition-transform duration-500"><HiOutlineCog size={28} className="animate-spin-slow" /></div>
                                        <div><h3 className="text-xl font-semibold text-slate-900 tracking-tight">Multi-Batch Distribution</h3><p className="text-xs text-slate-500 font-semibold uppercase tracking-widest mt-1">Split across {item.children?.length || 0} active batches</p></div>
                                    </div>
                                    <button onClick={startEditingSplit} className="h-12 px-8 bg-blue-600 text-white rounded-2xl text-[11px] font-semibold uppercase tracking-[0.2em] shadow-lg shadow-blue-600/20 hover:shadow-blue-600/40 transition-all relative z-10">Modify Distribution</button>
                                </div>
                            ) : (
                                <>
                                    <div className="bg-gray-50/50 rounded-2xl p-5 border border-gray-100 flex flex-col gap-5">
                                        <Label className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Inventory Setup</Label>

                                        <div className="grid grid-cols-12 gap-5 items-end">
                                            <div className="col-span-6 space-y-1.5">
                                                <Label className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Pack</Label>
                                                <div className="text-sm font-medium text-gray-900">
                                                    {item.unit || item.packUnit || 'Strip'} of {item.packSize || 10} {getBaseUnit()}s
                                                </div>
                                                <div className="text-[10px] text-gray-400 mt-0.5">
                                                    {item.packSize || 10} {getBaseUnit()}s each {item.unit || item.packUnit || 'Strip'}
                                                </div>
                                            </div>

                                            <div className="col-span-3 space-y-1.5">
                                                <Label className="text-xs font-semibold text-gray-700">Quantity of {getPackUnit()}{item.receivedQty !== 1 ? 's' : ''}</Label>
                                                <input
                                                    type="number"
                                                    value={item.receivedQty || ''}
                                                    onChange={(e) => handleFieldChange('receivedQty', e.target.value)}
                                                    className="w-full h-10 px-3 text-sm font-semibold bg-white border border-gray-200 rounded-xl text-center focus:border-blue-500 outline-none"
                                                    placeholder="0"
                                                />
                                            </div>

                                            <div className="col-span-3 space-y-1.5">
                                                <Label className="text-xs font-semibold text-emerald-600">Free Quantity</Label>
                                                <input
                                                    type="number"
                                                    value={item.freeQty || ''}
                                                    onChange={(e) => handleFieldChange('freeQty', e.target.value)}
                                                    className="w-full h-10 px-3 text-sm font-bold text-emerald-600 bg-emerald-50/30 border border-emerald-100 rounded-xl focus:border-emerald-500 outline-none text-center"
                                                    placeholder="0"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-6">
                                        <div className="space-y-2 col-span-2 md:col-span-1 border-r border-gray-100 pr-3">
                                            <Label className="text-sm font-medium text-gray-700">Batch Number *</Label>
                                            <input type="text" value={item.batchNumber || ''} onChange={(e) => handleFieldChange('batchNumber', e.target.value.toUpperCase())} className="w-full h-10 px-4 font-mono font-semibold bg-white border border-gray-200 rounded-xl focus:border-blue-500 transition-all outline-none" placeholder="BATCH #" />
                                        </div>
                                        <div className="space-y-2 col-span-2 md:col-span-1">
                                            <Label className="text-sm font-medium text-gray-700">Expiry (MM/YYYY) *</Label>
                                            <input type="text" value={expiryInput !== '' ? expiryInput : formatToMMYYYY(item.expiryDate)} onChange={(e) => handleExpiryChange(e.target.value, (f, d) => { setExpiryInput(f); if (d) handleFieldChange('expiryDate', d); })} className="w-full h-10 px-4 font-semibold bg-white border border-gray-200 rounded-xl focus:border-blue-500 outline-none" placeholder="MM/YYYY" maxLength={7} />
                                        </div>
                                    </div>
                                    {showBatchInfo && inventoryStatus?.exists && (
                                        <div className="bg-blue-50/50 rounded-2xl border border-blue-100 p-5 space-y-4 animate-in zoom-in-95 duration-300">
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="bg-white p-3 rounded-xl border border-blue-100 shadow-sm"><div className="text-[9px] text-gray-400 font-semibold uppercase tracking-wider mb-1">Stock on Hand</div><div className="text-sm font-semibold text-gray-900">{inventoryStatus.currentStock} units</div></div>
                                                <div className="bg-white p-3 rounded-xl border border-blue-100 shadow-sm"><div className="text-[9px] text-gray-400 font-semibold uppercase tracking-wider mb-1">Last MRP</div><div className="text-sm font-semibold text-gray-900">₹{inventoryStatus.mrp}</div></div>
                                            </div>
                                        </div>
                                    )}
                                    <div className="space-y-5">
                                        <Label className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Pricing & Commercials</Label>
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between mb-1">
                                                    <Label className="text-sm font-medium text-gray-700">MRP *</Label>
                                                    <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-0.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => setMrpUnit('pack')}
                                                            className={`px-2 py-1 text-[10px] font-bold uppercase tracking-wider rounded transition-all ${mrpUnit === 'pack'
                                                                ? 'bg-emerald-600 text-white shadow-sm'
                                                                : 'text-gray-500 hover:text-gray-700'
                                                                }`}
                                                        >
                                                            Per {(() => {
                                                                let packUnit = item.packUnit?.toLowerCase() || 'strip';
                                                                const baseUnit = item.drug?.baseUnit?.toLowerCase() || 'tablet';

                                                                if (packUnit === baseUnit || packUnit === 'tablet' || packUnit === 'capsule') {
                                                                    if (item.drug?.form) {
                                                                        const form = item.drug.form.toLowerCase();
                                                                        if (form.includes('tablet') || form.includes('capsule')) {
                                                                            packUnit = 'strip';
                                                                        } else if (form.includes('syrup') || form.includes('suspension') || form.includes('solution')) {
                                                                            packUnit = 'bottle';
                                                                        } else if (form.includes('cream') || form.includes('ointment') || form.includes('gel')) {
                                                                            packUnit = 'tube';
                                                                        } else if (form.includes('injection')) {
                                                                            packUnit = 'vial';
                                                                        }
                                                                    } else {
                                                                        packUnit = 'strip';
                                                                    }
                                                                }
                                                                return packUnit;
                                                            })()}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setMrpUnit('base')}
                                                            className={`px-2 py-1 text-[10px] font-bold uppercase tracking-wider rounded transition-all ${mrpUnit === 'base'
                                                                ? 'bg-emerald-600 text-white shadow-sm'
                                                                : 'text-gray-500 hover:text-gray-700'
                                                                }`}
                                                        >
                                                            Per {(() => {
                                                                let baseUnit = 'tablet';
                                                                if (item.drug?.baseUnit) {
                                                                    baseUnit = item.drug.baseUnit.toLowerCase();
                                                                } else if (item.drug?.form) {
                                                                    const form = item.drug.form.toLowerCase();
                                                                    if (form.includes('tablet') || form.includes('capsule')) {
                                                                        baseUnit = 'tablet';
                                                                    } else if (form.includes('syrup') || form.includes('suspension') || form.includes('solution')) {
                                                                        baseUnit = 'ml';
                                                                    } else if (form.includes('cream') || form.includes('ointment') || form.includes('gel')) {
                                                                        baseUnit = 'gm';
                                                                    } else if (form.includes('injection')) {
                                                                        baseUnit = 'ml';
                                                                    }
                                                                }
                                                                return baseUnit;
                                                            })()}
                                                        </button>
                                                    </div>
                                                </div>
                                                <div className="relative group">
                                                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-semibold">₹</span>
                                                    <input
                                                        type="number"
                                                        value={displayMrp}
                                                        onChange={(e) => handleMrpChange(e.target.value)}
                                                        onFocus={() => setIsTypingMrp(true)}
                                                        onBlur={handleMrpBlur}
                                                        onWheel={(e) => e.currentTarget.blur()}
                                                        className="w-full h-11 pl-8 pr-4 font-semibold text-gray-900 bg-white border border-gray-200 rounded-xl focus:border-blue-500 transition-all outline-none"
                                                        step="0.01"
                                                        placeholder="0.00"
                                                    />
                                                </div>
                                                {mrpUnit === 'pack' && Number(item.packSize) > 1 && displayMrp && (
                                                    <p className="text-[10px] text-gray-500 mt-1 ml-1">
                                                        = ₹{((parseFloat(displayMrp) || 0) / (Number(item.packSize) || 1)).toFixed(2)} per {(() => {
                                                            let baseUnit = 'tablet';
                                                            if (item.drug?.baseUnit) {
                                                                baseUnit = item.drug.baseUnit.toLowerCase();
                                                            } else if (item.drug?.form) {
                                                                const form = item.drug.form.toLowerCase();
                                                                if (form.includes('tablet') || form.includes('capsule')) {
                                                                    baseUnit = 'tablet';
                                                                } else if (form.includes('syrup') || form.includes('suspension') || form.includes('solution')) {
                                                                    baseUnit = 'ml';
                                                                } else if (form.includes('cream') || form.includes('ointment') || form.includes('gel')) {
                                                                    baseUnit = 'gm';
                                                                } else if (form.includes('injection')) {
                                                                    baseUnit = 'ml';
                                                                }
                                                            }
                                                            return baseUnit;
                                                        })()} (stored in system)
                                                    </p>
                                                )}
                                            </div>
                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between mb-1">
                                                    <Label className="text-sm font-medium text-gray-700">Purchase Rate *</Label>
                                                    <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-0.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => setPriceUnit('pack')}
                                                            className={`px-2 py-1 text-[10px] font-bold uppercase tracking-wider rounded transition-all ${priceUnit === 'pack'
                                                                ? 'bg-blue-600 text-white shadow-sm'
                                                                : 'text-gray-500 hover:text-gray-700'
                                                                }`}
                                                        >
                                                            Per {(() => {
                                                                // Determine pack unit - fix if wrongly set to base unit
                                                                let packUnit = item.packUnit?.toLowerCase() || 'strip';
                                                                const baseUnit = item.drug?.baseUnit?.toLowerCase() || 'tablet';

                                                                if (packUnit === baseUnit || packUnit === 'tablet' || packUnit === 'capsule') {
                                                                    // If pack unit is wrongly set to base unit, infer from form
                                                                    if (item.drug?.form) {
                                                                        const form = item.drug.form.toLowerCase();
                                                                        if (form.includes('tablet') || form.includes('capsule')) {
                                                                            packUnit = 'strip';
                                                                        } else if (form.includes('syrup') || form.includes('suspension') || form.includes('solution')) {
                                                                            packUnit = 'bottle';
                                                                        } else if (form.includes('cream') || form.includes('ointment') || form.includes('gel')) {
                                                                            packUnit = 'tube';
                                                                        } else if (form.includes('injection')) {
                                                                            packUnit = 'vial';
                                                                        }
                                                                    } else {
                                                                        packUnit = 'strip';
                                                                    }
                                                                }
                                                                return packUnit;
                                                            })()}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setPriceUnit('base')}
                                                            className={`px-2 py-1 text-[10px] font-bold uppercase tracking-wider rounded transition-all ${priceUnit === 'base'
                                                                ? 'bg-blue-600 text-white shadow-sm'
                                                                : 'text-gray-500 hover:text-gray-700'
                                                                }`}
                                                        >
                                                            Per {(() => {
                                                                let baseUnit = 'tablet';
                                                                if (item.drug?.baseUnit) {
                                                                    baseUnit = item.drug.baseUnit.toLowerCase();
                                                                } else if (item.drug?.form) {
                                                                    const form = item.drug.form.toLowerCase();
                                                                    if (form.includes('tablet') || form.includes('capsule')) {
                                                                        baseUnit = 'tablet';
                                                                    } else if (form.includes('syrup') || form.includes('suspension') || form.includes('solution')) {
                                                                        baseUnit = 'ml';
                                                                    } else if (form.includes('cream') || form.includes('ointment') || form.includes('gel')) {
                                                                        baseUnit = 'gm';
                                                                    } else if (form.includes('injection')) {
                                                                        baseUnit = 'ml';
                                                                    }
                                                                }
                                                                return baseUnit;
                                                            })()}
                                                        </button>
                                                    </div>
                                                </div>
                                                <div className="relative group">
                                                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-semibold">₹</span>
                                                    <input
                                                        type="number"
                                                        value={displayPrice}
                                                        onChange={(e) => handlePriceChange(e.target.value)}
                                                        onFocus={() => setIsTypingPrice(true)}
                                                        onBlur={handlePriceBlur}
                                                        onWheel={(e) => e.currentTarget.blur()}
                                                        className="w-full h-11 pl-8 pr-4 font-semibold text-gray-700 bg-white border border-gray-200 rounded-xl focus:border-blue-500 transition-all outline-none"
                                                        step="0.01"
                                                        placeholder="0.00"
                                                    />
                                                </div>
                                                {priceUnit === 'pack' && Number(item.packSize) > 1 && displayPrice && (
                                                    <p className="text-[10px] text-gray-500 mt-1 ml-1">
                                                        = ₹{((parseFloat(displayPrice) || 0) / (Number(item.packSize) || 1)).toFixed(2)} per {(() => {
                                                            let baseUnit = 'tablet';
                                                            if (item.drug?.baseUnit) {
                                                                baseUnit = item.drug.baseUnit.toLowerCase();
                                                            } else if (item.drug?.form) {
                                                                const form = item.drug.form.toLowerCase();
                                                                if (form.includes('tablet') || form.includes('capsule')) {
                                                                    baseUnit = 'tablet';
                                                                } else if (form.includes('syrup') || form.includes('suspension') || form.includes('solution')) {
                                                                    baseUnit = 'ml';
                                                                } else if (form.includes('cream') || form.includes('ointment') || form.includes('gel')) {
                                                                    baseUnit = 'gm';
                                                                } else if (form.includes('injection')) {
                                                                    baseUnit = 'ml';
                                                                }
                                                            }
                                                            return baseUnit;
                                                        })()} (stored in system)
                                                    </p>
                                                )}
                                            </div>
                                            <div className="space-y-2">
                                                <Label className="text-sm font-medium text-gray-700">Discount %</Label>
                                                <div className="flex gap-2">
                                                    <input
                                                        type="number"
                                                        value={item.discountPercent || ''}
                                                        onChange={(e) => handleFieldChange('discountPercent', e.target.value)}
                                                        onWheel={(e) => e.currentTarget.blur()}
                                                        className="flex-1 h-10 px-4 bg-white border border-gray-200 rounded-xl focus:border-blue-500 outline-none"
                                                        step="0.01"
                                                        placeholder="0"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => handleFieldChange('isDiscountInclusive', !item.isDiscountInclusive)}
                                                        className={`px-3 h-10 rounded-xl border transition-all text-[10px] font-bold uppercase tracking-tight ${item.isDiscountInclusive
                                                            ? 'bg-amber-50 border-amber-200 text-amber-700'
                                                            : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                                                            }`}
                                                        title={item.isDiscountInclusive ? "Discount is inclusive in price" : "Discount is exclusive from price"}
                                                    >
                                                        {item.isDiscountInclusive ? 'Inc' : 'Exc'}
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="space-y-2">
                                                <Label className="text-sm font-medium text-gray-700">GST % *</Label>
                                                <div className="flex gap-2">
                                                    <select
                                                        value={item.gstPercent !== undefined && item.gstPercent !== null ? item.gstPercent : 5}
                                                        onChange={(e) => handleFieldChange('gstPercent', parseFloat(e.target.value))}
                                                        className="flex-1 h-10 px-4 bg-white border border-gray-200 rounded-xl focus:border-blue-500 outline-none appearance-none"
                                                    >
                                                        {[0, 5, 12, 18, 28].map(r => <option key={r} value={r}>{r}% GST</option>)}
                                                    </select>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleFieldChange('isGstInclusive', !item.isGstInclusive)}
                                                        className={`px-3 h-10 rounded-xl border transition-all text-[10px] font-bold uppercase tracking-tight ${item.isGstInclusive
                                                            ? 'bg-amber-50 border-amber-200 text-amber-700'
                                                            : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                                                            }`}
                                                        title={item.isGstInclusive ? "Price includes GST" : "Price excludes GST"}
                                                    >
                                                        {item.isGstInclusive ? 'Inc' : 'Exc'}
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="space-y-2 col-span-2">
                                                <Label className="text-sm font-medium text-gray-700">HSN Code</Label>
                                                <input
                                                    type="text"
                                                    value={item.hsnCode || item.drug?.hsnCode || ''}
                                                    onChange={(e) => handleFieldChange('hsnCode', e.target.value)}
                                                    className="w-full h-10 px-4 font-mono font-semibold bg-white border border-gray-200 rounded-xl focus:border-blue-500 outline-none"
                                                    placeholder="e.g., 30049099"
                                                    maxLength={8}
                                                />
                                            </div>
                                        </div>
                                        {financialSummary && (
                                            <div className="mt-2 bg-gray-50 border border-gray-200 rounded-2xl p-4 space-y-1.5">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-widest">
                                                        This GRN calculation
                                                    </span>
                                                    <span className="text-sm font-semibold text-gray-900">
                                                        ₹{financialSummary.total.toFixed(2)}
                                                    </span>
                                                </div>
                                                <div className="text-[11px] text-gray-700">
                                                    (
                                                    {financialSummary.receivedPacks > 0 && financialSummary.packSize > 1
                                                        ? `${financialSummary.receivedPacks} ${getPackUnit()}${financialSummary.receivedPacks !== 1 ? 's' : ''} × ₹${(financialSummary.baseUnitPrice * financialSummary.packSize).toFixed(3)}`
                                                        : `${financialSummary.receivedQty} ${getBaseUnit()}s × ₹${financialSummary.baseUnitPrice.toFixed(3)}`
                                                    }
                                                    ) − ₹{financialSummary.discount.toFixed(2)} + ₹{financialSummary.tax.toFixed(2)} = ₹{financialSummary.total.toFixed(2)}
                                                </div>
                                                <div className="text-[10px] text-gray-500">
                                                    Base rate{' '}
                                                    {financialSummary.isGstInclusive
                                                        ? 'derived ex‑GST'
                                                        : 'ex‑GST'}{' '}
                                                    ₹{financialSummary.baseUnitPrice.toFixed(3)}/unit, GST{' '}
                                                    {financialSummary.gstPercent}% (
                                                    {financialSummary.discountType === 'AFTER_GST'
                                                        ? 'discount after GST'
                                                        : 'discount before GST'}
                                                    )
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                    <div className="pt-6 border-t border-gray-100 flex items-end gap-4">
                                        <div className="flex-1 space-y-2"><Label className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest block">Barcode</Label><div className="relative group"><input type="text" value={item.manufacturerBarcode || ''} onChange={(e) => handleFieldChange('manufacturerBarcode', e.target.value)} className="w-full h-12 pl-4 pr-12 font-mono text-xs bg-gray-50 border border-gray-200 rounded-2xl focus:bg-white focus:border-blue-500 transition-all outline-none" placeholder="Scan SKU" /><button onClick={(e) => { e.stopPropagation(); onScan(); }} className="absolute right-2 top-2 bottom-2 w-8 flex items-center justify-center bg-white border border-gray-200 rounded-xl text-blue-600 hover:scale-110 transition-all"><HiOutlineQrCode size={20} /></button></div></div>
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onExpand();
                                            }}
                                            className={`h-12 px-10 font-semibold rounded-2xl transition-all flex items-center gap-2 ${isMandatoryComplete()
                                                ? 'bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-lg'
                                                : 'bg-gray-100 text-gray-300 cursor-not-allowed'
                                                }`}
                                            disabled={!isMandatoryComplete()}
                                        >
                                            <HiCheck size={22} />
                                            DONE
                                        </button>
                                    </div>
                                    {payloadPreview && (
                                        <div className="mt-4 pt-4 border-t border-gray-100">
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setShowPayloadPreview((prev) => !prev);
                                                }}
                                                className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1"
                                            >
                                                {showPayloadPreview
                                                    ? 'Hide backend payload'
                                                    : 'View backend payload'}
                                            </button>
                                            {showPayloadPreview && (
                                                <pre className="mt-2 bg-gray-900 text-[10px] text-gray-50 rounded-2xl p-3 overflow-x-auto">
                                                    {JSON.stringify(payloadPreview, null, 2)}
                                                </pre>
                                            )}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
