'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { tokenManager } from '@/lib/api/client';
import ReceivingTable from '@/components/grn/ReceivingTable';
import ModernReceivingTable from '@/components/grn/ModernReceivingTable';
import POSummaryCard from '@/components/grn/POSummaryCard';
import LiveSummaryPanel from '@/components/grn/LiveSummaryPanel';
import CompletionSummary from '@/components/grn/CompletionSummary';
import AttachmentUploader from '@/components/orders/AttachmentUploader';
import CompactAttachmentUploader from '@/components/grn/CompactAttachmentUploader';
import ValidationModal from '@/components/grn/ValidationModal';
import StatusConfirmationModal from '@/components/grn/StatusConfirmationModal';
import ReceivingBreakdownSummary from '@/components/grn/ReceivingBreakdownSummary';
import POMetadataPanel from '@/components/grn/POMetadataPanel';
import { HiOutlineArrowLeft, HiOutlineCheck, HiOutlineXMark } from 'react-icons/hi2';
import { toast } from 'sonner';
import { grnApi } from '@/lib/api/grn';
import { purchaseOrderApi } from '@/lib/api/purchaseOrders';
import { scanApi } from '@/lib/api/scan';

export default function ReceiveShipmentPage() {
    const params = useParams();
    const router = useRouter();
    const poId = params?.id as string;

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [autoSaving, setAutoSaving] = useState(false);
    const [completing, setCompleting] = useState(false);
    const [canceling, setCanceling] = useState(false);
    const [grn, setGrn] = useState<any>(null);
    const [po, setPO] = useState<any>(null);
    const [showSummary, setShowSummary] = useState(false);
    const [lastSaved, setLastSaved] = useState<Date | null>(null);
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false); // Track unsaved changes
    const [isAutoSaving, setIsAutoSaving] = useState(false); // Track if ANY item is currently saving
    const [isFlushing, setIsFlushing] = useState(false); // Track if we're flushing pending updates before completion
    const [validationErrors, setValidationErrors] = useState<any[]>([]);
    const [showValidationModal, setShowValidationModal] = useState(false);
    const [showStatusModal, setShowStatusModal] = useState(false);
    const [useModernUI, setUseModernUI] = useState(true); // Toggle for new UI
    const [inventoryStatus, setInventoryStatus] = useState<Record<string, any>>({}); // Track inventory status for each drug

    // Invoice details
    const [invoiceNo, setInvoiceNo] = useState('');
    const [invoiceDate, setInvoiceDate] = useState('');
    const [notes, setNotes] = useState('');

    const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

    useEffect(() => {
        initializeGRN();
    }, [poId]);

    // Populate invoice details from GRN when it loads
    useEffect(() => {
        if (grn) {
            if (grn.supplierInvoiceNo) setInvoiceNo(grn.supplierInvoiceNo);
            if (grn.supplierInvoiceDate) {
                // Convert ISO date to YYYY-MM-DD format for input
                const date = new Date(grn.supplierInvoiceDate);
                const formattedDate = date.toISOString().split('T')[0];
                setInvoiceDate(formattedDate);
            } else {
                // Auto-set to today if not already set
                const today = new Date().toISOString().split('T')[0];
                setInvoiceDate(today);
            }
            if (grn.notes) setNotes(grn.notes);
        }
    }, [grn]);

    // NOTE: Time-based draft autosave disabled.
    // Saving now happens explicitly via \"Save Draft\" and via
    // debounced per-item updates + flush on completion to avoid
    // noisy background writes that can surprise the user.

    // DISABLED: Background sync was causing items to re-order
    // The optimistic updates + debounced API calls are sufficient
    // If needed in future, implement smart merging instead of full state replacement
    /*
    useEffect(() => {
        if (!grn) return;

        const syncInterval = setInterval(async () => {
            // Only sync if no pending updates
            if (pendingUpdatesRef.current.size === 0) {
                try {
                    const token = tokenManager.getAccessToken();
                    const response = await fetch(`${apiBaseUrl}/grn/${grn.id}`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    if (response.ok) {
                        const grnData = await response.json();
                        setGrn(grnData.data);
                    }
                } catch (error) {
                    console.error('Background sync error:', error);
                }
            }
        }, 10000); // Sync every 10 seconds when idle

        return () => clearInterval(syncInterval);
    }, [grn?.id]);
    */

    const grnRef = React.useRef<any>(null);
    const isSplitUpdatingRef = React.useRef(false);

    // Keep ref in sync with state for initialization/reloads
    useEffect(() => {
        if (grn) grnRef.current = grn;
    }, [grn]);

    const normalizeItem = (item: any) => {
        if (!item) return item;
        const packSize = Number(item.packSize) || 1;

        const normalized = {
            ...item,
            // Convert BASE UNITS from API to PACKS for UI state
            receivedQty: item.receivedQty !== undefined 
                ? ( (!item.batchNumber || item.batchNumber === 'TBD' || item.batchNumber === '') 
                    ? Number(item.receivedQty) // Fresh PO creation line from API (already in packs count)
                    : (Number(item.receivedQty) / packSize) ) // Full saved draft (in base units)
                : Number(item.orderedQty ?? item.quantity ?? 0),
            freeQty: item.freeQty !== undefined ? (Number(item.freeQty) / packSize) : 0,
            // Ensure orderedQty is recognized as total units
            orderedQty: Number(item.orderedQty ?? item.quantity ?? 0),
            // CRITICAL: Preserve GST and pricing from PO
            gstPercent: Number(item.gstPercent ?? 0),
            unitPrice: Number(item.unitPrice ?? 0),
            discountPercent: Number(item.discountPercent ?? 0),
            mrp: Number(item.mrp ?? 0)
        };

        if (normalized.children && normalized.children.length > 0) {
            normalized.children = normalized.children.map(normalizeItem);
        }
        
        // Debug log to verify GST is preserved
        if (normalized.gstPercent === 0 && item.gstPercent !== 0) {
            console.warn('GST lost during normalization:', { original: item.gstPercent, normalized: normalized.gstPercent });
        }
        
        return normalized;
    };

    const normalizeGRNData = (grnData: any) => {
        if (!grnData || !grnData.items) return grnData;
        return {
            ...grnData,
            items: grnData.items.map(normalizeItem)
        };
    };

    const initializeGRN = async () => {
        setLoading(true);
        try {
            const rawGrnData = await grnApi.createGRN(poId);

            if (rawGrnData) {
                // Debug: Log raw GRN data to verify GST and quantities
                console.log('Raw GRN Data:', {
                    itemCount: rawGrnData.items?.length,
                    sampleItem: rawGrnData.items?.[0] ? {
                        drugId: rawGrnData.items[0].drugId,
                        receivedQty: rawGrnData.items[0].receivedQty,
                        gstPercent: rawGrnData.items[0].gstPercent,
                        unitPrice: rawGrnData.items[0].unitPrice,
                        packSize: rawGrnData.items[0].packSize
                    } : null
                });
                
                const grnData = normalizeGRNData(rawGrnData);
                
                // Debug: Log normalized data
                console.log('Normalized GRN Data:', {
                    itemCount: grnData.items?.length,
                    sampleItem: grnData.items?.[0] ? {
                        drugId: grnData.items[0].drugId,
                        receivedQty: grnData.items[0].receivedQty,
                        gstPercent: grnData.items[0].gstPercent,
                        unitPrice: grnData.items[0].unitPrice,
                        packSize: grnData.items[0].packSize
                    } : null
                });
                
                setGrn(grnData);
                grnRef.current = grnData; // Sync ref immediately

                // Set PO from GRN response if available, otherwise fetch it
                if (grnData.po && grnData.po.items) {
                    setPO(grnData.po);
                } else {
                    // Fallback: fetch PO details separately
                    try {
                        const poData = await purchaseOrderApi.getPOById(poId);
                        if (poData) {
                            setPO(poData);
                        } else {
                            console.error('Failed to fetch PO details');
                        }
                    } catch (poError) {
                        console.error('Error fetching PO:', poError);
                    }
                }

                setLastSaved(new Date());
            } else {
                throw new Error('Failed to create GRN');
            }
        } catch (error) {
            console.error('[ReceiveShipment] Error initializing GRN:', error);
            alert(`Error initializing GRN: ${error instanceof Error ? error.message : 'Unknown error'}`);
            router.push('/orders/pending');
        } finally {
            setLoading(false);
        }
    };

    const handleSaveDraft = async (isAutoSave = false) => {
        if (!hasUnsavedChanges && !isAutoSave) {
            toast.info('No changes to save');
            return;
        }

        setSaving(true);

        const currentGrn = grnRef.current || grn;

        try {
            // 1. Save invoice details
            const payload: any = {
                status: 'IN_PROGRESS',
                supplierInvoiceNo: invoiceNo || '',
                supplierInvoiceDate: invoiceDate ? new Date(invoiceDate).toISOString() : null,
                notes: notes || ''
            };

            await grnApi.updateGRN(currentGrn.id, payload);

            // 2. Save all item changes
            const itemsToSave = currentGrn.items.flatMap((item: any) => {
                if (item.isSplit && item.children) {
                    return item.children;
                }
                return [item];
            });

            const savePromises = itemsToSave.map(async (item: any) => {
                if (!item || !item.id) return true;

                try {
                    const itemPayload: any = {};
                    const packSize = Number(item.packSize) || 1;

                    // Convert pack quantities to base units before sending to API
                    if (item.receivedQty !== undefined && item.receivedQty !== null) {
                        const packsReceived = parseFloat(item.receivedQty) || 0;
                        itemPayload.receivedQty = Math.round(packsReceived * packSize);
                    }
                    if (item.freeQty !== undefined && item.freeQty !== null) {
                        const packsFree = parseFloat(item.freeQty) || 0;
                        itemPayload.freeQty = Math.round(packsFree * packSize);
                    }

                    // Fields that should be saved even if empty (to allow clearing)
                    itemPayload.batchNumber = item.batchNumber ?? '';
                    itemPayload.expiryDate = (item.expiryDate && item.expiryDate !== '') ? item.expiryDate : null;
                    itemPayload.location = item.location ?? '';
                    itemPayload.manufacturerBarcode = item.manufacturerBarcode ?? '';
                    itemPayload.hsnCode = item.hsnCode ?? '';

                    // Price fields (always stored as base unit prices)
                    if (item.mrp !== undefined) itemPayload.mrp = parseFloat(item.mrp) || 0;
                    if (item.unitPrice !== undefined) itemPayload.unitPrice = parseFloat(item.unitPrice) || 0;
                    if (item.discountPercent !== undefined) itemPayload.discountPercent = parseFloat(item.discountPercent) || 0;
                    if (item.gstPercent !== undefined) itemPayload.gstPercent = parseFloat(item.gstPercent) || 0;

                    if (item.discountType) itemPayload.discountType = item.discountType;
                    if (item.isGstInclusive !== undefined) itemPayload.isGstInclusive = item.isGstInclusive;
                    if (item.isDiscountInclusive !== undefined) itemPayload.isDiscountInclusive = item.isDiscountInclusive;

                    await grnApi.updateItem(currentGrn.id, item.id, itemPayload);
                    return true;
                } catch (error) {
                    console.error(`Error saving item ${item.id}:`, error);
                    return false;
                }
            });

            const results = await Promise.all(savePromises);
            const allSucceeded = results.every(res => res === true);

            if (allSucceeded) {
                // Refresh data from server to ensure perfect sync
                const rawGrnData = await grnApi.getGRN(currentGrn.id);
                const grnData = normalizeGRNData(rawGrnData);
                setGrn(grnData);
                grnRef.current = grnData;

                setLastSaved(new Date());
                setHasUnsavedChanges(false);
                toast.success('Draft saved successfully!');
            } else {
                toast.warning('Some items failed to save. Please try again.');
            }
        } catch (error) {
            console.error('Error saving draft:', error);
            toast.error('Failed to save draft');
        } finally {
            setSaving(false);
        }
    };

    // Use a Map to store timeouts for EACH item independently to prevent race conditions
    const updateTimeoutsRef = React.useRef<Map<string, NodeJS.Timeout>>(new Map());
    const pendingUpdatesRef = React.useRef<Set<string>>(new Set());

    const handleItemUpdate = async (itemId: string, updates: any) => {
        // CRITICAL: Block updates if a split operation is currently in flight
        if (isSplitUpdatingRef.current) {
            console.warn('[Update] Blocked: Split operation in progress.');
            return;
        }

        // Define fields that should propagate from parent to children
        const PROPAGATABLE_FIELDS = ['batchNumber', 'expiryDate', 'mrp', 'unitPrice', 'discountPercent', 'discountType', 'gstPercent', 'location', 'manufacturerBarcode', 'hsnCode', 'isGstInclusive', 'isDiscountInclusive'];
        const isPropagatingUpdate = Object.keys(updates).some(key => PROPAGATABLE_FIELDS.includes(key));

        // Optimistic update (immediate UI feedback) with REF update
        setGrn((prevGrn: any) => {
            if (!prevGrn) return null;

            // Use prevGrn to calculate new state
            // Check if this is a parent item that should propagate updates
            const parentItem = prevGrn.items.find((i: any) => i.id === itemId);
            const shouldPropagate = parentItem && parentItem.isSplit && isPropagatingUpdate;

            const updatedItems = prevGrn.items.map((item: any) => {
                // 1. Update the item itself if it matches
                if (item.id === itemId) {
                    return { ...item, ...updates };
                }

                // 2. If this item has children, check if one of the children is the item being updated
                if (item.children && item.children.length > 0) {
                    const childIndex = item.children.findIndex((c: any) => c.id === itemId);
                    if (childIndex !== -1) {
                        // Found the child in this parent's children array
                        const updatedChildren = [...item.children];
                        updatedChildren[childIndex] = { ...updatedChildren[childIndex], ...updates };
                        return { ...item, children: updatedChildren };
                    }
                }

                // 3. Propagate to children if this is a parent item and propagation is enabled
                if (shouldPropagate && item.parentItemId === itemId) {
                    // Only apply updates for propagatable fields
                    const childUpdates: any = {};
                    PROPAGATABLE_FIELDS.forEach(field => {
                        if (updates[field] !== undefined) {
                            childUpdates[field] = updates[field];
                        }
                    });

                    // Note: If we are updating a child here via propagation, we don't need to check 
                    // if it has its own children (grand-children) as that's not supported
                    return { ...item, ...childUpdates };
                }

                // 4. Also propagate to children inside the children array of the parent
                if (shouldPropagate && item.id === itemId && item.children) {
                    const childUpdates: any = {};
                    PROPAGATABLE_FIELDS.forEach(field => {
                        if (updates[field] !== undefined) {
                            childUpdates[field] = updates[field];
                        }
                    });

                    const updatedChildren = item.children.map((child: any) => ({
                        ...child,
                        ...childUpdates
                    }));
                    return { ...item, ...updates, children: updatedChildren };
                }

                return item;
            });

            const newGrnState = { ...prevGrn, items: updatedItems };
            grnRef.current = newGrnState; // CRITICAL: Update ref synchronously
            return newGrnState;
        });

        // Mark as having unsaved changes
        setHasUnsavedChanges(true);
        setLastSaved(null); // Clear last saved indicator
    };

    /**
     * Save all changes before completion
     */
    const flushPendingUpdates = async (): Promise<boolean> => {
        if (!hasUnsavedChanges) {
            return true;
        }

        setIsFlushing(true);
        toast.info('Saving all changes...', { duration: 2000 });

        try {
            await handleSaveDraft(true);
            return true;
        } catch (error) {
            console.error('Error flushing pending updates:', error);
            toast.error('Failed to save pending changes');
            return false;
        } finally {
            setIsFlushing(false);
        }
    };

    // Calculate detailed totals from items (client-side calculation)
    const calculatedTotals = useMemo(() => {
        if (!grn || !grn.items) {
            return {
                grossAmount: 0,
                discountAmount: 0,
                taxableAmount: 0,
                taxAmount: 0,
                totalAmount: 0,
                breakdown: {} as Record<number, { taxable: number, tax: number }>,
                rows: [] as any[]
            };
        }

        let grossAmount = 0;
        let discountAmount = 0;
        let taxableAmount = 0;
        let taxAmount = 0;
        let totalAmount = 0;
        const breakdown: Record<number, { taxable: number, tax: number }> = {};
        const rows: any[] = [];
        const processedIds = new Set<string>();

        const processItem = (item: any) => {
            if (processedIds.has(item.id)) return;
            processedIds.add(item.id);

            // CRITICAL: After recent changes, item.unitPrice is stored as BASE UNIT price (per tablet/ml/gm)
            // receivedQty is in BASE UNITS (e.g., 63 tablets, not 3 strips)
            // packSize is units per pack (e.g., 21 tablets per strip)
            // Financial calculations use BASE UNITS

            const receivedQty = parseFloat(item.receivedQty) || 0; // Received in BASE UNITS (tablets)
            const freeQty = parseFloat(item.freeQty) || 0; // Free in BASE UNITS (tablets)
            const baseUnitPrice = parseFloat(item.unitPrice) || 0; // Per pack unit rate matching computeLineSummary
            const packSize = parseFloat(item.packSize) || 1; // Units per pack
            const discountPercent = parseFloat(item.discountPercent) || 0;
            const gstPercent = parseFloat(item.gstPercent) || 0;
            const discountType = item.discountType || 'BEFORE_GST';
            const poItem = po?.items?.find((pi: any) => pi.id === item.poItemId) || 
                           po?.items?.find((pi: any) => pi.drugId === item.drugId);
            const isGstInclusive = item.isGstInclusive ?? poItem?.isGstInclusive ?? false;
            const isDiscountInclusive = item.isDiscountInclusive ?? poItem?.isDiscountInclusive ?? false;

            // If GST is inclusive, extract the base price (pre-GST)
            const unitPrice = isGstInclusive && gstPercent > 0
                ? baseUnitPrice / (1 + gstPercent / 100)
                : baseUnitPrice;

            // Back-calculate Gross Rate for inclusive discounts
            const grossRate = isDiscountInclusive && discountPercent > 0 
                ? unitPrice / (1 - discountPercent / 100) 
                : unitPrice;

            // To make the formula additive and consistent: (Ex-Tax Gross) - (Ex-Tax Discount) + Tax = Total
            // Note: receivedQty here is interpreted as "Number of Packs" (e.g. 3 strips)
            // so we multiply by packSize to get total base units (e.g. 63 tablets)
            const totalUnits = receivedQty * packSize;
            const itemExTaxGross = totalUnits * grossRate; // Multiply base unit rate by base units

            let itemExTaxDiscount = 0;
            let itemExTaxTaxable = 0;
            let itemTax = 0;
            let itemTotal = 0;

            if (discountType === 'AFTER_GST') {
                // Discount on Tax-Inclusive amount
                const grossTax = itemExTaxGross * (gstPercent / 100);
                const totalInclusive = itemExTaxGross + grossTax;
                const totalDiscount = totalInclusive * (discountPercent / 100);
                itemTotal = totalInclusive - totalDiscount;
                
                itemExTaxTaxable = itemTotal / (1 + gstPercent / 100);
                itemTax = itemTotal - itemExTaxTaxable;
                itemExTaxDiscount = itemExTaxGross - itemExTaxTaxable;
            } else {
                // BEFORE_GST (Standard)
                itemExTaxDiscount = itemExTaxGross * (discountPercent / 100);
                itemExTaxTaxable = itemExTaxGross - itemExTaxDiscount;
                itemTax = itemExTaxTaxable * (gstPercent / 100);
                itemTotal = itemExTaxTaxable + itemTax;
            }

            // Round line-level results to 4 decimals intermediate to avoid rounding creep
            // But final display values to 2.
            const itemTaxableRounded = Math.round(itemExTaxTaxable * 100) / 100;
            const itemTaxRounded = Math.round(itemTax * 100) / 100;
            const itemDiscountRounded = Math.round(itemExTaxDiscount * 100) / 100;
            const itemTotalRounded = Math.round(itemTotal * 100) / 100;
            const itemGrossRounded = Math.round(itemExTaxGross * 100) / 100;

            // SUMMARY UPDATES (Component sum):
            grossAmount += itemGrossRounded;
            discountAmount += itemDiscountRounded;
            taxableAmount += itemTaxableRounded;
            taxAmount += itemTaxRounded;
            totalAmount += itemTotalRounded;

            // Note: For inclusive, Taxable Amount in summary is indeed the stripped base.
            // But for exclusive, it is the discounted price before tax.

            // Add to breakdown
            if (!breakdown[gstPercent]) {
                breakdown[gstPercent] = { taxable: 0, tax: 0 };
            }
            breakdown[gstPercent].taxable += itemTaxableRounded;
            breakdown[gstPercent].tax += itemTaxRounded;

            // Add to itemized rows
            rows.push({
                id: item.id,
                drugId: item.drugId,
                batchNumber: item.batchNumber,
                expiryDate: item.expiryDate,
                receivedQty: totalUnits, // Base units (e.g. 63 tablets)
                freeQty, // Base units (tablets)
                packSize, // Units per pack
                baseUnitPrice, // Price per base unit (per tablet) - stored value
                packPrice: baseUnitPrice * packSize, // Price per pack (for display)
                mrp: item.mrp, // MRP per base unit
                discountPercent,
                gstPercent,
                isGstInclusive,
                gross: itemGrossRounded,
                discount: itemDiscountRounded,
                taxable: itemTaxableRounded,
                tax: itemTaxRounded,
                total: itemTotalRounded,
                // For display
                receivedPacks: receivedQty, // This is the pack quantity (e.g. 3)
                freePacks: Math.round(freeQty / packSize), // Convert base units to packs for display
                totalUnits: totalUnits + freeQty // Total base units including free
            });
        };

        for (const item of grn.items) {
            // Skip parent items that have been split (only count actual batches)
            if (item.isSplit) {
                // If the parent has children in its nested array, process them!
                // This covers the case where children might not be top-level in grn.items
                if (item.children && item.children.length > 0) {
                    item.children.forEach((child: any) => processItem(child));
                }
                continue;
            }

            processItem(item);
        }

        return {
            grossAmount,
            discountAmount,
            taxableAmount,
            taxAmount,
            totalAmount,
            breakdown,
            rows
        };
    }, [grn]);

    const isReadyForCompletion = useMemo(() => {
        if (!invoiceNo || !invoiceDate) return false;
        if (!grn || !grn.items || grn.items.length === 0) return false;

        return grn.items.every((item: any) => {
            if (item.isSplit) {
                if (!item.children || item.children.length === 0) return false;
                return item.children.every((c: any) =>
                    (c.receivedQty || 0) > 0 &&
                    c.batchNumber &&
                    c.batchNumber !== 'TBD' &&
                    c.expiryDate &&
                    (c.mrp || 0) > 0
                );
            }
            return (item.receivedQty || 0) > 0 &&
                item.batchNumber &&
                item.batchNumber.trim() !== '' &&
                item.batchNumber !== 'TBD' &&
                item.expiryDate &&
                (item.mrp || 0) > 0;
        });
    }, [grn?.items, invoiceNo, invoiceDate]);


    const handleBatchSplit = async (itemId: string, splitData: any[]) => {
        try {
            isSplitUpdatingRef.current = true; // LOCK state updates
            const currentItems = (grnRef.current || grn)?.items || [];
            const item = currentItems.find((i: any) => i.id === itemId);

            // CRITICAL: If the item is already split, clear all pending update timeouts for its children
            // to prevent "GRN item not found" 404 errors when an old child ID is sent to the API.
            if (item && item.isSplit && item.children) {
                item.children.forEach((child: any) => {
                    const timeout = updateTimeoutsRef.current.get(child.id);
                    if (timeout) {
                        clearTimeout(timeout);
                        updateTimeoutsRef.current.delete(child.id);
                        pendingUpdatesRef.current.delete(child.id);
                    }
                });

                toast.info('Adjusting existing split...');
                // Delete existing batches sequentially to avoid race conditions
                for (const child of item.children) {
                    try {
                        await grnApi.deleteBatch(grn.id, child.id);
                    } catch (e) {
                        console.warn(`Failed to delete child batch ${child.id}, might already be gone.`);
                    }
                }
            }

            // Clear parent timeout too
            const parentTimeout = updateTimeoutsRef.current.get(itemId);
            if (parentTimeout) {
                clearTimeout(parentTimeout);
                updateTimeoutsRef.current.delete(itemId);
                pendingUpdatesRef.current.delete(itemId);
            }

            await grnApi.splitBatch(grn.id, itemId, splitData);

            toast.success(`Batch distribution updated successfully!`);

            // Refresh GRN data
            const rawGrnData = await grnApi.getGRN(grn.id);
            const grnData = normalizeGRNData(rawGrnData);
            setGrn(grnData);
            grnRef.current = grnData; // Sync ref
        } catch (error: any) {
            console.error('Error splitting batch:', error);
            toast.error(error.message || 'Failed to split batch');
        } finally {
            isSplitUpdatingRef.current = false; // UNLOCK state updates
        }
    };

    const handleDiscrepancy = async (itemId: string, discrepancyData: any) => {
        try {
            await grnApi.addDiscrepancy(grn.id, discrepancyData);

            // Refresh GRN data
            const rawGrnData = await grnApi.getGRN(grn.id);
            const grnData = normalizeGRNData(rawGrnData);
            setGrn(grnData);
            grnRef.current = grnData; // Sync ref
        } catch (error) {
            console.error('Error recording discrepancy:', error);
        }
    };

    const handleDeleteBatch = async (itemId: string) => {
        try {
            await grnApi.deleteBatch(grn.id, itemId);

            toast.success('Batch deleted successfully');
            // Refresh GRN data
            const rawGrnData = await grnApi.getGRN(grn.id);
            const grnData = normalizeGRNData(rawGrnData);
            setGrn(grnData);
            grnRef.current = grnData; // Sync ref
        } catch (error) {
            console.error('Error deleting batch:', error);
            toast.error('Failed to delete batch');
        }
    };

    const validateGRN = () => {
        const errors: any[] = [];
        const currentGrn = grnRef.current || grn;

        // Invoice validation
        if (!invoiceNo || invoiceNo.trim() === '') {
            errors.push({ field: 'invoiceNo', message: 'Supplier invoice number is required' });
        }
        if (!invoiceDate) {
            errors.push({ field: 'invoiceDate', message: 'Invoice date is required' });
        }

        // Item validation
        if (currentGrn && currentGrn.items) {
            // Flatten items to include children of split batches
            const allItems = currentGrn.items.flatMap((item: any) =>
                item.isSplit && item.children ? item.children : [item]
            );

            // Check for empty or TBD batch numbers
            const invalidBatchItems = allItems.filter((item: any) => 
                !item.batchNumber || item.batchNumber === 'TBD' || item.batchNumber.trim() === ''
            );
            if (invalidBatchItems.length > 0) {
                errors.push({
                    field: 'batchNumber',
                    message: `${invalidBatchItems.length} item(s) have missing batch numbers. Please enter batch numbers for all items.`,
                    itemId: invalidBatchItems[0].id,
                    drugName: 'Multiple items'
                });
            }

            allItems.forEach((item: any) => {
                // Skip validation for parent items that are split (already handled by flatMap logic above, but safety check)
                if (item.isSplit) return;

                const drugName = getDrugName(item.drugId);

                if (!item.expiryDate) {
                    errors.push({
                        field: 'expiryDate',
                        message: 'Expiry date is required',
                        itemId: item.id,
                        drugName
                    });
                } else {
                    const expiryDate = new Date(item.expiryDate);
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);

                    if (expiryDate.getFullYear() === 1970) {
                        errors.push({
                            field: 'expiryDate',
                            message: 'Expiry date is required',
                            itemId: item.id,
                            drugName
                        });
                    } else if (expiryDate < today) {
                        errors.push({
                            field: 'expiryDate',
                            message: 'Expiry date must be in the future',
                            itemId: item.id,
                            drugName
                        });
                    }
                }

                if (!item.mrp || item.mrp <= 0) {
                    errors.push({
                        field: 'mrp',
                        message: 'MRP must be greater than 0',
                        itemId: item.id,
                        drugName
                    });
                }
            });

            // At least one item must be received
            const totalReceived = currentGrn.items.reduce((sum: number, item: any) => sum + (item.receivedQty || 0), 0);
            if (totalReceived === 0) {
                errors.push({ field: 'receivedQty', message: 'At least one item must be received (Received Qty > 0)' });
            }
        }

        return errors;
    };

    const getDrugName = (drugId: string) => {
        if (!po || !po.items) return 'Unknown';
        const poItem = po.items.find((pi: any) => pi.drugId === drugId);
        if (!poItem || !poItem.drug) return 'Unknown';
        return `${poItem.drug.name}${poItem.drug.strength ? ` ${poItem.drug.strength}` : ''}`;
    };

    // Calculate recommended status based on quantities
    const calculateRecommendedStatus = (): 'COMPLETED' | 'PARTIALLY_RECEIVED' => {
        if (!grn || !grn.items) return 'PARTIALLY_RECEIVED';

        const allFullyReceived = grn.items.every((item: any) => {
            // For split items, check children
            if (item.isSplit && item.children) {
                const totalChildReceived = item.children.reduce((sum: number, child: any) =>
                    sum + (Number(child.receivedQty) || 0), 0
                );
                return totalChildReceived === item.orderedQty;
            }
            // For regular items
            return Number(item.receivedQty) === item.orderedQty;
        });

        return allFullyReceived ? 'COMPLETED' : 'PARTIALLY_RECEIVED';
    };

    // Calculate total quantities
    const calculateTotals = () => {
        if (!grn || !grn.items) return { totalOrdered: 0, totalReceived: 0 };

        let totalOrdered = 0;
        let totalReceived = 0;

        grn.items.forEach((item: any) => {
            totalOrdered += item.orderedQty || 0;

            if (item.isSplit && item.children) {
                totalReceived += item.children.reduce((sum: number, child: any) =>
                    sum + (Number(child.receivedQty) || 0), 0
                );
            } else {
                totalReceived += Number(item.receivedQty) || 0;
            }
        });

        return { totalOrdered, totalReceived };
    };

    const handleCompleteClick = async () => {
        // Check for unsaved changes and save them first
        if (hasUnsavedChanges) {
            toast.info('Saving your changes first...', { duration: 2000 });
            const flushSuccess = await flushPendingUpdates();
            if (!flushSuccess) {
                toast.error('Failed to save changes. Please try again.');
                return;
            }
            // Small delay to ensure state is consistent
            await new Promise(resolve => setTimeout(resolve, 100));
        }

        // Validate before showing barcode enrollment
        const errors = validateGRN();
        if (errors.length > 0) {
            setValidationErrors(errors);
            setShowValidationModal(true);
            return;
        }
        // If validation passes, show status confirmation
        setShowStatusModal(true);
    };

    // Barcode enrollment removed (handled inline in table)

    const handleComplete = async (targetStatus?: 'COMPLETED' | 'PARTIALLY_RECEIVED', paymentStatus?: 'PAID' | 'UNPAID') => {
        setSaving(true);
        setCompleting(true);
        setShowStatusModal(false);
        
        const toastId = toast.loading('Completing GRN and updating inventory...');
        
        try {
            await grnApi.completeGRN(grn.id, {
                supplierInvoiceNo: invoiceNo,
                supplierInvoiceDate: invoiceDate || null,
                targetStatus,
                paymentStatus: paymentStatus || 'UNPAID', // Default to UNPAID if not specified
                ...(notes.trim() ? { notes: notes.trim() } : {})
            });

            toast.success('Order received successfully! Inventory updated.', { id: toastId });
            setTimeout(() => router.push('/orders/received'), 1000);
        } catch (error: any) {
            console.error('Error completing GRN:', error);
            
            // Check if it's a timeout or network error
            const isTimeout = error?.message?.includes('timeout') || 
                            error?.code === 'ECONNABORTED' ||
                            error?.message?.includes('Network Error');
            
            // Check if GRN is already completed (idempotent success)
            const isAlreadyCompleted = error?.response?.data?.message?.includes('already completed') ||
                                      error?.response?.status === 400 && 
                                      error?.response?.data?.message?.includes('already');
            
            if (isAlreadyCompleted) {
                // GRN was already completed - treat as success
                toast.success('Order already completed. Redirecting...', { id: toastId });
                setTimeout(() => router.push('/orders/received'), 1000);
            } else if (isTimeout) {
                // Timeout - ask user to refresh
                toast.warning(
                    'Request is taking longer than expected. Please refresh the page to check if the order was completed.',
                    { 
                        id: toastId,
                        duration: 8000,
                        action: {
                            label: 'Refresh',
                            onClick: () => window.location.reload()
                        }
                    }
                );
                setCompleting(false);
            } else {
                // Actual error
                toast.error(
                    error?.response?.data?.message || 'Failed to complete GRN. Please try again.',
                    { id: toastId }
                );
                setCompleting(false);
            }
        } finally {
            setSaving(false);
        }
    };

    const handleCancel = async (skipConfirm = false) => {
        if (!skipConfirm && !confirm('Are you sure you want to cancel this receiving process?')) {
            return;
        }

        setCanceling(true);
        try {
            await grnApi.discardDraft(grn.id, {});
            toast.success('Draft discarded successfully');
        } catch (error: any) {
            console.error('Error cancelling GRN:', error);
            toast.warning('Could not delete draft, but navigating away');
        } finally {
            // Always navigate away regardless of API success/failure
            router.push('/orders/pending');
        }
    };



    const formatCurrency = (amount: any) => {
        const num = Number(amount);
        return isNaN(num) ? '0.00' : num.toFixed(2);
    };

    if (loading) {
        return (
            <div className="p-6">
                <div className="animate-pulse">
                    <div className="h-8 bg-gray-200 rounded w-1/4 mb-4"></div>
                    <div className="h-64 bg-gray-200 rounded"></div>
                </div>
            </div>
        );
    }

    if (!grn || !po) {
        return null;
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-gray-50 via-blue-50/30 to-gray-50">
            <div className="max-w-[1920px] mx-auto h-screen flex flex-col">
                {/* Fixed Top Section: Header */}
                <div className="bg-white/95 backdrop-blur-md border-b border-gray-200 px-6 py-4 sticky top-0 z-50 shadow-sm">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                            <button
                                onClick={() => {
                                    if (confirm('Do you want to discard this draft? Click OK to Discard (Delete), Cancel to Keep Draft.')) {
                                        handleCancel(true);
                                    } else {
                                        router.push('/orders/pending');
                                    }
                                }}
                                className="w-10 h-10 flex items-center justify-center bg-white border border-gray-200 rounded-xl text-gray-400 hover:text-gray-900 hover:border-gray-300 hover:shadow-md transition-all group"
                            >
                                <HiOutlineArrowLeft className="h-5 w-5 transform group-hover:-translate-x-1 transition-transform" />
                            </button>

                            <div>
                                <h1 className="text-2xl font-bold text-gray-900 tracking-tight leading-none">Receive Shipment</h1>
                                <div className="flex items-center gap-2 mt-1.5">
                                    <span className="px-2 py-0.5 bg-blue-50 text-blue-700 text-[10px] font-semibold uppercase rounded-md tracking-wider">PO #{po.poNumber}</span>
                                    <span className="text-gray-400">•</span>
                                    <span className="text-sm font-medium text-gray-600">{po.supplier.name}</span>
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-3">
                            {/* Save Status */}
                            <div className={`flex items-center gap-2 pr-4 border-r border-gray-200 mr-2 transition-opacity`}>
                                {hasUnsavedChanges ? (
                                    <div className="flex items-center gap-2 text-yellow-600">
                                        <div className="w-2 h-2 bg-yellow-500 rounded-full animate-pulse"></div>
                                        <span className="text-xs font-semibold uppercase tracking-widest">Unsaved Changes</span>
                                    </div>
                                ) : lastSaved ? (
                                    <div className="flex items-center gap-2 text-emerald-600">
                                        <HiOutlineCheck className="w-5 h-5" />
                                        <span className="text-xs font-semibold uppercase tracking-widest">
                                            Saved {lastSaved.toLocaleTimeString()}
                                        </span>
                                    </div>
                                ) : null}
                            </div>

                            {/* Action Buttons */}
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => handleCancel(false)}
                                    disabled={completing || canceling || saving}
                                    className="h-11 px-5 border-2 border-transparent text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl font-semibold text-sm transition-all disabled:opacity-50"
                                >
                                    {canceling ? 'Discarding...' : 'Discard'}
                                </button>

                                <button
                                    onClick={() => handleSaveDraft(false)}
                                    disabled={saving || completing || !hasUnsavedChanges}
                                    className="h-11 px-6 border-2 border-gray-200 text-gray-700 hover:border-gray-900 rounded-xl font-semibold text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {saving ? 'Saving...' : 'Save Draft'}
                                </button>

                                <button
                                    onClick={handleCompleteClick}
                                    disabled={saving || completing || isFlushing || !isReadyForCompletion}
                                    className={`h-11 px-8 shadow-lg rounded-xl font-semibold text-sm transition-all flex items-center gap-2 ${isReadyForCompletion ? 'bg-emerald-600 text-white shadow-emerald-500/20 hover:bg-emerald-700 active:scale-95' : 'bg-gray-100 text-gray-400 cursor-not-allowed shadow-none border border-gray-200'}`}
                                >
                                    {isFlushing || completing || saving ? (
                                        <>
                                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                            Processing...
                                        </>
                                    ) : (
                                        <>
                                            <HiOutlineCheck className="h-5 w-5" />
                                            Complete Order
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Main Content Area - 2 Column Layout */}
                <div className="flex-1 overflow-hidden">
                    <div className="h-full grid grid-cols-1 lg:grid-cols-12 gap-0">
                        {/* Left Column - Main Content (Scrollable) */}
                        <div className="lg:col-span-8 overflow-y-auto bg-gray-50/50">
                            <div className="p-6 space-y-6">
                                {/* Step 1: Invoice Details */}
                                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                                    <div className="px-6 py-4 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-gray-200">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-sm">
                                                1
                                            </div>
                                            <div>
                                                <h2 className="text-base font-bold text-gray-900">Invoice Details</h2>
                                                <p className="text-xs text-gray-600 mt-0.5">Enter supplier invoice information</p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="p-6">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                                            <div className="space-y-1.5">
                                                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider ml-1">
                                                    Invoice Number *
                                                </label>
                                                <input
                                                    type="text"
                                                    value={invoiceNo}
                                                    onChange={(e) => setInvoiceNo(e.target.value)}
                                                    className="w-full h-11 px-4 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all font-medium text-gray-900"
                                                    placeholder="e.g. INV/24/1001"
                                                />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider ml-1">
                                                    Invoice Date *
                                                </label>
                                                <input
                                                    type="date"
                                                    value={invoiceDate}
                                                    onChange={(e) => setInvoiceDate(e.target.value)}
                                                    className="w-full h-11 px-4 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all font-medium text-gray-900"
                                                />
                                            </div>
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider ml-1">
                                                Receiving Notes
                                            </label>
                                            <textarea
                                                value={notes}
                                                onChange={(e) => setNotes(e.target.value)}
                                                rows={2}
                                                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all font-medium text-gray-900"
                                                placeholder="Mention any damage, shortages or instructions..."
                                            />
                                        </div>

                                        {/* Attachments */}
                                        <div className="mt-4 pt-4 border-t border-gray-100">
                                            <h3 className="text-xs font-semibold text-gray-700 uppercase tracking-wider mb-3">
                                                Attachments
                                            </h3>
                                            {Array.isArray((po as any).attachments) && (po as any).attachments.length > 0 && (
                                                <div className="mb-3">
                                                    <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-2">
                                                        From PO
                                                    </p>
                                                    <div className="space-y-2">
                                                        {(po as any).attachments.map((att: any) => (
                                                            <div
                                                                key={att.id}
                                                                className="flex items-center justify-between px-3 py-2 bg-blue-50 rounded-lg border border-blue-100 text-xs"
                                                            >
                                                                <span className="truncate max-w-[200px] text-gray-700">
                                                                    {att.fileName || 'Attachment'}
                                                                </span>
                                                                {att.url && (
                                                                    <a
                                                                        href={att.url}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        className="text-blue-600 hover:underline ml-2 whitespace-nowrap font-medium"
                                                                    >
                                                                        View
                                                                    </a>
                                                                )}
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                            <CompactAttachmentUploader
                                                poId={grn?.id}
                                                attachments={grn?.attachments || []}
                                                apiEndpoint="grn-attachments"
                                                onUpload={(attachment) => {
                                                    setGrn((prev: any) => ({
                                                        ...prev,
                                                        attachments: [...(prev.attachments || []), attachment]
                                                    }));
                                                }}
                                                onRemove={(attachmentId) => {
                                                    setGrn((prev: any) => ({
                                                        ...prev,
                                                        attachments: (prev.attachments || []).filter((att: any) => att.id !== attachmentId)
                                                    }));
                                                }}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Step 2: Items Table */}
                                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                                    <div className="px-6 py-4 bg-gradient-to-r from-emerald-50 to-teal-50 border-b border-gray-200">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-sm">
                                                2
                                            </div>
                                            <div>
                                                <h2 className="text-base font-bold text-gray-900">Verify & Receive Items</h2>
                                                <p className="text-xs text-gray-600 mt-0.5">Check quantities, batches, and expiry dates</p>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="p-4">
                                        <ModernReceivingTable
                                            items={grn.items}
                                            poItems={po?.items || []}
                                            onItemUpdate={handleItemUpdate}
                                            onBatchSplit={handleBatchSplit}
                                        />
                                    </div>
                                </div>

                                {/* Step 3: Complete Breakdown */}
                                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                                    <div className="px-6 py-4 bg-gradient-to-r from-purple-50 to-pink-50 border-b border-gray-200">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center font-bold text-sm">
                                                3
                                            </div>
                                            <div>
                                                <h2 className="text-base font-bold text-gray-900">Complete Breakdown</h2>
                                                <p className="text-xs text-gray-600 mt-0.5">Quick summary of what will be recorded</p>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="p-6">
                                        {calculatedTotals.rows.length > 0 ? (
                                            <div className="space-y-4">
                                                {/* Compact Table */}
                                                <div className="overflow-x-auto">
                                                    <table className="w-full text-xs">
                                                        <thead className="bg-gray-50 border-b-2 border-gray-200">
                                                            <tr>
                                                                <th className="px-3 py-2 text-left font-bold text-gray-700">#</th>
                                                                <th className="px-3 py-2 text-left font-bold text-gray-700">Item</th>
                                                                <th className="px-3 py-2 text-center font-bold text-gray-700">Batch</th>
                                                                <th className="px-3 py-2 text-right font-bold text-gray-700">Units</th>
                                                                <th className="px-3 py-2 text-right font-bold text-gray-700">MRP</th>
                                                                <th className="px-3 py-2 text-right font-bold text-gray-700">Rate</th>
                                                                <th className="px-3 py-2 text-right font-bold text-gray-700">Disc%</th>
                                                                <th className="px-3 py-2 text-right font-bold text-gray-700">GST%</th>
                                                                <th className="px-3 py-2 text-right font-bold text-gray-700">Amount</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-gray-100">
                                                            {calculatedTotals.rows.map((row: any, idx: number) => {
                                                                const poItem = po?.items?.find((pi: any) => pi.drugId === row.drugId);
                                                                const drugName = poItem?.drug ? `${poItem.drug.name}${poItem.drug.strength ? ` ${poItem.drug.strength}` : ''}` : 'Unknown';
                                                                
                                                                // Get proper unit names
                                                                const packUnit = poItem?.packUnit || 'Strip';
                                                                const baseUnit = poItem?.drug?.baseUnit || 'Tablet';
                                                                
                                                                // Format unit names (lowercase for singular, add 's' for plural)
                                                                const formatUnit = (unit: string, count: number) => {
                                                                    const lowerUnit = unit.toLowerCase();
                                                                    return count === 1 ? lowerUnit : `${lowerUnit}s`;
                                                                };

                                                                return (
                                                                    <tr key={row.id} className="hover:bg-gray-50 transition-colors">
                                                                        <td className="px-3 py-3 text-gray-500 font-medium">{idx + 1}</td>
                                                                        <td className="px-3 py-3">
                                                                            <div className="font-semibold text-gray-900">{drugName}</div>
                                                                            <div className="text-[10px] text-gray-500 mt-0.5">Exp: {new Date(row.expiryDate).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</div>
                                                                        </td>
                                                                        <td className="px-3 py-3 text-center">
                                                                            <span className="font-mono text-xs font-bold text-gray-700">{row.batchNumber}</span>
                                                                        </td>
                                                                        <td className="px-3 py-3 text-right">
                                                                            <div className="font-bold text-blue-700">
                                                                                {row.receivedPacks} {formatUnit(packUnit, row.receivedPacks)}
                                                                            </div>
                                                                            <div className="text-[10px] text-gray-500 font-medium">({row.receivedQty} {formatUnit(baseUnit, row.receivedQty)})</div>
                                                                            {row.freePacks > 0 && <div className="text-[10px] text-emerald-600 font-semibold">+{row.freePacks} free {formatUnit(packUnit, row.freePacks)}</div>}
                                                                        </td>
                                                                        <td className="px-3 py-3 text-right">
                                                                            <div className="font-semibold text-gray-900">₹{formatCurrency(row.mrp * row.packSize)}</div>
                                                                            <div className="flex flex-col text-[9px]">
                                                                                <span className="text-gray-400">per {packUnit.toLowerCase()}</span>
                                                                                <span className="text-gray-400 font-medium">₹{formatCurrency(row.mrp)}/{baseUnit.toLowerCase()}</span>
                                                                            </div>
                                                                        </td>
                                                                        <td className="px-3 py-3 text-right">
                                                                            <div className="font-semibold text-gray-700">₹{formatCurrency(row.packPrice)}</div>
                                                                            <div className="flex flex-col text-[9px]">
                                                                                <span className="text-gray-400">per {packUnit.toLowerCase()}</span>
                                                                                <span className="text-blue-600 font-bold">₹{Number(row.baseUnitPrice).toFixed(3)}/{baseUnit.toLowerCase()}</span>
                                                                            </div>
                                                                        </td>
                                                                        <td className="px-3 py-3 text-right font-medium text-gray-600">{row.discountPercent}%</td>
                                                                        <td className="px-3 py-3 text-right font-medium text-gray-600">{row.gstPercent}%</td>
                                                                        <td className="px-3 py-3 text-right font-bold text-gray-900">₹{formatCurrency(row.total)}</td>
                                                                    </tr>
                                                                );
                                                            })}
                                                        </tbody>
                                                        <tfoot className="bg-gradient-to-r from-emerald-50 to-teal-50 border-t-2 border-emerald-200">
                                                            <tr>
                                                                <td colSpan={3} className="px-3 py-3 text-right font-bold text-gray-700 uppercase tracking-wider">Total Received:</td>
                                                                <td className="px-3 py-3 text-right">
                                                                    <div className="font-bold text-blue-700">
                                                                        {calculatedTotals.rows.reduce((sum: number, r: any) => sum + r.receivedPacks, 0)} items
                                                                    </div>
                                                                    <div className="text-[10px] text-gray-500 font-medium">
                                                                        ({calculatedTotals.rows.reduce((sum: number, r: any) => sum + r.receivedQty, 0)} total units)
                                                                    </div>
                                                                </td>
                                                                <td colSpan={4} className="px-3 py-3 text-right text-[11px] text-gray-600">
                                                                    <div className="flex flex-col gap-0.5">
                                                                        <div className="flex justify-end gap-2">
                                                                            <span>Item Total (Rate × Qty):</span>
                                                                            <span className="font-bold">₹{formatCurrency(calculatedTotals.grossAmount)}</span>
                                                                        </div>
                                                                        {calculatedTotals.discountAmount > 0 && (
                                                                            <div className="flex justify-end gap-2 text-red-600">
                                                                                <span>Total Discount:</span>
                                                                                <span className="font-bold">-₹{formatCurrency(calculatedTotals.discountAmount)}</span>
                                                                            </div>
                                                                        )}
                                                                        <div className="flex justify-end gap-2 text-blue-600">
                                                                            <span>Total GST:</span>
                                                                            <span className="font-bold">+₹{formatCurrency(calculatedTotals.taxAmount)}</span>
                                                                        </div>
                                                                    </div>
                                                                </td>
                                                                <td className="px-3 py-3 text-right border-l border-emerald-100">
                                                                    <div className="text-lg font-bold text-emerald-700">₹{formatCurrency(calculatedTotals.totalAmount)}</div>
                                                                    <div className="text-[10px] text-emerald-600 uppercase font-bold tracking-wider">Final Payable</div>
                                                                </td>
                                                            </tr>
                                                        </tfoot>
                                                    </table>
                                                </div>

                                                {/* GST Summary */}
                                                {Object.keys(calculatedTotals.breakdown).length > 0 && (
                                                    <div className="bg-indigo-50 rounded-xl border border-indigo-200 p-4">
                                                        <h4 className="text-xs font-bold text-indigo-900 uppercase tracking-wider mb-2">GST Summary</h4>
                                                        <div className="grid grid-cols-3 gap-3 text-xs">
                                                            {Object.entries(calculatedTotals.breakdown).map(([rate, values]: [string, any]) => (
                                                                <div key={rate} className="bg-white rounded-lg p-2 border border-indigo-100">
                                                                    <div className="text-[10px] text-gray-500 font-semibold">{rate}% GST</div>
                                                                    <div className="font-bold text-indigo-700 mt-1">₹{formatCurrency(values.tax)}</div>
                                                                    <div className="text-[9px] text-gray-400">on ₹{formatCurrency(values.taxable)}</div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="text-center py-12">
                                                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
                                                    <HiOutlineCheck className="w-8 h-8 text-gray-400" />
                                                </div>
                                                <p className="text-sm text-gray-500 font-medium">No items received yet</p>
                                                <p className="text-xs text-gray-400 mt-1">Start receiving items to see the breakdown</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Right Sidebar - Summary & Context (Scrollable) */}
                        <div className="lg:col-span-4 overflow-y-auto bg-gradient-to-b from-gray-100/50 to-gray-50 border-l border-gray-200">
                            <div className="p-6 space-y-6">
                                {/* PO Metadata */}
                                <POMetadataPanel po={po} />

                                {/* Financial Summary */}
                                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                                    <div className="px-6 py-4 bg-gradient-to-r from-emerald-50 to-teal-50 border-b border-gray-200">
                                        <h3 className="text-sm font-bold text-gray-900">Financial Summary</h3>
                                        <p className="text-xs text-gray-600 mt-0.5">Total amount to be paid</p>
                                    </div>
                                    <div className="p-6 space-y-3">
                                        <div className="flex justify-between items-center">
                                            <span className="text-sm text-gray-600">Gross Amount</span>
                                            <span className="text-sm font-medium text-gray-900">{formatCurrency(calculatedTotals.grossAmount)}</span>
                                        </div>
                                        <div className="flex justify-between items-center">
                                            <span className="text-sm text-gray-600">Discount</span>
                                            <span className="text-sm font-medium text-red-600">- {formatCurrency(calculatedTotals.discountAmount)}</span>
                                        </div>
                                        <div className="flex justify-between items-center pt-2 border-t border-gray-100">
                                            <span className="text-sm font-medium text-gray-700">Taxable Amount</span>
                                            <span className="text-sm font-semibold text-gray-900">
                                                {formatCurrency(calculatedTotals.taxableAmount)}
                                            </span>
                                        </div>
                                        <div className="flex justify-between items-center">
                                            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                                                {calculatedTotals.rows.every(r => r.isGstInclusive) ? 'GST (Included)' : 'GST (Estimated)'}
                                            </span>
                                            <span className="text-sm font-medium text-gray-900">+ {formatCurrency(calculatedTotals.taxAmount)}</span>
                                        </div>
                                        <div className="flex justify-between items-center pt-3 border-t-2 border-emerald-100">
                                            <span className="text-base font-bold text-emerald-900">Grand Total</span>
                                            <span className="text-2xl font-bold text-emerald-700">{formatCurrency(calculatedTotals.totalAmount)}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* What Will Happen */}
                                <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl shadow-sm border border-blue-200 overflow-hidden">
                                    <div className="px-6 py-4 border-b border-blue-200 bg-blue-100/50">
                                        <h3 className="text-sm font-bold text-blue-900 flex items-center gap-2">
                                            <HiOutlineCheck className="h-5 w-5" />
                                            What Will Happen
                                        </h3>
                                    </div>
                                    <div className="p-6">
                                        <ul className="space-y-3 text-sm text-blue-900">
                                            <li className="flex items-start gap-3">
                                                <span className="w-5 h-5 rounded-full bg-blue-200 flex items-center justify-center flex-shrink-0 mt-0.5">
                                                    <span className="text-blue-700 text-xs font-bold">✓</span>
                                                </span>
                                                <span><strong>{grn.items.filter((i: any) => !i.isSplit).length} batches</strong> will be added to inventory</span>
                                            </li>
                                            <li className="flex items-start gap-3">
                                                <span className="w-5 h-5 rounded-full bg-blue-200 flex items-center justify-center flex-shrink-0 mt-0.5">
                                                    <span className="text-blue-700 text-xs font-bold">✓</span>
                                                </span>
                                                <span>PO <strong>{po.poNumber}</strong> marked as received</span>
                                            </li>
                                            <li className="flex items-start gap-3">
                                                <span className="w-5 h-5 rounded-full bg-blue-200 flex items-center justify-center flex-shrink-0 mt-0.5">
                                                    <span className="text-blue-700 text-xs font-bold">✓</span>
                                                </span>
                                                <span>Invoice <strong>{invoiceNo || 'pending'}</strong> recorded</span>
                                            </li>
                                            <li className="flex items-start gap-3">
                                                <span className="w-5 h-5 rounded-full bg-blue-200 flex items-center justify-center flex-shrink-0 mt-0.5">
                                                    <span className="text-blue-700 text-xs font-bold">✓</span>
                                                </span>
                                                <span><strong>{formatCurrency(calculatedTotals.totalAmount)}</strong> added to accounts</span>
                                            </li>
                                            <li className="flex items-start gap-3">
                                                <span className="w-5 h-5 rounded-full bg-blue-200 flex items-center justify-center flex-shrink-0 mt-0.5">
                                                    <span className="text-blue-700 text-xs font-bold">✓</span>
                                                </span>
                                                <span>Items available for sale immediately</span>
                                            </li>
                                        </ul>
                                    </div>
                                </div>

                                {/* Progress Summary */}
                                <LiveSummaryPanel
                                    totalItems={grn.items.filter((i: any) => !i.isSplit).length}
                                    verifiedItems={grn.items.filter((i: any) => !i.isSplit && i.receivedQty > 0 && i.batchNumber && i.batchNumber !== 'TBD').length}
                                    totalValue={calculatedTotals.totalAmount}
                                    showFinancials={false}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {showSummary && (
                    <CompletionSummary
                        grn={{
                            ...grn,
                            totals: {
                                subtotal: calculatedTotals.taxableAmount,
                                taxAmount: calculatedTotals.taxAmount,
                                total: calculatedTotals.totalAmount
                            }
                        }}
                        po={po}
                        onConfirm={handleComplete}
                        onCancel={() => setShowSummary(false)}
                        saving={saving}
                    />
                )}

                {/* Validation Modal */}
                {showValidationModal && (
                    <ValidationModal
                        errors={validationErrors}
                        onClose={() => setShowValidationModal(false)}
                    />
                )}

                {/* Status Confirmation Modal */}
                {showStatusModal && (() => {
                    const { totalOrdered, totalReceived } = calculateTotals();
                    const recommendedStatus = calculateRecommendedStatus();
                    const hasShortages = totalReceived !== totalOrdered;

                    return (
                        <StatusConfirmationModal
                            isOpen={showStatusModal}
                            onClose={() => setShowStatusModal(false)}
                            onConfirm={handleComplete}
                            currentStatus={grn?.status || 'DRAFT'}
                            recommendedStatus={recommendedStatus}
                            invoiceNo={invoiceNo}
                            invoiceDate={invoiceDate}
                            totalOrdered={totalOrdered}
                            totalReceived={totalReceived}
                            hasShortages={hasShortages}
                            isSubmitting={saving}
                        />
                    );
                })()}
            </div>
        </div>
    );
}
