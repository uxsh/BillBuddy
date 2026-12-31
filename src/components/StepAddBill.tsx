import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Crop,
  Plus,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { BILL_LIMITS, BillData, BillItem, CURRENCIES, CurrencyCode } from '../types';
import {
  computeGrandTotalCents,
  computeItemTotalCents,
  computeSubtotalCents,
  formatMoney,
  fromCentsToInput,
  makeId,
  toCents,
} from '../utils/splitMath';
import {
  candidatesToBillItems,
  classifyReceiptLabel,
  filterAndReclassifyCandidates,
  ParsedReceiptCandidate,
} from '../utils/receiptPipeline';
import { ReceiptCropModal } from './ReceiptCropModal';
import { CameraSnapModal } from './CameraSnapModal';
import { BillReadingOverlay } from './BillReadingOverlay';
import { DoodleSparkle } from './ToonDoodles';

interface StepAddBillProps {
  bill: BillData;
  canUndo: boolean;
  onUndo: () => void;
  onUpdateBill: (updater: (prev: BillData) => BillData, recordUndo?: boolean) => void;
  onNext: () => void;
}

/**
 * Resizes huge phone photos down to a crisp max 1800px edge so full photos upload fast
 * while keeping tiny thermal receipt letters super sharp.
 */
function prepareFullPhotoForReading(rawDataUrl: string): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxEdge = 1800;
        const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: rawDataUrl, mimeType: 'image/jpeg' });
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.88), mimeType: 'image/jpeg' });
      } catch {
        resolve({ dataUrl: rawDataUrl, mimeType: 'image/jpeg' });
      }
    };
    img.onerror = () => resolve({ dataUrl: rawDataUrl, mimeType: 'image/jpeg' });
    img.src = rawDataUrl;
  });
}

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/$/, '') || '';

