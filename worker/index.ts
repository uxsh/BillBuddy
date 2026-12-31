import { GoogleGenAI } from '@google/genai/web';

export interface WorkerEnv {
  GEMINI_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  /** Comma-separated allowed origins for CORS, e.g. "https://billbuddy.pages.dev,https://yourdomain.com" */
  ALLOWED_ORIGINS?: string;
  /** Optional single public site URL if ALLOWED_ORIGINS is omitted */
  PUBLIC_APP_URL?: string;
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);
const ALLOWED_CURRENCIES = new Set(['INR', 'USD', 'EUR', 'GBP', 'JPY']);
const MAX_REQUEST_BODY_BYTES = 11 * 1024 * 1024; // 11 MB JSON body cap
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB decoded image cap

interface ExtractedItem {
  name: string | null;
  quantity: number | null;
  unitPrice: number | null;
}

interface ExtractedBill {
  readable: boolean;
  title: string | null;
  currency: 'INR' | 'USD' | 'EUR' | 'GBP' | 'JPY';
  items: ExtractedItem[];
  tax: number;
  serviceCharge: number;
  tip: number;
  discount: number;
  printedTotal: number;
  taxIncludedInItems: boolean;
}

const RECEIPT_VISION_INSTRUCTION = [
  'You are an ultra-accurate receipt and restaurant bill reader. Read the entire photo carefully—even if it is a full uncropped photo with table background, wrinkles, or multi-column layout.',
  'CRITICAL RULES:',
  '1. List ONLY actual purchased food, drink, or product line items in "items".',
  '2. NEVER put ANY of the following inside "items": Taxable Amount, Taxable Value, Sub Total, Item Total, Total, Grand Total, Net Amount, Amount Payable, Gross Amount, CGST, SGST, IGST, UGST, CESS, VAT, Sales Tax, Service Charge, Packing Charge, Delivery Fee, Tip, Discount, Round Off, Total Qty, No. of Items, Cash/Card/UPI/Change, Balance, GST Summary, HSN/SAC Summary, or phone/address/invoice headers.',
  '3. Watch out for tax rate labels like "CGST (2.5%)", "SGST (2.5%)", "CEST", "SEST", "GST @5%". NEVER list them as items. Put the combined actual tax money amount into "tax" (NOT the taxable amount!).',
  '4. Check whether taxes are ALREADY INCLUDED inside item prices by checking the math:',
  '   - If sum(item line totals) + serviceCharge + tip - discount ≈ printedTotal, then taxes are already included! Set taxIncludedInItems: true and tax: 0.',
  '   - If sum(item line totals) + tax + serviceCharge + tip - discount ≈ printedTotal, then taxes are added on top! Set taxIncludedInItems: false and tax: combined tax amount.',
  '5. For each item: quantity * unitPrice MUST equal that line total printed on the receipt. Never double-multiply. If a line shows "2 Masala Dosa 240.00", return quantity: 2, unitPrice: 120. If a line shows "2  120.00  240.00", return quantity: 2, unitPrice: 120.',
  '6. Do NOT invent or guess unreadable names or prices—use null for any field that is genuinely unreadable.',
  '7. Handle round-off quietly (ignore tiny 0.01–0.99 rounding lines unless part of printedTotal).',
  '8. Detect currency accurately: INR if ₹ / Rs / GST / Indian restaurant; USD if $; EUR if €; GBP if £; JPY if ¥.',
  '9. If the image is NOT a bill/receipt or is completely unreadable, return readable: false with items: [].',
].join('\n');

const NON_ITEM_BLOCK_RE =
  /\b(?:taxable(?:\s*(?:amt|amount|val|value|total|sum))?|total\s*taxable|net\s*taxable|sub\s*-?\s*t[o0]t[a4][l1i]|grand\s*t[o0]t[a4][l1i]|net\s*(?:amount|amt|total|payable|bill)|gross\s*(?:amount|amt|total)|bill\s*(?:amount|amt|total)|amount\s*(?:payable|due|paid)|balance\s*(?:due|amt|amount)?|round\s*[-]?\s*[o0]f+f?|r\s*\/\s*off|rnd\s*off|rounding|total\s*(?:qty|quantity|items?|pcs?|units?)|no\.?\s*of\s*items?|cash\s*(?:paid|tendered|rec(?:ei)?ved)?|card\s*(?:paid|sale|payment)?|upi\s*(?:paid|payment)?|change\s*(?:due|returned)?|you\s*saved|total\s*savings?|hsn\s*(?:code)?|sac\s*(?:code)?|gst\s*summary|tax\s*summary)\b/i;

