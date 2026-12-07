import {
  calculateAccountBalance,
  convertCurrency,
  expandRecurringRules,
} from './financeEngine';
import type { BudgetDatabase } from './types';

export type ForecastScenario = 'conservative' | 'baseline' | 'growth';

export interface CashFlowForecastPoint {
  monthKey: string; // YYYY-MM
  label: string;
  isForecast: boolean;
  income: number;
  expense: number;
  net: number;
  projectedBalance: number;
  lowBalance: number;
  highBalance: number;
  recurringIncome: number;
  discretionaryIncome: number;
  recurringExpense: number;
  discretionaryExpense: number;
  scheduledPotentialNet: number;
  txCount: number;
}

export interface CashFlowForecastResult {
  currency: string;
  scenario: ForecastScenario;
  horizonMonths: number;
  startingLiquidBalance: number;
  historicalPoints: CashFlowForecastPoint[];
  forecastPoints: CashFlowForecastPoint[];
  points: CashFlowForecastPoint[];
  summary: {
    historicalMonthsCount: number;
    avgHistoricalIncome: number;
    avgHistoricalExpense: number;
    avgHistoricalNet: number;
    totalProjectedIncome: number;
    totalProjectedExpense: number;
    totalProjectedNet: number;
    endingProjectedBalance: number;
    lowestProjectedBalance: number;
    lowestMonthLabel: string;
    deficitMonthsCount: number;
    incomeSlopePerMonth: number;
    expenseSlopePerMonth: number;
  };
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const m = Number(mStr) || 1;
  return `${MONTH_NAMES[Math.max(0, Math.min(11, m - 1))]} ${yStr.slice(2)}`;
}

function addMonthsToKey(yearMonth: string, offset: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + offset, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function computeLinearSlope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-9) return 0;
  return (n * sumXY - sumX * sumY) / denom;
}

function computeStdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

/**
 * Builds a deterministic 6-month (configurable horizon) cash flow forecast from historical
 * ledger data, active recurring rules, and scheduled potential transactions.
 */
