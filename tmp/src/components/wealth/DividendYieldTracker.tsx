import React, { useMemo, useState } from 'react';
import {
  Percent,
  Plus,
  TrendingUp,
  CheckCircle2,
  Trash2,
  Calculator,
  DollarSign,
  RefreshCw,
  BarChart3,
  CalendarClock,
  Edit3,
  Play,
} from 'lucide-react';
import { useBudgetStore } from '../../store/useBudgetStore';
import type { DividendFrequency, DividendSchedule } from '../../domain/types';
import {
  DIVIDEND_FREQUENCIES,
  MARKET_DIVIDEND_BENCHMARKS,
  RECURRING_DIVIDEND_FREQUENCIES,
  calculateStandaloneDividendYield,
  evaluateDividendPortfolio,
  evaluateYieldBenchmarkComparison,
  getAssetHistoricalBenchmarkProfile,
  getFrequencyPeriodsPerYear,
  projectFutureDividendIncome,
  type MarketBenchmarkId,
  type YieldComparisonMode,
} from '../../domain/physicalAssetsAndDividends';
import {
  convertDisplayValue,
  formatMoney,
  resolveDisplayCurrency,
} from '../../domain/financeEngine';
import { Modal } from '../Modal';

type DividendTrackerTab = 'overview' | 'benchmarks' | 'schedules' | 'calculator';

