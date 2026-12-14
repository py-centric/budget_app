/**
 * Prepaid Electricity (SA Inclining Block Tariff) & Load-Shedding Reserve Tracker.
 * All currency values are BigInt integer ZAR cents; all energy quantities are
 * BigInt integer tenths of a kWh (10n === 1.0 kWh) so zero floating-point math is used.
 */

export interface TariffBlock {
  readonly label: string;
  /** Upper cumulative monthly limit in tenths of a kWh (e.g. 3500n === 350.0 kWh). Null means uncapped top block. */
  readonly upToKwhTenths: bigint | null;
  /** Tariff in integer ZAR cents per 1.0 kWh (e.g. 265n === R 2.65/kWh). */
  readonly rateCentsPerKwh: bigint;
}

export type LoadSheddingStage = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface PrepaidTopUp {
  readonly id: string;
  readonly date: string;
  readonly amountCents: bigint;
  readonly kwhTenths: bigint;
  readonly meterLabel: string;
  readonly tokenLast4: string;
}

export interface UtilityTrackerConfig {
  readonly meterNumber: string;
  readonly monthlyElectricityBudgetCents: bigint;
  readonly tariffBlocks: TariffBlock[];
  readonly topUps: PrepaidTopUp[];
  readonly loadSheddingStage: LoadSheddingStage;
  readonly baseBackupReserveCents: bigint;
  readonly perStageReserveCents: bigint;
  readonly fundedReserveCents: bigint;
}

export interface BlockAllocation {
  readonly label: string;
  readonly kwhTenths: bigint;
  readonly costCents: bigint;
  readonly rateCentsPerKwh: bigint;
}

export interface PrepaidPurchaseEstimate {
  readonly totalKwhTenths: bigint;
  readonly effectiveRateCentsPerKwh: bigint;
  readonly allocations: readonly BlockAllocation[];
  readonly endingBlockLabel: string;
  readonly remainingInBlockKwhTenths: bigint | null;
}

export interface UtilityMonthSummary {
  readonly month: string;
  readonly topUpCount: number;
  readonly spentCents: bigint;
  readonly budgetCents: bigint;
  readonly remainingBudgetCents: bigint;
  readonly budgetUsedBasisPoints: number;
  readonly totalKwhTenths: bigint;
  readonly averageRateCentsPerKwh: bigint;
  readonly currentBlockLabel: string;
  readonly remainingInCurrentBlockKwhTenths: bigint | null;
  readonly loadSheddingStage: LoadSheddingStage;
  readonly recommendedReserveCents: bigint;
  readonly fundedReserveCents: bigint;
  readonly reserveGapCents: bigint;
}

export const DEFAULT_SA_PREPAID_BLOCKS: readonly TariffBlock[] = [
  { label: 'Block 1 (0-350 kWh)', upToKwhTenths: 3_500n, rateCentsPerKwh: 265n },
  { label: 'Block 2 (350-600 kWh)', upToKwhTenths: 6_000n, rateCentsPerKwh: 325n },
  { label: 'Block 3 (600+ kWh)', upToKwhTenths: null, rateCentsPerKwh: 395n },
];

export function formatKwhTenths(kwhTenths: bigint): string {
  const negative = kwhTenths < 0n;
  const abs = negative ? -kwhTenths : kwhTenths;
  const whole = abs / 10n;
  const tenths = abs % 10n;
  return `${negative ? '-' : ''}${whole.toString()}.${tenths.toString()} kWh`;
}

export function locateTariffBlock(
  cumulativeKwhTenths: bigint,
  blocks: readonly TariffBlock[] = DEFAULT_SA_PREPAID_BLOCKS,
): { block: TariffBlock; remainingInBlockKwhTenths: bigint | null } {
  const safeBlocks = blocks.length > 0 ? blocks : DEFAULT_SA_PREPAID_BLOCKS;
  for (const block of safeBlocks) {
    if (block.upToKwhTenths === null || cumulativeKwhTenths < block.upToKwhTenths) {
      return {
        block,
        remainingInBlockKwhTenths:
          block.upToKwhTenths === null ? null : block.upToKwhTenths - cumulativeKwhTenths,
      };
    }
  }
  const last = safeBlocks[safeBlocks.length - 1]!;
  return { block: last, remainingInBlockKwhTenths: null };
}

/**
 * Calculates how many tenths of a kWh a ZAR prepaid purchase yields across
 * South African Inclining Block Tariff (IBT) tiers using pure BigInt math.
 */