export function buildHistoricalCashFlowForecast(params: {
  db: BudgetDatabase;
  targetCurrency?: string;
  horizonMonths?: number;
  scenario?: ForecastScenario;
  incomeAdjustmentPct?: number;
  expenseAdjustmentPct?: number;
  fxRatesToUsd?: Record<string, number>;
}): CashFlowForecastResult {
  const { db } = params;
  const horizonMonths = Math.max(1, Math.min(12, Math.round(params.horizonMonths ?? 6)));
  const scenario: ForecastScenario = params.scenario ?? 'baseline';

  const activeBudget = db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];
  const currency = params.targetCurrency ?? activeBudget?.currency ?? 'USD';

  const scenarioDefaults: Record<ForecastScenario, { incPct: number; expPct: number }> = {
    conservative: { incPct: -8, expPct: 6 },
    baseline: { incPct: 0, expPct: 0 },
    growth: { incPct: 8, expPct: -3 },
  };
  const incAdjPct = params.incomeAdjustmentPct ?? scenarioDefaults[scenario].incPct;
  const expAdjPct = params.expenseAdjustmentPct ?? scenarioDefaults[scenario].expPct;

  const budgetById = new Map(db.budgets.map((b) => [b.id, b]));
  const accountById = new Map(db.accounts.map((a) => [a.id, a]));

  // Starting total liquid balance across accounts converted to target currency
  const startingLiquidBalance = round2(
    db.accounts.reduce((sum, acc) => {
      const accBal = calculateAccountBalance(acc, db.transactions, db.transfers);
      return sum + convertCurrency(accBal, acc.currency || currency, currency, params.fxRatesToUsd);
    }, 0)
  );

  // Group historical actual transactions by YYYY-MM
  const monthlyBuckets = new Map<
    string,
    { income: number; expense: number; txCount: number }
  >();

  for (const budget of db.budgets) {
    const key = `${budget.year}-${String(budget.month).padStart(2, '0')}`;
    if (!monthlyBuckets.has(key)) {
      monthlyBuckets.set(key, { income: 0, expense: 0, txCount: 0 });
    }
  }

  for (const tx of db.transactions) {
    if (tx.status !== 'actual') continue;
    const budget = budgetById.get(tx.budgetId);
    const txMonthKey = budget
      ? `${budget.year}-${String(budget.month).padStart(2, '0')}`
      : tx.date.slice(0, 7);
    const srcCurrency = budget?.currency ?? accountById.get(tx.accountId)?.currency ?? currency;
    const convertedAmt = convertCurrency(tx.amount, srcCurrency, currency, params.fxRatesToUsd);

    const bucket = monthlyBuckets.get(txMonthKey) ?? { income: 0, expense: 0, txCount: 0 };
    if (tx.type === 'income') bucket.income = round2(bucket.income + convertedAmt);
    else bucket.expense = round2(bucket.expense + convertedAmt);
    bucket.txCount += 1;
    monthlyBuckets.set(txMonthKey, bucket);
  }

  const sortedHistKeys = Array.from(monthlyBuckets.keys()).sort();

  // Compute historical cumulative balance trajectory walking backwards from startingLiquidBalance
  const histRaw = sortedHistKeys.map((key) => {
    const b = monthlyBuckets.get(key)!;
    const net = round2(b.income - b.expense);
    return { monthKey: key, income: b.income, expense: b.expense, net, txCount: b.txCount };
  });

  const historicalBalances = new Array<number>(histRaw.length);
  let cursorBal = startingLiquidBalance;
  for (let i = histRaw.length - 1; i >= 0; i--) {
    historicalBalances[i] = round2(cursorBal);
    cursorBal = round2(cursorBal - histRaw[i].net);
  }

  const historicalPoints: CashFlowForecastPoint[] = histRaw.map((row, idx) => ({
    monthKey: row.monthKey,
    label: formatMonthLabel(row.monthKey),
    isForecast: false,
    income: row.income,
    expense: row.expense,
    net: row.net,
    projectedBalance: historicalBalances[idx],
    lowBalance: historicalBalances[idx],
    highBalance: historicalBalances[idx],
    recurringIncome: 0,
    discretionaryIncome: row.income,
    recurringExpense: 0,
    discretionaryExpense: row.expense,
    scheduledPotentialNet: 0,
    txCount: row.txCount,
  }));

  // Derive historical averages & damped trend slopes (only using populated months when available)
  const populatedHist = histRaw.filter((r) => r.txCount > 0);
  const analysisRows = populatedHist.length > 0 ? populatedHist : histRaw;

  // Recency-weighted mean gives higher weight to recent months (1, 2, 3...)
  let weightSum = 0;
  let weightedInc = 0;
  let weightedExp = 0;
  analysisRows.forEach((r, idx) => {
    const w = idx + 1;
    weightSum += w;
    weightedInc += r.income * w;
    weightedExp += r.expense * w;
  });

  const avgHistoricalIncome =
    weightSum > 0 ? round2(weightedInc / weightSum) : 0;
  const avgHistoricalExpense =
    weightSum > 0 ? round2(weightedExp / weightSum) : 0;
  const avgHistoricalNet = round2(avgHistoricalIncome - avgHistoricalExpense);

  // Dampen linear regression slope by 0.35 so short histories don't explode exponentially
  const rawIncSlope = computeLinearSlope(analysisRows.map((r) => r.income));
  const rawExpSlope = computeLinearSlope(analysisRows.map((r) => r.expense));
  const maxIncDrift = Math.max(250, avgHistoricalIncome * 0.12);
  const maxExpDrift = Math.max(250, avgHistoricalExpense * 0.12);
  const incomeSlopePerMonth = round2(
    Math.max(-maxIncDrift, Math.min(maxIncDrift, rawIncSlope * 0.35))
  );
  const expenseSlopePerMonth = round2(
    Math.max(-maxExpDrift, Math.min(maxExpDrift, rawExpSlope * 0.35))
  );

  // Monthly volatility for confidence ribbon
  const netSeries = analysisRows.map((r) => r.net);
  const netStdDev = computeStdDev(netSeries);
  const monthlyUncertainty =
    netStdDev > 50
      ? netStdDev
      : Math.max(150, (avgHistoricalIncome + avgHistoricalExpense) * 0.06);

  // Determine forecast start month: month immediately after latest historical/active budget month
  const latestHistKey =
    sortedHistKeys.length > 0
      ? sortedHistKeys[sortedHistKeys.length - 1]
      : activeBudget
      ? `${activeBudget.year}-${String(activeBudget.month).padStart(2, '0')}`
      : '2026-11';

  const forecastStartKey = addMonthsToKey(latestHistKey, 1);
  const forecastEndKey = addMonthsToKey(forecastStartKey, horizonMonths - 1);
  const rangeStart = `${forecastStartKey}-01`;
  const [endY, endM] = forecastEndKey.split('-').map(Number);
  const rangeEnd = new Date(Date.UTC(endY, endM, 0)).toISOString().slice(0, 10);

  const recurringOccurrences = expandRecurringRules(
    db.recurringRules,
    db.recurringOverrides,
    rangeStart,
    rangeEnd
  );

  // Estimate average recurring contribution across active rules to avoid double-counting historical baseline
  const ruleAccountMap = new Map(db.accounts.map((a) => [a.id, a]));
  let avgRecurringInc = 0;
  let avgRecurringExp = 0;
  for (let m = 0; m < horizonMonths; m++) {
    const mk = addMonthsToKey(forecastStartKey, m);
    for (const occ of recurringOccurrences) {
      if (!occ.date.startsWith(mk)) continue;
      const rule = db.recurringRules.find((r) => r.id === occ.ruleId);
      const srcCur = rule ? ruleAccountMap.get(rule.accountId)?.currency ?? currency : currency;
      const amt = convertCurrency(occ.amount, srcCur, currency, params.fxRatesToUsd);
      if (occ.type === 'income') avgRecurringInc += amt;
      else avgRecurringExp += amt;
    }
  }
  avgRecurringInc /= horizonMonths;
  avgRecurringExp /= horizonMonths;

  // Non-recurring historical baseline (e.g., client retainers, groceries, utilities not in recurringRules)
  const baseDiscretionaryInc = Math.max(0, avgHistoricalIncome - avgRecurringInc);
  const baseDiscretionaryExp = Math.max(0, avgHistoricalExpense - avgRecurringExp);

  const potentialTxs = db.transactions.filter((t) => t.status === 'potential');
  const forecastPoints: CashFlowForecastPoint[] = [];
  let runningBalance = startingLiquidBalance;

  for (let i = 0; i < horizonMonths; i++) {
    const mk = addMonthsToKey(forecastStartKey, i);
    const step = i + 1;

    let recInc = 0;
    let recExp = 0;
    for (const occ of recurringOccurrences) {
      if (!occ.date.startsWith(mk)) continue;
      const rule = db.recurringRules.find((r) => r.id === occ.ruleId);
      const srcCur = rule ? ruleAccountMap.get(rule.accountId)?.currency ?? currency : currency;
      const amt = convertCurrency(occ.amount, srcCur, currency, params.fxRatesToUsd);
      if (occ.type === 'income') recInc += amt;
      else recExp += amt;
    }

    let potInc = 0;
    let potExp = 0;
    for (const tx of potentialTxs) {
      if (!tx.date.startsWith(mk)) continue;
      const srcCur =
        budgetById.get(tx.budgetId)?.currency ?? accountById.get(tx.accountId)?.currency ?? currency;
      const amt = convertCurrency(tx.amount, srcCur, currency, params.fxRatesToUsd);
      if (tx.type === 'income') potInc += amt;
      else potExp += amt;
    }

    // Trend-adjusted discretionary component + user/scenario delta
    const trendedDiscInc = Math.max(0, baseDiscretionaryInc + incomeSlopePerMonth * step);
    const trendedDiscExp = Math.max(0, baseDiscretionaryExp + expenseSlopePerMonth * step);

    const incMultiplier = Math.max(0.1, 1 + incAdjPct / 100);
    const expMultiplier = Math.max(0.1, 1 + expAdjPct / 100);

    const discretionaryIncome = round2(trendedDiscInc * incMultiplier);
    const discretionaryExpense = round2(trendedDiscExp * expMultiplier);

    const expectedIncome = round2(recInc + discretionaryIncome + potInc);
    const expectedExpense = round2(recExp + discretionaryExpense + potExp);
    const net = round2(expectedIncome - expectedExpense);

    runningBalance = round2(runningBalance + net);
    // Random-walk uncertainty grows with sqrt(step)
    const bandSpread = round2(monthlyUncertainty * Math.sqrt(step) * 0.85);

    forecastPoints.push({
      monthKey: mk,
      label: formatMonthLabel(mk),
      isForecast: true,
      income: expectedIncome,
      expense: expectedExpense,
      net,
      projectedBalance: runningBalance,
      lowBalance: round2(runningBalance - bandSpread),
      highBalance: round2(runningBalance + bandSpread),
      recurringIncome: round2(recInc),
      discretionaryIncome,
      recurringExpense: round2(recExp),
      discretionaryExpense,
      scheduledPotentialNet: round2(potInc - potExp),
      txCount: 0,
    });
  }

  const totalProjectedIncome = round2(forecastPoints.reduce((s, p) => s + p.income, 0));
  const totalProjectedExpense = round2(forecastPoints.reduce((s, p) => s + p.expense, 0));
  const totalProjectedNet = round2(totalProjectedIncome - totalProjectedExpense);
  const endingProjectedBalance =
    forecastPoints.length > 0
      ? forecastPoints[forecastPoints.length - 1].projectedBalance
      : startingLiquidBalance;

  let lowestProjectedBalance = startingLiquidBalance;
  let lowestMonthLabel = forecastPoints[0]?.label ?? 'Current';
  if (forecastPoints.length > 0) {
    lowestProjectedBalance = forecastPoints[0].projectedBalance;
    lowestMonthLabel = forecastPoints[0].label;
    for (const fp of forecastPoints) {
      if (fp.projectedBalance < lowestProjectedBalance) {
        lowestProjectedBalance = fp.projectedBalance;
        lowestMonthLabel = fp.label;
      }
    }
  }

  const deficitMonthsCount = forecastPoints.filter((p) => p.net < 0).length;

  return {
    currency,
    scenario,
    horizonMonths,
    startingLiquidBalance,
    historicalPoints,
    forecastPoints,
    points: [...historicalPoints, ...forecastPoints],
    summary: {
      historicalMonthsCount: analysisRows.length,
      avgHistoricalIncome,
      avgHistoricalExpense,
      avgHistoricalNet,
      totalProjectedIncome,
      totalProjectedExpense,
      totalProjectedNet,
      endingProjectedBalance,
      lowestProjectedBalance,
      lowestMonthLabel,
      deficitMonthsCount,
      incomeSlopePerMonth,
      expenseSlopePerMonth,
    },
  };
}
