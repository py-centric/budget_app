import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { buildMonthlyCategoryTrends, formatMoney } from '../../domain/financeEngine';
import { useBudgetStore } from '../../store/useBudgetStore';

interface SpendingTrendsProps {
  currency?: string;
}

const M3_CHART_PALETTE = [
  '#2554c7', // Cobalt Primary
  '#006c4c', // Emerald
  '#935300', // Amber
  '#98244b', // Burgundy
  '#5b4bb7', // Indigo Tertiary
  '#0e7490', // Teal
  '#475569', // Slate
];

export function SpendingTrends({ currency }: SpendingTrendsProps) {
  const { db, settings } = useBudgetStore();
  const [chartMode, setChartMode] = useState<'stacked' | 'grouped'>('stacked');
  const [includePotential, setIncludePotential] = useState(false);

  const activeCurrency = currency ?? settings.currency;
  const { categories, rows } = useMemo(
    () => buildMonthlyCategoryTrends(db, includePotential),
    [db, includePotential]
  );

  const totalAcrossPeriods = useMemo(
    () => rows.reduce((sum, r) => sum + Number(r.total ?? 0), 0),
    [rows]
  );

  return (
    <section
      aria-label="Monthly spending trends by category"
      className="m3-card p-6 sm:p-7 space-y-5"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold tracking-tight">
            Monthly Spending Trends by Category
          </h2>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-1">
            Multi-month category breakdown across {rows.length} budget{' '}
            {rows.length === 1 ? 'period' : 'periods'} · Total{' '}
            <span className="font-mono tabular-nums font-semibold text-[var(--md-on-surface)]">
              {formatMoney(totalAcrossPeriods, activeCurrency)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="m3-segmented inline-flex items-center">
            <button
              type="button"
              onClick={() => setChartMode('stacked')}
              aria-pressed={chartMode === 'stacked'}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                chartMode === 'stacked'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
              }`}
            >
              Stacked
            </button>
            <button
              type="button"
              onClick={() => setChartMode('grouped')}
              aria-pressed={chartMode === 'grouped'}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                chartMode === 'grouped'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
              }`}
            >
              Grouped
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIncludePotential((prev) => !prev)}
            aria-pressed={includePotential}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
              includePotential
                ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                : 'border border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)]'
            }`}
          >
            {includePotential ? 'Actual + Potential' : 'Actual Only'}
          </button>
        </div>
      </div>

      {rows.length === 0 || categories.length === 0 ? (
        <div className="h-64 rounded-2xl bg-[var(--md-surface-container-low)] flex items-center justify-center text-sm text-[var(--md-on-surface-variant)]">
          No expense transactions recorded across budget periods yet.
        </div>
      ) : (
        <div className="w-full h-80" data-testid="spending-trends-chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              key={`${chartMode}-${includePotential}`}
              data={rows}
              margin={{ top: 12, right: 16, left: 4, bottom: 8 }}
              barCategoryGap="20%"
              barGap={4}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="var(--md-outline-variant)"
                strokeOpacity={0.7}
              />
              <XAxis
                dataKey="month"
                tick={{ fill: 'var(--md-on-surface-variant)', fontSize: 12 }}
                axisLine={{ stroke: 'var(--md-outline-variant)' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: 'var(--md-on-surface-variant)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                axisLine={false}
                tickLine={false}
                width={68}
                tickFormatter={(v: number) =>
                  v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)
                }
              />
              <Tooltip
                cursor={{ fill: 'var(--md-surface-container)', opacity: 0.45 }}
                contentStyle={{
                  backgroundColor: 'var(--md-surface-card)',
                  borderColor: 'var(--md-outline-variant)',
                  borderRadius: '18px',
                  color: 'var(--md-on-surface)',
                  fontSize: '12px',
                  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)',
                }}
                formatter={(value: unknown, name: unknown) => [
                  formatMoney(Number(value ?? 0), activeCurrency),
                  String(name ?? ''),
                ]}
              />
              <Legend
                wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }}
                iconType="circle"
                iconSize={8}
              />
              {categories.map((cat, idx) => (
                <Bar
                  key={cat.id}
                  dataKey={cat.id}
                  name={cat.name}
                  stackId={chartMode === 'stacked' ? 'spend' : undefined}
                  fill={M3_CHART_PALETTE[idx % M3_CHART_PALETTE.length]}
                  radius={
                    chartMode === 'grouped'
                      ? [8, 8, 0, 0]
                      : idx === categories.length - 1
                      ? [8, 8, 0, 0]
                      : [0, 0, 0, 0]
                  }
                  maxBarSize={52}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