export function DividendYieldTracker() {
  const {
    db,
    settings,
    dividendPayments,
    dividendSchedules,
    logDividendPayment,
    deleteDividendPayment,
    upsertDividendSchedule,
    updateAssetDividendFrequency,
    toggleDividendScheduleActive,
    deleteDividendSchedule,
    executeScheduledDividendPayout,
  } = useBudgetStore();

  const activeBudget =
    db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];
  const baseCurrency = activeBudget?.currency ?? settings.currency;
  const displayCurrency = resolveDisplayCurrency(settings, activeBudget);

  const fmtVal = (amount: number): string => {
    const converted = convertDisplayValue(amount, baseCurrency, settings, displayCurrency);
    return formatMoney(converted, displayCurrency);
  };

  const [activeTab, setActiveTab] = useState<DividendTrackerTab>('overview');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Benchmark comparison state
  const [selectedBenchmarkId, setSelectedBenchmarkId] =
    useState<MarketBenchmarkId>('sp500');
  const [benchmarkComparisonMode, setBenchmarkComparisonMode] =
    useState<YieldComparisonMode>('current_yield');

  // Future Income Projection state
  const [projectionHorizonMonths, setProjectionHorizonMonths] = useState<number>(12);
  const [simulateDripCompounding, setSimulateDripCompounding] = useState<boolean>(true);

  // Log Dividend Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedAssetKey, setSelectedAssetKey] = useState<string>(
    db.investments[0]?.symbol ?? 'VTI'
  );
  const [customSymbolInput, setCustomSymbolInput] = useState('');
  const [customAssetNameInput, setCustomAssetNameInput] = useState('');
  const [amountInput, setAmountInput] = useState('185.00');
  const [taxWithheldInput, setTaxWithheldInput] = useState('0');
  const [paymentDateInput, setPaymentDateInput] = useState('2026-11-23');
  const [frequencyInput, setFrequencyInput] = useState<DividendFrequency>('quarterly');
  const [reinvestedInput, setReinvestedInput] = useState(false);
  const [accountIdInput, setAccountIdInput] = useState(
    db.accounts.find((a) => a.type === 'savings')?.id ?? db.accounts[0]?.id ?? 'acc_savings'
  );
  const [syncToLedgerInput, setSyncToLedgerInput] = useState(true);
  const [notesInput, setNotesInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Recurring Schedule Modal state
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<string | undefined>(undefined);
  const [schedAssetKey, setSchedAssetKey] = useState<string>(
    db.investments[0]?.symbol ?? 'VTI'
  );
  const [schedCustomSymbol, setSchedCustomSymbol] = useState('');
  const [schedCustomName, setSchedCustomName] = useState('');
  const [schedFrequency, setSchedFrequency] =
    useState<Exclude<DividendFrequency, 'special'>>('quarterly');
  const [schedAmountInput, setSchedAmountInput] = useState('168.45');
  const [schedNextDateInput, setSchedNextDateInput] = useState('2026-12-28');
  const [schedReinvested, setSchedReinvested] = useState(true);
  const [schedAccountId, setSchedAccountId] = useState(
    db.accounts.find((a) => a.type === 'savings')?.id ?? db.accounts[0]?.id ?? 'acc_savings'
  );
  const [schedNotes, setSchedNotes] = useState('');
  const [schedFormError, setSchedFormError] = useState<string | null>(null);

  // Interactive Dividend Yield Calculator state
  const [calcSharePrice, setCalcSharePrice] = useState('288.00');
  const [calcDividendPerPeriod, setCalcDividendPerPeriod] = useState('2.25');
  const [calcFrequency, setCalcFrequency] = useState<DividendFrequency>('quarterly');
  const [calcShares, setCalcShares] = useState('145');
  const [calcCostBasisPerShare, setCalcCostBasisPerShare] = useState('240.00');

  const evaluation = useMemo(
    () =>
      evaluateDividendPortfolio(
        db.investments ?? [],
        dividendPayments ?? [],
        2026,
        dividendSchedules ?? []
      ),
    [db.investments, dividendPayments, dividendSchedules]
  );

  const benchmarkSummary = useMemo(
    () =>
      evaluateYieldBenchmarkComparison({
        assetBreakdowns: evaluation.assetBreakdowns,
        portfolioDividendYieldPct: evaluation.portfolioDividendYieldPct,
        portfolioYieldOnCostPct: evaluation.portfolioYieldOnCostPct,
        selectedBenchmarkId,
        comparisonMode: benchmarkComparisonMode,
      }),
    [
      evaluation.assetBreakdowns,
      evaluation.portfolioDividendYieldPct,
      evaluation.portfolioYieldOnCostPct,
      selectedBenchmarkId,
      benchmarkComparisonMode,
    ]
  );

  const futureProjection = useMemo(
    () =>
      projectFutureDividendIncome(dividendSchedules ?? [], {
        horizonMonths: projectionHorizonMonths,
        startDate: '2026-11-23',
        simulateDripCompounding,
      }),
    [dividendSchedules, projectionHorizonMonths, simulateDripCompounding]
  );

  const standaloneCalc = useMemo(
    () =>
      calculateStandaloneDividendYield({
        sharePrice: Number(calcSharePrice) || 0,
        dividendPerPeriod: Number(calcDividendPerPeriod) || 0,
        frequency: calcFrequency,
        shares: Number(calcShares) || 0,
        costBasisPerShare: Number(calcCostBasisPerShare) || 0,
      }),
    [calcSharePrice, calcDividendPerPeriod, calcFrequency, calcShares, calcCostBasisPerShare]
  );

  const openLogDividendModal = (presetSymbol?: string) => {
    const targetSymbol = presetSymbol || db.investments[0]?.symbol || 'VTI';
    const matchingInv = (db.investments ?? []).find(
      (i) => i.symbol.toUpperCase() === targetSymbol.toUpperCase()
    );
    setSelectedAssetKey(matchingInv ? matchingInv.symbol : presetSymbol ? 'CUSTOM' : 'VTI');
    setCustomSymbolInput(matchingInv ? '' : presetSymbol ?? '');
    setCustomAssetNameInput(matchingInv ? '' : presetSymbol ?? '');
    setAmountInput('185.00');
    setTaxWithheldInput('0');
    setPaymentDateInput('2026-11-23');
    setFrequencyInput('quarterly');
    setReinvestedInput(false);
    setAccountIdInput(
      db.accounts.find((a) => a.type === 'savings')?.id ?? db.accounts[0]?.id ?? 'acc_savings'
    );
    setSyncToLedgerInput(true);
    setNotesInput('');
    setFormError(null);
    setModalOpen(true);
  };

  const openScheduleModal = (existing?: DividendSchedule, presetSymbol?: string) => {
    if (existing) {
      const matchingInv = (db.investments ?? []).find(
        (i) => i.symbol.toUpperCase() === existing.symbol.toUpperCase()
      );
      setEditingScheduleId(existing.id);
      setSchedAssetKey(matchingInv ? matchingInv.symbol : 'CUSTOM');
      setSchedCustomSymbol(matchingInv ? '' : existing.symbol);
      setSchedCustomName(matchingInv ? '' : existing.assetName);
      setSchedFrequency(existing.frequency);
      setSchedAmountInput(String(existing.amountPerDistribution));
      setSchedNextDateInput(existing.nextPaymentDate);
      setSchedReinvested(existing.reinvested);
      setSchedAccountId(existing.accountId);
      setSchedNotes(existing.notes ?? '');
    } else {
      const targetSym = presetSymbol || db.investments[0]?.symbol || 'VTI';
      const matchingInv = (db.investments ?? []).find(
        (i) => i.symbol.toUpperCase() === targetSym.toUpperCase()
      );
      const existingBySym = (dividendSchedules ?? []).find(
        (s) => s.symbol.toUpperCase() === targetSym.toUpperCase()
      );
      setEditingScheduleId(existingBySym?.id);
      setSchedAssetKey(matchingInv ? matchingInv.symbol : presetSymbol ? 'CUSTOM' : 'VTI');
      setSchedCustomSymbol(matchingInv ? '' : presetSymbol ?? '');
      setSchedCustomName(matchingInv ? '' : presetSymbol ?? '');
      setSchedFrequency(existingBySym?.frequency ?? 'quarterly');
      setSchedAmountInput(String(existingBySym?.amountPerDistribution ?? 145));
      setSchedNextDateInput(existingBySym?.nextPaymentDate ?? '2026-12-15');
      setSchedReinvested(existingBySym?.reinvested ?? true);
      setSchedAccountId(
        existingBySym?.accountId ??
          db.accounts.find((a) => a.type === 'savings')?.id ??
          db.accounts[0]?.id ??
          'acc_savings'
      );
      setSchedNotes(existingBySym?.notes ?? '');
    }
    setSchedFormError(null);
    setScheduleModalOpen(true);
  };

  // Live preview of yield inside Log Dividend Modal
  const modalYieldPreview = useMemo(() => {
    const isCustom = selectedAssetKey === 'CUSTOM';
    const sym = (isCustom ? customSymbolInput : selectedAssetKey).trim().toUpperCase();
    const inv = (db.investments ?? []).find((i) => i.symbol.toUpperCase() === sym);
    const gross = Math.max(0, Number(amountInput) || 0);
    const tax = Math.max(0, Math.min(gross, Number(taxWithheldInput) || 0));
    const net = Math.max(0, gross - tax);
    const annualizedFromThisPayout = gross * getFrequencyPeriodsPerYear(frequencyInput);
    const marketValue = inv?.currentValue ?? 0;
    const costBasis = inv?.costBasis ?? 0;
    const impliedYieldPct =
      marketValue > 0 ? Math.round((annualizedFromThisPayout / marketValue) * 10000) / 100 : 0;
    const impliedYocPct =
      costBasis > 0 ? Math.round((annualizedFromThisPayout / costBasis) * 10000) / 100 : 0;

    return {
      symbol: sym || 'ASSET',
      gross,
      net,
      annualizedFromThisPayout,
      marketValue,
      impliedYieldPct,
      impliedYocPct,
    };
  }, [
    selectedAssetKey,
    customSymbolInput,
    amountInput,
    taxWithheldInput,
    frequencyInput,
    db.investments,
  ]);

  const handleLogDividendSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isCustom = selectedAssetKey === 'CUSTOM';
    const resolvedSymbol = (isCustom ? customSymbolInput : selectedAssetKey)
      .trim()
      .toUpperCase();
    if (!resolvedSymbol) {
      setFormError('Enter or select a valid asset ticker symbol (e.g. VTI, SCHD, AAPL).');
      return;
    }

    const matchingInv = (db.investments ?? []).find(
      (i) => i.symbol.toUpperCase() === resolvedSymbol
    );
    const resolvedAssetName = isCustom
      ? customAssetNameInput.trim() || matchingInv?.name || resolvedSymbol
      : matchingInv?.name || resolvedSymbol;

    const grossAmount = Number(amountInput);
    if (!Number.isFinite(grossAmount) || grossAmount <= 0) {
      setFormError('Enter a valid dividend amount greater than zero.');
      return;
    }

    const taxWithheld = Math.max(0, Number(taxWithheldInput) || 0);
    if (taxWithheld >= grossAmount) {
      setFormError('Withholding tax cannot exceed the gross dividend amount.');
      return;
    }

    const res = logDividendPayment(
      {
        investmentId: matchingInv?.id,
        symbol: resolvedSymbol,
        assetName: resolvedAssetName,
        amount: grossAmount,
        taxWithheld,
        sharesHeldAtDistribution: matchingInv?.shares,
        dividendPerShare:
          matchingInv && matchingInv.shares > 0
            ? Math.round((grossAmount / matchingInv.shares) * 10000) / 10000
            : undefined,
        paymentDate: paymentDateInput || '2026-11-23',
        frequency: frequencyInput,
        reinvested: reinvestedInput,
        accountId: accountIdInput,
        notes: notesInput.trim() || undefined,
      },
      { syncToLedger: syncToLedgerInput }
    );

    const netLogged = Math.round((grossAmount - taxWithheld) * 100) / 100;
    setStatusBanner(
      syncToLedgerInput && res.transactionId
        ? `Logged ${fmtVal(grossAmount)} dividend from ${resolvedSymbol} (${resolvedAssetName}) and recorded ${fmtVal(
            netLogged
          )} income in the Ledger.`
        : `Logged ${fmtVal(grossAmount)} dividend payment from ${resolvedSymbol} (${resolvedAssetName}).`
    );
    setModalOpen(false);
  };

  const handleSaveScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isCustom = schedAssetKey === 'CUSTOM';
    const resolvedSymbol = (isCustom ? schedCustomSymbol : schedAssetKey)
      .trim()
      .toUpperCase();
    if (!resolvedSymbol) {
      setSchedFormError('Select a portfolio asset or enter a custom ticker symbol.');
      return;
    }

    const matchingInv = (db.investments ?? []).find(
      (i) => i.symbol.toUpperCase() === resolvedSymbol
    );
    const resolvedAssetName = isCustom
      ? schedCustomName.trim() || matchingInv?.name || resolvedSymbol
      : matchingInv?.name || resolvedSymbol;

    const amountPerDistribution = Number(schedAmountInput);
    if (!Number.isFinite(amountPerDistribution) || amountPerDistribution <= 0) {
      setSchedFormError('Enter a projected distribution amount greater than zero.');
      return;
    }

    upsertDividendSchedule({
      id: editingScheduleId,
      investmentId: matchingInv?.id,
      symbol: resolvedSymbol,
      assetName: resolvedAssetName,
      frequency: schedFrequency,
      amountPerDistribution,
      shares: matchingInv?.shares,
      nextPaymentDate: schedNextDateInput || '2026-12-15',
      reinvested: schedReinvested,
      accountId: schedAccountId,
      active: true,
      notes: schedNotes.trim() || undefined,
    });

    const annualProjected =
      amountPerDistribution * getFrequencyPeriodsPerYear(schedFrequency);
    setStatusBanner(
      `Saved ${schedFrequency.replace(/_/g, '-')} dividend schedule for ${resolvedSymbol} (${fmtVal(
        amountPerDistribution
      )}/payout · ${fmtVal(annualProjected)}/yr projected income).`
    );
    setScheduleModalOpen(false);
  };

  const handleQuickFrequencyChange = (
    symbol: string,
    nextFrequency: Exclude<DividendFrequency, 'special'>
  ) => {
    updateAssetDividendFrequency(symbol, nextFrequency);
    const freqMeta = RECURRING_DIVIDEND_FREQUENCIES.find((f) => f.id === nextFrequency);
    setStatusBanner(
      `Updated ${symbol} recurring dividend schedule to ${
        freqMeta?.label ?? nextFrequency
      } -- automated future income projections recalculated.`
    );
  };

  const handleExecuteSchedulePayout = (schedule: DividendSchedule) => {
    const res = executeScheduledDividendPayout(schedule.id, { syncToLedger: true });
    if (res) {
      setStatusBanner(
        `Recorded scheduled ${fmtVal(schedule.amountPerDistribution)} dividend for ${
          schedule.symbol
        } in the Ledger and advanced next payout date to ${res.nextPaymentDate}.`
      );
    }
  };

  const formatSpreadBps = (bps: number): string => {
    const sign = bps > 0 ? '+' : '';
    return `${sign}${bps} bps`;
  };

  return (
    <section
      data-testid="dividend-yield-tracker"
      className="m3-card p-5 sm:p-6 space-y-5"
      aria-label="Dividend Income and Portfolio Yield Tracker"
    >
      {/* Header Row */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 border-b border-[var(--md-outline-variant)] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Percent className="w-5 h-5 text-[var(--md-primary)] shrink-0" />
            <h2 className="font-display text-lg font-bold tracking-tight">
              Dividend Income &amp; Portfolio Yield Tracker
            </h2>
            <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
              · {evaluation.portfolioDividendYieldPct.toFixed(2)}% Portfolio Yield
            </span>
          </div>
          <p className="text-xs text-[var(--md-on-surface-variant)]">
            Track incoming dividend distributions, compare asset yields against historical benchmarks and market averages, and automate future dividend projections via recurring schedules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className="m3-segmented inline-flex flex-wrap items-center"
            role="tablist"
            aria-label="Dividend tracker views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overview'}
              data-testid="dividend-tab-overview"
              onClick={() => setActiveTab('overview')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                activeTab === 'overview'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              Asset Yield &amp; Log ({evaluation.sortedPayments.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'benchmarks'}
              data-testid="dividend-tab-benchmarks"
              onClick={() => setActiveTab('benchmarks')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                activeTab === 'benchmarks'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              Yield vs. Benchmarks
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'schedules'}
              data-testid="dividend-tab-schedules"
              onClick={() => setActiveTab('schedules')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                activeTab === 'schedules'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              Recurring Schedules ({futureProjection.activeScheduleCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'calculator'}
              data-testid="dividend-tab-calculator"
              onClick={() => setActiveTab('calculator')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                activeTab === 'calculator'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              Yield Calculator
            </button>
          </div>

          <button
            type="button"
            data-testid="log-dividend-btn"
            onClick={() => openLogDividendModal()}
            className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Log Dividend Payment
          </button>
        </div>
      </div>

      {statusBanner && (
        <div
          role="status"
          data-testid="dividend-status-banner"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium text-emerald-950 dark:text-emerald-200"
        >
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span>{statusBanner}</span>
          </span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-[11px] font-semibold underline whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4-Card KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
          <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Total Dividends Logged
          </span>
          <p
            data-testid="dividend-total-logged"
            className="font-mono tabular-nums text-xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400"
          >
            {fmtVal(evaluation.totalDividendsLogged)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
            Net {fmtVal(evaluation.totalNetDividendsLogged)} · {evaluation.sortedPayments.length}{' '}
            distributions
          </p>
        </div>

        <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
          <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Total Portfolio Dividend Yield
          </span>
          <p
            data-testid="dividend-total-yield-pct"
            className="font-mono tabular-nums text-xl font-bold tracking-tight text-[var(--md-primary)] inline-flex items-center gap-1"
          >
            <TrendingUp className="w-4 h-4 shrink-0" />
            {evaluation.portfolioDividendYieldPct.toFixed(2)}%
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
            {formatSpreadBps(benchmarkSummary.portfolioSpreadVsBenchmarkBps)} vs{' '}
            {benchmarkSummary.selectedBenchmark.shortLabel} ({benchmarkSummary.selectedBenchmark.yieldPct.toFixed(2)}%)
          </p>
        </div>

        <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
          <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Projected 12-Month Dividend Income
          </span>
          <p
            data-testid="dividend-annualized-total"
            className="font-mono tabular-nums text-xl font-bold tracking-tight"
          >
            {fmtVal(futureProjection.totalProjectedIncome)}/yr
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
            {fmtVal(futureProjection.projectedMonthlyAverage)}/mo across{' '}
            {futureProjection.activeScheduleCount} recurring schedules
          </p>
        </div>

        <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
          <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Portfolio Yield on Cost (YoC)
          </span>
          <p
            data-testid="dividend-yield-on-cost-pct"
            className="font-mono tabular-nums text-xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400"
          >
            {evaluation.portfolioYieldOnCostPct.toFixed(2)}%
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
            5Y Historical Avg {benchmarkSummary.weightedHistorical5YrAvgPct.toFixed(2)}% · DRIP{' '}
            {fmtVal(evaluation.dripReinvestedTotal)}
          </p>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Per-Asset Dividend Yield Breakdown Table */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--md-on-surface)]">
                Asset-by-Asset Dividend Yield, Benchmarks &amp; Recurring Schedule
              </h3>
              <span className="text-xs font-mono text-[var(--md-on-surface-variant)]">
                Portfolio Market Value: {fmtVal(evaluation.totalPortfolioMarketValue)} · Cost Basis:{' '}
                {fmtVal(evaluation.totalPortfolioCostBasis)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table
                data-testid="dividend-asset-yield-table"
                className="w-full text-left border-collapse"
              >
                <thead>
                  <tr className="border-b border-[var(--md-outline-variant)] text-[11px] font-semibold text-[var(--md-on-surface-variant)]">
                    <th className="py-2.5 pr-3 min-w-[200px]">Asset &amp; Class</th>
                    <th className="py-2.5 px-2.5 text-right">Market Value &amp; Cost</th>
                    <th className="py-2.5 px-2.5 text-right">Logged Dividends</th>
                    <th className="py-2.5 px-2.5">Recurring Frequency</th>
                    <th className="py-2.5 px-2.5 text-right">Annualized Projection</th>
                    <th className="py-2.5 px-2.5 text-right">Yield vs. 5Y Historical</th>
                    <th className="py-2.5 pl-2.5 text-right">Quick Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--md-outline-variant)] text-sm">
                  {evaluation.assetBreakdowns.map((asset) => {
                    const profile = getAssetHistoricalBenchmarkProfile(
                      asset.symbol,
                      asset.assetClass
                    );
                    const spreadVsHist =
                      Math.round(
                        (asset.currentDividendYieldPct - profile.historical5YrAvgYieldPct) * 100
                      );
                    const activeFreq =
                      asset.recurringSchedule?.frequency ??
                      (asset.latestPayment?.frequency !== 'special'
                        ? asset.latestPayment?.frequency
                        : 'quarterly') ??
                      'quarterly';

                    return (
                      <tr
                        key={asset.symbol}
                        data-testid={`dividend-asset-row-${asset.symbol}`}
                        className="hover:bg-[var(--md-surface-container-low)] transition-colors"
                      >
                        <td className="py-3 pr-3 min-w-[200px]">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-sm">{asset.symbol}</span>
                            <span className="text-xs text-[var(--md-on-surface-variant)] truncate">
                              {asset.assetName}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                            {asset.assetClass} · {asset.shares} shares
                          </p>
                        </td>

                        <td className="py-3 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="font-semibold">{fmtVal(asset.currentValue)}</div>
                          <div className="text-[11px] text-[var(--md-on-surface-variant)]">
                            Cost {fmtVal(asset.costBasis)}
                          </div>
                        </td>

                        <td className="py-3 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          <div
                            data-testid={`asset-logged-dividends-${asset.symbol}`}
                            className="font-semibold text-emerald-700 dark:text-emerald-400"
                          >
                            {fmtVal(asset.totalDividendsLogged)}
                          </div>
                          <div className="text-[11px] text-[var(--md-on-surface-variant)]">
                            {asset.paymentCount}{' '}
                            {asset.paymentCount === 1 ? 'distribution' : 'distributions'}
                          </div>
                        </td>

                        <td className="py-3 px-2.5 whitespace-nowrap">
                          <select
                            aria-label={`Payment frequency for ${asset.symbol}`}
                            data-testid={`overview-frequency-select-${asset.symbol}`}
                            value={activeFreq}
                            onChange={(e) =>
                              handleQuickFrequencyChange(
                                asset.symbol,
                                e.target.value as Exclude<DividendFrequency, 'special'>
                              )
                            }
                            className="m3-input px-2 py-1 text-xs font-medium"
                          >
                            {RECURRING_DIVIDEND_FREQUENCIES.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.label}
                              </option>
                            ))}
                          </select>
                          {asset.recurringSchedule && (
                            <p className="text-[11px] font-mono text-[var(--md-on-surface-variant)] mt-0.5">
                              Next: {asset.recurringSchedule.nextPaymentDate}
                            </p>
                          )}
                        </td>

                        <td className="py-3 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          <div
                            data-testid={`asset-annualized-dividend-${asset.symbol}`}
                            className="font-semibold"
                          >
                            {fmtVal(asset.annualizedDividend)}/yr
                          </div>
                          <div className="text-[11px] text-[var(--md-on-surface-variant)]">
                            {fmtVal(asset.annualizedDividend / 12)}/mo
                          </div>
                        </td>

                        <td className="py-3 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          <div
                            data-testid={`asset-dividend-yield-${asset.symbol}`}
                            className="font-bold text-[var(--md-primary)]"
                          >
                            {asset.currentDividendYieldPct.toFixed(2)}%{' '}
                            <span className="text-[11px] font-normal text-[var(--md-on-surface-variant)]">
                              (YoC {asset.yieldOnCostPct.toFixed(2)}%)
                            </span>
                          </div>
                          <div
                            className={`text-[11px] ${
                              spreadVsHist >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            5Y Avg {profile.historical5YrAvgYieldPct.toFixed(2)}% (
                            {formatSpreadBps(spreadVsHist)})
                          </div>
                        </td>

                        <td className="py-3 pl-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            data-testid={`quick-log-dividend-${asset.symbol}`}
                            onClick={() => openLogDividendModal(asset.symbol)}
                            className="m3-btn-tonal px-2.5 py-1 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <Plus className="w-3 h-3" />
                            Log Payout
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Incoming Dividend Payments Log Table */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--md-outline-variant)]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--md-on-surface)]">
                Logged Incoming Dividend Distributions
              </h3>
              <span className="text-xs text-[var(--md-on-surface-variant)]">
                {evaluation.sortedPayments.length} recorded payments
              </span>
            </div>

            {evaluation.sortedPayments.length === 0 ? (
              <p className="text-xs text-[var(--md-on-surface-variant)] py-4">
                No dividend distributions logged yet. Click &ldquo;Log Dividend Payment&rdquo; to record an incoming payout.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table
                  data-testid="dividend-payment-log-table"
                  className="w-full text-left border-collapse text-xs"
                >
                  <thead>
                    <tr className="border-b border-[var(--md-outline-variant)] text-[11px] font-semibold text-[var(--md-on-surface-variant)]">
                      <th className="py-2 pr-3">Payment Date</th>
                      <th className="py-2 px-3">Asset &amp; Ticker</th>
                      <th className="py-2 px-3">Frequency &amp; Mode</th>
                      <th className="py-2 px-3 text-right">Gross Dividend</th>
                      <th className="py-2 px-3 text-right">Net Received</th>
                      <th className="py-2 pl-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--md-outline-variant)]">
                    {evaluation.sortedPayments.map((payment) => (
                      <tr
                        key={payment.id}
                        data-testid={`dividend-log-row-${payment.id}`}
                        className="hover:bg-[var(--md-surface-container-low)]"
                      >
                        <td className="py-2.5 pr-3 font-mono tabular-nums whitespace-nowrap">
                          {payment.paymentDate}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-mono font-bold">{payment.symbol}</span> ·{' '}
                          <span className="text-[var(--md-on-surface-variant)]">
                            {payment.assetName}
                          </span>
                          {payment.notes && (
                            <p className="text-[11px] text-[var(--md-on-surface-variant)] truncate">
                              {payment.notes}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-[var(--md-on-surface-variant)]">
                          <span className="capitalize">
                            {payment.frequency.replace(/_/g, '-')}
                          </span>{' '}
                          ·{' '}
                          <span className="font-semibold text-[var(--md-on-surface)]">
                            {payment.reinvested ? 'DRIP Reinvested' : 'Cash Payout'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                          +{fmtVal(payment.amount)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          +{fmtVal(payment.netAmount)}
                        </td>
                        <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => deleteDividendPayment(payment.id)}
                            aria-label={`Delete ${payment.symbol} dividend payment on ${payment.paymentDate}`}
                            className="p-1 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-700 dark:hover:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: VISUAL YIELD VS. HISTORICAL BENCHMARKS & MARKET AVERAGES TOOL */}
      {/* ===================================================================== */}
      {activeTab === 'benchmarks' && (
        <div
          data-testid="dividend-benchmarks-panel"
          className="space-y-5"
        >
          {/* Controls Bar */}
          <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
                <h3 className="font-display text-sm font-bold">
                  Asset Dividend Yield vs. Historical Benchmarks &amp; Market Averages
                </h3>
              </div>
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                Compare each holding&apos;s current yield or yield on cost against its 5-year historical yield average, sector peer average, and global market indices.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="inline-flex items-center gap-1.5">
                <label
                  htmlFor="dividend-benchmark-select"
                  className="text-xs font-semibold text-[var(--md-on-surface-variant)] whitespace-nowrap"
                >
                  Market Benchmark:
                </label>
                <select
                  id="dividend-benchmark-select"
                  data-testid="dividend-benchmark-select"
                  value={selectedBenchmarkId}
                  onChange={(e) =>
                    setSelectedBenchmarkId(e.target.value as MarketBenchmarkId)
                  }
                  className="m3-input px-3 py-1.5 text-xs font-medium"
                >
                  {MARKET_DIVIDEND_BENCHMARKS.map((bm) => (
                    <option key={bm.id} value={bm.id}>
                      {bm.label}
                    </option>
                  ))}
                </select>
              </div>

              <div
                className="m3-segmented inline-flex items-center"
                role="group"
                aria-label="Yield metric mode"
              >
                <button
                  type="button"
                  data-testid="benchmark-mode-current"
                  onClick={() => setBenchmarkComparisonMode('current_yield')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-full whitespace-nowrap ${
                    benchmarkComparisonMode === 'current_yield'
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  Current Yield
                </button>
                <button
                  type="button"
                  data-testid="benchmark-mode-yoc"
                  onClick={() => setBenchmarkComparisonMode('yield_on_cost')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-full whitespace-nowrap ${
                    benchmarkComparisonMode === 'yield_on_cost'
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  Yield on Cost (YoC)
                </button>
              </div>
            </div>
          </div>

          {/* 3-Card Benchmark Summary Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
              <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                Portfolio vs. {benchmarkSummary.selectedBenchmark.shortLabel}
              </span>
              <div className="flex items-baseline gap-2">
                <p
                  data-testid="benchmark-portfolio-active-yield"
                  className="font-mono tabular-nums text-lg font-bold text-[var(--md-primary)]"
                >
                  {benchmarkSummary.portfolioActiveYieldPct.toFixed(2)}%
                </p>
                <span className="text-xs font-mono text-[var(--md-on-surface-variant)]">
                  vs {benchmarkSummary.selectedBenchmark.yieldPct.toFixed(2)}%
                </span>
              </div>
              <p
                data-testid="benchmark-portfolio-spread-bps"
                className={`text-xs font-mono font-semibold ${
                  benchmarkSummary.portfolioSpreadVsBenchmarkBps >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {formatSpreadBps(benchmarkSummary.portfolioSpreadVsBenchmarkBps)} spread ·{' '}
                {benchmarkSummary.outperformingBenchmarkCount} of {benchmarkSummary.rows.length} assets above benchmark
              </p>
            </div>

            <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
              <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                Portfolio vs. 5-Year Historical Avg
              </span>
              <div className="flex items-baseline gap-2">
                <p className="font-mono tabular-nums text-lg font-bold">
                  {benchmarkSummary.weightedHistorical5YrAvgPct.toFixed(2)}%
                </p>
                <span className="text-xs text-[var(--md-on-surface-variant)]">
                  Weighted 5Y Avg
                </span>
              </div>
              <p
                data-testid="benchmark-historical-spread-bps"
                className={`text-xs font-mono font-semibold ${
                  benchmarkSummary.portfolioSpreadVsHistoricalBps >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {formatSpreadBps(benchmarkSummary.portfolioSpreadVsHistoricalBps)} vs 5Y history ·{' '}
                {benchmarkSummary.outperformingHistoricalCount} assets above 5Y avg
              </p>
            </div>

            <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
              <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                Weighted Sector Market Average
              </span>
              <div className="flex items-baseline gap-2">
                <p className="font-mono tabular-nums text-lg font-bold">
                  {benchmarkSummary.weightedSectorMarketAvgPct.toFixed(2)}%
                </p>
                <span className="text-xs text-[var(--md-on-surface-variant)]">
                  Peer Category Avg
                </span>
              </div>
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                {benchmarkSummary.selectedBenchmark.description}
              </p>
            </div>
          </div>

          {/* Visual Multi-Bar & Reference Line Comparison Chart */}
          <div
            data-testid="dividend-benchmark-visual-chart"
            className="rounded-[18px] border border-[var(--md-outline-variant)] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--md-outline-variant)] pb-3">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span className="w-3 h-3 rounded-sm bg-[var(--md-primary)] inline-block" />
                  {benchmarkComparisonMode === 'yield_on_cost'
                    ? 'Asset Yield on Cost (YoC)'
                    : 'Asset Current Dividend Yield'}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[var(--md-on-surface-variant)]">
                  <span className="w-3 h-3 rounded-sm bg-amber-500/75 inline-block" />
                  Asset 5-Year Historical Avg
                </span>
                <span className="inline-flex items-center gap-1.5 text-[var(--md-on-surface-variant)]">
                  <span className="w-3 h-3 rounded-sm bg-emerald-600/75 inline-block" />
                  Sector Market Average
                </span>
              </div>

              <span
                data-testid="benchmark-reference-line-label"
                className="text-xs font-mono font-semibold text-rose-700 dark:text-rose-400"
              >
                ┊ Benchmark Reference: {benchmarkSummary.selectedBenchmark.shortLabel} (
                {benchmarkSummary.selectedBenchmark.yieldPct.toFixed(2)}%)
              </span>
            </div>

            <div className="space-y-4">
              {benchmarkSummary.rows.map((row) => (
                <div
                  key={row.symbol}
                  data-testid={`benchmark-chart-row-${row.symbol}`}
                  className="rounded-xl border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm">{row.symbol}</span>
                        <span className="text-xs font-semibold text-[var(--md-on-surface)]">
                          {row.assetName}
                        </span>
                        <span className="text-[11px] text-[var(--md-on-surface-variant)]">
                          · {row.assetClass} · 5Y Range {row.min5YrYieldPct.toFixed(2)}%-
                          {row.max5YrYieldPct.toFixed(2)}%
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                      <span
                        data-testid={`benchmark-row-active-yield-${row.symbol}`}
                        className="font-bold text-[var(--md-primary)]"
                      >
                        {benchmarkComparisonMode === 'yield_on_cost' ? 'YoC' : 'Yield'}{' '}
                        {row.activeYieldPct.toFixed(2)}%
                      </span>
                      <span className="text-[var(--md-on-surface-variant)]">
                        5Y Hist {row.historical5YrAvgYieldPct.toFixed(2)}% (
                        <strong
                          className={
                            row.spreadVsHistoricalBps >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }
                        >
                          {formatSpreadBps(row.spreadVsHistoricalBps)}
                        </strong>
                        )
                      </span>
                      <span className="text-[var(--md-on-surface-variant)]">
                        vs {benchmarkSummary.selectedBenchmark.shortLabel}:{' '}
                        <strong
                          data-testid={`benchmark-row-spread-${row.symbol}`}
                          className={
                            row.spreadVsMarketBenchmarkBps >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }
                        >
                          {formatSpreadBps(row.spreadVsMarketBenchmarkBps)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Grouped Visual Bars with Vertical Benchmark Reference Line */}
                  <div className="relative pt-1 pb-1 space-y-1.5">
                    {/* Track-aligned Vertical Market Benchmark Reference Line */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 bottom-0 left-[104px] right-[64px] z-10"
                    >
                      <div
                        style={{ left: `${benchmarkSummary.benchmarkLinePositionPct}%` }}
                        className="absolute top-0 bottom-0 w-0.5 border-l-2 border-dashed border-rose-600 dark:border-rose-400"
                        title={benchmarkSummary.selectedBenchmark.label}
                      />
                    </div>

                    {/* Bar 1: Active Asset Yield (Current Yield or YoC) */}
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="w-24 shrink-0 text-[var(--md-on-surface-variant)] font-medium">
                        {benchmarkComparisonMode === 'yield_on_cost'
                          ? 'Yield on Cost'
                          : 'Current Yield'}
                      </span>
                      <div className="flex-1 h-3 rounded-full bg-[var(--md-surface-container-highest)] overflow-hidden relative">
                        <div
                          style={{ width: `${row.activeBarWidthPct}%` }}
                          className="h-full rounded-full bg-[var(--md-primary)] transition-all duration-300"
                        />
                      </div>
                      <span className="w-14 text-right font-mono tabular-nums font-bold">
                        {row.activeYieldPct.toFixed(2)}%
                      </span>
                    </div>

                    {/* Bar 2: 5-Year Historical Average Yield */}
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="w-24 shrink-0 text-[var(--md-on-surface-variant)]">
                        5Y Historical
                      </span>
                      <div className="flex-1 h-2.5 rounded-full bg-[var(--md-surface-container-highest)] overflow-hidden relative">
                        <div
                          style={{ width: `${row.historicalBarWidthPct}%` }}
                          className="h-full rounded-full bg-amber-500/80 transition-all duration-300"
                        />
                      </div>
                      <span className="w-14 text-right font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                        {row.historical5YrAvgYieldPct.toFixed(2)}%
                      </span>
                    </div>

                    {/* Bar 3: Sector / Peer Market Average */}
                    <div className="flex items-center gap-2 text-[11px]">
                      <span
                        className="w-24 shrink-0 text-[var(--md-on-surface-variant)] truncate"
                        title={row.sectorBenchmarkLabel}
                      >
                        Sector Avg
                      </span>
                      <div className="flex-1 h-2.5 rounded-full bg-[var(--md-surface-container-highest)] overflow-hidden relative">
                        <div
                          style={{ width: `${row.sectorBarWidthPct}%` }}
                          className="h-full rounded-full bg-emerald-600/75 transition-all duration-300"
                        />
                      </div>
                      <span className="w-14 text-right font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                        {row.sectorMarketAvgYieldPct.toFixed(2)}%
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: RECURRING DIVIDEND SCHEDULES & AUTOMATED FUTURE PROJECTIONS     */}
      {/* ===================================================================== */}
      {activeTab === 'schedules' && (
        <div
          data-testid="dividend-schedules-panel"
          className="space-y-6"
        >
          {/* Controls Header */}
          <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
                <h3 className="font-display text-sm font-bold">
                  Recurring Dividend Schedules &amp; Automated Future Income Projections
                </h3>
              </div>
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                Define payment frequency (monthly, quarterly, semi-annual, annually) per asset to automate future cash flow projections and log recurring payouts.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="inline-flex items-center gap-1.5">
                <label
                  htmlFor="projection-horizon-select"
                  className="text-xs font-semibold text-[var(--md-on-surface-variant)] whitespace-nowrap"
                >
                  Projection Window:
                </label>
                <select
                  id="projection-horizon-select"
                  data-testid="projection-horizon-select"
                  value={projectionHorizonMonths}
                  onChange={(e) => setProjectionHorizonMonths(Number(e.target.value))}
                  className="m3-input px-2.5 py-1.5 text-xs font-mono font-semibold"
                >
                  <option value={12}>Next 12 Months</option>
                  <option value={24}>Next 24 Months</option>
                </select>
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer select-none">
                <input
                  type="checkbox"
                  data-testid="projection-drip-compounding-toggle"
                  checked={simulateDripCompounding}
                  onChange={(e) => setSimulateDripCompounding(e.target.checked)}
                  className="rounded border-[var(--md-outline)]"
                />
                <span>Simulate DRIP Compounding</span>
              </label>

              <button
                type="button"
                data-testid="add-dividend-schedule-btn"
                onClick={() => openScheduleModal()}
                className="m3-btn-tonal px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Configure Asset Schedule
              </button>
            </div>
          </div>

          {/* Projection Summary Strip by Frequency */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
              <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                Projected {futureProjection.horizonMonths}-Month Income
              </span>
              <p
                data-testid="projected-annual-dividend-income"
                className="font-mono tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-400"
              >
                {fmtVal(futureProjection.totalProjectedIncome)}
              </p>
              <p className="text-[11px] font-mono text-[var(--md-on-surface-variant)]">
                {futureProjection.totalDistributionEventsCount} scheduled distributions
              </p>
            </div>

            <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
              <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                Projected Monthly Average
              </span>
              <p
                data-testid="projected-monthly-dividend-avg"
                className="font-mono tabular-nums text-lg font-bold"
              >
                {fmtVal(futureProjection.projectedMonthlyAverage)}/mo
              </p>
              <p className="text-[11px] font-mono text-[var(--md-on-surface-variant)]">
                Next 3 Months: {fmtVal(futureProjection.projectedNextQuarterIncome)}
              </p>
            </div>

            <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
              <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                Monthly &amp; Quarterly Schedules
              </span>
              <p className="font-mono tabular-nums text-lg font-bold text-[var(--md-primary)]">
                {futureProjection.byFrequency.monthly.count} Monthly ·{' '}
                {futureProjection.byFrequency.quarterly.count} Quarterly
              </p>
              <p className="text-[11px] font-mono text-[var(--md-on-surface-variant)]">
                Mo: {fmtVal(futureProjection.byFrequency.monthly.annualTotal)}/yr · Qtr:{' '}
                {fmtVal(futureProjection.byFrequency.quarterly.annualTotal)}/yr
              </p>
            </div>

            <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
              <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                Annual &amp; Semi-Annual Schedules
              </span>
              <p className="font-mono tabular-nums text-lg font-bold">
                {futureProjection.byFrequency.annual.count} Annual ·{' '}
                {futureProjection.byFrequency.semi_annual.count} Semi-Annual
              </p>
              <p className="text-[11px] font-mono text-[var(--md-on-surface-variant)]">
                DRIP {fmtVal(futureProjection.projectedDripTotal)} · Cash{' '}
                {fmtVal(futureProjection.projectedCashTotal)}
              </p>
            </div>
          </div>

          {/* Automated Monthly Income Projection Bar Chart */}
          <div
            data-testid="dividend-projection-monthly-chart"
            className="rounded-[18px] border border-[var(--md-outline-variant)] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-[var(--md-on-surface)]">
                  Automated Monthly Dividend Cash Flow Projection ({futureProjection.monthlyBuckets[0]?.label} -{' '}
                  {futureProjection.monthlyBuckets[futureProjection.monthlyBuckets.length - 1]?.label})
                </h4>
                <p className="text-xs text-[var(--md-on-surface-variant)]">
                  Projected monthly inflows generated automatically from each asset&apos;s recurring payment frequency and next scheduled distribution date.
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="w-3 h-3 rounded-sm bg-[var(--md-primary)] inline-block" />
                  DRIP Reinvested
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="w-3 h-3 rounded-sm bg-emerald-600 inline-block" />
                  Cash Payout
                </span>
              </div>
            </div>

            <div className="grid grid-cols-6 sm:grid-cols-12 gap-2 pt-3 items-end min-h-[168px]">
              {futureProjection.monthlyBuckets.slice(0, 12).map((bucket) => {
                const dripRatio =
                  bucket.totalAmount > 0 ? (bucket.dripAmount / bucket.totalAmount) * 100 : 0;
                const cashRatio = 100 - dripRatio;
                return (
                  <div
                    key={bucket.monthKey}
                    data-testid={`projection-month-col-${bucket.monthKey}`}
                    className="flex flex-col items-center gap-1.5"
                  >
                    <span className="text-[10px] font-mono tabular-nums font-semibold text-[var(--md-on-surface-variant)]">
                      {bucket.totalAmount > 0 ? fmtVal(bucket.totalAmount) : '$0'}
                    </span>
                    <div className="w-full h-28 rounded-lg bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] flex flex-col justify-end p-1">
                      {bucket.totalAmount > 0 ? (
                        <div
                          style={{ height: `${bucket.barHeightPct}%` }}
                          className="w-full rounded-md overflow-hidden flex flex-col justify-end transition-all duration-300"
                          title={`${bucket.label}: ${fmtVal(bucket.totalAmount)} (${bucket.distributions.map((d) => d.symbol).join(', ')})`}
                        >
                          {bucket.cashAmount > 0 && (
                            <div
                              style={{ height: `${cashRatio}%` }}
                              className="w-full bg-emerald-600"
                            />
                          )}
                          {bucket.dripAmount > 0 && (
                            <div
                              style={{ height: `${dripRatio}%` }}
                              className="w-full bg-[var(--md-primary)]"
                            />
                          )}
                        </div>
                      ) : (
                        <div className="w-full h-1 rounded bg-[var(--md-outline-variant)]" />
                      )}
                    </div>
                    <span className="text-[11px] font-mono font-semibold text-[var(--md-on-surface)]">
                      {bucket.shortMonth}
                    </span>
                    <span className="text-[10px] font-mono text-[var(--md-on-surface-variant)] truncate max-w-full">
                      {bucket.distributions.length > 0
                        ? bucket.distributions.map((d) => d.symbol).join('·')
                        : ' -- '}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Per-Asset Recurring Dividend Schedule Manager Table */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-[var(--md-on-surface)]">
                Asset Recurring Dividend Schedules
              </h4>
              <span className="text-xs text-[var(--md-on-surface-variant)]">
                Change payment frequency (Monthly, Quarterly, Semi-Annual, Annually) to update projections
              </span>
            </div>

            <div className="overflow-x-auto">
              <table
                data-testid="dividend-recurring-schedules-table"
                className="w-full text-left border-collapse text-sm"
              >
                <thead>
                  <tr className="border-b border-[var(--md-outline-variant)] text-[11px] font-semibold text-[var(--md-on-surface-variant)]">
                    <th className="py-2.5 pr-3 min-w-[200px]">Asset &amp; Settlement Account</th>
                    <th className="py-2.5 px-2.5">Payment Frequency</th>
                    <th className="py-2.5 px-2.5 text-right">Amount / Payout</th>
                    <th className="py-2.5 px-2.5 text-right">Projected Annual Income</th>
                    <th className="py-2.5 px-2.5">Next Payout Date &amp; Mode</th>
                    <th className="py-2.5 pl-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--md-outline-variant)]">
                  {(dividendSchedules ?? []).map((sched) => {
                    const periods = getFrequencyPeriodsPerYear(sched.frequency);
                    const annualIncome =
                      Math.round(sched.amountPerDistribution * periods * 100) / 100;
                    const accountName =
                      db.accounts.find((a) => a.id === sched.accountId)?.name ?? 'Savings';

                    return (
                      <tr
                        key={sched.id}
                        data-testid={`dividend-schedule-row-${sched.symbol}`}
                        className={`hover:bg-[var(--md-surface-container-low)] transition-colors ${
                          !sched.active ? 'opacity-60' : ''
                        }`}
                      >
                        <td className="py-3 pr-3 min-w-[200px]">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-sm">{sched.symbol}</span>
                            <span className="text-xs text-[var(--md-on-surface-variant)] truncate">
                              {sched.assetName}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                            Account: {accountName}
                            {sched.lastLoggedDate ? ` · Last logged ${sched.lastLoggedDate}` : ''}
                          </p>
                        </td>

                        <td className="py-3 px-2.5 whitespace-nowrap">
                          <select
                            aria-label={`Schedule frequency for ${sched.symbol}`}
                            data-testid={`schedule-frequency-select-${sched.symbol}`}
                            value={sched.frequency}
                            onChange={(e) =>
                              handleQuickFrequencyChange(
                                sched.symbol,
                                e.target.value as Exclude<DividendFrequency, 'special'>
                              )
                            }
                            className="m3-input px-2.5 py-1 text-xs font-semibold"
                          >
                            {RECURRING_DIVIDEND_FREQUENCIES.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.label}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-3 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="font-semibold">
                            {fmtVal(sched.amountPerDistribution)}
                          </div>
                          <div className="text-[11px] text-[var(--md-on-surface-variant)]">
                            {periods}x per year
                          </div>
                        </td>

                        <td className="py-3 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                          <div
                            data-testid={`schedule-annual-projection-${sched.symbol}`}
                            className="font-bold text-emerald-700 dark:text-emerald-400"
                          >
                            {fmtVal(annualIncome)}/yr
                          </div>
                          <div className="text-[11px] text-[var(--md-on-surface-variant)]">
                            {fmtVal(annualIncome / 12)}/mo avg
                          </div>
                        </td>

                        <td className="py-3 px-2.5 whitespace-nowrap">
                          <div
                            data-testid={`schedule-next-date-${sched.symbol}`}
                            className="font-mono text-xs font-semibold"
                          >
                            {sched.nextPaymentDate}
                          </div>
                          <div className="text-[11px] text-[var(--md-on-surface-variant)]">
                            {sched.reinvested ? 'DRIP Reinvested' : 'Cash Payout'} ·{' '}
                            {sched.active ? 'Active' : 'Paused'}
                          </div>
                        </td>

                        <td className="py-3 pl-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              data-testid={`execute-schedule-payout-${sched.symbol}`}
                              onClick={() => handleExecuteSchedulePayout(sched)}
                              className="m3-btn-tonal px-2.5 py-1 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                              title="Record this scheduled payout now and advance next payment date"
                            >
                              <Play className="w-3 h-3" />
                              Record Payout
                            </button>

                            <button
                              type="button"
                              data-testid={`edit-schedule-btn-${sched.symbol}`}
                              onClick={() => openScheduleModal(sched)}
                              aria-label={`Edit ${sched.symbol} dividend schedule`}
                              className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleDividendScheduleActive(sched.id)}
                              aria-label={`Toggle ${sched.symbol} schedule active`}
                              className="text-[11px] font-semibold text-[var(--md-primary)] hover:underline px-1.5"
                            >
                              {sched.active ? 'Pause' : 'Resume'}
                            </button>

                            <button
                              type="button"
                              onClick={() => deleteDividendSchedule(sched.id)}
                              aria-label={`Delete ${sched.symbol} dividend schedule`}
                              className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-700 dark:hover:text-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Upcoming Projected Distributions Timeline */}
          <div className="space-y-2.5 pt-2 border-t border-[var(--md-outline-variant)]">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-[var(--md-on-surface)]">
                Upcoming Projected Dividend Distributions Timeline
              </h4>
              <span className="text-xs text-[var(--md-on-surface-variant)]">
                Next {Math.min(8, futureProjection.upcomingDistributions.length)} of{' '}
                {futureProjection.upcomingDistributions.length} projected events
              </span>
            </div>

            <div
              data-testid="upcoming-dividend-timeline"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5"
            >
              {futureProjection.upcomingDistributions.slice(0, 8).map((dist) => (
                <div
                  key={dist.id}
                  className="rounded-xl border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold">{dist.symbol}</span>
                      <span className="text-[11px] text-[var(--md-on-surface-variant)] capitalize">
                        · {dist.frequency.replace(/_/g, '-')}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-[var(--md-on-surface-variant)] mt-0.5">
                      {dist.paymentDate} · {dist.reinvested ? 'DRIP' : 'Cash'}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                    +{fmtVal(dist.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: STANDALONE INTERACTIVE DIVIDEND YIELD CALCULATOR               */}
      {/* ===================================================================== */}
      {activeTab === 'calculator' && (
        <div
          data-testid="dividend-yield-calculator-panel"
          className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[var(--md-primary)]" />
            <h3 className="font-display text-sm font-bold">
              Interactive Asset Dividend Yield &amp; Yield-on-Cost Calculator
            </h3>
          </div>
          <p className="text-xs text-[var(--md-on-surface-variant)]">
            Model any stock, ETF, bond, or real estate asset to compute its exact annualized dividend yield, yield on cost, and passive cash flow schedule.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <div>
              <label htmlFor="calc-share-price" className="block text-xs font-medium mb-1">
                Current Share / Unit Price ({baseCurrency})
              </label>
              <input
                id="calc-share-price"
                data-testid="calc-share-price-input"
                type="number"
                step="0.01"
                min="0.01"
                value={calcSharePrice}
                onChange={(e) => setCalcSharePrice(e.target.value)}
                className="m3-input w-full px-3 py-2 text-xs font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="calc-div-per-period" className="block text-xs font-medium mb-1">
                Dividend per Payout ({baseCurrency})
              </label>
              <input
                id="calc-div-per-period"
                data-testid="calc-dividend-per-period-input"
                type="number"
                step="0.01"
                min="0"
                value={calcDividendPerPeriod}
                onChange={(e) => setCalcDividendPerPeriod(e.target.value)}
                className="m3-input w-full px-3 py-2 text-xs font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="calc-frequency" className="block text-xs font-medium mb-1">
                Payout Frequency
              </label>
              <select
                id="calc-frequency"
                data-testid="calc-frequency-select"
                value={calcFrequency}
                onChange={(e) => setCalcFrequency(e.target.value as DividendFrequency)}
                className="m3-input w-full px-3 py-2 text-xs"
              >
                {DIVIDEND_FREQUENCIES.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="calc-shares" className="block text-xs font-medium mb-1">
                Shares / Units Held
              </label>
              <input
                id="calc-shares"
                data-testid="calc-shares-input"
                type="number"
                step="any"
                min="0"
                value={calcShares}
                onChange={(e) => setCalcShares(e.target.value)}
                className="m3-input w-full px-3 py-2 text-xs font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="calc-cost-basis" className="block text-xs font-medium mb-1">
                Avg Cost Basis / Share ({baseCurrency})
              </label>
              <input
                id="calc-cost-basis"
                data-testid="calc-cost-basis-input"
                type="number"
                step="0.01"
                min="0.01"
                value={calcCostBasisPerShare}
                onChange={(e) => setCalcCostBasisPerShare(e.target.value)}
                className="m3-input w-full px-3 py-2 text-xs font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--md-outline-variant)]">
            <div>
              <span className="text-[11px] text-[var(--md-on-surface-variant)]">
                Calculated Dividend Yield
              </span>
              <p
                data-testid="calc-result-yield-pct"
                className="font-mono tabular-nums text-lg font-bold text-[var(--md-primary)] mt-0.5"
              >
                {standaloneCalc.dividendYieldPct.toFixed(2)}%
              </p>
            </div>

            <div>
              <span className="text-[11px] text-[var(--md-on-surface-variant)]">
                Calculated Yield on Cost
              </span>
              <p
                data-testid="calc-result-yoc-pct"
                className="font-mono tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-0.5"
              >
                {standaloneCalc.yieldOnCostPct.toFixed(2)}%
              </p>
            </div>

            <div>
              <span className="text-[11px] text-[var(--md-on-surface-variant)]">
                Annual Dividend Income
              </span>
              <p
                data-testid="calc-result-annual-income"
                className="font-mono tabular-nums text-lg font-bold mt-0.5"
              >
                {fmtVal(standaloneCalc.totalAnnualDividendIncome)}/yr
              </p>
            </div>

            <div>
              <span className="text-[11px] text-[var(--md-on-surface-variant)]">
                Monthly Equivalent
              </span>
              <p className="font-mono tabular-nums text-lg font-bold mt-0.5">
                {fmtVal(standaloneCalc.monthlyEquivalentIncome)}/mo
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Log Incoming Dividend Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Log Incoming Dividend Payment"
        subtitle="Record a dividend distribution from an investment asset and update your total portfolio dividend yield"
        maxWidth="md"
      >
        <form onSubmit={handleLogDividendSubmit} className="space-y-4">
          <div>
            <label htmlFor="div-asset-select" className="block text-xs font-medium mb-1">
              Select Portfolio Asset or Custom Ticker
            </label>
            <select
              id="div-asset-select"
              data-testid="dividend-asset-select"
              value={selectedAssetKey}
              onChange={(e) => setSelectedAssetKey(e.target.value)}
              className="m3-input w-full px-3.5 py-2 text-sm"
            >
              {(db.investments ?? []).map((inv) => (
                <option key={inv.id} value={inv.symbol}>
                  {inv.symbol} -- {inv.name} ({inv.shares} shares · {fmtVal(inv.currentValue)})
                </option>
              ))}
              <option value="CUSTOM">Custom Dividend-Paying Asset / Ticker…</option>
            </select>
          </div>

          {selectedAssetKey === 'CUSTOM' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="div-custom-symbol" className="block text-xs font-medium mb-1">
                  Ticker Symbol
                </label>
                <input
                  id="div-custom-symbol"
                  data-testid="dividend-custom-symbol-input"
                  type="text"
                  value={customSymbolInput}
                  onChange={(e) => setCustomSymbolInput(e.target.value.toUpperCase())}
                  placeholder="e.g. SCHD, O, AAPL"
                  className="m3-input w-full px-3.5 py-2 text-sm font-mono uppercase"
                />
              </div>

              <div>
                <label htmlFor="div-custom-name" className="block text-xs font-medium mb-1">
                  Asset Name
                </label>
                <input
                  id="div-custom-name"
                  data-testid="dividend-custom-name-input"
                  type="text"
                  value={customAssetNameInput}
                  onChange={(e) => setCustomAssetNameInput(e.target.value)}
                  placeholder="e.g. Schwab US Dividend Equity ETF"
                  className="m3-input w-full px-3.5 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="div-amount" className="block text-xs font-medium mb-1">
                Gross Dividend Amount ({baseCurrency})
              </label>
              <input
                id="div-amount"
                data-testid="dividend-amount-input"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="div-tax" className="block text-xs font-medium mb-1">
                Withholding Tax ({baseCurrency})
              </label>
              <input
                id="div-tax"
                data-testid="dividend-tax-input"
                type="number"
                step="0.01"
                min="0"
                value={taxWithheldInput}
                onChange={(e) => setTaxWithheldInput(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="div-date" className="block text-xs font-medium mb-1">
                Distribution Date
              </label>
              <input
                id="div-date"
                data-testid="dividend-date-input"
                type="date"
                required
                value={paymentDateInput}
                onChange={(e) => setPaymentDateInput(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="div-freq" className="block text-xs font-medium mb-1">
                Distribution Frequency
              </label>
              <select
                id="div-freq"
                data-testid="dividend-frequency-select"
                value={frequencyInput}
                onChange={(e) => setFrequencyInput(e.target.value as DividendFrequency)}
                className="m3-input w-full px-3.5 py-2 text-sm"
              >
                {DIVIDEND_FREQUENCIES.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="div-account" className="block text-xs font-medium mb-1">
                Settlement Account
              </label>
              <select
                id="div-account"
                value={accountIdInput}
                onChange={(e) => setAccountIdInput(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm"
              >
                {db.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="div-notes" className="block text-xs font-medium mb-1">
                Distribution Notes (Optional)
              </label>
              <input
                id="div-notes"
                type="text"
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                placeholder="e.g. Q4 2026 distribution"
                className="m3-input w-full px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          {/* Live Yield Preview Box inside Modal */}
          <div className="rounded-[16px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-3.5 grid grid-cols-3 gap-2 text-xs">
            <div>
              <span className="text-[var(--md-on-surface-variant)]">Net Payout</span>
              <p className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                {fmtVal(modalYieldPreview.net)}
              </p>
            </div>
            <div>
              <span className="text-[var(--md-on-surface-variant)]">Annualized Run-Rate</span>
              <p className="font-mono tabular-nums font-bold mt-0.5">
                {fmtVal(modalYieldPreview.annualizedFromThisPayout)}/yr
              </p>
            </div>
            <div>
              <span className="text-[var(--md-on-surface-variant)]">Implied Asset Yield</span>
              <p className="font-mono tabular-nums font-bold text-[var(--md-primary)] mt-0.5">
                {modalYieldPreview.marketValue > 0
                  ? `${modalYieldPreview.impliedYieldPct.toFixed(2)}% (YoC ${modalYieldPreview.impliedYocPct.toFixed(2)}%)`
                  : 'Custom Holding'}
              </p>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="dividend-drip-checkbox"
                checked={reinvestedInput}
                onChange={(e) => setReinvestedInput(e.target.checked)}
                className="rounded border-[var(--md-outline)]"
              />
              <span className="inline-flex items-center gap-1">
                <RefreshCw className="w-3.5 h-3.5 text-[var(--md-primary)]" />
                DRIP Reinvested (automatically compounds asset cost basis &amp; market value)
              </span>
            </label>

            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="dividend-sync-ledger-checkbox"
                checked={syncToLedgerInput}
                onChange={(e) => setSyncToLedgerInput(e.target.checked)}
                className="rounded border-[var(--md-outline)]"
              />
              <span className="inline-flex items-center gap-1">
                <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                Record incoming dividend payment in the Ledger under &ldquo;Dividends &amp; Yield&rdquo;
              </span>
            </label>
          </div>

          {formError && (
            <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--md-outline-variant)]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="m3-btn-outlined px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="dividend-modal-save-btn"
              className="m3-btn-filled px-5 py-2 text-xs font-semibold"
            >
              Save Dividend Payment
            </button>
          </div>
        </form>
      </Modal>

      {/* Configure Recurring Dividend Schedule Modal */}
      <Modal
        open={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        title="Configure Recurring Dividend Schedule"
        subtitle="Define payment frequency (monthly, quarterly, semi-annual, annually) and projected payout amount to automate future dividend projections"
        maxWidth="md"
      >
        <form onSubmit={handleSaveScheduleSubmit} className="space-y-4">
          <div>
            <label htmlFor="sched-asset-select" className="block text-xs font-medium mb-1">
              Select Portfolio Asset or Custom Ticker
            </label>
            <select
              id="sched-asset-select"
              data-testid="schedule-modal-asset-select"
              value={schedAssetKey}
              onChange={(e) => setSchedAssetKey(e.target.value)}
              className="m3-input w-full px-3.5 py-2 text-sm"
            >
              {(db.investments ?? []).map((inv) => (
                <option key={inv.id} value={inv.symbol}>
                  {inv.symbol} -- {inv.name} ({inv.shares} shares · {fmtVal(inv.currentValue)})
                </option>
              ))}
              <option value="CUSTOM">Custom Dividend-Paying Asset / Ticker…</option>
            </select>
          </div>

          {schedAssetKey === 'CUSTOM' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sched-custom-symbol" className="block text-xs font-medium mb-1">
                  Ticker Symbol
                </label>
                <input
                  id="sched-custom-symbol"
                  data-testid="schedule-custom-symbol-input"
                  type="text"
                  value={schedCustomSymbol}
                  onChange={(e) => setSchedCustomSymbol(e.target.value.toUpperCase())}
                  placeholder="e.g. SCHD, O, JEPI"
                  className="m3-input w-full px-3.5 py-2 text-sm font-mono uppercase"
                />
              </div>

              <div>
                <label htmlFor="sched-custom-name" className="block text-xs font-medium mb-1">
                  Asset Name
                </label>
                <input
                  id="sched-custom-name"
                  data-testid="schedule-custom-name-input"
                  type="text"
                  value={schedCustomName}
                  onChange={(e) => setSchedCustomName(e.target.value)}
                  placeholder="e.g. Realty Income Corp"
                  className="m3-input w-full px-3.5 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sched-freq-select" className="block text-xs font-medium mb-1">
                Payment Frequency
              </label>
              <select
                id="sched-freq-select"
                data-testid="schedule-modal-frequency-select"
                value={schedFrequency}
                onChange={(e) =>
                  setSchedFrequency(e.target.value as Exclude<DividendFrequency, 'special'>)
                }
                className="m3-input w-full px-3.5 py-2 text-sm"
              >
                {RECURRING_DIVIDEND_FREQUENCIES.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sched-amount" className="block text-xs font-medium mb-1">
                Expected Payout per Distribution ({baseCurrency})
              </label>
              <input
                id="sched-amount"
                data-testid="schedule-modal-amount-input"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={schedAmountInput}
                onChange={(e) => setSchedAmountInput(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sched-next-date" className="block text-xs font-medium mb-1">
                Next Scheduled Payment Date
              </label>
              <input
                id="sched-next-date"
                data-testid="schedule-modal-next-date-input"
                type="date"
                required
                value={schedNextDateInput}
                onChange={(e) => setSchedNextDateInput(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="sched-account" className="block text-xs font-medium mb-1">
                Settlement Account
              </label>
              <select
                id="sched-account"
                value={schedAccountId}
                onChange={(e) => setSchedAccountId(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm"
              >
                {db.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-[16px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-3.5 grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-[var(--md-on-surface-variant)]">
                Projected Annual Income
              </span>
              <p
                data-testid="schedule-modal-annual-preview"
                className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 mt-0.5"
              >
                {fmtVal(
                  (Math.max(0, Number(schedAmountInput) || 0)) *
                    getFrequencyPeriodsPerYear(schedFrequency)
                )}
                /yr
              </p>
            </div>
            <div>
              <span className="text-[var(--md-on-surface-variant)]">
                Monthly Cash Flow Equivalent
              </span>
              <p className="font-mono tabular-nums font-bold mt-0.5">
                {fmtVal(
                  ((Math.max(0, Number(schedAmountInput) || 0)) *
                    getFrequencyPeriodsPerYear(schedFrequency)) /
                    12
                )}
                /mo
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
            <input
              type="checkbox"
              data-testid="schedule-modal-drip-checkbox"
              checked={schedReinvested}
              onChange={(e) => setSchedReinvested(e.target.checked)}
              className="rounded border-[var(--md-outline)]"
            />
            <span>DRIP Reinvested (automatically compounds future dividend projections)</span>
          </label>

          {schedFormError && (
            <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              {schedFormError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--md-outline-variant)]">
            <button
              type="button"
              onClick={() => setScheduleModalOpen(false)}
              className="m3-btn-outlined px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="schedule-modal-save-btn"
              className="m3-btn-filled px-5 py-2 text-xs font-semibold"
            >
              Save Recurring Schedule
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