export function StepAddBill({ bill, canUndo, onUndo, onUpdateBill, onNext }: StepAddBillProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraNativeInputRef = useRef<HTMLInputElement>(null);
  const manualNameRef = useRef<HTMLInputElement>(null);

  const [originalPhotoUrl, setOriginalPhotoUrl] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [showCropper, setShowCropper] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);

  const [readingPhoto, setReadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [photoNotice, setPhotoNotice] = useState('');

  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newPrice, setNewPrice] = useState('');

  const subtotalCents = computeSubtotalCents(bill.items);
  const grandTotalCents = computeGrandTotalCents(bill);
  const hasPrintedCheck = bill.printedTotalCents > 0;
  const totalDiff = hasPrintedCheck ? grandTotalCents - bill.printedTotalCents : 0;
  const currencySymbol = CURRENCIES[bill.currency].symbol;
  const itemsToCheckCount = bill.items.filter(
    (it) => it.needsCheck || !it.name.trim() || it.unitPriceCents <= 0
  ).length;

  function addBlankRowAndFocus() {
    manualNameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => manualNameRef.current?.focus(), 180);
  }

  async function sendPhotoForReading(rawDataUrl: string) {
    setPhotoPreview(rawDataUrl);
    setPhotoError('');
    setPhotoNotice('');
    setReadingPhoto(true);

    try {
      const prepared = await prepareFullPhotoForReading(rawDataUrl);
      const res = await fetch(`${API_BASE_URL}/api/parse-bill`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: prepared.dataUrl,
          mimeType: prepared.mimeType,
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPhotoError(
          payload?.error ||
            "That didn't work—we couldn't read that photo properly. Please add the items manually for this card."
        );
        return;
      }

      const extractedCurrency: CurrencyCode = ['INR', 'USD', 'EUR', 'GBP', 'JPY'].includes(payload.currency)
        ? payload.currency
        : bill.currency;

      const rawCandidates: ParsedReceiptCandidate[] = Array.isArray(payload.items)
        ? payload.items.map((it: { name?: string | null; quantity?: number | null; unitPrice?: number | null }) => ({
            name: typeof it.name === 'string' && it.name.trim() ? it.name.trim() : null,
            quantity: typeof it.quantity === 'number' && it.quantity >= 1 ? it.quantity : null,
            unitPrice: typeof it.unitPrice === 'number' && it.unitPrice > 0 ? it.unitPrice : null,
            needsCheck: !it.name || typeof it.unitPrice !== 'number' || it.unitPrice <= 0 || !it.quantity,
          }))
        : [];

      const filtered = filterAndReclassifyCandidates(rawCandidates);
      const finalItems = candidatesToBillItems(filtered.items, extractedCurrency);

      if (finalItems.length === 0) {
        setPhotoError(
          "That didn't work—we couldn't spot any bill items in that photo. Please add the items manually for this card."
        );
        return;
      }

      const taxVal =
        payload.taxIncludedInItems
          ? 0
          : typeof payload.tax === 'number' && payload.tax > 0
          ? payload.tax
          : filtered.extraTax;
      const serviceVal =
        typeof payload.serviceCharge === 'number' && payload.serviceCharge > 0
          ? payload.serviceCharge
          : filtered.extraService;
      const tipVal = typeof payload.tip === 'number' && payload.tip > 0 ? payload.tip : 0;
      const discountVal =
        typeof payload.discount === 'number' && payload.discount > 0
          ? payload.discount
          : filtered.extraDiscount;
      const printedTotalVal = typeof payload.printedTotal === 'number' ? payload.printedTotal : 0;

      onUpdateBill(
        (prev) => ({
          ...prev,
          title: prev.title || (typeof payload.title === 'string' ? payload.title.slice(0, BILL_LIMITS.MAX_TITLE) : ''),
          currency: extractedCurrency,
          items: finalItems,
          taxCents: toCents(taxVal, extractedCurrency),
          serviceChargeCents: toCents(serviceVal, extractedCurrency),
          tipCents: toCents(tipVal, extractedCurrency),
          discountCents: toCents(discountVal, extractedCurrency),
          printedTotalCents: toCents(printedTotalVal, extractedCurrency),
        }),
        true
      );

      const flaggedCount = finalItems.filter((it) => it.needsCheck).length;
      if (flaggedCount > 0) {
        setPhotoNotice(
          `Found ${finalItems.length} items — ${flaggedCount} need${flaggedCount === 1 ? 's' : ''} a quick tap below.`
        );
      } else if (payload.taxIncludedInItems) {
        setPhotoNotice(
          `All done! Listed ${finalItems.length} items (taxes were already inside item prices, so we didn't add them twice).`
        );
      } else {
        setPhotoNotice(`All done! Listed ${finalItems.length} items. Give them a quick glance below.`);
      }
    } catch {
      setPhotoError(
        "That didn't work right now. Please add the items manually for this card."
      );
    } finally {
      setReadingPhoto(false);
    }
  }

  function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setPhotoError('');
    setPhotoNotice('');

    if (!file.type.startsWith('image/')) {
      setPhotoError('Please pick a regular photo (JPG, PNG, WebP, or HEIC), or add the items manually for this card.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setPhotoError("That didn't work—please try another photo or add the items manually for this card.");
        return;
      }
      setOriginalPhotoUrl(dataUrl);
      void sendPhotoForReading(dataUrl);
    };
    reader.readAsDataURL(file);
  }

  function handleAddManualItem(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    const priceCents = toCents(newPrice, bill.currency);
    const qty = Math.max(1, Math.min(99, parseInt(newQty, 10) || 1));
    if (!trimmed || priceCents <= 0) return;
    if (bill.items.length >= BILL_LIMITS.MAX_ITEMS) return;

    const item: BillItem = {
      id: makeId('it'),
      name: trimmed.slice(0, BILL_LIMITS.MAX_ITEM_NAME),
      quantity: qty,
      unitPriceCents: priceCents,
      shareMode: 'everyone',
      shares: {},
      needsCheck: false,
    };

    onUpdateBill((prev) => ({ ...prev, items: [...prev.items, item] }), true);
    setNewName('');
    setNewQty('1');
    setNewPrice('');
  }

  function updateItem(id: string, patch: Partial<BillItem>) {
    onUpdateBill(
      (prev) => ({
        ...prev,
        items: prev.items.map((it) => {
          if (it.id !== id) return it;
          const next = { ...it, ...patch };
          const hasValidName = next.name.trim().length > 0;
          const hasValidPrice = next.unitPriceCents > 0;
          if (hasValidName && hasValidPrice) {
            next.needsCheck = false;
            next.checkReason = undefined;
          } else if (!hasValidName && !hasValidPrice) {
            next.needsCheck = true;
            next.checkReason = "Couldn't read name & price";
          } else if (!hasValidName) {
            next.needsCheck = true;
            next.checkReason = "Couldn't read this name";
          } else {
            next.needsCheck = true;
            next.checkReason = "Couldn't read this price";
          }
          return next;
        }),
      }),
      false
    );
  }

  function removeItem(id: string) {
    onUpdateBill(
      (prev) => ({
        ...prev,
        items: prev.items.filter((it) => it.id !== id),
      }),
      true
    );
  }

  const sneakyTaxItems = bill.items.filter(
    (it) => it.name.trim().length > 0 && classifyReceiptLabel(it.name) !== 'item'
  );

  function removeSneakyTaxLinesFromBill() {
    onUpdateBill((prev) => {
      const kept: BillItem[] = [];
      let movedTax = 0;
      let movedService = 0;
      let movedDiscount = 0;
      for (const it of prev.items) {
        if (!it.name.trim()) {
          kept.push(it);
          continue;
        }
        const kind = classifyReceiptLabel(it.name);
        if (kind === 'item') {
          kept.push(it);
        } else if (kind === 'tax') {
          movedTax += computeItemTotalCents(it);
        } else if (kind === 'serviceCharge') {
          movedService += computeItemTotalCents(it);
        } else if (kind === 'discount') {
          movedDiscount += computeItemTotalCents(it);
        }
      }
      return {
        ...prev,
        items: kept,
        taxCents: prev.taxCents > 0 ? prev.taxCents : movedTax,
        serviceChargeCents: prev.serviceChargeCents > 0 ? prev.serviceChargeCents : movedService,
        discountCents: prev.discountCents > 0 ? prev.discountCents : movedDiscount,
      };
    }, true);
  }

  return (
    <div className="space-y-4 sm:space-y-5 toon-pop">
      {/* Header row + Undo */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold text-[#6C5A4B]">Step 1 of 3</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#2B2118]">Add your bill</h2>
        </div>
        {canUndo && (
          <button
            type="button"
            onClick={onUndo}
            className="toon-pill-btn bg-[#FFFCF4] text-[#2B2118] px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 min-h-[42px]"
          >
            <Undo2 className="w-4 h-4" />
            Undo
          </button>
        )}
      </div>

      {/* Snap Camera OR Upload Full Receipt Photo — front & center in viewport */}
      <div className="toon-card p-4 sm:p-5 bg-[#EBF7FC]">
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="w-20 h-20 sm:w-22 sm:h-22 shrink-0 rounded-2xl overflow-hidden border-[2.5px] border-[#2B2118] bg-[#FFF8E7]">
            {photoPreview ? (
              <img
                src={photoPreview}
                alt="Uploaded bill photo preview"
                className="w-full h-full object-cover"
              />
            ) : (
              <img
                src="/src/assets/images/sticker_camera_snap_1798664276930.jpg"
                alt="Cartoon camera ready to snap your bill"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            )}
          </div>

          <div className="flex-1 text-center sm:text-left w-full">
            <h3 className="font-display text-lg sm:text-xl font-bold text-[#2B2118] mb-0.5">
              Snap or upload the full bill
            </h3>
            <p className="text-xs sm:text-sm font-bold text-[#4A3B2E] mb-3">
              Take a live photo with your camera or pick one from your device—we list every item cleanly.
            </p>

            {/* Hidden file inputs: one for native camera capture, one for saved device photos */}
            <input
              ref={cameraNativeInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoSelected}
              className="hidden"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelected}
              className="hidden"
            />

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={readingPhoto}
                onClick={() => setShowCameraModal(true)}
                className="toon-pill-btn bg-[#FFD966] text-[#2B2118] px-4 sm:px-5 py-2.5 text-sm inline-flex items-center justify-center gap-2 min-h-[46px]"
              >
                <Camera className="w-4 h-4 stroke-[2.5] shrink-0" />
                <span>Take Photo</span>
              </button>

              <button
                type="button"
                disabled={readingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="toon-pill-btn bg-[#8AD8F5] text-[#2B2118] px-4 sm:px-5 py-2.5 text-sm inline-flex items-center justify-center gap-2 min-h-[46px]"
              >
                <Upload className="w-4 h-4 stroke-[2.5] shrink-0" />
                <span>{photoPreview ? 'New Upload' : 'Upload Photo'}</span>
              </button>

              {originalPhotoUrl && !readingPhoto && (
                <button
                  type="button"
                  onClick={() => setShowCropper(true)}
                  className="col-span-2 sm:col-span-1 text-xs font-extrabold text-[#4A3B2E] underline inline-flex items-center justify-center gap-1 py-1.5"
                >
                  <Crop className="w-3.5 h-3.5" />
                  Crop or turn photo
                </button>
              )}
            </div>
          </div>
        </div>

        {photoError && (
          <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl border-2 border-[#2B2118] bg-[#FFE5DF] px-3.5 py-2.5 text-xs sm:text-sm font-bold text-[#6E1F13]">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{photoError}</span>
            </div>
            <button
              type="button"
              onClick={addBlankRowAndFocus}
              className="px-3.5 py-1.5 rounded-full border-2 border-[#2B2118] bg-[#FFFFFF] text-[#2B2118] text-xs font-extrabold whitespace-nowrap self-start sm:self-center min-h-[38px]"
            >
              Add manually
            </button>
          </div>
        )}

        {photoNotice && (
          <div className="mt-3 flex items-center gap-2 rounded-2xl border-2 border-[#2B2118] bg-[#E3F7E9] px-3.5 py-2.5 text-xs sm:text-sm font-bold text-[#1D5435]">
            <DoodleSparkle className="w-4 h-4 shrink-0" fill="#A6E3B8" />
            <span>{photoNotice}</span>
          </div>
        )}
      </div>

      {/* Bill Name, Date & Currency */}
      <div className="toon-card p-4 sm:p-5">
        <div className="grid grid-cols-2 sm:grid-cols-12 gap-3">
          <div className="col-span-2 sm:col-span-6">
            <label htmlFor="bill-title" className="block text-xs sm:text-sm font-extrabold text-[#4A3B2E] mb-1">
              What is this bill for?
            </label>
            <input
              id="bill-title"
              type="text"
              maxLength={BILL_LIMITS.MAX_TITLE}
              placeholder="Sunday Ramen, Road Trip Coffee..."
              value={bill.title}
              onChange={(e) => onUpdateBill((p) => ({ ...p, title: e.target.value }), false)}
              className="toon-input w-full px-3.5 py-2.5 text-sm sm:text-base min-h-[44px]"
            />
          </div>

          <div className="col-span-1 sm:col-span-3">
            <label htmlFor="bill-date" className="block text-xs sm:text-sm font-extrabold text-[#4A3B2E] mb-1">
              Date
            </label>
            <input
              id="bill-date"
              type="date"
              value={bill.billDate}
              onChange={(e) => onUpdateBill((p) => ({ ...p, billDate: e.target.value }), false)}
              className="toon-input w-full px-3 py-2.5 text-sm min-h-[44px]"
            />
          </div>

          <div className="col-span-1 sm:col-span-3">
            <label htmlFor="bill-currency" className="block text-xs sm:text-sm font-extrabold text-[#4A3B2E] mb-1">
              Money
            </label>
            <select
              id="bill-currency"
              value={bill.currency}
              onChange={(e) => onUpdateBill((p) => ({ ...p, currency: e.target.value as CurrencyCode }), false)}
              className="toon-input w-full px-3 py-2.5 text-sm min-h-[44px]"
            >
              {Object.values(CURRENCIES).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Bill items editor */}
      <div className="toon-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-display text-lg sm:text-xl font-bold text-[#2B2118]">
              {itemsToCheckCount > 0 ? 'Check these lines' : 'Bill items'}
            </h3>
            {itemsToCheckCount > 0 && (
              <span className="toon-check-bounce inline-flex items-center px-2.5 py-0.5 rounded-full border-2 border-[#2B2118] bg-[#FF9E8A] text-[#2B2118] text-xs font-extrabold">
                Needs a quick tap ({itemsToCheckCount})
              </span>
            )}
          </div>

          <span className="text-xs sm:text-sm font-extrabold text-[#6C5A4B] tabular-nums">
            {bill.items.length} {bill.items.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        {sneakyTaxItems.length > 0 && (
          <div className="mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl border-2 border-[#2B2118] bg-[#FFEFA8] px-3.5 py-2.5">
            <p className="text-xs sm:text-sm font-bold text-[#2B2118]">
              Found {sneakyTaxItems.length} tax or total {sneakyTaxItems.length === 1 ? 'line' : 'lines'} mixed into items ({sneakyTaxItems.map((i) => i.name).slice(0, 3).join(', ')}).
            </p>
            <button
              type="button"
              onClick={removeSneakyTaxLinesFromBill}
              className="toon-pill-btn bg-[#FFFFFF] text-[#2B2118] px-3.5 py-1.5 text-xs whitespace-nowrap min-h-[38px]"
            >
              Remove from items
            </button>
          </div>
        )}

        {/* Quick add row */}
        <form onSubmit={handleAddManualItem} className="grid grid-cols-12 gap-2 mb-4">
          <input
            ref={manualNameRef}
            type="text"
            maxLength={BILL_LIMITS.MAX_ITEM_NAME}
            placeholder="Item name (e.g. Masala Chai)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="toon-input col-span-12 sm:col-span-6 px-3.5 py-2.5 text-sm sm:text-base min-h-[44px]"
            aria-label="New item name"
          />
          <input
            type="number"
            min="1"
            max="99"
            step="1"
            value={newQty}
            onChange={(e) => setNewQty(e.target.value)}
            className="toon-input col-span-4 sm:col-span-2 px-2.5 py-2.5 text-sm sm:text-base text-center tabular-nums min-h-[44px]"
            aria-label="Quantity"
            placeholder="Qty"
          />
          <div className="col-span-8 sm:col-span-2 relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-[#6C5A4B]">{currencySymbol}</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              placeholder="Price"
              className="toon-input w-full pl-7 pr-2.5 py-2.5 text-sm sm:text-base tabular-nums min-h-[44px]"
              aria-label="Price per item"
            />
          </div>
          <button
            type="submit"
            disabled={!newName.trim() || !newPrice || Number(newPrice) <= 0}
            className="toon-pill-btn col-span-12 sm:col-span-2 bg-[#FFD966] text-[#2B2118] px-4 py-2.5 text-sm sm:text-base inline-flex items-center justify-center gap-1 min-h-[44px]"
          >
            <Plus className="w-4 h-4 stroke-[2.8]" />
            Add
          </button>
        </form>

        {bill.items.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-[#2B2118]/25 py-6 px-4 text-center">
            <p className="font-display text-base sm:text-lg font-bold text-[#4A3B2E] mb-1">No items added yet</p>
            <p className="text-xs sm:text-sm font-bold text-[#6C5A4B]">
              Tap Take Photo or Upload Photo above, or type your first dish and price.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {bill.items.map((item) => {
              const lineTotal = computeItemTotalCents(item);
              const flagged = Boolean(item.needsCheck || !item.name.trim() || item.unitPriceCents <= 0);
              const reasonText =
                item.checkReason ||
                (!item.name.trim()
                  ? "Couldn't read this name"
                  : item.unitPriceCents <= 0
                  ? "Couldn't read this price"
                  : 'Check this line');

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl p-2.5 transition-colors ${
                    flagged
                      ? 'bg-[#FFEED6] border-2 border-dashed border-[#C95C2B]'
                      : 'border-b-2 border-dashed border-[#2B2118]/15 rounded-none px-0'
                  }`}
                >
                  {flagged && (
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="toon-check-bounce inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border-2 border-[#2B2118] bg-[#FFD966] text-[#2B2118] text-xs font-extrabold">
                        Check me!
                      </span>
                      <span className="text-xs font-extrabold text-[#9A3A14]">{reasonText} — fix by hand</span>
                    </div>
                  )}

                  <div className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      maxLength={BILL_LIMITS.MAX_ITEM_NAME}
                      placeholder="Type item name"
                      value={item.name}
                      onChange={(e) => updateItem(item.id, { name: e.target.value })}
                      className={`toon-input col-span-12 sm:col-span-5 px-3 py-2 text-sm min-h-[44px] ${
                        !item.name.trim() ? 'bg-[#FFF5EE]' : ''
                      }`}
                      aria-label="Item name"
                    />
                    <div className="col-span-4 sm:col-span-2 flex items-center gap-1">
                      <span className="text-xs font-extrabold text-[#6C5A4B]">×</span>
                      <input
                        type="number"
                        min="1"
                        max="99"
                        value={item.quantity}
                        onChange={(e) =>
                          updateItem(item.id, {
                            quantity: Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 1)),
                          })
                        }
                        className="toon-input w-full px-2 py-2 text-sm text-center tabular-nums min-h-[44px]"
                        aria-label="Item quantity"
                      />
                    </div>
                    <div className="col-span-5 sm:col-span-2 relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#6C5A4B]">
                        {currencySymbol}
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Price?"
                        value={fromCentsToInput(item.unitPriceCents, bill.currency)}
                        onChange={(e) =>
                          updateItem(item.id, { unitPriceCents: toCents(e.target.value, bill.currency) })
                        }
                        className={`toon-input w-full pl-6 pr-2 py-2 text-sm tabular-nums min-h-[44px] ${
                          item.unitPriceCents <= 0 ? 'bg-[#FFF5EE]' : ''
                        }`}
                        aria-label="Item unit price"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-2 text-right font-display font-bold text-sm sm:text-base text-[#2B2118] tabular-nums">
                      {item.unitPriceCents > 0 ? formatMoney(lineTotal, bill.currency) : '—'}
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="w-10 h-10 rounded-full hover:bg-[#FFE5DF] flex items-center justify-center text-[#8A2E20] transition-colors"
                        aria-label={`Remove ${item.name || 'item'}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Extras & Total check */}
      <div className="toon-card p-4 sm:p-5">
        <h3 className="font-display text-lg sm:text-xl font-bold text-[#2B2118] mb-3">
          Tax, tip & discount (optional)
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
          {[
            { key: 'taxCents' as const, label: 'Tax / GST' },
            { key: 'serviceChargeCents' as const, label: 'Service charge' },
            { key: 'tipCents' as const, label: 'Tip' },
            { key: 'discountCents' as const, label: 'Discount (−)' },
          ].map((field) => (
            <div key={field.key}>
              <label htmlFor={field.key} className="block text-xs font-extrabold text-[#5A4A3B] mb-1">
                {field.label}
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#6C5A4B]">
                  {currencySymbol}
                </span>
                <input
                  id={field.key}
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  value={fromCentsToInput(bill[field.key], bill.currency)}
                  onChange={(e) =>
                    onUpdateBill(
                      (p) => ({ ...p, [field.key]: toCents(e.target.value, p.currency) }),
                      false
                    )
                  }
                  className="toon-input w-full pl-7 pr-2.5 py-2 text-sm tabular-nums min-h-[44px]"
                />
              </div>
            </div>
          ))}
        </div>

        {/* Printed total match check */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t-2 border-dashed border-[#2B2118]/20">
          <div className="flex items-center gap-2.5 flex-wrap">
            <label htmlFor="printed-total" className="text-xs sm:text-sm font-extrabold text-[#5A4A3B] whitespace-nowrap">
              Total on paper bill:
            </label>
            <div className="relative w-28 sm:w-32">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#6C5A4B]">
                {currencySymbol}
              </span>
              <input
                id="printed-total"
                type="number"
                min="0"
                step="0.01"
                placeholder="Optional"
                value={fromCentsToInput(bill.printedTotalCents, bill.currency)}
                onChange={(e) =>
                  onUpdateBill(
                    (p) => ({ ...p, printedTotalCents: toCents(e.target.value, p.currency) }),
                    false
                  )
                }
                className="toon-input w-full pl-7 pr-2.5 py-2 text-sm tabular-nums min-h-[42px]"
              />
            </div>
            {hasPrintedCheck && bill.items.length > 0 && (
              <span
                className={`inline-flex items-center gap-1 text-xs font-extrabold ${
                  totalDiff === 0 ? 'text-[#1D6B3F]' : 'text-[#9A4E00]'
                }`}
              >
                {totalDiff === 0 ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Matches the bill!
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4" />
                    Off by {formatMoney(Math.abs(totalDiff), bill.currency)}
                  </>
                )}
              </span>
            )}
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs font-extrabold text-[#6C5A4B] tabular-nums">
              Items {formatMoney(subtotalCents, bill.currency)}
            </p>
            <p className="font-display text-2xl sm:text-3xl font-bold text-[#2B2118] tabular-nums">
              {formatMoney(grandTotalCents, bill.currency)}
            </p>
          </div>
        </div>
      </div>

      {/* Compact Sticky Bottom Action Bar — always visible without scrolling */}
      <div className="sticky bottom-2 z-20 rounded-2xl border-[2.5px] border-[#2B2118] bg-[#FFF8E7]/95 backdrop-blur-xs shadow-[0_4px_0_#2B2118] px-3.5 py-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold text-[#6C5A4B] truncate">
            {itemsToCheckCount > 0
              ? `${itemsToCheckCount} ${itemsToCheckCount === 1 ? 'line needs' : 'lines need'} a tap`
              : `${bill.items.length} ${bill.items.length === 1 ? 'item' : 'items'}`}
          </p>
          <p className="font-display text-lg sm:text-xl font-bold text-[#2B2118] tabular-nums leading-tight">
            {formatMoney(grandTotalCents, bill.currency)}
          </p>
        </div>

        <button
          type="button"
          disabled={bill.items.length === 0}
          onClick={onNext}
          className="toon-pill-btn bg-[#FFD966] text-[#2B2118] px-5 sm:px-7 py-2.5 text-sm sm:text-base inline-flex items-center gap-1.5 whitespace-nowrap min-h-[46px]"
        >
          <span>Next: Pick Friends</span>
          <ArrowRight className="w-4 h-4 stroke-[2.6]" />
        </button>
      </div>

      {/* Live Camera Snap Modal */}
      {showCameraModal && (
        <CameraSnapModal
          onCapture={(dataUrl) => {
            setShowCameraModal(false);
            setOriginalPhotoUrl(dataUrl);
            void sendPhotoForReading(dataUrl);
          }}
          onFallbackNativeCamera={() => {
            setShowCameraModal(false);
            cameraNativeInputRef.current?.click();
          }}
          onFallbackGallery={() => {
            setShowCameraModal(false);
            fileInputRef.current?.click();
          }}
          onClose={() => setShowCameraModal(false)}
        />
      )}

      {/* Engaging Photo Reading Overlay */}
      {readingPhoto && <BillReadingOverlay previewUrl={photoPreview} />}

      {/* Optional crop / rotate modal */}
      {showCropper && originalPhotoUrl && (
        <ReceiptCropModal
          imageDataUrl={originalPhotoUrl}
          onConfirmCrop={(croppedUrl) => {
            setShowCropper(false);
            void sendPhotoForReading(croppedUrl);
          }}
          onSkipToManual={() => {
            setShowCropper(false);
            addBlankRowAndFocus();
          }}
          onCancel={() => setShowCropper(false)}
        />
      )}
    </div>
  );
}
