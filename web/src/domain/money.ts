const GROUP = /\B(?=(\d{3})+(?!\d))/g;

/** All ZAR values are integer cents. 100n === R1.00. */
export function formatZarCents(cents: bigint, options: { showCents?: boolean; signed?: boolean } = {}): string {
  const showCents = options.showCents ?? true;
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const whole = abs / 100n;
  const fraction = abs % 100n;
  const grouped = whole.toString().replace(GROUP, ' ');
  const prefix = negative ? '-' : options.signed ? '+' : '';
  return showCents
    ? `${prefix}R ${grouped}.${fraction.toString().padStart(2, '0')}`
    : `${prefix}R ${grouped}`;
}

export function tryParseZarCents(raw: string): bigint | null {
  const cleaned = raw.trim().replace(/^R/i, '').replace(/[\s\u00a0]/g, '');
  if (!/^-?\d+(?:[.,]\d{0,2})?$/.test(cleaned)) return null;
  const negative = cleaned.startsWith('-');
  const body = negative ? cleaned.slice(1) : cleaned;
  const [wholePart, fractionPart = ''] = body.replace(',', '.').split('.');
  const value = BigInt(wholePart) * 100n + BigInt((fractionPart + '00').slice(0, 2));
  return negative ? -value : value;
}

export function parseZarCents(raw: string): bigint {
  const parsed = tryParseZarCents(raw);
  if (parsed === null) throw new Error(`Invalid ZAR amount: ${raw}`);
  return parsed;
}

export function applyBasisPoints(cents: bigint, basisPoints: bigint): bigint {
  if (cents < 0n) return -applyBasisPoints(-cents, basisPoints);
  return (cents * basisPoints + 5_000n) / 10_000n;
}

export function basisPointsOf(part: bigint, whole: bigint): number {
  if (whole === 0n) return 0;
  return Number((part * 10_000n) / whole);
}

export function sumCents(values: readonly bigint[]): bigint {
  return values.reduce((total, value) => total + value, 0n);
}

/** Pure BigInt decimal string without floating-point conversion. 12345n -> "123.45". */
export function centsToDecimalString(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const whole = abs / 100n;
  const fraction = (abs % 100n).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${fraction}`;
}

/** Parses a strict integer cent string (e.g. "100000" or "-500"), rejecting floats or non-digits. */
export function parseStrictBigIntCents(raw: unknown): bigint | null {
  if (typeof raw === 'bigint') return raw;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  return BigInt(trimmed);
}

