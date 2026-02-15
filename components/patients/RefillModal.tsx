import React, { useState, useEffect } from "react";
import { FiX, FiPackage, FiCheck, FiInfo, FiAlertCircle, FiChevronRight, FiRefreshCw } from "react-icons/fi";
import { patientsApi } from "@/lib/api/patients";
import { inventoryApi } from "@/lib/api/inventory";
import { useAuthStore } from "@/lib/store/auth-store";
import { toast } from "react-hot-toast";

interface RefillModalProps {
  patient?: any;
  refillRecord?: any; // The full adherence record
  onClose: (refreshed?: boolean) => void;
}

export default function RefillModal({ patient: initialPatient, refillRecord, onClose }: RefillModalProps) {
  const { primaryStore, user } = useAuthStore();

  // Use either provided patient or the one from the refill record
  const patient = refillRecord?.patient || initialPatient;
  const prescription = refillRecord?.prescription || initialPatient?.latestPrescription;


  const [items, setItems] = useState<any[]>([]);
  const [batches, setBatches] = useState<Record<string, any[]>>({});
  const [selectedBatches, setSelectedBatches] = useState<Record<string, string>>({});
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      if (!prescription?.prescriptionItems) {
        setIsLoading(false);
        return;
      }

      const rxItems = prescription.prescriptionItems;
      setItems(rxItems);

      // Fetch batches for all drugs in the prescription
      const batchPromises = rxItems.map(async (item: any) => {
        try {
          const response = await inventoryApi.getBatches({ drugId: item.drugId, minQuantity: 1 });
          return { drugId: item.drugId, batches: (response as any).data || [] };
        } catch (err) {
          console.error(`Failed to fetch batches for ${item.drugId}`, err);
          return { drugId: item.drugId, batches: [] };
        }
      });

      const results = await Promise.all(batchPromises);
      const batchMap: Record<string, any[]> = {};
      const initialSelected: Record<string, string> = {};
      const initialQtys: Record<string, number> = {};

      results.forEach((res) => {
        batchMap[res.drugId] = res.batches;
        if (res.batches.length > 0) {
          // Auto-select nearest expiry batch
          const sorted = [...res.batches].sort((a, b) =>
            new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime()
          );
          initialSelected[res.drugId] = sorted[0].id;
        }
      });

      // Initialize quantities from prescription
      rxItems.forEach((item: any) => {
        initialQtys[item.drugId] = item.quantityPrescribed || 0;
      });

      setBatches(batchMap);
      setSelectedBatches(initialSelected);
      setQuantities(initialQtys);
      setIsLoading(false);
    };

    if (prescription) {
      init();
    }
  }, [prescription]);

  const calculateTotals = () => {
    let subtotal = 0;
    let tax = 0;

    items.forEach(item => {
      const batchId = selectedBatches[item.drugId];
      const qty = quantities[item.drugId] || 0;
      const batch = batches[item.drugId]?.find(b => b.id === batchId);

      if (batch) {
        const lineSubtotal = (parseFloat(batch.mrp) || 0) * qty;
        const lineTax = (lineSubtotal * (parseFloat(item.drug?.gstRate) || 0)) / 100;
        subtotal += lineSubtotal;
        tax += lineTax;
      }
    });

    return { subtotal, tax, total: subtotal + tax };
  };

  const handleProcess = async () => {
    // Validation
    const dispenseItems = items.map(item => ({
      drugId: item.drugId,
      batchId: selectedBatches[item.drugId],
      quantity: quantities[item.drugId]
    })).filter(i => i.batchId && i.quantity > 0);

    if (dispenseItems.length === 0) {
      toast.error("Please select at least one item with a valid batch");
      return;
    }

    setIsSubmitting(true);
    try {
      await patientsApi.processRefill(patient.id, {
        storeId: primaryStore?.id as string,
        prescriptionId: prescription?.id,
        adherenceId: refillRecord?.id,
        items: dispenseItems,
        paymentMethod,
        soldBy: `${user?.firstName} ${user?.lastName}`.trim() || user?.email
      });

      toast.success("Refill processed successfully! Sale created.");
      onClose(true);
    } catch (error: any) {
      console.error("Refill processing failed:", error);
      toast.error(error.message || "Failed to process refill");
    } finally {
      setIsSubmitting(false);
    }
  };

  const { subtotal, tax, total } = calculateTotals();

  if (isLoading) {
    return (
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-2xl p-8 flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-[#0ea5a3] border-t-transparent rounded-full animate-spin"></div>
          <p className="text-gray-600 font-medium font-outfit">Preparing Refill Profile...</p>
        </div>
      </div>
    );
  }

  if (!prescription) {
    return (
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 font-outfit">
        <div className="bg-white rounded-2xl p-8 flex flex-col items-center gap-6 max-w-sm text-center">
          <div className="w-16 h-16 bg-amber-50 rounded-2xl flex items-center justify-center mx-auto">
            <FiAlertCircle className="text-amber-500" size={32} />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">No Active Profile Found</h3>
            <p className="text-slate-500 text-sm mt-2">
              We couldn't find an active prescription to refill for {patient?.firstName || 'this patient'}. Please create a prescription first.
            </p>
          </div>
          <button
            onClick={() => onClose()}
            className="w-full py-3 bg-slate-900 text-white rounded-xl font-bold hover:bg-slate-800 transition-colors"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 font-outfit">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in duration-200">
        {/* Header */}
        <div className="bg-[#0f172a] p-6 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <FiPackage className="text-[#2dd46c]" /> Process Medicine Refill
            </h2>
            <p className="text-slate-400 text-sm mt-1">Patient: {patient.firstName} {patient.lastName} • Presc: {prescription?.prescriptionNumber || 'N/A'}</p>
          </div>
          <button onClick={() => onClose()} className="p-2 hover:bg-white/10 rounded-full text-white transition-colors">
            <FiX size={24} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Items Table */}
          <div className="space-y-4">
            <h3 className="font-semibold text-slate-800 flex items-center gap-2">
              <FiInfo className="text-[#0ea5a3]" /> Select Batches & Quantities
            </h3>
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-slate-600">Medicine</th>
                    <th className="px-4 py-3 font-semibold text-slate-600">Batch (Exp.)</th>
                    <th className="px-4 py-3 font-semibold text-slate-600">Stock</th>
                    <th className="px-4 py-3 font-semibold text-slate-600 w-24">Qty</th>
                    <th className="px-4 py-3 font-semibold text-slate-600 text-right">MRP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => {
                    const drugBatches = batches[item.drugId] || [];
                    const selectedBatch = drugBatches.find(b => b.id === selectedBatches[item.drugId]);

                    return (
                      <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-4">
                          <p className="font-medium text-slate-900">{item.drug?.name || item.drugName || 'Unknown Name'}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{item.sig || 'As directed'}</p>
                        </td>
                        <td className="px-4 py-4">
                          <select
                            value={selectedBatches[item.drugId] || ""}
                            onChange={(e) => setSelectedBatches(v => ({ ...v, [item.drugId]: e.target.value }))}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white focus:ring-1 focus:ring-[#0ea5a3] outline-none"
                          >
                            <option value="">Select Batch</option>
                            {drugBatches.map(b => (
                              <option key={b.id} value={b.id}>
                                {b.batchNumber} ({new Date(b.expiryDate).toLocaleDateString(undefined, { month: 'short', year: '2-digit' })})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-4">
                          {selectedBatch ? (
                            <span className={`px-2 py-1 rounded-full text-[10px] font-bold ${selectedBatch.baseUnitQuantity < 10 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                              }`}>
                              {Math.floor(selectedBatch.baseUnitQuantity)} units
                            </span>
                          ) : '-'}
                        </td>
                        <td className="px-4 py-4">
                          <input
                            type="number"
                            value={quantities[item.drugId] || 0}
                            onChange={(e) => setQuantities(v => ({ ...v, [item.drugId]: parseInt(e.target.value) }))}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-sm text-center focus:ring-1 focus:ring-[#0ea5a3] outline-none"
                          />
                        </td>
                        <td className="px-4 py-4 text-right font-medium text-slate-700">
                          ₹{selectedBatch ? (parseFloat(selectedBatch.mrp) * (quantities[item.drugId] || 0)).toFixed(2) : '0.00'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Summary & Payment */}
          <div className="grid md:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
            <div className="space-y-4">
              <h3 className="font-semibold text-slate-800">Payment Mode</h3>
              <div className="flex flex-wrap gap-2">
                {["CASH", "UPI", "CARD", "CREDIT"].map((mode) => (
                  <button
                    key={mode}
                    onClick={() => setPaymentMethod(mode)}
                    className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${paymentMethod === mode
                      ? "bg-[#0ea5a3] text-white shadow-lg shadow-teal-100"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <div className="bg-amber-50 rounded-xl p-4 flex gap-3 border border-amber-100">
                <FiAlertCircle className="text-amber-500 shrink-0 mt-0.5" size={18} />
                <p className="text-xs text-amber-700 leading-relaxed">
                  Processing this refill will automatically deduct stock from selected batches and generate a new invoice. A follow-up refill will be scheduled for completion.
                </p>
              </div>
            </div>
            <div className="bg-slate-50 rounded-2xl p-6 space-y-3">
              <div className="flex justify-between text-slate-600 text-sm">
                <span>Subtotal</span>
                <span>₹{subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600 text-sm">
                <span>Tax (GST)</span>
                <span>₹{tax.toFixed(2)}</span>
              </div>
              <div className="h-px bg-slate-200 my-2"></div>
              <div className="flex justify-between text-slate-900 font-bold text-lg">
                <span>Total Amount</span>
                <span className="text-[#0ea5a3]">₹{total.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            onClick={() => onClose()}
            className="px-6 py-2.5 text-slate-600 font-medium hover:text-slate-900"
          >
            Cancel
          </button>
          <button
            onClick={handleProcess}
            disabled={isSubmitting || total === 0}
            className={`px-10 py-2.5 rounded-xl text-white font-bold flex items-center gap-2 transition-all ${isSubmitting || total === 0 ? "bg-slate-300 cursor-not-allowed" : "bg-[#0f172a] hover:bg-slate-800 shadow-xl"
              }`}
          >
            {isSubmitting ? (
              <FiRefreshCw className="animate-spin" />
            ) : (
              <>Confirm & Process <FiChevronRight /></>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
