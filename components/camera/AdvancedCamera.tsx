'use client';

import React, { useRef, useState, useEffect } from 'react';
import { FiCamera, FiX, FiRotateCw, FiZoomIn, FiZoomOut, FiSun, FiTarget } from 'react-icons/fi';
import { motion, AnimatePresence } from 'framer-motion';

interface AdvancedCameraProps {
  onCapture: (photoDataUrl: string) => void;
  onClose: () => void;
  title?: string;
}

export default function AdvancedCamera({ onCapture, onClose, title = 'Capture Image' }: AdvancedCameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState<string>('');
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [flashEnabled, setFlashEnabled] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [focusing, setFocusing] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    checkCameraDevices();
    startCamera();
    return () => {
      stopCamera();
    };
  }, [facingMode]);

  const checkCameraDevices = async () => {
    try {
      const deviceList = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = deviceList.filter(device => device.kind === 'videoinput');
      setHasMultipleCameras(videoDevices.length > 1);
    } catch (err) {
      console.error('Error enumerating devices:', err);
    }
  };

  const startCamera = async () => {
    try {
      setError('');

      // Stop existing stream if any
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }

      // @ts-ignore - Advanced camera features not in standard types
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode,
          width: { ideal: 4096, min: 1920 }, // 4K/UHD ideal
          height: { ideal: 2160, min: 1080 },
          frameRate: { ideal: 60, min: 30 }
        },
      };

      const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = mediaStream;

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      setStream(mediaStream);

      // Check if zoom is supported
      const track = mediaStream.getVideoTracks()[0];
      const capabilities = track.getCapabilities() as any;
      if (capabilities.zoom) {
        setZoom(capabilities.zoom.min || 1);
      }

      // Apply advanced settings if supported
      try {
        const advancedConstraints: any = {};

        if (capabilities.focusMode && capabilities.focusMode.includes('continuous')) {
          advancedConstraints.focusMode = 'continuous';
        }

        if (capabilities.whiteBalanceMode) {
          advancedConstraints.whiteBalanceMode = 'continuous';
        }

        if (capabilities.exposureMode) {
          advancedConstraints.exposureMode = 'continuous';
        }

        if (Object.keys(advancedConstraints).length > 0) {
          await track.applyConstraints({ advanced: [advancedConstraints] });
        }
      } catch (err) {
        console.warn('[Camera] Could not apply advanced constraints:', err);
      }
    } catch (err: any) {
      console.error('Camera access error:', err);
      if (err.name === 'NotAllowedError') {
        setError('Camera access denied. Please allow camera permissions in your browser settings.');
      } else if (err.name === 'NotFoundError') {
        setError('No camera found on this device.');
      } else {
        setError('Could not access camera. Please check permissions and try again.');
      }
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        track.stop();
      });
      streamRef.current = null;
    }
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const switchCamera = async () => {
    stopCamera();
    await new Promise(resolve => setTimeout(resolve, 150));
    setFacingMode(prev => prev === 'user' ? 'environment' : 'user');
  };

  const handleZoomIn = () => {
    if (stream) {
      const track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities() as any;
      if (capabilities.zoom) {
        const newZoom = Math.min(zoom + 0.5, capabilities.zoom.max);
        track.applyConstraints({ advanced: [{ zoom: newZoom } as any] });
        setZoom(newZoom);
      }
    }
  };

  const handleZoomOut = () => {
    if (stream) {
      const track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities() as any;
      if (capabilities.zoom) {
        const newZoom = Math.max(zoom - 0.5, capabilities.zoom.min || 1);
        track.applyConstraints({ advanced: [{ zoom: newZoom } as any] });
        setZoom(newZoom);
      }
    }
  };

  const toggleFlash = () => {
    if (stream) {
      const track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities() as any;
      if (capabilities.torch) {
        track.applyConstraints({
          advanced: [{ torch: !flashEnabled } as any]
        });
        setFlashEnabled(!flashEnabled);
      }
    }
  };

  const triggerManualFocus = async () => {
    if (!stream) return;
    setFocusing(true);

    try {
      const track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities() as any;

      if (capabilities.focusMode && capabilities.focusMode.includes('single-shot')) {
        await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' } as any] });
        setTimeout(async () => {
          if (capabilities.focusMode.includes('continuous')) {
            await track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as any] });
          }
        }, 1200);
      }
    } catch (err) {
      console.warn('[Camera] Focus failed', err);
    } finally {
      setTimeout(() => setFocusing(false), 1000);
    }
  };

  const capturePhoto = async () => {
    if (!videoRef.current || !canvasRef.current) return;
    setCapturing(true);

    const video = videoRef.current;
    const canvas = canvasRef.current;

    // Use actual video dimensions for maximum quality
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Enable image smoothing for better quality
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      ctx.drawImage(video, 0, 0);

      // Maximum quality JPEG (0.98 instead of 0.95)
      const photoDataUrl = canvas.toDataURL('image/jpeg', 0.98);

      stopCamera();

      setTimeout(() => {
        onCapture(photoDataUrl);
        setCapturing(false);
      }, 400);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black z-[100] flex flex-col font-sans overflow-hidden"
    >
      {/* HUD - Top Bar */}
      <div className="absolute top-0 inset-x-0 h-20 bg-gradient-to-b from-black/80 to-transparent flex items-center justify-between px-6 z-20">
        <div className="flex flex-col">
          <span className="text-[#0ea5a3] text-[10px] font-bold tracking-widest uppercase">Scanner Active</span>
          <h2 className="text-white text-lg font-medium tracking-tight">{title}</h2>
        </div>
        <button
          onClick={() => {
            stopCamera();
            onClose();
          }}
          className="w-10 h-10 flex items-center justify-center bg-white/10 backdrop-blur-md rounded-full text-white hover:bg-white/20 transition-all border border-white/20"
        >
          <FiX className="h-5 w-5" />
        </button>
      </div>

      {/* Main Viewport */}
      <div className="flex-1 relative bg-black flex items-center justify-center overflow-hidden">
        {error ? (
          <div className="text-center px-10 max-w-md z-30">
            <div className="bg-red-500/10 backdrop-blur-md border border-red-500/50 rounded-2xl p-8 mb-6">
              <div className="w-12 h-12 bg-red-500 rounded-full flex items-center justify-center mx-auto mb-4 italic font-bold text-white text-2xl">!</div>
              <p className="text-white/90 text-sm leading-relaxed">{error}</p>
            </div>
            <button
              onClick={onClose}
              className="px-8 py-3 bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/20 transition-all font-medium"
            >
              Close Camera
            </button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover scale-[1.01]" // Slight scale to avoid edges
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* AI/Scanning Overlays */}
            <div className="absolute inset-0 pointer-events-none z-10">
              {/* Corner Brackets */}
              <div className="absolute inset-10 border-white/20 border-2 rounded-3xl overflow-hidden">
                <div className="absolute top-0 left-0 w-16 h-16 border-t-4 border-l-4 border-[#0ea5a3] rounded-tl-2xl m-[-2px]"></div>
                <div className="absolute top-0 right-0 w-16 h-16 border-t-4 border-r-4 border-[#0ea5a3] rounded-tr-2xl m-[-2px]"></div>
                <div className="absolute bottom-0 left-0 w-16 h-16 border-b-4 border-l-4 border-[#0ea5a3] rounded-bl-2xl m-[-2px]"></div>
                <div className="absolute bottom-0 right-0 w-16 h-16 border-b-4 border-r-4 border-[#0ea5a3] rounded-br-2xl m-[-2px]"></div>

                {/* Scanning Line Animation */}
                <motion.div
                  className="absolute inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-[#0ea5a3] to-transparent shadow-[0_0_15px_#0ea5a3]"
                  animate={{
                    top: ['10%', '90%', '10%'],
                    opacity: [0.3, 1, 0.3]
                  }}
                  transition={{
                    duration: 3,
                    repeat: Infinity,
                    ease: "easeInOut"
                  }}
                />

                {/* Grid Effect Overlay */}
                <div className="absolute inset-0 opacity-[0.03]"
                  style={{ backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)', backgroundSize: '40px 40px' }}
                />
              </div>

              {/* Data Status Indicators */}
              <div className="absolute bottom-40 left-10 flex flex-col gap-2">
                <div className="flex items-center gap-2 bg-black/40 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
                  <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                  <span className="text-white/80 text-[10px] font-mono uppercase tracking-wider">AF-C Active</span>
                </div>
                <div className="flex items-center gap-2 bg-black/40 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
                  <span className="text-white/80 text-[10px] font-mono tracking-wider">ISO AUTO</span>
                </div>
              </div>
            </div>

            {/* Right Control Strip */}
            <div className="absolute right-6 top-1/2 -translate-y-1/2 flex flex-col gap-4 z-20">
              {hasMultipleCameras && (
                <ControlButton onClick={switchCamera} icon={<FiRotateCw />} title="Rotate" />
              )}
              <ControlButton
                onClick={triggerManualFocus}
                icon={<FiTarget />}
                active={focusing}
                title="Focus"
                pulse={focusing}
              />
              <div className="h-px w-8 bg-white/20 mx-auto" />
              <ControlButton onClick={handleZoomIn} icon={<FiZoomIn />} title="Zoom In" />
              <ControlButton onClick={handleZoomOut} icon={<FiZoomOut />} title="Zoom Out" />
              <div className="h-px w-8 bg-white/20 mx-auto" />
              <ControlButton
                onClick={toggleFlash}
                icon={<FiSun />}
                active={flashEnabled}
                title="Flash"
                highlight={flashEnabled}
              />
            </div>
          </>
        )}
      </div>

      {/* Capture Section - Bottom */}
      {!error && (
        <div className="h-32 bg-gradient-to-t from-black/90 to-transparent flex flex-col items-center justify-center gap-2 px-6 pb-6 z-20">
          <div className="flex items-center gap-12">
            <button
              onClick={onClose}
              className="text-white/60 hover:text-white transition-colors text-sm font-medium uppercase tracking-widest"
            >
              Cancel
            </button>

            <button
              onClick={capturePhoto}
              disabled={capturing}
              className="group relative w-20 h-20 rounded-full flex items-center justify-center transition-all active:scale-95 disabled:opacity-50"
            >
              <div className="absolute inset-0 rounded-full border-2 border-white/40 border-dashed animate-spin-slow group-hover:border-white/60 transition-colors"></div>
              <div className="w-16 h-16 rounded-full bg-white flex items-center justify-center shadow-[0_0_20px_rgba(255,255,255,0.4)] group-hover:scale-105 transition-transform">
                <div className="w-14 h-14 rounded-full border-2 border-black/10 flex items-center justify-center">
                  <FiCamera className="h-7 w-7 text-gray-900" />
                </div>
              </div>
            </button>

            <div className="w-16" /> {/* Balance */}
          </div>

          <p className="text-white/40 text-[10px] font-mono uppercase tracking-[0.2em] mt-2">
            STABILIZE AND TAP SHUTTER
          </p>
        </div>
      )}

      {/* Shutter Flash Animation */}
      <AnimatePresence>
        {capturing && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-white z-[200]"
          />
        )}
      </AnimatePresence>

      <style jsx global>{`
        @keyframes spin-slow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin-slow {
          animation: spin-slow 12s linear infinite;
        }
      `}</style>
    </motion.div>
  );
}

function ControlButton({
  onClick,
  icon,
  active = false,
  pulse = false,
  highlight = false,
  title
}: {
  onClick: () => void;
  icon: React.ReactNode;
  active?: boolean;
  pulse?: boolean;
  highlight?: boolean;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`relative w-12 h-12 flex items-center justify-center rounded-2xl transition-all border ${highlight
        ? 'bg-[#0ea5a3] border-[#0ea5a3] text-white shadow-[0_0_15px_#0ea5a3]'
        : active
          ? 'bg-white/30 border-white/40 text-white'
          : 'bg-black/30 backdrop-blur-md border-white/10 text-white/70 hover:bg-black/50 hover:text-white'
        } ${pulse ? 'animate-pulse' : ''}`}
      title={title}
    >
      {React.cloneElement(icon as React.ReactElement, { className: 'h-5 w-5' })}
      {active && !highlight && (
        <span className="absolute -top-1 -right-1 w-3 h-3 bg-[#0ea5a3] rounded-full border-2 border-black"></span>
      )}
    </button>
  );
}