const TAX_LINE_BLOCK_RE =
  /(?:^|[\s:(])(?:c\s*g\s*s\s*t|s\s*g\s*s\s*t|i\s*g\s*s\s*t|u\s*g\s*s\s*t|u\s*t\s*g\s*s\s*t|c\s*e\s*s\s*t|s\s*e\s*s\s*t|s\s*c\s*s\s*t|s\s*o\s*s\s*t|c\s*6\s*s\s*t|s\s*6\s*s\s*t|5\s*g\s*s\s*t|1\s*g\s*s\s*t|g\s*s\s*t|v\s*a\s*t|c\s*e\s*s\s*s|state\s*tax|central\s*tax|sales\s*tax|total\s*tax|tax\s*(?:amt|amount|total)?|hst|pst)(?:$|[\s@:%(\d.,\-])|^[a-z0-9]{2,6}\s*[@(\[]\s*(?:2[\s.,]+5|5|6|9|12|14|18|28)\s*%?\s*[)\]]/i;

const TOTAL_ONLY_RE = /^(?:total|final\s*total|invoice\s*total|payable)$/i;

function safeNonNeg(v: unknown, maxVal = 500000): number {
  if (v === null || v === undefined || v === '') return 0;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[₹$€£¥,\s]/g, ''));
  if (!Number.isFinite(n) || n <= 0 || n > maxVal) return 0;
  return Number(n.toFixed(2));
}

function safeNullablePrice(v: unknown): number | null {
  const n = safeNonNeg(v);
  return n > 0 ? n : null;
}

function safeNullableQty(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).trim());
  if (!Number.isFinite(n) || n < 1 || n > 99) return null;
  return Math.round(n);
}

function extractJsonObject(text: string): Record<string, unknown> {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('UNPARSEABLE_OUTPUT');
  }
}

function sanitizeExtractedBill(raw: Record<string, unknown>): ExtractedBill {
  const readable = raw.readable !== false;
  const rawItems = Array.isArray(raw.items) ? raw.items : [];

  let movedTax = 0;
  const cleanItems: ExtractedItem[] = [];

  for (const entry of rawItems.slice(0, 70)) {
    const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const rawName = typeof row.name === 'string' ? row.name.replace(/\s+/g, ' ').trim() : '';
    const name = rawName.length >= 1 ? rawName.slice(0, 80) : null;
    const quantity = safeNullableQty(row.quantity);
    const unitPrice = safeNullablePrice(row.unitPrice);

    if (name && (NON_ITEM_BLOCK_RE.test(name) || TOTAL_ONLY_RE.test(name))) {
      continue;
    }
    if (name && TAX_LINE_BLOCK_RE.test(name)) {
      if (unitPrice !== null) movedTax += (quantity ?? 1) * unitPrice;
      continue;
    }
    if (!name && unitPrice === null) continue;

    cleanItems.push({ name, quantity, unitPrice });
  }

  const currency =
    typeof raw.currency === 'string' && ALLOWED_CURRENCIES.has(raw.currency)
      ? (raw.currency as ExtractedBill['currency'])
      : 'INR';

  const serviceCharge = safeNonNeg(raw.serviceCharge);
  const tip = safeNonNeg(raw.tip);
  const discount = safeNonNeg(raw.discount);
  const printedTotal = safeNonNeg(raw.printedTotal);
  let tax = safeNonNeg(raw.tax);
  if (tax === 0 && movedTax > 0) tax = Number(movedTax.toFixed(2));

  let taxIncludedInItems = Boolean(raw.taxIncludedInItems);
  const itemsSum = cleanItems.reduce((s, it) => s + (it.quantity ?? 1) * (it.unitPrice ?? 0), 0);
  if (printedTotal > 0 && itemsSum > 0 && tax > 0) {
    const diffWithoutTax = Math.abs(itemsSum + serviceCharge + tip - discount - printedTotal);
    const diffWithTax = Math.abs(itemsSum + tax + serviceCharge + tip - discount - printedTotal);
    if (diffWithoutTax <= Math.max(2, printedTotal * 0.015) && diffWithoutTax < diffWithTax) {
      taxIncludedInItems = true;
      tax = 0;
    }
  }
  if (taxIncludedInItems) {
    tax = 0;
  }

  const rawTitle = typeof raw.title === 'string' ? raw.title.replace(/\s+/g, ' ').trim() : '';

  return {
    readable: readable && cleanItems.length > 0,
    title: rawTitle.length >= 2 ? rawTitle.slice(0, 80) : null,
    currency,
    items: cleanItems,
    tax,
    serviceCharge,
    tip,
    discount,
    printedTotal,
    taxIncludedInItems,
  };
}

