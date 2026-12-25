import type { Transaction } from './ledger.ts';
import type { WorkspaceKind } from './enterprise.ts';

export type VatMode = 'exclusive' | 'inclusive';
export type AutoTaxKind = 'output_vat' | 'provisional_tax' | 'paye' | 'uif_sdl';

export interface AutoTaxSettings {
  readonly vatEnabled: boolean;
  readonly vatRateBps: number;
  readonly vatMode: VatMode;
  readonly autoCreateVatExpense: boolean;
  readonly trackInputVat: boolean;
  readonly incomeTaxReserveBps: number;
  readonly payeCalculatorEnabled: boolean;
  readonly includeEmployerSdl: boolean;
}

export interface VatBreakdown {
  readonly grossCents: bigint;
  readonly netCents: bigint;
  readonly vatCents: bigint;
  readonly rateBps: number;
  readonly mode: VatMode;
}

export interface SarsPayeBreakdown {
  readonly grossMonthlyCents: bigint;
  readonly preTaxPensionCents: bigint;
  readonly taxableMonthlyCents: bigint;
  readonly monthlyPayeCents: bigint;
  readonly employeeUifCents: bigint;
  readonly employerUifCents: bigint;
  readonly employerSdlCents: bigint;
  readonly totalEmployerLeviesCents: bigint;
  readonly netTakeHomeCents: bigint;
  readonly totalEmployerCostCents: bigint;
  readonly effectiveRateBps: number;
}

export interface SarsMonthlySummary {
  readonly month: string;
  readonly outputVatCents: bigint;
  readonly inputVatCents: bigint;
  readonly netVatPayableCents: bigint;
  readonly payeWithheldCents: bigint;
  readonly uifSdlTotalCents: bigint;
  readonly provisionalTaxReserveCents: bigint;
  readonly linkedTaxCount: number;
}

const SARS_ANNUAL_BRACKETS: ReadonlyArray<readonly [bigint | null, bigint]> = [
  [23_710_000n, 1800n],
  [37_050_000n, 2600n],
  [51_280_000n, 3100n],
  [67_300_000n, 3600n],
  [85_790_000n, 3900n],
  [181_700_000n, 4100n],
  [null, 4500n],
];

const SARS_PRIMARY_REBATE_ANNUAL_CENTS = 1_723_500n;
const SARS_MONTHLY_UIF_CAP_CENTS = 17_712n;

export function clampBps(value: number, max = 5000): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(max, Math.round(value)));
}

export function defaultAutoTaxSettings(kind: WorkspaceKind): AutoTaxSettings {
  const isBusiness = kind === 'business';
  return {
    vatEnabled: isBusiness,
    vatRateBps: 1500,
    vatMode: 'inclusive',
    autoCreateVatExpense: isBusiness,
    trackInputVat: isBusiness,
    incomeTaxReserveBps: 0,
    payeCalculatorEnabled: isBusiness,
    includeEmployerSdl: true,
  };
}

export function normalizeAutoTaxSettings(
  raw: unknown,
  kind: WorkspaceKind,
): AutoTaxSettings {
  const fallback = defaultAutoTaxSettings(kind);
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const vatMode: VatMode = obj.vatMode === 'exclusive' ? 'exclusive' : obj.vatMode === 'inclusive' ? 'inclusive' : fallback.vatMode;
  return {
    vatEnabled: typeof obj.vatEnabled === 'boolean' ? obj.vatEnabled : fallback.vatEnabled,
    vatRateBps: typeof obj.vatRateBps === 'number' ? clampBps(obj.vatRateBps, 5000) : fallback.vatRateBps,
    vatMode,
    autoCreateVatExpense: typeof obj.autoCreateVatExpense === 'boolean' ? obj.autoCreateVatExpense : fallback.autoCreateVatExpense,
    trackInputVat: typeof obj.trackInputVat === 'boolean' ? obj.trackInputVat : fallback.trackInputVat,
    incomeTaxReserveBps: typeof obj.incomeTaxReserveBps === 'number' ? clampBps(obj.incomeTaxReserveBps, 5000) : fallback.incomeTaxReserveBps,
    payeCalculatorEnabled: typeof obj.payeCalculatorEnabled === 'boolean' ? obj.payeCalculatorEnabled : fallback.payeCalculatorEnabled,
    includeEmployerSdl: typeof obj.includeEmployerSdl === 'boolean' ? obj.includeEmployerSdl : fallback.includeEmployerSdl,
  };
}

