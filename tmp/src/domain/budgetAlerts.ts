import type {
  BudgetAlertPreferences,
  Category,
  CategoryLimit,
} from './types';
import { convertCurrency, formatMoney } from './financeEngine';

export type BudgetAlertSeverity = 'nominal' | 'threshold_warning' | 'over_budget';

export interface EvaluatedBudgetCategoryAlert {
  alertKey: string;
  limitId: string;
  budgetId: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  limitAmount: number;
  spentAmount: number;
  remainingAmount: number;
  overageAmount: number;
  displayLimitAmount: number;
  displaySpentAmount: number;
  displayRemainingAmount: number;
  displayOverageAmount: number;
  displayCurrency: string;
  thresholdPct: number;
  thresholdTriggerAmount: number;
  utilizationPct: number;
  exceededThresholdByPct: number;
  severity: BudgetAlertSeverity;
  triggered: boolean;
  acknowledged: boolean;
  headline: string;
  detail: string;
}

export interface BudgetAlertEvaluationReport {
  enabled: boolean;
  defaultThresholdPct: number;
  items: EvaluatedBudgetCategoryAlert[];
  triggeredAlerts: EvaluatedBudgetCategoryAlert[];
  visibleAlerts: EvaluatedBudgetCategoryAlert[];
  unpushedAlerts: EvaluatedBudgetCategoryAlert[];
  overBudgetCount: number;
  thresholdWarningCount: number;
}

export interface PushNotificationPayload {
  alertKey: string;
  title: string;
  body: string;
  tag: string;
  severity: Exclude<BudgetAlertSeverity, 'nominal'>;
  categoryId: string;
  categoryName: string;
  utilizationPct: number;
  thresholdPct: number;
}

export const DEFAULT_BUDGET_ALERT_PREFERENCES: BudgetAlertPreferences = {
  enabled: true,
  defaultThresholdPct: 80,
  pushNotificationsEnabled: true,
  acknowledgedAlertKeys: [],
};

export function clampThresholdPct(raw: number | undefined, fallback = 80): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return Math.max(1, Math.min(100, Math.round(fallback)));
  }
  return Math.max(1, Math.min(100, Math.round(raw)));
}

export function normalizeBudgetAlertPreferences(
  prefs?: Partial<BudgetAlertPreferences> | null
): BudgetAlertPreferences {
  return {
    enabled: prefs?.enabled !== false,
    defaultThresholdPct: clampThresholdPct(
      prefs?.defaultThresholdPct,
      DEFAULT_BUDGET_ALERT_PREFERENCES.defaultThresholdPct
    ),
    pushNotificationsEnabled: prefs?.pushNotificationsEnabled !== false,
    acknowledgedAlertKeys: Array.isArray(prefs?.acknowledgedAlertKeys)
      ? prefs.acknowledgedAlertKeys
      : [],
  };
}

