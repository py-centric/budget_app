import { DATABASE_SCHEMA_VERSION, type BudgetDatabase } from './types';

/**
 * NFR-3: CSV Formula Injection Prevention
 * Sanitizes leading formula characters (=, +, -, @, \t, \r) by prefixing with a single quote.
 */
export function sanitizeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const needsQuotes = /[",\n\r]/.test(formulaSafe);
  const escaped = formulaSafe.replace(/"/g, '""');
  return needsQuotes ? `"${escaped}"` : escaped;
}

export function buildSafeCsv(headers: string[], rows: (string | number | boolean | null | undefined)[][]): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(',');
  const bodyLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','));
  return [headerLine, ...bodyLines].join('\r\n');
}

/**
 * NFR-3: Filename Sanitization (basename / path traversal protection)
 */
export function sanitizeFileName(rawName: string, fallback = 'export.dat'): string {
  const base = rawName.split(/[\\/]/).pop() ?? '';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
  return cleaned.length > 0 ? cleaned : fallback;
}

/**
 * NFR-3: PIN Hashing using Web Crypto PBKDF2-HMAC-SHA256 (v2: KDF, 10,000 rounds)
 * and constant-time comparison to prevent timing side-channels.
 */
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashPinV2(pin: string, providedSaltHex?: string): Promise<string> {
  const cryptoObj = globalThis.crypto;
  const saltBytes = providedSaltHex
    ? hexToBytes(providedSaltHex)
    : cryptoObj.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(saltBytes);

  const enc = new TextEncoder();
  const keyMaterial = await cryptoObj.subtle.importKey(
    'raw',
    enc.encode(pin),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const derivedBits = await cryptoObj.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: 10000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  const hashHex = bytesToHex(new Uint8Array(derivedBits));
  return `v2:${saltHex}:${hashHex}`;
}

export async function verifyPinV2(pin: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'v2') {
    return false;
  }
  const [, saltHex, expectedHashHex] = parts;
  if (!saltHex || !expectedHashHex || saltHex.length !== 32 || expectedHashHex.length !== 64) {
    return false;
  }
  const recomputed = await hashPinV2(pin, saltHex);
  const recomputedHashHex = recomputed.split(':')[2] ?? '';
  return constantTimeEqualHex(recomputedHashHex, expectedHashHex);
}

/**
 * NFR-2: Backup Validation & Integrity Check (foreign-key & schema v29 verification)
 */
export interface BackupValidationResult {
  valid: boolean;
  errors: string[];
  database?: BudgetDatabase;
}

export function validateBackupPayload(rawJson: string): BackupValidationResult {
  const errors: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { valid: false, errors: ['Backup file is not valid JSON.'] };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, errors: ['Backup root payload must be a JSON object.'] };
  }

  const candidate = parsed as Partial<BudgetDatabase>;
  if (typeof candidate.schemaVersion !== 'number' || candidate.schemaVersion > DATABASE_SCHEMA_VERSION) {
    errors.push(`Unsupported schemaVersion (expected <= ${DATABASE_SCHEMA_VERSION}).`);
  }

  const requiredArrays: (keyof BudgetDatabase)[] = [
    'budgets',
    'categories',
    'transactions',
    'accounts',
    'recurringRules',
    'clients',
    'invoices',
  ];

  for (const key of requiredArrays) {
    if (!Array.isArray(candidate[key])) {
      errors.push(`Missing or corrupted table: ${key}.`);
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  // Referential integrity checks (mirroring PRAGMA foreign_keys = ON)
  const budgetIds = new Set((candidate.budgets ?? []).map((b) => b.id));
  const accountIds = new Set((candidate.accounts ?? []).map((a) => a.id));
  const categoryIds = new Set((candidate.categories ?? []).map((c) => c.id));

  for (const tx of candidate.transactions ?? []) {
    if (!budgetIds.has(tx.budgetId)) {
      errors.push(`Transaction "${tx.description}" references missing budgetId "${tx.budgetId}".`);
      break;
    }
    if (!accountIds.has(tx.accountId)) {
      errors.push(`Transaction "${tx.description}" references missing accountId "${tx.accountId}".`);
      break;
    }
    if (!categoryIds.has(tx.categoryId)) {
      errors.push(`Transaction "${tx.description}" references missing categoryId "${tx.categoryId}".`);
      break;
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const normalizedDb: BudgetDatabase = {
    ...(candidate as BudgetDatabase),
    milestones: Array.isArray(candidate.milestones) ? candidate.milestones : [],
    recurringBills: Array.isArray(candidate.recurringBills) ? candidate.recurringBills : [],
    invoiceTemplates: Array.isArray(candidate.invoiceTemplates)
      ? candidate.invoiceTemplates
      : [],
    recurringInvoiceSchedules: Array.isArray(candidate.recurringInvoiceSchedules)
      ? candidate.recurringInvoiceSchedules
      : [],
    employees: Array.isArray(candidate.employees) ? candidate.employees : [],
    payrollRuns: Array.isArray(candidate.payrollRuns) ? candidate.payrollRuns : [],
  };

  return { valid: true, errors: [], database: normalizedDb };
}
