import type { DebtItemInput } from './financeEngine';

export type DebtStrategyKind = 'snowball' | 'avalanche';

export interface DebtOverrideInput {
  balance?: number;
  apr?: number;
  minPayment?: number;
}

export interface DebtPayoffScenarioOptions {
  extraMonthlyPayment: number;
  lumpSumAmount?: number;
  lumpSumMonth?: number; // 1-based month index when lump sum is applied
  startDateIso?: string; // YYYY-MM-DD anchor for calendar debt-free dates
  excludedDebtIds?: string[];
  overrides?: Record<string, DebtOverrideInput>;
  maxMonths?: number;
}

export interface PerDebtPayoffSummary {
  id: string;
  name: string;
  startingBalance: number;
  apr: number;
  minPayment: number;
  payoffOrderIndex: number; // 1-based payoff sequence
  payoffMonth: number;
  payoffDateLabel: string;
  totalInterestPaid: number;
  totalPaid: number;
}

export interface MonthlyDebtScheduleRow {
  month: number;
  dateLabel: string;
  totalPayment: number;
  principalPaid: number;
  interestPaid: number;
  remainingBalance: number;
  cumulativeInterest: number;
  focusDebtName: string | null;
  rolloverBonus: number; // freed-up minimum payments rolled into target debt
  debtsRemaining: number;
  paidOffThisMonth: string[];
}

export interface DetailedDebtStrategyResult {
  strategy: DebtStrategyKind | 'minimum_only';
  monthsToPayoff: number;
  debtFreeDateLabel: string;
  totalInterestPaid: number;
  totalPaid: number;
  firstPayoffMonth: number | null;
  firstPayoffDebtName: string | null;
  payoffSequence: PerDebtPayoffSummary[];
  schedule: MonthlyDebtScheduleRow[];
}

