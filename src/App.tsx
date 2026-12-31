import { useCallback, useEffect, useRef, useState } from 'react';
import { Bookmark, Check, Clock, LogOut, Sparkles } from 'lucide-react';
import { AppView, BillData, CardTheme, PaymentRecord, PaymentStatus, WizardStep } from './types';
import { computeGrandTotalCents, computeSubtotalCents, createBlankBill, makeId } from './utils/splitMath';
import {
  activatePlusFriendPass,
  cacheGuestPaymentsLocally,
  clearActiveDraft,
  getPlusPassDaysLeft,
  isBillHostedByMe,
  loadActiveDraft,
  loadAdUnlockedBillIds,
  loadCachedPaymentsLocally,
  markBillAsHostedByMe,
  pruneAndLoadGuestCards,
  removeGuestCardLocally,
  saveActiveDraft,
  saveGuestCardLocally,
  unlockBillWithAd,
} from './utils/localDraft';
import {
  auth,
  deleteSavedBill,
  fetchBillById,
  fetchUserSavedBills,
  onAuthStateChanged,
  publishBillCard,
  savePaymentStatus,
  signInWithGoogle,
  signOutAccount,
  subscribeToPayments,
  updateSavedBillCard,
  type User,
} from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingView } from './components/LandingView';
import { StepAddBill } from './components/StepAddBill';
import { StepPickFriends } from './components/StepPickFriends';
import { ShareCardView } from './components/ShareCardView';
import { SavedCardsView } from './components/SavedCardsView';
import { PlusModal } from './components/PlusModal';
import { AdBreakModal } from './components/AdBreakModal';
import { AdSenseSlot } from './components/AdSenseSlot';
import { PolicyPagesView, type PolicyPageKind } from './components/PolicyPagesView';
import { ADSENSE_BANNER_SLOT_ID, ensureAdSenseScriptLoaded } from './utils/adsense';
import { DoodleStar } from './components/ToonDoodles';

const POLICY_PAGES: PolicyPageKind[] = ['about', 'privacy', 'terms', 'contact'];

function detectPolicyPageFromLocation(): PolicyPageKind | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const queryPage = params.get('page')?.toLowerCase();
  if (queryPage && POLICY_PAGES.includes(queryPage as PolicyPageKind)) {
    return queryPage as PolicyPageKind;
  }
  const cleanPath = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (POLICY_PAGES.includes(cleanPath as PolicyPageKind)) {
    return cleanPath as PolicyPageKind;
  }
  return null;
}

