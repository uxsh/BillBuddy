import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Play, Sparkles, X } from 'lucide-react';
import {
  ADSENSE_UNLOCK_SLOT_ID,
  ensureAdSenseScriptLoaded,
  isAdSenseConfigured,
} from '../utils/adsense';
import { AdSenseSlot } from './AdSenseSlot';
import { DoodleStar } from './ToonDoodles';

interface AdBreakModalProps {
  themeName: string;
  onUnlock: () => void;
  onClose: () => void;
}

declare global {
  interface Window {
    BillBuddyAdMob?: {
      showRewardedAd?: () => Promise<boolean>;
    };
  }
}

const AD_DURATION_SECONDS = 5;

export function AdBreakModal({ themeName, onUnlock, onClose }: AdBreakModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [secondsLeft, setSecondsLeft] = useState(AD_DURATION_SECONDS);
  const [finished, setFinished] = useState(false);
  const hasLiveAdSenseSlot = isAdSenseConfigured() && Boolean(ADSENSE_UNLOCK_SLOT_ID);

  useEffect(() => {
    cardRef.current?.focus();
    ensureAdSenseScriptLoaded();
  }, []);

  useEffect(() => {
    let active = true;

    if (window.BillBuddyAdMob?.showRewardedAd) {
      void window.BillBuddyAdMob.showRewardedAd()
        .then((rewarded) => {
          if (!active) return;
          if (rewarded) {
            setSecondsLeft(0);
            setFinished(true);
          }
        })
        .catch(() => {});
    }

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const progressPct = Math.round(((AD_DURATION_SECONDS - secondsLeft) / AD_DURATION_SECONDS) * 100);

  const modal = (
    <div
      className="fixed inset-0 z-50 bg-[#2B2118]/35 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Watch a short ad to remove watermark"
    >
      <div
        ref={cardRef}
        tabIndex={-1}
        className="toon-card w-full max-w-md p-5 sm:p-6 space-y-4 toon-pop shadow-[0_14px_40px_rgba(43,33,24,0.22)] focus:outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <DoodleStar className="w-7 h-7 shrink-0 toon-wiggle" fill="#FFD966" />
            <div>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-[#2B2118]">
                {finished ? 'Watermark removed!' : 'Short Sponsor Break'}
              </h3>
              <p className="text-xs font-extrabold text-[#5A4A3B]">
                Unlock clean {themeName} card download
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="toon-chip w-9 h-9 rounded-full border-2 border-[#2B2118] bg-[#FFFFFF] flex items-center justify-center shrink-0"
            aria-label="Close ad break"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Google AdSense Slot (or warm fallback break before AdSense slot IDs are added) */}
        <div
          id="billbuddy-rewarded-ad-slot"
          className="rounded-2xl border-[2.5px] border-[#2B2118] bg-[#FFF4D6] p-4 sm:p-5 text-center space-y-3"
        >
          {hasLiveAdSenseSlot ? (
            <div className="space-y-2.5">
              <AdSenseSlot slotId={ADSENSE_UNLOCK_SLOT_ID} format="auto" className="min-h-[120px] rounded-xl bg-[#FFFFFF]" />
              <p className="text-xs font-bold text-[#5A4A3B]">
                {finished
                  ? `All done! Clean ${themeName} is ready.`
                  : `Your watermark-free ${themeName} card unlocks in ${secondsLeft}s...`}
              </p>
            </div>
          ) : !finished ? (
            <>
              <div className="w-12 h-12 rounded-full border-2 border-[#2B2118] bg-[#FFD966] mx-auto flex items-center justify-center toon-bob">
                <Play className="w-5 h-5 text-[#2B2118] fill-[#2B2118]" />
              </div>
              <p className="font-display text-lg font-bold text-[#2B2118]">
                Thanks for supporting free Bill Buddy!
              </p>
              <p className="text-xs font-bold text-[#5A4A3B]">
                Your watermark-free {themeName} card unlocks in {secondsLeft}s...
              </p>
            </>
          ) : (
            <>
              <div className="w-12 h-12 rounded-full border-2 border-[#2B2118] bg-[#A6E3B8] mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6 text-[#1D5435]" />
              </div>
              <p className="font-display text-lg font-bold text-[#2B2118]">
                All done! Clean {themeName} is ready.
              </p>
              <p className="text-xs font-bold text-[#1D5435]">
                Tap below to remove the watermark from this bill card.
              </p>
            </>
          )}

          <div className="w-full h-3 rounded-full border-2 border-[#2B2118] bg-[#FFFFFF] overflow-hidden p-0.5">
            <div
              className="h-full rounded-full bg-[#A6E3B8] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="toon-pill-btn bg-[#FFFCF4] text-[#2B2118] px-4 py-2.5 text-sm min-h-[44px]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!finished}
            onClick={onUnlock}
            className="toon-pill-btn bg-[#FFD966] text-[#2B2118] px-6 py-2.5 text-sm inline-flex items-center gap-1.5 min-h-[44px]"
          >
            <Sparkles className="w-4 h-4" />
            {finished ? 'Remove Watermark' : `Wait ${secondsLeft}s`}
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
