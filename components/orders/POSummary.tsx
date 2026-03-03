import React, { useState, useEffect } from 'react';
import { apiClient } from '@/lib/api/client';
import { PurchaseOrder } from '@/types/po';
import { HiOutlineDocumentText, HiOutlinePrinter, HiOutlinePaperAirplane, HiOutlineChatBubbleLeftRight, HiOutlineInformationCircle } from 'react-icons/hi2';
import { toast } from "sonner";
import POPrintView from './POPrintView';

interface POSummaryProps {
  po: PurchaseOrder;
}

export default function POSummary({ po }: POSummaryProps) {
  const [showPrintView, setShowPrintView] = useState(false);
  const [showEmailPrompt, setShowEmailPrompt] = useState(false);
  const [supplierEmail, setSupplierEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [showEmailInfo, setShowEmailInfo] = useState(false);
  const [emailConfigStatus, setEmailConfigStatus] = useState<'checking' | 'configured' | 'not_configured'>('checking');

  useEffect(() => {
    checkEmailConfiguration();
  }, []);

  const checkEmailConfiguration = async () => {
    try {
      const response = await apiClient.get('/email/accounts');
      const accounts = response.data?.accounts || [];
      setEmailConfigStatus(accounts.length > 0 ? 'configured' : 'not_configured');
    } catch (error) {
      setEmailConfigStatus('not_configured');
    }
  };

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

  const handleEmailClick = async () => {
    // Check if PO is saved
    const poId = po.poId || (po as any).id;
    if (!poId) {
      toast.error('Please save the PO as draft first');
      return;
    }

    if (!po.supplier) {
      toast.error('Please select a supplier first');
      return;
    }

    // Check email configuration
    if (emailConfigStatus === 'not_configured') {
      setShowEmailInfo(true);
      return;
    }

    const email = po.supplier.contact?.email;
    
    if (!email) {
      // Show prompt to add email
      setShowEmailPrompt(true);
      return;
    }

    // Send email
    await sendPOEmail(email, poId);
  };

  const sendPOEmail = async (email: string, poId: string) => {
    setSendingEmail(true);
    try {
      await apiClient.post(`/purchase-orders/${poId}/send-email`, {
        recipientEmail: email,
        subject: `Purchase Order ${po.poNumber || 'Draft'}`,
      });
      
      toast.success(`Email sent successfully to ${email}`);
      setShowEmailPrompt(false);
    } catch (error: any) {
      console.error('Email send failed:', error);
      
      // If Gmail not configured or endpoint doesn't exist, redirect to email compose
      if (error.response?.status === 503 || error.response?.status === 404 || error.message?.includes('Gmail')) {
        toast.info('Redirecting to email composer...');
        
        // Prepare email data for compose page
        const emailData = {
          to: email,
          subject: `Purchase Order ${po.poNumber || 'Draft'} - ${po.supplier?.name}`,
          body: generateEmailBody(),
          poId: poId
        };
        
        // Store in sessionStorage for the compose page to pick up
        sessionStorage.setItem('composeEmailData', JSON.stringify(emailData));
        
        setTimeout(() => {
          window.location.href = '/messages/email';
        }, 1000);
      } else {
        toast.error('Failed to send email');
      }
    } finally {
      setSendingEmail(false);
    }
  };

  const generateEmailBody = () => {
    const items = po.lines.map((line, idx) => 
      `${idx + 1}. ${line.description} - Qty: ${line.qty} ${line.unit} @ ${formatCurrency(line.pricePerUnit)} each`
    ).join('\n');

    return `Dear ${po.supplier?.name || 'Supplier'},

We would like to place the following purchase order:

Purchase Order: ${po.poNumber || 'Draft'}
Date: ${new Date().toLocaleDateString()}

Items:
${items}

Subtotal: ${formatCurrency(po.subtotal)}
Tax: ${formatCurrency(po.total - po.subtotal)}
Total Amount: ${formatCurrency(po.total)}

${po.expectedDeliveryDate ? `Expected Delivery: ${new Date(po.expectedDeliveryDate).toLocaleDateString()}` : ''}
${po.notes ? `\nNotes: ${po.notes}` : ''}

Please confirm receipt of this order and provide an estimated delivery date.

Best regards,
${po.storeId || 'Your Pharmacy'}`;
  };

  const handleUpdateSupplierEmail = async () => {
    if (!supplierEmail || !supplierEmail.includes('@')) {
      toast.error('Please enter a valid email address');
      return;
    }

    if (!po.supplier?.id) {
      toast.error('Supplier not found');
      return;
    }

    try {
      // Update supplier email
      await apiClient.patch(`/suppliers/${po.supplier.id}`, {
        email: supplierEmail
      });

      toast.success('Supplier email updated');
      
      // Send email with updated address
      const poId = po.poId || (po as any).id;
      if (poId) {
        await sendPOEmail(supplierEmail, poId);
      }
    } catch (error) {
      console.error('Failed to update supplier email:', error);
      toast.error('Failed to update supplier email');
    }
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

        <div>
          <button
            onClick={handleEmailClick}
            disabled={sendingEmail}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-all uppercase tracking-wide group disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <HiOutlineDocumentText className="h-3.5 w-3.5 group-hover:scale-110 transition-transform" />
            {sendingEmail ? 'Sending...' : 'Send via Email'}
          </button>
          
          {showEmailInfo && (
            <div className="mt-3 p-4 bg-amber-50 border border-amber-200 rounded-lg space-y-3 animate-in slide-in-from-top-2">
              <div className="flex items-start gap-2">
                <HiOutlineInformationCircle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-semibold text-amber-900">Email Not Configured</h4>
                  <p className="text-[10px] text-amber-800 mt-1">
                    Configure your Gmail account to send purchase orders via email.
                  </p>
                </div>
              </div>
              
              <div className="flex gap-2">
                <button
                  onClick={() => setShowEmailInfo(false)}
                  className="flex-1 px-3 py-1.5 text-[10px] font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Close
                </button>
                <button
                  onClick={() => {
                    setShowEmailInfo(false);
                    window.location.href = '/messages/email';
                  }}
                  className="flex-1 px-3 py-1.5 text-[10px] font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors"
                >
                  Configure Now
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Email Prompt Modal */}
      {showEmailPrompt && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Supplier Email Required</h3>
              <p className="text-sm text-gray-600 mt-1">
                {po.supplier?.name} doesn't have an email address. Please add one to send the PO.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={supplierEmail}
                onChange={(e) => setSupplierEmail(e.target.value)}
                placeholder="supplier@example.com"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none text-sm"
                autoFocus
              />
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowEmailPrompt(false);
                  setSupplierEmail('');
                }}
                className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdateSupplierEmail}
                disabled={sendingEmail}
                className="flex-1 px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50"
              >
                {sendingEmail ? 'Sending...' : 'Update & Send'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print View Modal */}
      {showPrintView && (
        <POPrintView po={po} onClose={() => setShowPrintView(false)} />
      )}
    </div>
  );
}
