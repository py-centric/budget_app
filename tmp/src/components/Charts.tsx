import React from 'react';
import type { CashFlowMonthPoint } from '../domain/financeEngine';
import type { NetWorthSnapshot } from '../domain/types';
import { formatMoney } from '../domain/financeEngine';

interface CashFlowChartProps {
  points: CashFlowMonthPoint[];
  currency: string;
}

export function CashFlowChart({ points, currency }: CashFlowChartProps) {
  if (points.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        No projection data available for the selected horizon.
      </div>
    );
  }

  const width = 760;
  const height = 240;
  const pad = { top: 20, right: 20, bottom: 34, left: 68 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxBar = Math.max(
    100,
    ...points.map((p) => Math.max(p.income, p.expense))
  );
  const minBal = Math.min(...points.map((p) => p.endingBalance));
  const maxBal = Math.max(...points.map((p) => p.endingBalance));
  const balSpan = Math.max(100, maxBal - minBal);

  const groupW = plotW / points.length;
  const barW = Math.min(22, Math.max(8, groupW * 0.26));

  const linePath = points
    .map((p, i) => {
      const cx = pad.left + i * groupW + groupW / 2;
      const cy = pad.top + plotH - ((p.endingBalance - minBal) / balSpan) * (plotH * 0.72) - plotH * 0.14;
      return `${i === 0 ? 'M' : 'L'} ${cx.toFixed(1)} ${cy.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full min-w-[520px] h-auto"
        role="img"
        aria-label="Cash-flow projection bar and balance trend chart"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = pad.top + plotH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
              >
                {formatMoney(Math.round(maxBar * t), currency).replace(/\.00$/, '')}
              </text>
            </g>
          );
        })}

        {points.map((p, i) => {
          const cx = pad.left + i * groupW + groupW / 2;
          const incH = (p.income / maxBar) * plotH;
          const expH = (p.expense / maxBar) * plotH;
          return (
            <g key={p.monthKey}>
              <rect
                x={cx - barW - 2}
                y={pad.top + plotH - incH}
                width={barW}
                height={Math.max(2, incH)}
                rx="2"
                className="fill-emerald-600/80 dark:fill-emerald-500/80"
              >
                <title>{`${p.label} Income: ${formatMoney(p.income, currency)}`}</title>
              </rect>
              <rect
                x={cx + 2}
                y={pad.top + plotH - expH}
                width={barW}
                height={Math.max(2, expH)}
                rx="2"
                className="fill-slate-400/80 dark:fill-slate-600"
              >
                <title>{`${p.label} Expense: ${formatMoney(p.expense, currency)}`}</title>
              </rect>
              <text
                x={cx}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-600 dark:fill-slate-400 text-[10px] font-mono"
              >
                {p.label}
              </text>
            </g>
          );
        })}

        <path
          d={linePath}
          fill="none"
          stroke="var(--accent-600)"
          strokeWidth="2.25"
          strokeLinejoin="round"
        />
        {points.map((p, i) => {
          const cx = pad.left + i * groupW + groupW / 2;
          const cy = pad.top + plotH - ((p.endingBalance - minBal) / balSpan) * (plotH * 0.72) - plotH * 0.14;
          return (
            <circle key={p.monthKey} cx={cx} cy={cy} r="3.5" fill="var(--accent-600)">
              <title>{`${p.label} Projected Balance: ${formatMoney(p.endingBalance, currency)}`}</title>
            </circle>
          );
        })}
      </svg>
    </div>
  );
}

interface NetWorthChartProps {
  snapshots: NetWorthSnapshot[];
  currency: string;
}

export function NetWorthChart({ snapshots, currency }: NetWorthChartProps) {
  if (snapshots.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        Record your first net worth snapshot to plot historical progress.
      </div>
    );
  }

  const width = 760;
  const height = 230;
  const pad = { top: 18, right: 24, bottom: 32, left: 74 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = Math.max(1000, ...snapshots.map((s) => Math.max(s.totalAssets, s.netWorth)));
  const minVal = Math.min(0, ...snapshots.map((s) => s.netWorth));
  const span = Math.max(100, maxVal - minVal);

  const getX = (idx: number) =>
    snapshots.length === 1
      ? pad.left + plotW / 2
      : pad.left + (idx / (snapshots.length - 1)) * plotW;
  const getY = (val: number) => pad.top + plotH - ((val - minVal) / span) * plotH;

  const netLine = snapshots
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(s.netWorth).toFixed(1)}`)
    .join(' ');
  const assetsLine = snapshots
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(s.totalAssets).toFixed(1)}`)
    .join(' ');
  const liabLine = snapshots
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(s.totalLiabilities).toFixed(1)}`)
    .join(' ');

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full min-w-[520px] h-auto"
        role="img"
        aria-label="Net worth assets and liabilities history chart"
      >
        {[0, 0.33, 0.66, 1].map((t) => {
          const val = minVal + span * t;
          const y = getY(val);
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
              >
                {formatMoney(Math.round(val), currency).replace(/\.00$/, '')}
              </text>
            </g>
          );
        })}

        <path d={assetsLine} fill="none" stroke="#047857" strokeWidth="1.75" strokeDasharray="4 3" />
        <path d={liabLine} fill="none" stroke="#be123c" strokeWidth="1.75" strokeDasharray="4 3" />
        <path d={netLine} fill="none" stroke="var(--accent-600)" strokeWidth="2.5" />

        {snapshots.map((s, i) => (
          <g key={s.id}>
            <circle cx={getX(i)} cy={getY(s.netWorth)} r="3.5" fill="var(--accent-600)">
              <title>{`${s.date}: Net Worth ${formatMoney(s.netWorth, currency)}`}</title>
            </circle>
            <text
              x={getX(i)}
              y={height - 10}
              textAnchor="middle"
              className="fill-slate-600 dark:fill-slate-400 text-[10px] font-mono"
            >
              {s.date.slice(0, 7)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
