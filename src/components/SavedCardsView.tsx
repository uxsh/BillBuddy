import { useEffect, useState } from 'react';
import { ArrowRight, Bookmark, Clock, Plus, Sparkles, Trash2 } from 'lucide-react';
import { BillData } from '../types';
import { formatCountdown, formatMoney } from '../utils/splitMath';
import { DoodleStar } from './ToonDoodles';

interface SavedCardsViewProps {
  isSignedIn: boolean;
  userDisplayName: string;
  savedBills: BillData[];
  guestBills: BillData[];
  loading: boolean;
  isPlusActive: boolean;
  trialDaysLeft: number;
  onOpenPlusModal: () => void;
  onSignIn: () => void;
  onOpenBill: (bill: BillData) => void;
  onDeleteSaved: (billId: string) => void;
  onDeleteGuest: (billId: string) => void;
  onStartNew: () => void;
}

export function SavedCardsView({
  isSignedIn,
  userDisplayName,
  savedBills,
  guestBills,
  loading,
  isPlusActive,
  trialDaysLeft,
  onOpenPlusModal,
  onSignIn,
  onOpenBill,
  onDeleteSaved,
  onDeleteGuest,
  onStartNew,
}: SavedCardsViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className="max-w-4xl mx-auto space-y-5 sm:space-y-6 toon-pop">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold text-[#6C5A4B] mb-0.5">
            {isSignedIn ? `Welcome back, ${userDisplayName || 'friend'}` : 'Your cards'}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#2B2118]">Saved Cards</h2>
        </div>

        <button
          type="button"
          onClick={onStartNew}
          className="toon-pill-btn bg-[#FFD966] text-[#2B2118] px-5 py-2.5 text-sm inline-flex items-center gap-1.5 min-h-[44px]"
        >
          <Plus className="w-4 h-4 stroke-[2.8]" />
          Start a New Bill
        </button>
      </div>

      {/* Saved permanent bills */}
      {isSignedIn ? (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Bookmark className="w-5 h-5 text-[#2B2118]" />
            <h3 className="font-display text-xl font-bold text-[#2B2118]">Kept forever</h3>
          </div>

          {loading ? (
            <div className="toon-card p-8 text-center font-bold text-[#5A4A3B]">
              Loading your saved cards...
            </div>
          ) : savedBills.length === 0 ? (
            <div className="toon-card p-7 text-center">
              <DoodleStar className="w-9 h-9 mx-auto mb-2" fill="#FFD966" />
              <p className="font-display text-xl font-bold text-[#2B2118] mb-1">No saved cards yet</p>
              <p className="text-sm font-bold text-[#5A4A3B] mb-4">
                Every bill you create while signed in stays safely on this shelf.
              </p>
              <button
                type="button"
                onClick={onStartNew}
                className="toon-pill-btn bg-[#FFD966] text-[#2B2118] px-6 py-3 text-sm min-h-[46px]"
              >
                Create Your First Card
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {savedBills.map((b) => (
                <div key={b.id} className="toon-card-interactive p-4 sm:p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-display text-lg sm:text-xl font-bold text-[#2B2118] leading-snug">
                        {b.title || 'Our Bill'}
                      </h4>
                      <span className="font-display text-lg sm:text-xl font-bold text-[#2B2118] tabular-nums shrink-0">
                        {formatMoney(b.grandTotalCents, b.currency)}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#6C5A4B] mt-1">
                      {b.billDate} · {b.friends.length} {b.friends.length === 1 ? 'friend' : 'friends'} · {b.items.length} items
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenBill(b)}
                      className="toon-pill-btn bg-[#FFD966] text-[#2B2118] px-4 py-2 text-sm inline-flex items-center gap-1.5 min-h-[42px]"
                    >
                      Open Card
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    {confirmDeleteId === b.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteSaved(b.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-3 py-1.5 rounded-full border-2 border-[#2B2118] bg-[#FF9E8A] text-[#2B2118] text-xs font-extrabold min-h-[38px]"
                        >
                          Yes, remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-xs font-extrabold text-[#5A4A3B] px-2 py-1"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(b.id)}
                        className="w-10 h-10 rounded-full hover:bg-[#FFE5DF] flex items-center justify-center text-[#8A2E20]"
                        aria-label={`Delete ${b.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <div className="toon-card p-5 sm:p-6 bg-[#EBF7FC] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-[#2B2118] mb-1">
              Keep your past bills forever
            </h3>
            <p className="text-xs sm:text-sm font-bold text-[#4A3B2E]">
              Sign in with Google whenever you want a shelf for old dinners, trips, and roommates.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="toon-pill-btn bg-[#FFFFFF] text-[#2B2118] px-5 py-3 text-sm sm:text-base whitespace-nowrap min-h-[48px]"
          >
            Sign In to Keep Cards
          </button>
        </div>
      )}

      {/* Recent 24-hour guest cards on this device */}
      {guestBills.length > 0 && (
        <section className="space-y-3 pt-1">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#2B2118]" />
            <h3 className="font-display text-xl font-bold text-[#2B2118]">Temporary guest cards (24 hrs)</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {guestBills.map((b) => (
              <div key={b.id} className="toon-card-interactive p-4 sm:p-5 bg-[#FFF6D6] flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-display text-lg sm:text-xl font-bold text-[#2B2118] leading-snug">
                      {b.title || 'Our Bill'}
                    </h4>
                    <span className="font-display text-lg sm:text-xl font-bold text-[#2B2118] tabular-nums shrink-0">
                      {formatMoney(b.grandTotalCents, b.currency)}
                    </span>
                  </div>
                  <p className="text-xs font-extrabold text-[#8A5600] mt-1 tabular-nums">
                    Disappears in 24 hrs · {formatCountdown(b.expiresAtMs, nowMs)}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenBill(b)}
                    className="toon-pill-btn bg-[#FFFFFF] text-[#2B2118] px-4 py-2 text-sm inline-flex items-center gap-1.5 min-h-[42px]"
                  >
                    Open Card
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteGuest(b.id)}
                    className="w-10 h-10 rounded-full hover:bg-[#FFE5DF] flex items-center justify-center text-[#8A2E20]"
                    aria-label={`Remove guest card ${b.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Calm, ad-free supporter option */}
      <div className="toon-card p-5 bg-[#FFF4D6] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full border-2 border-[#2B2118] bg-[#FFD966] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-[#2B2118]" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-[#2B2118]">
              {isPlusActive
                ? `Bill Buddy Plus active (${trialDaysLeft} ${trialDaysLeft === 1 ? 'day' : 'days'} left)`
                : 'Bill Buddy Plus · Clean themes & pass'}
            </h3>
            <p className="text-xs sm:text-sm font-bold text-[#4A3B2E]">
              Sign in for a free 7-day Friend Pass to unlock watermark-free Sakura Picnic &amp; Night Market themes and enjoy ad-free browsing.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenPlusModal}
          className="toon-pill-btn bg-[#FFFFFF] text-[#2B2118] px-5 py-2.5 text-sm whitespace-nowrap min-h-[44px]"
        >
          {isPlusActive ? 'View Plus Perks' : 'See Plus Themes'}
        </button>
      </div>
    </div>
  );
}
