'use client';

import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useStoreSettings } from '@/hooks/useStoreSettings';
import { FiUser, FiCreditCard, FiSmartphone, FiDollarSign, FiUserPlus, FiClock, FiSearch, FiX, FiCheck, FiAlertCircle } from 'react-icons/fi';
import { BsWallet2 } from 'react-icons/bs';
import ProcessingLoader from './animations/ProcessingLoader';
import ExposeMarginEstimate from './ExposeMarginEstimate';
import CreditSuccessAnimation from './CreditSuccessAnimation';
import SplitPaymentOverlay from './SplitPaymentOverlay';
import CreditAssessmentPanel from './CreditAssessmentPanel';

export default function PaymentPanel({
  basketItems,
  customer,
  onCustomerChange,
  onFinalize,
  onOpenCustomer,
  onOpenLedger,
  onSplitPayment,
  onClear,
  onApplyDiscount,
  totals,
  dispenseFor,
  onDispenseForChange,
  onSaveDraft
}: any) {
  const { allowNegativeStock } = useStoreSettings();
  const [invoiceType, setInvoiceType] = useState<'GST_INVOICE' | 'ESTIMATE'>('GST_INVOICE');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'upi' | 'wallet' | 'credit'>('cash');
  const [isPayLaterMode, setIsPayLaterMode] = useState(false);
  const [showSuccessAnimation, setShowSuccessAnimation] = useState(false);
  const [successAmount, setSuccessAmount] = useState(0);
  const [showFinalizeModal, setShowFinalizeModal] = useState(false);
  const [overallDiscount, setOverallDiscount] = useState(0);
  const [discountType, setDiscountType] = useState<'amount' | 'percentage'>('percentage');
  const [showSplitOverlay, setShowSplitOverlay] = useState(false);
  const [creditAssessment, setCreditAssessment] = useState<any>(null);
  const [creditLoading, setCreditLoading] = useState(false);

  // Action states for buttons
  const [actionState, setActionState] = useState<{ name: string | null, status: 'idle' | 'loading' | 'success' }>({ name: null, status: 'idle' });

  const triggerAction = async (name: string, fn: () => Promise<any>) => {
    if (actionState.status !== 'idle') return;
    setActionState({ name, status: 'loading' });
    try {
      await fn();
      setActionState({ name, status: 'success' });
      setTimeout(() => setActionState({ name: null, status: 'idle' }), 2000);
    } catch (e: any) {
      console.error(Object.keys(e as any).length === 0 ? "Action failed" : e);
      toast.error(e.message || "Action failed");
      // Don't show success if failed, just reset
      setActionState({ name: null, status: 'idle' });
    }
  };

  const [relations, setRelations] = useState<any[]>([]);
  const [isLoadingRelations, setIsLoadingRelations] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isSearchingLoading, setIsSearchingLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [newCustomerData, setNewCustomerData] = useState({ firstName: '', lastName: '', phoneNumber: '' });
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);

  const [showAddRelation, setShowAddRelation] = useState(false);
  const [newRelationData, setNewRelationData] = useState({ firstName: '', lastName: '', phoneNumber: '', relationType: '' });
  const [isCreatingRelation, setIsCreatingRelation] = useState(false);
  const [expectedPaymentDays, setExpectedPaymentDays] = useState<string>('7'); // Default 7 days

  const [relationSearchQuery, setRelationSearchQuery] = useState('');
  const [relationSearchResults, setRelationSearchResults] = useState<any[]>([]);
  const [isSearchingRelation, setIsSearchingRelation] = useState(false);
  const [showRelationSearch, setShowRelationSearch] = useState(false);

  const [enableSearch, setEnableSearch] = useState(false);

  const searchCustomers = async (query: string) => {
    if (query.length < 2) return;

    setIsSearchingLoading(true);
    try {
      const { patientsApi } = await import('@/lib/api/patients');
      const response = await patientsApi.getPatients({
        search: query,
        limit: 5
      });
      if (response.success) {
        setSearchResults(response.data || []);
      }
    } catch (err) {
      console.error("Error searching customers:", err);
    } finally {
      setIsSearchingLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchQuery.length >= 2) {
        searchCustomers(searchQuery);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [searchResults]);

  const safeTotals = totals || {
    totalMrp: 0,
    totalDiscount: 0,
    taxableValue: 0,
    taxAmount: 0,
    roundOff: 0,
    total: 0
  };

  useEffect(() => {
    if (customer) {
      fetchRelations(customer.id);
    } else {
      setRelations([]);
    }
  }, [customer]);

  const loadCreditAssessment = async () => {
    if (!customer || !isPayLaterMode) {
      setCreditAssessment(null);
      return;
    }
    setCreditLoading(true);
    try {
      const { patientsApi } = await import('@/lib/api/patients');
      const data = await patientsApi.getCreditAssessment(customer.id, safeTotals.total);
      setCreditAssessment(data);
    } catch (err) {
      console.error('Failed to load credit assessment', err);
      setCreditAssessment(null);
    } finally {
      setCreditLoading(false);
    }
  };

  useEffect(() => {
    loadCreditAssessment();
  }, [customer, isPayLaterMode, safeTotals.total]);

  const fetchRelations = async (customerId: string) => {
    setIsLoadingRelations(true);
    try {
      const { patientsApi } = await import('@/lib/api/patients');
      const response = patientsApi.getPatientRelations ? await patientsApi.getPatientRelations(customerId) : null;
      console.log('📡 [PaymentPanel] Relations API response:', response);

      // Handle different response formats (direct array or {success, data})
      if (Array.isArray(response)) {
        setRelations(response);
      } else if (response && response.success && Array.isArray(response.data)) {
        setRelations(response.data);
      } else if (response && Array.isArray(response.data)) {
        // Some APIs return { data: [...] } without success flag
        setRelations(response.data);
      } else {
        setRelations([]);
      }
    } catch (err) {
      console.error("Failed to fetch relations", err);
      setRelations([]);
    } finally {
      setIsLoadingRelations(false);
    }
  };

  const handleCreateCustomer = async () => {
    // Validation
    if (!newCustomerData.firstName.trim()) {
      toast.error("First Name is required");
      return;
    }

    if (!newCustomerData.phoneNumber.trim()) {
      toast.error("Phone Number is required");
      return;
    }

    // Phone validation: must be 10 digits
    const phoneRegex = /^[0-9]{10}$/;
    if (!phoneRegex.test(newCustomerData.phoneNumber)) {
      toast.error("Phone Number must be exactly 10 digits");
      return;
    }

    setIsCreatingCustomer(true);
    try {
      const { patientsApi } = await import('@/lib/api/patients');

      try {
        const response = await patientsApi.createPatient({
          ...newCustomerData,
          gender: 'Male',
          dateOfBirth: new Date().toISOString()
        });

        const responseData = response.data || response;
        const createdCustomer = responseData.data || responseData;

        if (createdCustomer && createdCustomer.id) {
          toast.success("Customer created successfully!");
          onCustomerChange(createdCustomer);
          setShowAddCustomer(false);
          setNewCustomerData({ firstName: '', lastName: '', phoneNumber: '' });
          setEnableSearch(false);
        } else {
          toast.error("Failed to create customer");
        }
      } catch (createError: any) {
        // Handle patient creation error specifically
        const errorMessage = createError?.message || String(createError);

        if (errorMessage.includes('already exists') || errorMessage.includes('409')) {
          toast.error("Customer with this phone number already exists! Try searching instead.");
        } else {
          toast.error(errorMessage || "Failed to create customer");
        }
        // Don't re-throw - error is already handled
      }
    } catch (err: any) {
      // Outer catch for unexpected errors only
      console.error("Unexpected error in handleCreateCustomer", err);
    } finally {
      setIsCreatingCustomer(false);
    }
  };

  const searchRelations = async (query: string) => {
    if (query.length < 2) return;

    setIsSearchingRelation(true);
    try {
      const { patientsApi } = await import('@/lib/api/patients');
      const response = await patientsApi.getPatients({
        search: query,
        limit: 5
      });
      if (response.success) {
        setRelationSearchResults(response.data || []);
      }
    } catch (err) {
      console.error("Error searching relations:", err);
    } finally {
      setIsSearchingRelation(false);
    }
  };

  const [selectedRelationPatient, setSelectedRelationPatient] = useState<any>(null);

  const handleLinkExistingRelation = async (patient: any) => {
    if (!customer) return;

    if (!newRelationData.relationType) {
      setSelectedRelationPatient(patient);
      setShowRelationSearch(false);
      return;
    }

    try {
      const { patientsApi } = await import('@/lib/api/patients');
      if (patientsApi.addPatientRelation) {
        await patientsApi.addPatientRelation(customer.id, {
          relatedPatientId: patient.id,
          relationType: newRelationData.relationType
        });
      }

      toast.success(`${newRelationData.relationType.toLowerCase()} linked successfully!`);
      await fetchRelations(customer.id);
      onDispenseForChange(patient);
      setShowAddRelation(false);
      setShowRelationSearch(false);
      setRelationSearchQuery('');
      setNewRelationData({ firstName: '', lastName: '', phoneNumber: '', relationType: '' });
      setSelectedRelationPatient(null);
    } catch (err) {
      toast.error("Failed to link family member");
    }
  };

  const handleCreateRelation = async () => {
    if (!customer) return;

    if (!newRelationData.firstName.trim()) {
      toast.error("First Name is required");
      return;
    }

    if (!newRelationData.phoneNumber.trim()) {
      toast.error("Phone Number is required");
      return;
    }

    const phoneRegex = /^[0-9]{10}$/;
    if (!phoneRegex.test(newRelationData.phoneNumber)) {
      toast.error("Phone Number must be exactly 10 digits");
      return;
    }

    setIsCreatingRelation(true);
    try {
      const { patientsApi } = await import('@/lib/api/patients');

      try {
        const response = await patientsApi.createPatient({
          ...newRelationData,
          gender: 'Male',
          dateOfBirth: new Date().toISOString()
        });

        const responseData = response.data || response;
        const createdRelation = responseData.data || responseData;

        if (createdRelation && createdRelation.id) {
          // Link as relation
          if (patientsApi.addPatientRelation) {
            await patientsApi.addPatientRelation(customer.id, {
              relatedPatientId: createdRelation.id,
              relationType: newRelationData.relationType
            });
          }

          toast.success(`${newRelationData.relationType.toLowerCase()} added successfully!`);
          await fetchRelations(customer.id);
          onDispenseForChange(createdRelation);
          setShowAddRelation(false);
          setNewRelationData({ firstName: '', lastName: '', phoneNumber: '', relationType: '' });
        } else {
          toast.error("Failed to create family member");
        }
      } catch (createError: any) {
        // Handle patient creation error specifically
        console.log('🔴 Caught error in handleCreateRelation:', createError);
        const errorMessage = createError?.message || String(createError);
        console.log('🔴 Error message:', errorMessage);

        if (errorMessage.includes('already exists') || errorMessage.includes('409')) {
          console.log('🔴 Showing duplicate error toast');
          toast.error("Patient with this phone number already exists! Try searching instead.", { duration: 5000 });
        } else {
          console.log('🔴 Showing generic error toast');
          toast.error(errorMessage || "Failed to create family member", { duration: 5000 });
        }
        // Don't re-throw - error is already handled
      }
    } catch (err: any) {
      // Outer catch for unexpected errors only
      console.error("Unexpected error in handleCreateRelation", err);
    } finally {
      setIsCreatingRelation(false);
    }
  };

  // Add check for out-of-stock items
  const hasOutOfStockItems = !allowNegativeStock && basketItems.some((item: any) => {
    const stock = Number(item.stock) || Number(item.totalStock) || 0;
    return isNaN(stock) || stock <= 0;
  });

  const handleFinalize = () => {
    if (basketItems.length === 0) {
      toast.error('Cannot complete sale with empty basket!');
      return;
    }

    // Customer is REQUIRED only for Credit/Pay Later
    if (paymentMethod === 'credit' && !customer) {
      toast.error('Customer Details Required for Credit/Pay Later!');
      toast.info("Please search or add a customer");
      return;
    }

    const stockIssues = !allowNegativeStock ? basketItems.filter((item: any) =>
      item.qty > (item.stock || item.totalStock || 0)
    ) : [];

    if (stockIssues.length > 0) {
      const itemNames = stockIssues.map((item: any) => item.name).join(', ');
      toast.error(`Stock issue: ${itemNames}. Quantity exceeds available stock.`);
      return;
    }

    setShowFinalizeModal(true);
  };

  const confirmFinalize = async () => {
    await triggerAction('complete_sale', async () => {
      // Calculate expected date
      let expectedDate: string | undefined = undefined;

      // Use isPayLaterMode instead of checking paymentMethod === 'credit'
      // because Pay Later sets both isPayLaterMode AND paymentMethod
      if (isPayLaterMode || paymentMethod === 'credit') {
        const days = parseInt(expectedPaymentDays || '0');
        if (!isNaN(days)) {
          const date = new Date();
          date.setDate(date.getDate() + days);
          expectedDate = date.toISOString();
        }
      }

      await onFinalize(paymentMethod.toUpperCase(), undefined, invoiceType, expectedDate);
      setShowFinalizeModal(false); // Close on success? Or wait? 
      // Ideally close after success. If onFinalize throws, we stay open.
    });
  };

  return (
    <div className="h-full flex flex-col bg-[#f0f9ff]/30 relative overflow-hidden">
      <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-8">
        <div className="grid grid-cols-2 gap-3">
          <div className={`col-span-2 rounded-lg p-3 border transition-colors ${customer ? 'bg-white border-indigo-200' : 'bg-white border-gray-200 hover:border-indigo-300'}`}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Customer</span>
              {customer && <button onClick={() => onCustomerChange(null)} className="text-xs text-red-400 hover:text-red-600">Clear</button>}
            </div>

            {customer ? (
              <div className="flex items-center gap-3 p-1">
                <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold shrink-0 ring-2 ring-white shadow-sm">
                  {customer.firstName[0]}
                </div>
                <div className="overflow-hidden flex-1">
                  <div className="flex justify-between items-center">
                    <div className="font-semibold text-gray-900 truncate text-sm">{customer.firstName} {customer.lastName}</div>
                    {Number(customer.currentBalance) > 0 && (
                      <div className="text-[10px] font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full border border-red-100">
                        Due: ₹{Number(customer.currentBalance).toFixed(0)}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <div className="text-xs text-gray-500">{customer.phoneNumber}</div>
                    <button
                      onClick={(e) => { e.stopPropagation(); onOpenLedger(); }}
                      className={`text-[10px] px-2 py-0.5 rounded-md font-medium transition-colors ${Number(customer.currentBalance) > 0
                        ? 'bg-red-50 text-red-600 hover:bg-red-100 border border-red-100'
                        : 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border border-indigo-100'
                        }`}
                    >
                      {Number(customer.currentBalance) > 0 ? 'Pay Dues' : 'History'}
                    </button>
                  </div>

                  <div className="mt-2 pt-2 border-t border-indigo-50" onClick={e => e.stopPropagation()}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold text-gray-400 uppercase">Dispensing For</span>
                      <span className="text-xs font-semibold text-gray-800 bg-gray-100 px-1.5 py-0.5 rounded">
                        {dispenseFor ? (dispenseFor.id === customer.id ? 'Self' : dispenseFor.firstName) : 'Self'}
                      </span>
                    </div>

                    {showAddRelation ? (
                      <div className="bg-gray-50 rounded-lg p-2 border border-indigo-100 mb-2">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-xs font-semibold text-indigo-700">Add Family Member</span>
                          <button onClick={() => { setShowAddRelation(false); setShowRelationSearch(false); }} className="text-xs text-gray-500 hover:text-gray-700">Cancel</button>
                        </div>

                        {showRelationSearch ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              placeholder="Search by name or phone..."
                              className="w-full text-xs p-1.5 border border-gray-300 rounded focus:border-indigo-500 outline-none"
                              value={relationSearchQuery}
                              onChange={e => {
                                setRelationSearchQuery(e.target.value);
                                if (e.target.value.length >= 2) searchRelations(e.target.value);
                              }}
                              autoFocus
                            />
                            {isSearchingRelation ? (
                              <div className="text-xs text-gray-500 text-center py-2">Searching...</div>
                            ) : relationSearchResults.length > 0 ? (
                              <div className="max-h-32 overflow-y-auto space-y-1">
                                {relationSearchResults.map(p => (
                                  <div
                                    key={p.id}
                                    onClick={() => handleLinkExistingRelation(p)}
                                    className="flex items-center gap-2 p-1.5 hover:bg-indigo-50 rounded cursor-pointer border border-gray-200"
                                  >
                                    <div className="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center text-xs font-bold">
                                      {p.firstName[0]}
                                    </div>
                                    <div className="flex-1">
                                      <div className="text-xs font-medium">{p.firstName} {p.lastName}</div>
                                      <div className="text-[10px] text-gray-500">{p.phoneNumber}</div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : relationSearchQuery.length >= 2 ? (
                              <div className="text-xs text-gray-500 text-center py-2">No results</div>
                            ) : null}
                            <button
                              onClick={() => setShowRelationSearch(false)}
                              className="w-full text-xs text-indigo-600 hover:text-indigo-800 py-1"
                            >
                              Or create new
                            </button>
                          </div>
                        ) : selectedRelationPatient ? (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2 p-1.5 bg-indigo-50 rounded-lg border border-indigo-100">
                              <div className="w-6 h-6 rounded-full bg-indigo-200 flex items-center justify-center text-[10px] font-bold text-indigo-700">
                                {selectedRelationPatient.firstName[0]}
                              </div>
                              <div className="flex-1">
                                <div className="text-xs font-semibold text-indigo-900">{selectedRelationPatient.firstName} {selectedRelationPatient.lastName}</div>
                                <div className="text-[9px] text-indigo-500">{selectedRelationPatient.phoneNumber}</div>
                              </div>
                              <button onClick={() => setSelectedRelationPatient(null)} className="text-indigo-400 hover:text-indigo-600">
                                <FiX className="w-3 h-3" />
                              </button>
                            </div>

                            <label className="text-[10px] font-bold text-gray-400 uppercase">What's the relation?</label>
                            <select
                              className="w-full text-xs p-1.5 border border-indigo-300 rounded focus:border-indigo-500 outline-none bg-white shadow-sm"
                              value={newRelationData.relationType}
                              onChange={e => setNewRelationData({ ...newRelationData, relationType: e.target.value })}
                              autoFocus
                            >
                              <option value="">Select Relation...</option>
                              <option value="FAMILY">Family Member</option>
                              <option value="PARENT">Parent</option>
                              <option value="CHILD">Child</option>
                              <option value="SPOUSE">Spouse</option>
                              <option value="BROTHER">Brother</option>
                              <option value="SISTER">Sister</option>
                              <option value="SIBLING">Sibling</option>
                              <option value="GRANDPARENT">Grandparent</option>
                              <option value="GRANDCHILD">Grandchild</option>
                              <option value="FRIEND">Friend</option>
                              <option value="CAREGIVER">Caregiver</option>
                              <option value="OTHER">Other</option>
                            </select>

                            <button
                              onClick={() => handleLinkExistingRelation(selectedRelationPatient)}
                              disabled={!newRelationData.relationType}
                              className="w-full bg-indigo-600 text-white text-xs font-bold py-1.5 rounded hover:bg-indigo-700 disabled:opacity-50 shadow-md transition-all active:scale-[0.98]"
                            >
                              {isCreatingRelation ? 'Linking...' : 'Confirm Link'}
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <label className="text-[10px] font-bold text-gray-400 uppercase">Relation</label>
                            <select
                              className="w-full text-xs p-1.5 border border-gray-300 rounded focus:border-indigo-500 outline-none"
                              value={newRelationData.relationType}
                              onChange={e => setNewRelationData({ ...newRelationData, relationType: e.target.value })}
                            >
                              <option value="">Select Relation...</option>
                              <option value="FAMILY">Family Member</option>
                              <option value="PARENT">Parent</option>
                              <option value="CHILD">Child</option>
                              <option value="SPOUSE">Spouse</option>
                              <option value="BROTHER">Brother</option>
                              <option value="SISTER">Sister</option>
                              <option value="SIBLING">Sibling</option>
                              <option value="GRANDPARENT">Grandparent</option>
                              <option value="GRANDCHILD">Grandchild</option>
                              <option value="FRIEND">Friend</option>
                              <option value="CAREGIVER">Caregiver</option>
                              <option value="OTHER">Other</option>
                            </select>
                            <div className="grid grid-cols-2 gap-1">
                              <input
                                type="text"
                                placeholder="First Name"
                                className="w-full text-xs p-1.5 border border-gray-300 rounded focus:border-indigo-500 outline-none"
                                value={newRelationData.firstName}
                                onChange={e => setNewRelationData({ ...newRelationData, firstName: e.target.value })}
                              />
                              <input
                                type="text"
                                placeholder="Last Name"
                                className="w-full text-xs p-1.5 border border-gray-300 rounded focus:border-indigo-500 outline-none"
                                value={newRelationData.lastName}
                                onChange={e => setNewRelationData({ ...newRelationData, lastName: e.target.value })}
                              />
                            </div>
                            <input
                              type="tel"
                              placeholder="Phone (10 digits)"
                              className="w-full text-xs p-1.5 border border-gray-300 rounded focus:border-indigo-500 outline-none"
                              value={newRelationData.phoneNumber}
                              onChange={e => {
                                const value = e.target.value.replace(/\D/g, '').slice(0, 10);
                                setNewRelationData({ ...newRelationData, phoneNumber: value });
                              }}
                              maxLength={10}
                            />
                            <button
                              onClick={handleCreateRelation}
                              disabled={isCreatingRelation || !newRelationData.relationType}
                              className="w-full bg-indigo-600 text-white text-xs font-bold py-1.5 rounded hover:bg-indigo-700 disabled:opacity-50"
                            >
                              {isCreatingRelation ? 'Adding...' : 'Add & Select'}
                            </button>
                            <button
                              onClick={() => setShowRelationSearch(true)}
                              className="w-full text-xs text-indigo-600 hover:text-indigo-800 py-1 border-t border-gray-200 mt-1 pt-1"
                            >
                              Search existing patient
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex gap-1 flex-wrap">
                        <button
                          onClick={() => onDispenseForChange(customer)}
                          className={`text-[10px] px-2 py-1 rounded border ${dispenseFor?.id === customer.id ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200'}`}
                        >
                          Self
                        </button>
                        {relations.map(rel => (
                          <button
                            key={rel.id}
                            onClick={() => onDispenseForChange(rel)}
                            className={`text-[10px] px-2 py-1 rounded border ${dispenseFor?.id === rel.id ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200'}`}
                          >
                            {rel.firstName} ({rel.relationType})
                          </button>
                        ))}
                        <button
                          onClick={() => setShowAddRelation(true)}
                          className="text-[10px] px-2 py-1 rounded border border-dashed border-indigo-300 text-indigo-600 hover:bg-indigo-50"
                        >
                          + Add
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="relative">
                {!enableSearch ? (
                  <div
                    onClick={() => setEnableSearch(true)}
                    className="group cursor-pointer flex items-center justify-between p-2 hover:bg-gray-50 rounded-lg transition-all duration-200"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-teal-50 flex items-center justify-center text-teal-600 ring-4 ring-teal-50/50 group-hover:bg-teal-100 group-hover:scale-105 transition-all duration-200">
                        <FiUser className="w-5 h-5" />
                      </div>
                      <div className="flex flex-col">
                        <span className="text-sm font-bold text-gray-800 group-hover:text-indigo-600 transition-colors">Walk-in Customer</span>
                        <span className="text-[11px] text-gray-400 font-medium">Standard Retail / OTC</span>
                      </div>
                    </div>
                    <button className="text-xs font-semibold bg-white border border-gray-200 text-gray-600 px-3 py-1.5 rounded-md group-hover:border-indigo-200 group-hover:text-indigo-600 shadow-sm transition-all">
                      Select Customer
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    {showAddCustomer ? (
                      <div className="bg-gray-50 rounded-lg p-3 border border-indigo-100">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-xs font-semibold text-indigo-700">New Customer</span>
                          <div className="flex gap-2">
                            <button onClick={() => setShowAddCustomer(false)} className="text-xs text-gray-500 hover:text-gray-700">Back</button>
                            <button onClick={() => { setShowAddCustomer(false); setEnableSearch(false); }} className="text-xs text-red-400 hover:text-red-500">Close</button>
                          </div>
                        </div>
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              placeholder="First Name"
                              className="w-full text-xs p-2 border border-gray-300 rounded focus:border-indigo-500 outline-none"
                              value={newCustomerData.firstName}
                              onChange={e => setNewCustomerData({ ...newCustomerData, firstName: e.target.value })}
                              autoFocus
                            />
                            <input
                              type="text"
                              placeholder="Last Name"
                              className="w-full text-xs p-2 border border-gray-300 rounded focus:border-indigo-500 outline-none"
                              value={newCustomerData.lastName}
                              onChange={e => setNewCustomerData({ ...newCustomerData, lastName: e.target.value })}
                            />
                          </div>
                          <input
                            type="tel"
                            placeholder="Phone Number (10 digits)"
                            className="w-full text-xs p-2 border border-gray-300 rounded focus:border-indigo-500 outline-none"
                            value={newCustomerData.phoneNumber}
                            onChange={e => {
                              const value = e.target.value.replace(/\D/g, '').slice(0, 10);
                              setNewCustomerData({ ...newCustomerData, phoneNumber: value });
                            }}
                            maxLength={10}
                            pattern="[0-9]{10}"
                          />
                          <button
                            onClick={handleCreateCustomer}
                            disabled={isCreatingCustomer}
                            className="w-full bg-indigo-600 text-white text-xs font-bold py-1.5 rounded hover:bg-indigo-700 disabled:opacity-50"
                          >
                            {isCreatingCustomer ? 'Creating...' : 'Create & Select'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                          <FiSearch className="w-4 h-4 text-gray-400" />
                        </div>
                        <input
                          type="text"
                          className="w-full pl-10 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                          placeholder="Search customer by name or phone..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          onFocus={() => {
                            setIsSearching(true);
                            if (searchQuery.length >= 2) searchCustomers(searchQuery);
                          }}
                          onBlur={() => setTimeout(() => setIsSearching(false), 200)}
                          onKeyDown={(e) => {
                            if (!isSearching || searchResults.length === 0) return;

                            if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              setSelectedIndex(prev => Math.min(prev + 1, searchResults.length - 1));
                            } else if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              setSelectedIndex(prev => Math.max(prev - 1, 0));
                            } else if (e.key === 'Enter') {
                              e.preventDefault();
                              if (searchResults[selectedIndex]) {
                                onCustomerChange(searchResults[selectedIndex]);
                                setSearchQuery('');
                                setIsSearching(false);
                                setEnableSearch(false);
                              }
                            }
                          }}
                          autoFocus
                        />
                        <button
                          onClick={() => setEnableSearch(false)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-all duration-200 cursor-pointer"
                          title="Close search"
                        >
                          <FiX className="w-4 h-4" />
                        </button>
                        {isSearching && searchQuery.length >= 2 && (
                          <div className="absolute z-50 w-full mt-1 bg-white rounded-lg shadow-lg border border-gray-100 max-h-60 overflow-y-auto">
                            {isSearchingLoading ? (
                              <div className="p-3 text-center text-xs text-gray-500">Searching...</div>
                            ) : searchResults.length > 0 ? (
                              searchResults.map((c: any, idx: number) => (
                                <div
                                  key={c.id}
                                  className={`p-2 cursor-pointer flex items-center gap-3 border-b border-gray-50 last:border-0 transition-colors ${idx === selectedIndex ? 'bg-indigo-100' : 'hover:bg-indigo-50'
                                    }`}
                                  onClick={() => {
                                    onCustomerChange(c);
                                    setSearchQuery('');
                                    setIsSearching(false);
                                    setEnableSearch(false);
                                  }}
                                  onMouseEnter={() => setSelectedIndex(idx)}
                                >
                                  <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-600">
                                    {c.firstName[0]}
                                  </div>
                                  <div>
                                    <div className="text-sm font-medium text-gray-900">{c.firstName} {c.lastName}</div>
                                    <div className="text-xs text-gray-500">{c.phoneNumber}</div>
                                  </div>
                                </div>
                              ))
                            ) : (
                              <div className="p-3 text-center">
                                <p className="text-xs text-gray-500 mb-2">No customers found</p>
                                <button
                                  className="text-xs font-bold text-indigo-600 hover:text-indigo-800"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    // Pre-fill name from search query if it looks like a name
                                    const nameParts = searchQuery.trim().split(' ');
                                    if (nameParts.length > 0 && !/^[0-9]+$/.test(searchQuery)) {
                                      setNewCustomerData({
                                        firstName: nameParts[0] || '',
                                        lastName: nameParts.slice(1).join(' ') || '',
                                        phoneNumber: ''
                                      });
                                    }
                                    setShowAddCustomer(true);
                                    setIsSearching(false);
                                  }}
                                >
                                  + Add New Customer
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="col-span-2 bg-white rounded-lg p-3 border border-gray-200">
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider block mb-2">Invoice Type</span>
            <select
              value={invoiceType}
              onChange={(e) => setInvoiceType(e.target.value as any)}
              className="w-full bg-gray-50 border border-gray-200 text-gray-900 text-sm rounded-md focus:ring-indigo-500 focus:border-indigo-500 block p-1.5"
            >
              <option value="GST_INVOICE">Tax Invoice (GST)</option>
              <option value="ESTIMATE">Estimate / Quote</option>
            </select>

            <div className="mt-1.5 text-[10px] leading-tight text-gray-500 px-1">
              {invoiceType === 'GST_INVOICE' && <span className="text-green-600">Official sale with GST. Deducts stock & records revenue.</span>}
              {invoiceType === 'ESTIMATE' && <span className="text-blue-600">Quotation only. Does NOT deduct stock.</span>}
            </div>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 space-y-3">
            <div className="flex justify-between items-center text-sm">
              <span className="text-gray-500">Total MRP</span>
              <span className="font-medium text-gray-900">₹{safeTotals.totalMrp.toFixed(2)}</span>
            </div>

            <div className="bg-green-50 rounded-lg p-2 border border-green-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-green-700 uppercase">Apply Discount</span>
                <div className="flex gap-1">
                  <button
                    onClick={() => setDiscountType('amount')}
                    className={`px-2 py-0.5 text-[10px] font-bold rounded ${discountType === 'amount' ? 'bg-green-600 text-white shadow-sm' : 'bg-white text-green-600 border border-green-200'}`}
                  >
                    ₹
                  </button>
                  <button
                    onClick={() => setDiscountType('percentage')}
                    className={`px-2 py-0.5 text-[10px] font-bold rounded ${discountType === 'percentage' ? 'bg-green-600 text-white shadow-sm' : 'bg-white text-green-600 border border-green-200'}`}
                  >
                    %
                  </button>
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={overallDiscount || ''}
                  onChange={(e) => setOverallDiscount(parseFloat(e.target.value) || 0)}
                  placeholder={discountType === 'percentage' ? 'Ex: 10%' : 'Ex: 500'}
                  className="flex-1 px-2 py-1.5 text-sm rounded border border-green-200 focus:outline-none focus:ring-1 focus:ring-green-500"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      onApplyDiscount(discountType, overallDiscount);
                    }
                  }}
                />
                <button
                  onClick={() => onApplyDiscount(discountType, overallDiscount)}
                  className="px-3 py-1.5 bg-green-600 text-white text-xs font-bold rounded hover:bg-green-700 transition-colors"
                >
                  Apply
                </button>
              </div>
            </div>

            <div className="flex justify-between items-center text-sm">
              <span className="text-gray-500">Total Discount</span>
              <span className="font-medium text-green-600">-₹{safeTotals.totalDiscount.toFixed(2)}</span>
            </div>

            <div className="h-px bg-gray-100 my-2"></div>

            <div className="flex justify-between items-center text-xs text-gray-400">
              <span>Taxable Value</span>
              <span>₹{safeTotals.taxableValue.toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-center text-xs text-gray-400">
              <span>GST (Included)</span>
              <span>₹{safeTotals.taxAmount.toFixed(2)}</span>
            </div>

            <div className="h-px bg-gray-100 my-2"></div>

            <div className="flex justify-between items-center">
              <span className="text-base font-bold text-gray-900">Net Payable</span>
              <span className="text-2xl font-bold text-teal-600">₹{safeTotals.total}</span>
            </div>
          </div>
          <div className="bg-gray-50 px-4 py-2 text-xs text-center text-gray-500 border-t border-gray-100">
            {safeTotals.roundOff !== 0 && `Rounded off by ₹${safeTotals.roundOff.toFixed(2)}`}
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider block mb-2">Payment Mode</span>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'cash', icon: FiDollarSign, label: 'Cash' },
                { id: 'upi', icon: FiSmartphone, label: 'UPI' },
                { id: 'card', icon: FiCreditCard, label: 'Card' },
                { id: 'wallet', icon: BsWallet2, label: 'Wallet', balance: customer?.walletBalance }
              ].map((method) => {
                const isWallet = method.id === 'wallet';
                const balanceNum = Number(method.balance || 0);
                const hasCustomer = !!customer;
                const isInsufficientBalance = isWallet && hasCustomer && balanceNum < safeTotals.total;
                const isDisabled = isWallet ? (!hasCustomer || balanceNum <= 0) : false;

                if (isWallet) {
                  console.log(`[PaymentPanel] Wallet Balance for ${customer?.firstName}: ₹${balanceNum}, Total: ₹${safeTotals.total}`);
                }

                return (
                  <div key={method.id} className="relative group/payment">
                    <button
                      disabled={isDisabled}
                      onClick={() => {
                        if (isInsufficientBalance) {
                          toast.info(`Insufficient Wallet Balance (₹${balanceNum}). Please use 'Split Payment' to use partial wallet balance.`);
                          return;
                        }
                        setPaymentMethod(method.id as any);
                        setIsPayLaterMode(false);
                      }}
                      className={`w-full p-3 rounded-lg border-2 flex flex-col items-center justify-center gap-1 transition-all duration-300 ${paymentMethod === method.id
                        ? 'border-teal-500 bg-teal-50 text-teal-700 shadow-md'
                        : isDisabled
                          ? 'border-gray-100 bg-gray-50 text-gray-300 cursor-not-allowed opacity-80'
                          : isInsufficientBalance
                            ? 'border-orange-200 bg-orange-50/30 text-orange-600 hover:bg-orange-50'
                            : 'border-transparent bg-white text-gray-600 hover:bg-gray-50'
                        } active:scale-95 text-center`}
                    >
                      <style jsx>{`
                        @keyframes pop {
                          0% { transform: scale(1); }
                          50% { transform: scale(1.5); }
                          100% { transform: scale(1); }
                        }
                        .animate-pop {
                          animation: pop 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
                        }
                      `}</style>
                      <div className={paymentMethod === method.id ? 'animate-pop' : ''}>
                        <method.icon className="w-5 h-5 mx-auto" />
                      </div>
                      <div className="flex flex-col items-center">
                        <span className="text-xs font-semibold">{method.label}</span>
                        {isWallet && (
                          <span className={`text-[10px] font-bold ${balanceNum > 0 ? (isInsufficientBalance ? 'text-orange-500' : 'text-teal-600') : 'text-gray-400'}`}>
                            ₹{balanceNum}
                          </span>
                        )}
                      </div>
                    </button>
                    {isWallet && isInsufficientBalance && (
                      <div className="absolute -top-2 -right-1 bg-orange-500 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full shadow-sm z-10 animate-pulse">
                        LOW
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Removed inline credit days selector as it's now in the bottom overlay */}
          </div>
          {/* Provisional Profit Check (Owner Only) - Hidden below scroll (Confidential) */}
          <ExposeMarginEstimate items={basketItems} additionalDiscount={safeTotals.overallDiscountAmount || 0} />
        </div>
      </div>

      <div className="border-t border-gray-200 p-4 pb-4 bg-white shadow-[0_-8px_30px_rgb(0,0,0,0.04)] relative">
        <div className="relative overflow-hidden min-h-[120px]">
          {/* standard button grid */}
          <div className="space-y-3 animate-in fade-in slide-in-from-left-4 duration-300">
            <div className="grid grid-cols-[1fr,1fr] gap-3">
              <button
                onClick={() => {
                  if (!customer) {
                    toast.error('Customer Required for Pay Later!');
                    toast.info("Please search or add a customer");
                    return;
                  }
                  setPaymentMethod('credit');
                  setIsPayLaterMode(true);
                }}
                disabled={basketItems.length === 0 || actionState.status !== 'idle' || hasOutOfStockItems}
                className="group w-full py-4 rounded-xl font-bold text-lg bg-indigo-50 text-indigo-700 border border-indigo-100 hover:bg-indigo-100 hover:border-indigo-200 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
              >
                <FiClock className="w-5 h-5 group-hover:rotate-12 transition-transform" />
                <span>Pay Later</span>
              </button>

              <button
                onClick={handleFinalize} // Opens modal
                disabled={basketItems.length === 0 || actionState.status !== 'idle' || hasOutOfStockItems}
                className="w-full py-4 bg-teal-600 text-white rounded-xl font-bold text-lg hover:bg-teal-700 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-teal-600/20 flex items-center justify-center gap-2"
              >
                <span>Collect</span>
                <span>₹{safeTotals.total}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => {
                  if (basketItems.length === 0) {
                    toast.error('Cannot split payment with empty basket!');
                    return;
                  }
                  setShowSplitOverlay(true);
                }}
                disabled={basketItems.length === 0 || actionState.status !== 'idle'}
                className={`py-2.5 text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 ${actionState.name === 'split' && actionState.status === 'loading'
                  ? 'bg-gray-100 text-gray-700 border border-gray-300'
                  : 'text-gray-700 bg-gray-50 border border-gray-200 hover:bg-gray-100'
                  }`}
              >
                {actionState.name === 'split' && actionState.status === 'loading' && <ProcessingLoader size="sm" color="gray" />}
                <span>Split (F9)</span>
              </button>
              <button
                onClick={() => {
                  if (onSaveDraft) {
                    triggerAction('draft', async () => await onSaveDraft());
                  } else {
                    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2' }));
                  }
                }}
                disabled={basketItems.length === 0 || actionState.status !== 'idle'}
                className={`py-2.5 text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 ${actionState.name === 'draft' && actionState.status === 'success'
                  ? 'bg-green-100 text-green-700 border border-green-200'
                  : 'bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100'
                  }`}
              >
                {actionState.name === 'draft' && actionState.status === 'loading' && <ProcessingLoader size="sm" color="teal" />}
                {actionState.name === 'draft' && actionState.status === 'success' && <FiCheck className="w-4 h-4" />}
                <span>Draft (F2)</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Pay Later View - Full Overlay */}
      {isPayLaterMode && (
        <div className="absolute inset-0 bg-[#fcfdff] z-[60] flex flex-col p-6 animate-in slide-in-from-bottom-full duration-300 shadow-[0_-12px_40px_rgba(79,70,229,0.1)]">
          <div className="flex items-center justify-between mb-6 shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-50 rounded-xl text-indigo-600 shadow-sm">
                <FiClock className="w-5 h-5" />
              </div>
              <div>
                <span className="font-black text-gray-900 tracking-tight text-lg block leading-none">Credit Request</span>
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1 block">Assessment & Terms</span>
              </div>
            </div>
            <button
              onClick={() => {
                setIsPayLaterMode(false);
                setPaymentMethod('cash');
              }}
              className="p-2 hover:bg-gray-100 rounded-full text-gray-400 hover:text-gray-600 transition-all active:scale-90"
            >
              <FiX className="w-6 h-6" />
            </button>
          </div>

          {/* Extended Credit Period - Condensed */}
          <div className="mb-4 p-3 bg-gray-50 rounded-2xl border border-gray-100/50 shrink-0 flex items-center gap-4">
            <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1 whitespace-nowrap">Pay In</label>
            <div className="flex p-1 bg-gray-200/50 rounded-xl flex-1">
              {['7', '15', '30'].map(days => (
                <button
                  key={days}
                  onClick={() => setExpectedPaymentDays(days)}
                  className={`flex-1 py-1.5 text-[10px] font-black rounded-lg transition-all ${expectedPaymentDays === days ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  {days}D
                </button>
              ))}
            </div>
            <div className="w-16">
              <input
                type="number"
                value={expectedPaymentDays}
                onChange={(e) => setExpectedPaymentDays(e.target.value)}
                className="w-full h-8 px-2 text-[10px] font-black rounded-xl border border-gray-200 bg-white focus:ring-4 focus:ring-indigo-500/10 outline-none text-center"
                placeholder="+"
              />
            </div>
          </div>

          {/* Assessment Panel - Non Scrollable */}
          <div className="flex-1 min-h-0">
            {creditLoading ? (
              <div className="flex flex-col items-center justify-center h-full py-20">
                <ProcessingLoader size="lg" color="teal" />
                <p className="text-[10px] font-black text-indigo-600 uppercase tracking-[0.3em] mt-8 animate-pulse">Running Risk Engine</p>
              </div>
            ) : creditAssessment ? (
              <CreditAssessmentPanel
                patient={customer}
                assessment={creditAssessment}
                saleTotal={safeTotals.total}
                onAllowPayLater={confirmFinalize}
                onCashOnly={() => {
                  setIsPayLaterMode(false);
                  setPaymentMethod('cash');
                }}
                onUpdatePatient={async (id, data) => {
                  const { patientsApi } = await import('@/lib/api/patients');
                  await patientsApi.updatePatient(id, data);
                  // Optional: Update local customer state if needed
                }}
                onOpenCustomer={onOpenCustomer}
                onRefreshAssessment={loadCreditAssessment}
                completingAction={actionState}
              />
            ) : (
              <div className="flex flex-col items-center justify-center h-full py-20 text-center opacity-60">
                <FiAlertCircle className="w-8 h-8 text-gray-300 mb-4" />
                <p className="text-sm font-bold text-gray-500">Assessment Unavailable</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Success Animation */}
      {showSuccessAnimation && (
        <CreditSuccessAnimation
          amount={successAmount}
          onComplete={() => setShowSuccessAnimation(false)}
        />
      )}

      {/* Split Payment Overlay */}
      {showSplitOverlay && (
        <SplitPaymentOverlay
          total={safeTotals.total}
          walletBalance={customer?.walletBalance || 0}
          onClose={() => setShowSplitOverlay(false)}
          onConfirm={async (splits) => {
            await triggerAction('complete_sale', async () => {
              await onFinalize('SPLIT', splits, invoiceType);
              setShowSplitOverlay(false);
            });
          }}
        />
      )}

      {/* Confirmation Modal */}
      {showFinalizeModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full mx-4 shadow-2xl scale-100 animate-in zoom-in-95 duration-200">
            <h3 className="text-xl font-bold text-gray-900 mb-6 text-center">Confirm Sale</h3>

            <div className="space-y-4 mb-8">
              <div className="bg-gray-50 rounded-xl p-4">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-gray-500 text-sm">Customer</span>
                  <span className="font-medium text-gray-900 truncate">
                    {customer ? `${customer.firstName} ${customer.lastName}` : 'Guest (Walk-in)'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-500 text-sm">Total Items</span>
                  <span className="font-medium text-gray-900">{basketItems.length}</span>
                </div>
              </div>

              <div className="text-center">
                <div className="text-sm text-gray-500 uppercase tracking-wider font-semibold mb-1">Total Payable</div>
                <div className="text-4xl font-black text-teal-600">₹{safeTotals.total}</div>
                <div className="text-sm text-gray-400 mt-1 capitalize">via {paymentMethod}</div>
                {(paymentMethod === 'credit' || isPayLaterMode) && (
                  <div className="text-xs text-indigo-500 font-bold mt-1">Due in {expectedPaymentDays} days</div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 transition-all duration-300">
              {actionState.status === 'idle' && (
                <button
                  onClick={() => setShowFinalizeModal(false)}
                  className="py-3 px-4 border border-gray-200 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
              )}

              <button
                onClick={confirmFinalize}
                disabled={actionState.status !== 'idle'}
                className={`py-3 px-4 rounded-xl font-semibold transition-all duration-300 shadow-lg flex items-center justify-center gap-2
                    ${actionState.status !== 'idle' ? 'col-span-2 scale-105' : ''}
                    ${actionState.name === 'complete_sale' && actionState.status === 'success'
                    ? 'bg-green-600 text-white shadow-green-600/20'
                    : 'bg-teal-600 text-white hover:bg-teal-700 shadow-teal-600/20'
                  }`}
              >
                {actionState.name === 'complete_sale' && actionState.status === 'loading' ? (
                  <ProcessingLoader size="sm" color="white" />
                ) : actionState.name === 'complete_sale' && actionState.status === 'success' ? (
                  <FiCheck className="w-5 h-5 animate-bounce" />
                ) : null}
                <span>
                  {actionState.name === 'complete_sale' && actionState.status === 'success'
                    ? ''
                    : (actionState.status === 'loading' ? 'Processing...' : 'Complete Sale')}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
