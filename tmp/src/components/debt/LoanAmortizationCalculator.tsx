import React, { useMemo, useState } from 'react';
import { Calculator, Download, Plus, CheckCircle2 } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Loan } from '../../domain/types';
import { formatMoney, type DebtItemInput } from '../../domain/financeEngine';
import {
  buildAmortizationScheduleCsv,
  buildAmortizationVsDebtPlanComparison,
} from '../../domain/loanAmortization';
import { exportCsvTextFile } from '../../utils/fileExporters';
import { useBudgetStore } from '../../store/useBudgetStore';
import { useI18n } from '../../hooks/useI18n';

interface LoanAmortizationCalculatorProps {
  existingDebts: DebtItemInput[];
  existingLoans: Loan[];
  existingPlanExtraMonthly: number;
  currency: string;
}

function formatMonthsText(months: number): string {
  if (months <= 0) return '0 mo';
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return `${m} mo`;
  if (m === 0) return `${y} yr`;
  return `${y} yr ${m} mo`;
}

export function LoanAmortizationCalculator({
  existingDebts,
  existingLoans,
  existingPlanExtraMonthly,
  currency,
}: LoanAmortizationCalculatorProps) {
  const { addLoan } = useBudgetStore();
  const { t } = useI18n();

  const [selectedLoanId, setSelectedLoanId] = useState<string>('custom');
  const [scenarioName, setScenarioName] = useState('Equipment Expansion Loan');
  const [principalInput, setPrincipalInput] = useState('25000');
  const [rateInput, setRateInput] = useState('6.75');
  const [termUnit, setTermUnit] = useState<'years' | 'months'>('years');
  const [termValue, setTermValue] = useState('5');
  const [extraPaymentInput, setExtraPaymentInput] = useState('0');
  const [chartMode, setChartMode] = useState<'overlay' | 'combined'>('overlay');
  const [scheduleView, setScheduleView] = useState<'yearly' | 'monthly'>('yearly');
  const [feedback, setFeedback] = useState<string | null>(null);

  const handlePrefillLoan = (loanId: string) => {
    setSelectedLoanId(loanId);
    setFeedback(null);
    if (loanId === 'custom') {
      setScenarioName('Equipment Expansion Loan');
      setPrincipalInput('25000');
      setRateInput('6.75');
      setTermUnit('years');
      setTermValue('5');
      setExtraPaymentInput('0');
      return;
    }
    const found = existingLoans.find((l) => l.id === loanId);
    if (found) {
      setScenarioName(found.name);
      setPrincipalInput(String(found.remainingBalance));
      setRateInput(String(found.interestRate));
      setTermUnit('months');
      setTermValue(String(found.termMonths));
      setExtraPaymentInput('0');
    }
  };

  const principal = Math.max(0, Number(principalInput) || 0);
  const annualRatePct = Math.max(0, Math.min(100, Number(rateInput) || 0));
  const rawTerm = Math.max(1, Number(termValue) || 1);
  const termMonths =
    termUnit === 'years' ? Math.min(600, Math.round(rawTerm * 12)) : Math.min(600, Math.round(rawTerm));
  const loanExtraMonthly = Math.max(0, Number(extraPaymentInput) || 0);

  const comparison = useMemo(
    () =>
      buildAmortizationVsDebtPlanComparison({
        loanName: scenarioName,
        principal,
        annualRatePct,
        termMonths,
        loanExtraMonthly,
        existingDebts,
        existingPlanExtraMonthly,
        replaceExistingDebtId: selectedLoanId !== 'custom' ? selectedLoanId : undefined,
      }),
    [
      scenarioName,
      principal,
      annualRatePct,
      termMonths,
      loanExtraMonthly,
      existingDebts,
      existingPlanExtraMonthly,
      selectedLoanId,
    ]
  );

  const { analysis } = comparison;

  const handleAddLoanToPlan = () => {
    if (analysis.principal <= 0 || analysis.baseMonthlyPayment <= 0) return;
    const cleanName = scenarioName.trim() || 'Amortized Loan';
    addLoan({
      name: cleanName,
      lender: 'Amortization Scenario',
      originalPrincipal: analysis.principal,
      remainingBalance: analysis.principal,
      interestRate: analysis.annualRatePct,
      termMonths: analysis.termMonths,
      monthlyPayment: analysis.baseMonthlyPayment,
      startDate: '2026-11-23',
    });
    setFeedback(
      t('debt.amort.addedFeedback', {
        name: cleanName,
        amount: formatMoney(analysis.principal, currency),
      })
    );
  };

  const handleExportScheduleCsv = () => {
    const csv = buildAmortizationScheduleCsv(analysis, currency);
    const slug = (scenarioName.trim() || 'loan').toLowerCase().replace(/[^a-z0-9]+/g, '_');
    exportCsvTextFile(csv, `amortization_${slug}.csv`);
  };

  return (
    <section
      aria-label={t('debt.amort.title')}
      data-testid="loan-amortization-calculator"
      className="m3-card p-6 sm:p-7 space-y-6"
    >
      {/* Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[var(--md-outline-variant)] pb-5">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
            <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight">
              {t('debt.amort.title')}
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
            {t('debt.amort.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportScheduleCsv}
            disabled={analysis.schedule.length === 0}
            className="m3-btn-outlined px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {t('debt.amort.exportCsvBtn')}
          </button>
          <button
            type="button"
            onClick={handleAddLoanToPlan}
            disabled={analysis.principal <= 0}
            className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('debt.amort.addToPlanBtn')}
          </button>
        </div>
      </div>

      {/* Inputs Form Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
        <div className="lg:col-span-4">
          <label htmlFor="amort-prefill" className="block text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1">
            {t('debt.amort.prefillLabel')}
          </label>
          <select
            id="amort-prefill"
            value={selectedLoanId}
            onChange={(e) => handlePrefillLoan(e.target.value)}
            className="m3-input w-full px-3 py-2 text-sm"
          >
            <option value="custom">{t('debt.amort.customLoanOption')}</option>
            {existingLoans.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} ({formatMoney(l.remainingBalance, currency)} @ {l.interestRate}%)
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3">
          <label htmlFor="amort-name" className="block text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1">
            {t('debt.amort.loanNameLabel')}
          </label>
          <input
            id="amort-name"
            type="text"
            value={scenarioName}
            onChange={(e) => setScenarioName(e.target.value)}
            className="m3-input w-full px-3 py-2 text-sm"
          />
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="amort-principal" className="block text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1 whitespace-nowrap">
            {t('debt.amort.principalLabel', { currency })}
          </label>
          <input
            id="amort-principal"
            type="number"
            min={0}
            step={500}
            value={principalInput}
            onChange={(e) => setPrincipalInput(e.target.value)}
            className="m3-input w-full px-3 py-2 text-sm font-mono tabular-nums"
          />
        </div>

        <div className="lg:col-span-3">
          <label htmlFor="amort-rate" className="block text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1 whitespace-nowrap">
            {t('debt.amort.rateLabel')}
          </label>
          <input
            id="amort-rate"
            type="number"
            min={0}
            max={100}
            step={0.1}
            value={rateInput}
            onChange={(e) => setRateInput(e.target.value)}
            className="m3-input w-full px-3 py-2 text-sm font-mono tabular-nums"
          />
        </div>

        <div className="sm:col-span-2 lg:col-span-3">
          <label htmlFor="amort-term" className="block text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1">
            {t('debt.amort.termLabel')}
          </label>
          <div className="flex items-center gap-2">
            <input
              id="amort-term"
              type="number"
              min={1}
              max={termUnit === 'years' ? 50 : 600}
              value={termValue}
              onChange={(e) => setTermValue(e.target.value)}
              className="m3-input flex-1 px-3 py-2 text-sm font-mono tabular-nums"
            />
            <div className="m3-segmented inline-flex shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (termUnit === 'months') {
                    setTermUnit('years');
                    setTermValue(String(Math.max(1, Math.round(rawTerm / 12))));
                  }
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap ${
                  termUnit === 'years'
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                    : 'text-[var(--md-on-surface-variant)]'
                }`}
              >
                {t('debt.amort.termYears')}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (termUnit === 'years') {
                    setTermUnit('months');
                    setTermValue(String(Math.max(1, Math.round(rawTerm * 12))));
                  }
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap ${
                  termUnit === 'months'
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                    : 'text-[var(--md-on-surface-variant)]'
                }`}
              >
                {t('debt.amort.termMonths')}
              </button>
            </div>
          </div>
        </div>

        <div className="sm:col-span-2 lg:col-span-3">
          <label htmlFor="amort-extra" className="block text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1">
            {t('debt.amort.extraLabel', { currency })}
          </label>
          <input
            id="amort-extra"
            type="number"
            min={0}
            step={25}
            value={extraPaymentInput}
            onChange={(e) => setExtraPaymentInput(e.target.value)}
            className="m3-input w-full px-3 py-2 text-sm font-mono tabular-nums"
          />
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-[18px] bg-[var(--md-surface-container-low)] p-4">
          <p className="text-xs text-[var(--md-on-surface-variant)]">{t('debt.amort.monthlyPayment')}</p>
          <p
            data-testid="amort-monthly-payment"
            className="font-mono tabular-nums text-xl font-bold text-[var(--md-primary)] mt-1"
          >
            {formatMoney(analysis.effectiveMonthlyPayment, currency)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)] mt-0.5">
            Base {formatMoney(analysis.baseMonthlyPayment, currency)}
          </p>
        </div>

        <div className="rounded-[18px] bg-[var(--md-surface-container-low)] p-4">
          <p className="text-xs text-[var(--md-on-surface-variant)]">{t('debt.amort.totalInterest')}</p>
          <p
            data-testid="amort-total-interest"
            className="font-mono tabular-nums text-xl font-bold text-amber-700 dark:text-amber-400 mt-1"
          >
            {formatMoney(analysis.totalInterest, currency)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)] mt-0.5">
            {analysis.interestToPrincipalPct.toFixed(1)}% of principal
          </p>
        </div>

        <div className="rounded-[18px] bg-[var(--md-surface-container-low)] p-4">
          <p className="text-xs text-[var(--md-on-surface-variant)]">{t('debt.amort.totalCost')}</p>
          <p className="font-mono tabular-nums text-xl font-bold mt-1">
            {formatMoney(analysis.totalPayment, currency)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)] mt-0.5">
            {formatMoney(analysis.principal, currency)} principal
          </p>
        </div>

        <div className="rounded-[18px] bg-[var(--md-surface-container-low)] p-4">
          <p className="text-xs text-[var(--md-on-surface-variant)]">{t('debt.amort.payoffHorizon')}</p>
          <p className="font-mono tabular-nums text-xl font-bold mt-1">
            {formatMonthsText(analysis.actualPayoffMonths)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)] mt-0.5">
            {analysis.actualPayoffMonths} months
          </p>
        </div>
      </div>

      {analysis.extraMonthlyPayment > 0 && analysis.interestSavedByExtra > 0 && (
        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {t('debt.amort.extraSavedNote', {
            extra: formatMoney(analysis.extraMonthlyPayment, currency),
            saved: formatMoney(analysis.interestSavedByExtra, currency),
            months: analysis.monthsSavedByExtra,
          })}
        </p>
      )}

      {feedback && (
        <p
          role="status"
          className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {feedback}
        </p>
      )}

      {/* Visualization Against Existing Debt Payoff Plans */}
      <div className="space-y-4 pt-2 border-t border-[var(--md-outline-variant)]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold">{t('debt.amort.vsExistingTitle')}</h3>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              {t('debt.amort.vsExistingSubtitle')}
            </p>
          </div>
          <div className="m3-segmented inline-flex self-start">
            <button
              type="button"
              onClick={() => setChartMode('overlay')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                chartMode === 'overlay'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              {t('debt.amort.modeOverlay')}
            </button>
            <button
              type="button"
              onClick={() => setChartMode('combined')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                chartMode === 'combined'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              {t('debt.amort.modeCombined')}
            </button>
          </div>
        </div>

        {/* Impact Summary Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="border border-[var(--md-outline-variant)] rounded-[16px] px-4 py-3 flex items-center justify-between gap-2">
            <span className="text-[var(--md-on-surface-variant)]">
              {t('debt.amort.impactDeltaMonthly')}
            </span>
            <span className="font-mono tabular-nums font-bold">
              {comparison.deltaMonthlyBudget >= 0 ? '+' : ''}
              {formatMoney(comparison.deltaMonthlyBudget, currency)}/mo
            </span>
          </div>
          <div className="border border-[var(--md-outline-variant)] rounded-[16px] px-4 py-3 flex items-center justify-between gap-2">
            <span className="text-[var(--md-on-surface-variant)]">
              {t('debt.amort.impactDeltaInterest')}
            </span>
            <span className="font-mono tabular-nums font-bold">
              {formatMoney(comparison.combinedPlan.avalanche.totalInterestPaid, currency)}
            </span>
          </div>
          <div className="border border-[var(--md-outline-variant)] rounded-[16px] px-4 py-3 flex items-center justify-between gap-2">
            <span className="text-[var(--md-on-surface-variant)]">
              {t('debt.amort.impactDeltaMonths')}
            </span>
            <span className="font-mono tabular-nums font-bold">
              {formatMonthsText(comparison.combinedPlan.avalanche.monthsToPayoff)}
              {comparison.deltaAvalancheMonths !== 0 && (
                <span className="text-[var(--md-on-surface-variant)] font-normal ml-1">
                  ({comparison.deltaAvalancheMonths > 0 ? '+' : ''}
                  {comparison.deltaAvalancheMonths} mo)
                </span>
              )}
            </span>
          </div>
        </div>

        {/* Recharts Comparison LineChart */}
        {comparison.chartData.length <= 1 ? (
          <div className="h-60 rounded-2xl bg-[var(--md-surface-container-low)] flex items-center justify-center text-sm text-[var(--md-on-surface-variant)]">
            Enter a principal greater than zero to visualize the amortization trajectory.
          </div>
        ) : (
          <div className="w-full h-72" data-testid="amortization-vs-plan-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                key={`${chartMode}-${principal}-${annualRatePct}-${termMonths}-${loanExtraMonthly}-${existingDebts.length}`}
                data={comparison.chartData}
                margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="var(--md-outline-variant)"
                  strokeOpacity={0.7}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--md-on-surface-variant)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--md-outline-variant)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{
                    fill: 'var(--md-on-surface-variant)',
                    fontSize: 11,
                    fontFamily: 'var(--font-mono)',
                  }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                  tickFormatter={(v: number) =>
                    v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)
                  }
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--md-surface-card)',
                    borderColor: 'var(--md-outline-variant)',
                    borderRadius: '18px',
                    color: 'var(--md-on-surface)',
                    fontSize: '12px',
                    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)',
                  }}
                  formatter={(value: unknown, name: unknown) => [
                    formatMoney(Number(value ?? 0), currency),
                    String(name ?? ''),
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} iconType="circle" iconSize={8} />
                {chartMode === 'overlay' ? (
                  <>
                    <Line
                      type="monotone"
                      dataKey="modeledLoan"
                      name={scenarioName.trim() || 'Modeled Loan'}
                      stroke="#2554c7"
                      strokeWidth={2.5}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="existingAvalanche"
                      name="Existing Debt Avalanche"
                      stroke="#006c4c"
                      strokeWidth={2}
                      strokeDasharray="5 3"
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="existingSnowball"
                      name="Existing Debt Snowball"
                      stroke="#0284c7"
                      strokeWidth={2}
                      strokeDasharray="2 3"
                      dot={false}
                      isAnimationActive={false}
                    />
                  </>
                ) : (
                  <>
                    <Line
                      type="monotone"
                      dataKey="combinedAvalanche"
                      name="Combined Avalanche (+ Loan)"
                      stroke="#2554c7"
                      strokeWidth={2.5}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="combinedSnowball"
                      name="Combined Snowball (+ Loan)"
                      stroke="#d97706"
                      strokeWidth={2}
                      strokeDasharray="5 3"
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="existingAvalanche"
                      name="Current Plan Baseline (Avalanche)"
                      stroke="#006c4c"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </>
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Repayment Schedule Table */}
      <div className="space-y-3 pt-2 border-t border-[var(--md-outline-variant)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold">{t('debt.amort.scheduleTitle')}</h3>
          <div className="m3-segmented inline-flex self-start">
            <button
              type="button"
              onClick={() => setScheduleView('yearly')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap ${
                scheduleView === 'yearly'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              {t('debt.amort.viewYearly')} ({analysis.yearlySummary.length})
            </button>
            <button
              type="button"
              onClick={() => setScheduleView('monthly')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap ${
                scheduleView === 'monthly'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              {t('debt.amort.viewMonthly')} ({analysis.schedule.length})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-80 overflow-y-auto border border-[var(--md-outline-variant)] rounded-[18px]">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead className="sticky top-0 z-10 bg-[var(--md-surface-container-low)] border-b border-[var(--md-outline-variant)]">
              <tr className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                <th className="py-3 px-4 whitespace-nowrap">{t('debt.amort.colPeriod')}</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">{t('debt.amort.colPayment')}</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">{t('debt.amort.colPrincipal')}</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">{t('debt.amort.colInterest')}</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">{t('debt.amort.colCumInterest')}</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">{t('debt.amort.colBalance')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--md-outline-variant)] font-mono tabular-nums">
              {scheduleView === 'yearly'
                ? analysis.yearlySummary.map((yr) => (
                    <tr key={yr.year} className="hover:bg-[var(--md-surface-container-low)]/60">
                      <td className="py-2.5 px-4 font-sans font-semibold whitespace-nowrap">
                        Year {yr.year} ({yr.monthsCovered} mo)
                      </td>
                      <td className="py-2.5 px-4 text-right">{formatMoney(yr.totalPayment, currency)}</td>
                      <td className="py-2.5 px-4 text-right text-emerald-700 dark:text-emerald-400 font-semibold">
                        {formatMoney(yr.principalPaid, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-amber-700 dark:text-amber-400">
                        {formatMoney(yr.interestPaid, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-[var(--md-on-surface-variant)]">
                        {formatMoney(yr.cumulativeInterest, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold">
                        {formatMoney(yr.endingBalance, currency)}
                      </td>
                    </tr>
                  ))
                : analysis.schedule.map((row) => (
                    <tr key={row.month} className="hover:bg-[var(--md-surface-container-low)]/60">
                      <td className="py-2.5 px-4 font-sans font-medium whitespace-nowrap">
                        Month {row.month}
                      </td>
                      <td className="py-2.5 px-4 text-right">{formatMoney(row.payment, currency)}</td>
                      <td className="py-2.5 px-4 text-right text-emerald-700 dark:text-emerald-400 font-semibold">
                        {formatMoney(row.principal, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-amber-700 dark:text-amber-400">
                        {formatMoney(row.interest, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-[var(--md-on-surface-variant)]">
                        {formatMoney(row.cumulativeInterest, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold">
                        {formatMoney(row.balance, currency)}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
