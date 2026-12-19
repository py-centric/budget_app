// SPDX-License-Identifier: AGPL-3.0-only
// Harvested from PyCentric ZarVault into Budget App (offline SA bank statement analyzer).
/**
 * Sovereign [INV-ZAR-CENTS] minor-unit money kernel.
 * All ZAR monetary amounts, balances, fees, interest, savings, and forecasts
 * are stored and computed in 64-bit-compatible signed bigint cents.
 */
export type ZarCents = bigint;

export const ZERO_CENTS: ZarCents = 0n;
export const CENTS_PER_RAND: ZarCents = 100n;

export function absCents(value: ZarCents): ZarCents {
  return value < 0n ? -value : value;
}

export function minCents(a: ZarCents, b: ZarCents): ZarCents {
  return a < b ? a : b;
}

export function maxCents(a: ZarCents, b: ZarCents): ZarCents {
  return a > b ? a : b;
}

export function sumCents(values: Iterable<ZarCents>): ZarCents {
  let acc = 0n;
  for (const v of values) {
    acc += v;
  }
  return acc;
}

/**
 * Half-up signed integer division returning bigint cents.
 */
export function divRoundCents(numerator: ZarCents, divisor: bigint): ZarCents {
  if (divisor === 0n) {
    return 0n;
  }
  const negative = (numerator < 0n) !== (divisor < 0n);
  const absNum = numerator < 0n ? -numerator : numerator;
  const absDen = divisor < 0n ? -divisor : divisor;
  const quotient = (absNum + absDen / 2n) / absDen;
  if (quotient === 0n) {
    return 0n;
  }
  return negative ? -quotient : quotient;
}

/**
 * Multiply a cents value by integer basis points (100 bps = 1%, 10000 bps = 100%).
 */
export function mulBpsCents(amountCents: ZarCents, bps: number | bigint): ZarCents {
  const bpsInt = typeof bps === 'bigint' ? bps : BigInt(Math.round(bps));
  return divRoundCents(amountCents * bpsInt, 10_000n);
}

/**
 * Multiply a cents value by an integer ratio (numerator / denominator) with half-up rounding.
 */
export function mulRatioCents(
  amountCents: ZarCents,
  numerator: bigint,
  denominator: bigint
): ZarCents {
  return divRoundCents(amountCents * numerator, denominator);
}

/**
 * Compute monthly interest in cents from an annual percentage rate (e.g. 11.75 -> 1175 bps).
 */
export function applyAnnualRateMonthlyCents(
  balanceCents: ZarCents,
  annualRatePct: number
): ZarCents {
  if (!Number.isFinite(annualRatePct) || annualRatePct === 0) {
    return 0n;
  }
  const bps = BigInt(Math.round(annualRatePct * 100));
  return divRoundCents(balanceCents * bps, 120_000n);
}

/**
 * Compute annualized interest in cents from an annual percentage rate (e.g. 7.5 -> 750 bps).
 */
export function applyAnnualRateCents(
  balanceCents: ZarCents,
  annualRatePct: number
): ZarCents {
  if (!Number.isFinite(annualRatePct) || annualRatePct === 0) {
    return 0n;
  }
  const bps = BigInt(Math.round(annualRatePct * 100));
  return divRoundCents(balanceCents * bps, 10_000n);
}

/**
 * Round a cents value to the nearest positive step in cents (e.g. 50000n for R 500).
 */
export function roundCentsToStep(valueCents: ZarCents, stepCents: ZarCents): ZarCents {
  if (stepCents <= 0n) {
    return valueCents;
  }
  return divRoundCents(valueCents, stepCents) * stepCents;
}

/**
 * Compute a display percentage (0..100+ float) from two bigint cent values
 * without overflowing IEEE-754 precision on large balances.
 */
export function percentOfCents(numeratorCents: ZarCents, denominatorCents: ZarCents): number {
  if (denominatorCents === 0n) {
    return 0;
  }
  const scaled = divRoundCents(numeratorCents * 10_000n, denominatorCents);
  return Number(scaled) / 100;
}

/**
 * Compute a dimensionless floating ratio (numerator / denominator) safely for
 * chart geometry, trends, or ML bucket features without monetary float arithmetic.
 */