export function formatBpsPct(bps: number): string {
  const clamped = clampBps(bps, 10000);
  const whole = Math.floor(clamped / 100);
  const frac = clamped % 100;
  if (frac === 0) return `${whole}%`;
  return `${whole}.${String(frac).padStart(2, '0').replace(/0+$/, '')}%`;
}

/** Exact BigInt ZAR-cent VAT breakdown using half-up integer rounding. */
export function calculateVatBreakdown(
  amountCents: bigint,
  vatRateBps: number,
  mode: VatMode,
): VatBreakdown {
  const safeAmount = amountCents < 0n ? 0n : amountCents;
  const safeBps = clampBps(vatRateBps, 5000);
  const rate = BigInt(safeBps);
  if (safeAmount === 0n || rate === 0n) {
    return { grossCents: safeAmount, netCents: safeAmount, vatCents: 0n, rateBps: safeBps, mode };
  }
  if (mode === 'exclusive') {
    const vatCents = (safeAmount * rate + 5_000n) / 10_000n;
    return {
      grossCents: safeAmount + vatCents,
      netCents: safeAmount,
      vatCents,
      rateBps: safeBps,
      mode,
    };
  }
  const denom = 10_000n + rate;
  const vatCents = (safeAmount * rate + denom / 2n) / denom;
  return {
    grossCents: safeAmount,
    netCents: safeAmount - vatCents,
    vatCents,
    rateBps: safeBps,
    mode,
  };
}

export function calculateProvisionalTaxReserve(netIncomeCents: bigint, reserveBps: number): bigint {
  const safeNet = netIncomeCents < 0n ? 0n : netIncomeCents;
  const safeBps = clampBps(reserveBps, 5000);
  if (safeNet === 0n || safeBps === 0) return 0n;
  return (safeNet * BigInt(safeBps) + 5_000n) / 10_000n;
}

function progressiveAnnualTaxCents(annualTaxableCents: bigint): bigint {
  let taxCents = 0n;
  let prevLimit = 0n;
  for (const [upper, rateBps] of SARS_ANNUAL_BRACKETS) {
    if (annualTaxableCents <= prevLimit) break;
    const cap = upper === null ? annualTaxableCents : upper < annualTaxableCents ? upper : annualTaxableCents;
    const slice = cap - prevLimit;
    if (slice > 0n) {
      taxCents += (slice * rateBps + 5_000n) / 10_000n;
    }
    if (upper === null) break;
    prevLimit = upper;
  }
  return taxCents;
}

