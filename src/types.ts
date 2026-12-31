export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'JPY';

export interface CurrencyInfo {
  code: CurrencyCode;
  symbol: string;
  label: string;
  minorUnits: number; // 100 for INR/USD/EUR/GBP, 1 for JPY
}

export const CURRENCIES: Record<CurrencyCode, CurrencyInfo> = {
  INR: { code: 'INR', symbol: '₹', label: 'Rupees (₹)', minorUnits: 100 },
  USD: { code: 'USD', symbol: '$', label: 'Dollars ($)', minorUnits: 100 },
  EUR: { code: 'EUR', symbol: '€', label: 'Euros (€)', minorUnits: 100 },
  GBP: { code: 'GBP', symbol: '£', label: 'Pounds (£)', minorUnits: 100 },
  JPY: { code: 'JPY', symbol: '¥', label: 'Yen (¥)', minorUnits: 1 },
};

export interface Friend {
  id: string;
  name: string;
  handle: string; // Optional UPI ID or short handle
  color: string;
  sticker: StickerKind;
}

export type StickerKind = 'onigiri' | 'cat' | 'star' | 'cup' | 'bear' | 'bunny';

export type CardTheme =
  | 'cream'
  | 'sakura'
  | 'midnight'
  | 'matcha'
  | 'retro_diner'
  | 'sunset_soda'
  | 'lavender';

export const CARD_THEMES: {
  id: CardTheme;
  name: string;
  tagline: string;
  plusOnly: boolean;
  swatch: string;
}[] = [
  { id: 'cream', name: 'Classic Cream', tagline: 'Warm paper & sunshine', plusOnly: false, swatch: '#FFD966' },
  { id: 'sakura', name: 'Sakura Picnic', tagline: 'Blossom pink & mint', plusOnly: true, swatch: '#FFB7C5' },
  { id: 'matcha', name: 'Matcha Café', tagline: 'Toasted sesame & pistachio', plusOnly: true, swatch: '#A6E3B8' },
  { id: 'retro_diner', name: 'Cherry Diner', tagline: 'Milkshake coral & cream', plusOnly: true, swatch: '#FF8FA3' },
  { id: 'sunset_soda', name: 'Sunset Soda', tagline: 'Peach fizz & sky blue', plusOnly: true, swatch: '#FFA96B' },
  { id: 'lavender', name: 'Stargazer', tagline: 'Dreamy lilac & butter star', plusOnly: true, swatch: '#C8B6FF' },
  { id: 'midnight', name: 'Night Market', tagline: 'Cozy lantern gold', plusOnly: true, swatch: '#383F73' },
];

export const STICKER_OPTIONS: { kind: StickerKind; color: string; label: string }[] = [
  { kind: 'star', color: '#FFD966', label: 'Star' },
  { kind: 'onigiri', color: '#A6E3B8', label: 'Rice Ball' },
  { kind: 'cat', color: '#FF9E8A', label: 'Kitty' },
  { kind: 'cup', color: '#8AD8F5', label: 'Teacup' },
  { kind: 'bear', color: '#F5C6A5', label: 'Bear' },
  { kind: 'bunny', color: '#D7C4F8', label: 'Bunny' },
];

export type ShareMode = 'everyone' | 'one' | 'custom';

export interface BillItem {
  id: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  shareMode: ShareMode;
  /** Map of friendId -> share weight (e.g. 1, 2). Empty when shareMode === 'everyone'. */
  shares: Record<string, number>;
  /** Local review highlight only (stripped before saving to cloud). */
  needsCheck?: boolean;
  checkReason?: string;
}

export type PaymentStatus = 'unpaid' | 'claimed' | 'settled';

export interface PaymentRecord {
  friendId: string;
  friendName: string;
  amountCents: number;
  status: PaymentStatus;
  note: string;
  proofRef: string;
  updatedAtMs?: number;
}

export interface BillData {
  id: string;
  title: string;
  currency: CurrencyCode;
  ownerId: string; // '' for guest cards
  ownerName: string;
  isGuest: boolean;
  billDate: string; // YYYY-MM-DD
  payerFriendId: string;
  payerHandle: string;
  subtotalCents: number;
  taxCents: number;
  serviceChargeCents: number;
  tipCents: number;
  discountCents: number;
  grandTotalCents: number;
  printedTotalCents: number; // local check helper
  friends: Friend[];
  items: BillItem[];
  createdAtMs: number;
  updatedAtMs: number;
  expiresAtMs: number | null; // null for saved cards, createdAt + 24h for guest cards
}

export interface FriendBreakdown {
  friend: Friend;
  itemsCents: number;
  extrasCents: number;
  discountShareCents: number;
  totalOwedCents: number;
  isPayer: boolean;
  /** Positive means owes payer; negative means gets back; zero means even. */
  netDueCents: number;
}

export type AppView =
  | 'landing'
  | 'wizard'
  | 'share'
  | 'saved'
  | 'about'
  | 'privacy'
  | 'terms'
  | 'contact';
export type WizardStep = 1 | 2 | 3;

export const BILL_LIMITS = {
  MAX_TITLE: 100,
  MAX_NAME: 60,
  MAX_HANDLE: 100,
  MAX_ITEM_NAME: 80,
  MAX_NOTE: 200,
  MAX_PROOF_REF: 80,
  MAX_FRIENDS: 30,
  MAX_ITEMS: 80,
  MAX_CENTS: 100_000_000,
};
