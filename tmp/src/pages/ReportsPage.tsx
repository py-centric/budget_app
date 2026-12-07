import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, FileSpreadsheet, FileText, Upload, ShieldCheck } from 'lucide-react';
import {
  calculateBudgetSummary,
  convertDisplayValue,
  formatConvertedMoney,
  formatMoney,
  resolveDisplayCurrency,
} from '../domain/financeEngine';
import {
  buildXeroBankStatementCsv,
  createDefaultXeroMappings,
} from '../domain/xeroExport';
import { useBudgetStore } from '../store/useBudgetStore';
import { NetWorthChart } from '../components/Charts';
import { CashFlowForecastD3 } from '../components/charts/CashFlowForecastD3';
import { SpendingTrends } from '../components/charts/SpendingTrends';
import { TagSpendingReport } from '../components/charts/TagSpendingReport';
import { AutomatedPdfReportGenerator } from '../components/reports/AutomatedPdfReportGenerator';
import { CryptoPortfolioTracker } from '../components/wealth/CryptoPortfolioTracker';
import { DividendYieldTracker } from '../components/wealth/DividendYieldTracker';
import { PhysicalAssetsDepreciationTracker } from '../components/wealth/PhysicalAssetsDepreciationTracker';
import { useI18n } from '../hooks/useI18n';
import {
  downloadBackupFile,
  exportCsvTextFile,
  exportLedgerPdf,
  exportTransactionsExcel,
} from '../utils/fileExporters';

