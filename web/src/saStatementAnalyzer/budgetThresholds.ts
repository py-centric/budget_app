// SPDX-License-Identifier: AGPL-3.0-only
// Harvested from PyCentric ZarVault into Budget App (offline SA bank statement analyzer).
import {
  absCents,
  centsToDecimalString,
  formatZarFromCents,
  maxCents,
  percentOfCents,
} from './money.ts';
import type {MerchantCategory, Transaction} from './types.ts';

export const SPENDABLE_MERCHANT_CATEGORIES: MerchantCategory[] = [
  'Groceries & Household',
  'Subscriptions & Media',
  'Bank Fees',
  'Healthcare & Insurance',
  'Utilities & Telecoms',
  'Transport & Travel',
  'Dining & Lifestyle',
  'Shopping & Retail',
  'Taxes & Municipal',
  'Interest & Finance',
  'Other',
];

export interface BudgetThresholdRule {
  id: string;
  category: MerchantCategory;
  monthlyLimitCents: bigint;
  enabled: boolean;
  notificationsEnabled: boolean;
  updatedAt: string;
}

export type BudgetThresholdStatus =
  | 'exceeded'
  | 'approaching'
  | 'within-limit'
  | 'paused';

export interface BudgetThresholdEvaluation {
  rule: BudgetThresholdRule;
  targetMonth: string; // YYYY-MM
  targetMonthLabel: string;
  cumulativeSpendCents: bigint;
  txCount: number;
  utilizationPct: number;
  remainingCents: bigint;
  overageCents: bigint;
  isExceeded: boolean;
  isApproaching: boolean;
  status: BudgetThresholdStatus;
  triggerKey: string;
}

export interface BudgetNotificationPayload {
  ruleId: string;
  category: MerchantCategory;
  title: string;
  body: string;
  tag: string;
  triggerKey: string;
}

export interface BudgetThresholdSummary {
  targetMonth: string;
  targetMonthLabel: string;
  availableMonths: {month: string; label: string}[];
  evaluations: BudgetThresholdEvaluation[];
  exceededCount: number;
  approachingCount: number;
  totalConfiguredLimitCents: bigint;
  totalTrackedSpendCents: bigint;
}

