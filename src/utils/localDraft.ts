import { BillData, PaymentRecord } from '../types';

const DRAFT_KEY = 'billbuddy_active_draft_v1';
const GUEST_HISTORY_KEY = 'billbuddy_guest_cards_v1';
const HOST_TOKENS_KEY = 'billbuddy_host_bills_v1';
const LOCAL_PAYMENTS_PREFIX = 'billbuddy_payments_';
const PLUS_PASS_PREFIX = 'billbuddy_plus_trial_v1_';
const AD_UNLOCKED_KEY = 'billbuddy_ad_unlocked_bills_v1';

export function saveActiveDraft(bill: BillData): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(bill));
  } catch {
    // Ignore storage quota issues quietly
  }
}

export function loadActiveDraft(): BillData | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BillData;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.isGuest && parsed.expiresAtMs && parsed.expiresAtMs <= Date.now()) {
      localStorage.removeItem(DRAFT_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // ignore
  }
}

export function pruneAndLoadGuestCards(): BillData[] {
  try {
    const raw = localStorage.getItem(GUEST_HISTORY_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as BillData[];
    if (!Array.isArray(list)) return [];
    const now = Date.now();
    const alive = list.filter(
      (b) => b && typeof b === 'object' && (!b.expiresAtMs || b.expiresAtMs > now)
    );
    if (alive.length !== list.length) {
      localStorage.setItem(GUEST_HISTORY_KEY, JSON.stringify(alive));
    }
    return alive.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
  } catch {
    return [];
  }
}

export function saveGuestCardLocally(bill: BillData): void {
  try {
    const existing = pruneAndLoadGuestCards().filter((b) => b.id !== bill.id);
    const updated = [bill, ...existing].slice(0, 15);
    localStorage.setItem(GUEST_HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
}

export function removeGuestCardLocally(billId: string): void {
  try {
    const next = pruneAndLoadGuestCards().filter((b) => b.id !== billId);
    localStorage.setItem(GUEST_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function markBillAsHostedByMe(billId: string): void {
  try {
    const raw = localStorage.getItem(HOST_TOKENS_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    if (!list.includes(billId)) {
      list.unshift(billId);
      localStorage.setItem(HOST_TOKENS_KEY, JSON.stringify(list.slice(0, 60)));
    }
  } catch {
    // ignore
  }
}

export function isBillHostedByMe(billId: string): boolean {
  try {
    const raw = localStorage.getItem(HOST_TOKENS_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw) as string[];
    return Array.isArray(list) && list.includes(billId);
  } catch {
    return false;
  }
}

export function saveLocalPaymentProofPreview(billId: string, friendId: string, dataUrl: string): void {
  try {
    const key = `${LOCAL_PAYMENTS_PREFIX}${billId}`;
    const raw = localStorage.getItem(key);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[friendId] = dataUrl;
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function loadLocalPaymentProofPreviews(billId: string): Record<string, string> {
  try {
    const raw = localStorage.getItem(`${LOCAL_PAYMENTS_PREFIX}${billId}`);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function cacheGuestPaymentsLocally(billId: string, records: Record<string, PaymentRecord>): void {
  try {
    localStorage.setItem(`${LOCAL_PAYMENTS_PREFIX}state_${billId}`, JSON.stringify(records));
  } catch {
    // ignore
  }
}

export function loadCachedPaymentsLocally(billId: string): Record<string, PaymentRecord> {
  try {
    const raw = localStorage.getItem(`${LOCAL_PAYMENTS_PREFIX}state_${billId}`);
    return raw ? (JSON.parse(raw) as Record<string, PaymentRecord>) : {};
  } catch {
    return {};
  }
}

/**
 * 7-day Friend Pass is strictly scoped to signed-in users.
 */
export function getPlusPassDaysLeft(uid: string | null | undefined): number {
  if (!uid) return 0;
  try {
    const raw = localStorage.getItem(`${PLUS_PASS_PREFIX}${uid}`);
    if (!raw) return 0;
    const until = Number(raw);
    if (!Number.isFinite(until) || until <= Date.now()) return 0;
    return Math.max(1, Math.ceil((until - Date.now()) / (24 * 60 * 60 * 1000)));
  } catch {
    return 0;
  }
}

export function activatePlusFriendPass(uid: string): number {
  if (!uid) return 0;
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const until = Date.now() + sevenDaysMs;
  try {
    localStorage.setItem(`${PLUS_PASS_PREFIX}${uid}`, String(until));
  } catch {
    // ignore
  }
  return 7;
}

export function loadAdUnlockedBillIds(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(AD_UNLOCKED_KEY);
    if (!raw) return {};
    const list = JSON.parse(raw) as string[];
    if (!Array.isArray(list)) return {};
    const map: Record<string, boolean> = {};
    list.forEach((id) => {
      if (typeof id === 'string') map[id] = true;
    });
    return map;
  } catch {
    return {};
  }
}

export function unlockBillWithAd(billId: string): Record<string, boolean> {
  const current = loadAdUnlockedBillIds();
  current[billId] = true;
  try {
    localStorage.setItem(AD_UNLOCKED_KEY, JSON.stringify(Object.keys(current).slice(-40)));
  } catch {
    // ignore
  }
  return current;
}