async function readWithGemini(
  apiKey: string,
  cleanedBase64: string,
  mimeType: string
): Promise<ExtractedBill> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'bill-buddy-worker' } },
  });

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    store: false,
    system_instruction: RECEIPT_VISION_INSTRUCTION,
    input: [
      {
        type: 'image',
        mime_type: mimeType,
        data: cleanedBase64,
      },
      {
        type: 'text',
        text: 'Read this full bill photo accurately. Extract only real food/product items (never taxable amount, CGST/SGST/CEST/SEST, subtotals, or round-offs). Check whether taxes are already included in item prices.',
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          readable: { type: 'boolean' },
          title: { type: ['string', 'null'] },
          currency: { type: 'string', enum: ['INR', 'USD', 'EUR', 'GBP', 'JPY'] },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: ['string', 'null'] },
                quantity: { type: ['integer', 'null'] },
                unitPrice: { type: ['number', 'null'] },
              },
              required: ['name', 'quantity', 'unitPrice'],
            },
          },
          tax: { type: 'number' },
          serviceCharge: { type: 'number' },
          tip: { type: 'number' },
          discount: { type: 'number' },
          printedTotal: { type: 'number' },
          taxIncludedInItems: { type: 'boolean' },
        },
        required: [
          'readable',
          'title',
          'currency',
          'items',
          'tax',
          'serviceCharge',
          'tip',
          'discount',
          'printedTotal',
          'taxIncludedInItems',
        ],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) throw new Error('EMPTY_OUTPUT');
  return sanitizeExtractedBill(extractJsonObject(text));
}

async function readWithOpenRouterFree(
  apiKey: string,
  cleanedBase64: string,
  mimeType: string
): Promise<ExtractedBill | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);
  try {
    const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'X-Title': 'Bill Buddy',
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: 'google/gemma-3-27b-it:free',
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: RECEIPT_VISION_INSTRUCTION },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Read this full bill photo accurately and return the JSON object only.',
              },
              {
                type: 'image_url',
                image_url: { url: `data:${mimeType};base64,${cleanedBase64}` },
              },
            ],
          },
        ],
      }),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data?.choices?.[0]?.message?.content;
    if (!content) return null;
    return sanitizeExtractedBill(extractJsonObject(content));
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeOrigin(raw: string): string {
  return raw.trim().replace(/\/$/, '').toLowerCase();
}

function resolveCorsHeaders(
  request: Request,
  env: WorkerEnv
): { allowed: boolean; headers: Record<string, string> } {
  const reqOrigin = request.headers.get('Origin');
  const requestUrl = new URL(request.url);
  const sameOrigin = normalizeOrigin(requestUrl.origin);

  const explicitOrigins = (env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',') : [])
    .map(normalizeOrigin)
    .filter(Boolean);

  const publicAppOrigin = env.PUBLIC_APP_URL ? normalizeOrigin(env.PUBLIC_APP_URL) : '';
  const allowedList = publicAppOrigin ? [...explicitOrigins, publicAppOrigin] : explicitOrigins;

  if (!reqOrigin) {
    // Non-browser / same-host request without Origin header
    return {
      allowed: true,
      headers: {
        'Vary': 'Origin',
      },
    };
  }

  const normalizedReqOrigin = normalizeOrigin(reqOrigin);
  const isLocalOrigin =
    normalizedReqOrigin.startsWith('http://localhost:') ||
    normalizedReqOrigin.startsWith('http://127.0.0.1:') ||
    normalizedReqOrigin === 'http://localhost' ||
    normalizedReqOrigin === 'http://127.0.0.1';

  const isSameOrigin = normalizedReqOrigin === sameOrigin;
  const isDefaultPreviewOrigin =
    normalizedReqOrigin.startsWith('https://') &&
    (normalizedReqOrigin.endsWith('.pages.dev') || normalizedReqOrigin.endsWith('.run.app'));
  const isWildcardAllowed = explicitOrigins.includes('*');
  const isExplicitlyAllowed =
    explicitOrigins.length === 0
      ? isSameOrigin || isLocalOrigin || isDefaultPreviewOrigin || (Boolean(publicAppOrigin) && normalizedReqOrigin === publicAppOrigin)
      : isWildcardAllowed || allowedList.includes(normalizedReqOrigin) || isSameOrigin || isLocalOrigin;

  if (!isExplicitlyAllowed) {
    return {
      allowed: false,
      headers: { 'Vary': 'Origin' },
    };
  }

  return {
    allowed: true,
    headers: {
      'Access-Control-Allow-Origin': isWildcardAllowed ? '*' : reqOrigin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    },
  };
}

