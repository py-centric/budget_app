import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  Budget,
  BudgetDatabase,
  DashboardWidgetHeight,
  Transaction,
} from '../../domain/types';
import type { RunRateAnalysis } from '../../domain/runRateAndTax';
import {
  CURRENCIES,
  calculateAccountBalance,
  calculateBudgetSummary,
  convertCurrency,
  formatMoney,
  getExchangeRate,
} from '../../domain/financeEngine';
import { evaluateCryptoPortfolio } from '../../domain/cryptoPortfolio';
import { evaluatePhysicalAssetsPortfolio } from '../../domain/physicalAssetsAndDividends';
import { useBudgetStore } from '../../store/useBudgetStore';

interface NetWorthWidgetProps {
  db: BudgetDatabase;
  currency: string;
  height: DashboardWidgetHeight;
}

export function NetWorthWidget({ db, currency, height }: NetWorthWidgetProps) {
  const { totalAssets, totalLiabilities, netWorth, cryptoValue, delta, deltaPct } = useMemo(() => {
    const liquidAssets = db.accounts.reduce(
      (sum, acc) => sum + Math.max(0, calculateAccountBalance(acc, db.transactions, db.transfers)),
      0
    );
    const goalReserves = db.savingsGoals.reduce((sum, g) => sum + g.currentAmount, 0);
    const traditionalInvestments = (db.investments ?? []).reduce(
      (sum, inv) => sum + Math.max(0, inv.currentValue),
      0
    );
    const physicalAssetsSummary = evaluatePhysicalAssetsPortfolio(db.physicalAssets ?? [], 2026);
    const physicalBookValue = physicalAssetsSummary.totalCurrentBookValue;
    const cryptoSummary = evaluateCryptoPortfolio(db.cryptoHoldings, db.cryptoQuotes);
    const cryptoUsd = cryptoSummary.totalMarketValueUsd;
    const cryptoInCurrency =
      currency === 'USD' ? cryptoUsd : convertCurrency(cryptoUsd, 'USD', currency);

    const cardDebt = db.creditCards.reduce((sum, c) => sum + c.balance, 0);
    const loanDebt = db.loans.reduce((sum, l) => sum + (l.remainingBalance ?? 0), 0);

    const latestSnap = db.netWorthSnapshots[db.netWorthSnapshots.length - 1];
    const prevSnap = db.netWorthSnapshots[db.netWorthSnapshots.length - 2];

    const computedAssets =
      Math.round(
        (liquidAssets +
          goalReserves +
          traditionalInvestments +
          physicalBookValue +
          cryptoInCurrency) *
          100
      ) / 100;
    const computedLiabilities = Math.round((cardDebt + loanDebt) * 100) / 100;

    const assets = Math.max(computedAssets, latestSnap?.totalAssets ?? 0);
    const liabilities =
      computedLiabilities > 0 ? computedLiabilities : latestSnap?.totalLiabilities ?? 0;
    const nw = Math.round((assets - liabilities) * 100) / 100;
    const prevNw = prevSnap ? prevSnap.netWorth : nw;
    const diff = Math.round((nw - prevNw) * 100) / 100;
    const pct = prevNw !== 0 ? Math.round((diff / Math.abs(prevNw)) * 1000) / 10 : 0;

    return {
      totalAssets: assets,
      totalLiabilities: liabilities,
      netWorth: nw,
      cryptoValue: Math.round(cryptoInCurrency * 100) / 100,
      delta: diff,
      deltaPct: pct,
    };
  }, [db, currency]);

  const recentSnapshots = db.netWorthSnapshots.slice(height === 'tall' ? -5 : -3);
  const maxSnap = Math.max(...recentSnapshots.map((s) => Math.abs(s.netWorth)), 1);

  return (
    <div className="flex flex-col justify-between h-full gap-4" data-testid="net-worth-widget">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold">Net Worth</h2>
          <Link
            to="/reports"
            className="text-xs font-semibold text-[var(--md-primary)] hover:underline inline-flex items-center gap-0.5 whitespace-nowrap"
          >
            Trajectory
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="mt-3 flex items-baseline justify-between gap-2 flex-wrap">
          <p
            data-testid="net-worth-total-value"
            className="font-mono tabular-nums text-3xl font-extrabold tracking-tight"
          >
            {formatMoney(netWorth, currency)}
          </p>
          <span
            className={`inline-flex items-center gap-1 text-xs font-mono font-semibold ${
              delta >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {delta >= 0 ? (
              <TrendingUp className="w-3.5 h-3.5" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5" />
            )}
            {delta >= 0 ? '+' : ''}
            {deltaPct.toFixed(1)}%
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2.5 pt-3 border-t border-[var(--md-outline-variant)]">
          <div>
            <p className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
              Total Assets
            </p>
            <p
              data-testid="net-worth-assets-value"
              className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-0.5"
            >
              {formatMoney(totalAssets, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
              Crypto Synced
            </p>
            <p
              data-testid="net-worth-crypto-value"
              className="font-mono tabular-nums text-sm font-bold text-[var(--md-primary)] mt-0.5"
            >
              {formatMoney(cryptoValue, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[var(--md-on-surface-variant)]">
              Liabilities
            </p>
            <p className="font-mono tabular-nums text-sm font-bold text-rose-700 dark:text-rose-400 mt-0.5">
              {formatMoney(totalLiabilities, currency)}
            </p>
          </div>
        </div>
      </div>

      {height !== 'compact' && recentSnapshots.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-[var(--md-outline-variant)]">
          <p className="text-[11px] font-semibold text-[var(--md-on-surface-variant)]">
            Recent Snapshots
          </p>
          <div className="space-y-1.5">
            {recentSnapshots.map((snap) => (
              <div key={snap.id} className="flex items-center gap-2 text-xs">
                <span className="font-mono text-[11px] text-[var(--md-on-surface-variant)] w-16 shrink-0">
                  {snap.date.slice(0, 7)}
                </span>
                <div className="flex-1 h-1.5 bg-[var(--md-surface-container)] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[var(--md-primary)] rounded-full"
                    style={{ width: `${Math.max(8, (Math.abs(snap.netWorth) / maxSnap) * 100)}%` }}
                  />
                </div>
                <span className="font-mono tabular-nums text-[11px] font-semibold whitespace-nowrap">
                  {formatMoney(snap.netWorth, currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface MonthlyBudgetWidgetProps {
  activeBudget: Budget | undefined;
  transactions: Transaction[];
  currency: string;
  height: DashboardWidgetHeight;
}

export function MonthlyBudgetWidget({
  activeBudget,
  transactions,
  currency,
  height,
}: MonthlyBudgetWidgetProps) {
  const summary = useMemo(
    () => calculateBudgetSummary(transactions, '2026-11-20'),
    [transactions]
  );

  const plannedExpense = activeBudget?.plannedExpense || 1;
  const plannedIncome = activeBudget?.plannedIncome || 1;
  const expenseUsedPct = Math.round((summary.actualExpense / plannedExpense) * 1000) / 10;
  const incomePct = Math.round((summary.actualIncome / plannedIncome) * 1000) / 10;
  const remainingBudget = Math.round((plannedExpense - summary.actualExpense) * 100) / 100;

  return (
    <div className="flex flex-col justify-between h-full gap-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold">Monthly Budget</h2>
            <p className="text-[11px] text-[var(--md-on-surface-variant)]">
              {activeBudget?.name ?? 'Current Period'}
            </p>
          </div>
          <span
            className={`font-mono tabular-nums text-xs font-bold ${
              remainingBudget >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {remainingBudget >= 0 ? 'Left ' : 'Over '}
            {formatMoney(Math.abs(remainingBudget), currency)}
          </span>
        </div>

        <div className="mt-4 space-y-3.5">
          <div>
            <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
              <span className="font-semibold whitespace-nowrap">Expenses</span>
              <span className="font-mono tabular-nums text-[11px] text-[var(--md-on-surface-variant)] whitespace-nowrap">
                {formatMoney(summary.actualExpense, currency)} /{' '}
                {formatMoney(plannedExpense, currency)} ({expenseUsedPct}%)
              </span>
            </div>
            <div className="h-2 bg-[var(--md-surface-container)] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  expenseUsedPct > 100
                    ? 'bg-rose-600'
                    : expenseUsedPct >= 85
                    ? 'bg-amber-600'
                    : 'bg-[var(--md-primary)]'
                }`}
                style={{ width: `${Math.min(100, expenseUsedPct)}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
              <span className="font-semibold whitespace-nowrap">Income</span>
              <span className="font-mono tabular-nums text-[11px] text-[var(--md-on-surface-variant)] whitespace-nowrap">
                {formatMoney(summary.actualIncome, currency)} /{' '}
                {formatMoney(plannedIncome, currency)} ({incomePct}%)
              </span>
            </div>
            <div className="h-2 bg-[var(--md-surface-container)] rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full"
                style={{ width: `${Math.min(100, incomePct)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {height !== 'compact' && (
        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[var(--md-outline-variant)] text-xs">
          <div>
            <p className="text-[11px] text-[var(--md-on-surface-variant)]">Actual Net</p>
            <p className="font-mono tabular-nums font-bold mt-0.5">
              {formatMoney(summary.actualNet, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[var(--md-on-surface-variant)]">Projected</p>
            <p className="font-mono tabular-nums font-bold mt-0.5">
              {formatMoney(summary.projectedNet, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[var(--md-on-surface-variant)]">Savings Rate</p>
            <p className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
              {summary.savingsRate.toFixed(1)}%
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

interface RecentTransactionsWidgetProps {
  transactions: Transaction[];
  catMap: Map<string, string>;
  tagMap: Map<string, string>;
  currency: string;
  height: DashboardWidgetHeight;
  onConfirmPotential: (id: string) => void;
}

export function RecentTransactionsWidget({
  transactions,
  catMap,
  tagMap,
  currency,
  height,
  onConfirmPotential,
}: RecentTransactionsWidgetProps) {
  const maxRows = height === 'compact' ? 3 : height === 'tall' ? 7 : 5;
  const recent = useMemo(
    () => [...transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, maxRows),
    [transactions, maxRows]
  );

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="font-display text-base font-bold">Recent Transactions</h2>
        <Link
          to="/ledger"
          className="text-xs font-semibold text-[var(--md-primary)] hover:underline inline-flex items-center gap-0.5 whitespace-nowrap"
        >
          View All
          <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {recent.length === 0 ? (
        <p className="text-xs text-[var(--md-on-surface-variant)] my-auto">
          No transactions logged in this period yet.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--md-outline-variant)] flex-1">
          {recent.map((tx) => {
            const txTags = (tx.tagIds ?? [])
              .map((tid) => tagMap.get(tid))
              .filter(Boolean)
              .slice(0, 2);
            return (
              <li
                key={tx.id}
                className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{tx.description}</p>
                  <p className="text-[11px] text-[var(--md-on-surface-variant)] truncate mt-0.5">
                    <span className="font-mono">{tx.date}</span> ·{' '}
                    {catMap.get(tx.categoryId) ?? 'Uncategorized'}
                    {txTags.length > 0 && (
                      <span className="ml-1.5 text-[var(--md-primary)]">
                        {txTags.map((name) => `#${name}`).join(' ')}
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {tx.status === 'potential' && (
                    <button
                      type="button"
                      onClick={() => onConfirmPotential(tx.id)}
                      aria-label={`Confirm ${tx.description}`}
                      title="Confirm potential entry"
                      className="m3-btn-tonal p-1 text-xs"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                  )}
                  <span
                    className={`font-mono tabular-nums text-xs font-bold whitespace-nowrap ${
                      tx.type === 'income' ? 'text-emerald-700 dark:text-emerald-400' : ''
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '-'}
                    {formatMoney(tx.amount, currency)}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

interface RunRateWidgetProps {
  analysis: RunRateAnalysis;
  currency: string;
  height: DashboardWidgetHeight;
}

export function RunRateWidget({ analysis, currency, height }: RunRateWidgetProps) {
  const statusMeta =
    analysis.severity === 'active_deficit'
      ? {
          label: 'Operating Deficit',
          color: 'text-rose-700 dark:text-rose-400',
          Icon: AlertTriangle,
        }
      : analysis.severity === 'projected_deficit'
      ? {
          label: 'Projected Deficit',
          color: 'text-amber-700 dark:text-amber-400',
          Icon: AlertTriangle,
        }
      : analysis.severity === 'tight_margin'
      ? {
          label: 'Tight Margin',
          color: 'text-amber-700 dark:text-amber-400',
          Icon: AlertTriangle,
        }
      : {
          label: 'Surplus Run Rate',
          color: 'text-emerald-700 dark:text-emerald-400',
          Icon: CheckCircle2,
        };

  const StatusIcon = statusMeta.Icon;

  return (
    <div className="flex flex-col justify-between h-full gap-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold">Run Rate & Deficit</h2>
          <span className={`inline-flex items-center gap-1 text-xs font-bold ${statusMeta.color}`}>
            <StatusIcon className="w-3.5 h-3.5" />
            {statusMeta.label}
          </span>
        </div>

        <div className="mt-3 flex items-baseline justify-between gap-2 flex-wrap">
          <div>
            <p className="text-[11px] text-[var(--md-on-surface-variant)]">Monthly Net Run Rate</p>
            <p
              className={`font-mono tabular-nums text-2xl font-extrabold mt-0.5 ${
                analysis.monthlyNetRunRate < 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {analysis.monthlyNetRunRate >= 0 ? '+' : ''}
              {formatMoney(analysis.monthlyNetRunRate, currency)}/mo
            </p>
          </div>
          {analysis.cashRunwayMonths !== null ? (
            <div className="text-right">
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">Cash Runway</p>
              <p className="font-mono tabular-nums text-sm font-bold text-rose-700 dark:text-rose-400 mt-0.5">
                {analysis.cashRunwayMonths.toFixed(1)} mo ({analysis.cashRunwayDays}d)
              </p>
            </div>
          ) : (
            <div className="text-right">
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">Annualized Net</p>
              <p className="font-mono tabular-nums text-sm font-bold mt-0.5">
                {formatMoney(analysis.annualizedNetRunRate, currency)}/yr
              </p>
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 pt-3 border-t border-[var(--md-outline-variant)]">
          <div>
            <p className="text-[11px] text-[var(--md-on-surface-variant)]">Daily Burn Rate</p>
            <p className="font-mono tabular-nums text-sm font-bold mt-0.5">
              {formatMoney(analysis.dailyBurnRate, currency)}/day
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[var(--md-on-surface-variant)]">Daily Income Pace</p>
            <p className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatMoney(analysis.dailyIncomeRate, currency)}/day
            </p>
          </div>
        </div>
      </div>

      {height !== 'compact' && (
        <div className="pt-2.5 border-t border-[var(--md-outline-variant)] text-xs">
          {analysis.warnings.length > 0 ? (
            <p className={`font-semibold ${statusMeta.color}`}>{analysis.warnings[0].detail}</p>
          ) : (
            <p className="text-[var(--md-on-surface-variant)]">
              Annualized burn {formatMoney(analysis.annualizedExpenseRunRate, currency)} vs. revenue{' '}
              {formatMoney(analysis.annualizedIncomeRunRate, currency)}.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

interface CurrencyConverterWidgetProps {
  defaultCurrency: string;
  height: DashboardWidgetHeight;
}

const PRESET_PAIRS: [string, string][] = [
  ['USD', 'EUR'],
  ['USD', 'GBP'],
  ['USD', 'ZAR'],
  ['EUR', 'GBP'],
];

export function CurrencyConverterWidget({
  defaultCurrency,
  height,
}: CurrencyConverterWidgetProps) {
  const { settings, refreshExchangeRates } = useBudgetStore();
  const initialBase = CURRENCIES.some((c) => c.code === defaultCurrency)
    ? defaultCurrency
    : 'USD';
  const initialQuote = initialBase === 'EUR' ? 'USD' : 'EUR';

  const [amountInput, setAmountInput] = useState('1000');
  const [fromCode, setFromCode] = useState(initialBase);
  const [toCode, setToCode] = useState(initialQuote);
  const [refreshing, setRefreshing] = useState(false);

  const numericAmount = parseFloat(amountInput) || 0;

  const computeRate = (from: string, to: string): { converted: number; unitRate: number } => {
    const unitRate =
      Math.round(getExchangeRate(from, to, settings.fxRatesToUsd) * 10000) / 10000;
    const converted = convertCurrency(numericAmount, from, to, settings.fxRatesToUsd);
    return { converted, unitRate };
  };

  const { converted, unitRate } = computeRate(fromCode, toCode);

  const handleRefreshRates = async () => {
    setRefreshing(true);
    try {
      await refreshExchangeRates();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="flex flex-col justify-between h-full gap-3.5" data-testid="currency-converter-widget">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold">Currency Converter</h2>
            <p className="text-[11px] text-[var(--md-on-surface-variant)]">
              {settings.fxRatesSource === 'live' ? 'Live FX feed' : 'Reference FX table'} ·{' '}
              {settings.fxRatesUpdatedAt ?? '2026-11-23'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleRefreshRates}
            disabled={refreshing}
            aria-label="Refresh exchange rates"
            className="m3-btn-tonal px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-4">
            <label htmlFor="fx-amount" className="block text-[11px] font-medium mb-1">
              Amount
            </label>
            <input
              id="fx-amount"
              type="number"
              step="0.01"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="m3-input w-full px-2.5 py-1.5 text-xs font-mono"
            />
          </div>
          <div className="col-span-3">
            <label htmlFor="fx-from" className="block text-[11px] font-medium mb-1">
              From
            </label>
            <select
              id="fx-from"
              value={fromCode}
              onChange={(e) => setFromCode(e.target.value)}
              className="m3-input w-full px-2 py-1.5 text-xs font-mono"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2 flex justify-center">
            <button
              type="button"
              onClick={() => {
                setFromCode(toCode);
                setToCode(fromCode);
              }}
              aria-label="Swap currencies"
              title="Swap currencies"
              className="m3-btn-outlined p-1.5"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="col-span-3">
            <label htmlFor="fx-to" className="block text-[11px] font-medium mb-1">
              To
            </label>
            <select
              id="fx-to"
              value={toCode}
              onChange={(e) => setToCode(e.target.value)}
              className="m3-input w-full px-2 py-1.5 text-xs font-mono"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-[16px] bg-[var(--md-surface-container-low)] px-3.5 py-2.5 flex items-baseline justify-between gap-2">
          <div>
            <p className="text-[11px] text-[var(--md-on-surface-variant)]">Converted Value</p>
            <p className="font-mono tabular-nums text-xl font-extrabold text-[var(--md-primary)] mt-0.5">
              {formatMoney(converted, toCode)}
            </p>
          </div>
          <p className="font-mono tabular-nums text-[11px] text-[var(--md-on-surface-variant)]">
            1 {fromCode} = {unitRate.toFixed(4)} {toCode}
          </p>
        </div>
      </div>

      {height !== 'compact' && (
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--md-outline-variant)]">
          {PRESET_PAIRS.map(([a, b]) => {
            const pairRate = computeRate(a, b).unitRate;
            const active = fromCode === a && toCode === b;
            return (
              <button
                key={`${a}-${b}`}
                type="button"
                onClick={() => {
                  setFromCode(a);
                  setToCode(b);
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] border-transparent'
                    : 'border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                {a}/{b} {pairRate.toFixed(2)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