export function ratioOfCents(numeratorCents: ZarCents, denominatorCents: ZarCents): number {
  if (denominatorCents === 0n) {
    return 0;
  }
  const scaled = divRoundCents(numeratorCents * 1_000_000n, denominatorCents);
  return Number(scaled) / 1_000_000;
}

/**
 * Parse a South African Rand string directly into bigint cents via integer/string
 * splitting (zero floating-point intermediate representation).
 */
export function parseZarAmountToCents(raw: string): ZarCents | null {
  if (!raw) return null;
  let cleaned = raw.trim().replace(/^["']|["']$/g, '');
  if (!cleaned || cleaned === '-') return null;

  let isNegative = false;
  if (/^\(.*\)$/.test(cleaned)) {
    isNegative = true;
    cleaned = cleaned.slice(1, -1);
  }
  if (/\bDR\b|\bDEBIT\b/i.test(cleaned)) {
    isNegative = true;
    cleaned = cleaned.replace(/\bDR\b|\bDEBIT\b/gi, '');
  }
  cleaned = cleaned.replace(/\bCR\b|\bCREDIT\b/gi, '');
  cleaned = cleaned.replace(/[RZARzar]/g, '').trim();

  if (cleaned.startsWith('-')) {
    isNegative = true;
    cleaned = cleaned.slice(1);
  } else if (cleaned.endsWith('-')) {
    isNegative = true;
    cleaned = cleaned.slice(0, -1);
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1);
  }

  // Handle SA formatting: spaces as thousand separators ("12 450.00" or "12,450.00" or "12 450,00")
  cleaned = cleaned.replace(/\s+/g, '');
  if (cleaned.includes(',') && cleaned.includes('.')) {
    cleaned = cleaned.replace(/,/g, '');
  } else if (cleaned.includes(',')) {
    if (/,\d{1,2}$/.test(cleaned)) {
      cleaned = cleaned.replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  }

  if (!cleaned) return null;
  const match = cleaned.match(/^(\d+)(?:\.(\d*))?$|^\.(\d+)$/);
  if (!match) return null;

  const wholePart = match[1] ?? '0';
  const fracRaw = match[2] ?? match[3] ?? '';
  const padded = (fracRaw + '000').slice(0, 3);
  const centsTwo = padded.slice(0, 2);
  const thirdDigit = Number(padded[2]);

  let totalCents = BigInt(wholePart) * 100n + BigInt(centsTwo);
  if (thirdDigit >= 5) {
    totalCents += 1n;
  }

  if (totalCents === 0n) {
    return 0n;
  }
  return isNegative ? -totalCents : totalCents;
}

/**
 * Convert bigint cents to an exact decimal string without float conversion
 * (e.g. -12345n -> "-123.45").
 */
export function centsToDecimalString(cents: ZarCents): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${frac}`;
}

/**
 * Format bigint cents as South African Rand display string ("R 1,234.56", "-R 450.00", "R 1.25M").
 * Pure integer arithmetic - safe beyond Number.MAX_SAFE_INTEGER.
 */
export function formatZarFromCents(
  cents: ZarCents,
  options?: {showSign?: boolean; compact?: boolean; decimals?: number}
): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const decimals = options?.decimals ?? 2;
  const sign = negative ? '-' : options?.showSign && cents > 0n ? '+' : '';

  if (options?.compact && abs >= 100_000_000n) {
    // Millions with 2 decimal places: abs cents / 1_000_000 = abs / 100_000_000 rands-in-M -> scale * 100 / 100_000_000 = div by 1_000_000
    const hundredthsOfMillion = divRoundCents(abs, 1_000_000n);
    const wholeM = hundredthsOfMillion / 100n;
    const fracM = (hundredthsOfMillion % 100n).toString().padStart(2, '0');
    return `${sign}R ${wholeM.toString()}.${fracM}M`;
  }

  if (decimals === 0) {
    const roundedRands = divRoundCents(abs, 100n);
    const wholeStr = roundedRands.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `${sign}R ${wholeStr}`;
  }

  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}R ${wholeStr}.${frac}`;
}

/**
 * Convert whole Rand integer into cents.
 */
export function randsToCents(wholeRands: bigint | number): ZarCents {
  return typeof wholeRands === 'bigint'
    ? wholeRands * 100n
    : BigInt(Math.trunc(wholeRands)) * 100n;
}
