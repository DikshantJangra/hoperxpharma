'use client';

import React from 'react';
import { POLine, Supplier } from '@/types/po';
import { MdDelete, MdWarning } from 'react-icons/md';
import { normalizeGSTRate } from '@/utils/gst-utils';

interface LineItemRowProps {
  line: POLine;
  onChange: (updates: Partial<POLine>) => void;
  onRemove: () => void;
  supplier?: Supplier;
}

export default function LineItemRow({ line, onChange, onRemove, supplier }: LineItemRowProps) {
  const formatCurrency = (amount: any) => {
    const val = Number(amount);
    return isNaN(val) ? '₹0.00' : `₹${val.toFixed(2)}`;
  };

  // Get the base unit name based on pack unit
  const getBaseUnit = (packUnit: string): string => {
    const unit = (packUnit || 'Strip').toLowerCase();
    
    // Map pack units to their base units
    const unitMap: Record<string, string> = {
      'strip': 'tablets',
      'bottle': 'ml',
      'tube': 'gm',
      'vial': 'ml',
      'ampoule': 'ml',
      'syringe': 'ml',
      'jar': 'gm',
      'sachet': 'sachets',
      'patch': 'patches',
      'inhaler': 'puffs',
      'pen': 'units',
      'tablet': 'tablets',
      'capsule': 'capsules',
      'piece': 'pieces',
      'unit': 'units',
      'suppository': 'suppositories',
    };

    return unitMap[unit] || unit + 's';
  };

  const handleFieldChange = (field: keyof POLine, value: any) => {
    onChange({ [field]: value });
  };

  // Compute GST-inclusive total for display
  const gstInclusiveTotal = line.lineNet + (line.lineNet * (line.gstPercent || 0)) / 100;

  // Validation warnings
  const warnings: string[] = [];
  if (line.lastPurchasePrice && line.pricePerUnit) {
    // Both lastPurchasePrice and pricePerUnit are now per base unit (per tablet)
    const priceDiff = Math.abs(line.pricePerUnit - line.lastPurchasePrice) / line.lastPurchasePrice;
    if (priceDiff > 0.2) {
      warnings.push(`Price differs from last purchase by ${Math.round(priceDiff * 100)}%`);
    }
  }
  if (line.moq && line.qty < line.moq) {
    warnings.push(`Qty below supplier MOQ (${line.moq})`);
  }

  const hasWarnings = warnings.length > 0;

  return (
    <tr className={`group hover:bg-gray-50 transition-colors ${hasWarnings ? 'bg-yellow-50/50' : ''}`}>
      <td className="px-4 py-3">
        <div>
          <div className="text-sm font-medium text-gray-900">{line.description}</div>
          {line.lastPurchasePrice && (
            <div className="text-xs text-gray-500 mt-0.5">
              Last price: {formatCurrency(line.lastPurchasePrice)} per {getBaseUnit(line.packUnit || 'Strip').slice(0, -1)}
            </div>
          )}
          {hasWarnings && (
            <div className="flex items-center gap-1 mt-1">
              <MdWarning className="h-3 w-3 text-yellow-600" />
              <span className="text-xs text-yellow-700">{warnings[0]}</span>
            </div>
          )}
        </div>
      </td>

      {/* Pack Unit + Size — FIXED (NOT EDITABLE) */}
      <td className="px-4 py-3">
        {(() => {
          const packUnit = line.packUnit || 'Strip';
          const packSize = line.packSize || 10;
          const baseUnit = getBaseUnit(packUnit);
          
          // Check if pack unit is the same as base unit (e.g., Packet, Piece, Tablet)
          const isBaseUnitPack = packUnit.toLowerCase() === baseUnit.slice(0, -1).toLowerCase() || 
                                 ['packet', 'piece', 'tablet', 'capsule', 'unit'].includes(packUnit.toLowerCase());
          
          if (isBaseUnitPack) {
            // For base units, just show the unit name without "of X"
            return (
              <>
                <div className="text-sm font-medium text-gray-700">
                  {packUnit}
                </div>
                <div className="text-[10px] text-gray-400 mt-0.5">
                  {line.qty} {packUnit.toLowerCase()}{line.qty !== 1 ? 's' : ''} total
                </div>
              </>
            );
          } else {
            // For pack units (Strip, Box, Bottle), show "Strip of 10"
            return (
              <>
                <div className="text-sm font-medium text-gray-700">
                  {packUnit} of {packSize}
                </div>
                <div className="text-[10px] text-gray-400 mt-0.5">
                  {line.qty * packSize} {baseUnit} total
                </div>
              </>
            );
          }
        })()}
      </td>

      <td className="px-4 py-3">
        <input
          type="number"
          value={line.qty || ''}
          onChange={(e) => handleFieldChange('qty', e.target.value === '' ? 0 : parseFloat(e.target.value))}
          onFocus={(e) => e.target.select()}
          className="w-20 px-2 py-1.5 text-sm border border-gray-200 rounded bg-transparent focus:bg-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 focus:outline-none transition-all"
          min="1"
        />
        <div className="text-[10px] text-gray-400 mt-0.5">{line.packUnit || 'Strip'}s</div>
      </td>

      <td className="px-4 py-3">
        <div className="relative">
          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 text-sm">₹</span>
          <input
            type="number"
            step="0.01"
            value={line.pricePerUnit || ''}
            onChange={(e) => handleFieldChange('pricePerUnit', e.target.value === '' ? 0 : parseFloat(e.target.value))}
            onFocus={(e) => e.target.select()}
            className="w-28 pl-5 pr-2 py-1.5 text-sm border border-gray-200 rounded bg-transparent focus:bg-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 focus:outline-none transition-all font-medium"
            placeholder="0.00"
          />
        </div>
        <div className="flex items-center justify-between mt-1 px-0.5">
          <div className="text-[10px] text-gray-400">per {getBaseUnit(line.packUnit || 'Strip').slice(0, -1)}</div>
          <label className="flex items-center gap-1 cursor-pointer group">
            <input
              type="checkbox"
              checked={line.isGstInclusive || false}
              onChange={(e) => handleFieldChange('isGstInclusive', e.target.checked)}
              className="w-3 h-3 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
            />
            <span className="text-[10px] text-gray-400 group-hover:text-emerald-600 transition-colors uppercase font-bold tracking-tighter">Incl. GST</span>
          </label>
        </div>
      </td>

      <td className="px-4 py-3">
        <select
          value={line.gstPercent}
          onChange={(e) => handleFieldChange('gstPercent', parseFloat(e.target.value))}
          className="w-20 px-2 py-1.5 text-sm border border-gray-200 rounded bg-transparent focus:bg-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 focus:outline-none transition-all cursor-pointer"
        >
          <option value={0}>0%</option>
          <option value={5}>5%</option>
          <option value={12}>12%</option>
          <option value={18}>18%</option>
          <option value={28}>28%</option>
        </select>
      </td>

      {/* Total: GST-inclusive */}
      <td className="px-4 py-3">
        <div className="text-sm font-semibold text-emerald-700">
          {formatCurrency(gstInclusiveTotal)}
        </div>
        <div className="text-[10px] text-gray-400 mt-0.5">
          excl. GST: {formatCurrency(line.lineNet)}
        </div>
      </td>

      <td className="px-4 py-3">
        <button
          onClick={onRemove}
          className="text-gray-400 hover:text-red-600 p-1.5 rounded hover:bg-red-50 transition-colors"
          title="Remove item"
        >
          <MdDelete className="h-4 w-4" />
        </button>
      </td>
    </tr>
  );
}