export function evaluateBudgetAlerts(params: {
  budgetId: string;
  budgetName?: string;
  categories: Category[];
  categoryLimits: CategoryLimit[];
  categoryTotals: Record<string, number>;
  preferences?: Partial<BudgetAlertPreferences> | null;
  sourceCurrency?: string;
  displayCurrency?: string;
  fxRatesToUsd?: Record<string, number>;
  previouslyDispatchedKeys?: ReadonlySet<string>;
}): BudgetAlertEvaluationReport {
  const prefs = normalizeBudgetAlertPreferences(params.preferences);
  const sourceCurrency = params.sourceCurrency || 'USD';
  const displayCurrency = params.displayCurrency || sourceCurrency;
  const catMap = new Map(params.categories.map((c) => [c.id, c]));
  const ackSet = new Set(prefs.acknowledgedAlertKeys);
  const dispatchedSet = params.previouslyDispatchedKeys ?? new Set<string>();

  const scopedLimits = params.categoryLimits.filter((l) => l.budgetId === params.budgetId);

  const items: EvaluatedBudgetCategoryAlert[] = scopedLimits
    .filter((l) => l.limitAmount > 0)
    .map((limit) => {
      const cat = catMap.get(limit.categoryId);
      const categoryName = cat?.name ?? 'Uncategorized';
      const categoryColor = cat?.color ?? '#334155';
      const spentAmount = Math.round((params.categoryTotals[limit.categoryId] ?? 0) * 100) / 100;
      const limitAmount = Math.round(limit.limitAmount * 100) / 100;
      const remainingAmount = Math.round((limitAmount - spentAmount) * 100) / 100;
      const overageAmount = Math.max(0, Math.round((spentAmount - limitAmount) * 100) / 100);

      const thresholdPct = clampThresholdPct(limit.alertThresholdPct, prefs.defaultThresholdPct);
      const thresholdTriggerAmount = Math.round(limitAmount * (thresholdPct / 100) * 100) / 100;
      const utilizationPct = Math.round((spentAmount / limitAmount) * 1000) / 10;
      const exceededThresholdByPct = Math.max(
        0,
        Math.round((utilizationPct - thresholdPct) * 10) / 10
      );

      let severity: BudgetAlertSeverity = 'nominal';
      if (spentAmount > limitAmount || utilizationPct >= 100) {
        severity = 'over_budget';
      } else if (utilizationPct >= thresholdPct) {
        severity = 'threshold_warning';
      }

      const triggered = prefs.enabled && severity !== 'nominal';
      // Alert key changes if category moves from threshold_warning to over_budget so an escalation fires a fresh alert
      const alertKey = `${limit.budgetId}:${limit.categoryId}:${severity}:t${thresholdPct}`;
      const acknowledged = ackSet.has(alertKey);

      const displayLimitAmount = convertCurrency(
        limitAmount,
        sourceCurrency,
        displayCurrency,
        params.fxRatesToUsd
      );
      const displaySpentAmount = convertCurrency(
        spentAmount,
        sourceCurrency,
        displayCurrency,
        params.fxRatesToUsd
      );
      const displayRemainingAmount = convertCurrency(
        remainingAmount,
        sourceCurrency,
        displayCurrency,
        params.fxRatesToUsd
      );
      const displayOverageAmount = convertCurrency(
        overageAmount,
        sourceCurrency,
        displayCurrency,
        params.fxRatesToUsd
      );

      const formattedSpent = formatMoney(displaySpentAmount, displayCurrency);
      const formattedLimit = formatMoney(displayLimitAmount, displayCurrency);

      let headline = `${categoryName} within ${thresholdPct}% threshold`;
      let detail = `${formattedSpent} of ${formattedLimit} (${utilizationPct.toFixed(1)}%)`;

      if (severity === 'over_budget') {
        headline = `${categoryName} exceeded budget ceiling (${utilizationPct.toFixed(1)}%)`;
        detail =
          displayOverageAmount > 0
            ? `Spent ${formattedSpent} against ${formattedLimit} limit · Over by ${formatMoney(
                displayOverageAmount,
                displayCurrency
              )} (alert set at ${thresholdPct}%).`
            : `Reached 100% of ${formattedLimit} category limit (alert set at ${thresholdPct}%).`;
      } else if (severity === 'threshold_warning') {
        headline = `${categoryName} crossed ${thresholdPct}% alert threshold (${utilizationPct.toFixed(
          1
        )}%)`;
        detail = `Spent ${formattedSpent} of ${formattedLimit} · ${formatMoney(
          Math.max(0, displayRemainingAmount),
          displayCurrency
        )} remaining in ${params.budgetName ?? 'current period'}.`;
      }

      return {
        alertKey,
        limitId: limit.id,
        budgetId: limit.budgetId,
        categoryId: limit.categoryId,
        categoryName,
        categoryColor,
        limitAmount,
        spentAmount,
        remainingAmount,
        overageAmount,
        displayLimitAmount,
        displaySpentAmount,
        displayRemainingAmount,
        displayOverageAmount,
        displayCurrency,
        thresholdPct,
        thresholdTriggerAmount,
        utilizationPct,
        exceededThresholdByPct,
        severity,
        triggered,
        acknowledged,
        headline,
        detail,
      };
    })
    .sort((a, b) => {
      const rank = (s: BudgetAlertSeverity) =>
        s === 'over_budget' ? 2 : s === 'threshold_warning' ? 1 : 0;
      const diff = rank(b.severity) - rank(a.severity);
      if (diff !== 0) return diff;
      return b.utilizationPct - a.utilizationPct;
    });

  const triggeredAlerts = items.filter((item) => item.triggered);
  const visibleAlerts = triggeredAlerts.filter((item) => !item.acknowledged);
  const unpushedAlerts = visibleAlerts.filter((item) => !dispatchedSet.has(item.alertKey));

  const overBudgetCount = triggeredAlerts.filter((a) => a.severity === 'over_budget').length;
  const thresholdWarningCount = triggeredAlerts.filter(
    (a) => a.severity === 'threshold_warning'
  ).length;

  return {
    enabled: prefs.enabled,
    defaultThresholdPct: prefs.defaultThresholdPct,
    items,
    triggeredAlerts,
    visibleAlerts,
    unpushedAlerts,
    overBudgetCount,
    thresholdWarningCount,
  };
}

export function buildBudgetPushNotificationPayload(
  alert: EvaluatedBudgetCategoryAlert
): PushNotificationPayload {
  const severity: Exclude<BudgetAlertSeverity, 'nominal'> =
    alert.severity === 'over_budget' ? 'over_budget' : 'threshold_warning';
  const prefix = severity === 'over_budget' ? 'Over Budget Alert' : 'Budget Threshold Alert';
  return {
    alertKey: alert.alertKey,
    title: `${prefix}: ${alert.categoryName} (${alert.utilizationPct.toFixed(1)}%)`,
    body: alert.detail,
    tag: `budget-alert-${alert.budgetId}-${alert.categoryId}`,
    severity,
    categoryId: alert.categoryId,
    categoryName: alert.categoryName,
    utilizationPct: alert.utilizationPct,
    thresholdPct: alert.thresholdPct,
  };
}