export function ReportsPage() {
  const {
    db,
    settings,
    exportTransactionsToCsv,
    exportFullLedgerAuditCsv,
    exportBackupJson,
    restoreBackupJson,
  } = useBudgetStore();
  const { t } = useI18n();
  const [exportScope, setExportScope] = useState<'active' | 'all'>('active');
  const [restoreFeedback, setRestoreFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const activeBudget = db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];
  const baseCurrency = activeBudget?.currency ?? settings.currency;
  const currency = resolveDisplayCurrency(settings, activeBudget);
  const catMap = useMemo(() => new Map(db.categories.map((c) => [c.id, c.name])), [db.categories]);

  const scopedTransactions = useMemo(
    () =>
      exportScope === 'active'
        ? db.transactions.filter((t) => t.budgetId === activeBudget?.id)
        : db.transactions,
    [db.transactions, activeBudget?.id, exportScope]
  );

  const categoryBreakdown = useMemo(() => {
    const summary = calculateBudgetSummary(scopedTransactions);
    const entries = Object.entries(summary.categoryTotals).map(([catId, amount]) => ({
      catId,
      name: catMap.get(catId) ?? 'Other',
      amount: convertDisplayValue(amount, baseCurrency, settings, currency),
    }));
    const total = entries.reduce((s, e) => s + e.amount, 0) || 1;
    return entries
      .sort((a, b) => b.amount - a.amount)
      .map((e) => ({ ...e, pct: Math.round((e.amount / total) * 1000) / 10 }));
  }, [scopedTransactions, catMap, baseCurrency, settings, currency]);

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = restoreBackupJson(text);
    if (res.ok) {
      setRestoreFeedback({ ok: true, text: `Restored backup "${file.name}" after integrity verification.` });
    } else {
      setRestoreFeedback({ ok: false, text: res.errors.join(' ') });
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--md-outline-variant)] pb-5">
        <div>
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            {t('reports.kicker', { currency })}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
            {t('reports.title')}
          </h1>
        </div>
        <div className="m3-segmented inline-flex self-start">
          <button
            type="button"
            onClick={() => setExportScope('active')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
              exportScope === 'active'
                ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                : 'text-[var(--md-on-surface-variant)]'
            }`}
          >
            {activeBudget?.name ?? t('reports.currentMonth')}
          </button>
          <button
            type="button"
            onClick={() => setExportScope('all')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
              exportScope === 'all'
                ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                : 'text-[var(--md-on-surface-variant)]'
            }`}
          >
            {t('reports.allPeriods', { count: db.transactions.length })}
          </button>
        </div>
      </div>

      {/* Automated Financial PDF Report Generator */}
      <AutomatedPdfReportGenerator
        currency={currency}
        scope={exportScope}
        onScopeChange={setExportScope}
      />

      {/* Export & Backup Action Bar */}
      <section className="m3-card p-6 sm:p-7 space-y-4">
        <div className="flex flex-col gap-4">
          <div>
            <h2 className="font-display text-base font-bold">{t('reports.offlineTitle')}</h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              {t('reports.offlineDesc')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                const auditRes = exportFullLedgerAuditCsv({
                  targetCurrency: currency,
                  includePotential: true,
                });
                setRestoreFeedback({
                  ok: true,
                  text: `Exported entire financial ledger (${auditRes.rowCount} audit rows across ${
                    auditRes.stats.dateStart ?? 'start'
                  } to ${auditRes.stats.dateEnd ?? 'present'}) as ${auditRes.fileName}.`,
                });
              }}
              className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export Entire Ledger (Audit CSV)
            </button>
            <button
              type="button"
              onClick={() =>
                exportTransactionsToCsv({
                  transactions: scopedTransactions,
                  fileName: `budget_${exportScope}_${new Date().toISOString().slice(0, 10)}.csv`,
                })
              }
              className="m3-btn-outlined px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export Scoped CSV
            </button>
            <button
              type="button"
              onClick={() =>
                exportTransactionsExcel(
                  scopedTransactions,
                  db,
                  `budget_${exportScope}_${new Date().toISOString().slice(0, 10)}.xlsx`,
                  currency
                )
              }
              className="m3-btn-outlined px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={() =>
                exportLedgerPdf(
                  scopedTransactions,
                  db,
                  exportScope === 'active' ? activeBudget.name : 'All Periods',
                  `budget_report_${exportScope}.pdf`,
                  currency
                )
              }
              className="m3-btn-outlined px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              Export PDF
            </button>
            <button
              type="button"
              onClick={() => {
                const mappings = createDefaultXeroMappings(db.categories);
                const bundle = buildXeroBankStatementCsv(scopedTransactions, db, mappings);
                exportCsvTextFile(bundle.csv, bundle.fileName);
                setRestoreFeedback({
                  ok: true,
                  text: `Exported ${bundle.rows.length} transactions to Xero CSV (${bundle.fileName}).`,
                });
              }}
              className="m3-btn-tonal px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export to Xero
            </button>
            <Link
              to="/accountant"
              className="m3-btn-outlined px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              Accountant Portal
            </Link>
            <button
              type="button"
              onClick={() => downloadBackupFile(exportBackupJson())}
              className="m3-btn-tonal px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Backup JSON
            </button>
            <label className="m3-btn-outlined px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              Restore Backup
              <input type="file" accept=".json" onChange={handleRestoreFile} className="sr-only" />
            </label>
          </div>
        </div>
        {restoreFeedback && (
          <p
            role="status"
            className={`text-xs font-semibold ${
              restoreFeedback.ok
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {restoreFeedback.text}
          </p>
        )}
      </section>

      {/* D3.js 6-Month Historical Cash Flow Forecast */}
      <CashFlowForecastD3 currency={currency} />

      {/* Recharts Monthly Spending Trends by Category */}
      <SpendingTrends currency={currency} />

      {/* Cross-Category Custom Tag Breakdown */}
      <TagSpendingReport
        transactions={scopedTransactions}
        tags={db.tags}
        categories={db.categories}
        currency={currency}
      />

      {/* Cryptocurrency Portfolio & Wealth Sync Tracker */}
      <CryptoPortfolioTracker />

      {/* Wealth Dividend Payments & Total Dividend Yield Tracker */}
      <DividendYieldTracker />

      {/* Physical Assets (Machinery, Vehicles, Equipment) Annual Depreciation Calculator & Recorder */}
      <PhysicalAssetsDepreciationTracker />

      {/* Net Worth & Category Spending */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 m3-card p-6 sm:p-7">
          <div className="flex items-baseline justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-bold">Net Worth Trajectory</h2>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                Historical assets, liabilities, and net worth across recorded snapshots
              </p>
            </div>
            {db.netWorthSnapshots.length > 0 && (
              <span className="font-mono tabular-nums text-base font-bold">
                {formatMoney(
                  db.netWorthSnapshots[db.netWorthSnapshots.length - 1].netWorth,
                  currency
                )}
              </span>
            )}
          </div>
          <NetWorthChart snapshots={db.netWorthSnapshots} currency={currency} />
        </section>

        <section className="m3-card p-6 sm:p-7">
          <h2 className="font-display text-base font-bold mb-4">Actual Spend by Category</h2>
          {categoryBreakdown.length === 0 ? (
            <p className="text-xs text-[var(--md-on-surface-variant)]">
              No actual expenses recorded in this scope.
            </p>
          ) : (
            <div className="space-y-4">
              {categoryBreakdown.map((item) => (
                <div key={item.catId}>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-medium truncate">{item.name}</span>
                    <span className="font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                      {formatMoney(item.amount, currency)} ({item.pct}%)
                    </span>
                  </div>
                  <div className="h-2 bg-[var(--md-surface-container)] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[var(--md-primary)] rounded-full"
                      style={{ width: `${Math.min(100, item.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Period Comparison Table */}
      <section className="m3-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--md-outline-variant)]">
          <h2 className="font-display text-base font-bold">
            Multi-Period Performance Comparison (Planned vs. Actual)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--md-outline-variant)] text-xs font-semibold text-[var(--md-on-surface-variant)] bg-[var(--md-surface-container-low)]">
                <th className="py-3.5 px-5">Budget Period</th>
                <th className="py-3.5 px-4 text-right">Planned Income</th>
                <th className="py-3.5 px-4 text-right">Actual Income</th>
                <th className="py-3.5 px-4 text-right">Planned Expense</th>
                <th className="py-3.5 px-4 text-right">Actual Expense</th>
                <th className="py-3.5 px-4 text-right">Actual Net</th>
                <th className="py-3.5 px-5 text-right">Savings Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--md-outline-variant)] font-mono tabular-nums">
              {[...db.budgets]
                .sort((a, b) => b.year - a.year || b.month - a.month)
                .map((b) => {
                  const sum = calculateBudgetSummary(
                    db.transactions.filter((t) => t.budgetId === b.id)
                  );
                  return (
                    <tr key={b.id} className="hover:bg-[var(--md-surface-container-low)]/60">
                      <td className="py-3.5 px-5 font-sans font-semibold">{b.name}</td>
                      <td className="py-3.5 px-4 text-right text-[var(--md-on-surface-variant)]">
                        {formatConvertedMoney(b.plannedIncome, b.currency, settings, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right text-emerald-700 dark:text-emerald-400 font-semibold">
                        {formatConvertedMoney(sum.actualIncome, b.currency, settings, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right text-[var(--md-on-surface-variant)]">
                        {formatConvertedMoney(b.plannedExpense, b.currency, settings, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {formatConvertedMoney(sum.actualExpense, b.currency, settings, currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold">
                        {formatConvertedMoney(sum.actualNet, b.currency, settings, currency)}
                      </td>
                      <td className="py-3.5 px-5 text-right">{sum.savingsRate.toFixed(1)}%</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
