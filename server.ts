import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);
const ALLOWED_CURRENCIES = new Set(['INR', 'USD', 'EUR', 'GBP', 'JPY']);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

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

// Hard safety net to guarantee zero tax/summary lines ever enter items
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
    // Skip blank phantom rows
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

  // Double-check whether tax is ALREADY included in the item prices so we never double-charge GST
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

async function readWithGemini(cleanedBase64: string, mimeType: string): Promise<ExtractedBill> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('NOT_CONFIGURED');
    throw err;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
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

async function readWithOpenRouterFree(cleanedBase64: string, mimeType: string): Promise<ExtractedBill | null> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey || apiKey === 'MY_OPENROUTER_API_KEY') return null;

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

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '12mb' }));

  /**
   * High-accuracy full-photo bill reading using fast free-tier multimodal reading
   * (with automatic backup rotation if configured) and strict tax/summary cleanup.
   */
  app.post('/api/read-bill', async (req, res) => {
    const { imageBase64, mimeType } = req.body ?? {};
    if (typeof imageBase64 !== 'string' || typeof mimeType !== 'string') {
      res.status(400).json({
        error: "That didn't work—please try another photo or add the items manually for this card.",
      });
      return;
    }

    const normalizedMime = mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : mimeType.toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
      res.status(400).json({
        error: 'Please pick a regular photo (JPG, PNG, WebP, or HEIC), or add the items manually for this card.',
      });
      return;
    }

    const cleanedBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
    const estimatedBytes = Math.floor((cleanedBase64.length * 3) / 4);
    if (!cleanedBase64 || estimatedBytes > MAX_IMAGE_BYTES) {
      res.status(400).json({
        error: 'That photo is a bit too big to read. Please try a clearer snap or add the items manually for this card.',
      });
      return;
    }

    let hitLimit = false;
    let notConfigured = true;

    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') {
      notConfigured = false;
      try {
        const result = await readWithGemini(cleanedBase64, normalizedMime);
        if (!result.readable) {
          res.status(422).json({
            error:
              "That didn't work—this photo was too blurry or didn't look like a bill. Please add the items manually for this card.",
          });
          return;
        }
        res.json(result);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('quota')) {
          hitLimit = true;
        }
      }
    }

    if (process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_API_KEY !== 'MY_OPENROUTER_API_KEY') {
      notConfigured = false;
      try {
        const fallback = await readWithOpenRouterFree(cleanedBase64, normalizedMime);
        if (fallback && fallback.readable) {
          res.json(fallback);
          return;
        }
      } catch {
        // Fall through to friendly message
      }
    }

    if (notConfigured) {
      res.status(503).json({
        error: "Smart photo reading isn't available right now—please add the items manually for this card.",
      });
      return;
    }

    if (hitLimit) {
      res.status(429).json({
        error:
          "That didn't work right now because free photo reads ran out for a bit. Please add the items manually for this card.",
      });
      return;
    }

    res.status(502).json({
      error: "That didn't work—we couldn't read that photo properly. Please add the items manually for this card.",
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        maxAge: '1y',
        immutable: true,
      })
    );
    app.use(
      '/src/assets',
      express.static(path.join(distPath, 'src', 'assets'), {
        maxAge: '7d',
      })
    );
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bill Buddy running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Bill Buddy server:', err);
  process.exit(1);
});
