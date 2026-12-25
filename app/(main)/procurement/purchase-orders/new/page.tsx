'use client';

import { useState, useEffect } from 'react';
import { FiPlus, FiTrash2, FiSave, FiX, FiCheck } from 'react-icons/fi';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useAuthStore } from '@/lib/store/auth-store';
import MedicineSearchInput from '@/components/ui/MedicineSearchInput';

export default function NewPurchaseOrderPage() {
    const router = useRouter();
    const { primaryStore } = useAuthStore();
    const [suppliers, setSuppliers] = useState<any[]>([]);
    const [drugs, setDrugs] = useState<any[]>([]);
    const [isLoadingSuppliers, setIsLoadingSuppliers] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [formData, setFormData] = useState({
        supplierId: '',
        expectedDeliveryDate: '',
        notes: '',
        deliveryAddress: '',
    });

    const [items, setItems] = useState<any[]>([
        {
            id: Math.random().toString(36).substr(2, 9),
            drugId: '',
            customName: '',
            isCustom: false,
            quantity: 1,
            unitPrice: 0,
            gstRate: 12,
            discount: 0,
            packUnit: 'strip',
            packSize: 10
        }
    ]);

    // Auto-fill delivery address with store address
    useEffect(() => {
        if (primaryStore) {
            const address = [
                primaryStore.addressLine1,
                primaryStore.addressLine2,
                primaryStore.city,
                primaryStore.state,
                primaryStore.pinCode
            ].filter(Boolean).join(', ');

            setFormData(prev => ({ ...prev, deliveryAddress: address }));
        }
    }, [primaryStore]);

    useEffect(() => {
        const fetchData = async () => {
            setIsLoadingSuppliers(true);
            try {
                const [{ supplierApi }, { inventoryApi }] = await Promise.all([
                    import('@/lib/api/supplier'),
                    import('@/lib/api/inventory'),
                ]);

                const [suppliersResponse, drugsResponse] = await Promise.all([
                    supplierApi.getSuppliers({ limit: 100 }),
                    inventoryApi.getDrugs({ limit: 500 }),
                ]);

                const supplierList = Array.isArray(suppliersResponse)
                    ? suppliersResponse
                    : (suppliersResponse?.data || []);
                setSuppliers(supplierList);

                const drugList = Array.isArray(drugsResponse)
                    ? drugsResponse
                    : (drugsResponse?.data || []);
                setDrugs(drugList);
            } catch (error) {
                console.error('Failed to fetch data:', error);
            } finally {
                setIsLoadingSuppliers(false);
            }
        };

        fetchData();
    }, []);

    const addItem = () => {
        setItems([...items, {
            id: Math.random().toString(36).substr(2, 9),
            drugId: '',
            customName: '',
            isCustom: false,
            quantity: 1,
            unitPrice: 0,
            gstRate: 12,
            discount: 0,
            packUnit: 'strip',
            packSize: 10
        }]);
    };

    const removeItem = (index: number) => {
        setItems(items.filter((_, i) => i !== index));
    };

    const handleSelectMedicine = (index: number, medicine: any) => {
        const newItems = [...items];
        newItems[index] = {
            ...newItems[index],
            drugId: medicine.id,
            isCustom: false,
            customName: medicine.name,
            gstRate: medicine.defaultGstRate || medicine.gstRate || 12,
            packUnit: (medicine.form === 'Tablet' || medicine.form === 'Capsule' ? 'strip' : 'bottle'),
            packSize: parseInt(medicine.packSize) || 10
        };
        setItems(newItems);
    };

    const handleAddCustom = (index: number, name: string) => {
        const newItems = [...items];
        newItems[index] = {
            ...newItems[index],
            drugId: `custom_${Date.now()}`,
            isCustom: true,
            customName: name,
        };
        setItems(newItems);
    };

    const updateItem = (index: number, field: string, value: any) => {
        const newItems = [...items];
        newItems[index] = { ...newItems[index], [field]: value };
        setItems(newItems);
    };

    const calculateItemTotal = (item: any) => {
        const subtotal = item.quantity * item.unitPrice;
        const discountAmount = (subtotal * (item.discount || 0)) / 100;
        const taxableAmount = subtotal - discountAmount;
        const gstAmount = (taxableAmount * item.gstRate) / 100;
        return taxableAmount + gstAmount;
    };

    const calculateTotals = () => {
        let subtotal = 0;
        let discountAmount = 0;
        let taxAmount = 0;

        items.forEach(item => {
            const itemSubtotal = item.quantity * item.unitPrice;
            const itemDiscount = (itemSubtotal * (item.discount || 0)) / 100;
            const taxableAmount = itemSubtotal - itemDiscount;
            const itemTax = (taxableAmount * item.gstRate) / 100;

            subtotal += itemSubtotal;
            discountAmount += itemDiscount;
            taxAmount += itemTax;
        });

        return {
            subtotal,
            discountAmount,
            taxAmount,
            total: subtotal - discountAmount + taxAmount,
        };
    };

    const totals = calculateTotals();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!formData.supplierId) {
            toast.error('Please select a supplier');
            return;
        }

        if (items.length === 0 || items.some(item => !item.drugId || item.quantity <= 0)) {
            toast.error('Please add at least one valid item');
            return;
        }

        // Validate custom items have names
        if (items.some(item => item.isCustom && !item.customName.trim())) {
            toast.error('Please enter a name for all custom items');
            return;
        }

        setIsSubmitting(true);
        try {
            const { purchaseOrderApi } = await import('@/lib/api/purchaseOrders');

            const poData = {
                supplierId: formData.supplierId,
                expectedDeliveryDate: formData.expectedDeliveryDate || undefined,
                notes: formData.notes || undefined,
                subtotal: totals.subtotal,
                taxAmount: totals.taxAmount,
                total: totals.total,
                items: items.map(item => ({
                    drugId: item.drugId,
                    quantity: Number(item.quantity),
                    unitPrice: Number(item.unitPrice),
                    discountPercent: Number(item.discount || 0),
                    gstPercent: Number(item.gstRate),
                    packUnit: item.packUnit || 'strip',
                    packSize: Number(item.packSize || 1),
                    description: item.customName || undefined,
                    totalAmount: calculateItemTotal(item),
                })),
            };

            const response = await purchaseOrderApi.createPO(poData);
            const createdPO = response?.data || response;

            if (createdPO?.id || response?.success) {
                toast.success('Purchase order created successfully!');
                router.push('/procurement/purchase-orders');
            } else {
                toast.error('Failed to create purchase order: ' + (response?.message || 'Unknown error'));
            }
        } catch (error: any) {
            console.error('Failed to create PO:', error);
            const errorMessage = error?.response?.data?.message || error?.message || 'Please try again';
            toast.error(`Failed to create purchase order: ${errorMessage}`);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="h-full flex flex-col bg-[#f8fafc]">
            {/* Header */}
            <div className="bg-white border-b border-[#e2e8f0] p-4">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-[#0f172a]">New Purchase Order</h1>
                        <p className="text-sm text-[#64748b]">Procurement › Purchase Orders › New</p>
                    </div>
                    <button
                        onClick={() => router.back()}
                        className="px-3 py-2 border border-[#cbd5e1] rounded-lg hover:bg-[#f8fafc] flex items-center gap-2 text-sm"
                    >
                        <FiX className="w-4 h-4" />
                        Cancel
                    </button>
                </div>
            </div>

            {/* Form */}
            <div className="flex-1 overflow-y-auto p-6">
                <form onSubmit={handleSubmit} className="max-w-7xl mx-auto space-y-6 pb-12">
                    {/* Basic Info */}
                    <div className="bg-white rounded-lg border border-[#e2e8f0] p-6 shadow-sm">
                        <h2 className="text-lg font-semibold text-[#0f172a] mb-4 flex items-center gap-2">
                            Header Information
                        </h2>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-[#64748b] mb-2">
                                    Supplier <span className="text-red-500">*</span>
                                </label>
                                <select
                                    value={formData.supplierId}
                                    onChange={(e) => setFormData({ ...formData, supplierId: e.target.value })}
                                    className="w-full px-3 py-2 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0ea5a3] bg-white transition-all"
                                    required
                                    disabled={isLoadingSuppliers}
                                >
                                    <option value="">Select supplier...</option>
                                    {suppliers.map(supplier => (
                                        <option key={supplier.id} value={supplier.id}>
                                            {supplier.name} - {supplier.city}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-[#64748b] mb-2">
                                    Expected Delivery Date
                                </label>
                                <input
                                    type="date"
                                    value={formData.expectedDeliveryDate}
                                    onChange={(e) => setFormData({ ...formData, expectedDeliveryDate: e.target.value })}
                                    className="w-full px-3 py-2 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0ea5a3] bg-white"
                                />
                            </div>
                        </div>
                        <div className="mt-4">
                            <label className="block text-sm font-medium text-[#64748b] mb-2">Notes</label>
                            <textarea
                                value={formData.notes}
                                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                                rows={2}
                                className="w-full px-3 py-2 border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0ea5a3] bg-white"
                                placeholder="Add any notes or special instructions..."
                            />
                        </div>
                        <div className="mt-4">
                            <label className="block text-sm font-medium text-[#64748b] mb-2">
                                Delivery Address <span className="text-xs text-emerald-600">(Fixed - Store Address)</span>
                            </label>
                            <div className="w-full px-3 py-2 border border-[#e2e8f0] rounded-lg bg-gray-50 text-sm text-gray-700 min-h-[40px] flex items-center">
                                {formData.deliveryAddress || 'Loading store address...'}
                            </div>
                        </div>
                    </div>

                    {/* Items */}
                    <div className="bg-white rounded-lg border border-[#e2e8f0] p-6 shadow-sm">
                        <div className="flex items-center justify-between mb-6">
                            <div>
                                <h2 className="text-lg font-semibold text-[#0f172a]">Order Items</h2>
                                <p className="text-xs text-[#64748b]">Select existing medicines or add custom ones</p>
                            </div>
                            <button
                                type="button"
                                onClick={addItem}
                                className="px-4 py-2 bg-[#0ea5a3] text-white rounded-lg hover:bg-[#0d9391] flex items-center gap-2 text-sm font-medium transition-colors shadow-sm"
                            >
                                <FiPlus className="w-4 h-4" />
                                Add Item
                            </button>
                        </div>

                        <div className="space-y-4">
                            {items.map((item, index) => (
                                <div key={item.id} className="group relative border border-[#e2e8f0] rounded-xl overflow-hidden transition-all hover:border-[#0ea5a3]/50">
                                    <div className="bg-[#f8fafc] border-b border-[#e2e8f0] px-4 py-2 flex items-center justify-between">
                                        <span className="text-xs font-bold text-[#64748b] uppercase tracking-wider">Item #{index + 1}</span>
                                        <button
                                            type="button"
                                            onClick={() => removeItem(index)}
                                            className="p-1 px-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                                            disabled={items.length === 1}
                                        >
                                            <FiTrash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                    <div className="p-4 grid grid-cols-12 gap-4 bg-white">
                                        <div className="col-span-12 md:col-span-4 lg:col-span-3">
                                            <label className="block text-xs font-medium text-[#64748b] mb-1.5 uppercase tracking-tighter">Medicine Search</label>
                                            <MedicineSearchInput
                                                value={item.customName}
                                                onSelect={(medicine) => handleSelectMedicine(index, medicine)}
                                                onAddCustom={(name) => handleAddCustom(index, name)}
                                                placeholder="Search catalog or add custom..."
                                            />
                                            {item.isCustom && (
                                                <div className="mt-2 py-1 px-2 bg-emerald-50 border border-emerald-100 rounded text-[10px] text-emerald-700 font-medium flex items-center gap-1">
                                                    <FiCheck className="w-3 h-3" />
                                                    Added as custom medicine
                                                </div>
                                            )}
                                        </div>

                                        <div className="col-span-4 md:col-span-2 lg:col-span-1">
                                            <label className="block text-xs font-medium text-[#64748b] mb-1.5 uppercase tracking-tighter">Quantity</label>
                                            <input
                                                type="number"
                                                value={item.quantity}
                                                onChange={(e) => updateItem(index, 'quantity', e.target.value)}
                                                min="1"
                                                className="w-full px-3 py-2 text-sm border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0ea5a3] transition-all"
                                                required
                                            />
                                            <p className="text-[10px] text-gray-400 mt-1">Total {item.packUnit}s</p>
                                        </div>

                                        <div className="col-span-4 md:col-span-3 lg:col-span-1.5">
                                            <label className="block text-xs font-medium text-emerald-600 mb-1.5 uppercase tracking-tighter">Unit Type</label>
                                            <select
                                                value={item.packUnit || 'strip'}
                                                onChange={(e) => updateItem(index, 'packUnit', e.target.value)}
                                                className="w-full px-3 py-2 text-sm border border-emerald-100 bg-emerald-50/50 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-300 transition-all font-medium text-emerald-700"
                                            >
                                                <option value="strip">Strip</option>
                                                <option value="box">Box</option>
                                                <option value="bottle">Bottle</option>
                                                <option value="tube">Tube</option>
                                                <option value="vial">Vial</option>
                                                <option value="unit">Unit/Tab</option>
                                            </select>
                                        </div>

                                        <div className="col-span-4 md:col-span-3 lg:col-span-1.5">
                                            <label className="block text-xs font-medium text-emerald-600 mb-1.5 uppercase tracking-tighter">Strip Size</label>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="number"
                                                    value={item.packSize || 1}
                                                    onChange={(e) => updateItem(index, 'packSize', e.target.value)}
                                                    min="1"
                                                    className="w-full px-3 py-2 text-sm border border-emerald-100 bg-emerald-50/50 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-300 transition-all font-medium text-emerald-700"
                                                />
                                            </div>
                                            <p className="text-[10px] text-emerald-600/60 mt-1">Units per {item.packUnit}</p>
                                        </div>

                                        <div className="col-span-6 md:col-span-3 lg:col-span-1.5">
                                            <label className="block text-xs font-medium text-[#64748b] mb-1.5 uppercase tracking-tighter">Rate (per {item.packUnit})</label>
                                            <div className="relative">
                                                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-xs">₹</span>
                                                <input
                                                    type="number"
                                                    value={item.unitPrice}
                                                    onChange={(e) => updateItem(index, 'unitPrice', e.target.value)}
                                                    min="0"
                                                    step="0.01"
                                                    className="w-full pl-6 pr-3 py-2 text-sm border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0ea5a3] transition-all font-medium"
                                                    required
                                                />
                                            </div>
                                        </div>

                                        <div className="col-span-6 md:col-span-3 lg:col-span-1">
                                            <label className="block text-xs font-medium text-[#64748b] mb-1.5 uppercase tracking-tighter">GST %</label>
                                            <select
                                                value={item.gstRate}
                                                onChange={(e) => updateItem(index, 'gstRate', Number(e.target.value))}
                                                className="w-full px-3 py-2 text-sm border border-[#cbd5e1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0ea5a3] transition-all bg-white"
                                                required
                                            >
                                                <option value={0}>0%</option>
                                                <option value={5}>5%</option>
                                                <option value={12}>12%</option>
                                                <option value={18}>18%</option>
                                                <option value={28}>28%</option>
                                            </select>
                                        </div>

                                        <div className="col-span-12 lg:col-span-1.5 flex flex-col justify-end">
                                            <label className="block text-xs font-medium text-[#64748b] mb-1.5 uppercase tracking-tighter">Item Total</label>
                                            <div className="px-3 py-2 text-sm font-bold text-[#0ea5a3] bg-[#0ea5a3]/5 border border-[#0ea5a3]/20 rounded-lg text-right">
                                                ₹{calculateItemTotal(item).toFixed(2)}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Summary & Actions */}
                    <div className="flex flex-col md:flex-row gap-6 items-start">
                        <div className="flex-1 bg-white rounded-lg border border-[#e2e8f0] p-6 shadow-sm">
                            <h2 className="text-lg font-semibold text-[#0f172a] mb-4">Pricing Breakdown</h2>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                <div className="bg-[#f8fafc] p-3 rounded-lg border border-[#e2e8f0]">
                                    <p className="text-[10px] text-[#64748b] uppercase font-bold mb-1">Subtotal</p>
                                    <p className="text-lg font-bold text-[#0f172a]">₹{totals.subtotal.toFixed(2)}</p>
                                </div>
                                <div className="bg-[#f8fafc] p-3 rounded-lg border border-[#e2e8f0]">
                                    <p className="text-[10px] text-[#64748b] uppercase font-bold mb-1">Discount</p>
                                    <p className="text-lg font-bold text-red-600">-₹{totals.discountAmount.toFixed(2)}</p>
                                </div>
                                <div className="bg-[#f8fafc] p-3 rounded-lg border border-[#e2e8f0]">
                                    <p className="text-[10px] text-[#64748b] uppercase font-bold mb-1">GST Amount</p>
                                    <p className="text-lg font-bold text-[#0f172a]">₹{totals.taxAmount.toFixed(2)}</p>
                                </div>
                                <div className="bg-[#0ea5a3]/10 p-3 rounded-lg border border-[#0ea5a3]/20">
                                    <p className="text-[10px] text-[#0ea5a3] uppercase font-bold mb-1">Grand Total</p>
                                    <p className="text-2xl font-black text-[#0ea5a3]">₹{totals.total.toFixed(2)}</p>
                                </div>
                            </div>
                        </div>

                        <div className="w-full md:w-auto flex flex-row md:flex-col gap-3">
                            <button
                                type="button"
                                onClick={() => router.back()}
                                className="flex-1 md:w-48 px-4 py-3 border border-[#cbd5e1] rounded-xl hover:bg-[#f1f5f9] transition-colors font-medium text-gray-600"
                                disabled={isSubmitting}
                            >
                                Discard PO
                            </button>
                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className="flex-[2] md:w-48 px-4 py-3 bg-[#0ea5a3] text-white rounded-xl hover:bg-[#0d9391] flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-[#0ea5a3]/20 font-bold"
                            >
                                {isSubmitting ? (
                                    <>
                                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                        Processing...
                                    </>
                                ) : (
                                    <>
                                        <FiCheck className="w-5 h-5" />
                                        Send Order
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}