export const DEFAULT_BUDGET_THRESHOLD_RULES: BudgetThresholdRule[] = [
  {
    id: 'bth-subscriptions',
    category: 'Subscriptions & Media',
    monthlyLimitCents: 420_000n,
    enabled: true,
    notificationsEnabled: true,
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'bth-bank-fees',
    category: 'Bank Fees',
    monthlyLimitCents: 150_000n,
    enabled: true,
    notificationsEnabled: true,
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'bth-groceries',
    category: 'Groceries & Household',
    monthlyLimitCents: 500_000n,
    enabled: true,
    notificationsEnabled: true,
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
  {
    id: 'bth-utilities',
    category: 'Utilities & Telecoms',
    monthlyLimitCents: 450_000n,
    enabled: true,
    notificationsEnabled: true,
    updatedAt: '2026-11-01T08:00:00.000Z',
  },
];

const MONTH_NAMES_SHORT = [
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

export function formatThresholdMonthLabel(yyyyMm: string): string {
  const [yStr, mStr] = yyyyMm.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) {
    return yyyyMm;
  }
  return `${MONTH_NAMES_SHORT[m - 1]} ${y}`;
}

/**
 * Returns unique YYYY-MM spending months present in scoped transactions sorted newest first.
 */
export function listAvailableSpendingMonths(
  transactions: readonly Transaction[],
): {month: string; label: string}[] {
  const months = new Set<string>();
  for (const tx of transactions) {
    if (
      tx.amountCents < 0n &&
      !tx.correlatedTransferId &&
      tx.category !== 'Inter-Account Transfer' &&
      tx.category !== 'Income & Dividends' &&
      /^\d{4}-\d{2}/.test(tx.date)
    ) {
      months.add(tx.date.slice(0, 7));
    }
  }
  return Array.from(months)
    .sort((a, b) => b.localeCompare(a))
    .map((month) => ({month, label: formatThresholdMonthLabel(month)}));
}

export function resolveTargetSpendingMonth(
  transactions: readonly Transaction[],
  preferredMonth?: string,
): string {
  const available = listAvailableSpendingMonths(transactions);
  if (
    preferredMonth &&
    available.some((item) => item.month === preferredMonth)
  ) {
    return preferredMonth;
  }
  if (available.length > 0) {
    return available[0].month;
  }
  return new Date().toISOString().slice(0, 7);
}

/**
 * Computes cumulative spending per merchant category for a given YYYY-MM month,
 * excluding correlated inter-account transfers and income entries.
 */
export function computeCategoryCumulativeMonthlySpend(
  transactions: readonly Transaction[],
  targetMonth: string,
): Map<MerchantCategory, {spendCents: bigint; txCount: number}> {
  const totals = new Map<
    MerchantCategory,
    {spendCents: bigint; txCount: number}
  >();

  for (const tx of transactions) {
    if (!tx.date.startsWith(targetMonth)) continue;
    if (
      tx.amountCents >= 0n ||
      tx.correlatedTransferId ||
      tx.category === 'Inter-Account Transfer' ||
      tx.category === 'Income & Dividends'
    ) {
      continue;
    }

    const prev = totals.get(tx.category) ?? {spendCents: 0n, txCount: 0};
    totals.set(tx.category, {
      spendCents: prev.spendCents + absCents(tx.amountCents),
      txCount: prev.txCount + 1,
    });
  }

  return totals;
}

export function evaluateBudgetThresholds(
  rules: readonly BudgetThresholdRule[],
  transactions: readonly Transaction[],
  preferredMonth?: string,
): BudgetThresholdSummary {
  const availableMonths = listAvailableSpendingMonths(transactions);
  const targetMonth = resolveTargetSpendingMonth(transactions, preferredMonth);
  const targetMonthLabel = formatThresholdMonthLabel(targetMonth);
  const spendMap = computeCategoryCumulativeMonthlySpend(
    transactions,
    targetMonth,
  );

  const evaluations: BudgetThresholdEvaluation[] = rules.map((rule) => {
    const bucket = spendMap.get(rule.category) ?? {spendCents: 0n, txCount: 0};
    const safeLimitCents = maxCents(100n, rule.monthlyLimitCents);
    const utilizationPct = Number(
      percentOfCents(bucket.spendCents, safeLimitCents).toFixed(1),
    );
    const remainingCents = maxCents(0n, safeLimitCents - bucket.spendCents);
    const overageCents = maxCents(0n, bucket.spendCents - safeLimitCents);
    const isExceeded = rule.enabled && bucket.spendCents > safeLimitCents;
    const isApproaching =
      rule.enabled && !isExceeded && utilizationPct >= 85;
    const status: BudgetThresholdStatus = !rule.enabled
      ? 'paused'
      : isExceeded
        ? 'exceeded'
        : isApproaching
          ? 'approaching'
          : 'within-limit';

    return {
      rule,
      targetMonth,
      targetMonthLabel,
      cumulativeSpendCents: bucket.spendCents,
      txCount: bucket.txCount,
      utilizationPct,
      remainingCents,
      overageCents,
      isExceeded,
      isApproaching,
      status,
      triggerKey: `${rule.id}::${targetMonth}::${centsToDecimalString(safeLimitCents)}::${centsToDecimalString(bucket.spendCents)}`,
    };
  });

  const statusRank: Record<BudgetThresholdStatus, number> = {
    exceeded: 0,
    approaching: 1,
    'within-limit': 2,
    paused: 3,
  };
  evaluations.sort((a, b) => {
    if (statusRank[a.status] !== statusRank[b.status]) {
      return statusRank[a.status] - statusRank[b.status];
    }
    return b.utilizationPct - a.utilizationPct;
  });

  const exceededCount = evaluations.filter((e) => e.isExceeded).length;
  const approachingCount = evaluations.filter((e) => e.isApproaching).length;
  const totalConfiguredLimitCents = rules
    .filter((r) => r.enabled)
    .reduce((s, r) => s + r.monthlyLimitCents, 0n);
  const totalTrackedSpendCents = evaluations
    .filter((e) => e.rule.enabled)
    .reduce((s, e) => s + e.cumulativeSpendCents, 0n);

  return {
    targetMonth,
    targetMonthLabel,
    availableMonths,
    evaluations,
    exceededCount,
    approachingCount,
    totalConfiguredLimitCents,
    totalTrackedSpendCents,
  };
}

export function buildBudgetThresholdNotification(
  evaluation: BudgetThresholdEvaluation,
): BudgetNotificationPayload {
  return {
    ruleId: evaluation.rule.id,
    category: evaluation.rule.category,
    title: `Budget Threshold Exceeded: ${evaluation.rule.category}`,
    body: `${evaluation.targetMonthLabel} cumulative spend reached ${formatZarFromCents(evaluation.cumulativeSpendCents)} against your ${formatZarFromCents(evaluation.rule.monthlyLimitCents)} monthly limit (+${formatZarFromCents(evaluation.overageCents)} over).`,
    tag: `zarvault-budget-${evaluation.rule.id}-${evaluation.targetMonth}`,
    triggerKey: evaluation.triggerKey,
  };
}

export function collectPendingBrowserNotifications(
  evaluations: readonly BudgetThresholdEvaluation[],
  alreadyNotifiedKeys: ReadonlySet<string>,
): BudgetNotificationPayload[] {
  const pending: BudgetNotificationPayload[] = [];
  for (const ev of evaluations) {
    if (
      ev.rule.enabled &&
      ev.rule.notificationsEnabled &&
      ev.isExceeded &&
      !alreadyNotifiedKeys.has(ev.triggerKey)
    ) {
      pending.push(buildBudgetThresholdNotification(ev));
    }
  }
  return pending;
}

export function upsertBudgetThresholdRule(
  rules: readonly BudgetThresholdRule[],
  category: MerchantCategory,
  monthlyLimitCents: bigint,
  notificationsEnabled = true,
): BudgetThresholdRule[] {
  if (monthlyLimitCents <= 0n) {
    throw new Error('Monthly limit must be a positive ZAR amount.');
  }
  const nowIso = new Date().toISOString();
  const existingIdx = rules.findIndex((r) => r.category === category);

  if (existingIdx >= 0) {
    return rules.map((r, idx) =>
      idx === existingIdx
        ? {
            ...r,
            monthlyLimitCents,
            enabled: true,
            notificationsEnabled,
            updatedAt: nowIso,
          }
        : r,
    );
  }

  const slug = category.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return [
    ...rules,
    {
      id: `bth-${slug}-${Date.now().toString(36)}`,
      category,
      monthlyLimitCents,
      enabled: true,
      notificationsEnabled,
      updatedAt: nowIso,
    },
  ];
}
