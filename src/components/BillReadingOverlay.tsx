import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DoodleSparkle, DoodleStar } from './ToonDoodles';

const ENGAGING_MESSAGES = [
  'Looking over your bill...',
  'Spotting every dish and drink...',
  'Matching prices and quantities...',
  'Checking taxes so nothing is counted twice...',
  'Almost ready for your table!',
];

export function BillReadingOverlay({ previewUrl }: { previewUrl: string | null }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [msgIndex, setMsgIndex] = useState(0);
  const [progress, setProgress] = useState(14);

  useEffect(() => {
    cardRef.current?.focus();
    const msgTimer = window.setInterval(() => {
      setMsgIndex((idx) => (idx + 1) % ENGAGING_MESSAGES.length);
    }, 1800);

    const progTimer = window.setInterval(() => {
      setProgress((p) => (p >= 92 ? 92 : p + Math.max(2, Math.round((94 - p) * 0.14))));
    }, 320);

    return () => {
      window.clearInterval(msgTimer);
      window.clearInterval(progTimer);
    };
  }, []);

  const overlay = (
    <div
      className="fixed inset-0 z-50 bg-[#FFF8E7]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="status"
      aria-live="polite"
      aria-label="Reading your bill"
    >
      <div
        ref={cardRef}
        tabIndex={-1}
        className="toon-card w-full max-w-md p-6 sm:p-7 text-center space-y-4 toon-pop relative shadow-[0_14px_40px_rgba(43,33,24,0.2)] focus:outline-none"
      >
        <DoodleStar className="w-6 h-6 absolute top-4 left-5 pointer-events-none toon-check-bounce" fill="#FFD966" />
        <DoodleSparkle className="w-6 h-6 absolute top-5 right-5 pointer-events-none toon-check-bounce" fill="#8AD8F5" />

        <div className="mx-auto w-28 h-28 rounded-3xl border-[3px] border-[#2B2118] bg-[#FFF8E7] overflow-hidden shadow-[0_4px_0_#2B2118] toon-bob relative">
          <img
            src="/src/assets/images/hero_bill_buddy_1798664276837.jpg"
            alt="Bill Buddy reading your receipt"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="space-y-1">
          <h3 className="font-display text-2xl font-bold text-[#2B2118]">
            Reading your bill...
          </h3>
          <p className="text-sm font-extrabold text-[#5A4A3B] min-h-[22px]">
            {ENGAGING_MESSAGES[msgIndex]}
          </p>
        </div>

        <div className="w-full h-4 rounded-full border-[2.5px] border-[#2B2118] bg-[#FFFFFF] overflow-hidden p-0.5">
          <div
            className="h-full rounded-full bg-[#FFD966] transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        {previewUrl && (
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <img
              src={previewUrl}
              alt="Bill being read"
              className="w-10 h-10 rounded-xl border-2 border-[#2B2118] object-cover"
            />
            <span className="text-xs font-bold text-[#6C5A4B]">
              Hang tight for a couple seconds — almost done!
            </span>
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
}
