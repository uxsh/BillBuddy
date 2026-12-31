import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Image as ImageIcon,
  Lock,
  Play,
  Printer,
  Send,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BILL_LIMITS,
  BillData,
  CARD_THEMES,
  CardTheme,
  FriendBreakdown,
  PaymentRecord,
  PaymentStatus,
} from '../types';
import { buildUpiLink, computeSplitBreakdown, formatCountdown, formatMoney } from '../utils/splitMath';
import { CardFormat, renderSummaryCardDataUrl } from '../utils/cardCanvas';
import { loadLocalPaymentProofPreviews, saveLocalPaymentProofPreview } from '../utils/localDraft';
import { DoodleSparkle, FriendStickerAvatar } from './ToonDoodles';

interface ShareCardViewProps {
  bill: BillData;
  payments: Record<string, PaymentRecord>;
  isHost: boolean;
  isSignedIn: boolean;
  savingToAccount: boolean;
  isPlusActive: boolean;
  isAdUnlocked: boolean;
  selectedTheme: CardTheme;
  onSelectTheme: (theme: CardTheme) => void;
  onOpenAdModal: (themeName: string) => void;
  onOpenPlusModal: () => void;
  onSaveToAccount: () => void;
  onEditBill: () => void;
  onUpdatePayment: (
    friendId: string,
    friendName: string,
    amountCents: number,
    status: PaymentStatus,
    note: string,
    proofRef: string
  ) => Promise<void>;
  onStartNew: () => void;
}

const PUBLIC_APP_URL = (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined)?.trim().replace(/\/$/, '') || '';