/** Deterministic South African SARS monthly PAYE, UIF, and SDL calculator in BigInt cents. */
export function calculateSarsPaye(
  grossMonthlyCents: bigint,
  preTaxPensionCents: bigint = 0n,
  includeEmployerSdl: boolean = true,
): SarsPayeBreakdown {
  const gross = grossMonthlyCents < 0n ? 0n : grossMonthlyCents;
  const pension = preTaxPensionCents < 0n ? 0n : preTaxPensionCents > gross ? gross : preTaxPensionCents;
  if (gross === 0n) {
    return {
      grossMonthlyCents: 0n,
      preTaxPensionCents: 0n,
      taxableMonthlyCents: 0n,
      monthlyPayeCents: 0n,
      employeeUifCents: 0n,
      employerUifCents: 0n,
      employerSdlCents: 0n,
      totalEmployerLeviesCents: 0n,
      netTakeHomeCents: 0n,
      totalEmployerCostCents: 0n,
      effectiveRateBps: 0,
    };
  }

  const taxableMonthlyCents = gross - pension;
  const annualTaxableCents = taxableMonthlyCents * 12n;
  const rawAnnualTax = progressiveAnnualTaxCents(annualTaxableCents);
  const netAnnualTax = rawAnnualTax > SARS_PRIMARY_REBATE_ANNUAL_CENTS
    ? rawAnnualTax - SARS_PRIMARY_REBATE_ANNUAL_CENTS
    : 0n;
  const monthlyPayeCents = (netAnnualTax + 6n) / 12n;

  const onePercent = (gross * 100n + 5_000n) / 10_000n;
  const employeeUifCents = onePercent > SARS_MONTHLY_UIF_CAP_CENTS ? SARS_MONTHLY_UIF_CAP_CENTS : onePercent;
  const employerUifCents = employeeUifCents;
  const employerSdlCents = includeEmployerSdl ? onePercent : 0n;
  const totalEmployerLeviesCents = employerUifCents + employerSdlCents;
  const netTakeHomeCents = gross - monthlyPayeCents - employeeUifCents - pension;
  const totalEmployerCostCents = gross + totalEmployerLeviesCents;
  const effectiveRateBps = Number(((monthlyPayeCents + employeeUifCents) * 10_000n) / gross);

  return {
    grossMonthlyCents: gross,
    preTaxPensionCents: pension,
    taxableMonthlyCents,
    monthlyPayeCents,
    employeeUifCents,
    employerUifCents,
    employerSdlCents,
    totalEmployerLeviesCents,
    netTakeHomeCents,
    totalEmployerCostCents,
    effectiveRateBps,
  };
}

export function linkedTaxTxId(parentId: string, kind: AutoTaxKind): string {
  return `${parentId}::${kind}`;
}

export function buildLinkedAutoTaxTransactions(
  parent: Transaction,
  settings: AutoTaxSettings,
): Transaction[] {
  if (parent.parentTxId) return [];
  const linked: Transaction[] = [];

  if (parent.type === 'income') {
    const rateBps = parent.vatRateBps ?? settings.vatRateBps;
    const mode = parent.vatMode ?? settings.vatMode;
    let netIncomeCents = parent.amountCents;

    if (parent.vatApplicable && settings.vatEnabled && rateBps > 0) {
      const vat = calculateVatBreakdown(parent.amountCents, rateBps, mode);
      netIncomeCents = vat.netCents;
      if (settings.autoCreateVatExpense && vat.vatCents > 0n) {
        linked.push({
          id: linkedTaxTxId(parent.id, 'output_vat'),
          date: parent.date,
          description: `VAT (${formatBpsPct(rateBps)}) - ${parent.description}`.slice(0, 120),
          category: 'Tax & SARS',
          type: 'expense',
          amountCents: vat.vatCents,
          account: parent.account,
          parentTxId: parent.id,
          autoTaxKind: 'output_vat',
          vatRateBps: rateBps,
          vatMode: mode,
        });
      }
    }

    if (settings.incomeTaxReserveBps > 0) {
      const reserveCents = calculateProvisionalTaxReserve(netIncomeCents, settings.incomeTaxReserveBps);
      if (reserveCents > 0n) {
        linked.push({
          id: linkedTaxTxId(parent.id, 'provisional_tax'),
          date: parent.date,
          description: `Tax Reserve (${formatBpsPct(settings.incomeTaxReserveBps)}) - ${parent.description}`.slice(0, 120),
          category: 'Tax & SARS',
          type: 'expense',
          amountCents: reserveCents,
          account: parent.account,
          parentTxId: parent.id,
          autoTaxKind: 'provisional_tax',
        });
      }
    }
  } else if (parent.type === 'expense' && parent.isSalaryPayment) {
    const paye = calculateSarsPaye(
      parent.amountCents,
      parent.preTaxPensionCents ?? 0n,
      settings.includeEmployerSdl,
    );
    if (paye.monthlyPayeCents > 0n) {
      linked.push({
        id: linkedTaxTxId(parent.id, 'paye'),
        date: parent.date,
        description: `PAYE - ${parent.description}`.slice(0, 120),
        category: 'Tax & SARS',
        type: 'expense',
        amountCents: paye.monthlyPayeCents,
        account: parent.account,
        parentTxId: parent.id,
        autoTaxKind: 'paye',
      });
    }
    const uifSdlTotal = paye.employeeUifCents + paye.totalEmployerLeviesCents;
    if (uifSdlTotal > 0n) {
      const label = settings.includeEmployerSdl ? 'UIF + SDL' : 'UIF';
      linked.push({
        id: linkedTaxTxId(parent.id, 'uif_sdl'),
        date: parent.date,
        description: `${label} - ${parent.description}`.slice(0, 120),
        category: 'Tax & SARS',
        type: 'expense',
        amountCents: uifSdlTotal,
        account: parent.account,
        parentTxId: parent.id,
        autoTaxKind: 'uif_sdl',
      });
    }
  }

  return linked;
}

