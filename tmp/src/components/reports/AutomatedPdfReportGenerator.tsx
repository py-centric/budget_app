import React, { useMemo, useState } from 'react';
import { FileDown, CheckCircle2, FileText, TrendingUp, BarChart3, Layers } from 'lucide-react';
import {
  compileFinancialReportPacket,
  downloadAutomatedFinancialPdfReport,
  type FinancialReportOptions,
} from '../../domain/financialPdfReport';
import type { ForecastScenario } from '../../domain/cashFlowForecast';
import { formatMoney } from '../../domain/financeEngine';
import { useBudgetStore } from '../../store/useBudgetStore';
import { useI18n } from '../../hooks/useI18n';

interface AutomatedPdfReportGeneratorProps {
  currency: string;
  scope: 'active' | 'all';
  onScopeChange: (scope: 'active' | 'all') => void;
}

export function AutomatedPdfReportGenerator({
  currency,
  scope,
  onScopeChange,
}: AutomatedPdfReportGeneratorProps) {
  const { db, settings } = useBudgetStore();
  const { t } = useI18n();

  const activeBudget = db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];
  const [reportTitle, setReportTitle] = useState(
    `Executive Financial Report -- ${activeBudget?.name ?? 'Monthly Brief'}`
  );
  const [scenario, setScenario] = useState<ForecastScenario>('baseline');
  const [includeMonthlySummary, setIncludeMonthlySummary] = useState(true);
  const [includeCashFlowTrends, setIncludeCashFlowTrends] = useState(true);
  const [includeNetWorthChart, setIncludeNetWorthChart] = useState(true);
  const [includeCategoryAndPeriods, setIncludeCategoryAndPeriods] = useState(true);
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const reportOptions: FinancialReportOptions = useMemo(
    () => ({
      reportTitle,
      scope,
      forecastScenario: scenario,
      includeMonthlySummary,
      includeCashFlowTrends,
      includeNetWorthChart,
      includeCategoryAndPeriods,
      generatedDate: '2026-11-23',
    }),
    [
      reportTitle,
      scope,
      scenario,
      includeMonthlySummary,
      includeCashFlowTrends,
      includeNetWorthChart,
      includeCategoryAndPeriods,
    ]
  );

  const previewPacket = useMemo(
    () => compileFinancialReportPacket(db, settings, reportOptions),
    [db, settings, reportOptions]
  );

  const canGenerate = previewPacket.includedSectionsCount > 0;

  const handleGeneratePdf = () => {
    if (!canGenerate) {
      setStatusMessage({ ok: false, text: t('reports.pdf.selectSectionWarning') });
      return;
    }
    const { packet, fileName } = downloadAutomatedFinancialPdfReport(db, settings, reportOptions);
    setStatusMessage({
      ok: true,
      text: t('reports.pdf.generatedFeedback', {
        fileName,
        pages: packet.estimatedPageCount,
        sections: packet.includedSectionsCount,
        currency: packet.currency,
      }),
    });
  };

  return (
    <section
      aria-label={t('reports.pdf.title')}
      data-testid="automated-pdf-generator"
      className="m3-card p-6 sm:p-7 space-y-6"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[var(--md-outline-variant)] pb-5">
        <div className="space-y-1 max-w-2xl">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            PDF · {t('reports.pdf.estimatedPages', { count: previewPacket.estimatedPageCount })} ·{' '}
            {previewPacket.currency}
          </p>
          <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight">
            {t('reports.pdf.title')}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
            {t('reports.pdf.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={handleGeneratePdf}
          disabled={!canGenerate}
          className="m3-btn-filled px-5 py-2.5 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <FileDown className="w-4 h-4 shrink-0" />
          {t('reports.pdf.generateBtn')}
        </button>
      </div>

      {/* Configuration & Live Preview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Configuration Controls */}
        <div className="lg:col-span-6 space-y-4">
          <div>
            <label
              htmlFor="pdf-report-title"
              className="block text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1.5"
            >
              {t('reports.pdf.reportTitleLabel')}
            </label>
            <input
              id="pdf-report-title"
              type="text"
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
              className="m3-input w-full px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1.5">
                {t('reports.pdf.scopeLabel')}
              </span>
              <div className="m3-segmented inline-flex">
                <button
                  type="button"
                  onClick={() => onScopeChange('active')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                    scope === 'active'
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {t('reports.currentMonth')}
                </button>
                <button
                  type="button"
                  onClick={() => onScopeChange('all')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                    scope === 'all'
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {t('reports.allPeriods', { count: db.budgets.length })}
                </button>
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[var(--md-on-surface-variant)] mb-1.5">
                {t('reports.pdf.scenarioLabel')}
              </span>
              <div className="m3-segmented inline-flex">
                {(['conservative', 'baseline', 'growth'] as ForecastScenario[]).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setScenario(sc)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-full capitalize whitespace-nowrap transition-colors ${
                      scenario === sc
                        ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                        : 'text-[var(--md-on-surface-variant)]'
                    }`}
                  >
                    {sc}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-2 space-y-2">
            <p className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
              {t('reports.pdf.sectionsLabel')}
            </p>
            <div className="divide-y divide-[var(--md-outline-variant)] border border-[var(--md-outline-variant)] rounded-[18px] bg-[var(--md-surface-container-low)]/50">
              <label className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm cursor-pointer">
                <span className="inline-flex items-center gap-2 font-medium">
                  <FileText className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0" />
                  {t('reports.pdf.sectionSummary')}
                </span>
                <input
                  type="checkbox"
                  checked={includeMonthlySummary}
                  onChange={(e) => setIncludeMonthlySummary(e.target.checked)}
                  className="w-4 h-4 accent-[var(--md-primary)] shrink-0"
                />
              </label>

              <label className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm cursor-pointer">
                <span className="inline-flex items-center gap-2 font-medium">
                  <BarChart3 className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0" />
                  {t('reports.pdf.sectionCashFlow')}
                </span>
                <input
                  type="checkbox"
                  checked={includeCashFlowTrends}
                  onChange={(e) => setIncludeCashFlowTrends(e.target.checked)}
                  className="w-4 h-4 accent-[var(--md-primary)] shrink-0"
                />
              </label>

              <label className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm cursor-pointer">
                <span className="inline-flex items-center gap-2 font-medium">
                  <TrendingUp className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0" />
                  {t('reports.pdf.sectionNetWorth')}
                </span>
                <input
                  type="checkbox"
                  checked={includeNetWorthChart}
                  onChange={(e) => setIncludeNetWorthChart(e.target.checked)}
                  className="w-4 h-4 accent-[var(--md-primary)] shrink-0"
                />
              </label>

              <label className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm cursor-pointer">
                <span className="inline-flex items-center gap-2 font-medium">
                  <Layers className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0" />
                  {t('reports.pdf.sectionCategories')}
                </span>
                <input
                  type="checkbox"
                  checked={includeCategoryAndPeriods}
                  onChange={(e) => setIncludeCategoryAndPeriods(e.target.checked)}
                  className="w-4 h-4 accent-[var(--md-primary)] shrink-0"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Right: Live Compiled Packet Preview */}
        <div className="lg:col-span-6 rounded-[22px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2 border-b border-[var(--md-outline-variant)] pb-3">
            <div>
              <h3 className="font-display text-sm font-bold">{t('reports.pdf.previewTitle')}</h3>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5 truncate">
                {previewPacket.scopeLabel} · {previewPacket.generatedDate}
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs font-semibold text-[var(--md-primary)] whitespace-nowrap">
              {t('reports.pdf.estimatedPages', { count: previewPacket.estimatedPageCount })}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                {t('reports.pdf.monthlyIncome')}
              </p>
              <p className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                {formatMoney(previewPacket.summary.actualIncome, currency)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                {t('reports.pdf.monthlyExpense')}
              </p>
              <p className="font-mono tabular-nums text-sm font-bold mt-0.5">
                {formatMoney(previewPacket.summary.actualExpense, currency)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                {t('reports.pdf.savingsRate')}
              </p>
              <p className="font-mono tabular-nums text-sm font-bold mt-0.5">
                {previewPacket.summary.savingsRate.toFixed(1)}%
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                {t('reports.pdf.forecast6mNet')}
              </p>
              <p
                className={`font-mono tabular-nums text-sm font-bold mt-0.5 ${
                  previewPacket.cashFlow.totalProjectedNet >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {formatMoney(previewPacket.cashFlow.totalProjectedNet, currency)}
              </p>
            </div>
            <div className="col-span-2">
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                {t('reports.pdf.netWorthLatest')}
              </p>
              <p className="font-mono tabular-nums text-sm font-bold text-[var(--md-primary)] mt-0.5">
                {formatMoney(previewPacket.netWorth.latestNetWorth, currency)}
                <span className="text-xs font-normal text-[var(--md-on-surface-variant)] ml-2">
                  ({previewPacket.netWorth.periodChange >= 0 ? '+' : ''}
                  {previewPacket.netWorth.periodChangePct.toFixed(1)}%)
                </span>
              </p>
            </div>
          </div>

          {/* Vector Chart Readiness Summary */}
          <div className="pt-3 border-t border-[var(--md-outline-variant)] space-y-1.5 text-xs text-[var(--md-on-surface-variant)]">
            <div className="flex items-center justify-between gap-2">
              <span>{t('reports.pdf.sectionCashFlow')}</span>
              <span className="font-mono tabular-nums text-[var(--md-on-surface)]">
                {includeCashFlowTrends
                  ? t('reports.pdf.cashFlowPoints', {
                      hist: previewPacket.cashFlow.historicalCount,
                      fc: previewPacket.cashFlow.forecastCount,
                    })
                  : ' -- '}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>{t('reports.pdf.sectionNetWorth')}</span>
              <span className="font-mono tabular-nums text-[var(--md-on-surface)]">
                {includeNetWorthChart
                  ? t('reports.pdf.netWorthSnapshots', {
                      count: previewPacket.netWorth.points.length,
                    })
                  : ' -- '}
              </span>
            </div>
          </div>
        </div>
      </div>

      {statusMessage && (
        <p
          role="status"
          className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
            statusMessage.ok
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-rose-700 dark:text-rose-400'
          }`}
        >
          {statusMessage.ok && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          {statusMessage.text}
        </p>
      )}
    </section>
  );
}
