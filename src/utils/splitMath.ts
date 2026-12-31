import { BillData, BillItem, CURRENCIES, CurrencyCode, Friend, FriendBreakdown } from '../types';

export function makeId(prefix = ''): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  let out = '';
  for (let i = 0; i < arr.length; i += 1) {
    out += chars[arr[i] % chars.length];
  }
  return prefix ? `${prefix}_${out}` : out;
}

export function toCents(amount: number | string, currency: CurrencyCode): number {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (!Number.isFinite(num) || num < 0) return 0;
  const factor = CURRENCIES[currency].minorUnits;
  return Math.min(100_000_000, Math.round(num * factor));
}

export function fromCentsToInput(cents: number, currency: CurrencyCode): string {
  if (!cents) return '';
  const factor = CURRENCIES[currency].minorUnits;
  if (factor === 1) return String(Math.round(cents));
  const val = cents / factor;
  return Number.isInteger(val) ? String(val) : val.toFixed(2).replace(/\.?0+$/, '');
}

/**
 * Friendly money formatting: drops ".00" for whole rupees/dollars so amounts stay calm and readable.
 */
export function formatMoney(cents: number, currency: CurrencyCode): string {
  const info = CURRENCIES[currency];
  const isNeg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const factor = info.minorUnits;

  let formatted: string;
  if (factor === 1) {
    formatted = abs.toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US');
  } else {
    const whole = Math.floor(abs / factor);
    const rem = abs % factor;
    const wholeStr = whole.toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US');
    formatted = rem === 0 ? wholeStr : `${wholeStr}.${String(rem).padStart(2, '0')}`;
  }

  return `${isNeg ? '-' : ''}${info.symbol}${formatted}`;
}

export function computeItemTotalCents(item: BillItem): number {
  return Math.max(0, Math.round(item.quantity * item.unitPriceCents));
}

export function computeSubtotalCents(items: BillItem[]): number {
  return items.reduce((sum, item) => sum + computeItemTotalCents(item), 0);
}

export function computeGrandTotalCents(bill: Pick<BillData, 'items' | 'taxCents' | 'serviceChargeCents' | 'tipCents' | 'discountCents'>): number {
  const sub = computeSubtotalCents(bill.items);
  return Math.max(0, sub + bill.taxCents + bill.serviceChargeCents + bill.tipCents - bill.discountCents);
}

/**
 * Splits an integer total fairly across weighted buckets using the largest-remainder method
 * so the sum of rounded shares always equals `total` down to the exact rupee/cent.
 */
