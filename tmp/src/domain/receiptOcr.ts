import { suggestCategoryFromHistory } from './expenseCategorizer';
import type { Category, CategoryLearningEntry, Transaction } from './types';

export interface ReceiptOcrExtraction {
  vendor: string;
  amount: number;
  date: string; // YYYY-MM-DD
  currency: string;
  taxAmount?: number;
  categoryId: string;
  lineItemsSummary?: string;
  confidence: number; // 1..100
  source: 'gemini_vision' | 'local_text';
}

export interface ReceiptImageValidationResult {
  valid: boolean;
  mimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
  base64Data?: string;
  estimatedBytes?: number;
  error?: string;
}

const MAX_RECEIPT_IMAGE_BYTES = 4.5 * 1024 * 1024; // 4.5 MB decoded cap

export function validateReceiptImageDataUrl(dataUrl: unknown): ReceiptImageValidationResult {
  if (typeof dataUrl !== 'string' || dataUrl.length === 0) {
    return { valid: false, error: 'Capture or upload a receipt image first.' };
  }
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
    dataUrl.trim()
  );
  if (!match) {
    return {
      valid: false,
      error: 'Unsupported receipt image format. Use JPEG, PNG, or WebP.',
    };
  }
  const rawMime = match[1].toLowerCase();
  const mimeType: 'image/jpeg' | 'image/png' | 'image/webp' =
    rawMime === 'image/jpg' ? 'image/jpeg' : (rawMime as 'image/jpeg' | 'image/png' | 'image/webp');
  const base64Data = match[2].replace(/\s+/g, '');
  const padding = base64Data.endsWith('==') ? 2 : base64Data.endsWith('=') ? 1 : 0;
  const estimatedBytes = Math.max(0, Math.floor((base64Data.length * 3) / 4) - padding);

  if (estimatedBytes < 32) {
    return { valid: false, error: 'Receipt image data is empty or corrupted.' };
  }
  if (estimatedBytes > MAX_RECEIPT_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'Receipt image exceeds the 4.5 MB limit. Capture a smaller photo.',
    };
  }

  return {
    valid: true,
    mimeType,
    base64Data,
    estimatedBytes,
  };
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function toValidIsoDate(year: number, month: number, day: number): string | null {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function normalizeReceiptDate(rawDate: string | undefined, fallbackDate: string): string {
  if (!rawDate) return fallbackDate;
  const trimmed = rawDate.trim();

  // 1. YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(trimmed);
  if (isoMatch) {
    const parsed = toValidIsoDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3])
    );
    if (parsed) return parsed;
  }

  // 2. Month DD, YYYY (e.g. Nov 18, 2026)
  const namedFirst = /\b([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(20\d{2})\b/.exec(trimmed);
  if (namedFirst) {
    const m = MONTH_NAME_MAP[namedFirst[1].toLowerCase()];
    if (m) {
      const parsed = toValidIsoDate(Number(namedFirst[3]), m, Number(namedFirst[2]));
      if (parsed) return parsed;
    }
  }

  // 3. DD Month YYYY (e.g. 18 Nov 2026)
  const dayFirstNamed = /\b(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(20\d{2})\b/.exec(trimmed);
  if (dayFirstNamed) {
    const m = MONTH_NAME_MAP[dayFirstNamed[2].toLowerCase()];
    if (m) {
      const parsed = toValidIsoDate(Number(dayFirstNamed[3]), m, Number(dayFirstNamed[1]));
      if (parsed) return parsed;
    }
  }

  // 4. MM/DD/YYYY or DD/MM/YYYY
  const slashMatch = /\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2}|\d{2})\b/.exec(trimmed);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const rawYear = Number(slashMatch[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (first > 12 && second <= 12) {
      const parsed = toValidIsoDate(year, second, first);
      if (parsed) return parsed;
    } else {
      const parsed = toValidIsoDate(year, first, second);
      if (parsed) return parsed;
    }
  }

  return fallbackDate;
}

const KEYWORD_CATEGORY_HINTS: { keywords: string[]; tokenMatch: string[] }[] = [
  {
    keywords: ['grocery', 'groceries', 'market', 'foods', 'trader', 'bistro', 'cafe', 'coffee', 'restaurant', 'bakery', 'diner'],
    tokenMatch: ['grocer', 'dining', 'food'],
  },
  {
    keywords: ['electric', 'water', 'fiber', 'internet', 'telecom', 'utility', 'utilities', 'gas bill', 'broadband'],
    tokenMatch: ['utilit', 'fiber'],
  },
  {
    keywords: ['aws', 'cloud', 'github', 'figma', 'linear', 'openai', 'vercel', 'saas', 'software', 'hosting', 'adobe'],
    tokenMatch: ['software', 'cloud'],
  },
  {
    keywords: ['shell', 'chevron', 'uber', 'lyft', 'transit', 'parking', 'fuel', 'charging', 'metro', 'train', 'airlines'],
    tokenMatch: ['transit', 'transport', 'fuel'],
  },
  {
    keywords: ['pharmacy', 'dental', 'clinic', 'medical', 'health', 'optometry', 'insurance', 'hospital'],
    tokenMatch: ['health', 'insurance'],
  },
  {
    keywords: ['staples', 'office', 'desk', 'paper', 'hardware', 'fedex', 'ups', 'supplies', 'apple store'],
    tokenMatch: ['office', 'operation', 'suppl'],
  },
  {
    keywords: ['rent', 'lease', 'hoa', 'property', 'apartment'],
    tokenMatch: ['housing', 'rent'],
  },
];

export function matchExpenseCategoryForReceipt(params: {
  vendor: string;
  lineItemsSummary?: string;
  suggestedCategoryId?: string;
  categories: Category[];
  transactions?: Transaction[];
  learningRules?: CategoryLearningEntry[];
}): string {
  const expenseCats = params.categories.filter((c) => c.type === 'expense');
  if (expenseCats.length === 0) {
    return params.categories[0]?.id ?? 'cat_office';
  }

  if (
    params.suggestedCategoryId &&
    expenseCats.some((c) => c.id === params.suggestedCategoryId)
  ) {
    return params.suggestedCategoryId;
  }

  const combinedText = `${params.vendor} ${params.lineItemsSummary ?? ''}`.trim();
  if (combinedText && params.transactions && params.learningRules) {
    const localHit = suggestCategoryFromHistory({
      description: combinedText,
      type: 'expense',
      categories: expenseCats,
      transactions: params.transactions,
      learningRules: params.learningRules,
    });
    if (localHit) {
      return localHit.categoryId;
    }
  }

  const lower = combinedText.toLowerCase();
  for (const hint of KEYWORD_CATEGORY_HINTS) {
    if (hint.keywords.some((kw) => lower.includes(kw))) {
      const found = expenseCats.find((cat) =>
        hint.tokenMatch.some((tok) => cat.name.toLowerCase().includes(tok))
      );
      if (found) return found.id;
    }
  }

  return (
    expenseCats.find((c) => c.id === 'cat_office')?.id ??
    expenseCats.find((c) => c.id === 'cat_groceries')?.id ??
    expenseCats[0].id
  );
}

export function normalizeOcrExtractionResult(params: {
  raw: {
    vendor?: unknown;
    amount?: unknown;
    date?: unknown;
    currency?: unknown;
    taxAmount?: unknown;
    categoryId?: unknown;
    lineItemsSummary?: unknown;
    confidence?: unknown;
  };
  categories: Category[];
  transactions?: Transaction[];
  learningRules?: CategoryLearningEntry[];
  defaultCurrency?: string;
  fallbackDate?: string;
  source?: 'gemini_vision' | 'local_text';
}): ReceiptOcrExtraction {
  const fallbackDate = params.fallbackDate ?? new Date().toISOString().slice(0, 10);
  const defaultCurrency = (params.defaultCurrency || 'USD').toUpperCase();

  const vendor =
    typeof params.raw.vendor === 'string' && params.raw.vendor.trim().length > 0
      ? params.raw.vendor.replace(/\s+/g, ' ').trim().slice(0, 100)
      : 'Scanned Receipt Merchant';

  const parsedAmt = Number(params.raw.amount);
  const amount =
    Number.isFinite(parsedAmt) && parsedAmt > 0
      ? Math.round(parsedAmt * 100) / 100
      : 0;

  const parsedTax = Number(params.raw.taxAmount);
  const taxAmount =
    Number.isFinite(parsedTax) && parsedTax >= 0
      ? Math.round(parsedTax * 100) / 100
      : undefined;

  const date = normalizeReceiptDate(
    typeof params.raw.date === 'string' ? params.raw.date : undefined,
    fallbackDate
  );

  const rawCurrency =
    typeof params.raw.currency === 'string'
      ? params.raw.currency.trim().toUpperCase()
      : '';
  const currency = /^[A-Z]{3}$/.test(rawCurrency) ? rawCurrency : defaultCurrency;

  const lineItemsSummary =
    typeof params.raw.lineItemsSummary === 'string' && params.raw.lineItemsSummary.trim()
      ? params.raw.lineItemsSummary.replace(/\s+/g, ' ').trim().slice(0, 180)
      : undefined;

  const categoryId = matchExpenseCategoryForReceipt({
    vendor,
    lineItemsSummary,
    suggestedCategoryId:
      typeof params.raw.categoryId === 'string' ? params.raw.categoryId : undefined,
    categories: params.categories,
    transactions: params.transactions,
    learningRules: params.learningRules,
  });

  const rawConf = Number(params.raw.confidence);
  const confidence = Number.isFinite(rawConf)
    ? Math.max(1, Math.min(100, Math.round(rawConf)))
    : amount > 0
    ? 82
    : 45;

  return {
    vendor,
    amount,
    date,
    currency,
    taxAmount,
    categoryId,
    lineItemsSummary,
    confidence,
    source: params.source ?? 'gemini_vision',
  };
}

/**
 * Deterministic local receipt text parser for pasted receipt text (e.g. copied from email,
 * SMS, or mobile Live Text) -- extracts merchant vendor, grand total, tax, currency, and date.
 */
export function parseReceiptTextLocally(params: {
  rawText: string;
  categories: Category[];
  transactions?: Transaction[];
  learningRules?: CategoryLearningEntry[];
  defaultCurrency?: string;
  fallbackDate?: string;
}): ReceiptOcrExtraction | null {
  const lines = (params.rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return null;

  // Detect currency symbol or ISO code
  const joined = lines.join('\n');
  let detectedCurrency = (params.defaultCurrency || 'USD').toUpperCase();
  if (/\bEUR\b|€/.test(joined)) detectedCurrency = 'EUR';
  else if (/\bGBP\b|£/.test(joined)) detectedCurrency = 'GBP';
  else if (/\bZAR\b|\bR\s?\d/.test(joined)) detectedCurrency = 'ZAR';
  else if (/\bCAD\b|C\$/.test(joined)) detectedCurrency = 'CAD';
  else if (/\bAUD\b|A\$/.test(joined)) detectedCurrency = 'AUD';
  else if (/\bCHF\b/.test(joined)) detectedCurrency = 'CHF';
  else if (/\bUSD\b|\$/.test(joined)) detectedCurrency = 'USD';

  // Detect vendor: first non-boilerplate header line that isn't purely digits, dates, or "RECEIPT"
  const skipHeaderRe =
    /^(?:tax\s+invoice|customer\s+receipt|receipt|copy|welcome\s+to|thank\s+you|order\s*#|tel[:\s]|phone[:\s]|\d+[\s/-]\d+)/i;
  let vendor = '';
  for (const line of lines.slice(0, 6)) {
    const cleaned = line.replace(/[*#=_-]{2,}/g, '').trim();
    if (
      cleaned.length >= 2 &&
      !skipHeaderRe.test(cleaned) &&
      !/^\d+$/.test(cleaned) &&
      !/^https?:\/\//i.test(cleaned)
    ) {
      vendor = cleaned;
      break;
    }
  }
  if (!vendor) {
    vendor = lines[0].slice(0, 80);
  }

  // Detect date across lines
  const fallbackDate = params.fallbackDate ?? new Date().toISOString().slice(0, 10);
  let extractedDate = fallbackDate;
  for (const line of lines) {
    const candidate = normalizeReceiptDate(line, '__NONE__');
    if (candidate !== '__NONE__') {
      extractedDate = candidate;
      break;
    }
  }

  // Detect total amount (prefer explicit Grand Total / Total / Amount Due / Balance Due, avoiding Subtotal)
  let totalAmount = 0;
  let taxAmount: number | undefined;
  const amountCandidates: number[] = [];

  const parseMoneyTokens = (line: string): number[] => {
    const matches = line.match(/\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2}/g);
    if (!matches) return [];
    return matches
      .map((m) => Number(m.replace(/,/g, '')))
      .filter((n) => Number.isFinite(n) && n > 0);
  };

  for (const line of lines) {
    const nums = parseMoneyTokens(line);
    if (nums.length === 0) continue;
    const lastNum = nums[nums.length - 1];
    amountCandidates.push(...nums);

    if (/\b(?:vat|gst|sales\s+tax|tax)\b/i.test(line) && !/\btotal\b/i.test(line)) {
      taxAmount = lastNum;
      continue;
    }

    if (
      /\b(?:grand\s+total|amount\s+due|total\s+paid|balance\s+due|order\s+total|card\s+total|^total)\b/i.test(
        line
      ) &&
      !/\bsub\s*-?\s*total\b/i.test(line)
    ) {
      totalAmount = lastNum;
    } else if (/\btotal\b/i.test(line) && !/\bsub\s*-?\s*total\b/i.test(line)) {
      totalAmount = lastNum;
    }
  }

  if (totalAmount <= 0 && amountCandidates.length > 0) {
    totalAmount = Math.max(...amountCandidates);
  }

  // Collect up to 3 item lines (lines with a price that aren't subtotal/tax/total/tendered/change)
  const itemLines: string[] = [];
  for (const line of lines.slice(1)) {
    if (itemLines.length >= 3) break;
    if (/\b(?:subtotal|sub-total|total|tax|vat|gst|visa|mastercard|amex|change|tendered|auth)\b/i.test(line)) {
      continue;
    }
    if (parseMoneyTokens(line).length > 0) {
      itemLines.push(line.slice(0, 60));
    }
  }

  return normalizeOcrExtractionResult({
    raw: {
      vendor,
      amount: totalAmount,
      date: extractedDate,
      currency: detectedCurrency,
      taxAmount,
      lineItemsSummary: itemLines.length > 0 ? itemLines.join('; ') : undefined,
      confidence: totalAmount > 0 ? 86 : 50,
    },
    categories: params.categories,
    transactions: params.transactions,
    learningRules: params.learningRules,
    defaultCurrency: detectedCurrency,
    fallbackDate,
    source: 'local_text',
  });
}

export interface SnapSampleReceiptPreset {
  id: string;
  label: string;
  vendor: string;
  date: string;
  amount: number;
  taxAmount: number;
  currency: string;
  addressLine: string;
  items: { name: string; price: number }[];
  rawText: string;
}

export const SNAP_SAMPLE_RECEIPTS: SnapSampleReceiptPreset[] = [
  {
    id: 'whole-foods',
    label: 'Whole Foods Market ($84.50)',
    vendor: 'Whole Foods Market',
    date: new Date().toISOString().slice(0, 10),
    amount: 84.5,
    taxAmount: 6.45,
    currency: 'USD',
    addressLine: '270 Greenwich St, New York, NY',
    items: [
      { name: 'Organic Honeycrisp Apples', price: 12.4 },
      { name: 'Wild Alaskan Salmon Fillet', price: 34.9 },
      { name: 'Cold Pressed Olive Oil', price: 21.75 },
      { name: 'Artisan Sourdough Loaf', price: 9.0 },
    ],
    rawText: [
      'Whole Foods Market',
      '270 Greenwich St, New York, NY',
      `Date: ${new Date().toISOString().slice(0, 10)}`,
      'Organic Honeycrisp Apples      12.40',
      'Wild Alaskan Salmon Fillet     34.90',
      'Cold Pressed Olive Oil         21.75',
      'Artisan Sourdough Loaf          9.00',
      'Subtotal                       78.05',
      'Sales Tax                       6.45',
      'GRAND TOTAL                   $84.50',
      'VISA ENDING 4821 APPROVED',
    ].join('\n'),
  },
  {
    id: 'apple-store',
    label: 'Apple Store Fifth Ave ($249.00)',
    vendor: 'Apple Store',
    date: new Date().toISOString().slice(0, 10),
    amount: 249.0,
    taxAmount: 20.34,
    currency: 'USD',
    addressLine: '767 5th Ave, New York, NY',
    items: [
      { name: 'AirPods Pro (USB-C)', price: 228.66 },
    ],
    rawText: [
      'Apple Store',
      '767 5th Ave, New York, NY',
      `Date: ${new Date().toISOString().slice(0, 10)}`,
      'AirPods Pro (USB-C)           228.66',
      'Subtotal                      228.66',
      'Sales Tax                      20.34',
      'GRAND TOTAL                  $249.00',
      'APPLE PAY AUTH 99412',
    ].join('\n'),
  },
  {
    id: 'shell-ev',
    label: 'Shell Rapid Charge ($38.75)',
    vendor: 'Shell Recharge Station',
    date: new Date().toISOString().slice(0, 10),
    amount: 38.75,
    taxAmount: 2.85,
    currency: 'USD',
    addressLine: 'Station #4102 · Highway 101 Plaza',
    items: [
      { name: 'DC Fast Charge 74.8 kWh', price: 31.4 },
      { name: 'Artisan Cold Brew Coffee', price: 4.5 },
    ],
    rawText: [
      'Shell Recharge Station',
      'Station #4102 Highway 101',
      `Date: ${new Date().toISOString().slice(0, 10)}`,
      'DC Fast Charge 74.8 kWh        31.40',
      'Artisan Cold Brew Coffee        4.50',
      'Subtotal                       35.90',
      'Sales Tax                       2.85',
      'TOTAL PAID                    $38.75',
    ].join('\n'),
  },
];

