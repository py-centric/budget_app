// SPDX-License-Identifier: AGPL-3.0-only
// Harvested from PyCentric ZarVault into Budget App (offline SA bank statement analyzer).
import {absCents, divRoundCents, percentOfCents} from './money.ts';
import type {Transaction} from './types.ts';

export type SpendingVelocityStatus =
  | 'overspending'
  | 'elevated'
  | 'on-track'
  | 'reduced'
  | 'insufficient-baseline'
  | 'no-data';

export interface SpendingVelocityMonthPoint {
  yearMonth: string; // YYYY-MM
  shortLabel: string; // e.g. "Nov '26"
  fullLabel: string; // e.g. "Nov 2026"
  totalSpendCents: bigint;
  daysCounted: number;
  calendarDays: number;
  dailyAvgCents: bigint;
  baselineDailyAvgCents: bigint;
  vsBaselinePct: number;
  txCount: number;
  hasMonthData: boolean;
  isCurrentMonth: boolean;
  isPartialMonth: boolean;
}

export interface SpendingVelocitySummary {
  currentYearMonth: string;
  currentMonthLabel: string;
  previousWindowLabel: string;
  currentMonthTotalSpendCents: bigint;
  currentDailyAvgCents: bigint;
  currentDaysCounted: number;
  currentCalendarDays: number;
  isCurrentMonthPartial: boolean;
  previous3MonthTotalSpendCents: bigint;
  previous3MonthDailyAvgCents: bigint;
  priorMonthsWithDataCount: number;
  velocityDeltaCents: bigint;
  velocityDeltaPct: number;
  projectedCurrentMonthSpendCents: bigint;
  status: SpendingVelocityStatus;
  points: SpendingVelocityMonthPoint[];
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function parseYearMonth(yyyyMm: string): {year: number; month: number} {
  const [yStr, mStr] = yyyyMm.split('-');
  const year = Number(yStr) || 2026;
  const month = Math.min(12, Math.max(1, Number(mStr) || 1));
  return {year, month};
}

function getCalendarDaysInMonth(yyyyMm: string): number {
  const {year, month} = parseYearMonth(yyyyMm);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function shiftYearMonth(yyyyMm: string, offsetMonths: number): string {
  const {year, month} = parseYearMonth(yyyyMm);
  const zeroBased = year * 12 + (month - 1) + offsetMonths;
  const nextYear = Math.floor(zeroBased / 12);
  const nextMonth = (((zeroBased % 12) + 12) % 12) + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
}

function formatShortLabel(yyyyMm: string): string {
  const {year, month} = parseYearMonth(yyyyMm);
  return `${SHORT_MONTHS[month - 1]} '${String(year).slice(-2)}`;
}

function formatFullLabel(yyyyMm: string): string {
  const {year, month} = parseYearMonth(yyyyMm);
  return `${SHORT_MONTHS[month - 1]} ${year}`;
}

export function isExternalSpendTransaction(tx: Transaction): boolean {
  return (
    tx.amountCents < 0n &&
    !tx.correlatedTransferId &&
    tx.category !== 'Inter-Account Transfer'
  );
}

/**
 * Compares the latest/current active month's daily average external spend (ZAR/day)
 * against the preceding 3 calendar months to surface overspending or cooling velocity.
 * Excludes correlated inter-account transfers so internal liquidity sweeps never skew spend.
 */
export function computeSpendingVelocity(
  scopedTransactions: readonly Transaction[],
  referenceNowIso?: string,
): SpendingVelocitySummary {
  const spendTxs = scopedTransactions.filter(isExternalSpendTransaction);

  if (spendTxs.length === 0) {
    return {
      currentYearMonth: '',
      currentMonthLabel: 'No data',
      previousWindowLabel: 'Previous 3 months',
      currentMonthTotalSpendCents: 0n,
      currentDailyAvgCents: 0n,
      currentDaysCounted: 0,
      currentCalendarDays: 30,
      isCurrentMonthPartial: false,
      previous3MonthTotalSpendCents: 0n,
      previous3MonthDailyAvgCents: 0n,
      priorMonthsWithDataCount: 0,
      velocityDeltaCents: 0n,
      velocityDeltaPct: 0,
      projectedCurrentMonthSpendCents: 0n,
      status: 'no-data',
      points: [],
    };
  }

  const spendByMonth = new Map<string, {totalCents: bigint; count: number}>();
  const maxDayAnyTxByMonth = new Map<string, number>();

  for (const tx of scopedTransactions) {
    const ym = tx.date.slice(0, 7);
    const day = Number(tx.date.slice(8, 10)) || 1;
    const prevMax = maxDayAnyTxByMonth.get(ym) ?? 0;
    if (day > prevMax) {
      maxDayAnyTxByMonth.set(ym, day);
    }
  }

  let currentYearMonth = spendTxs[0].date.slice(0, 7);
  for (const tx of spendTxs) {
    const ym = tx.date.slice(0, 7);
    if (ym > currentYearMonth) {
      currentYearMonth = ym;
    }
    const prev = spendByMonth.get(ym) ?? {totalCents: 0n, count: 0};
    prev.totalCents += absCents(tx.amountCents);
    prev.count += 1;
    spendByMonth.set(ym, prev);
  }

  const windowMonths = [
    shiftYearMonth(currentYearMonth, -3),
    shiftYearMonth(currentYearMonth, -2),
    shiftYearMonth(currentYearMonth, -1),
    currentYearMonth,
  ];

  const currentCalendarDays = getCalendarDaysInMonth(currentYearMonth);
  const maxDayObserved = maxDayAnyTxByMonth.get(currentYearMonth) ?? 1;
  const refYm = referenceNowIso ? referenceNowIso.slice(0, 7) : null;
  const refDay =
    referenceNowIso && /^\d{4}-\d{2}-\d{2}/.test(referenceNowIso)
      ? Number(referenceNowIso.slice(8, 10))
      : null;

  let currentDaysCounted = currentCalendarDays;
  let isCurrentMonthPartial = false;

  if (refYm === currentYearMonth && refDay !== null) {
    const elapsed = Math.min(
      currentCalendarDays,
      Math.max(1, maxDayObserved, refDay),
    );
    currentDaysCounted = elapsed;
    isCurrentMonthPartial = elapsed < currentCalendarDays;
  } else if (maxDayObserved < currentCalendarDays - 3) {
    currentDaysCounted = Math.max(1, maxDayObserved);
    isCurrentMonthPartial = true;
  }

  const priorMonths = windowMonths.slice(0, 3);
  let previous3MonthTotalSpendCents = 0n;
  let previous3MonthActiveDays = 0;
  let priorMonthsWithDataCount = 0;

  for (const ym of priorMonths) {
    const spend = spendByMonth.get(ym);
    const hasAnyMonthData = maxDayAnyTxByMonth.has(ym);
    if (hasAnyMonthData) {
      priorMonthsWithDataCount += 1;
      previous3MonthTotalSpendCents += spend?.totalCents ?? 0n;
      previous3MonthActiveDays += getCalendarDaysInMonth(ym);
    }
  }

  const previous3MonthDailyAvgCents =
    previous3MonthActiveDays > 0
      ? divRoundCents(previous3MonthTotalSpendCents, BigInt(previous3MonthActiveDays))
      : 0n;

  const points: SpendingVelocityMonthPoint[] = windowMonths.map((ym) => {
    const isCurrent = ym === currentYearMonth;
    const calendarDays = getCalendarDaysInMonth(ym);
    const daysCounted = isCurrent ? currentDaysCounted : calendarDays;
    const spend = spendByMonth.get(ym);
    const totalSpendCents = spend?.totalCents ?? 0n;
    const txCount = spend?.count ?? 0;
    const dailyAvgCents =
      daysCounted > 0 ? divRoundCents(totalSpendCents, BigInt(daysCounted)) : 0n;
    const vsBaselinePct =
      previous3MonthDailyAvgCents > 0n
        ? Number(
            percentOfCents(
              dailyAvgCents - previous3MonthDailyAvgCents,
              previous3MonthDailyAvgCents,
            ).toFixed(1),
          )
        : 0;

    return {
      yearMonth: ym,
      shortLabel: formatShortLabel(ym),
      fullLabel: formatFullLabel(ym),
      totalSpendCents,
      daysCounted,
      calendarDays,
      dailyAvgCents,
      baselineDailyAvgCents: previous3MonthDailyAvgCents,
      vsBaselinePct,
      txCount,
      hasMonthData: maxDayAnyTxByMonth.has(ym),
      isCurrentMonth: isCurrent,
      isPartialMonth: isCurrent ? isCurrentMonthPartial : false,
    };
  });

  const currentPoint = points[points.length - 1];
  const currentDailyAvgCents = currentPoint.dailyAvgCents;
  const currentMonthTotalSpendCents = currentPoint.totalSpendCents;
  const velocityDeltaCents = currentDailyAvgCents - previous3MonthDailyAvgCents;
  const velocityDeltaPct =
    previous3MonthDailyAvgCents > 0n
      ? Number(
          percentOfCents(velocityDeltaCents, previous3MonthDailyAvgCents).toFixed(1),
        )
      : 0;

  let status: SpendingVelocityStatus = 'on-track';
  if (priorMonthsWithDataCount === 0) {
    status = 'insufficient-baseline';
  } else if (velocityDeltaPct >= 10) {
    status = 'overspending';
  } else if (velocityDeltaPct > 2) {
    status = 'elevated';
  } else if (velocityDeltaPct <= -5) {
    status = 'reduced';
  }

  const projectedCurrentMonthSpendCents = isCurrentMonthPartial
    ? currentDailyAvgCents * BigInt(currentCalendarDays)
    : currentMonthTotalSpendCents;

  const previousWindowLabel = `${formatShortLabel(priorMonths[0])} - ${formatShortLabel(priorMonths[2])}`;

  return {
    currentYearMonth,
    currentMonthLabel: formatFullLabel(currentYearMonth),
    previousWindowLabel,
    currentMonthTotalSpendCents,
    currentDailyAvgCents,
    currentDaysCounted,
    currentCalendarDays,
    isCurrentMonthPartial,
    previous3MonthTotalSpendCents,
    previous3MonthDailyAvgCents,
    priorMonthsWithDataCount,
    velocityDeltaCents,
    velocityDeltaPct,
    projectedCurrentMonthSpendCents,
    status,
    points,
  };
}
