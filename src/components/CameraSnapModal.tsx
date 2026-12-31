import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, RefreshCw, Upload, X } from 'lucide-react';

interface CameraSnapModalProps {
  onCapture: (dataUrl: string) => void;
  onFallbackNativeCamera: () => void;
  onFallbackGallery: () => void;
  onClose: () => void;
}

export function CameraSnapModal({
  onCapture,
  onFallbackNativeCamera,
  onFallbackGallery,
  onClose,
}: CameraSnapModalProps) {
  const modalCardRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [starting, setStarting] = useState(true);
  const [cameraError, setCameraError] = useState('');

  // Immediately move focus onto the pop-up without requiring manual scrolling
  useEffect(() => {
    modalCardRef.current?.focus();
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function startCamera() {
      setStarting(true);
      setCameraError('');
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStarting(false);
        setCameraError('Live camera preview is not available in this browser.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1920 },
            height: { ideal: 1440 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'Could not open the camera here. You can still use your phone camera or pick a saved photo.'
          );
        }
      } finally {
        if (!cancelled) setStarting(false);
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [facing]);

  function snapFrame() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    onCapture(dataUrl);
  }

  const content = (
    <div
      className="fixed inset-0 z-50 bg-transparent flex items-center justify-center p-3 sm:p-5 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Take a photo of your bill"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={modalCardRef}
        tabIndex={-1}
        className="toon-card w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 sm:p-5 space-y-4 toon-pop shadow-[0_14px_40px_rgba(43,33,24,0.22)] focus:outline-none"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-[#2B2118]">
              Snap your bill
            </h3>
            <p className="text-xs font-bold text-[#5A4A3B]">
              Hold steady so every item and price stays sharp.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full border-2 border-[#2B2118] bg-[#FFFFFF] flex items-center justify-center shrink-0"
            aria-label="Close camera"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {cameraError ? (
          <div className="rounded-2xl border-2 border-[#2B2118] bg-[#FFF4D6] p-5 text-center space-y-4">
            <p className="text-sm font-bold text-[#4A3B2E]">{cameraError}</p>
            <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
              <button
                type="button"
                onClick={onFallbackNativeCamera}
                className="toon-pill-btn bg-[#FFD966] text-[#2B2118] px-5 py-3 text-sm inline-flex items-center justify-center gap-2 min-h-[46px]"
              >
                <Camera className="w-4 h-4" />
                Open Phone Camera
              </button>
              <button
                type="button"
                onClick={onFallbackGallery}
                className="toon-pill-btn bg-[#FFFFFF] text-[#2B2118] px-5 py-3 text-sm inline-flex items-center justify-center gap-2 min-h-[46px]"
              >
                <Upload className="w-4 h-4" />
                Choose Photo
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="relative rounded-2xl border-[3px] border-[#2B2118] bg-transparent overflow-hidden aspect-[4/3] sm:aspect-[3/4] max-h-[50vh] mx-auto w-full flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full object-cover"
              />
              {/* Soft comic corner frame */}
              <div className="pointer-events-none absolute inset-4 border-2 border-dashed border-[#FFD966]/90 rounded-xl" />
              {starting && (
                <div className="absolute inset-0 bg-[#FFF8E7]/85 flex items-center justify-center text-[#2B2118] text-sm font-extrabold">
                  Waking up camera...
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
                className="toon-pill-btn bg-[#FFFCF4] text-[#2B2118] px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-1.5 min-h-[44px]"
              >
                <RefreshCw className="w-4 h-4" />
                Flip
              </button>

              <button
                type="button"
                disabled={starting}
                onClick={snapFrame}
                className="toon-pill-btn bg-[#FFD966] text-[#2B2118] px-6 sm:px-7 py-3 text-sm sm:text-base inline-flex items-center gap-2 min-h-[48px]"
              >
                <Camera className="w-5 h-5 stroke-[2.5]" />
                Click Photo
              </button>

              <button
                type="button"
                onClick={onFallbackNativeCamera}
                className="text-xs font-extrabold text-[#5A4A3B] underline py-2 px-1"
              >
                Phone app
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
