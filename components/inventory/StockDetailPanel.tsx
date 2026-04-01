'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { FiX, FiShoppingCart, FiEdit, FiSend, FiClock, FiPackage, FiAlertCircle, FiCheck, FiTrash2, FiEdit2, FiPlus } from 'react-icons/fi';
import { formatStockQuantity, formatUnitName, renderStockQuantity } from '@/lib/utils/stock-display';
import { BsSnow, BsQrCode } from 'react-icons/bs';
import { toast } from 'sonner';
import { getApiBaseUrl } from '@/lib/config/env';
import { tokenManager } from '@/lib/api/client';
import AdjustStockView from './AdjustStockView';
import AddStockView from './AddStockView';
import DeleteInventoryModal from './DeleteInventoryModal';
import EditDrugModal from './EditDrugModal';
import { mapDrugToDetailPanel } from '@/lib/utils/drugMapper';

export default function StockDetailPanel({ item, onClose, onUpdate }: any) {
  const [activeView, setActiveView] = useState<'overview' | 'adjust' | 'add'>('overview');
  const [showEditDrugModal, setShowEditDrugModal] = useState(false);
  const [batchesWithSuppliers, setBatchesWithSuppliers] = useState<any[]>([]);
  const [freshDrugData, setFreshDrugData] = useState<any>(null);
  const [isLoadingBatches, setIsLoadingBatches] = useState(true);
  const [editingLocation, setEditingLocation] = useState<string | null>(null);
  const [locationValue, setLocationValue] = useState('');
  const [deleteModal, setDeleteModal] = useState<{ type: 'drug' | 'batch', item: any } | null>(null);
  const router = useRouter();

  // Map the drug data to expected format
  const mappedItem = mapDrugToDetailPanel(freshDrugData || item);

  const fetchBatchesWithSuppliers = async () => {
    if (!mappedItem?.id) return;

    try {
      setIsLoadingBatches(true);
      const { inventoryApi } = await import('@/lib/api/inventory');
      const response = await inventoryApi.getDrugById(mappedItem.id);

      // Handle both response formats:
      // - Old: { success: true, data: { inventory: [...] } }
      // - New: Drug object directly with inventory property
      const drugData = response?.data || response;
      const inventory = drugData?.inventory || [];

      console.log('🔍 Frontend: Found', inventory.length, 'batches');
      console.log('🔍 Frontend: Drug data:', {
        id: drugData.id,
        name: drugData.name,
        form: drugData.form,
        baseUnit: drugData.baseUnit,
        displayUnit: drugData.displayUnit,
        requiresPrescription: drugData.requiresPrescription
      });

      // Store fresh drug data for use in AdjustStockView
      setFreshDrugData(drugData);

      if (inventory.length > 0) {
        // Attach drug reference to each batch
        const batchesWithDrug = inventory.map((batch: any) => ({
          ...batch,
          drug: {
            id: drugData.id,
            name: drugData.name,
            form: drugData.form,
            baseUnit: drugData.baseUnit,
            displayUnit: drugData.displayUnit,
            requiresPrescription: drugData.requiresPrescription,
            gstRate: drugData.gstRate,
            hsnCode: drugData.hsnCode || drugData.hsnCodeId,
            manufacturer: drugData.manufacturer,
            schedule: drugData.schedule,
            description: drugData.description,
            lowStockThreshold: drugData.lowStockThreshold
          }
        }));
        setBatchesWithSuppliers(batchesWithDrug);
      }
    } catch (error: any) {
      console.error('Failed to refresh batches:', error);
      if (error?.response?.status === 404) {
        // Drug was deleted, close the panel silently
        onClose();
      } else {
        toast.error('Failed to load batch information');
      }
    } finally {
      setIsLoadingBatches(false);
    }
  };

  useEffect(() => {
    // Always fetch fresh data to ensure we have movements and latest supplier info
    fetchBatchesWithSuppliers();
  }, [item?.id]);

  // Debug: Log batches to check movements
  useEffect(() => {
    if (batchesWithSuppliers.length > 0) {
      console.log('Batches with movements:', batchesWithSuppliers.map(b => ({
        batchNumber: b.batchNumber,
        movementsCount: b.movements?.length || 0
      })));
    }
  }, [batchesWithSuppliers]);

  const handleLocationEdit = (batchId: string, currentLocation: string) => {
    setEditingLocation(batchId);
    setLocationValue(currentLocation || '');
  };

  const handleLocationSave = async (batchId: string) => {
    try {
      const { inventoryApi } = await import('@/lib/api/inventory');
      await inventoryApi.updateBatchLocation(batchId, locationValue);
      toast.success('Location updated successfully');
      setEditingLocation(null);
      fetchBatchesWithSuppliers(); // Refresh data
    } catch (error) {
      console.error('Failed to update location:', error);
      toast.error('Failed to update location');
    }
  };

  const handleDeleteBatch = (batch: any) => {
    setDeleteModal({ type: 'batch', item: batch });
  };

  const handleDeleteDrug = () => {
    setDeleteModal({ type: 'drug', item: mappedItem });
  };

  const formatMovementType = (type: string) => {
    const types: any = {
      'IN': { label: 'Received', color: 'text-green-600' },
      'OUT': { label: 'Sold', color: 'text-blue-600' },
      'ADJUSTMENT': { label: 'Adjusted', color: 'text-orange-600' },
      'RETURN': { label: 'Returned', color: 'text-purple-600' },
    };
    return types[type] || { label: type, color: 'text-gray-600' };
  };

  if (!mappedItem) {
    return null;
  }

  const handleCreatePO = () => {
    const queryParams = new URLSearchParams({
      drugId: mappedItem.id,
      drugName: mappedItem.name,
      suggestedQty: String(mappedItem.reorderPoint * 2)
    });
    router.push(`/orders/new-po?${queryParams.toString()}`);
  };

  // Get primary supplier from first batch with supplier
  const primarySupplier = batchesWithSuppliers.find(b => b.supplier)?.supplier;

  return (
    <div className="w-[480px] flex-shrink-0 bg-white border-l border-[#e2e8f0] flex flex-col h-full shadow-2xl relative z-20 overflow-hidden">
      {activeView === 'overview' ? (
        <>
          {/* Header */}
          <div className="p-4 border-b border-[#e2e8f0] flex items-start justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <h2 className="text-lg font-bold text-[#0f172a]">{mappedItem.name}</h2>
                {mappedItem.coldChain && <BsSnow className="w-4 h-4 text-[#3b82f6]" title="Cold chain" />}
              </div>
              {mappedItem.generic && <p className="text-sm text-[#64748b]">{mappedItem.generic}</p>}
              <div className="flex flex-wrap gap-1 mt-1">
                {item?.saltLinks?.length > 0 ? (
                  item.saltLinks.map((link: any, idx: number) => (
                    <span key={idx} className="text-[10px] bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded border border-emerald-100 font-medium">
                      {link.salt?.name} {link.strengthValue}{link.strengthUnit}
                    </span>
                  ))
                ) : (
                  <p className="text-xs text-[#94a3b8]">HSN: {mappedItem.hsn}</p>
                )}
              </div>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-[#f8fafc] rounded-lg">
              <FiX className="w-5 h-5" />
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Summary */}
            {isLoadingBatches ? (
              <div className="bg-[#f8fafc] rounded-lg p-4 animate-pulse">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="h-3 bg-gray-200 rounded w-16 mb-2"></div>
                    <div className="h-8 bg-gray-300 rounded w-20"></div>
                  </div>
                  <div>
                    <div className="h-3 bg-gray-200 rounded w-16 mb-2"></div>
                    <div className="h-8 bg-gray-300 rounded w-20"></div>
                  </div>
                  <div>
                    <div className="h-3 bg-gray-200 rounded w-20 mb-2"></div>
                    <div className="h-6 bg-gray-300 rounded w-16"></div>
                  </div>
                  <div>
                    <div className="h-3 bg-gray-200 rounded w-24 mb-2"></div>
                    <div className="h-6 bg-gray-300 rounded w-16"></div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-[#f8fafc] rounded-lg p-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-[#64748b] mb-1">On-hand</p>
                    <div className="flex flex-col">
                      {renderStockQuantity({ ...item, baseUnitQuantity: mappedItem.onHand }, { className: "text-2xl font-bold text-[#0f172a]" })}
                      <span className="text-[9px] text-[#94a3b8] mt-0.5">Total stock</span>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-[#64748b] mb-1">Available</p>
                    <div className="flex flex-col">
                      {renderStockQuantity({ ...item, baseUnitQuantity: mappedItem.available }, { className: "text-2xl font-bold text-[#0ea5a3]" })}
                      <span className="text-[9px] text-[#94a3b8] mt-0.5">
                        {mappedItem.onHand !== mappedItem.available ? `${mappedItem.onHand - mappedItem.available} reserved` : 'No reservations'}
                      </span>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-[#64748b] mb-1">Reorder Point</p>
                    <div className="flex flex-col">
                      {renderStockQuantity({ ...item, baseUnitQuantity: mappedItem.reorderPoint }, { className: `text-lg font-semibold ${mappedItem.available < mappedItem.reorderPoint ? 'text-[#ef4444]' : 'text-[#0f172a]'}` })}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-[#64748b] mb-1">Avg Usage/mo</p>
                    <div className="flex flex-col">
                      {renderStockQuantity({ ...item, baseUnitQuantity: mappedItem.avgUsage }, { className: "text-lg font-semibold text-[#0f172a]" })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* AI Suggestion */}
            {mappedItem.available < mappedItem.reorderPoint && (
              <div className="bg-[#fef3c7] border border-[#fde68a] rounded-lg p-3">
                <div className="flex items-start gap-2">
                  <FiAlertCircle className="w-4 h-4 text-[#f59e0b] mt-0.5 shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-[#92400e] mb-1">Reorder Suggested</p>
                    <p className="text-xs text-[#92400e] mb-2">
                      Reorder {formatStockQuantity({ ...item, baseUnitQuantity: mappedItem.reorderPoint * 2 })} • Lead time: 5 days
                    </p>
                    <button onClick={handleCreatePO} className="px-3 py-1.5 bg-[#f59e0b] text-white text-xs rounded-lg hover:bg-[#d97706]">
                      Create PO
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Supplier */}
            <div>
              <h3 className="text-sm font-semibold text-[#64748b] mb-2">Primary Supplier</h3>
              {isLoadingBatches ? (
                <div className="bg-white border border-[#e2e8f0] rounded-lg p-3 animate-pulse">
                  <div className="h-4 bg-gray-200 rounded w-2/3 mb-2"></div>
                  <div className="h-3 bg-gray-100 rounded w-1/2"></div>
                </div>
              ) : (
                <div className="bg-white border border-[#e2e8f0] rounded-lg p-3">
                  {primarySupplier ? (
                    <>
                      <p className="text-sm font-medium text-[#0f172a]">{primarySupplier.name}</p>
                      {primarySupplier.contactName && (
                        <p className="text-xs text-[#64748b] mt-1">
                          Contact: {primarySupplier.contactName}{primarySupplier.phoneNumber && ` • ${primarySupplier.phoneNumber}`}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-sm text-[#94a3b8]">No supplier assigned</p>
                  )}
                </div>
              )}
            </div>

            {/* Batches */}
            <div>
              <h3 className="text-sm font-semibold text-[#64748b] mb-2">
                Batches ({isLoadingBatches ? '...' : batchesWithSuppliers.length})
              </h3>
              <div className="space-y-2">
                {isLoadingBatches ? (
                  <div className="bg-white border border-[#e2e8f0] rounded-lg p-3 animate-pulse">
                    <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
                    <div className="h-3 bg-gray-100 rounded w-1/2"></div>
                  </div>
                ) : batchesWithSuppliers.length > 0 ? (
                  batchesWithSuppliers.map((batch: any) => {
                    const daysToExpiry = Math.floor(
                      (new Date(batch.expiryDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)
                    );

                    return (
                      <div key={batch.id} className="bg-white border border-[#e2e8f0] rounded-lg p-3">
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[#0f172a]">{batch.batchNumber}</span>
                              {daysToExpiry < 30 && (
                                <span className="px-2 py-0.5 bg-[#fee2e2] text-[#991b1b] text-xs rounded">
                                  {daysToExpiry}d
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#64748b] mt-1">
                              Expiry: {(() => {
                                const date = new Date(batch.expiryDate);
                                return `${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
                              })()}
                            </p>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-xs text-[#64748b]">Location:</span>
                              {editingLocation === batch.id ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={locationValue}
                                    onChange={(e) => setLocationValue(e.target.value)}
                                    className="px-2 py-0.5 text-xs border border-[#cbd5e1] rounded w-24"
                                    autoFocus
                                  />
                                  <button
                                    onClick={() => handleLocationSave(batch.id)}
                                    className="p-1 text-green-600 hover:bg-green-50 rounded"
                                  >
                                    <FiCheck className="w-3 h-3" />
                                  </button>
                                  <button
                                    onClick={() => setEditingLocation(null)}
                                    className="p-1 text-red-600 hover:bg-red-50 rounded"
                                  >
                                    <FiX className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => handleLocationEdit(batch.id, batch.location)}
                                  className="text-xs text-[#0ea5a3] hover:underline"
                                >
                                  {batch.location || 'Set location'}
                                </button>
                              )}
                            </div>
                          </div>
                          <BsQrCode className="w-5 h-5 text-[#64748b] cursor-pointer hover:text-[#0f172a]" />
                        </div>
                        <div className="flex items-center justify-between text-sm mb-2">
                          <span className="text-[#64748b]">Qty: {renderStockQuantity({ ...batch, drug: { ...item, ...mappedItem } }, { className: "text-gray-700", forceBoth: true })}</span>
                          <span className="text-[#64748b]">Cost: ₹{Number(batch.purchasePrice).toFixed(2)} • MRP: ₹{Number(batch.mrp).toFixed(2)}</span>
                        </div>
                        {(batch.unitsPerPack || batch.tabletsPerStrip) && (batch.unitsPerPack || batch.tabletsPerStrip) > 1 && (
                          <p className="text-xs text-[#64748b] mb-2">
                            Pack size: {batch.unitsPerPack || batch.tabletsPerStrip} {item.baseUnit || mappedItem.baseUnit || 'units'} per {batch.receivedUnit || item.displayUnit || mappedItem.displayUnit || 'Pack'}
                          </p>
                        )}
                        {batch.supplier && (
                          <p className="text-xs text-[#64748b] mb-2">
                            Supplier: {batch.supplier.name}
                          </p>
                        )}
                        <div className="flex gap-2">
                          <button
                            onClick={() => setActiveView('adjust')}
                            className="flex-1 px-2 py-1 text-xs border border-[#cbd5e1] rounded hover:bg-[#f8fafc]"
                          >
                            Adjust
                          </button>
                          <button
                            onClick={() => handleDeleteBatch(batch)}
                            className="px-2 py-1 text-xs border border-red-200 text-red-600 rounded hover:bg-red-50"
                            title="Delete batch"
                          >
                            <FiTrash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-sm text-[#94a3b8] text-center py-4">No batches available</p>
                )}
              </div>
            </div>

            {/* Audit History */}
            <div>
              <h3 className="text-sm font-semibold text-[#64748b] mb-2">Audit History</h3>
              <div className="bg-white border border-[#e2e8f0] rounded-lg">
                {isLoadingBatches ? (
                  <div className="p-3 animate-pulse">
                    <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
                    <div className="h-3 bg-gray-100 rounded w-1/2"></div>
                  </div>
                ) : (() => {
                  const allMovements = batchesWithSuppliers
                    .flatMap(batch => (batch.movements || []).map((m: any) => ({ ...m, batch })))
                    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                    .slice(0, 10);

                  if (allMovements.length === 0) {
                    return <p className="text-xs text-[#94a3b8] text-center py-4">No movements recorded</p>;
                  }

                  return (
                    <div className="divide-y divide-[#e2e8f0]">
                      {allMovements.map((movement: any) => {
                        const typeInfo = formatMovementType(movement.movementType);
                        const date = new Date(movement.createdAt);
                        
                        // Get the batch info for this movement
                        const batch = movement.batch;
                        const baseUnitQty = Math.abs(Number(movement.baseUnitQuantity) || 0);
                        
                        // Determine the display unit and quantity
                        const receivedUnit = batch.receivedUnit || item.displayUnit || mappedItem.displayUnit || 'Strip';
                        const unitsPerPack = batch.unitsPerPack || batch.tabletsPerStrip || 1;
                        const baseUnit = item.baseUnit || mappedItem.baseUnit || 'Unit';
                        
                        // Calculate display quantity (e.g., 200 base units / 10 per box = 20 boxes)
                        const displayQty = unitsPerPack > 1 ? Math.floor(baseUnitQty / unitsPerPack) : baseUnitQty;
                        const remainingBaseUnits = unitsPerPack > 1 ? baseUnitQty % unitsPerPack : 0;
                        
                        return (
                          <div key={movement.id} className="p-3 hover:bg-[#f8fafc] transition-colors">
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <span className={`text-xs font-semibold ${typeInfo.color}`}>{typeInfo.label}</span>
                                  <span className="text-xs text-[#94a3b8]">•</span>
                                  <span className="text-xs text-[#64748b]">{batch.batchNumber}</span>
                                </div>
                                <p className="text-xs text-[#64748b]">
                                  {movement.quantity > 0 ? '+' : ''}{displayQty} {formatUnitName(receivedUnit)}{displayQty !== 1 ? 's' : ''}
                                  {remainingBaseUnits > 0 && (
                                    <span className="text-[#94a3b8]">, {remainingBaseUnits} {formatUnitName(baseUnit)}{remainingBaseUnits !== 1 ? 's' : ''}</span>
                                  )}
                                  <span className="text-[#94a3b8]"> ({baseUnitQty} {formatUnitName(baseUnit)}{baseUnitQty !== 1 ? 's' : ''})</span>
                                  {(() => {
                                    // Format reference based on referenceType
                                    if (movement.referenceType && movement.referenceId) {
                                      const shortId = movement.referenceId.slice(-6).toUpperCase();
                                      switch (movement.referenceType) {
                                        case 'GRN':
                                        case 'GOODS_RECEIPT':
                                        case 'grn':
                                          return ` • via GRN-${shortId}`;
                                        case 'SALE':
                                        case 'INVOICE':
                                          return ` • Sale #${shortId}`;
                                        case 'PURCHASE_ORDER':
                                        case 'PO':
                                          return ` • PO-${shortId}`;
                                        case 'ADJUSTMENT':
                                          return ` • Adj-${shortId}`;
                                        case 'TRANSFER':
                                          return ` • Transfer-${shortId}`;
                                        default:
                                          return ` • Ref: ${shortId}`;
                                      }
                                    }
                                    // Fallback to reason if no reference
                                    if (movement.reason) {
                                      const reasonLabels: Record<string, string> = { 'count': 'Count correction', 'damage': 'Damage', 'expiry': 'Expiry write-off', 'return': 'Return to supplier', 'theft': 'Theft/Loss', 'sample': 'Sample/Free goods' };
                                      const label = reasonLabels[movement.reason.toLowerCase()] || movement.reason;
                                      return ` • ${label}`;
                                    }
                                    return '';
                                  })()}
                                </p>
                              </div>
                              <span className="text-xs text-[#94a3b8] whitespace-nowrap ml-2">
                                {date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="border-t border-[#e2e8f0] p-4 space-y-2">
            <button onClick={handleCreatePO} className="w-full py-2 bg-[#0ea5a3] text-white rounded-lg hover:bg-[#0d9391] flex items-center justify-center gap-2">
              <FiShoppingCart className="w-4 h-4" />
              Create PO
            </button>
            <div className="grid grid-cols-4 gap-2">
              <button
                onClick={() => {
                  // Navigate to POS with this item pre-selected
                  const queryParams = new URLSearchParams({
                    drugId: mappedItem.id,
                    drugName: mappedItem.name,
                  });
                  router.push(`/pos/new-sale?${queryParams.toString()}`);
                }}
                className="py-2 border border-blue-200 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 flex items-center justify-center gap-2 text-sm font-medium"
                title="Dispense/Sell this medicine"
              >
                <FiShoppingCart className="w-4 h-4" />
                Dispense
              </button>
              <button
                onClick={() => setActiveView('adjust')}
                className="flex items-center justify-center gap-2 py-2 px-3 border border-[#cbd5e1] text-[#475569] rounded-lg hover:bg-[#f8fafc] text-sm font-medium transition-colors"
                title="Manually adjust stock (wastage, damage, etc)"
              >
                <FiEdit2 className="w-4 h-4" />
                Adjust
              </button>
              <button
                onClick={() => setActiveView('add')}
                className="flex items-center justify-center gap-2 py-2 px-3 border border-[#cbd5e1] text-[#475569] rounded-lg hover:bg-[#f8fafc] text-sm font-medium transition-colors"
                title="Add new batch of stock"
              >
                <FiPlus className="w-4 h-4" />
                Add Stock
              </button>
              <button
                onClick={handleDeleteDrug}
                className="py-2 border border-red-200 text-red-600 rounded-lg hover:bg-red-50 flex items-center justify-center gap-2 text-sm"
                title="Delete drug and all batches"
              >
                <FiTrash2 className="w-4 h-4" />
                Delete
              </button>
            </div>
          </div>
        </>
      ) : activeView === 'adjust' ? (
        <AdjustStockView
          item={{ ...mappedItem, batches: batchesWithSuppliers }}
          onClose={() => setActiveView('overview')}
          onSuccess={() => {
            if (onUpdate) onUpdate();
            fetchBatchesWithSuppliers();
            setActiveView('overview');
          }}
        />
      ) : (
        <AddStockView
          drugId={mappedItem.id}
          drugName={mappedItem.name}
          onClose={() => setActiveView('overview')}
          onSuccess={() => {
            if (onUpdate) onUpdate();
            fetchBatchesWithSuppliers();
            setActiveView('overview');
          }}
        />
      )}

      {deleteModal && (
        <DeleteInventoryModal
          type={deleteModal.type}
          item={deleteModal.item}
          onClose={() => setDeleteModal(null)}
          onSuccess={() => {
            if (deleteModal.type === 'drug') {
              onClose();
            } else {
              if (onUpdate) onUpdate();
              fetchBatchesWithSuppliers();
            }
          }}
        />
      )}

      {showEditDrugModal && (
        <EditDrugModal
          drugId={mappedItem.id}
          isOpen={showEditDrugModal}
          onClose={() => setShowEditDrugModal(false)}
          onSuccess={() => {
            if (onUpdate) onUpdate();
            fetchBatchesWithSuppliers();
            toast.success('Drug information updated');
          }}
        />
      )}
    </div>
  );
}
