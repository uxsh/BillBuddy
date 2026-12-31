import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Crop, RotateCw, Sparkles, X } from 'lucide-react';

interface ReceiptCropModalProps {
  imageDataUrl: string;
  onConfirmCrop: (croppedDataUrl: string) => void;
  onSkipToManual: () => void;
  onCancel: () => void;
}

export function ReceiptCropModal({
  imageDataUrl,
  onConfirmCrop,
  onSkipToManual,
  onCancel,
}: ReceiptCropModalProps) {
  const [rotation, setRotation] = useState(0);
  const [topPct, setTopPct] = useState(8);
  const [bottomPct, setBottomPct] = useState(92);
  const [leftPct, setLeftPct] = useState(6);
  const [rightPct, setRightPct] = useState(94);
  const [working, setWorking] = useState(false);

  function resetCrop() {
    setTopPct(0);
    setBottomPct(100);
    setLeftPct(0);
    setRightPct(100);
  }

  function handleConfirm() {
    setWorking(true);
    const img = new Image();
    img.onload = () => {
      try {
        const rotRad = (rotation * Math.PI) / 180;
        const swap = rotation % 180 !== 0;
        const rotW = swap ? img.naturalHeight : img.naturalWidth;
        const rotH = swap ? img.naturalWidth : img.naturalHeight;

        const maxDim = 2200;
        const scale = Math.min(1, maxDim / Math.max(rotW, rotH));
        const scaledW = Math.round(rotW * scale);
        const scaledH = Math.round(rotH * scale);

        const rotCanvas = document.createElement('canvas');
        rotCanvas.width = scaledW;
        rotCanvas.height = scaledH;
        const rCtx = rotCanvas.getContext('2d');
        if (!rCtx) {
          onConfirmCrop(imageDataUrl);
          return;
        }
        rCtx.translate(scaledW / 2, scaledH / 2);
        rCtx.rotate(rotRad);
        rCtx.drawImage(
          img,
          -(img.naturalWidth * scale) / 2,
          -(img.naturalHeight * scale) / 2,
          img.naturalWidth * scale,
          img.naturalHeight * scale
        );

        const sx = Math.round((leftPct / 100) * scaledW);
        const sy = Math.round((topPct / 100) * scaledH);
        const sw = Math.max(40, Math.round(((rightPct - leftPct) / 100) * scaledW));
        const sh = Math.max(40, Math.round(((bottomPct - topPct) / 100) * scaledH));

        const outCanvas = document.createElement('canvas');
        outCanvas.width = sw;
        outCanvas.height = sh;
        const oCtx = outCanvas.getContext('2d');
        if (!oCtx) {
          onConfirmCrop(rotCanvas.toDataURL('image/png'));
          return;
        }
        oCtx.filter = 'grayscale(1) contrast(1.35) brightness(1.06)';
        oCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
        onConfirmCrop(outCanvas.toDataURL('image/png'));
      } finally {
        setWorking(false);
      }
    };
    img.onerror = () => {
      setWorking(false);
      onConfirmCrop(imageDataUrl);
    };
    img.src = imageDataUrl;
  }

  const modal = (
    <div
      className="fixed inset-0 z-50 bg-[#FFF8E7]/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Frame the item and price area"
    >
      <div className="toon-card w-full max-w-2xl max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4 toon-pop shadow-[0_14px_40px_rgba(43,33,24,0.22)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-2xl font-bold text-[#2B2118] flex items-center gap-2">
              <Crop className="w-5 h-5 stroke-[2.6]" />
              Frame the items & prices
            </h3>
            <p className="text-sm font-bold text-[#5A4A3B]">
              Trim away blurry edges so reading works cleaner.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="w-10 h-10 shrink-0 rounded-full border-2 border-[#2B2118] bg-[#FFFFFF] flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative rounded-2xl border-[2.5px] border-[#2B2118] bg-[#FFF8E7] overflow-hidden flex items-center justify-center max-h-[46vh]">
          <div className="relative inline-block max-w-full">
            <img
              src={imageDataUrl}
              alt="Bill photo ready to crop"
              style={{ transform: `rotate(${rotation}deg)` }}
              className="max-h-[44vh] w-auto object-contain block transition-transform duration-150 select-none"
            />
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background: 'rgba(43, 33, 24, 0.36)',
                clipPath: `polygon(0% 0%, 0% 100%, ${leftPct}% 100%, ${leftPct}% ${topPct}%, ${rightPct}% ${topPct}%, ${rightPct}% ${bottomPct}%, ${leftPct}% ${bottomPct}%, ${leftPct}% 100%, 100% 100%, 100% 0%)`,
              }}
            />
            <div
              className="pointer-events-none absolute border-[3px] border-dashed border-[#FFD966] rounded-lg"
              style={{
                top: `${topPct}%`,
                left: `${leftPct}%`,
                width: `${Math.max(4, rightPct - leftPct)}%`,
                height: `${Math.max(4, bottomPct - topPct)}%`,
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-extrabold text-[#4A3B2E]">
          <label className="space-y-1">
            <span>Top edge ({topPct}%)</span>
            <input
              type="range"
              min={0}
              max={Math.max(0, bottomPct - 15)}
              value={topPct}
              onChange={(e) => setTopPct(Number(e.target.value))}
              className="w-full accent-[#2B2118]"
            />
          </label>
          <label className="space-y-1">
            <span>Bottom ({bottomPct}%)</span>
            <input
              type="range"
              min={Math.min(100, topPct + 15)}
              max={100}
              value={bottomPct}
              onChange={(e) => setBottomPct(Number(e.target.value))}
              className="w-full accent-[#2B2118]"
            />
          </label>
          <label className="space-y-1">
            <span>Left edge ({leftPct}%)</span>
            <input
              type="range"
              min={0}
              max={Math.max(0, rightPct - 15)}
              value={leftPct}
              onChange={(e) => setLeftPct(Number(e.target.value))}
              className="w-full accent-[#2B2118]"
            />
          </label>
          <label className="space-y-1">
            <span>Right ({rightPct}%)</span>
            <input
              type="range"
              min={Math.min(100, leftPct + 15)}
              max={100}
              value={rightPct}
              onChange={(e) => setRightPct(Number(e.target.value))}
              className="w-full accent-[#2B2118]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="px-3.5 py-2 rounded-full border-2 border-[#2B2118] bg-[#FFFFFF] text-xs font-extrabold inline-flex items-center gap-1.5 min-h-[40px]"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Turn 90°
            </button>
            <button
              type="button"
              onClick={resetCrop}
              className="px-3.5 py-2 rounded-full border-2 border-[#2B2118] bg-[#FFFFFF] text-xs font-extrabold min-h-[40px]"
            >
              Full Photo
            </button>
          </div>

          <button
            type="button"
            onClick={onSkipToManual}
            className="text-xs font-extrabold text-[#5A4A3B] underline py-2"
          >
            Skip & type by hand
          </button>
        </div>

        <div className="flex justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="toon-pill-btn bg-[#FFFCF4] text-[#2B2118] px-5 py-3 text-sm min-h-[48px]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={working}
            onClick={handleConfirm}
            className="toon-pill-btn bg-[#FFD966] text-[#2B2118] px-7 py-3 text-base inline-flex items-center gap-2 min-h-[48px]"
          >
            <Sparkles className="w-4 h-4 stroke-[2.5]" />
            {working ? 'Preparing...' : 'Read This Area'}
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
