import React, { useState } from 'react';
import { apiClient } from '@/lib/api/client';
import { PurchaseOrder } from '@/types/po';
import { HiOutlineDocumentText, HiOutlinePrinter, HiOutlinePaperAirplane, HiOutlineChatBubbleLeftRight } from 'react-icons/hi2';
import { toast } from "sonner";
import POPrintView from './POPrintView';

interface POSummaryProps {
  po: PurchaseOrder;
}

export default function POSummary({ po }: POSummaryProps) {
  const [showPrintView, setShowPrintView] = useState(false);

  const formatCurrency = (amount: number | string) => `₹${Number(amount || 0).toFixed(2)}`;

  const needsApproval = po.total > (po.approvalThreshold || 50000);

  const handlePreviewPdf = async () => {
    try {
      // Use poId or fallback to casting for 'id' if it exists at runtime
      const poId = po.poId || (po as any).id;
      if (!poId) {
        toast.error('Cannot generate PDF for unsaved PO');
        return;
      }

      // Download directly as blob
      const blob = await apiClient.get(`/purchase-orders/${poId}/preview.pdf`, {
        responseType: 'blob'
      });

      const url = window.URL.createObjectURL(blob as Blob);
      window.open(url, '_blank');
    } catch (error) {
      console.error('PDF generation failed:', error);
      toast.error('Failed to generate PDF preview');
    }
  };

  const handlePrint = () => {
    setShowPrintView(true);
  };

  const handleWhatsAppClick = () => {
    toast('WhatsApp integration coming soon!', {
      icon: <HiOutlineChatBubbleLeftRight className="text-emerald-500 h-5 w-5" />,
      style: {
        borderRadius: '10px',
        background: '#fff',
        color: '#333',
      },
    });
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/50">
        <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
          Order Summary
        </h3>
      </div>

      <div className="p-4 space-y-4">
        <div className="space-y-2">
          <div className="flex justify-between items-center text-xs text-gray-500">
            <span>Subtotal</span>
            <span className="font-medium text-gray-700">{formatCurrency(po.subtotal)}</span>
          </div>

          {po.taxBreakdown.map((tax, index) => (
            <div key={index} className="flex justify-between items-center text-xs text-gray-500">
              <span>GST ({tax.gstPercent}%)</span>
              <span className="font-medium text-gray-700">{formatCurrency(tax.tax)}</span>
            </div>
          ))}

          <div className="pt-2 border-t border-gray-100 flex justify-between items-center">
            <span className="text-sm font-bold text-gray-900">Total Amount</span>
            <span className="text-lg font-black text-emerald-600 tracking-tight">
              {formatCurrency(po.total)}
            </span>
          </div>
        </div>

        <button
          onClick={handleWhatsAppClick}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-all shadow-sm hover:shadow-emerald-100 uppercase tracking-wide group"
        >
          <HiOutlinePaperAirplane className="h-3.5 w-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          Send via WhatsApp
        </button>
      </div>

      {/* Print View Modal */}
      {showPrintView && (
        <POPrintView po={po} onClose={() => setShowPrintView(false)} />
      )}
    </div>
  );
}