function BillBuddyShell() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [view, setView] = useState<AppView>(() => detectPolicyPageFromLocation() ?? 'landing');
  const [step, setStep] = useState<WizardStep>(1);

  const [draftBill, setDraftBill] = useState<BillData>(() => createBlankBill());
  const [hasStoredDraft, setHasStoredDraft] = useState<boolean>(() => {
    const existing = loadActiveDraft();
    return Boolean(existing && (existing.items.length > 0 || existing.friends.length > 0 || existing.title.trim()));
  });
  const undoStackRef = useRef<BillData[]>([]);
  const [canUndo, setCanUndo] = useState(false);

  const [activeShareBill, setActiveShareBill] = useState<BillData | null>(null);
  const [payments, setPayments] = useState<Record<string, PaymentRecord>>({});
  const [loadingSharedLink, setLoadingSharedLink] = useState(false);
  const [linkExpiredNotice, setLinkExpiredNotice] = useState(false);

  const [savedBills, setSavedBills] = useState<BillData[]>([]);
  const [guestBills, setGuestBills] = useState<BillData[]>(() => pruneAndLoadGuestCards());
  const [loadingSaved, setLoadingSaved] = useState(false);

  const [publishing, setPublishing] = useState(false);
  const [savingToAccount, setSavingToAccount] = useState(false);
  const [toast, setToast] = useState('');

  const [plusDaysLeft, setPlusDaysLeft] = useState<number>(0);
  const [showPlusModal, setShowPlusModal] = useState(false);
  const [adUnlockThemeName, setAdUnlockThemeName] = useState<string | null>(null);
  const [adUnlockedBills, setAdUnlockedBills] = useState<Record<string, boolean>>(() =>
    loadAdUnlockedBillIds()
  );
  const [selectedTheme, setSelectedTheme] = useState<CardTheme>('cream');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? '' : curr));
    }, 3200);
  }, []);

  // Keep the active step or view neatly in view without requiring manual up/down scrolling
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [view, step]);

  // Load Google AdSense asynchronously if VITE_ADSENSE_CLIENT_ID is configured
  useEffect(() => {
    ensureAdSenseScriptLoaded();
  }, []);

  // Auth listener & user-scoped 7-day Friend Pass check
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setPlusDaysLeft(nextUser ? getPlusPassDaysLeft(nextUser.uid) : 0);
    });
    return unsub;
  }, []);

  // Load saved bills when user signs in
  const refreshSavedBills = useCallback(async (uid: string) => {
    setLoadingSaved(true);
    try {
      const list = await fetchUserSavedBills(uid);
      setSavedBills(list);
    } catch {
      showToast('Could not load saved cards right now.');
    } finally {
      setLoadingSaved(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (authReady && user) {
      void refreshSavedBills(user.uid);
    } else if (authReady && !user) {
      setSavedBills([]);
    }
  }, [authReady, user, refreshSavedBills]);

  // On mount, check if opened with a shared bill link (?bill=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const billId = params.get('bill');
    if (!billId) return;

    setLoadingSharedLink(true);
    setLinkExpiredNotice(false);
    void (async () => {
      try {
        const remote = await fetchBillById(billId);
        if (remote) {
          setActiveShareBill(remote);
          setPayments(loadCachedPaymentsLocally(remote.id));
          setView('share');
          return;
        }
        const localGuest = pruneAndLoadGuestCards().find((g) => g.id === billId);
        if (localGuest) {
          setActiveShareBill(localGuest);
          setPayments(loadCachedPaymentsLocally(localGuest.id));
          setView('share');
        } else {
          setLinkExpiredNotice(true);
          setView('landing');
        }
      } catch {
        setLinkExpiredNotice(true);
        setView('landing');
      } finally {
        setLoadingSharedLink(false);
      }
    })();
  }, []);

  // Live payment updates when viewing a shared card
  const shareBillId = view === 'share' && activeShareBill ? activeShareBill.id : null;
  useEffect(() => {
    if (!shareBillId) return;
    const unsub = subscribeToPayments(
      shareBillId,
      (records) => {
        setPayments(records);
        cacheGuestPaymentsLocally(shareBillId, records);
      },
      () => {
        // Keep cached payments cleanly if live updates aren't available
      }
    );
    return unsub;
  }, [shareBillId]);

  const syncDraftTotals = (b: BillData): BillData => ({
    ...b,
    subtotalCents: computeSubtotalCents(b.items),
    grandTotalCents: computeGrandTotalCents(b),
    updatedAtMs: Date.now(),
  });

  const handleUpdateDraft = useCallback(
    (updater: (prev: BillData) => BillData, recordUndo = false) => {
      setDraftBill((prev) => {
        if (recordUndo) {
          undoStackRef.current = [prev, ...undoStackRef.current].slice(0, 15);
          setCanUndo(true);
        }
        const next = syncDraftTotals(updater(prev));
        saveActiveDraft(next);
        setHasStoredDraft(next.items.length > 0 || next.friends.length > 0 || Boolean(next.title.trim()));
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    const [last, ...rest] = undoStackRef.current;
    if (!last) return;
    undoStackRef.current = rest;
    setCanUndo(rest.length > 0);
    setDraftBill(last);
    saveActiveDraft(last);
  }, []);

  function updateUrlParam(billId: string | null, policyPage: PolicyPageKind | null = null) {
    const url = new URL(window.location.href);
    if (billId) {
      url.searchParams.set('bill', billId);
      url.searchParams.delete('page');
    } else if (policyPage) {
      url.searchParams.delete('bill');
      url.searchParams.set('page', policyPage);
    } else {
      url.searchParams.delete('bill');
      url.searchParams.delete('page');
      if (POLICY_PAGES.includes(url.pathname.replace(/^\/+|\/+$/g, '').toLowerCase() as PolicyPageKind)) {
        url.pathname = '/';
      }
    }
    window.history.replaceState({}, '', url.toString());
  }

  function openPolicyPage(page: PolicyPageKind) {
    setView(page);
    updateUrlParam(null, page);
  }

  function handleStartNewBill() {
    const fresh = createBlankBill();
    undoStackRef.current = [];
    setCanUndo(false);
    setDraftBill(fresh);
    setActiveShareBill(null);
    setPayments({});
    setLinkExpiredNotice(false);
    setStep(1);
    setView('wizard');
    updateUrlParam(null);
  }

  function handleResumeDraft() {
    const existing = loadActiveDraft();
    if (!existing) {
      handleStartNewBill();
      return;
    }
    setDraftBill(existing);
    setStep(existing.items.length > 0 ? 2 : 1);
    setView('wizard');
    updateUrlParam(null);
  }

  async function handleSignIn(): Promise<User | null> {
    try {
      const signedIn = await signInWithGoogle();
      showToast(`Hi ${signedIn.displayName?.split(' ')[0] || 'friend'}! Ready to save cards.`);
      return signedIn;
    } catch {
      showToast('Sign-in was canceled or blocked. Try again anytime.');
      return null;
    }
  }

  async function handleSignOut() {
    await signOutAccount();
    setPlusDaysLeft(0);
    showToast('Signed out. You can still split bills as a guest.');
  }

  async function handlePublishFromWizard() {
    setPublishing(true);
    try {
      const isEditingSaved = user && activeShareBill && !activeShareBill.isGuest && activeShareBill.ownerId === user.uid;
      let saved: BillData;
      if (isEditingSaved && user) {
        saved = await updateSavedBillCard({ ...draftBill, id: activeShareBill.id }, user);
        showToast('Saved changes to your card!');
      } else {
        const cardDraft: BillData = {
          ...draftBill,
          id: draftBill.id || makeId('b'),
        };
        saved = await publishBillCard(cardDraft, user);
        markBillAsHostedByMe(saved.id);
        if (saved.isGuest) {
          saveGuestCardLocally(saved);
          setGuestBills(pruneAndLoadGuestCards());
          showToast('Cute card ready! Guest link lasts 24 hours.');
        } else {
          if (user) void refreshSavedBills(user.uid);
          showToast('Card saved to your account forever!');
        }
      }

      setActiveShareBill(saved);
      setPayments(loadCachedPaymentsLocally(saved.id));
      clearActiveDraft();
      setHasStoredDraft(false);
      updateUrlParam(saved.id);
      setView('share');
    } catch {
      const localCard: BillData = {
        ...syncDraftTotals(draftBill),
        isGuest: true,
        expiresAtMs: Date.now() + 24 * 60 * 60 * 1000,
      };
      markBillAsHostedByMe(localCard.id);
      saveGuestCardLocally(localCard);
      setGuestBills(pruneAndLoadGuestCards());
      setActiveShareBill(localCard);
      setView('share');
      showToast('Card created on this device! Check your connection to share links.');
    } finally {
      setPublishing(false);
    }
  }

  async function handleSaveGuestCardToAccount() {
    if (!activeShareBill) return;
    setSavingToAccount(true);
    try {
      let currentUser = user;
      if (!currentUser) {
        currentUser = await handleSignIn();
        if (!currentUser) {
          setSavingToAccount(false);
          return;
        }
      }

      const newPermanentId = makeId('s');
      const saved = await publishBillCard({ ...activeShareBill, id: newPermanentId, isGuest: false }, currentUser);
      markBillAsHostedByMe(saved.id);

      for (const rec of Object.values(payments)) {
        if (rec.status !== 'unpaid') {
          await savePaymentStatus(
            saved.id,
            rec.friendId,
            rec.friendName,
            rec.amountCents,
            rec.status,
            rec.note,
            rec.proofRef,
            false
          ).catch(() => {});
        }
      }

      removeGuestCardLocally(activeShareBill.id);
      setGuestBills(pruneAndLoadGuestCards());
      setActiveShareBill(saved);
      updateUrlParam(saved.id);
      void refreshSavedBills(currentUser.uid);
      showToast('Saved! This card will stay in your account forever.');
    } catch {
      showToast('Could not save right now. Please try again.');
    } finally {
      setSavingToAccount(false);
    }
  }

  async function handleUpdatePayment(
    friendId: string,
    friendName: string,
    amountCents: number,
    status: PaymentStatus,
    note: string,
    proofRef: string
  ) {
    if (!activeShareBill) return;
    const existsAlready = Boolean(payments[friendId]);
    const optimistic: Record<string, PaymentRecord> = {
      ...payments,
      [friendId]: { friendId, friendName, amountCents, status, note, proofRef, updatedAtMs: Date.now() },
    };
    setPayments(optimistic);
    cacheGuestPaymentsLocally(activeShareBill.id, optimistic);

    await savePaymentStatus(activeShareBill.id, friendId, friendName, amountCents, status, note, proofRef, existsAlready);
    showToast(status === 'settled' ? `Marked ${friendName} as settled!` : `Sent update for ${friendName}!`);
  }

  function handleOpenBillFromShelf(bill: BillData) {
    setActiveShareBill(bill);
    setPayments(loadCachedPaymentsLocally(bill.id));
    updateUrlParam(bill.id);
    setView('share');
  }

  async function handleDeleteSaved(billId: string) {
    try {
      await deleteSavedBill(billId);
      setSavedBills((prev) => prev.filter((b) => b.id !== billId));
      showToast('Removed from Saved Cards.');
    } catch {
      showToast('Could not remove that card right now.');
    }
  }

  function handleDeleteGuest(billId: string) {
    removeGuestCardLocally(billId);
    setGuestBills(pruneAndLoadGuestCards());
    showToast('Removed guest card.');
  }

  function handleActivatePlusTrial() {
    if (!user) return;
    const days = activatePlusFriendPass(user.uid);
    setPlusDaysLeft(days);
    setShowPlusModal(false);
    showToast('Bill Buddy Plus unlocked for 7 days! Enjoy watermark-free themes.');
  }

  async function handleSignInForTrial() {
    const signedIn = await handleSignIn();
    if (!signedIn) return;
    const existingDays = getPlusPassDaysLeft(signedIn.uid);
    const days = existingDays > 0 ? existingDays : activatePlusFriendPass(signedIn.uid);
    setPlusDaysLeft(days);
    setShowPlusModal(false);
    showToast(`Signed in! Your 7-day Friend Pass is active (${days} days left).`);
  }

  function handleAdUnlockComplete() {
    if (activeShareBill) {
      const nextMap = unlockBillWithAd(activeShareBill.id);
      setAdUnlockedBills(nextMap);
    }
    setAdUnlockThemeName(null);
    showToast('Watermark removed for this card!');
  }

  const isHostOfActive = Boolean(
    activeShareBill &&
      (isBillHostedByMe(activeShareBill.id) || (user && activeShareBill.ownerId === user.uid))
  );

  const firstName = user?.displayName?.split(' ')[0] || '';
  const isPlusActive = Boolean(user) && plusDaysLeft > 0;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Clean single-row 3-zone Top Bar */}
      <header className="no-print sticky top-0 z-30 bg-[#FFF8E7]/92 backdrop-blur-sm border-b-[2.5px] border-[#2B2118]/15">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => {
              setView('landing');
              updateUrlParam(null);
            }}
            className="toon-nav-link group font-display text-xl sm:text-2xl font-bold text-[#2B2118] tracking-tight inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <DoodleStar className="w-6 h-6 transition-transform duration-200 group-hover:rotate-12 group-hover:scale-110" fill="#FFD966" />
            Bill Buddy
          </button>

          <nav className="hidden sm:flex items-center gap-6 text-sm font-extrabold text-[#4A3B2E]">
            <button
              type="button"
              onClick={handleStartNewBill}
              className="toon-nav-link hover:text-[#2B2118] hover:underline decoration-2 underline-offset-4 whitespace-nowrap shrink-0 py-2"
            >
              New Bill
            </button>
            <button
              type="button"
              onClick={() => {
                setGuestBills(pruneAndLoadGuestCards());
                setView('saved');
                updateUrlParam(null);
              }}
              className="toon-nav-link hover:text-[#2B2118] hover:underline decoration-2 underline-offset-4 whitespace-nowrap shrink-0 py-2"
            >
              Saved Cards
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setGuestBills(pruneAndLoadGuestCards());
                setView('saved');
                updateUrlParam(null);
              }}
              className="toon-chip sm:hidden w-10 h-10 rounded-full border-2 border-[#2B2118] bg-[#FFFCF4] flex items-center justify-center"
              aria-label="Saved Cards"
            >
              <Bookmark className="w-4 h-4 text-[#2B2118]" />
            </button>

            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="toon-pill-btn bg-[#FFFCF4] text-[#2B2118] px-3.5 sm:px-4 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap min-h-[40px]"
              >
                <span className="max-w-[90px] truncate">{firstName || 'Account'}</span>
                <LogOut className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="toon-pill-btn bg-[#FFFCF4] text-[#2B2118] px-3.5 sm:px-4 py-2 text-xs sm:text-sm whitespace-nowrap min-h-[40px]"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full">
        {loadingSharedLink ? (
          <div className="max-w-md mx-auto px-6 py-24 text-center">
            <div className="toon-card p-8">
              <Sparkles className="w-8 h-8 mx-auto mb-3 text-[#2B2118] animate-pulse" />
              <h2 className="font-display text-2xl font-bold text-[#2B2118] mb-1">Opening bill card...</h2>
              <p className="text-sm font-bold text-[#5A4A3B]">Grabbing the latest shares for you.</p>
            </div>
          </div>
        ) : view === 'landing' ? (
          <>
            {linkExpiredNotice && (
              <div className="max-w-xl mx-auto px-4 pt-5">
                <div className="toon-card-soft p-4 bg-[#FFEFA8] flex items-center gap-3 text-sm font-bold text-[#2B2118]">
                  <Clock className="w-5 h-5 shrink-0" />
                  <span>
                    That guest bill card disappeared after 24 hours (or the link was removed). You can start a fresh bill below!
                  </span>
                </div>
              </div>
            )}
            <LandingView
              hasSavedDraft={hasStoredDraft}
              isSignedIn={Boolean(user)}
              onStartNew={handleStartNewBill}
              onResumeDraft={handleResumeDraft}
              onSignIn={handleSignIn}
              onOpenSaved={() => {
                setGuestBills(pruneAndLoadGuestCards());
                setView('saved');
              }}
            />
          </>
        ) : view === 'wizard' ? (
          <div className="max-w-4xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-5 pb-10">
            {/* Playful 3-step guided indicator */}
            <div className="flex items-center justify-center gap-2 sm:gap-4 mb-4 sm:mb-6">
              {[
                { num: 1 as WizardStep, label: 'Add Bill' },
                { num: 2 as WizardStep, label: 'Friends & Items' },
                { num: 3 as WizardStep, label: 'Share Card' },
              ].map((s, idx) => {
                const active = step === s.num;
                const done = step > s.num;
                return (
                  <div key={s.num} className="flex items-center gap-2 sm:gap-4">
                    <button
                      type="button"
                      disabled={s.num === 3}
                      onClick={() => {
                        if (s.num === 1 || (s.num === 2 && draftBill.items.length > 0)) {
                          setStep(s.num);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-full border-2 border-[#2B2118] text-xs sm:text-sm font-extrabold whitespace-nowrap min-h-[38px] ${
                        active
                          ? 'bg-[#FFD966] text-[#2B2118] shadow-[0_3px_0_#2B2118]'
                          : done
                          ? 'bg-[#A6E3B8] text-[#2B2118]'
                          : 'bg-[#FFFCF4] text-[#6C5A4B]'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-[#FFFFFF] border-2 border-[#2B2118] flex items-center justify-center text-[11px]">
                        {done ? <Check className="w-3 h-3 stroke-[3]" /> : s.num}
                      </span>
                      <span>{s.label}</span>
                    </button>
                    {idx < 2 && <span className="hidden xs:inline sm:inline w-3 sm:w-6 h-[2.5px] bg-[#2B2118]/25 rounded-full" />}
                  </div>
                );
              })}
            </div>

            {step === 1 && (
              <StepAddBill
                bill={draftBill}
                canUndo={canUndo}
                onUndo={handleUndo}
                onUpdateBill={handleUpdateDraft}
                onNext={() => setStep(2)}
              />
            )}

            {step === 2 && (
              <StepPickFriends
                bill={draftBill}
                canUndo={canUndo}
                savingCard={publishing}
                onUndo={handleUndo}
                onUpdateBill={handleUpdateDraft}
                onBack={() => setStep(1)}
                onFinish={handlePublishFromWizard}
              />
            )}
          </div>
        ) : view === 'share' && activeShareBill ? (
          <div className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-5 pb-12">
            <ShareCardView
              bill={activeShareBill}
              payments={payments}
              isHost={isHostOfActive}
              isSignedIn={Boolean(user)}
              savingToAccount={savingToAccount}
              isPlusActive={isPlusActive}
              isAdUnlocked={Boolean(adUnlockedBills[activeShareBill.id])}
              selectedTheme={selectedTheme}
              onSelectTheme={setSelectedTheme}
              onOpenAdModal={(themeName) => setAdUnlockThemeName(themeName)}
              onOpenPlusModal={() => setShowPlusModal(true)}
              onSaveToAccount={handleSaveGuestCardToAccount}
              onEditBill={() => {
                setDraftBill(activeShareBill);
                setStep(1);
                setView('wizard');
              }}
              onUpdatePayment={handleUpdatePayment}
              onStartNew={handleStartNewBill}
            />
          </div>
        ) : view === 'about' || view === 'privacy' || view === 'terms' || view === 'contact' ? (
          <PolicyPagesView
            page={view}
            onNavigate={openPolicyPage}
            onBackHome={() => {
              setView('landing');
              updateUrlParam(null);
            }}
            onStartNew={handleStartNewBill}
          />
        ) : (
          <div className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-12">
            <SavedCardsView
              isSignedIn={Boolean(user)}
              userDisplayName={firstName}
              savedBills={savedBills}
              guestBills={guestBills}
              loading={loadingSaved}
              isPlusActive={isPlusActive}
              trialDaysLeft={plusDaysLeft}
              onOpenPlusModal={() => setShowPlusModal(true)}
              onSignIn={handleSignIn}
              onOpenBill={handleOpenBillFromShelf}
              onDeleteSaved={handleDeleteSaved}
              onDeleteGuest={handleDeleteGuest}
              onStartNew={handleStartNewBill}
            />
          </div>
        )}
      </main>

      {/* Non-intrusive Google AdSense banner shown ONLY on content-rich views (never on loading, empty, or legal pages) */}
      {!isPlusActive &&
        ADSENSE_BANNER_SLOT_ID &&
        !loadingSharedLink &&
        !linkExpiredNotice &&
        (view === 'landing' || (view === 'share' && Boolean(activeShareBill))) && (
          <div className="no-print max-w-3xl mx-auto w-full px-4 pb-2">
            <AdSenseSlot slotId={ADSENSE_BANNER_SLOT_ID} format="horizontal" />
          </div>
        )}

      {/* Quiet, friendly footer with required policy & contact links */}
      <footer className="no-print border-t-2 border-dashed border-[#2B2118]/15 py-6 px-4 text-center space-y-2.5">
        <p className="text-xs font-bold text-[#6C5A4B]">
          Bill Buddy · Guest cards clear automatically after 24 hours · No money is held inside the app.
        </p>
        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs font-extrabold text-[#4A3B2E]"
        >
          <a
            href="?page=about"
            onClick={(e) => {
              e.preventDefault();
              openPolicyPage('about');
            }}
            className="toon-nav-link hover:text-[#2B2118] underline decoration-2 underline-offset-4 py-1"
          >
            About
          </a>
          <a
            href="?page=privacy"
            onClick={(e) => {
              e.preventDefault();
              openPolicyPage('privacy');
            }}
            className="toon-nav-link hover:text-[#2B2118] underline decoration-2 underline-offset-4 py-1"
          >
            Privacy Policy
          </a>
          <a
            href="?page=terms"
            onClick={(e) => {
              e.preventDefault();
              openPolicyPage('terms');
            }}
            className="toon-nav-link hover:text-[#2B2118] underline decoration-2 underline-offset-4 py-1"
          >
            Terms of Use
          </a>
          <a
            href="?page=contact"
            onClick={(e) => {
              e.preventDefault();
              openPolicyPage('contact');
            }}
            className="toon-nav-link hover:text-[#2B2118] underline decoration-2 underline-offset-4 py-1"
          >
            Contact
          </a>
          <button
            type="button"
            onClick={() => setShowPlusModal(true)}
            className="toon-nav-link hover:text-[#2B2118] underline decoration-2 underline-offset-4 py-1"
          >
            {isPlusActive
              ? `Bill Buddy Plus (${plusDaysLeft}d left)`
              : 'Bill Buddy Plus'}
          </button>
        </nav>
      </footer>

      {/* Plus Supporter Modal */}
      {showPlusModal && (
        <PlusModal
          isSignedIn={Boolean(user)}
          isPlusActive={isPlusActive}
          trialDaysLeft={plusDaysLeft}
          onActivateTrial={handleActivatePlusTrial}
          onSignInForTrial={handleSignInForTrial}
          onClose={() => setShowPlusModal(false)}
        />
      )}

      {/* Rewarded Ad Break Modal for removing watermark on premium card themes */}
      {adUnlockThemeName && (
        <AdBreakModal
          themeName={adUnlockThemeName}
          onUnlock={handleAdUnlockComplete}
          onClose={() => setAdUnlockThemeName(null)}
        />
      )}

      {/* Friendly floating toast */}
      {toast && (
        <div className="no-print fixed bottom-16 sm:bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full border-[2.5px] border-[#2B2118] bg-[#2B2118] text-[#FFF8E7] text-xs sm:text-sm font-extrabold shadow-lg toon-pop max-w-[90vw] text-center">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BillBuddyShell />
    </ErrorBoundary>
  );
}
