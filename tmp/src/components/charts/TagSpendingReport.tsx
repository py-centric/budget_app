import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Category, Tag, Transaction } from '../../domain/types';
import { formatMoney, getCurrencyInfo } from '../../domain/financeEngine';
import { calculateTagReport } from '../../domain/tagAnalytics';

interface TagSpendingReportProps {
  transactions: Transaction[];
  tags: Tag[];
  categories: Category[];
  currency: string;
}

export function TagSpendingReport({
  transactions,
  tags,
  categories,
  currency,
}: TagSpendingReportProps) {
  const report = useMemo(
    () => calculateTagReport(transactions, tags, categories, false),
    [transactions, tags, categories]
  );

  const symbol = getCurrencyInfo(currency).symbol;
  const chartRows = report.rows.filter((r) => r.expenseTotal > 0 || r.incomeTotal > 0);

  return (
    <section
      aria-label="Cross-category tag breakdown"
      className="m3-card p-6 sm:p-7 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold">
            Cross-Category Custom Tag Breakdown
          </h2>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
            Aggregates actual expenses and income across every category grouped by custom tag.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-[var(--md-on-surface-variant)]">
          {report.taggedTransactionCount} tagged · {report.untaggedTransactionCount} untagged (
          {formatMoney(report.untaggedExpenseTotal, currency)})
        </div>
      </div>

      {chartRows.length === 0 ? (
        <p className="text-xs text-[var(--md-on-surface-variant)] py-4">
          No tagged transactions found in this period scope yet. Assign custom tags in the Ledger to see cross-category reporting.
        </p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartRows}
                margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                <XAxis dataKey="tagName" tick={{ fontSize: 11 }} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => `${symbol}${Number(v).toLocaleString()}`}
                />
                <Tooltip
                  formatter={(val: unknown) => formatMoney(Number(val) || 0, currency)}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid var(--md-outline-variant)',
                    backgroundColor: 'var(--md-surface)',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="expenseTotal" name="Expenses" radius={[6, 6, 0, 0]}>
                  {chartRows.map((entry) => (
                    <Cell key={entry.tagId} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-7 overflow-x-auto border border-[var(--md-outline-variant)] rounded-2xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--md-surface-container-low)] border-b border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)]">
                  <th className="py-3 px-4">Tag</th>
                  <th className="py-3 px-3">Categories Spanned</th>
                  <th className="py-3 px-3 text-right">Entries</th>
                  <th className="py-3 px-3 text-right">Expenses</th>
                  <th className="py-3 px-3 text-right">Income</th>
                  <th className="py-3 px-4 text-right">Exp. Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--md-outline-variant)]">
                {report.rows.map((row) => (
                  <tr key={row.tagId} className="hover:bg-[var(--md-surface-container-low)]/50">
                    <td className="py-3 px-4 font-semibold whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: row.color }}
                          aria-hidden="true"
                        />
                        #{row.tagName}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[var(--md-on-surface-variant)] max-w-[200px] truncate">
                      {row.categoryNames.length > 0 ? row.categoryNames.join(', ') : ' -- '}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {row.transactionCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {formatMoney(row.expenseTotal, currency)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatMoney(row.incomeTotal, currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      {row.shareOfExpensePct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
