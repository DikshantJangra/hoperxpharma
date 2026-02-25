'use client';

import React, { useState } from 'react';
import { MdLocationOn, MdCalendarToday, MdKeyboardArrowDown, MdKeyboardArrowUp } from 'react-icons/md';

interface DeliveryCardProps {
  storeAddress: string;
  deliveryDate: string;
  notes: string;
  onDeliveryDateChange: (date: string) => void;
  onNotesChange: (notes: string) => void;
}

export default function DeliveryCard({
  storeAddress,
  deliveryDate,
  notes,
  onDeliveryDateChange,
  onNotesChange,
}: DeliveryCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div
        className="px-4 py-3 bg-gray-50 flex items-center justify-between cursor-pointer hover:bg-gray-100 transition-colors"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="bg-emerald-100 p-1.5 rounded-lg text-emerald-700 shrink-0">
            <MdLocationOn className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1 mr-4">
            <div className="text-xs font-semibold text-gray-900">Delivery Details</div>
            {!isExpanded && (
              <div className="text-xs text-gray-500 truncate mt-0.5">
                {storeAddress || 'Loading store address...'}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/50 px-2 py-0.5 rounded uppercase tracking-wider">
            Store Address
          </span>
          {isExpanded ? (
            <MdKeyboardArrowUp className="h-5 w-5 text-gray-400" />
          ) : (
            <MdKeyboardArrowDown className="h-5 w-5 text-gray-400" />
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="p-4 border-t border-gray-100 space-y-4 animate-in slide-in-from-top-2 duration-200">
          <div>
            <label className="block text-[10px] uppercase tracking-wider font-bold text-gray-500 mb-1.5 ml-0.5">
              Delivery Address
            </label>
            <div className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg bg-gray-50 text-gray-600 leading-relaxed">
              {storeAddress || 'Loading store address...'}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="relative">
              <label className="block text-[10px] uppercase tracking-wider font-bold text-gray-500 mb-1.5 ml-0.5">
                Expected Delivery
              </label>
              <div className="relative">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                  <MdCalendarToday className="h-4 w-4" />
                </div>
                <input
                  type="date"
                  value={deliveryDate ? deliveryDate.split('T')[0] : ''}
                  onChange={(e) => onDeliveryDateChange(e.target.value)}
                  min={new Date().toISOString().split('T')[0]}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-gray-500 mb-1.5 ml-0.5">
                Special Instructions
              </label>
              <textarea
                value={notes}
                onChange={(e) => onNotesChange(e.target.value)}
                rows={2}
                placeholder="E.g. Call before arrival..."
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all bg-white resize-none"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
