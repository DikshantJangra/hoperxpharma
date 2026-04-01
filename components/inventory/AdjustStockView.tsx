import { useState, useEffect } from 'react';
import { FiX, FiAlertCircle, FiCheck, FiInfo } from 'react-icons/fi';
import { toast } from "sonner";
import { useKeyboardNavigation } from '@/hooks/useKeyboardNavigation';
import { formatStockQuantity, formatUnitName } from '@/lib/utils/stock-display';

interface AdjustStockViewProps {
    item: any;
    onClose: () => void;
    onSuccess: () => void;
}

export default function AdjustStockView({ item, onClose, onSuccess }: AdjustStockViewProps) {
    const [selectedBatchId, setSelectedBatchId] = useState(item.batches[0]?.id || '');
    const [delta, setDelta] = useState(0);
    const [reason, setReason] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Advanced fields - Batch level
    const [mrp, setMrp] = useState(0);
    const [cost, setCost] = useState(0);
    const [expiry, setExpiry] = useState('');
    const [location, setLocation] = useState('');
    const [notes, setNotes] = useState('');
    const [receivedUnit, setReceivedUnit] = useState('');
    const [unitsPerPack, setUnitsPerPack] = useState(1);
    const [supplierId, setSupplierId] = useState('');

    // Advanced fields - Drug level
    const [gst, setGst] = useState(0);
    const [isDiscountInclusive, setIsDiscountInclusive] = useState(true);
    const [hsnCode, setHsnCode] = useState('');
    const [manufacturer, setManufacturer] = useState('');
    const [schedule, setSchedule] = useState('');
    const [requiresPrescription, setRequiresPrescription] = useState(false);
    const [lowStockThreshold, setLowStockThreshold] = useState(0);
    const [description, setDescription] = useState('');
    const [medicineName, setMedicineName] = useState('');

    // Suppliers list
    const [suppliers, setSuppliers] = useState<any[]>([]);

    const batch = item.batches.find((b: any) => b.id === selectedBatchId);

    // Update fields when batch changes
    useEffect(() => {
        if (batch) {
            setMrp(Number(batch.mrp) || 0);
            setCost(Number(batch.purchasePrice || batch.cost || batch.unitCost) || 0);
            setLocation(batch.location || '');
            
            // Fetch receivedUnit with proper fallback chain
            const batchReceivedUnit = batch.receivedUnit || batch.unit;
            const drugDisplayUnit = batch.drug?.displayUnit || item.displayUnit;
            const defaultUnit = 'Unit';
            
            // Normalize the unit value (handle case variations)
            let finalReceivedUnit = batchReceivedUnit || drugDisplayUnit || defaultUnit;
            
            // Handle case variations - normalize to proper case
            const unitMap: Record<string, string> = {
                'bottle': 'Bottle',
                'BOTTLE': 'Bottle',
                'box': 'Box',
                'strip': 'Strip',
                'STRIP': 'Strip',
                'vial': 'Vial',
                'VIAL': 'Vial',
                'tube': 'Tube',
                'TUBE': 'Tube',
                'sachet': 'Sachet',
                'SACHET': 'Sachet',
                'tablet': 'Tablet',
                'TABLET': 'Tablet',
                'capsule': 'Capsule',
                'CAPSULE': 'Capsule',
                'unit': 'Unit',
                'UNIT': 'Unit',
                'device': 'Device',
                'DEVICE': 'Device',
                'inhaler': 'Inhaler',
                'INHALER': 'Inhaler',
                'patch': 'Patch',
                'PATCH': 'Patch'
            };
            
            // Normalize the unit
            if (finalReceivedUnit && unitMap[finalReceivedUnit]) {
                finalReceivedUnit = unitMap[finalReceivedUnit];
            }
            
            setReceivedUnit(finalReceivedUnit);
            
            // Fetch unitsPerPack with proper fallback
            const batchUnitsPerPack = batch.unitsPerPack || batch.tabletsPerStrip;
            const finalUnitsPerPack = Number(batchUnitsPerPack) || 1;
            setUnitsPerPack(finalUnitsPerPack);
            
            setSupplierId(batch.supplierId || '');

            // Format date to MM/YYYY for text input
            if (batch.expiryDate) {
                const date = new Date(batch.expiryDate);
                const year = date.getFullYear();
                const month = String(date.getMonth() + 1).padStart(2, '0');
                setExpiry(`${month}/${year}`);
            } else if (batch.expiry) {
                try {
                    const date = new Date(batch.expiry);
                    const year = date.getFullYear();
                    const month = String(date.getMonth() + 1).padStart(2, '0');
                    setExpiry(`${month}/${year}`);
                } catch {
                    setExpiry('');
                }
            } else {
                setExpiry('');
            }
            
            console.log('📦 Batch data loaded:', {
                batchNumber: batch.batchNumber,
                batchReceivedUnit,
                drugDisplayUnit,
                batchUnitsPerPack,
                finalReceivedUnit,
                finalUnitsPerPack: Number(batchUnitsPerPack) || 1,
                itemForm: item.form,
                itemBaseUnit: item.baseUnit,
                normalizedUnit: finalReceivedUnit
            });
        }
    }, [selectedBatchId, batch, item]);

    // Load drug-level fields on mount
    useEffect(() => {
        if (item) {
            setMedicineName(item.name || '');
            setGst(Number(item.gstRate) || 0);
            setIsDiscountInclusive(item.isDiscountInclusive !== false); // Default to true if not set
            setHsnCode(item.hsnCode || item.hsnCodeId || '');
            setManufacturer(item.manufacturer || '');
            setSchedule(item.schedule || '');
            setRequiresPrescription(Boolean(item.requiresPrescription));
            setLowStockThreshold(Number(item.lowStockThreshold || item.lowStockThresholdBase) || 0);
            setDescription(item.description || '');
            
            console.log('🔍 Drug-level data loaded:', {
                name: item.name,
                form: item.form,
                baseUnit: item.baseUnit,
                displayUnit: item.displayUnit,
                requiresPrescription: item.requiresPrescription,
                lowStockThreshold: item.lowStockThreshold,
                isDiscountInclusive: item.isDiscountInclusive
            });
            
            // CRITICAL FIX: If baseUnit/displayUnit are null in database, derive and update them
            if (!item.baseUnit || !item.displayUnit) {
                console.warn('⚠️ Drug missing baseUnit/displayUnit, will update on first save');
            }
        }
    }, [item]);

    // Load suppliers
    useEffect(() => {
        const loadSuppliers = async () => {
            try {
                const { supplierApi } = await import('@/lib/api/supplier');
                const response = await supplierApi.getSuppliers({ limit: 1000 });
                if (response.success) {
                    setSuppliers(response.data || []);
                }
            } catch (error) {
                console.error('Failed to load suppliers:', error);
            }
        };
        loadSuppliers();
    }, []);

    // Enable enhanced keyboard navigation
    const { handleKeyDown } = useKeyboardNavigation();

    const currentQty = batch ? (Number(batch.baseUnitQuantity || 0)) : 0;
    const deltaInBaseUnits = delta; // Delta is ALREADY in base units (user adjusts base units directly)
    const resultingQty = currentQty + deltaInBaseUnits;

    // Get proper unit for display (always base unit)
    const displayUnit = batch?.drug?.baseUnit || batch?.baseUnit || item.baseUnit || 'Tablet';

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Validation
        if (!selectedBatchId) {
            toast.error('Please select a batch');
            return;
        }

        if (delta !== 0 && !reason) {
            toast.error('Please provide a reason for stock adjustment');
            return;
        }

        if (resultingQty < 0) {
            toast.error('Resulting quantity cannot be negative');
            return;
        }

        setIsSubmitting(true);

        try {
            const { inventoryApi } = await import('@/lib/api/inventory');

            const promises = [];

            // 1. Quantity Adjustment (if changed)
            if (delta !== 0) {
                // Delta is ALREADY in base units - send directly to backend
                promises.push(inventoryApi.adjustStock({
                    batchId: selectedBatchId,
                    quantityAdjusted: delta, // Already in BASE UNITS
                    reason,
                    notes: notes || undefined
                }));
            }

            // 2. Batch Properties Update (if any changed)
            const getExpiryISO = (dateStr: string) => {
                if (!dateStr) return '';
                // Parse MM/YYYY format
                const match = dateStr.match(/^(\d{2})\/(\d{4})$/);
                if (!match) return '';
                const [, month, year] = match;
                // Set to last day of the month
                return new Date(parseInt(year), parseInt(month), 0).toISOString();
            };

            const currentExpiryFormatted = batch.expiryDate ? (() => {
                const date = new Date(batch.expiryDate);
                const year = date.getFullYear();
                const month = String(date.getMonth() + 1).padStart(2, '0');
                return `${month}/${year}`;
            })() : '';
            
            const hasBatchChanges =
                mrp !== Number(batch.mrp) ||
                cost !== Number(batch.purchasePrice || batch.cost) ||
                expiry !== currentExpiryFormatted ||
                location !== (batch.location || '') ||
                receivedUnit !== (batch.receivedUnit || '') ||
                unitsPerPack !== Number(batch.unitsPerPack || batch.tabletsPerStrip || 1) ||
                supplierId !== (batch.supplierId || '');

            if (hasBatchChanges) {
                const batchUpdatePayload: any = {
                    mrp,
                    purchasePrice: cost,
                    expiryDate: getExpiryISO(expiry),
                    location,
                    receivedUnit,
                    unitsPerPack,
                };
                
                if (supplierId) {
                    batchUpdatePayload.supplierId = supplierId;
                }
                
                console.log('🔄 Updating batch with data:', {
                    batchId: selectedBatchId,
                    ...batchUpdatePayload
                });
                
                promises.push(inventoryApi.updateBatch(selectedBatchId, batchUpdatePayload));
            }

            // 3. Drug Property Updates
            const hasDrugChanges =
                medicineName !== (item.name || '') ||
                hsnCode !== (item.hsnCode || item.hsnCodeId || '') ||
                gst !== Number(item.gstRate) ||
                isDiscountInclusive !== (item.isDiscountInclusive !== false) ||
                manufacturer !== (item.manufacturer || '') ||
                schedule !== (item.schedule || '') ||
                requiresPrescription !== Boolean(item.requiresPrescription) ||
                lowStockThreshold !== Number(item.lowStockThreshold || item.lowStockThresholdBase || 0) ||
                description !== (item.description || '');

            // Check if unit configuration changed (this affects drug-level fields)
            const hasUnitConfigChanges = 
                receivedUnit !== (batch.receivedUnit || '') ||
                unitsPerPack !== Number(batch.unitsPerPack || batch.tabletsPerStrip || 1);

            // CRITICAL: Always update drug baseUnit/displayUnit if they're null (legacy data fix)
            const needsUnitConfigFix = !item.baseUnit || !item.displayUnit;

            if (hasDrugChanges || hasUnitConfigChanges || needsUnitConfigFix) {
                const drugUpdatePayload: any = {};
                
                if (medicineName !== (item.name || '')) drugUpdatePayload.name = medicineName;
                if (hsnCode !== (item.hsnCode || item.hsnCodeId || '')) drugUpdatePayload.hsnCode = hsnCode;
                if (gst !== Number(item.gstRate)) drugUpdatePayload.gstRate = gst;
                if (isDiscountInclusive !== (item.isDiscountInclusive !== false)) {
                    console.log('🔄 Discount Inclusive changed from', (item.isDiscountInclusive !== false), 'to', isDiscountInclusive);
                    drugUpdatePayload.isDiscountInclusive = isDiscountInclusive;
                }
                if (manufacturer !== (item.manufacturer || '')) drugUpdatePayload.manufacturer = manufacturer;
                if (schedule !== (item.schedule || '')) drugUpdatePayload.schedule = schedule;
                if (requiresPrescription !== Boolean(item.requiresPrescription)) {
                    console.log('🔄 Requires Prescription changed from', Boolean(item.requiresPrescription), 'to', requiresPrescription);
                    drugUpdatePayload.requiresPrescription = requiresPrescription;
                }
                if (lowStockThreshold !== Number(item.lowStockThreshold || item.lowStockThresholdBase || 0)) {
                    // Send the value even if 0 (to clear the threshold)
                    drugUpdatePayload.lowStockThreshold = lowStockThreshold;
                }
                if (description !== (item.description || '')) drugUpdatePayload.description = description;
                
                // Update drug's displayUnit and baseUnit if unit configuration changed OR if they're null
                if (hasUnitConfigChanges || needsUnitConfigFix) {
                    console.log('🔄 Unit configuration changed or missing, updating drug displayUnit and baseUnit');
                    drugUpdatePayload.displayUnit = receivedUnit;
                    // Derive baseUnit from displayUnit
                    const baseUnitMap: Record<string, string> = {
                        'Strip': 'Tablet',
                        'Box': 'Unit',
                        'BOX': 'Unit',
                        'Bottle': 'Bottle',
                        'Vial': 'Vial',
                        'Tube': 'Tube',
                        'Sachet': 'Sachet',
                        'Tablet': 'Tablet',
                        'Capsule': 'Capsule',
                        'Unit': 'Unit',
                        'Device': 'Unit'
                    };
                    drugUpdatePayload.baseUnit = baseUnitMap[receivedUnit] || 'Unit';
                }
                
                console.log('🔄 Updating drug with payload:', drugUpdatePayload);
                promises.push(inventoryApi.updateDrug(item.id, drugUpdatePayload));
            }

            if (promises.length === 0) {
                toast.error('No changes detected');
                setIsSubmitting(false);
                return;
            }

            await Promise.all(promises);

            toast.success('Inventory updated successfully');

            if (onSuccess) {
                onSuccess();
            }

            onClose();
        } catch (error: any) {
            console.error('Failed to update inventory:', error);
            toast.error(error.message || 'Failed to update inventory');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="flex flex-col h-full bg-white">
            {/* Header */}
            <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100 bg-gray-50/50">
                <button
                    onClick={onClose}
                    className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                    disabled={isSubmitting}
                >
                    <FiX size={18} />
                </button>
                <div>
                    <h3 className="text-lg font-bold text-gray-900">Advanced Adjustment</h3>
                    <p className="text-xs text-gray-500">{item.name}</p>
                </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
                <form id="adjust-stock-form" onSubmit={handleSubmit} className="space-y-6 pb-20">
                    {/* Batch Selection */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">Select Batch</label>
                        <select
                            value={selectedBatchId}
                            onChange={(e) => setSelectedBatchId(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 bg-white transition-all text-sm"
                            disabled={isSubmitting}
                        >
                            {item.batches.map((b: any) => (
                                <option key={b.id} value={b.id}>
                                    {b.batchNumber} • Qty: {formatStockQuantity(b)}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        {/* Quantity Adjustment */}
                        <div className="col-span-2">
                            <label className="block text-sm font-medium text-gray-700 mb-2 pr-2">
                                Stock Adjustment
                            </label>
                            <div className="flex items-center gap-3">
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setDelta(delta - 1)}
                                        className="px-4 py-2 bg-red-50 text-red-600 border border-red-200 rounded-lg hover:bg-red-100 font-bold text-lg transition-colors"
                                        disabled={isSubmitting}
                                    >
                                        −
                                    </button>
                                    <input
                                        type="number"
                                        value={delta || ''}
                                        onChange={(e) => setDelta(parseInt(e.target.value) || 0)}
                                        placeholder="0"
                                        className="w-24 px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-sm text-center font-semibold"
                                        disabled={isSubmitting}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setDelta(delta + 1)}
                                        className="px-4 py-2 bg-green-50 text-green-600 border border-green-200 rounded-lg hover:bg-green-100 font-bold text-lg transition-colors"
                                        disabled={isSubmitting}
                                    >
                                        +
                                    </button>
                                </div>
                                <div className="px-3 py-2 bg-gray-50 rounded-lg border border-gray-100 min-w-[120px]">
                                    <p className="text-[10px] text-gray-500 uppercase font-bold">New Qty</p>
                                    <p className={`text-sm font-bold ${resultingQty < 0 ? 'text-red-500' : 'text-teal-600'}`}>
                                        {resultingQty} {formatUnitName(displayUnit)}{resultingQty !== 1 ? 's' : ''}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Reason (Conditional) */}
                        <div className={`col-span-2 transition-all duration-300 ${delta !== 0 ? 'opacity-100 h-auto' : 'opacity-0 h-0 overflow-hidden'}`}>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Reason for Quantity Change *</label>
                            <select
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 bg-white transition-all text-sm"
                                disabled={isSubmitting}
                                required={delta !== 0}
                            >
                                <option value="">Select reason...</option>
                                <option value="count">Count correction</option>
                                <option value="damage">Damage</option>
                                <option value="expiry">Expiry write-off</option>
                                <option value="return">Return to supplier</option>
                                <option value="lost">Lost/Theft</option>
                            </select>
                        </div>
                    </div>

                    <hr className="border-gray-100" />

                    {/* Drug-Level Properties */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="col-span-2">
                            <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Drug Information</h4>
                        </div>

                        <div className="col-span-2">
                            <label className="block text-sm font-medium text-gray-700 mb-2">Medicine Name</label>
                            <input
                                type="text"
                                value={medicineName}
                                onChange={(e) => setMedicineName(e.target.value)}
                                placeholder="Enter medicine name"
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-sm"
                                disabled={isSubmitting}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">HSN Code</label>
                            <input
                                type="text"
                                value={hsnCode}
                                onChange={(e) => setHsnCode(e.target.value)}
                                placeholder="e.g., 3004"
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-sm"
                                disabled={isSubmitting}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">GST Rate (%)</label>
                            <select
                                value={gst}
                                onChange={(e) => setGst(parseFloat(e.target.value))}
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 bg-white transition-all text-sm"
                                disabled={isSubmitting}
                            >
                                <option value={0}>0% (Exempt)</option>
                                <option value={5}>5%</option>
                                <option value={12}>12%</option>
                                <option value={18}>18%</option>
                                <option value={28}>28%</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Discount Type</label>
                            <select
                                value={isDiscountInclusive ? 'inclusive' : 'exclusive'}
                                onChange={(e) => {
                                    const newValue = e.target.value === 'inclusive';
                                    console.log('🔄 Discount Type changed to:', e.target.value);
                                    setIsDiscountInclusive(newValue);
                                }}
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 bg-white transition-all text-sm"
                                disabled={isSubmitting}
                            >
                                <option value="inclusive">GST Inclusive</option>
                                <option value="exclusive">GST Exclusive</option>
                            </select>
                            <p className="text-xs text-gray-500 mt-1">
                                {isDiscountInclusive ? 'Discount includes GST' : 'Discount excludes GST'}
                            </p>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Manufacturer</label>
                            <input
                                type="text"
                                value={manufacturer}
                                onChange={(e) => setManufacturer(e.target.value)}
                                placeholder="e.g., Sun Pharma"
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-sm"
                                disabled={isSubmitting}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Schedule</label>
                            <select
                                value={schedule}
                                onChange={(e) => setSchedule(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 bg-white transition-all text-sm"
                                disabled={isSubmitting}
                            >
                                <option value="">Not Scheduled</option>
                                <option value="H">Schedule H</option>
                                <option value="H1">Schedule H1</option>
                                <option value="X">Schedule X</option>
                                <option value="G">Schedule G</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Low Stock Alert</label>
                            <input
                                type="text"
                                inputMode="numeric"
                                value={lowStockThreshold === 0 ? '' : lowStockThreshold}
                                onChange={(e) => {
                                    const val = e.target.value.replace(/\D/g, '');
                                    setLowStockThreshold(val === '' ? 0 : parseInt(val));
                                }}
                                placeholder="Minimum quantity (optional)"
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-sm"
                                disabled={isSubmitting}
                            />
                        </div>

                        <div className="col-span-2 flex items-center gap-2 pt-2">
                            <input
                                type="checkbox"
                                id="requiresPrescription"
                                checked={requiresPrescription}
                                onChange={(e) => {
                                    console.log('🔄 Requires Prescription changed to:', e.target.checked);
                                    setRequiresPrescription(e.target.checked);
                                }}
                                className="w-4 h-4 text-teal-600 border-gray-300 rounded focus:ring-teal-500"
                                disabled={isSubmitting}
                            />
                            <label htmlFor="requiresPrescription" className="text-sm font-medium text-gray-700 cursor-pointer">
                                Requires Prescription
                            </label>
                        </div>

                        <div className="col-span-2">
                            <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
                            <textarea
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Additional drug information..."
                                rows={2}
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-sm resize-none"
                                disabled={isSubmitting}
                            />
                        </div>
                    </div>

                    <hr className="border-gray-100" />

                    {/* Batch Properties */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="col-span-2">
                            <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Batch Properties</h4>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">MRP (₹)</label>
                            <input
                                type="number"
                                step="0.01"
                                value={mrp}
                                onChange={(e) => setMrp(parseFloat(e.target.value) || 0)}
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-sm"
                                disabled={isSubmitting}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Cost Price (₹)</label>
                            <input
                                type="number"
                                step="0.01"
                                value={cost}
                                onChange={(e) => setCost(parseFloat(e.target.value) || 0)}
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-sm"
                                disabled={isSubmitting}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Expiry Date (MM/YYYY)</label>
                            <input
                                type="text"
                                value={expiry}
                                onChange={(e) => setExpiry(e.target.value)}
                                placeholder="03/2030"
                                maxLength={7}
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-sm"
                                disabled={isSubmitting}
                            />
                            <p className="text-xs text-gray-500 mt-1">Format: MM/YYYY (e.g., 03/2030)</p>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Supplier</label>
                            <select
                                value={supplierId}
                                onChange={(e) => setSupplierId(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 bg-white transition-all text-sm"
                                disabled={isSubmitting}
                            >
                                <option value="">No supplier</option>
                                {suppliers.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="col-span-2">
                            <label className="block text-sm font-medium text-gray-700 mb-2">Location</label>
                            <input
                                type="text"
                                value={location}
                                onChange={(e) => setLocation(e.target.value)}
                                placeholder="e.g., Shelf A3, Rack 5"
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-sm"
                                disabled={isSubmitting}
                            />
                        </div>

                        <div className="col-span-2">
                            <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3 mt-2">Unit Configuration</h4>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Pack Unit</label>
                            <select
                                value={receivedUnit}
                                onChange={(e) => {
                                    console.log('🔄 Pack Unit changed to:', e.target.value);
                                    setReceivedUnit(e.target.value);
                                }}
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 bg-white transition-all text-sm"
                                disabled={isSubmitting}
                            >
                                <option value="Strip">Strip</option>
                                <option value="Box">Box</option>
                                <option value="BOX">BOX</option>
                                <option value="Bottle">Bottle</option>
                                <option value="Vial">Vial</option>
                                <option value="Tube">Tube</option>
                                <option value="Sachet">Sachet</option>
                                <option value="Tablet">Tablet</option>
                                <option value="Capsule">Capsule</option>
                                <option value="Unit">Unit/Piece</option>
                                <option value="Device">Device</option>
                                <option value="Inhaler">Inhaler</option>
                                <option value="Patch">Patch</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                {displayUnit}s per {receivedUnit}
                            </label>
                            <input
                                type="number"
                                min="1"
                                value={unitsPerPack}
                                onChange={(e) => {
                                    const val = parseInt(e.target.value) || 1;
                                    console.log('🔄 Units per pack changed to:', val);
                                    setUnitsPerPack(val);
                                }}
                                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-sm"
                                disabled={isSubmitting}
                            />
                            <p className="text-xs text-gray-500 mt-1">
                                How many {displayUnit.toLowerCase()}s are in one {receivedUnit.toLowerCase()}
                            </p>
                        </div>

                        {delta !== 0 && (
                            <div className="col-span-2">
                                <label className="block text-sm font-medium text-gray-700 mb-2">Additional Notes</label>
                                <textarea
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    placeholder="Add any additional details about this adjustment..."
                                    rows={2}
                                    className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all text-sm resize-none"
                                    disabled={isSubmitting}
                                />
                            </div>
                        )}
                    </div>

                    {delta < 0 && (
                        <div className="p-3 bg-amber-50 border border-amber-100 rounded-lg flex items-start gap-2">
                            <FiAlertCircle className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                            <p className="text-xs text-amber-800 font-medium">
                                Audit Required: Quantity reductions will be logged as {reason || 'adjustment'}.
                            </p>
                        </div>
                    )}
                </form>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-6 py-4 bg-white border-t border-gray-100 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
                <button
                    onClick={onClose}
                    className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg font-medium transition-colors text-sm"
                    disabled={isSubmitting}
                >
                    Cancel
                </button>
                <button
                    type="submit"
                    form="adjust-stock-form"
                    disabled={isSubmitting}
                    className="px-6 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 font-medium shadow-sm text-sm"
                >
                    {isSubmitting ? (
                        <>
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                            Saving Changes...
                        </>
                    ) : (
                        <>
                            <FiCheck size={18} />
                            Save All Changes
                        </>
                    )}
                </button>
            </div>
        </div>
    );
}