export function distributeFairly(total: number, weights: number[]): number[] {
  const n = weights.length;
  if (n === 0) return [];
  const totalWeight = weights.reduce((a, b) => a + Math.max(0, b), 0);
  if (totalWeight <= 0) return weights.map(() => 0);

  const exact = weights.map((w) => (total * Math.max(0, w)) / totalWeight);
  const floored = exact.map((e) => Math.floor(e));
  let remainder = total - floored.reduce((a, b) => a + b, 0);

  const order = exact
    .map((e, idx) => ({ idx, frac: e - Math.floor(e) }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < order.length && remainder > 0; i += 1) {
    floored[order[i].idx] += 1;
    remainder -= 1;
  }

  return floored;
}

export function getItemWeights(item: BillItem, friends: Friend[]): number[] {
  if (friends.length === 0) return [];
  if (item.shareMode === 'everyone') {
    return friends.map(() => 1);
  }
  const weights = friends.map((f) => Math.max(0, Number(item.shares[f.id]) || 0));
  const sum = weights.reduce((a, b) => a + b, 0);
  // If nobody is selected yet on an item, treat it as unassigned (0 weights)
  if (sum <= 0) return friends.map(() => 0);
  return weights;
}

export function getUnassignedItemCount(items: BillItem[], friends: Friend[]): number {
  if (friends.length === 0) return items.length;
  return items.filter((item) => {
    const weights = getItemWeights(item, friends);
    return weights.reduce((a, b) => a + b, 0) <= 0;
  }).length;
}

export function computeSplitBreakdown(bill: BillData): {
  breakdowns: FriendBreakdown[];
  assignedSubtotalCents: number;
  unassignedCents: number;
  grandTotalCents: number;
} {
  const { friends, items } = bill;
  const subtotal = computeSubtotalCents(items);
  const extrasTotal = bill.taxCents + bill.serviceChargeCents + bill.tipCents;
  const discountTotal = bill.discountCents;
  const grandTotalCents = Math.max(0, subtotal + extrasTotal - discountTotal);

  if (friends.length === 0) {
    return {
      breakdowns: [],
      assignedSubtotalCents: 0,
      unassignedCents: subtotal,
      grandTotalCents,
    };
  }

  const friendItemCents = friends.map(() => 0);
  let assignedSubtotalCents = 0;

  for (const item of items) {
    const lineTotal = computeItemTotalCents(item);
    const weights = getItemWeights(item, friends);
    const wSum = weights.reduce((a, b) => a + b, 0);
    if (wSum > 0) {
      assignedSubtotalCents += lineTotal;
      const split = distributeFairly(lineTotal, weights);
      split.forEach((cents, idx) => {
        friendItemCents[idx] += cents;
      });
    }
  }

  // Spread extras (tax + service + tip) proportionally to each friend's item share (or evenly if all 0)
  const extrasWeights =
    assignedSubtotalCents > 0 ? friendItemCents : friends.map(() => 1);
  const extrasSplit = distributeFairly(extrasTotal, extrasWeights);
  const discountSplit = distributeFairly(Math.min(discountTotal, assignedSubtotalCents + extrasTotal), extrasWeights);

  // Build initial rounded totals
  const rawTotals = friends.map((_, idx) =>
    Math.max(0, friendItemCents[idx] + extrasSplit[idx] - discountSplit[idx])
  );

  // If every item is assigned, guarantee friend totals sum to exact grandTotalCents
  const unassignedCents = Math.max(0, subtotal - assignedSubtotalCents);
  if (unassignedCents === 0) {
    const currentSum = rawTotals.reduce((a, b) => a + b, 0);
    let diff = grandTotalCents - currentSum;
    let cursor = 0;
    while (diff !== 0 && cursor < rawTotals.length * 3) {
      const idx = cursor % rawTotals.length;
      if (diff > 0) {
        rawTotals[idx] += 1;
        diff -= 1;
      } else if (rawTotals[idx] > 0) {
        rawTotals[idx] -= 1;
        diff += 1;
      }
      cursor += 1;
    }
  }

  const breakdowns: FriendBreakdown[] = friends.map((friend, idx) => {
    const totalOwedCents = rawTotals[idx];
    const isPayer = friend.id === bill.payerFriendId;
    const netDueCents = isPayer ? totalOwedCents - grandTotalCents : totalOwedCents;
    return {
      friend,
      itemsCents: friendItemCents[idx],
      extrasCents: extrasSplit[idx],
      discountShareCents: discountSplit[idx],
      totalOwedCents,
      isPayer,
      netDueCents,
    };
  });

  return {
    breakdowns,
    assignedSubtotalCents,
    unassignedCents,
    grandTotalCents,
  };
}

export function formatCountdown(expiresAtMs: number | null, nowMs: number): string {
  if (!expiresAtMs) return '';
  const diff = Math.max(0, expiresAtMs - nowMs);
  if (diff <= 0) return 'Expired';
  const totalSec = Math.floor(diff / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m left`;
  return `${mins}m ${String(secs).padStart(2, '0')}s left`;
}

export function createBlankBill(): BillData {
  const now = Date.now();
  const d = new Date(now);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return {
    id: makeId('b'),
    title: '',
    currency: 'INR',
    ownerId: '',
    ownerName: '',
    isGuest: true,
    billDate: `${yyyy}-${mm}-${dd}`,
    payerFriendId: '',
    payerHandle: '',
    subtotalCents: 0,
    taxCents: 0,
    serviceChargeCents: 0,
    tipCents: 0,
    discountCents: 0,
    grandTotalCents: 0,
    printedTotalCents: 0,
    friends: [],
    items: [],
    createdAtMs: now,
    updatedAtMs: now,
    expiresAtMs: now + 24 * 60 * 60 * 1000,
  };
}

export function buildUpiLink(handle: string, amountCents: number, note: string, currency: CurrencyCode): string | null {
  const clean = handle.trim();
  if (!clean.includes('@') || currency !== 'INR') return null;
  const amountStr = (amountCents / 100).toFixed(2);
  const params = new URLSearchParams({
    pa: clean,
    pn: 'Bill Buddy',
    am: amountStr,
    cu: 'INR',
    tn: note.slice(0, 40) || 'Bill split',
  });
  return `upi://pay?${params.toString()}`;
}