export function syncLinkedAutoTaxTransactions(
  transactions: readonly Transaction[],
  parent: Transaction,
  settings: AutoTaxSettings,
): Transaction[] {
  const withoutOldLinked = transactions.filter((tx) => tx.parentTxId !== parent.id);
  const exists = withoutOldLinked.some((tx) => tx.id === parent.id);
  const linked = buildLinkedAutoTaxTransactions(parent, settings);

  if (exists) {
    const next: Transaction[] = [];
    for (const tx of withoutOldLinked) {
      if (tx.id === parent.id) {
        next.push(...linked, parent);
      } else {
        next.push(tx);
      }
    }
    return next;
  }
  return [...linked, parent, ...withoutOldLinked];
}

export function deleteTransactionWithLinkedTax(
  transactions: readonly Transaction[],
  id: string,
): { transactions: Transaction[]; removedLinkedCount: number } {
  let removedLinkedCount = 0;
  const kept = transactions.filter((tx) => {
    if (tx.id === id) return false;
    if (tx.parentTxId === id) {
      removedLinkedCount += 1;
      return false;
    }
    return true;
  });
  return { transactions: kept, removedLinkedCount };
}

export function summarizeSarsMonth(
  transactions: readonly Transaction[],
  month: string,
  fallbackSettings?: AutoTaxSettings,
): SarsMonthlySummary {
  const inMonth = transactions.filter((tx) => tx.date.startsWith(month));
  let outputVatCents = 0n;
  let inputVatCents = 0n;
  let payeWithheldCents = 0n;
  let uifSdlTotalCents = 0n;
  let provisionalTaxReserveCents = 0n;
  let linkedTaxCount = 0;

  const parentIdsWithVatRow = new Set<string>();
  for (const tx of inMonth) {
    if (tx.autoTaxKind === 'output_vat') {
      outputVatCents += tx.amountCents;
      linkedTaxCount += 1;
      if (tx.parentTxId) parentIdsWithVatRow.add(tx.parentTxId);
    } else if (tx.autoTaxKind === 'provisional_tax') {
      provisionalTaxReserveCents += tx.amountCents;
      linkedTaxCount += 1;
    } else if (tx.autoTaxKind === 'paye') {
      payeWithheldCents += tx.amountCents;
      linkedTaxCount += 1;
    } else if (tx.autoTaxKind === 'uif_sdl') {
      uifSdlTotalCents += tx.amountCents;
      linkedTaxCount += 1;
    }

    if (tx.type === 'expense' && !tx.parentTxId && tx.inputVatCents && tx.inputVatCents > 0n) {
      inputVatCents += tx.inputVatCents;
    }
  }

  for (const tx of inMonth) {
    if (tx.type === 'income' && tx.vatApplicable && !parentIdsWithVatRow.has(tx.id)) {
      const rate = tx.vatRateBps ?? fallbackSettings?.vatRateBps ?? 1500;
      const mode = tx.vatMode ?? fallbackSettings?.vatMode ?? 'inclusive';
      outputVatCents += calculateVatBreakdown(tx.amountCents, rate, mode).vatCents;
    }
  }

  return {
    month,
    outputVatCents,
    inputVatCents,
    netVatPayableCents: outputVatCents - inputVatCents,
    payeWithheldCents,
    uifSdlTotalCents,
    provisionalTaxReserveCents,
    linkedTaxCount,
  };
}
