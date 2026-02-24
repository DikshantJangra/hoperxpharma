'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { FiRotateCw, FiZoomIn, FiZoomOut, FiCheck, FiX, FiRefreshCw, FiLoader } from 'react-icons/fi';
import { motion, AnimatePresence } from 'framer-motion';

interface ImageCropperProps {
  imageSrc: string;
  onCropComplete: (croppedImage: Blob) => void;
  onCancel: () => void;
  aspectRatio?: number;
  autoProcess?: boolean;
}

export default function ImageCropper({
  imageSrc,
  onCropComplete,
  onCancel,
  autoProcess = true,
}: ImageCropperProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [autoProcessTimer, setAutoProcessTimer] = useState<NodeJS.Timeout | null>(null);
  const [processing, setProcessing] = useState(false);
  const [autoCountdown, setAutoCountdown] = useState(2);

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      setImage(img);
      if (containerRef.current) {
        const containerWidth = containerRef.current.clientWidth;
        const containerHeight = containerRef.current.clientHeight;
        setPosition({
          x: (containerWidth - img.width) / 2,
          y: (containerHeight - img.height) / 2,
        });
      }
    };
    img.src = imageSrc;
  }, [imageSrc]);

  useEffect(() => {
    if (!image || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (containerRef.current) {
      canvas.width = containerRef.current.clientWidth;
      canvas.height = containerRef.current.clientHeight;
    }

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    const centerX = position.x + (image.width * scale) / 2;
    const centerY = position.y + (image.height * scale) / 2;
    ctx.translate(centerX, centerY);
    ctx.rotate((rotation * Math.PI) / 180);

    ctx.drawImage(
      image,
      (-image.width * scale) / 2,
      (-image.height * scale) / 2,
      image.width * scale,
      image.height * scale
    );

    ctx.restore();

    const cropPadding = 24;
    ctx.strokeStyle = '#0ea5a3';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 4]);
    ctx.strokeRect(
      cropPadding,
      cropPadding,
      canvas.width - cropPadding * 2,
      canvas.height - cropPadding * 2
    );
  }, [image, scale, rotation, position]);

  const handleCrop = useCallback(async () => {
    if (!image || !canvasRef.current) return;
    setProcessing(true);

    try {
      const canvas = canvasRef.current;
      const cropPadding = 24;
      const cropCanvas = document.createElement('canvas');
      const cropWidth = canvas.width - cropPadding * 2;
      const cropHeight = canvas.height - cropPadding * 2;
      cropCanvas.width = cropWidth;
      cropCanvas.height = cropHeight;

      const cropCtx = cropCanvas.getContext('2d');
      if (!cropCtx) return;

      cropCtx.drawImage(
        canvas,
        cropPadding, cropPadding, cropWidth, cropHeight,
        0, 0, cropWidth, cropHeight
      );

      cropCanvas.toBlob(
        (blob) => {
          if (blob) onCropComplete(blob);
          setProcessing(false);
        },
        'image/jpeg',
        0.95
      );
    } catch (error) {
      setProcessing(false);
    }
  }, [image, onCropComplete]);

  useEffect(() => {
    if (autoProcess && image) {
      if (autoProcessTimer) clearTimeout(autoProcessTimer);
      setAutoCountdown(2);
      const countdownInterval = setInterval(() => setAutoCountdown(prev => Math.max(0, prev - 1)), 1000);
      const timer = setTimeout(() => {
        clearInterval(countdownInterval);
        handleCrop();
      }, 2000);
      setAutoProcessTimer(timer);
      return () => {
        clearTimeout(timer);
        clearInterval(countdownInterval);
      };
    }
  }, [scale, rotation, position, image, autoProcess, handleCrop]);

  const handleMouseDown = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    setIsDragging(true);
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    setDragStart({ x: clientX - position.x, y: clientY - position.y });
  }, [position]);

  const handleMouseMove = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    if (!isDragging) return;
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    setPosition({ x: clientX - dragStart.x, y: clientY - dragStart.y });
  }, [isDragging, dragStart]);

  return (
    <div className="fixed inset-0 bg-[#0f172a]/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[32px] w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col border border-[#e2e8f0]"
      >
        <div className="px-8 py-5 border-b border-[#f1f5f9] flex justify-between items-center bg-white">
          <div>
            <h3 className="text-sm font-bold text-[#64748b] uppercase tracking-widest">Crop & Refine</h3>
            <p className="text-xs text-[#94a3b8] font-medium mt-0.5">Focus on the salt composition text</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={onCancel}
              className="px-4 py-2 text-sm font-bold text-[#64748b] hover:bg-[#f8fafc] rounded-xl transition-all"
            >
              Cancel
            </button>
            <button
              onClick={handleCrop}
              disabled={processing}
              className="px-6 py-2 bg-[#0ea5a3] text-white text-sm font-bold rounded-xl shadow-lg shadow-[#0ea5a3]/20 hover:bg-[#0d9488] transition-all disabled:opacity-50 flex items-center gap-2"
            >
              {processing ? <FiLoader className="animate-spin" /> : <FiCheck />}
              {processing ? 'Processing...' : 'Confirm'}
            </button>
          </div>
        </div>

        <div
          ref={containerRef}
          className="flex-1 relative aspect-[4/3] bg-[#f8fafc] cursor-move overflow-hidden"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={() => setIsDragging(false)}
          onMouseLeave={() => setIsDragging(false)}
          onTouchStart={handleMouseDown}
          onTouchMove={handleMouseMove}
          onTouchEnd={() => setIsDragging(false)}
        >
          <canvas ref={canvasRef} className="w-full h-full" />

          <AnimatePresence>
            {autoProcess && !processing && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-[#0f172a]/80 backdrop-blur-md text-white text-[10px] font-bold px-4 py-2 rounded-full flex items-center gap-2 border border-white/10 uppercase tracking-widest shadow-xl"
              >
                <div className="w-1.5 h-1.5 rounded-full bg-[#0ea5a3] animate-pulse" />
                OCR scanning in {autoCountdown}s...
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="p-8 bg-[#f8fafc] border-t border-[#f1f5f9] flex items-center gap-6">
          <div className="flex-1 space-y-4">
            <div className="flex items-center gap-4">
              <FiZoomOut className="text-[#94a3b8] w-4 h-4" />
              <input
                type="range" min={0.3} max={3} step={0.1} value={scale}
                onChange={(e) => setScale(parseFloat(e.target.value))}
                className="flex-1 h-1.5 bg-[#e2e8f0] rounded-full appearance-none accent-[#0ea5a3] cursor-pointer"
              />
              <FiZoomIn className="text-[#94a3b8] w-4 h-4" />
            </div>
            <div className="flex items-center gap-4">
              <FiRotateCw className="text-[#94a3b8] w-4 h-4" />
              <input
                type="range" min={0} max={360} value={rotation}
                onChange={(e) => setRotation(parseInt(e.target.value))}
                className="flex-1 h-1.5 bg-[#e2e8f0] rounded-full appearance-none accent-[#0f172a] cursor-pointer"
              />
              <span className="text-[10px] font-bold text-[#64748b] w-8">{rotation}°</span>
            </div>
          </div>
          <button
            onClick={() => { setScale(1); setRotation(0); setPosition({ x: 0, y: 0 }); }}
            className="p-3 bg-white border border-[#e2e8f0] text-[#64748b] rounded-2xl hover:bg-[#0f172a] hover:text-white transition-all shadow-sm"
            title="Reset Controls"
          >
            <FiRefreshCw className="w-5 h-5" />
          </button>
        </div>
      </motion.div>
    </div>
  );
}