export function ShareCardView({
  bill,
  payments,
  isHost,
  savingToAccount,
  isPlusActive,
  isAdUnlocked,
  selectedTheme,
  onSelectTheme,
  onOpenAdModal,
  onOpenPlusModal,
  onSaveToAccount,
  onEditBill,
  onUpdatePayment,
  onStartNew,
}: ShareCardViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [cardFormat, setCardFormat] = useState<CardFormat>('portrait');
  const [mobileTab, setMobileTab] = useState<'payments' | 'card'>('payments');
  const [cardDataUrl, setCardDataUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [activeClaimFriend, setActiveClaimFriend] = useState<FriendBreakdown | null>(null);
  const [claimNote, setClaimNote] = useState('');
  const [claimProofRef, setClaimProofRef] = useState('');
  const [claimFileName, setClaimFileName] = useState('');
  const [proofPreviews, setProofPreviews] = useState<Record<string, string>>(() =>
    loadLocalPaymentProofPreviews(bill.id)
  );
  const [submittingClaim, setSubmittingClaim] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (!bill.isGuest || !bill.expiresAtMs) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [bill.isGuest, bill.expiresAtMs]);

  const { breakdowns, grandTotalCents } = useMemo(() => computeSplitBreakdown(bill), [bill]);
  const payer = bill.friends.find((f) => f.id === bill.payerFriendId);

  // Always uses the app's own hosted domain (never a database host URL)
  const shareUrl = useMemo(() => {
    const base = PUBLIC_APP_URL || `${window.location.origin}${window.location.pathname}`;
    return `${base}?bill=${encodeURIComponent(bill.id)}`;
  }, [bill.id]);

  const activeThemeMeta = CARD_THEMES.find((t) => t.id === selectedTheme) || CARD_THEMES[0];
  const isWatermarked = activeThemeMeta.plusOnly && !isPlusActive && !isAdUnlocked;

  useEffect(() => {
    const url = renderSummaryCardDataUrl(bill, breakdowns, payments, cardFormat, selectedTheme, {
      watermark: isWatermarked,
    });
    setCardDataUrl(url);
  }, [bill, breakdowns, payments, cardFormat, selectedTheme, isWatermarked]);

  const owedFriends = breakdowns.filter((b) => !b.isPayer && b.totalOwedCents > 0);
  const totalToCollect = owedFriends.reduce((sum, b) => sum + b.totalOwedCents, 0);
  const settledTotal = owedFriends
    .filter((b) => payments[b.friend.id]?.status === 'settled')
    .reduce((sum, b) => sum + b.totalOwedCents, 0);
  const remainingCents = Math.max(0, totalToCollect - settledTotal);
  const countdownText = formatCountdown(bill.expiresAtMs, nowMs);

  const shareSummaryText = useMemo(() => {
    const lines = [
      `${bill.title || 'Our Bill'} — Total ${formatMoney(grandTotalCents, bill.currency)}`,
      payer ? `Paid by: ${payer.name}` : '',
      bill.payerHandle ? `Send to: ${bill.payerHandle}` : '',
      '',
      ...breakdowns
        .filter((b) => !b.isPayer)
        .map((b) => `${b.friend.name}: ${formatMoney(b.totalOwedCents, bill.currency)}`),
      '',
      `Open Bill Card: ${shareUrl}`,
    ].filter((l, i, arr) => !(l === '' && arr[i - 1] === ''));
    return lines.join('\n');
  }, [bill.title, bill.currency, bill.payerHandle, grandTotalCents, payer, breakdowns, shareUrl]);

  const whatsappHref = useMemo(
    () => `https://wa.me/?text=${encodeURIComponent(shareSummaryText)}`,
    [shareSummaryText]
  );

  async function shareViaDeviceSheet() {
    setActionError('');
    if (navigator.share) {
      try {
        // Attach the card image alongside the link when the device supports file sharing
        if (cardDataUrl && typeof navigator.canShare === 'function') {
          const blob = await (await fetch(cardDataUrl)).blob();
          const file = new File([blob], `${(bill.title || 'bill-buddy').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`, {
            type: 'image/png',
          });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: bill.title || 'Bill Buddy Card',
              text: shareSummaryText,
              files: [file],
            });
            return;
          }
        }
        await navigator.share({
          title: bill.title || 'Bill Buddy Card',
          text: shareSummaryText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    // Clean fallback for browsers without native device share sheet
    await copyShareDetails();
  }

  async function copyShareDetails() {
    try {
      await navigator.clipboard.writeText(shareSummaryText);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setActionError('Could not copy automatically—please try again.');
    }
  }

  function downloadCard() {
    if (!cardDataUrl) return;
    const a = document.createElement('a');
    const safeTitle = (bill.title || 'bill-buddy').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.href = cardDataUrl;
    a.download = `${safeTitle}-${selectedTheme}-${cardFormat}.png`;
    a.click();
  }

  function handleProofImagePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !activeClaimFriend) return;
    setClaimFileName(file.name.slice(0, 60));
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        saveLocalPaymentProofPreview(bill.id, activeClaimFriend.friend.id, reader.result);
        setProofPreviews((prev) => ({ ...prev, [activeClaimFriend.friend.id]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function submitFriendClaim(e: React.FormEvent) {
    e.preventDefault();
    if (!activeClaimFriend) return;
    setSubmittingClaim(true);
    setActionError('');
    try {
      await onUpdatePayment(
        activeClaimFriend.friend.id,
        activeClaimFriend.friend.name,
        activeClaimFriend.totalOwedCents,
        'claimed',
        claimNote.slice(0, BILL_LIMITS.MAX_NOTE) || 'Paid!',
        (claimProofRef || claimFileName).slice(0, BILL_LIMITS.MAX_PROOF_REF)
      );
      setActiveClaimFriend(null);
      setClaimNote('');
      setClaimProofRef('');
      setClaimFileName('');
    } catch {
      setActionError('Could not update payment status right now. Please try again.');
    } finally {
      setSubmittingClaim(false);
    }
  }

  async function handleHostSettle(b: FriendBreakdown, nextStatus: PaymentStatus) {
    setActionError('');
    const existingRec = payments[b.friend.id];
    try {
      await onUpdatePayment(
        b.friend.id,
        b.friend.name,
        b.totalOwedCents,
        nextStatus,
        existingRec?.note || (nextStatus === 'settled' ? 'Confirmed by host' : ''),
        existingRec?.proofRef || ''
      );
    } catch {
      setActionError('Could not mark that payment right now. Please try again.');
    }
  }

  return (
    <div className="space-y-4 sm:space-y-5 toon-pop">
      {/* Top action strip */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold text-[#6C5A4B]">Step 3 of 3</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#2B2118]">
            {bill.title || 'Our Bill'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isHost && (
            <button
              type="button"
              onClick={onEditBill}
              className="toon-pill-btn bg-[#FFFCF4] text-[#2B2118] px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 min-h-[42px]"
            >
              <ArrowLeft className="w-4 h-4" />
              Edit Bill
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="hidden sm:inline-flex toon-pill-btn bg-[#FFFCF4] text-[#2B2118] px-3.5 py-2 text-sm items-center gap-1.5 min-h-[42px]"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
          <button
            type="button"
            onClick={onStartNew}
            className="toon-pill-btn bg-[#A6E3B8] text-[#2B2118] px-4 py-2 text-xs sm:text-sm min-h-[42px]"
          >
            New Bill
          </button>
        </div>
      </div>

      {/* 24-hour Guest Badge & Save Forever CTA */}
      {bill.isGuest ? (
        <div className="no-print toon-card p-3.5 sm:p-4 bg-[#FFEFA8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-full border-2 border-[#2B2118] bg-[#FFFFFF] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4 text-[#2B2118]" />
            </div>
            <div>
              <p className="font-display text-sm sm:text-base font-bold text-[#2B2118]">
                Disappears in 24 hrs (sign in to save forever)
              </p>
              <p className="text-xs sm:text-sm font-extrabold text-[#5A4A3B] tabular-nums">
                {countdownText || 'Counting down...'} · Guest card
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={savingToAccount}
            onClick={onSaveToAccount}
            className="toon-pill-btn bg-[#FFFFFF] text-[#2B2118] px-4 py-2.5 text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap min-h-[44px]"
          >
            <BookmarkCheck className="w-4 h-4 stroke-[2.5]" />
            {savingToAccount ? 'Saving...' : 'Save This Card to My Account'}
          </button>
        </div>
      ) : (
        <div className="no-print toon-card-soft px-4 py-2.5 bg-[#E3F7E9] flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#1D5435]">
          <DoodleSparkle className="w-4 h-4 shrink-0" fill="#A6E3B8" />
          <span>Saved in your account forever — share this link anytime!</span>
        </div>
      )}

      {actionError && (
        <div className="rounded-2xl border-2 border-[#2B2118] bg-[#FFE5DF] px-4 py-3 text-sm font-bold text-[#6E1F13]">
          {actionError}
        </div>
      )}

      {/* Mobile View Switcher so users see either Payment Tracker or Cute Card without manual scrolling */}
      <div className="no-print lg:hidden grid grid-cols-2 gap-2 p-1 rounded-full border-[2.5px] border-[#2B2118] bg-[#FFFCF4]">
        <button
          type="button"
          onClick={() => setMobileTab('payments')}
          className={`toon-chip py-2 px-3 rounded-full text-xs sm:text-sm font-extrabold min-h-[42px] ${
            mobileTab === 'payments' ? 'bg-[#FFD966] text-[#2B2118]' : 'text-[#5A4A3B]'
          }`}
        >
          Who Owes What
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('card')}
          className={`toon-chip py-2 px-3 rounded-full text-xs sm:text-sm font-extrabold min-h-[42px] ${
            mobileTab === 'card' ? 'bg-[#8AD8F5] text-[#2B2118]' : 'text-[#5A4A3B]'
          }`}
        >
          Card & Share
        </button>
      </div>

      {/* Main 2-column layout on desktop, tabbed on mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Cartoon Summary Card + Clean Share Actions */}
        <div className={`lg:col-span-5 space-y-4 ${mobileTab === 'card' ? 'block' : 'hidden lg:block'}`}>
          <div className="toon-card p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg sm:text-xl font-bold text-[#2B2118]">Cute summary card</h3>
              <div className="no-print flex items-center gap-1 p-1 rounded-full border-2 border-[#2B2118] bg-[#FFF8E7]">
                <button
                  type="button"
                  onClick={() => setCardFormat('square')}
                  className={`toon-chip px-3 py-1 rounded-full text-xs font-extrabold min-h-[32px] ${
                    cardFormat === 'square' ? 'bg-[#FFD966] text-[#2B2118]' : 'text-[#5A4A3B]'
                  }`}
                >
                  Square
                </button>
                <button
                  type="button"
                  onClick={() => setCardFormat('portrait')}
                  className={`toon-chip px-3 py-1 rounded-full text-xs font-extrabold min-h-[32px] ${
                    cardFormat === 'portrait' ? 'bg-[#FFD966] text-[#2B2118]' : 'text-[#5A4A3B]'
                  }`}
                >
                  Story
                </button>
              </div>
            </div>

            {/* Theme switcher — 7 playful themes */}
            <div className="no-print flex flex-wrap items-center gap-1.5 sm:gap-2">
              {CARD_THEMES.map((theme) => {
                const active = selectedTheme === theme.id;
                const locked = theme.plusOnly && !isPlusActive && !isAdUnlocked;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onSelectTheme(theme.id)}
                    className={`toon-chip px-2.5 sm:px-3 py-1.5 rounded-full border-2 border-[#2B2118] text-xs font-extrabold inline-flex items-center gap-1.5 min-h-[36px] ${
                      active ? 'bg-[#FFD966] text-[#2B2118] shadow-[0_2px_0_#2B2118]' : 'bg-[#FFFCF4] text-[#4A3B2E]'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-[#2B2118] shrink-0"
                      style={{ backgroundColor: theme.swatch }}
                    />
                    <span>{theme.name}</span>
                    {locked && <Lock className="w-3 h-3 text-[#6C5A4B]" />}
                  </button>
                );
              })}
            </div>

            {/* Full preview — includes diagonal watermark across the card when locked */}
            {cardDataUrl && (
              <div className="rounded-2xl border-2 border-[#2B2118] overflow-hidden bg-[#FFF8E7]">
                <img
                  src={cardDataUrl}
                  alt="Shareable Bill Buddy summary card"
                  className="w-full h-auto block max-h-[460px] object-contain mx-auto"
                />
              </div>
            )}

            {/* Watermark removal options (Watch Ad OR Get Signed-In Pass) */}
            {isWatermarked && (
              <div className="no-print rounded-2xl border-2 border-[#2B2118] bg-[#FFF4D6] p-3 space-y-2.5">
                <p className="text-xs font-extrabold text-[#2B2118]">
                  Previewing {activeThemeMeta.name} with watermark. Remove it free by watching a short ad or using a Friend Pass:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenAdModal(activeThemeMeta.name)}
                    className="toon-pill-btn bg-[#A6E3B8] text-[#2B2118] px-3 py-2 text-xs inline-flex items-center justify-center gap-1.5 min-h-[42px]"
                  >
                    <Play className="w-3.5 h-3.5 fill-[#2B2118]" />
                    Watch Ad
                  </button>
                  <button
                    type="button"
                    onClick={onOpenPlusModal}
                    className="toon-pill-btn bg-[#FFD966] text-[#2B2118] px-3 py-2 text-xs inline-flex items-center justify-center gap-1.5 min-h-[42px]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Get Pass
                  </button>
                </div>
              </div>
            )}

            {/* Clutter-free share controls: 1 Native Share button + 1 WhatsApp link + 1 Download + 1 Copy */}
            <div className="no-print space-y-2.5 pt-1">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={shareViaDeviceSheet}
                  className="toon-pill-btn flex-1 bg-[#FFD966] text-[#2B2118] py-3 px-4 text-sm sm:text-base inline-flex items-center justify-center gap-2 min-h-[48px]"
                >
                  <Share2 className="w-4 h-4 stroke-[2.6]" />
                  Share Card
                </button>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="toon-pill-btn bg-[#A6E3B8] text-[#2B2118] py-3 px-4 text-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap min-h-[48px]"
                >
                  <Send className="w-4 h-4 stroke-[2.5]" />
                  WhatsApp
                </a>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={downloadCard}
                  className="toon-pill-btn bg-[#FFFCF4] text-[#2B2118] py-2.5 px-3 text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 min-h-[44px]"
                >
                  <Download className="w-4 h-4 stroke-[2.5]" />
                  Download
                </button>

                <button
                  type="button"
                  onClick={copyShareDetails}
                  className="toon-pill-btn bg-[#8AD8F5] text-[#2B2118] py-2.5 px-3 text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 min-h-[44px]"
                >
                  {copiedLink ? <Check className="w-4 h-4 stroke-[3]" /> : <Copy className="w-4 h-4" />}
                  {copiedLink ? 'Copied!' : 'Copy Invite'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Payment Tracker */}
        <div className={`lg:col-span-7 space-y-4 ${mobileTab === 'payments' ? 'block' : 'hidden lg:block'}`}>
          {/* Totals summary bar */}
          <div className="toon-card p-4 sm:p-5">
            <div className="grid grid-cols-3 gap-2 sm:gap-4 items-center">
              <div>
                <p className="text-[11px] sm:text-xs font-extrabold text-[#6C5A4B]">Total bill</p>
                <p className="font-display text-xl sm:text-3xl font-bold text-[#2B2118] tabular-nums">
                  {formatMoney(grandTotalCents, bill.currency)}
                </p>
              </div>
              <div>
                <p className="text-[11px] sm:text-xs font-extrabold text-[#6C5A4B]">Paid by</p>
                <p className="font-display text-base sm:text-xl font-bold text-[#2B2118] truncate">
                  {payer?.name || '—'}
                </p>
                {bill.payerHandle && (
                  <p className="text-[11px] font-bold text-[#5A4A3B] truncate">{bill.payerHandle}</p>
                )}
              </div>
              <div className="text-right">
                <p className="text-[11px] sm:text-xs font-extrabold text-[#6C5A4B]">Left to collect</p>
                <p
                  className={`font-display text-lg sm:text-2xl font-bold tabular-nums ${
                    remainingCents === 0 && owedFriends.length > 0 ? 'text-[#1D6B3F]' : 'text-[#9A4E00]'
                  }`}
                >
                  {remainingCents === 0 && owedFriends.length > 0
                    ? 'All settled!'
                    : formatMoney(remainingCents, bill.currency)}
                </p>
              </div>
            </div>
          </div>

          {/* Friends payment list */}
          <div className="toon-card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="font-display text-lg sm:text-xl font-bold text-[#2B2118]">Who owes what</h3>
              {remainingCents === 0 && owedFriends.length > 0 && (
                <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-extrabold text-[#1D6B3F]">
                  <CheckCircle2 className="w-4 h-4" />
                  All done!
                </span>
              )}
            </div>

            <div className="divide-y-2 divide-dashed divide-[#2B2118]/15">
              {breakdowns.map((b) => {
                const rec = payments[b.friend.id];
                const status: PaymentStatus = rec?.status || 'unpaid';
                const proofImg = proofPreviews[b.friend.id];
                const upiHref =
                  !b.isPayer && bill.payerHandle
                    ? buildUpiLink(bill.payerHandle, b.totalOwedCents, bill.title || 'Bill Buddy', bill.currency)
                    : null;

                return (
                  <div key={b.friend.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <FriendStickerAvatar sticker={b.friend.sticker} color={b.friend.color} size={42} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-display text-base sm:text-lg font-bold text-[#2B2118]">{b.friend.name}</p>
                          <span className="text-xs font-extrabold text-[#6C5A4B]">
                            {b.isPayer
                              ? '· Paid the bill'
                              : status === 'settled'
                              ? '· Settled'
                              : status === 'claimed'
                              ? '· Sent proof (waiting)'
                              : '· Yet to pay'}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-[#6C5A4B] tabular-nums">
                          Items {formatMoney(b.itemsCents, bill.currency)}
                          {b.extrasCents > 0 ? ` + extras ${formatMoney(b.extrasCents, bill.currency)}` : ''}
                          {b.discountShareCents > 0 ? ` − disc ${formatMoney(b.discountShareCents, bill.currency)}` : ''}
                        </p>
                        {(rec?.note || rec?.proofRef) && (
                          <p className="text-xs font-bold text-[#4A3B2E] mt-1">
                            {rec.note}
                            {rec.proofRef ? ` (${rec.proofRef})` : ''}
                          </p>
                        )}
                        {proofImg && (
                          <img
                            src={proofImg}
                            alt={`Payment screenshot from ${b.friend.name}`}
                            className="mt-2 h-16 w-auto rounded-lg border-2 border-[#2B2118]"
                          />
                        )}
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <p className="font-display text-xl sm:text-2xl font-bold text-[#2B2118] tabular-nums">
                        {formatMoney(b.totalOwedCents, bill.currency)}
                      </p>

                      {!b.isPayer && (
                        <div className="no-print flex flex-wrap items-center justify-end gap-2">
                          {upiHref && status !== 'settled' && (
                            <a
                              href={upiHref}
                              className="px-3 py-1.5 rounded-full border-2 border-[#2B2118] bg-[#EBF7FC] text-[#2B2118] text-xs font-extrabold inline-flex items-center gap-1 min-h-[40px]"
                            >
                              <Send className="w-3 h-3" />
                              Pay via UPI
                            </a>
                          )}

                          {status !== 'settled' && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveClaimFriend(b);
                                setClaimNote(rec?.note || '');
                                setClaimProofRef(rec?.proofRef || '');
                              }}
                              className="px-3.5 py-1.5 rounded-full border-2 border-[#2B2118] bg-[#FFF4D6] text-[#2B2118] text-xs font-extrabold min-h-[40px]"
                            >
                              {status === 'claimed' ? 'Update Proof' : 'I Paid / Sent Proof'}
                            </button>
                          )}

                          {isHost && status !== 'settled' && (
                            <button
                              type="button"
                              onClick={() => handleHostSettle(b, 'settled')}
                              className="px-3.5 py-1.5 rounded-full border-2 border-[#2B2118] bg-[#A6E3B8] text-[#2B2118] text-xs font-extrabold inline-flex items-center gap-1 min-h-[40px]"
                            >
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                              Got It
                            </button>
                          )}

                          {isHost && status === 'settled' && (
                            <button
                              type="button"
                              onClick={() => handleHostSettle(b, 'unpaid')}
                              className="text-xs font-extrabold text-[#6C5A4B] underline py-1 px-2"
                            >
                              Undo
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="text-xs font-bold text-[#6C5A4B] mt-3 pt-3 border-t-2 border-dashed border-[#2B2118]/15">
              Bill Buddy never holds or moves money—pay your friend directly using UPI, cash, or your usual app, then mark it paid here.
            </p>
          </div>
        </div>
      </div>

      {/* Friend "I Paid / Sent Proof" dialog */}
      {activeClaimFriend && (
        <div
          className="fixed inset-0 z-50 bg-[#2B2118]/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Mark your share as paid"
        >
          <form
            onSubmit={submitFriendClaim}
            className="toon-card w-full max-w-md p-6 space-y-4 toon-pop shadow-[0_14px_40px_rgba(43,33,24,0.22)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-bold text-[#2B2118]">
                  I paid ({activeClaimFriend.friend.name})
                </h3>
                <p className="text-sm font-bold text-[#5A4A3B] tabular-nums">
                  Share: {formatMoney(activeClaimFriend.totalOwedCents, bill.currency)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveClaimFriend(null)}
                className="w-9 h-9 rounded-full border-2 border-[#2B2118] bg-[#FFFFFF] flex items-center justify-center"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label htmlFor="claim-note" className="block text-sm font-extrabold text-[#4A3B2E] mb-1">
                Short note (optional)
              </label>
              <input
                id="claim-note"
                type="text"
                maxLength={BILL_LIMITS.MAX_NOTE}
                placeholder="Sent on GPay, paid in cash..."
                value={claimNote}
                onChange={(e) => setClaimNote(e.target.value)}
                className="toon-input w-full px-3.5 py-2.5 text-sm min-h-[46px]"
              />
            </div>

            <div>
              <label htmlFor="claim-ref" className="block text-sm font-extrabold text-[#4A3B2E] mb-1">
                Reference number (optional)
              </label>
              <input
                id="claim-ref"
                type="text"
                maxLength={BILL_LIMITS.MAX_PROOF_REF}
                placeholder="Last 4 digits or receipt note"
                value={claimProofRef}
                onChange={(e) => setClaimProofRef(e.target.value)}
                className="toon-input w-full px-3.5 py-2.5 text-sm min-h-[46px]"
              />
            </div>

            <div>
              <label className="block text-sm font-extrabold text-[#4A3B2E] mb-1.5">
                Screenshot preview on this phone (optional)
              </label>
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border-2 border-dashed border-[#2B2118] bg-[#FFF8E7] text-xs font-extrabold text-[#2B2118] cursor-pointer min-h-[42px]">
                <ImageIcon className="w-4 h-4" />
                {claimFileName || 'Attach payment picture'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleProofImagePick}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setActiveClaimFriend(null)}
                className="toon-pill-btn bg-[#FFFCF4] text-[#2B2118] px-5 py-2.5 text-sm min-h-[46px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingClaim}
                className="toon-pill-btn bg-[#A6E3B8] text-[#2B2118] px-6 py-2.5 text-sm min-h-[46px]"
              >
                {submittingClaim ? 'Sending...' : 'Mark as Sent'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
