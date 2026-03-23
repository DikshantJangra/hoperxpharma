import React, { useState } from 'react';
import { HiOutlineXMark } from 'react-icons/hi2';
import { toast } from "sonner";
import { useKeyboardNavigation } from '@/hooks/useKeyboardNavigation';
import { apiClient } from '@/lib/api/client';

interface AddCustomItemModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAdd: (item: any) => void;
    initialName?: string;
}

// Map pack unit types to their base unit (dispensable unit)
const PACK_UNIT_TO_BASE_UNIT: Record<string, string> = {
    'Strip': 'tablet',
    'Bottle': 'ml',
    'Box': 'unit',
    'Tube': 'gm',
    'Vial': 'ml',
    'Ampoule': 'ml',
    'Piece': 'unit',
    ' Sachet': 'unit',
    'Jar': 'gm',
    'Pack': 'unit'
};

// Map pack unit types to form for better categorization
const PACK_UNIT_TO_FORM: Record<string, string> = {
    'Strip': 'tablet',
    'Bottle': 'syrup',
    'Box': 'tablet',
    'Tube': 'cream',
    'Vial': 'injection',
    'Ampoule': 'injection',
    'Piece': 'device',
    'Sachet': 'powder',
    'Jar': 'cream',
    'Pack': 'tablet'
};

export default function AddCustomItemModal({ isOpen, onClose, onAdd, initialName = '' }: AddCustomItemModalProps) {
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formData, setFormData] = useState({
        name: initialName,
        manufacturer: '',
        packSize: 10,
        packUnit: 'Strip',
        price: 0,
        gstPercent: 5,
        hsn: ''
    });

    // Enable enhanced keyboard navigation
    const { handleKeyDown } = useKeyboardNavigation();

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);

        try {
            // Determine baseUnit based on selected pack unit
            const baseUnit = PACK_UNIT_TO_BASE_UNIT[formData.packUnit] || 'unit';
            const form = PACK_UNIT_TO_FORM[formData.packUnit] || 'tablet';

            const result = await apiClient.post('/drugs', {
                name: formData.name,
                manufacturer: formData.manufacturer || 'Custom',
                defaultUnit: formData.packUnit,
                // FIX BUG #1: Send baseUnit and form so backend knows the dispensable unit
                baseUnit: baseUnit,
                displayUnit: formData.packUnit,
                form: form,
                gstRate: Number(formData.gstPercent),
                hsnCode: formData.hsn,
                requiresPrescription: false, // Default for custom items
                description: 'Custom item added via PO',
                // Also add basic unit configuration for conversion
                unitConfigurations: [
                    {
                        parentUnit: formData.packUnit,
                        childUnit: baseUnit,
                        conversion: formData.packSize,
                        isDefault: true
                    }
                ]
            });

            // result is the body directly now
            const newDrug = result.data || result;

            // FIX BUG #1: Add to PO with proper unit conversion info
            onAdd({
                id: newDrug.id,
                name: newDrug.name,
                packSize: Number(formData.packSize),
                packUnit: newDrug.displayUnit || newDrug.defaultUnit || formData.packUnit,
                unit: (newDrug.baseUnit || PACK_UNIT_TO_BASE_UNIT[formData.packUnit] || 'unit').toLowerCase(),
                price: Number(formData.price),
                gstPercent: newDrug.gstRate !== undefined && newDrug.gstRate !== null ? Number(newDrug.gstRate) : Number(formData.gstPercent),
                currentStock: 0,
                isCustom: false,
                // Include conversion factor for margin calculations
                conversionFactor: Number(formData.packSize)
            });

            toast.success('Product added to catalog and PO');
            onClose();
            setFormData({
                name: '',
                manufacturer: '',
                packSize: 10,
                packUnit: 'Strip',
                price: 0,
                gstPercent: 5,
                hsn: ''
            });
        } catch (error: any) {
            console.error('Failed to add custom item:', error);
            toast.error(error.message || 'Failed to add item');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
            <div
                className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 overflow-hidden animate-in fade-in zoom-in-95 duration-200"
                onKeyDown={handleKeyDown}
                data-focus-trap="true"
            >
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                    <h3 className="text-lg font-semibold text-gray-900">Add Custom Item</h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
                        <HiOutlineXMark size={24} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Item Name</label>
                        <input
                            type="text"
                            required
                            value={formData.name}
                            onChange={e => setFormData({ ...formData, name: e.target.value })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            placeholder="e.g. Custom Medicine 500mg"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Manufacturer (Optional)</label>
                        <input
                            type="text"
                            value={formData.manufacturer}
                            onChange={e => setFormData({ ...formData, manufacturer: e.target.value })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            placeholder="e.g. Pharma Co."
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Pack Size</label>
                            <input
                                type="number"
                                required
                                min="1"
                                value={formData.packSize}
                                onChange={e => setFormData({ ...formData, packSize: Number(e.target.value) })}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Pack Unit</label>
                            <select
                                value={formData.packUnit}
                                onChange={e => setFormData({ ...formData, packUnit: e.target.value })}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            >
                                <option value="Strip">Strip</option>
                                <option value="Bottle">Bottle</option>
                                <option value="Box">Box</option>
                                <option value="Tube">Tube</option>
                                <option value="Vial">Vial</option>
                                <option value="Ampoule">Ampoule</option>
                                <option value="Piece">Piece</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Price (₹)</label>
                            <input
                                type="number"
                                required
                                min="0"
                                step="0.01"
                                value={formData.price}
                                onChange={e => setFormData({ ...formData, price: Number(e.target.value) })}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">GST %</label>
                            <select
                                value={formData.gstPercent}
                                onChange={e => setFormData({ ...formData, gstPercent: Number(e.target.value) })}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            >
                                <option value="0">0%</option>
                                <option value="5">5%</option>
                                <option value="12">12%</option>
                                <option value="18">18%</option>
                                <option value="28">28%</option>
                            </select>
                        </div>
                    </div>

                    <div className="pt-4 flex gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={isSubmitting}
                            className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="flex-1 px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                            {isSubmitting ? 'Adding...' : 'Add Item'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
