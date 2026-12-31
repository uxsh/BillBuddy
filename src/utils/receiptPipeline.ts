import { BILL_LIMITS, BillItem, CurrencyCode } from '../types';
import { makeId, toCents } from './splitMath';

export interface ParsedReceiptCandidate {
  name: string | null;
  quantity: number | null;
  unitPrice: number | null;
  needsCheck: boolean;
  checkReason?: string;
}

export interface ReceiptParseResult {
  title: string;
  currency: CurrencyCode | null;
  items: ParsedReceiptCandidate[];
  tax: number | null;
  serviceCharge: number | null;
  tip: number | null;
  discount: number | null;
  printedTotal: number | null;
  subtotal: number | null;
  needsTextHelper: boolean;
  messyReasons: string[];
  source: 'local-rules' | 'text-helper';
}

export type LineKind =
  | 'item'
  | 'subtotal'
  | 'tax'
  | 'serviceCharge'
  | 'tip'
  | 'discount'
  | 'total'
  | 'skip'
  | 'tax-section-start';

/**
 * Strips personal and payment details before any text ever leaves the device.
 * Removes phone numbers, emails, UPI IDs, and card/account/IFSC fragments.
 */
export function scrubReceiptText(raw: string): string {
  return raw
    // Emails
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[removed]')
    // UPI handles like name@okhdfcbank, shop@ybl, 9876543210@paytm
    .replace(
      /\b[a-zA-Z0-9._-]{2,}@(?:upi|ybl|ibl|axl|okaxis|okhdfcbank|okicici|oksbi|paytm|apl|fbl|icici|sbi|hdfc|kotak|barodampay|waaxis|wahdfcbank|wasbi|waicici|jio|postbank|airtel|pingpay|pz|freecharge|mobikwik|cnrb|pnb|unionbank|indus)\b/gi,
      '[removed]'
    )
    // Masked card numbers like XXXX-XXXX-1234, **** 4321, XX1234
    .replace(/(?:\b(?:x|\*|#){2,}[\s-]*){1,3}\d{2,6}\b/gi, '[removed]')
    // Long card / account / reference digit runs (10+ digits, allowing spaces/dashes)
    .replace(/\b(?:\d[\s-]?){10,19}\b/g, '[removed]')
    // Phone numbers (with optional +91 / country code)
    .replace(/(?:\+\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,5}\b/g, (match) => {
      const digitsOnly = match.replace(/\D/g, '');
      return digitsOnly.length >= 9 ? '[removed]' : match;
    })
    // Labeled account / card / GSTIN / FSSAI / IFSC / UTR lines
    .replace(
      /\b(?:ifsc|utr|rrn|acct|account|a\/c|card\s*no|auth\s*code|tid|mid|gstin|fssai|pan)\s*[:#-]?\s*[a-zA-Z0-9*-]{4,}/gi,
      '[removed]'
    )
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

// Section headers that start a tax breakup table at the bottom of GST receipts
const TAX_SECTION_START_RE =
  /\b(?:tax\s*(?:summary|break\s*up|breakup|details?|analysis)|gst\s*(?:summary|break\s*up|breakup|details?)|vat\s*summary|hsn\s*\/?\s*sac\s*(?:summary|wise))\b/i;

// Non-item summary/metadata/tax lines that must NEVER become food/product items.
// Includes common on-device reading typos like "cest" (CGST), "sest" (SGST), "scst", "sost", "cost (2 5)", "1gst", "round0ff".
const TAXABLE_OR_SKIP_RE =
  /\b(?:taxable(?:\s*(?:amt|amount|val|value|total|sum))?|total\s*taxable|net\s*taxable|basic\s*(?:amt|amount)|gross\s*(?:amt|amount|total)|before\s*tax|excl\.?\s*tax|ex\.?\s*tax|without\s*tax|total\s*(?:qty|quantity|items?|pcs?|units?)|no\.?\s*of\s*items?|item\s*count|qty\s*total|round\s*[-]?\s*[o0]f+f?|round\s*[-]?\s*adj|r\s*\/\s*off|rnd\s*off|rounding|roundotf|change\s*(?:due|returned|amt)?|cash\s*(?:paid|tendered|rec(?:ei)?ved|given)?|card\s*(?:paid|sale|payment)?|upi\s*(?:paid|payment)?|gpay|phonepe|paytm|tendered|amount\s*paid|paid\s*amount|balance\s*(?:due|amt|amount)?|bal\.?\s*due|you\s*saved|total\s*savings?|savings?|hsn\s*(?:code)?|sac\s*(?:code)?|mrp|e\.?\s*&\s*o\.?\s*e|subject\s*to)\b/i;

const TAX_LINE_RE =
  /(?:^|[\s:(])(?:c\s*g\s*s\s*t|s\s*g\s*s\s*t|i\s*g\s*s\s*t|u\s*g\s*s\s*t|u\s*t\s*g\s*s\s*t|c\s*e\s*s\s*t|s\s*e\s*s\s*t|i\s*e\s*s\s*t|s\s*c\s*s\s*t|s\s*o\s*s\s*t|c\s*o\s*s\s*t|c\s*6\s*s\s*t|s\s*6\s*s\s*t|c\s*g\s*5\s*t|s\s*g\s*5\s*t|5\s*g\s*s\s*t|1\s*g\s*s\s*t|l\s*g\s*s\s*t|g\s*s\s*t|g\s*5\s*t|6\s*s\s*t|c\s*s\s*t|v\s*a\s*t|c\s*e\s*s\s*s|s\s*t\s*a\s*t\s*e\s*tax|c\s*e\s*n\s*t\s*r\s*a\s*l\s*tax|s\s*a\s*l\s*e\s*s\s*tax|total\s*tax|tax\s*(?:amt|amount|total)?|t\s*a\s*x|hst|pst|s\.?\s*tax)(?:$|[\s@:%(\d.,\-])/i;

// Catches garbled "cost (2 5)", "est (2.5)", "st (9%)" ONLY when paired with typical GST rate brackets
const GARBLED_TAX_WITH_RATE_RE =
  /^(?:c|s|i|u|g|5|6|1)?[cegos0561]?[segt56]t\s*[@(\[]?\s*(?:2[\s.,]*5|5|6|9|12|14|18|28)\s*%?\s*[)\]]?$/i;

const SUBTOTAL_RE =
  /\b(?:sub\s*-?\s*t[o0]t[a4]l|sub\s*-?\s*t[o0]ta[l1i]|item\s*t[o0]t[a4]l|food\s*t[o0]t[a4]l|net\s*sub\s*t[o0]t[a4]l|items?\s*sub\s*t[o0]t[a4]l)\b/i;

const SERVICE_CHARGE_RE =
  /\b(?:service\s*(?:charge|chg|fee|tax)|serv\.?\s*chg|svc\.?\s*(?:chg|charge|fee)|s\.?\s*chg|staff\s*(?:charge|fee)|packing\s*(?:charge|chg|fee)?|parcel\s*(?:charge|chg|fee)?|container\s*(?:charge|chg|fee)?|delivery\s*(?:charge|chg|fee)?|packaging\s*(?:charge|fee)?)\b/i;

const TIP_RE = /\b(?:tip|tips|gratuity)\b/i;

const DISCOUNT_RE =
  /\b(?:discount|disc\.?|d[i1l]sc\.?|less\s*disc|promo|coupon|offer\s*disc|staff\s*disc|member\s*disc|flat\s*off)\b/i;

const GRAND_TOTAL_RE =
  /^(?:grand\s*t[o0]t[a4]l|net\s*(?:t[o0]t[a4]l|amount|amt|payable|bill)|t[o0]t[a4]l\s*(?:amount|amt|payable|due|bill|incl|value)?|bill\s*(?:t[o0]t[a4]l|amount|amt)|final\s*(?:t[o0]t[a4]l|amount|bill)|amount\s*(?:payable|due)|invoice\s*t[o0]t[a4]l|pay\s*amount|payable|round(?:ed)?\s*t[o0]t[a4]l)\b/i;

const NOISE_LINE_RE =
  /^(?:thank\s*you|thanks|visit\s*again|have\s*a\s*nice|welcome|tax\s*invoice|cash\s*memo|invoice|bill\s*(?:no|#|num|dt|date)|receipt\s*(?:no|#)|order\s*(?:no|#|id)|kot\s*(?:no|#)|token\s*(?:no|#)|table\s*(?:no|#)|tbl|cover|pax|guests?|server|cashier|waiter|steward|captain|date|time|dt|printed|powered\s*by|wifi|password|www\.|http|\[removed\]|ph\.?|tel\.?|mob\.?|pin\b|gst\s*no|cin\b|tin\b|reg\s*no|---+|===+|\*\*\*+|\.\.\.+)/i;

const QTY_HEADER_RE =
  /^(?:s\.?\s*no|sr\.?\s*no|item|particulars|description|desc|qty|quantity|rate|price|amount|amt)\b.*\b(?:qty|rate|price|amount|amt|total)\b/i;

// Leading integers that are usually part of a food/drink name, not a quantity
const BRAND_NUMBER_NEXT_WORD_RE =
  /^(?:up|star|eleven|seas|seasons|spice|spices|layer|layers|cheese|inch|in|pc|pcs|ml|gm|g|kg|ltr|l|oz|st|nd|rd|th)\b/i;

function detectCurrency(text: string): CurrencyCode | null {
  if (/₹|\b(?:rs\.?|inr|rupees?)\b/i.test(text)) return 'INR';
  if (/\$|\b(?:usd|dollars?)\b/i.test(text)) return 'USD';
  if (/€|\b(?:eur|euros?)\b/i.test(text)) return 'EUR';
  if (/£|\b(?:gbp|pounds?)\b/i.test(text)) return 'GBP';
  if (/¥|\b(?:jpy|yen)\b/i.test(text)) return 'JPY';
  return null;
}

function parsePriceToken(raw: string): number | null {
  const cleaned = raw
    .replace(/[₹$€£¥,]/g, '')
    .replace(/\b(?:rs\.?|inr|usd|eur|gbp|jpy)\b/gi, '')
    .replace(/\s+/g, '')
    .trim();
  if (!cleaned || cleaned.endsWith('%')) return null;
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const val = Math.abs(parseFloat(cleaned));
  if (!Number.isFinite(val) || val <= 0 || val > 500000) return null;
  return val;
}

/**
 * Classifies any receipt line label (used both during fast local parsing AND as a safety net
 * over helper responses or existing user items).
 */
export function classifyReceiptLabel(rawLabel: string): LineKind {
  const label = rawLabel.replace(/\s+/g, ' ').trim();
  if (!label) return 'skip';
  if (TAX_SECTION_START_RE.test(label)) return 'tax-section-start';
  if (TAXABLE_OR_SKIP_RE.test(label)) return 'skip';
  if (SUBTOTAL_RE.test(label)) return 'subtotal';
  if (SERVICE_CHARGE_RE.test(label)) return 'serviceCharge';
  if (DISCOUNT_RE.test(label)) return 'discount';
  if (TIP_RE.test(label)) return 'tip';

  // Check tax labels carefully so "Cost" food items aren't flagged unless paired with a tax rate
  if (/\bcost\b/i.test(label) && !/[@(\[]?\s*(?:2[\s.,]*5|5|6|9|12|14|18|28)\s*%?\s*[)\]]?/i.test(label)) {
    // plain word "cost" without GST rate
  } else if (TAX_LINE_RE.test(label) || GARBLED_TAX_WITH_RATE_RE.test(label)) {
    return 'tax';
  }

  // Also catch lines containing "(2 5)" or "(2.5)" or "@ 2.5%" prefixed by short tax-like token
  if (/^[a-z0-9]{2,6}\s*[@(\[]\s*(?:2[\s.,]+5|5|6|9|12|14|18|28)\s*%?\s*[)\]]/i.test(label)) {
    return 'tax';
  }

  if (GRAND_TOTAL_RE.test(label)) return 'total';
  if (NOISE_LINE_RE.test(label) || QTY_HEADER_RE.test(label)) return 'skip';
  return 'item';
}

export function isNonItemLineName(name: string): boolean {
  const kind = classifyReceiptLabel(name);
  return kind !== 'item';
}

/**
 * Splits a raw tax-line label away from its percentage rates, e.g.
 * "cest (2 5) 14.50" -> textBeforePrice = "cest (2 5)", priceVal = 14.50
 */
function stripTrailingPrice(line: string): { textBeforePrice: string; priceVal: number | null; endsWithPercent: boolean } {
  // Don't mistake a trailing percentage like "CGST 2.5%" for a money amount
  if (/\d+(?:[.,\s]\d{1,2})?\s*%\s*$/.test(line)) {
    return { textBeforePrice: line, priceVal: null, endsWithPercent: true };
  }

  const trailingMatch = line.match(
    /(?:[-+]?\s*[₹$€£¥]?\s*\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|[₹$€£¥]?\s*\d+(?:\.\d{1,2})?)\s*$/
  );
  if (!trailingMatch) {
    return { textBeforePrice: line, priceVal: null, endsWithPercent: false };
  }

  const candidateToken = trailingMatch[0];
  const before = line.slice(0, trailingMatch.index).replace(/[₹$€£¥:\-–—]+$/g, '').trim();
  const parsed = parsePriceToken(candidateToken);
  return { textBeforePrice: before, priceVal: parsed, endsWithPercent: false };
}

/**
 * Fast, free (₹0) rule-based parser on scrubbed receipt text.
 * Strips taxable amounts, CGST/SGST/IGST/CESS (including typos like CEST/SEST/SCST),
 * round-offs, payment tenders, and tax-summary tables so they never inflate the bill total.
 */
export function parseReceiptTextLocally(scrubbedText: string): ReceiptParseResult {
  const lines = scrubbedText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const currency = detectCurrency(scrubbedText);
  const items: ParsedReceiptCandidate[] = [];
  let title = '';
  let tax: number | null = null;
  let serviceCharge: number | null = null;
  let tip: number | null = null;
  let discount: number | null = null;
  let subtotal: number | null = null;
  let printedTotal: number | null = null;

  let orphanNumbers = 0;
  let orphanTexts = 0;
  let inTaxSummaryTable = false;
  let sawGrandTotal = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line || line === '[removed]') continue;

    // Once we pass a GST/tax summary breakup table at the bottom, ignore all table rows inside it
    if (TAX_SECTION_START_RE.test(line)) {
      inTaxSummaryTable = true;
      continue;
    }

    const { textBeforePrice, priceVal } = stripTrailingPrice(line);
    const kind = classifyReceiptLabel(textBeforePrice || line);

    if (kind === 'tax-section-start') {
      inTaxSummaryTable = true;
      continue;
    }

    // Inside bottom tax summary table, only allow final Grand Total (skip repeated HSN/tax rows)
    if (inTaxSummaryTable) {
      if (kind === 'total' && priceVal !== null && !printedTotal) {
        printedTotal = priceVal;
        sawGrandTotal = true;
      }
      continue;
    }

    // Pure number line (column-split price)
    if (!textBeforePrice && priceVal !== null) {
      orphanNumbers += 1;
      continue;
    }

    // Handle summary/tax/skip lines immediately
    if (kind === 'skip') continue;

    if (kind === 'subtotal') {
      if (priceVal !== null) subtotal = priceVal;
      continue;
    }
    if (kind === 'tax') {
      if (priceVal !== null) {
        // Guard against accidentally reading "2.5" from "CGST 2.5" (no separate amount)
        const looksLikeOnlyRate =
          /^[\s@:a-z0-9()[\]]*$/i.test(line) &&
          /\b(?:2[\s.,]*5|5|6|9|12|14|18|28)\b/.test(line) &&
          (priceVal === 2.5 || priceVal === 5 || priceVal === 9 || priceVal === 18) &&
          line.match(/\d+(?:[.,]\d+)?/g)?.length === 1;
        if (!looksLikeOnlyRate) {
          tax = Number(((tax ?? 0) + priceVal).toFixed(2));
        }
      }
      continue;
    }
    if (kind === 'serviceCharge') {
      if (priceVal !== null) serviceCharge = Number(((serviceCharge ?? 0) + priceVal).toFixed(2));
      continue;
    }
    if (kind === 'tip') {
      if (priceVal !== null) tip = Number(((tip ?? 0) + priceVal).toFixed(2));
      continue;
    }
    if (kind === 'discount') {
      if (priceVal !== null) discount = Number(((discount ?? 0) + priceVal).toFixed(2));
      continue;
    }
    if (kind === 'total') {
      if (priceVal !== null) {
        // Prefer the latest payable grand total (and never let "Total qty" reach here — it's skipped above)
        printedTotal = priceVal;
        sawGrandTotal = true;
      }
      continue;
    }

    // Ignore everything after the Grand Total line (footer tenders, tax breakups, thank-you notes)
    if (sawGrandTotal) {
      continue;
    }

    // Ignore lines without a usable trailing price
    if (priceVal === null) {
      if (
        !title &&
        i <= 2 &&
        /^[a-zA-Z0-9 '&.,()-]{3,42}$/.test(line) &&
        !/\b(?:street|road|ave|nagar|marg|floor|sector|opp|near|pin|zip|gst|tax)\b/i.test(line)
      ) {
        title = line;
      } else if (/[a-zA-Z]{3,}/.test(line) && line.length <= 42) {
        orphanTexts += 1;
      }
      continue;
    }

    // Parse item quantity patterns
    let qty: number | null = 1;
    let namePart = textBeforePrice;
    let unitPrice: number | null = priceVal;
    let needsCheck = false;
    let checkReason: string | undefined;

    // Pattern A: "ItemName  Qty  Rate  LineTotal"
    const threeColMatch = textBeforePrice.match(/^(.+?)\s+(\d{1,2})\s+[₹$€£¥]?(\d+(?:\.\d{1,2})?)$/);
    // Pattern B: "ItemName  Qty x Rate" (without separate line total)
    const inlineMulMatch = textBeforePrice.match(/^(.+?)\s+(\d{1,2})\s*[x×*]\s*$/i);

    if (threeColMatch) {
      const candidateName = threeColMatch[1].trim();
      const q = parseInt(threeColMatch[2], 10);
      const rate = parsePriceToken(threeColMatch[3]);
      if (candidateName.length >= 2 && q >= 1 && q <= 50 && rate !== null && !isNonItemLineName(candidateName)) {
        namePart = candidateName;
        qty = q;
        if (Math.abs(q * rate - priceVal) <= 1.5) {
          unitPrice = rate;
        } else {
          unitPrice = Number((priceVal / q).toFixed(2));
          needsCheck = true;
          checkReason = 'Check quantity & price';
        }
      }
    } else if (inlineMulMatch) {
      const candidateName = inlineMulMatch[1].trim();
      const q = parseInt(inlineMulMatch[2], 10);
      if (candidateName.length >= 2 && q >= 1 && q <= 50) {
        namePart = candidateName;
        qty = q;
        unitPrice = priceVal;
      }
    } else {
      // Pattern C: leading qty "2 x Burger 300" or "2 Burger 300"
      const leadQtyMatch = namePart.match(/^(\d{1,2})\s*(?:x|×|\*)?\s+(.+)$/i);
      const trailQtyMatch = namePart.match(/^(.+?)\s+(?:x|×|\*)\s*(\d{1,2})$/i);

      if (leadQtyMatch && /[a-zA-Z]{2,}/.test(leadQtyMatch[2])) {
        const q = parseInt(leadQtyMatch[1], 10);
        const rest = leadQtyMatch[2].trim();
        const hasExplicitX = /^\d{1,2}\s*[x×*]\s+/i.test(namePart);
        const looksLikeBrandName = !hasExplicitX && BRAND_NUMBER_NEXT_WORD_RE.test(rest);
        if (q >= 1 && q <= 50 && !looksLikeBrandName) {
          qty = q;
          namePart = rest;
          unitPrice = q > 1 ? Number((priceVal / q).toFixed(2)) : priceVal;
        }
      } else if (trailQtyMatch && /[a-zA-Z]{2,}/.test(trailQtyMatch[1])) {
        const q = parseInt(trailQtyMatch[2], 10);
        if (q >= 1 && q <= 50) {
          qty = q;
          namePart = trailQtyMatch[1].trim();
          unitPrice = q > 1 ? Number((priceVal / q).toFixed(2)) : priceVal;
        }
      }
    }

    const cleanedName = namePart
      .replace(/^(?:\d+[.)\-]\s*|[*•·\-]\s*)/, '')
      .replace(/[^a-zA-Z0-9&'()/+\-\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, BILL_LIMITS.MAX_ITEM_NAME);

    // Final safety gate: never let any tax/taxable/summary line slip into items
    if (cleanedName && isNonItemLineName(cleanedName)) {
      const reclassified = classifyReceiptLabel(cleanedName);
      if (reclassified === 'tax' && priceVal > 0) {
        tax = Number(((tax ?? 0) + priceVal).toFixed(2));
      } else if (reclassified === 'serviceCharge' && priceVal > 0) {
        serviceCharge = Number(((serviceCharge ?? 0) + priceVal).toFixed(2));
      } else if (reclassified === 'discount' && priceVal > 0) {
        discount = Number(((discount ?? 0) + priceVal).toFixed(2));
      } else if (reclassified === 'subtotal' && priceVal > 0) {
        subtotal = priceVal;
      } else if (reclassified === 'total' && priceVal > 0) {
        printedTotal = priceVal;
      }
      continue;
    }

    // Never invent missing item names
    const validName = cleanedName.length >= 2 && /[a-zA-Z]{2,}/.test(cleanedName) ? cleanedName : null;
    if (!validName) {
      needsCheck = true;
      checkReason = "Couldn't read this name";
    }

    items.push({
      name: validName,
      quantity: qty,
      unitPrice,
      needsCheck,
      checkReason,
    });
  }

  // Decide whether to ask the text-only helper
  const messyReasons: string[] = [];
  const itemsSum = items.reduce((s, it) => s + (it.quantity ?? 1) * (it.unitPrice ?? 0), 0);

  if (items.length === 0) {
    messyReasons.push('no-items');
  }
  if (orphanNumbers >= 2 && orphanTexts >= 2) {
    messyReasons.push('split-columns');
  }
  if (items.some((it) => it.needsCheck || it.name === null || it.unitPrice === null)) {
    messyReasons.push('unclear-lines');
  }
  if (printedTotal === null && subtotal === null && lines.length >= 4) {
    messyReasons.push('missing-total');
  }
  if (printedTotal !== null && items.length > 0) {
    const computed = itemsSum + (tax ?? 0) + (serviceCharge ?? 0) + (tip ?? 0) - (discount ?? 0);
    if (Math.abs(computed - printedTotal) > Math.max(2, printedTotal * 0.08)) {
      messyReasons.push('total-mismatch');
    }
  }

  return {
    title,
    currency,
    items,
    tax,
    serviceCharge,
    tip,
    discount,
    printedTotal,
    subtotal,
    needsTextHelper: messyReasons.length > 0,
    messyReasons,
    source: 'local-rules',
  };
}

/**
 * Safety filter run on ANY parsed items (including text-only helper output)
 * so taxable amount, CGST/SGST/CEST/SEST, round off, or subtotal can NEVER enter bill items.
 */
export function filterAndReclassifyCandidates(
  candidates: ParsedReceiptCandidate[]
): { items: ParsedReceiptCandidate[]; extraTax: number; extraService: number; extraDiscount: number } {
  const clean: ParsedReceiptCandidate[] = [];
  let extraTax = 0;
  let extraService = 0;
  let extraDiscount = 0;

  for (const c of candidates) {
    if (!c.name) {
      clean.push(c);
      continue;
    }
    const kind = classifyReceiptLabel(c.name);
    if (kind === 'item') {
      clean.push(c);
      continue;
    }
    const lineVal = (c.quantity ?? 1) * (c.unitPrice ?? 0);
    if (kind === 'tax' && lineVal > 0) extraTax += lineVal;
    else if (kind === 'serviceCharge' && lineVal > 0) extraService += lineVal;
    else if (kind === 'discount' && lineVal > 0) extraDiscount += lineVal;
    // 'skip', 'subtotal', 'total', 'tax-section-start' are cleanly dropped from items!
  }

  return {
    items: clean,
    extraTax: Number(extraTax.toFixed(2)),
    extraService: Number(extraService.toFixed(2)),
    extraDiscount: Number(extraDiscount.toFixed(2)),
  };
}

/**
 * Converts nullable parsed candidates into BillItems with integer minor units (paise/cents)
 * ONLY when clearly readable. Missing/null names or prices stay flagged "Check me!".
 */
export function candidatesToBillItems(
  candidates: ParsedReceiptCandidate[],
  currency: CurrencyCode
): BillItem[] {
  return candidates.slice(0, BILL_LIMITS.MAX_ITEMS).map((c) => {
    const cleanName = typeof c.name === 'string' ? c.name.trim().slice(0, BILL_LIMITS.MAX_ITEM_NAME) : '';
    const hasName = cleanName.length > 0;
    const hasQty = typeof c.quantity === 'number' && Number.isFinite(c.quantity) && c.quantity >= 1;
    const hasPrice = typeof c.unitPrice === 'number' && Number.isFinite(c.unitPrice) && c.unitPrice > 0;

    let reason = c.checkReason;
    if (!hasName && !hasPrice) reason = "Couldn't read name & price";
    else if (!hasName) reason = "Couldn't read this name";
    else if (!hasPrice) reason = "Couldn't read this price";
    else if (!hasQty) reason = 'Check quantity';

    return {
      id: makeId('it'),
      name: hasName ? cleanName : '',
      quantity: hasQty ? Math.max(1, Math.min(99, Math.round(c.quantity as number))) : 1,
      unitPriceCents: hasPrice ? toCents(c.unitPrice as number, currency) : 0,
      shareMode: 'everyone' as const,
      shares: {},
      needsCheck: Boolean(c.needsCheck || !hasName || !hasPrice || !hasQty),
      checkReason: reason,
    };
  });
}