export interface DetailedDebtComparisonResult {
  activeDebts: DebtItemInput[];
  totalPrincipal: number;
  totalMinPayment: number;
  weightedAvgApr: number;
  extraMonthlyPayment: number;
  lumpSumAmount: number;
  lumpSumMonth: number;
  minimumOnly: DetailedDebtStrategyResult;
  snowball: DetailedDebtStrategyResult;
  avalanche: DetailedDebtStrategyResult;
  interestSavedByAvalanche: number; // snowball.interest - avalanche.interest
  monthsSavedByAvalanche: number; // snowball.months - avalanche.months
  interestSavedVsMinimum: number; // minimumOnly.interest - avalanche.interest
  monthsSavedVsMinimum: number; // minimumOnly.months - avalanche.months
  snowballFirstWinAdvantageMonths: number; // avalanche.firstPayoffMonth - snowball.firstPayoffMonth
  recommendedStrategy: 'avalanche' | 'snowball' | 'tie';
  chartData: {
    month: number;
    label: string;
    dateLabel: string;
    minimumOnlyBalance: number;
    snowballBalance: number;
    avalancheBalance: number;
    minimumOnlyInterest: number;
    snowballInterest: number;
    avalancheInterest: number;
  }[];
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

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatMonthOffsetLabel(startDateIso: string, monthOffset: number): string {
  const [y, m] = (startDateIso || '2026-11-23').split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, Math.max(0, (m || 1) - 1) + monthOffset, 1));
  return `${SHORT_MONTHS[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

export function resolveScenarioDebts(
  debts: DebtItemInput[],
  options: Pick<DebtPayoffScenarioOptions, 'excludedDebtIds' | 'overrides'>
): DebtItemInput[] {
  const excluded = new Set(options.excludedDebtIds ?? []);
  const overrides = options.overrides ?? {};

  return debts
    .filter((d) => !excluded.has(d.id))
    .map((d) => {
      const ov = overrides[d.id];
      const balance =
        ov && typeof ov.balance === 'number' && Number.isFinite(ov.balance)
          ? Math.max(0, round2(ov.balance))
          : Math.max(0, round2(d.balance));
      const apr =
        ov && typeof ov.apr === 'number' && Number.isFinite(ov.apr)
          ? Math.max(0, Math.min(100, round2(ov.apr)))
          : Math.max(0, Math.min(100, round2(d.apr)));
      const minPayment =
        ov && typeof ov.minPayment === 'number' && Number.isFinite(ov.minPayment)
          ? Math.max(1, round2(ov.minPayment))
          : Math.max(1, round2(d.minPayment));
      return { ...d, balance, apr, minPayment };
    })
    .filter((d) => d.balance > 0);
}

interface WorkingDebt {
  id: string;
  name: string;
  startingBalance: number;
  balance: number;
  apr: number;
  minPayment: number;
  interestPaid: number;
  totalPaid: number;
  paidOffMonth: number | null;
}

export function simulateDetailedDebtStrategy(
  debts: DebtItemInput[],
  strategy: DebtStrategyKind | 'minimum_only',
  options: DebtPayoffScenarioOptions
): DetailedDebtStrategyResult {
  const startDateIso = options.startDateIso ?? '2026-11-23';
  const maxMonths = options.maxMonths ?? 360;
  const extraMonthly =
    strategy === 'minimum_only' ? 0 : Math.max(0, round2(options.extraMonthlyPayment));
  const lumpSumAmount =
    strategy === 'minimum_only' ? 0 : Math.max(0, round2(options.lumpSumAmount ?? 0));
  const lumpSumMonth = Math.max(1, Math.round(options.lumpSumMonth ?? 1));

  const items: WorkingDebt[] = debts
    .filter((d) => d.balance > 0)
    .map((d) => ({
      id: d.id,
      name: d.name,
      startingBalance: round2(d.balance),
      balance: round2(d.balance),
      apr: Math.max(0, d.apr),
      minPayment: Math.max(1, round2(d.minPayment)),
      interestPaid: 0,
      totalPaid: 0,
      paidOffMonth: null,
    }));

  if (items.length === 0) {
    return {
      strategy,
      monthsToPayoff: 0,
      debtFreeDateLabel: 'Debt-Free Now',
      totalInterestPaid: 0,
      totalPaid: 0,
      firstPayoffMonth: null,
      firstPayoffDebtName: null,
      payoffSequence: [],
      schedule: [],
    };
  }

  const totalInitialMinimums = items.reduce((s, d) => s + d.minPayment, 0);
  const schedule: MonthlyDebtScheduleRow[] = [];
  const payoffOrder: WorkingDebt[] = [];

  let cumulativeInterest = 0;
  let totalPaid = 0;
  let month = 0;

  while (items.some((d) => d.balance > 0.005) && month < maxMonths) {
    month++;
    let monthInterest = 0;
    let monthPrincipal = 0;
    let monthPayment = 0;
    const paidOffThisMonth: string[] = [];

    // 1. Accrue monthly interest on all active balances
    for (const d of items) {
      if (d.balance <= 0.005) continue;
      const interest = d.balance * (d.apr / 100 / 12);
      d.balance += interest;
      d.interestPaid += interest;
      monthInterest += interest;
    }

    // 2. Determine priority order for surplus allocation
    const activeBefore = items.filter((d) => d.balance > 0.005);
    const prioritized = [...activeBefore].sort((a, b) => {
      if (strategy === 'snowball') {
        return a.balance - b.balance || b.apr - a.apr;
      }
      return b.apr - a.apr || a.balance - b.balance;
    });
    const focusDebtName = prioritized[0]?.name ?? null;

    // Calculate freed-up rollover pool from previously eliminated accounts
    const activeMinimumSum = activeBefore.reduce((s, d) => s + d.minPayment, 0);
    const rolloverBonus =
      strategy === 'minimum_only'
        ? 0
        : Math.max(0, round2(totalInitialMinimums - activeMinimumSum));

    // 3. Pay minimums on each active debt
    let unusedMinSurplus = 0;
    for (const d of activeBefore) {
      const payment = Math.min(d.balance, d.minPayment);
      const excessFromMin = Math.max(0, d.minPayment - payment);
      if (strategy !== 'minimum_only') {
        unusedMinSurplus += excessFromMin;
      }
      d.balance = Math.max(0, d.balance - payment);
      d.totalPaid += payment;
      monthPayment += payment;
      if (d.balance <= 0.005 && d.paidOffMonth === null) {
        d.balance = 0;
        d.paidOffMonth = month;
        payoffOrder.push(d);
        paidOffThisMonth.push(d.name);
      }
    }

    // 4. Cascade extra monthly payment + rollover freed minimums + optional lump sum
    let surplusPool =
      strategy === 'minimum_only'
        ? 0
        : extraMonthly + rolloverBonus + unusedMinSurplus + (month === lumpSumMonth ? lumpSumAmount : 0);

    if (surplusPool > 0.005) {
      const remainingTargets = items
        .filter((d) => d.balance > 0.005)
        .sort((a, b) => {
          if (strategy === 'snowball') {
            return a.balance - b.balance || b.apr - a.apr;
          }
          return b.apr - a.apr || a.balance - b.balance;
        });

      for (const target of remainingTargets) {
        if (surplusPool <= 0.005) break;
        const extraPay = Math.min(target.balance, surplusPool);
        target.balance = Math.max(0, target.balance - extraPay);
        target.totalPaid += extraPay;
        monthPayment += extraPay;
        surplusPool -= extraPay;

        if (target.balance <= 0.005 && target.paidOffMonth === null) {
          target.balance = 0;
          target.paidOffMonth = month;
          payoffOrder.push(target);
          paidOffThisMonth.push(target.name);
        }
      }
    }

    cumulativeInterest += monthInterest;
    totalPaid += monthPayment;
    monthPrincipal = Math.max(0, monthPayment - monthInterest);

    const remainingBalance = round2(items.reduce((s, d) => s + d.balance, 0));
    const debtsRemaining = items.filter((d) => d.balance > 0.005).length;

    schedule.push({
      month,
      dateLabel: formatMonthOffsetLabel(startDateIso, month),
      totalPayment: round2(monthPayment),
      principalPaid: round2(monthPrincipal),
      interestPaid: round2(monthInterest),
      remainingBalance,
      cumulativeInterest: round2(cumulativeInterest),
      focusDebtName,
      rolloverBonus: round2(rolloverBonus),
      debtsRemaining,
      paidOffThisMonth,
    });
  }

  // Include any debts still carrying a balance at maxMonths
  for (const d of items) {
    if (d.paidOffMonth === null) {
      d.paidOffMonth = month;
      payoffOrder.push(d);
    }
  }

  const payoffSequence: PerDebtPayoffSummary[] = payoffOrder.map((d, idx) => ({
    id: d.id,
    name: d.name,
    startingBalance: d.startingBalance,
    apr: d.apr,
    minPayment: d.minPayment,
    payoffOrderIndex: idx + 1,
    payoffMonth: d.paidOffMonth ?? month,
    payoffDateLabel: formatMonthOffsetLabel(startDateIso, d.paidOffMonth ?? month),
    totalInterestPaid: round2(d.interestPaid),
    totalPaid: round2(d.totalPaid),
  }));

  const firstPaid = payoffSequence[0] ?? null;

  return {
    strategy,
    monthsToPayoff: month,
    debtFreeDateLabel: formatMonthOffsetLabel(startDateIso, month),
    totalInterestPaid: round2(cumulativeInterest),
    totalPaid: round2(totalPaid),
    firstPayoffMonth: firstPaid ? firstPaid.payoffMonth : null,
    firstPayoffDebtName: firstPaid ? firstPaid.name : null,
    payoffSequence,
    schedule,
  };
}

export function compareDetailedDebtStrategies(
  allDebts: DebtItemInput[],
  options: DebtPayoffScenarioOptions
): DetailedDebtComparisonResult {
  const startDateIso = options.startDateIso ?? '2026-11-23';
  const activeDebts = resolveScenarioDebts(allDebts, options);

  const totalPrincipal = round2(activeDebts.reduce((s, d) => s + d.balance, 0));
  const totalMinPayment = round2(activeDebts.reduce((s, d) => s + d.minPayment, 0));
  const weightedAvgApr =
    totalPrincipal > 0
      ? round2(
          activeDebts.reduce((s, d) => s + d.balance * d.apr, 0) / totalPrincipal
        )
      : 0;

  const minimumOnly = simulateDetailedDebtStrategy(activeDebts, 'minimum_only', options);
  const snowball = simulateDetailedDebtStrategy(activeDebts, 'snowball', options);
  const avalanche = simulateDetailedDebtStrategy(activeDebts, 'avalanche', options);

  const interestSavedByAvalanche = round2(
    snowball.totalInterestPaid - avalanche.totalInterestPaid
  );
  const monthsSavedByAvalanche = snowball.monthsToPayoff - avalanche.monthsToPayoff;
  const interestSavedVsMinimum = Math.max(
    0,
    round2(minimumOnly.totalInterestPaid - avalanche.totalInterestPaid)
  );
  const monthsSavedVsMinimum = Math.max(
    0,
    minimumOnly.monthsToPayoff - avalanche.monthsToPayoff
  );
  const snowballFirstWinAdvantageMonths =
    avalanche.firstPayoffMonth !== null && snowball.firstPayoffMonth !== null
      ? avalanche.firstPayoffMonth - snowball.firstPayoffMonth
      : 0;

  const recommendedStrategy: 'avalanche' | 'snowball' | 'tie' =
    interestSavedByAvalanche > 1
      ? 'avalanche'
      : interestSavedByAvalanche < -1
      ? 'snowball'
      : 'tie';

  const maxChartMonths = Math.max(
    minimumOnly.monthsToPayoff,
    snowball.monthsToPayoff,
    avalanche.monthsToPayoff
  );
  const step = maxChartMonths > 48 ? 3 : maxChartMonths > 24 ? 2 : 1;

  const chartData: DetailedDebtComparisonResult['chartData'] = [
    {
      month: 0,
      label: 'Now',
      dateLabel: formatMonthOffsetLabel(startDateIso, 0),
      minimumOnlyBalance: totalPrincipal,
      snowballBalance: totalPrincipal,
      avalancheBalance: totalPrincipal,
      minimumOnlyInterest: 0,
      snowballInterest: 0,
      avalancheInterest: 0,
    },
  ];

  const minFinalInt = minimumOnly.totalInterestPaid;
  const sbFinalInt = snowball.totalInterestPaid;
  const avFinalInt = avalanche.totalInterestPaid;

  for (let m = 1; m <= maxChartMonths; m++) {
    const isKeyPoint =
      m === maxChartMonths ||
      m === snowball.monthsToPayoff ||
      m === avalanche.monthsToPayoff ||
      m % step === 0;
    if (!isKeyPoint) continue;

    const minRow = minimumOnly.schedule[m - 1];
    const sbRow = snowball.schedule[m - 1];
    const avRow = avalanche.schedule[m - 1];

    chartData.push({
      month: m,
      label: `M${m}`,
      dateLabel: formatMonthOffsetLabel(startDateIso, m),
      minimumOnlyBalance: minRow ? minRow.remainingBalance : 0,
      snowballBalance: sbRow ? sbRow.remainingBalance : 0,
      avalancheBalance: avRow ? avRow.remainingBalance : 0,
      minimumOnlyInterest: minRow ? minRow.cumulativeInterest : minFinalInt,
      snowballInterest: sbRow ? sbRow.cumulativeInterest : sbFinalInt,
      avalancheInterest: avRow ? avRow.cumulativeInterest : avFinalInt,
    });
  }

  return {
    activeDebts,
    totalPrincipal,
    totalMinPayment,
    weightedAvgApr,
    extraMonthlyPayment: Math.max(0, round2(options.extraMonthlyPayment)),
    lumpSumAmount: Math.max(0, round2(options.lumpSumAmount ?? 0)),
    lumpSumMonth: Math.max(1, Math.round(options.lumpSumMonth ?? 1)),
    minimumOnly,
    snowball,
    avalanche,
    interestSavedByAvalanche,
    monthsSavedByAvalanche,
    interestSavedVsMinimum,
    monthsSavedVsMinimum,
    snowballFirstWinAdvantageMonths,
    recommendedStrategy,
    chartData,
  };
}