function jsonResponse(
  body: unknown,
  status = 200,
  corsHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders,
    },
  });
}

async function handleParseBill(
  request: Request,
  env: WorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const contentLength = Number(request.headers.get('Content-Length') || '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BODY_BYTES) {
    return jsonResponse(
      {
        error: 'That photo is a bit too big to read. Please try a clearer snap or add the items manually for this card.',
      },
      413,
      corsHeaders
    );
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return jsonResponse(
      { error: "That didn't work—please try another photo or add the items manually for this card." },
      400,
      corsHeaders
    );
  }

  if (new TextEncoder().encode(rawText).byteLength > MAX_REQUEST_BODY_BYTES) {
    return jsonResponse(
      {
        error: 'That photo is a bit too big to read. Please try a clearer snap or add the items manually for this card.',
      },
      413,
      corsHeaders
    );
  }

  let body: { imageBase64?: unknown; mimeType?: unknown } = {};
  try {
    body = JSON.parse(rawText) as { imageBase64?: unknown; mimeType?: unknown };
  } catch {
    return jsonResponse(
      { error: "That didn't work—please try another photo or add the items manually for this card." },
      400,
      corsHeaders
    );
  }

  const { imageBase64, mimeType } = body ?? {};
  if (typeof imageBase64 !== 'string' || typeof mimeType !== 'string') {
    return jsonResponse(
      { error: "That didn't work—please try another photo or add the items manually for this card." },
      400,
      corsHeaders
    );
  }

  const normalizedMime = mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : mimeType.toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
    return jsonResponse(
      { error: 'Please pick a regular photo (JPG, PNG, WebP, or HEIC), or add the items manually for this card.' },
      400,
      corsHeaders
    );
  }

  const cleanedBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
  const estimatedBytes = Math.floor((cleanedBase64.length * 3) / 4);
  if (!cleanedBase64 || estimatedBytes > MAX_IMAGE_BYTES) {
    return jsonResponse(
      {
        error: 'That photo is a bit too big to read. Please try a clearer snap or add the items manually for this card.',
      },
      413,
      corsHeaders
    );
  }

  let hitLimit = false;
  let notConfigured = true;

  const geminiKey = env.GEMINI_API_KEY?.trim();
  if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY') {
    notConfigured = false;
    try {
      const result = await readWithGemini(geminiKey, cleanedBase64, normalizedMime);
      if (!result.readable) {
        return jsonResponse(
          {
            error:
              "That didn't work—this photo was too blurry or didn't look like a bill. Please add the items manually for this card.",
          },
          422,
          corsHeaders
        );
      }
      return jsonResponse(result, 200, corsHeaders);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('quota')) {
        hitLimit = true;
      }
    }
  }

  const openRouterKey = env.OPENROUTER_API_KEY?.trim();
  if (openRouterKey && openRouterKey !== 'MY_OPENROUTER_API_KEY') {
    notConfigured = false;
    try {
      const fallback = await readWithOpenRouterFree(openRouterKey, cleanedBase64, normalizedMime);
      if (fallback && fallback.readable) {
        return jsonResponse(fallback, 200, corsHeaders);
      }
    } catch {
      // Fall through to friendly message
    }
  }

  if (notConfigured) {
    return jsonResponse(
      { error: "Smart photo reading isn't available right now—please add the items manually for this card." },
      503,
      corsHeaders
    );
  }

  if (hitLimit) {
    return jsonResponse(
      {
        error:
          "That didn't work right now because free photo reads ran out for a bit. Please add the items manually for this card.",
      },
      429,
      corsHeaders
    );
  }

  return jsonResponse(
    { error: "That didn't work—we couldn't read that photo properly. Please add the items manually for this card." },
    502,
    corsHeaders
  );
}

export async function handleWorkerRequest(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);
  const { allowed, headers: corsHeaders } = resolveCorsHeaders(request, env);

  if (request.method === 'OPTIONS') {
    if (!allowed) {
      return new Response('Forbidden origin', { status: 403, headers: corsHeaders });
    }
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (!allowed) {
    return jsonResponse({ error: 'Origin not allowed.' }, 403, corsHeaders);
  }

  if (request.method === 'GET' && url.pathname === '/api/health') {
    return jsonResponse({ ok: true, service: 'bill-buddy-worker' }, 200, corsHeaders);
  }

  if (request.method === 'POST' && (url.pathname === '/api/parse-bill' || url.pathname === '/api/read-bill')) {
    return handleParseBill(request, env, corsHeaders);
  }

  return jsonResponse({ error: 'Route not found.' }, 404, corsHeaders);
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleWorkerRequest(request, env);
  },
};