export function calculatePrepaidPurchase(
  amountCents: bigint,
  priorMonthKwhTenths: bigint,
  blocks: readonly TariffBlock[] = DEFAULT_SA_PREPAID_BLOCKS,
): PrepaidPurchaseEstimate {
  const safeBlocks = blocks.length > 0 ? blocks : DEFAULT_SA_PREPAID_BLOCKS;
  if (amountCents <= 0n) {
    const located = locateTariffBlock(priorMonthKwhTenths < 0n ? 0n : priorMonthKwhTenths, safeBlocks);
    return {
      totalKwhTenths: 0n,
      effectiveRateCentsPerKwh: located.block.rateCentsPerKwh,
      allocations: [],
      endingBlockLabel: located.block.label,
      remainingInBlockKwhTenths: located.remainingInBlockKwhTenths,
    };
  }

  let remainingCents = amountCents;
  let cursorKwhTenths = priorMonthKwhTenths < 0n ? 0n : priorMonthKwhTenths;
  const allocations: BlockAllocation[] = [];
  let totalKwhTenths = 0n;

  for (const block of safeBlocks) {
    if (remainingCents <= 0n) break;
    if (block.upToKwhTenths !== null && cursorKwhTenths >= block.upToKwhTenths) {
      continue;
    }

    const rate = block.rateCentsPerKwh > 0n ? block.rateCentsPerKwh : 1n;
    // Cost for 1 tenth of a kWh = rate / 10 cents, so kwhTenths = floor(remainingCents * 10 / rate)
    const affordableKwhTenths = (remainingCents * 10n) / rate;
    if (affordableKwhTenths <= 0n) break;

    const capacityKwhTenths =
      block.upToKwhTenths === null ? affordableKwhTenths : block.upToKwhTenths - cursorKwhTenths;
    const boughtKwhTenths = affordableKwhTenths < capacityKwhTenths ? affordableKwhTenths : capacityKwhTenths;

    const blockCostCents =
      boughtKwhTenths === affordableKwhTenths
        ? remainingCents
        : (boughtKwhTenths * rate + 5n) / 10n;
    const clampedCost = blockCostCents > remainingCents ? remainingCents : blockCostCents;

    if (boughtKwhTenths > 0n) {
      allocations.push({
        label: block.label,
        kwhTenths: boughtKwhTenths,
        costCents: clampedCost,
        rateCentsPerKwh: rate,
      });
      totalKwhTenths += boughtKwhTenths;
      cursorKwhTenths += boughtKwhTenths;
      remainingCents -= clampedCost;
    }
  }

  const located = locateTariffBlock(cursorKwhTenths, safeBlocks);
  const effectiveRateCentsPerKwh =
    totalKwhTenths > 0n ? (amountCents * 10n + totalKwhTenths / 2n) / totalKwhTenths : located.block.rateCentsPerKwh;

  return {
    totalKwhTenths,
    effectiveRateCentsPerKwh,
    allocations,
    endingBlockLabel: located.block.label,
    remainingInBlockKwhTenths: located.remainingInBlockKwhTenths,
  };
}

export function recommendedLoadSheddingReserveCents(config: UtilityTrackerConfig): bigint {
  return config.baseBackupReserveCents + BigInt(config.loadSheddingStage) * config.perStageReserveCents;
}

export function summarizeUtilitiesMonth(config: UtilityTrackerConfig, month: string): UtilityMonthSummary {
  const monthTopUps = config.topUps.filter((topUp) => topUp.date.startsWith(month));
  const spentCents = monthTopUps.reduce((total, item) => total + item.amountCents, 0n);
  const totalKwhTenths = monthTopUps.reduce((total, item) => total + item.kwhTenths, 0n);
  const remainingBudgetCents = config.monthlyElectricityBudgetCents - spentCents;
  const budgetUsedBasisPoints =
    config.monthlyElectricityBudgetCents > 0n
      ? Number((spentCents * 10_000n) / config.monthlyElectricityBudgetCents)
      : 0;
  const located = locateTariffBlock(totalKwhTenths, config.tariffBlocks);
  const averageRateCentsPerKwh =
    totalKwhTenths > 0n
      ? (spentCents * 10n + totalKwhTenths / 2n) / totalKwhTenths
      : located.block.rateCentsPerKwh;
  const recommendedReserveCents = recommendedLoadSheddingReserveCents(config);
  const reserveGapCents =
    recommendedReserveCents > config.fundedReserveCents
      ? recommendedReserveCents - config.fundedReserveCents
      : 0n;

  return {
    month,
    topUpCount: monthTopUps.length,
    spentCents,
    budgetCents: config.monthlyElectricityBudgetCents,
    remainingBudgetCents,
    budgetUsedBasisPoints,
    totalKwhTenths,
    averageRateCentsPerKwh,
    currentBlockLabel: located.block.label,
    remainingInCurrentBlockKwhTenths: located.remainingInBlockKwhTenths,
    loadSheddingStage: config.loadSheddingStage,
    recommendedReserveCents,
    fundedReserveCents: config.fundedReserveCents,
    reserveGapCents,
  };
}

export function createPrepaidTopUp(
  config: UtilityTrackerConfig,
  draft: { date: string; amountCents: bigint; tokenLast4?: string; kwhTenths?: bigint },
  id: string = `elec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
): PrepaidTopUp {
  const normalizedAmount = draft.amountCents < 0n ? -draft.amountCents : draft.amountCents;
  const month = draft.date.slice(0, 7);
  const priorKwhTenths = config.topUps
    .filter((item) => item.date.startsWith(month))
    .reduce((total, item) => total + item.kwhTenths, 0n);
  const kwhTenths =
    draft.kwhTenths !== undefined && draft.kwhTenths >= 0n
      ? draft.kwhTenths
      : calculatePrepaidPurchase(normalizedAmount, priorKwhTenths, config.tariffBlocks).totalKwhTenths;
  return {
    id,
    date: draft.date,
    amountCents: normalizedAmount,
    kwhTenths,
    meterLabel: config.meterNumber || 'Prepaid meter',
    tokenLast4: (draft.tokenLast4 ?? '').replace(/\D/g, '').slice(-4),
  };
}

export function deleteTopUp(topUps: readonly PrepaidTopUp[], id: string): PrepaidTopUp[] {
  return topUps.filter((topUp) => topUp.id !== id);
}
