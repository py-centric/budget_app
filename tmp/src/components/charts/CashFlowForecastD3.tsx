import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { TrendingUp } from 'lucide-react';
import { formatMoney, getCurrencyInfo } from '../../domain/financeEngine';
import {
  buildHistoricalCashFlowForecast,
  type CashFlowForecastPoint,
  type ForecastScenario,
} from '../../domain/cashFlowForecast';
import { useBudgetStore } from '../../store/useBudgetStore';

interface CashFlowForecastD3Props {
  currency: string;
}

export function CashFlowForecastD3({ currency }: CashFlowForecastD3Props) {
  const { db, settings } = useBudgetStore();
  const [scenario, setScenario] = useState<ForecastScenario>('baseline');
  const [horizonMonths, setHorizonMonths] = useState<3 | 6 | 12>(6);
  const [hoveredMonthKey, setHoveredMonthKey] = useState<string | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(860);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width && width > 260) {
        setContainerWidth(Math.floor(width));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const forecast = useMemo(
    () =>
      buildHistoricalCashFlowForecast({
        db,
        targetCurrency: currency,
        horizonMonths,
        scenario,
        fxRatesToUsd: settings.fxRatesToUsd,
      }),
    [db, currency, horizonMonths, scenario, settings.fxRatesToUsd]
  );

  const svgHeight = 320;
  const margin = { top: 26, right: 72, bottom: 38, left: 68 };
  const innerWidth = Math.max(240, containerWidth - margin.left - margin.right);
  const innerHeight = svgHeight - margin.top - margin.bottom;

  const chartGeometry = useMemo(() => {
    const pts = forecast.points;
    if (pts.length === 0) return null;

    const xBand = d3
      .scaleBand<string>()
      .domain(pts.map((p) => p.monthKey))
      .range([0, innerWidth])
      .paddingInner(0.32)
      .paddingOuter(0.18);

    const maxFlow = d3.max(pts, (p) => Math.max(p.income, p.expense)) ?? 1000;
    const yFlowMax = Math.max(maxFlow, 100) * 1.22;
    const yFlowScale = d3.scaleLinear().domain([0, yFlowMax]).nice(5).range([innerHeight, 0]);

    const maxBal = d3.max(pts, (p) => Math.max(p.highBalance, p.projectedBalance)) ?? 1000;
    const minBalRaw = d3.min(pts, (p) => Math.min(p.lowBalance, p.projectedBalance)) ?? 0;
    const balBottom = minBalRaw < 0 ? minBalRaw * 1.12 : Math.max(0, minBalRaw * 0.75);
    const balTop = Math.max(maxBal * 1.1, balBottom + 500);
    const yBalanceScale = d3
      .scaleLinear()
      .domain([balBottom, balTop])
      .nice(5)
      .range([innerHeight, 0]);

    const centerX = (mk: string) => (xBand(mk) ?? 0) + xBand.bandwidth() / 2;

    const balanceLine = d3
      .line<CashFlowForecastPoint>()
      .x((d) => centerX(d.monthKey))
      .y((d) => yBalanceScale(d.projectedBalance))
      .curve(d3.curveMonotoneX);

    // Anchor confidence ribbon from last historical point into forecast points
    const lastHist =
      forecast.historicalPoints[forecast.historicalPoints.length - 1] ?? null;
    const ribbonPoints = lastHist
      ? [lastHist, ...forecast.forecastPoints]
      : forecast.forecastPoints;

    const confidenceArea = d3
      .area<CashFlowForecastPoint>()
      .x((d) => centerX(d.monthKey))
      .y0((d) => yBalanceScale(d.lowBalance))
      .y1((d) => yBalanceScale(d.highBalance))
      .curve(d3.curveMonotoneX);

    const firstForecastIdx = pts.findIndex((p) => p.isForecast);
    let dividerX: number | null = null;
    if (firstForecastIdx > 0) {
      const prevCenter = centerX(pts[firstForecastIdx - 1].monthKey);
      const nextCenter = centerX(pts[firstForecastIdx].monthKey);
      dividerX = (prevCenter + nextCenter) / 2;
    }

    return {
      pts,
      xBand,
      yFlowScale,
      yBalanceScale,
      yFlowTicks: yFlowScale.ticks(5),
      yBalanceTicks: yBalanceScale.ticks(5),
      zeroFlowY: yFlowScale(0),
      centerX,
      linePath: balanceLine(pts) ?? '',
      areaPath: ribbonPoints.length > 1 ? confidenceArea(ribbonPoints) ?? '' : '',
      dividerX,
    };
  }, [forecast, innerWidth, innerHeight]);

  const activePoint = useMemo(() => {
    if (!hoveredMonthKey) {
      return forecast.forecastPoints[forecast.forecastPoints.length - 1] ?? forecast.points[0];
    }
    return forecast.points.find((p) => p.monthKey === hoveredMonthKey) ?? forecast.points[0];
  }, [forecast, hoveredMonthKey]);

  const sym = getCurrencyInfo(currency).symbol;
  const formatCompactTick = (val: number) => {
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (abs >= 1_000_000) return `${sign}${sym}${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${sign}${sym}${(abs / 1_000).toFixed(0)}k`;
    return `${sign}${sym}${Math.round(abs)}`;
  };

  return (
    <section
      aria-label="D3 6-month cash flow forecast"
      data-testid="d3-cashflow-forecast"
      className="m3-card p-6 sm:p-7 space-y-5"
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[var(--md-primary)]" />
            <h2 className="font-display text-lg font-bold">
              Cash Flow Forecast ({horizonMonths}-Month D3.js Projection)
            </h2>
          </div>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
            Projects expected income, expenses, and liquid cash trajectory from historical ledger trends and active schedules
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="m3-segmented inline-flex" role="group" aria-label="Forecast scenario">
            {(
              [
                { id: 'conservative', label: 'Conservative' },
                { id: 'baseline', label: 'Baseline' },
                { id: 'growth', label: 'Growth' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setScenario(opt.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                  scenario === opt.id
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                    : 'text-[var(--md-on-surface-variant)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="m3-segmented inline-flex" role="group" aria-label="Forecast horizon">
            {([3, 6, 12] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setHorizonMonths(m)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                  horizonMonths === m
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                    : 'text-[var(--md-on-surface-variant)]'
                }`}
              >
                {m}M
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-[20px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Projected {horizonMonths}M Income
          </p>
          <p className="font-mono tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-1">
            {formatMoney(forecast.summary.totalProjectedIncome, currency)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)] mt-0.5">
            Hist avg {formatMoney(forecast.summary.avgHistoricalIncome, currency)}/mo
          </p>
        </div>
        <div className="rounded-[20px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Projected {horizonMonths}M Expenses
          </p>
          <p className="font-mono tabular-nums text-lg font-bold mt-1">
            {formatMoney(forecast.summary.totalProjectedExpense, currency)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)] mt-0.5">
            Hist avg {formatMoney(forecast.summary.avgHistoricalExpense, currency)}/mo
          </p>
        </div>
        <div className="rounded-[20px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Net {horizonMonths}M Cash Delta
          </p>
          <p
            className={`font-mono tabular-nums text-lg font-bold mt-1 ${
              forecast.summary.totalProjectedNet >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {forecast.summary.totalProjectedNet >= 0 ? '+' : ''}
            {formatMoney(forecast.summary.totalProjectedNet, currency)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)] mt-0.5">
            {forecast.summary.deficitMonthsCount} deficit{' '}
            {forecast.summary.deficitMonthsCount === 1 ? 'month' : 'months'}
          </p>
        </div>
        <div className="rounded-[20px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Ending Liquid Balance
          </p>
          <p className="font-mono tabular-nums text-lg font-bold text-[var(--md-primary)] mt-1">
            {formatMoney(forecast.summary.endingProjectedBalance, currency)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)] mt-0.5">
            Start {formatMoney(forecast.startingLiquidBalance, currency)}
          </p>
        </div>
      </div>

      {/* Interactive Legend & Active Month Readout */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs border-b border-[var(--md-outline-variant)] pb-3">
        <div className="flex flex-wrap items-center gap-4 text-[var(--md-on-surface-variant)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2.5 rounded-sm bg-emerald-600 inline-block" aria-hidden="true" />
            Expected Income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2.5 rounded-sm bg-rose-500/85 inline-block" aria-hidden="true" />
            Expected Expenses
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-[var(--md-primary)] inline-block" aria-hidden="true" />
            Projected Balance & Confidence Band
          </span>
        </div>

        {activePoint && (
          <div className="font-mono tabular-nums text-xs text-[var(--md-on-surface-variant)]">
            <strong className="text-[var(--md-on-surface)]">{activePoint.label}</strong> (
            {activePoint.isForecast ? 'Forecast' : 'Historical'}) · In{' '}
            <span className="text-emerald-700 dark:text-emerald-400">
              {formatMoney(activePoint.income, currency)}
            </span>{' '}
            · Out {formatMoney(activePoint.expense, currency)} · Bal{' '}
            <strong className="text-[var(--md-primary)]">
              {formatMoney(activePoint.projectedBalance, currency)}
            </strong>
          </div>
        )}
      </div>

      {/* D3 SVG Canvas */}
      <div ref={wrapperRef} className="w-full overflow-hidden">
        {chartGeometry && (
          <svg
            width={containerWidth}
            height={svgHeight}
            viewBox={`0 0 ${containerWidth} ${svgHeight}`}
            role="img"
            aria-label={`D3 cash flow forecast chart across ${forecast.points.length} months`}
            className="w-full h-auto select-none"
          >
            <g transform={`translate(${margin.left},${margin.top})`}>
              {/* Left Y-Axis: Monthly Cash Flow Gridlines & Ticks */}
              {chartGeometry.yFlowTicks.map((tick) => {
                const y = chartGeometry.yFlowScale(tick);
                return (
                  <g key={`flow_${tick}`} transform={`translate(0,${y})`}>
                    <line
                      x1={0}
                      x2={innerWidth}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-slate-800"
                      strokeDasharray={tick === 0 ? undefined : '3,3'}
                    />
                    <text
                      x={-10}
                      dy="0.32em"
                      textAnchor="end"
                      className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono"
                    >
                      {formatCompactTick(tick)}
                    </text>
                  </g>
                );
              })}

              {/* Right Y-Axis: Projected Liquid Balance Ticks */}
              {chartGeometry.yBalanceTicks.map((tick) => {
                const y = chartGeometry.yBalanceScale(tick);
                return (
                  <text
                    key={`bal_${tick}`}
                    x={innerWidth + 10}
                    y={y}
                    dy="0.32em"
                    textAnchor="start"
                    className="fill-[var(--md-primary)] text-[11px] font-mono"
                  >
                    {formatCompactTick(tick)}
                  </text>
                );
              })}

              {/* Axis Caption Labels */}
              <text
                x={0}
                y={-10}
                textAnchor="start"
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-semibold"
              >
                Monthly Flow
              </text>
              <text
                x={innerWidth}
                y={-10}
                textAnchor="end"
                className="fill-[var(--md-primary)] text-[10px] font-semibold"
              >
                Liquid Balance
              </text>

              {/* Historical -> Forecast Divider */}
              {chartGeometry.dividerX !== null && (
                <g transform={`translate(${chartGeometry.dividerX},0)`}>
                  <line
                    y1={0}
                    y2={innerHeight}
                    stroke="currentColor"
                    strokeDasharray="4,4"
                    className="text-slate-400 dark:text-slate-500"
                  />
                  <text
                    x={6}
                    y={12}
                    className="fill-slate-500 dark:fill-slate-400 text-[10px] font-semibold"
                  >
                    {horizonMonths}M Forecast →
                  </text>
                </g>
              )}

              {/* Confidence Band Area */}
              {chartGeometry.areaPath && (
                <path
                  d={chartGeometry.areaPath}
                  fill="var(--md-primary)"
                  fillOpacity={0.12}
                />
              )}

              {/* Grouped Income & Expense Bars */}
              {chartGeometry.pts.map((pt) => {
                const bandX = chartGeometry.xBand(pt.monthKey) ?? 0;
                const bw = chartGeometry.xBand.bandwidth();
                const barW = Math.max(4, (bw - 4) / 2);
                const incY = chartGeometry.yFlowScale(Math.max(0, pt.income));
                const incH = Math.max(2, Math.abs(chartGeometry.zeroFlowY - incY));
                const expY = chartGeometry.yFlowScale(Math.max(0, pt.expense));
                const expH = Math.max(2, Math.abs(chartGeometry.zeroFlowY - expY));
                const isHovered = hoveredMonthKey === pt.monthKey;

                return (
                  <g
                    key={pt.monthKey}
                    onMouseEnter={() => setHoveredMonthKey(pt.monthKey)}
                    onFocus={() => setHoveredMonthKey(pt.monthKey)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={bandX - 4}
                      y={0}
                      width={bw + 8}
                      height={innerHeight}
                      fill="currentColor"
                      className={
                        isHovered
                          ? 'text-slate-500/10 dark:text-slate-300/10'
                          : 'text-transparent'
                      }
                      rx={6}
                    />
                    <rect
                      x={bandX}
                      y={incY}
                      width={barW}
                      height={incH}
                      rx={3}
                      fill="#059669"
                      fillOpacity={pt.isForecast ? 0.74 : 0.92}
                    />
                    <rect
                      x={bandX + barW + 4}
                      y={expY}
                      width={barW}
                      height={expH}
                      rx={3}
                      fill="#e11d48"
                      fillOpacity={pt.isForecast ? 0.68 : 0.88}
                    />
                    <text
                      x={bandX + bw / 2}
                      y={innerHeight + 22}
                      textAnchor="middle"
                      className={`text-[11px] font-mono ${
                        pt.isForecast
                          ? 'fill-slate-700 dark:fill-slate-200 font-semibold'
                          : 'fill-slate-500 dark:fill-slate-400'
                      }`}
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}

              {/* Projected Liquid Balance Trajectory Line */}
              <path
                d={chartGeometry.linePath}
                fill="none"
                stroke="var(--md-primary)"
                strokeWidth={2.5}
              />

              {/* Balance Vertices */}
              {chartGeometry.pts.map((pt) => {
                const cx = chartGeometry.centerX(pt.monthKey);
                const cy = chartGeometry.yBalanceScale(pt.projectedBalance);
                return (
                  <circle
                    key={`dot_${pt.monthKey}`}
                    cx={cx}
                    cy={cy}
                    r={hoveredMonthKey === pt.monthKey ? 5 : 3.5}
                    fill={pt.isForecast ? 'var(--md-surface-card)' : 'var(--md-primary)'}
                    stroke="var(--md-primary)"
                    strokeWidth={2}
                    onMouseEnter={() => setHoveredMonthKey(pt.monthKey)}
                  />
                );
              })}
            </g>
          </svg>
        )}
      </div>

      {/* Forecast Monthly Breakdown Table */}
      <div className="overflow-x-auto border border-[var(--md-outline-variant)] rounded-[20px]">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[var(--md-outline-variant)] font-semibold text-[var(--md-on-surface-variant)] bg-[var(--md-surface-container-low)]">
              <th className="py-2.5 px-4">Forecast Month</th>
              <th className="py-2.5 px-4 text-right">Expected Income</th>
              <th className="py-2.5 px-4 text-right">Expected Expenses</th>
              <th className="py-2.5 px-4 text-right">Monthly Net</th>
              <th className="py-2.5 px-4 text-right">Projected Balance</th>
              <th className="py-2.5 px-4 text-right">Confidence Band</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--md-outline-variant)] font-mono tabular-nums">
            {forecast.forecastPoints.map((fp) => (
              <tr
                key={fp.monthKey}
                onMouseEnter={() => setHoveredMonthKey(fp.monthKey)}
                className="hover:bg-[var(--md-surface-container-low)]/60"
              >
                <td className="py-2.5 px-4 font-sans font-semibold">{fp.label}</td>
                <td className="py-2.5 px-4 text-right text-emerald-700 dark:text-emerald-400">
                  +{formatMoney(fp.income, currency)}
                </td>
                <td className="py-2.5 px-4 text-right">
                  -{formatMoney(fp.expense, currency)}
                </td>
                <td
                  className={`py-2.5 px-4 text-right font-semibold ${
                    fp.net >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {fp.net >= 0 ? '+' : ''}
                  {formatMoney(fp.net, currency)}
                </td>
                <td className="py-2.5 px-4 text-right font-bold text-[var(--md-primary)]">
                  {formatMoney(fp.projectedBalance, currency)}
                </td>
                <td className="py-2.5 px-4 text-right text-[var(--md-on-surface-variant)]">
                  {formatMoney(fp.lowBalance, currency)} - {formatMoney(fp.highBalance, currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
