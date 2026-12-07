import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  AlertTriangle,
  CalendarClock,
  Award,
  CheckCircle2,
  LayoutGrid,
  MinusCircle,
  PlusCircle,
  RotateCcw,
  Eye,
  EyeOff,
  Check,
  X,
  Camera,
} from 'lucide-react';
import type { DashboardWidgetConfig, DashboardWidgetId, TransactionType } from '../domain/types';
import {
  calculateAccountBalance,
  calculateBudgetSummary,
  calculateCashFlowProjection,
  calculateFinancialHealth,
  convertDisplayValue,
  evaluateCategoryLimits,
  evaluateGamification,
  formatConvertedMoney,
  formatMoney,
  resolveDisplayCurrency,
} from '../domain/financeEngine';
import { evaluateBudgetMilestones } from '../domain/milestones';
import { analyzeRunRateAndDeficit } from '../domain/runRateAndTax';
import { evaluateMathExpression } from '../domain/mathExpression';
import { FeatureGateService } from '../domain/featureFlags';
import {
  DASHBOARD_WIDGET_CATALOG,
  normalizeDashboardLayout,
} from '../domain/dashboardLayout';
import { useBudgetStore } from '../store/useBudgetStore';
import { CashFlowChart } from '../components/Charts';
import { SavingsGoalTracker } from '../components/SavingsGoalTracker';
import { CalendarView } from '../components/CalendarView';
import { DashboardWidgetFrame } from '../components/dashboard/DashboardWidgetFrame';
import {
  CurrencyConverterWidget,
  MonthlyBudgetWidget,
  NetWorthWidget,
  RecentTransactionsWidget,
  RunRateWidget,
} from '../components/dashboard/DashboardWidgets';
import {
  ReceiptScannerModal,
  type AppliedReceiptPayload,
} from '../components/ledger/ReceiptScannerModal';
import { BudgetAlertsCenter } from '../components/dashboard/BudgetAlertsCenter';
import { InvoicePipelineBoard } from '../components/business/InvoicePipelineBoard';
import { CryptoPortfolioTracker } from '../components/wealth/CryptoPortfolioTracker';
import { DividendYieldTracker } from '../components/wealth/DividendYieldTracker';
import { PhysicalAssetsDepreciationTracker } from '../components/wealth/PhysicalAssetsDepreciationTracker';
import { useI18n } from '../hooks/useI18n';

