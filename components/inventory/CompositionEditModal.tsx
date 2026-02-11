'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FiLoader, FiUpload, FiCamera, FiPlus,
  FiTrash2, FiCheckCircle, FiX, FiZap,
  FiAlertCircle, FiImage
} from 'react-icons/fi';
import { toast } from 'sonner';

import { SaltOCRService } from '@/lib/salt-intelligence/ocr-service';
import { SuggestedSalt } from '@/lib/salt-intelligence/salt-suggestion-service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import AdvancedCamera from '@/components/camera/AdvancedCamera';
import ImageCropper from '@/components/camera/ImageCropper';
import SaltSuggestions from './SaltSuggestions';

interface SaltEntry {
  id: string;
  name: string;
  strengthValue: number | null;
  strengthUnit: string | null;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
}

interface DrugData {
  id: string;
  name: string;
  manufacturer: string;
}

interface CompositionEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (drugId: string, salts: SaltEntry[]) => Promise<void>;
  drug: DrugData;
  existingSalts?: SaltEntry[];
  storeId: string;
}

export default function CompositionEditModal({
  isOpen,
  onClose,
  onSave,
  drug,
  existingSalts,
  storeId,
}: CompositionEditModalProps) {
  const [image, setImage] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [salts, setSalts] = useState<SaltEntry[]>([]);
  const [showCamera, setShowCamera] = useState(false);
  const [showCropper, setShowCropper] = useState(false);
  const [rawImage, setRawImage] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (existingSalts && existingSalts.length > 0) {
      setSalts(existingSalts);
      setShowSuggestions(false);
    } else {
      setSalts([]);
      setShowSuggestions(true);
    }
  }, [existingSalts, isOpen]);

  const handleImageSelect = useCallback(async (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      setRawImage(e.target?.result as string);
      setShowCropper(true);
    };
    reader.readAsDataURL(file);
  }, []);

  const handleCroppedImage = useCallback(async (croppedBlob: Blob) => {
    setShowCropper(false);
    setProcessing(true);

    const reader = new FileReader();
    reader.onload = (e) => setImage(e.target?.result as string);
    reader.readAsDataURL(croppedBlob);

    try {
      const file = new File([croppedBlob], 'scan.jpg', { type: 'image/jpeg' });
      const result = await SaltOCRService.processImage(file);

      if (result.extractedSalts?.length > 0) {
        setSalts(result.extractedSalts.map((s, i) => ({
          id: `ocr-${i}-${Date.now()}`,
          name: s.name,
          strengthValue: s.strengthValue,
          strengthUnit: s.strengthUnit,
          confidence: s.confidence,
        })));
        setShowSuggestions(false);
        toast.success('Scanner extracted composition');
      } else {
        toast.error('No text detected. Try manual entry.');
      }
    } catch (e) {
      toast.error('Scan failed');
    } finally {
      setProcessing(false);
    }
  }, []);

  const addSaltRow = () => {
    setSalts([...salts, { id: `s-${Date.now()}`, name: '', strengthValue: null, strengthUnit: 'mg', confidence: 'LOW' }]);
    setShowSuggestions(false);
  };

  const updateSalt = (id: string, field: keyof SaltEntry, value: any) => {
    setSalts(salts.map((s) => (s.id === id ? { ...s, [field]: value } : s)));
  };

  const handleSave = async () => {
    if (salts.length === 0) {
      toast.error('Add at least one salt component');
      return;
    }

    setSaving(true);
    try {
      await onSave(drug.id, salts);
      onClose();
    } catch (e) {
      toast.error('Failed to save composition');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 bg-[#0f172a]/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="bg-white rounded-[24px] max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl border border-[#e2e8f0]"
        >
          {/* Header */}
          <div className="px-8 py-6 border-b border-[#f1f5f9] flex justify-between items-center bg-white">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-[#0ea5a3]/10 rounded-2xl flex items-center justify-center text-[#0ea5a3]">
                <FiZap className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#64748b] uppercase tracking-widest">Composition Editor</h2>
                <h3 className="text-xl font-bold text-[#0f172a] tracking-tight">{drug.name}</h3>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2.5 hover:bg-[#f8fafc] rounded-xl transition-all text-[#94a3b8] hover:text-[#475569] border border-transparent hover:border-[#e2e8f0]"
            >
              <FiX className="w-6 h-6" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-8 space-y-8 scrollbar-hide">
            {/* Input Options Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                onClick={() => setShowCamera(true)}
                className="flex flex-col items-center justify-center py-6 gap-3 bg-white border-2 border-[#e2e8f0] rounded-2xl hover:border-[#0ea5a3] hover:bg-[#0ea5a3]/5 transition-all group shadow-sm active:scale-[0.98]"
              >
                <div className="w-12 h-12 bg-[#0ea5a3] text-white rounded-full flex items-center justify-center shadow-lg shadow-[#0ea5a3]/20 group-hover:scale-110 transition-transform">
                  <FiCamera className="w-6 h-6" />
                </div>
                <span className="text-sm font-bold text-[#0f172a] uppercase tracking-wide">Live Scanner</span>
              </button>

              <label className="flex flex-col items-center justify-center py-6 gap-3 bg-white border-2 border-[#e2e8f0] border-dashed rounded-2xl hover:border-[#0ea5a3] hover:bg-[#f8fafc] transition-all cursor-pointer group shadow-sm active:scale-[0.98]">
                <input type="file" className="hidden" onChange={(e) => e.target.files?.[0] && handleImageSelect(e.target.files[0])} />
                <div className="w-12 h-12 bg-[#f1f5f9] text-[#64748b] rounded-full flex items-center justify-center group-hover:bg-[#0ea5a3]/10 group-hover:text-[#0ea5a3] transition-colors">
                  <FiUpload className="w-6 h-6" />
                </div>
                <span className="text-sm font-bold text-[#64748b] uppercase tracking-wide group-hover:text-[#0ea5a3]">Upload Photo</span>
              </label>
            </div>

            {processing && (
              <motion.div
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                className="py-10 text-center bg-[#f8fafc] rounded-3xl border border-[#e2e8f0]"
              >
                <FiLoader className="w-8 h-8 animate-spin mx-auto text-[#0ea5a3]" />
                <h4 className="text-[#0f172a] font-bold mt-4">Analyzing Strip Image</h4>
                <p className="text-xs text-[#64748b] mt-1 font-medium italic">Our AI is extracting salt and strength details...</p>
              </motion.div>
            )}

            {image && !processing && (
              <div className="relative group rounded-2xl overflow-hidden border border-[#e2e8f0] aspect-video max-h-48 bg-[#f8fafc] flex items-center justify-center">
                <img src={image} className="h-full w-full object-contain" alt="Scanned drug" />
                <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/60 to-transparent flex justify-between items-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="text-white text-[10px] font-bold uppercase tracking-widest flex items-center gap-2">
                    <FiImage /> Image Captured
                  </span>
                  <button onClick={() => setImage(null)} className="text-white hover:text-red-400 p-1">
                    <FiTrash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Salt Management Area */}
            <div className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold text-[#64748b] uppercase tracking-widest">Active Components</h4>
                  <span className="w-5 h-5 bg-[#f1f5f9] text-[#64748b] rounded-full flex items-center justify-center text-[10px] font-bold">{salts.length}</span>
                </div>
                <button
                  onClick={addSaltRow}
                  className="px-4 py-1.5 bg-[#0ea5a3]/10 text-[#0ea5a3] text-[11px] font-bold uppercase tracking-widest rounded-lg hover:bg-[#0ea5a3] hover:text-white transition-all flex items-center gap-1.5"
                >
                  <FiPlus /> Add Manual Salt
                </button>
              </div>

              <div className="space-y-3">
                <AnimatePresence initial={false}>
                  {salts.length === 0 ? (
                    <div className="py-16 text-center border-2 border-dashed border-[#f1f5f9] rounded-[2rem]">
                      <p className="text-sm font-medium text-[#94a3b8]">No salts added yet.<br />Use the scanner or add manually above.</p>
                    </div>
                  ) : (
                    salts.map((salt, i) => (
                      <motion.div
                        key={salt.id}
                        layout
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="group flex gap-3 p-4 bg-white border border-[#e2e8f0] rounded-2xl hover:border-[#0ea5a3]/50 hover:shadow-md transition-all relative overflow-hidden"
                      >
                        <div className="w-1.5 self-stretch bg-[#f1f5f9] group-hover:bg-[#0ea5a3] transition-colors rounded-full" />

                        <div className="flex-1 grid grid-cols-12 gap-3 items-end">
                          <div className="col-span-12 sm:col-span-6">
                            <label className="text-[10px] font-bold text-[#94a3b8] uppercase tracking-widest mb-1.5 block">Scientific Name</label>
                            <input
                              value={salt.name}
                              onChange={(e) => updateSalt(salt.id, 'name', e.target.value)}
                              placeholder="e.g. Paracetamol"
                              className="w-full h-10 px-4 text-sm font-bold bg-[#f8fafc] border border-transparent focus:border-[#0ea5a3] focus:bg-white rounded-xl outline-none transition-all placeholder:text-[#cbd5e1]"
                            />
                          </div>
                          <div className="col-span-12 sm:col-span-3">
                            <label className="text-[10px] font-bold text-[#94a3b8] uppercase tracking-widest mb-1.5 block">Strength</label>
                            <input
                              type="number"
                              value={salt.strengthValue || ''}
                              onChange={(e) => updateSalt(salt.id, 'strengthValue', e.target.value ? parseFloat(e.target.value) : null)}
                              placeholder="500"
                              className="w-full h-10 px-2 text-sm font-bold bg-[#f8fafc] border border-transparent focus:border-[#0ea5a3] focus:bg-white rounded-xl outline-none transition-all text-center placeholder:text-[#cbd5e1]"
                            />
                          </div>
                          <div className="col-span-12 sm:col-span-3">
                            <label className="text-[10px] font-bold text-[#94a3b8] uppercase tracking-widest mb-1.5 block">Unit</label>
                            <input
                              value={salt.strengthUnit || ''}
                              onChange={(e) => updateSalt(salt.id, 'strengthUnit', e.target.value)}
                              placeholder="mg"
                              className="w-full h-10 px-2 text-sm font-bold bg-[#f8fafc] border border-transparent focus:border-[#0ea5a3] focus:bg-white rounded-xl outline-none transition-all text-center placeholder:text-[#cbd5e1]"
                            />
                          </div>
                        </div>
                        <button
                          onClick={() => setSalts(salts.filter(s => s.id !== salt.id))}
                          className="self-end p-2.5 text-[#cbd5e1] hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
                        >
                          <FiTrash2 className="w-5 h-5" />
                        </button>
                      </motion.div>
                    ))
                  )}
                </AnimatePresence>
              </div>
            </div>

            {showSuggestions && (
              <div className="bg-[#f8fafc] rounded-3xl p-6 border border-[#e2e8f0] shadow-inner">
                <SaltSuggestions
                  medicineName={drug.name}
                  onSelect={(s) => {
                    setSalts([...salts, { id: `s-${Date.now()}`, name: s.name, strengthValue: s.strength || null, strengthUnit: s.unit || 'mg', confidence: 'HIGH' }]);
                    setShowSuggestions(false);
                  }}
                  onManualEntry={() => { setShowSuggestions(false); addSaltRow(); }}
                  storeId={storeId}
                />
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-8 py-6 bg-white border-t border-[#f1f5f9] flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#64748b]">
              <FiAlertCircle className="w-4 h-4 text-orange-400" />
              <span className="text-[11px] font-bold uppercase tracking-wider">Review data accuracy meticulously</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={onClose}
                className="px-6 h-11 text-sm font-bold text-[#64748b] hover:bg-[#f1f5f9] rounded-xl transition-all"
              >
                Discard
              </button>
              <button
                onClick={handleSave}
                disabled={saving || salts.length === 0}
                className="px-8 h-11 bg-[#0ea5a3] text-white text-sm font-bold rounded-xl hover:bg-[#0d9488] transition-all shadow-lg shadow-[#0ea5a3]/20 flex items-center gap-2 disabled:opacity-50 active:scale-[0.98]"
              >
                {saving ? <FiLoader className="animate-spin w-5 h-5" /> : <FiCheckCircle className="w-5 h-5" />}
                {saving ? 'Saving...' : 'Verify & Save'}
              </button>
            </div>
          </div>
        </motion.div>

        {showCamera && (
          <AdvancedCamera onClose={() => setShowCamera(false)} onCapture={(u) => { setShowCamera(false); setRawImage(u); setShowCropper(true); }} />
        )}
        {showCropper && rawImage && (
          <ImageCropper imageSrc={rawImage} onCancel={() => setShowCropper(false)} onCropComplete={handleCroppedImage} autoProcess={true} />
        )}
      </div>
    </AnimatePresence>
  );
}
