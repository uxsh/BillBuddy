import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Check, Coffee, Heart, LogIn, Sparkles, X } from 'lucide-react';
import { CARD_THEMES } from '../types';
import { DoodleStar } from './ToonDoodles';

interface PlusModalProps {
  isSignedIn: boolean;
  isPlusActive: boolean;
  trialDaysLeft: number;
  onActivateTrial: () => void;
  onSignInForTrial: () => void;
  onClose: () => void;
}

const SUPPORT_PAY_URL = (import.meta.env.VITE_SUPPORT_PAY_URL as string | undefined)?.trim() || '';

export function PlusModal({
  isSignedIn,
  isPlusActive,
  trialDaysLeft,
  onActivateTrial,
  onSignInForTrial,
  onClose,
}: PlusModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    cardRef.current?.focus();
  }, []);

  const modal = (
    <div
      className="fixed inset-0 z-50 bg-[#2B2118]/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Bill Buddy Plus"
    >
      <div
        ref={cardRef}
        tabIndex={-1}
        className="toon-card w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-5 toon-pop shadow-[0_14px_40px_rgba(43,33,24,0.22)] focus:outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <DoodleStar className="w-7 h-7 shrink-0" fill="#FFD966" />
            <div>
              <h3 className="font-display text-2xl font-bold text-[#2B2118]">Bill Buddy Plus</h3>
              <p className="text-xs font-extrabold text-[#5A4A3B]">
                No watermark on extra card themes & zero ads
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full border-2 border-[#2B2118] bg-[#FFFFFF] flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl border-2 border-[#2B2118] bg-[#FFF4D6] p-4 space-y-2.5">
          <p className="font-display text-base font-bold text-[#2B2118]">
            Free & Guest perks:
          </p>
          <p className="text-xs font-bold text-[#4A3B2E]">
            Snapping bills, splitting with friends, 24-hour share links, and Classic Cream cards are always free. Guests can also preview extra themes and watch a quick ad to remove the watermark.
          </p>
          <div className="pt-2 border-t-2 border-dashed border-[#2B2118]/15 space-y-2">
            <p className="font-display text-base font-bold text-[#2B2118]">
              What Bill Buddy Plus adds:
            </p>
            <ul className="space-y-1.5 text-sm font-bold text-[#2B2118]">
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-[#1D6B3F] stroke-[3] shrink-0" />
                Clean watermark-free {CARD_THEMES.filter((t) => t.plusOnly).map((t) => t.name).join(' & ')} themes
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-[#1D6B3F] stroke-[3] shrink-0" />
                Skip ad breaks completely when saving or sharing cards
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-[#1D6B3F] stroke-[3] shrink-0" />
                Save every past card to your account shelf forever
              </li>
            </ul>
          </div>
        </div>

        {/* Plans / Supporter options */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl border-[2.5px] border-[#2B2118] bg-[#FFFFFF] p-4 flex flex-col justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-[#6C5A4B]">Monthly Pass</p>
              <p className="font-display text-2xl font-bold text-[#2B2118]">₹49 / mo</p>
              <p className="text-xs font-bold text-[#5A4A3B]">Cancel anytime, no auto-surprise</p>
            </div>
          </div>
          <div className="rounded-2xl border-[2.5px] border-[#2B2118] bg-[#E3F7E9] p-4 flex flex-col justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-[#1D5435]">Lifetime Buddy</p>
              <p className="font-display text-2xl font-bold text-[#2B2118]">₹299 once</p>
              <p className="text-xs font-bold text-[#1D5435]">One chai-sized gift, yours forever</p>
            </div>
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          {!isSignedIn ? (
            <button
              type="button"
              onClick={onSignInForTrial}
              className="toon-pill-btn w-full bg-[#FFD966] text-[#2B2118] py-3.5 px-5 text-base inline-flex items-center justify-center gap-2 min-h-[50px]"
            >
              <LogIn className="w-5 h-5" />
              Sign In to Get 7-Day Friend Pass
            </button>
          ) : isPlusActive ? (
            <div className="rounded-2xl border-2 border-[#2B2118] bg-[#E3F7E9] px-4 py-3 text-sm font-extrabold text-[#1D5435] flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                Plus Friend Pass active ({trialDaysLeft} {trialDaysLeft === 1 ? 'day' : 'days'} left)
              </span>
              <Heart className="w-4 h-4 fill-[#FF9E8A] text-[#2B2118]" />
            </div>
          ) : (
            <button
              type="button"
              onClick={onActivateTrial}
              className="toon-pill-btn w-full bg-[#FFD966] text-[#2B2118] py-3.5 px-5 text-base inline-flex items-center justify-center gap-2 min-h-[50px]"
            >
              <Sparkles className="w-5 h-5" />
              Start 7-Day Friend Pass
            </button>
          )}

          {SUPPORT_PAY_URL ? (
            <a
              href={SUPPORT_PAY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="toon-pill-btn w-full bg-[#FFFCF4] text-[#2B2118] py-3 px-5 text-sm inline-flex items-center justify-center gap-2 min-h-[46px]"
            >
              <Coffee className="w-4 h-4" />
              Get Lifetime Pass
            </a>
          ) : (
            <p className="text-center text-xs font-bold text-[#6C5A4B] pt-1">
              {isSignedIn
                ? 'Signed-in accounts unlock the 7-day Friend Pass with zero payment needed.'
                : 'Sign in with Google to unlock the 7-day Friend Pass, or watch a short ad on any card.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