export function DashboardPage() {
  const { t } = useI18n();
  const {
    db,
    settings,
    milestones,
    categoryLearningRules,
    recurringTemplates,
    addTransaction,
    addAttachment,
    toggleMilestoneCompleted,
    applyRecurringTemplate,
    confirmPotentialTransaction,
    toggleBillReminderPaid,
    reorderDashboardWidgets,
    moveDashboardWidget,
    resizeDashboardWidget,
    toggleDashboardWidget,
    resetDashboardLayout,
  } = useBudgetStore();

  const [horizon, setHorizon] = useState<3 | 6 | 12>(6);
  const [isCustomizing, setIsCustomizing] = useState(false);
  const [alertConfigModalOpen, setAlertConfigModalOpen] = useState(false);
  const [draggingId, setDraggingId] = useState<DashboardWidgetId | null>(null);
  const [dropTargetId, setDropTargetId] = useState<DashboardWidgetId | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const activeBudget = db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];
  const baseCurrency = activeBudget?.currency ?? settings.currency;
  const currency = resolveDisplayCurrency(settings, activeBudget);
  const fmtVal = (amt: number) =>
    formatConvertedMoney(amt, baseCurrency, settings, currency);
  const activeTransactions = useMemo(
    () => db.transactions.filter((t) => t.budgetId === activeBudget?.id),
    [db.transactions, activeBudget?.id]
  );

  // Quick Add Row state
  const [quickAddMode, setQuickAddMode] = useState<TransactionType | null>(null);
  const [quickReceiptOpen, setQuickReceiptOpen] = useState(false);
  const [quickPendingAttachment, setQuickPendingAttachment] =
    useState<AppliedReceiptPayload['attachment'] | null>(null);
  const [quickNotes, setQuickNotes] = useState('');
  const [quickDesc, setQuickDesc] = useState('');
  const [quickAmount, setQuickAmount] = useState('');
  const [quickCategoryId, setQuickCategoryId] = useState('');
  const [quickAccountId, setQuickAccountId] = useState(db.accounts[0]?.id ?? 'acc_checking');
  const [quickDate, setQuickDate] = useState('2026-11-23');
  const [quickError, setQuickError] = useState<string | null>(null);
  const [quickStatus, setQuickStatus] = useState<string | null>(null);

  const openQuickAdd = (type: TransactionType) => {
    const firstCat = db.categories.find((c) => c.type === type)?.id ?? '';
    setQuickAddMode(type);
    setQuickPendingAttachment(null);
    setQuickNotes('');
    setQuickDesc('');
    setQuickAmount('');
    setQuickCategoryId(firstCat);
    setQuickAccountId(
      type === 'income'
        ? db.accounts.find((a) => a.type === 'business')?.id ?? db.accounts[0]?.id ?? ''
        : db.accounts[0]?.id ?? ''
    );
    setQuickDate('2026-11-23');
    setQuickError(null);
  };

  const handleApplyQuickReceipt = (receipt: AppliedReceiptPayload) => {
    setQuickAddMode('expense');
    setQuickDesc(receipt.vendor);
    setQuickAmount(String(receipt.amount));
    setQuickCategoryId(
      receipt.categoryId || db.categories.find((c) => c.type === 'expense')?.id || ''
    );
    setQuickAccountId(db.accounts[0]?.id ?? 'acc_checking');
    setQuickDate(receipt.date);
    setQuickNotes(receipt.notes);
    setQuickPendingAttachment(receipt.attachment ?? null);
    setQuickError(null);
    setQuickReceiptOpen(false);
  };

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickAddMode || !activeBudget) return;
    const trimmed = quickDesc.trim();
    const evaluated = evaluateMathExpression(quickAmount);
    const parsedAmount =
      evaluated.valid && evaluated.value !== null ? evaluated.value : parseFloat(quickAmount);
    if (!trimmed) {
      setQuickError('Enter a transaction description.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setQuickError(evaluated.valid ? 'Enter a valid amount greater than zero.' : evaluated.error ?? 'Enter a valid amount greater than zero.');
      return;
    }
    const categoryId =
      quickCategoryId || db.categories.find((c) => c.type === quickAddMode)?.id || 'cat_groceries';
    const accountId = quickAccountId || db.accounts[0]?.id || 'acc_checking';

    const createdId = addTransaction({
      budgetId: activeBudget.id,
      accountId,
      categoryId,
      type: quickAddMode,
      status: 'actual',
      description: trimmed,
      amount: Math.round(parsedAmount * 100) / 100,
      date: quickDate || '2026-11-23',
      notes: quickNotes || undefined,
      tagIds: [],
      reconciled: false,
    });

    if (quickPendingAttachment) {
      addAttachment({
        ...quickPendingAttachment,
        transactionId: createdId,
      });
      setQuickPendingAttachment(null);
    }

    setQuickStatus(
      `Recorded ${quickAddMode === 'income' ? 'income' : 'expense'}: ${trimmed} (${fmtVal(
        Math.round(parsedAmount * 100) / 100
      )}).`
    );
    setQuickAddMode(null);
    setQuickDesc('');
    setQuickAmount('');
    setQuickNotes('');
    setQuickError(null);
  };

  const handleQuickTemplate = (templateId: string, label: string) => {
    const txId = applyRecurringTemplate(templateId, { date: '2026-11-20', status: 'actual' });
    if (txId) {
      setQuickStatus(`Quick-logged "${label}" to ${activeBudget?.name ?? 'active budget'}.`);
    }
  };

  const today = '2026-11-20';
  const summary = useMemo(
    () => calculateBudgetSummary(activeTransactions, today),
    [activeTransactions]
  );
  const pastDuePotential = useMemo(
    () => activeTransactions.filter((t) => t.status === 'potential' && t.date < today),
    [activeTransactions]
  );

  const totalLiquidBalance = useMemo(
    () =>
      db.accounts.reduce(
        (sum, acc) => sum + calculateAccountBalance(acc, db.transactions, db.transfers),
        0
      ),
    [db.accounts, db.transactions, db.transfers]
  );

  const runRateAnalysis = useMemo(
    () =>
      analyzeRunRateAndDeficit({
        activeBudget,
        activeTransactions,
        allBudgets: db.budgets,
        allTransactions: db.transactions,
        totalLiquidBalance,
        referenceDate: today,
      }),
    [activeBudget, activeTransactions, db.budgets, db.transactions, totalLiquidBalance]
  );

  const startYearMonth = activeBudget
    ? `${activeBudget.year}-${String(activeBudget.month).padStart(2, '0')}`
    : '2026-11';

  const projection = useMemo(
    () =>
      calculateCashFlowProjection(
        totalLiquidBalance,
        db.recurringRules,
        db.recurringOverrides,
        db.transactions.filter((t) => t.status === 'potential'),
        horizon,
        startYearMonth
      ),
    [
      totalLiquidBalance,
      db.recurringRules,
      db.recurringOverrides,
      db.transactions,
      horizon,
      startYearMonth,
    ]
  );

  const health = useMemo(() => calculateFinancialHealth(db), [db]);
  const gamification = useMemo(() => evaluateGamification(db), [db]);
  const evaluatedMilestones = useMemo(
    () =>
      evaluateBudgetMilestones({
        milestones: milestones.filter((m) => m.budgetId === activeBudget?.id),
        budgets: db.budgets,
        transactions: db.transactions,
        accounts: db.accounts,
        transfers: db.transfers,
        savingsGoals: db.savingsGoals,
        referenceDate: today,
        displayCurrency: currency,
        fxRatesToUsd: settings.fxRatesToUsd,
      }),
    [milestones, activeBudget?.id, db, today, currency, settings.fxRatesToUsd]
  );
  const activeLimits = useMemo(() => {
    const limits = db.categoryLimits.filter((l) => l.budgetId === activeBudget?.id);
    return evaluateCategoryLimits(
      limits,
      summary.categoryTotals,
      settings.budgetAlerts?.defaultThresholdPct ?? 80
    );
  }, [
    db.categoryLimits,
    activeBudget?.id,
    summary.categoryTotals,
    settings.budgetAlerts?.defaultThresholdPct,
  ]);

  const catMap = useMemo(() => new Map(db.categories.map((c) => [c.id, c.name])), [db.categories]);
  const tagMap = useMemo(() => new Map(db.tags.map((t) => [t.id, t.name])), [db.tags]);
  const upcomingReminders = useMemo(
    () =>
      [...db.billReminders]
        .filter((r) => !r.paid)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 4),
    [db.billReminders]
  );

  const showGamification =
    FeatureGateService.isEnabled(settings.edition, 'gamification') &&
    settings.dashboard.showGamification;

  const hasBusinessTools = FeatureGateService.isEnabled(settings.edition, 'invoicingPayables');
  const hasReconciliation = FeatureGateService.isEnabled(settings.edition, 'bankReconciliation');
  const showSavingsGoals = FeatureGateService.isEnabled(settings.edition, 'savingsGoals');
  const showDebtPayoff = FeatureGateService.isEnabled(settings.edition, 'debtPayoff');

  const allWidgets = useMemo(
    () => normalizeDashboardLayout(settings.dashboard.widgets),
    [settings.dashboard.widgets]
  );

  const isWidgetFeatureAllowed = (id: DashboardWidgetId): boolean => {
    if (id === 'savings_goals' && !showSavingsGoals) return false;
    if (id === 'milestones' && !showGamification) return false;
    if (id === 'cash_flow' && !settings.dashboard.showCashFlowChart) return false;
    if (id === 'financial_health' && !settings.dashboard.showHealthScore) return false;
    if (id === 'category_limits' && !settings.dashboard.showCategoryLimits) return false;
    if (id === 'upcoming_bills' && !settings.dashboard.showBillReminders) return false;
    return true;
  };

  const visibleWidgets = useMemo(
    () => allWidgets.filter((w) => w.visible && isWidgetFeatureAllowed(w.id)),
    [allWidgets, showSavingsGoals, showGamification, settings.dashboard]
  );

  const handleDrop = (targetId: DashboardWidgetId) => {
    if (draggingId && draggingId !== targetId) {
      reorderDashboardWidgets(draggingId, targetId);
    }
    setDraggingId(null);
    setDropTargetId(null);
  };

  const renderWidgetBody = (cfg: DashboardWidgetConfig) => {
    switch (cfg.id) {
      case 'net_worth':
        return <NetWorthWidget db={db} currency={currency} height={cfg.height} />;
      case 'monthly_budget':
        return (
          <MonthlyBudgetWidget
            activeBudget={activeBudget}
            transactions={activeTransactions}
            currency={currency}
            height={cfg.height}
          />
        );
      case 'recent_transactions':
        return (
          <RecentTransactionsWidget
            transactions={activeTransactions}
            catMap={catMap}
            tagMap={tagMap}
            currency={currency}
            height={cfg.height}
            onConfirmPotential={confirmPotentialTransaction}
          />
        );
      case 'run_rate':
        return (
          <RunRateWidget
            analysis={runRateAnalysis}
            currency={currency}
            height={cfg.height}
          />
        );
      case 'currency_converter':
        return <CurrencyConverterWidget defaultCurrency={currency} height={cfg.height} />;
      case 'cash_flow':
        return (
          <div className="flex flex-col h-full">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="font-display text-base font-bold">Cash-Flow Projection</h2>
                <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                  Forward balance model combining liquid accounts, recurring schedules, and potential items
                </p>
              </div>
              <div className="m3-segmented inline-flex items-center self-start">
                {([3, 6, 12] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setHorizon(m)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                      horizon === m
                        ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                        : 'text-[var(--md-on-surface-variant)]'
                    }`}
                  >
                    {m}M
                  </button>
                ))}
              </div>
            </div>
            <CashFlowChart points={projection} currency={currency} />
          </div>
        );
      case 'financial_health':
        return (
          <div className="flex flex-col h-full">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-base font-bold">Financial Health</h2>
              <span
                className={`text-xs font-bold ${
                  health.rating === 'Strong'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : health.rating === 'Steady'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {health.rating}
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-mono tabular-nums text-4xl font-extrabold">
                {health.overallScore}
              </span>
              <span className="text-sm text-[var(--md-on-surface-variant)] font-mono">/ 100</span>
            </div>
            <div className="mt-5 space-y-4">
              {health.components.map((comp) => (
                <div key={comp.label}>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-semibold">{comp.label}</span>
                    <span className="font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                      {comp.score}/{comp.maxScore}
                    </span>
                  </div>
                  <div className="h-2 bg-[var(--md-surface-container)] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[var(--md-primary)] rounded-full"
                      style={{ width: `${(comp.score / comp.maxScore) * 100}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[var(--md-on-surface-variant)] mt-1">
                    {comp.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        );
      case 'savings_goals':
        return (
          <SavingsGoalTracker
            currency={currency}
            baseCurrency={baseCurrency}
            referenceDate="2026-11-23"
          />
        );
      case 'calendar_view':
        return <CalendarView currency={currency} />;
      case 'category_limits':
        return (
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-base font-bold">Category Limits</h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setAlertConfigModalOpen(true)}
                  className="text-xs font-semibold text-[var(--md-primary)] hover:underline whitespace-nowrap shrink-0"
                >
                  Alerts
                </button>
                <Link
                  to="/ledger"
                  className="text-xs font-semibold text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] whitespace-nowrap shrink-0"
                >
                  Ledger
                </Link>
              </div>
            </div>
            <div className="space-y-4">
              {activeLimits.map((lim) => (
                <div key={lim.limitId}>
                  <div className="flex justify-between gap-2 text-xs mb-1.5">
                    <span className="font-semibold truncate">
                      {catMap.get(lim.categoryId)}
                    </span>
                    <span className="font-mono tabular-nums text-[var(--md-on-surface-variant)] whitespace-nowrap shrink-0">
                      {fmtVal(lim.spent)} / {fmtVal(lim.limitAmount)} · {lim.utilizationPct.toFixed(0)}%
                    </span>
                  </div>
                  <div className="relative h-2 bg-[var(--md-surface-container)] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        lim.status === 'exceeded'
                          ? 'bg-rose-600'
                          : lim.status === 'warning'
                          ? 'bg-amber-600'
                          : 'bg-emerald-600'
                      }`}
                      style={{ width: `${Math.min(100, lim.utilizationPct)}%` }}
                    />
                    <div
                      aria-hidden="true"
                      title={`Alert threshold: ${lim.alertThresholdPct}%`}
                      className="absolute top-0 bottom-0 w-0.5 bg-slate-900/50 dark:bg-white/60"
                      style={{ left: `${Math.min(99, lim.alertThresholdPct)}%` }}
                    />
                  </div>
                  <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)] mt-1">
                    Alert @ {lim.alertThresholdPct}% ·{' '}
                    {lim.remaining >= 0
                      ? `${fmtVal(lim.remaining)} remaining`
                      : `${fmtVal(Math.abs(lim.remaining))} over`}
                  </p>
                </div>
              ))}
            </div>
          </div>
        );
      case 'upcoming_bills':
        return (
          <div className="flex flex-col h-full">
            <div className="flex items-center gap-2 mb-4">
              <CalendarClock className="w-4 h-4 text-[var(--md-primary)]" />
              <h2 className="font-display text-base font-bold">Upcoming Bills</h2>
            </div>
            {upcomingReminders.length === 0 ? (
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                All scheduled bills are paid.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--md-outline-variant)]">
                {upcomingReminders.map((rem) => (
                  <li
                    key={rem.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{rem.title}</p>
                      <p className="text-xs font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                        Due {rem.dueDate} · {formatMoney(rem.amount, currency)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleBillReminderPaid(rem.id)}
                      aria-label={`Mark ${rem.title} paid`}
                      className="m3-btn-tonal px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                    >
                      Mark Paid
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      case 'milestones':
        return (
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[var(--md-primary)]" />
                <h2 className="font-display text-base font-bold">Milestones & Streak</h2>
              </div>
              <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400">
                {gamification.streakMonths}m streak
              </span>
            </div>
            {evaluatedMilestones.items.length > 0 && (
              <div className="mb-3 pb-3 border-b border-[var(--md-outline-variant)] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--md-on-surface-variant)]">
                    Period Checkpoints
                  </span>
                  <Link
                    to="/ledger"
                    className="text-xs font-semibold text-[var(--md-primary)] hover:underline"
                  >
                    Manage
                  </Link>
                </div>
                {evaluatedMilestones.items.slice(0, 2).map((item) => (
                  <div
                    key={item.milestone.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => toggleMilestoneCompleted(item.milestone.id)}
                      className="inline-flex items-center gap-1.5 text-left font-medium hover:text-[var(--md-primary)] truncate"
                    >
                      <CheckCircle2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          item.milestone.completed
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[var(--md-outline)]'
                        }`}
                      />
                      <span className="truncate">{item.milestone.title}</span>
                    </button>
                    <span className="font-mono tabular-nums text-[var(--md-on-surface-variant)] shrink-0">
                      {item.milestone.targetDate.slice(5)}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <ul className="divide-y divide-[var(--md-outline-variant)]">
              {gamification.achievements.slice(0, 3).map((ach) => (
                <li
                  key={ach.id}
                  className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      {ach.unlocked && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      )}
                      <span className="text-sm font-semibold">{ach.title}</span>
                    </div>
                    <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                      {ach.description}
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[var(--md-on-surface-variant)] whitespace-nowrap">
                    {ach.progressText}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--md-outline-variant)] pb-5">
        <div>
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            {t('dashboard.kicker', {
              period: activeBudget?.name ?? 'Current Period',
              currency,
            })}{' '}
            · {settings.edition}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
            {t('dashboard.title')}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          {hasReconciliation && (
            <Link
              to="/reconciliation"
              className="font-medium text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] whitespace-nowrap"
            >
              {t('nav.reconciliation')}
            </Link>
          )}
          {showDebtPayoff && (
            <Link
              to="/debt"
              className="font-medium text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] whitespace-nowrap"
            >
              {t('nav.debt')}
            </Link>
          )}
          {hasBusinessTools && (
            <Link
              to="/business"
              className="font-medium text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] whitespace-nowrap"
            >
              {t('nav.business')}
            </Link>
          )}
          <Link
            to="/reports"
            className="font-medium text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] whitespace-nowrap"
          >
            {t('nav.reports')}
          </Link>
          <button
            type="button"
            onClick={() => setIsCustomizing((prev) => !prev)}
            aria-pressed={isCustomizing}
            className={`${
              isCustomizing ? 'm3-btn-filled' : 'm3-btn-outlined'
            } px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap`}
          >
            {isCustomizing ? (
              <>
                <Check className="w-3.5 h-3.5" />
                {t('dashboard.doneCustomizing')}
              </>
            ) : (
              <>
                <LayoutGrid className="w-3.5 h-3.5" />
                {t('dashboard.customize')}
              </>
            )}
          </button>
          <Link
            to="/ledger"
            className="font-bold text-[var(--md-primary)] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            {t('nav.ledger')}
            <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Quick Add Transaction Row */}
      <section aria-label="Quick add transaction" className="m3-card p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-bold text-[var(--md-on-surface-variant)] mr-1">
              Quick Add
            </span>
            <button
              type="button"
              onClick={() =>
                quickAddMode === 'expense' ? setQuickAddMode(null) : openQuickAdd('expense')
              }
              aria-expanded={quickAddMode === 'expense'}
              className={`${
                quickAddMode === 'expense' ? 'm3-btn-filled' : 'm3-btn-tonal'
              } px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap`}
            >
              <MinusCircle className="w-3.5 h-3.5" />
              {t('dashboard.quickAddExpense')}
            </button>
            <button
              type="button"
              onClick={() =>
                quickAddMode === 'income' ? setQuickAddMode(null) : openQuickAdd('income')
              }
              aria-expanded={quickAddMode === 'income'}
              className={`${
                quickAddMode === 'income' ? 'm3-btn-filled' : 'm3-btn-outlined'
              } px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap`}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              {t('dashboard.quickAddIncome')}
            </button>
            <button
              type="button"
              onClick={() => setQuickReceiptOpen(true)}
              className="m3-btn-outlined px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              {t('dashboard.quickScanReceipt')}
            </button>
          </div>

          {recurringTemplates.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
                1-Click Preset:
              </span>
              {recurringTemplates.slice(0, 3).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleQuickTemplate(tpl.id, tpl.label)}
                  className="m3-btn-outlined px-3 py-1 text-[11px] font-semibold whitespace-nowrap"
                >
                  {tpl.type === 'income' ? '+' : '-'}
                  {formatMoney(tpl.amount, currency)} · {tpl.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {quickAddMode && (
          <form
            onSubmit={handleQuickAddSubmit}
            className="pt-3 border-t border-[var(--md-outline-variant)] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
          >
            <div className="sm:col-span-4">
              <label htmlFor="qa-desc" className="block text-[11px] font-semibold mb-1">
                {quickAddMode === 'income' ? 'Income Source' : 'Expense Description'}
              </label>
              <input
                id="qa-desc"
                type="text"
                required
                value={quickDesc}
                onChange={(e) => setQuickDesc(e.target.value)}
                placeholder={
                  quickAddMode === 'income'
                    ? 'e.g. Client Rush Consultation'
                    : 'e.g. Studio Equipment or Lunch'
                }
                className="m3-input w-full px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="qa-amt" className="block text-[11px] font-semibold mb-1">
                Amount ({currency})
              </label>
              <input
                id="qa-amt"
                type="text"
                required
                value={quickAmount}
                onChange={(e) => setQuickAmount(e.target.value)}
                placeholder="250 or 120*2"
                className="m3-input w-full px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="qa-cat" className="block text-[11px] font-semibold mb-1">
                Category
              </label>
              <select
                id="qa-cat"
                value={quickCategoryId}
                onChange={(e) => setQuickCategoryId(e.target.value)}
                className="m3-input w-full px-2.5 py-2 text-xs"
              >
                {db.categories
                  .filter((c) => c.type === quickAddMode)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="qa-acc" className="block text-[11px] font-semibold mb-1">
                Account
              </label>
              <select
                id="qa-acc"
                value={quickAccountId}
                onChange={(e) => setQuickAccountId(e.target.value)}
                className="m3-input w-full px-2.5 py-2 text-xs"
              >
                {db.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 flex items-center gap-1.5">
              <button
                type="submit"
                className="m3-btn-filled flex-1 px-3 py-2 text-xs font-semibold whitespace-nowrap"
              >
                Save {quickAddMode === 'income' ? 'Income' : 'Expense'}
              </button>
              <button
                type="button"
                onClick={() => setQuickAddMode(null)}
                aria-label="Cancel quick add"
                className="m3-btn-outlined p-2"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {quickError && (
              <p role="alert" className="sm:col-span-12 text-xs font-semibold text-rose-700 dark:text-rose-400">
                {quickError}
              </p>
            )}
          </form>
        )}

        {quickStatus && (
          <p
            role="status"
            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{quickStatus}</span>
          </p>
        )}
      </section>

      {/* Budget Category Threshold Alerts & Live Push Notification Dispatcher */}
      {activeBudget && (
        <BudgetAlertsCenter
          activeBudgetId={activeBudget.id}
          activeBudgetName={activeBudget.name}
          categories={db.categories}
          categoryLimits={db.categoryLimits}
          categoryTotals={summary.categoryTotals}
          sourceCurrency={baseCurrency}
          displayCurrency={currency}
          settings={settings}
          configModalOpen={alertConfigModalOpen}
          onOpenConfigModal={() => setAlertConfigModalOpen(true)}
          onCloseConfigModal={() => setAlertConfigModalOpen(false)}
        />
      )}

      {/* Run Rate Loss / Deficit Warning Banner */}
      {runRateAnalysis.severity !== 'surplus' && (
        <section
          role="alert"
          aria-label="Run rate deficit warning"
          className={`rounded-[24px] border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            runRateAnalysis.severity === 'active_deficit'
              ? 'border-rose-300 dark:border-rose-800 bg-rose-50/85 dark:bg-rose-950/35'
              : 'border-amber-300 dark:border-amber-800 bg-amber-50/85 dark:bg-amber-950/35'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                runRateAnalysis.severity === 'active_deficit'
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            />
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-[var(--md-on-surface)]">
                {runRateAnalysis.warnings[0]?.title ?? 'Operating Deficit Detected'}
              </h2>
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                {runRateAnalysis.warnings[0]?.detail}{' '}
                {runRateAnalysis.cashRunwayMonths !== null && (
                  <span className="font-mono font-semibold text-[var(--md-on-surface)]">
                    Cash runway: {runRateAnalysis.cashRunwayMonths.toFixed(1)} months (
                    {formatMoney(runRateAnalysis.deficitPerMonth, currency)}/mo deficit).
                  </span>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/ledger"
              className="m3-btn-filled px-4 py-2 text-xs font-semibold whitespace-nowrap"
            >
              Inspect Spend
            </Link>
          </div>
        </section>
      )}

      {isCustomizing && (
        <section
          aria-label="Dashboard layout customizer"
          className="m3-card p-5 space-y-4 border border-[var(--md-primary)]/40"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-bold">
                Personalize Dashboard Widgets
              </h2>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                Drag any widget to reorder, drag its bottom-right corner handle or pick a width (1/3, 1/2, 2/3, Full) to resize, or toggle visibility below.
              </p>
            </div>
            <button
              type="button"
              onClick={resetDashboardLayout}
              className="m3-btn-outlined px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Default Layout
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {DASHBOARD_WIDGET_CATALOG.map((meta) => {
              const cfg = allWidgets.find((w) => w.id === meta.id);
              const allowed = isWidgetFeatureAllowed(meta.id);
              const isVis = Boolean(cfg?.visible && allowed);
              return (
                <button
                  key={meta.id}
                  type="button"
                  disabled={!allowed}
                  onClick={() => toggleDashboardWidget(meta.id)}
                  aria-pressed={isVis}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap disabled:opacity-40 ${
                    isVis
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] border-transparent'
                      : 'bg-[var(--md-surface)] text-[var(--md-on-surface-variant)] border-[var(--md-outline-variant)] hover:text-[var(--md-on-surface)]'
                  }`}
                >
                  {isVis ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  {meta.title}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {pastDuePotential.length > 0 && (
        <section
          aria-label="Past-due potential entries"
          className="rounded-[24px] border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/35 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-[var(--md-on-surface)]">
                {pastDuePotential.length} past-due potential{' '}
                {pastDuePotential.length === 1 ? 'item awaits' : 'items await'} confirmation
              </h2>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                {pastDuePotential[0].description} ({formatMoney(pastDuePotential[0].amount, currency)} · due{' '}
                {pastDuePotential[0].date})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => confirmPotentialTransaction(pastDuePotential[0].id)}
            className="m3-btn-filled px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Confirm as Actual
          </button>
        </section>
      )}

      <section aria-label="Key metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Actual Net Balance</p>
          <p
            className={`font-mono tabular-nums text-2xl font-bold mt-2 ${
              summary.actualNet < 0 ? 'text-rose-700 dark:text-rose-400' : ''
            }`}
          >
            {fmtVal(summary.actualNet)}
          </p>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-2 font-mono tabular-nums truncate">
            Projected {fmtVal(summary.projectedNet)}
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Actual Income</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-2">
            {fmtVal(summary.actualIncome)}
          </p>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-2 font-mono tabular-nums truncate">
            Run rate {fmtVal(runRateAnalysis.monthlyIncomeRunRate)}/mo
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Actual Expenses</p>
          <p className="font-mono tabular-nums text-2xl font-bold mt-2">
            {fmtVal(summary.actualExpense)}
          </p>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-2 font-mono tabular-nums truncate">
            Burn {fmtVal(runRateAnalysis.dailyBurnRate)}/day · {summary.spendRatio.toFixed(1)}%
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Total Liquid Cash</p>
          <p className="font-mono tabular-nums text-2xl font-bold mt-2">
            {formatMoney(
              convertDisplayValue(totalLiquidBalance, 'USD', settings, currency),
              currency
            )}
          </p>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-2 font-mono tabular-nums truncate">
            {runRateAnalysis.cashRunwayMonths !== null
              ? `${runRateAnalysis.cashRunwayMonths.toFixed(1)}m runway · ${db.accounts.length} accounts`
              : `Savings ${summary.savingsRate.toFixed(1)}% · ${db.accounts.length} accounts`}
          </p>
        </div>
      </section>

      {/* Cryptocurrency Portfolio & Real-Time Wealth Sync Tracker */}
      <CryptoPortfolioTracker />

      {/* Wealth Dividend Payments & Total Dividend Yield Tracker */}
      <DividendYieldTracker />

      {/* Physical Assets (Machinery, Vehicles, Equipment) Annual Depreciation Calculator & Recorder */}
      <PhysicalAssetsDepreciationTracker />

      {/* Visual Invoice Pipeline (Sent, Viewed, Overdue, Paid) & Quick Reminders */}
      {hasBusinessTools && (
        <InvoicePipelineBoard
          mode="dashboard"
          referenceDate="2026-11-23"
          displayCurrency={currency}
        />
      )}

      <ReceiptScannerModal
        open={quickReceiptOpen}
        onClose={() => setQuickReceiptOpen(false)}
        defaultCurrency={baseCurrency}
        defaultDate="2026-11-23"
        fxRatesToUsd={settings.fxRatesToUsd}
        categories={db.categories}
        transactions={db.transactions}
        learningRules={categoryLearningRules}
        onApplyReceipt={handleApplyQuickReceipt}
        onQuickCreateReceipt={handleApplyQuickReceipt}
      />

      <div
        ref={gridRef}
        data-testid="dashboard-widget-grid"
        className="grid grid-cols-12 gap-6 items-stretch"
      >
        {visibleWidgets.length === 0 ? (
          <div className="col-span-12 m3-card p-10 text-center space-y-3">
            <p className="text-sm text-[var(--md-on-surface-variant)]">
              All dashboard widgets are currently hidden.
            </p>
            <button
              type="button"
              onClick={resetDashboardLayout}
              className="m3-btn-filled px-4 py-2 text-xs font-semibold"
            >
              Restore Default Widgets
            </button>
          </div>
        ) : (
          visibleWidgets.map((cfg, idx) => (
            <DashboardWidgetFrame
              key={cfg.id}
              config={cfg}
              isCustomizing={isCustomizing}
              isDragging={draggingId === cfg.id}
              isDropTarget={dropTargetId === cfg.id && draggingId !== cfg.id}
              canMovePrev={idx > 0}
              canMoveNext={idx < visibleWidgets.length - 1}
              gridRef={gridRef}
              framelessChild={cfg.id === 'savings_goals' || cfg.id === 'calendar_view'}
              onDragStart={setDraggingId}
              onDragOver={setDropTargetId}
              onDrop={handleDrop}
              onDragEnd={() => {
                setDraggingId(null);
                setDropTargetId(null);
              }}
              onMove={moveDashboardWidget}
              onResize={resizeDashboardWidget}
              onHide={toggleDashboardWidget}
            >
              {renderWidgetBody(cfg)}
            </DashboardWidgetFrame>
          ))
        )}
      </div>
    </div>
  );
}
