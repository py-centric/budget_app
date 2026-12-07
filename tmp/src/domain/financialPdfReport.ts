import { jsPDF } from 'jspdf';
import type { AppSettings, BudgetDatabase } from './types';
import {
  calculateBudgetSummary,
  convertDisplayValue,
  formatMoney,
  resolveDisplayCurrency,
} from './financeEngine';
import {
  buildHistoricalCashFlowForecast,
  type CashFlowForecastPoint,
  type ForecastScenario,
} from './cashFlowForecast';
import { sanitizeFileName } from './securityAndExport';

export interface FinancialReportOptions {
  reportTitle?: string;
  scope: 'active' | 'all';
  forecastScenario?: ForecastScenario;
  includeMonthlySummary: boolean;
  includeCashFlowTrends: boolean;
  includeNetWorthChart: boolean;
  includeCategoryAndPeriods: boolean;
  generatedDate?: string;
}

export interface CompiledCategoryRow {
  categoryId: string;
  name: string;
  amount: number;
  pct: number;
}

export interface CompiledPeriodRow {
  budgetId: string;
  name: string;
  plannedIncome: number;
  actualIncome: number;
  plannedExpense: number;
  actualExpense: number;
  actualNet: number;
  savingsRate: number;
}

export interface CompiledNetWorthPoint {
  date: string;
  label: string;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  note?: string;
}

export interface CompiledFinancialReportPacket {
  title: string;
  scopeLabel: string;
  generatedDate: string;
  currency: string;
  forecastScenario: ForecastScenario;
  estimatedPageCount: number;
  includedSectionsCount: number;
  summary: {
    plannedIncome: number;
    plannedExpense: number;
    actualIncome: number;
    actualExpense: number;
    actualNet: number;
    projectedNet: number;
    savingsRate: number;
    spendRatio: number;
    transactionCount: number;
  };
  cashFlow: {
    startingLiquidBalance: number;
    historicalCount: number;
    forecastCount: number;
    totalProjectedIncome: number;
    totalProjectedExpense: number;
    totalProjectedNet: number;
    endingProjectedBalance: number;
    points: CashFlowForecastPoint[];
  };
  netWorth: {
    latestNetWorth: number;
    latestAssets: number;
    latestLiabilities: number;
    periodChange: number;
    periodChangePct: number;
    debtToAssetPct: number;
    points: CompiledNetWorthPoint[];
  };
  categories: CompiledCategoryRow[];
  periods: CompiledPeriodRow[];
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function formatShortDateLabel(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length < 2) return isoDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const m = Math.max(1, Math.min(12, Number(parts[1]) || 1));
  return `${months[m - 1]} ${parts[0].slice(2)}`;
}

/**
 * Compiles all data required for an automated executive financial PDF report:
 * monthly summary KPIs, historical + 6-month cash flow trends, net worth timeline,
 * category allocations, and multi-period performance rows.
 */
export function compileFinancialReportPacket(
  db: BudgetDatabase,
  settings: AppSettings,
  options: FinancialReportOptions
): CompiledFinancialReportPacket {
  const activeBudget = db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];
  const baseCurrency = activeBudget?.currency ?? settings.currency ?? 'USD';
  const currency = resolveDisplayCurrency(settings, activeBudget);
  const forecastScenario = options.forecastScenario ?? 'baseline';
  const generatedDate = options.generatedDate ?? new Date().toISOString().slice(0, 10);

  const scopedTxs =
    options.scope === 'active' && activeBudget
      ? db.transactions.filter((t) => t.budgetId === activeBudget.id)
      : db.transactions;

  const rawSummary = calculateBudgetSummary(scopedTxs);
  const toDisplay = (amt: number, srcCurrency = baseCurrency) =>
    convertDisplayValue(amt, srcCurrency, settings, currency);

  const plannedIncome =
    options.scope === 'active' && activeBudget
      ? toDisplay(activeBudget.plannedIncome, activeBudget.currency)
      : round2(db.budgets.reduce((s, b) => s + toDisplay(b.plannedIncome, b.currency), 0));

  const plannedExpense =
    options.scope === 'active' && activeBudget
      ? toDisplay(activeBudget.plannedExpense, activeBudget.currency)
      : round2(db.budgets.reduce((s, b) => s + toDisplay(b.plannedExpense, b.currency), 0));

  const actualIncome = toDisplay(rawSummary.actualIncome);
  const actualExpense = toDisplay(rawSummary.actualExpense);
  const actualNet = round2(actualIncome - actualExpense);
  const projectedNet = toDisplay(rawSummary.projectedNet);

  // Category spending breakdown
  const catMap = new Map(db.categories.map((c) => [c.id, c.name]));
  const rawCatEntries = Object.entries(rawSummary.categoryTotals).map(([categoryId, amt]) => ({
    categoryId,
    name: catMap.get(categoryId) ?? 'Other',
    amount: toDisplay(amt),
  }));
  const catTotal = rawCatEntries.reduce((s, c) => s + c.amount, 0) || 1;
  const categories: CompiledCategoryRow[] = rawCatEntries
    .sort((a, b) => b.amount - a.amount)
    .map((c) => ({
      ...c,
      pct: Math.round((c.amount / catTotal) * 1000) / 10,
    }));

  // Multi-period comparison rows
  const periods: CompiledPeriodRow[] = [...db.budgets]
    .sort((a, b) => b.year - a.year || b.month - a.month)
    .map((b) => {
      const bSum = calculateBudgetSummary(db.transactions.filter((t) => t.budgetId === b.id));
      return {
        budgetId: b.id,
        name: b.name,
        plannedIncome: toDisplay(b.plannedIncome, b.currency),
        actualIncome: toDisplay(bSum.actualIncome, b.currency),
        plannedExpense: toDisplay(b.plannedExpense, b.currency),
        actualExpense: toDisplay(bSum.actualExpense, b.currency),
        actualNet: toDisplay(bSum.actualNet, b.currency),
        savingsRate: bSum.savingsRate,
      };
    });

  // Historical + 6-Month Cash Flow Forecast
  const forecast = buildHistoricalCashFlowForecast({
    db,
    targetCurrency: currency,
    horizonMonths: 6,
    scenario: forecastScenario,
    fxRatesToUsd: settings.fxRatesToUsd,
  });

  // Net Worth snapshots converted to display currency
  const sortedSnapshots = [...db.netWorthSnapshots].sort((a, b) => a.date.localeCompare(b.date));
  const nwPoints: CompiledNetWorthPoint[] = sortedSnapshots.map((s) => {
    const totalAssets = toDisplay(s.totalAssets, 'USD');
    const totalLiabilities = toDisplay(s.totalLiabilities, 'USD');
    return {
      date: s.date,
      label: formatShortDateLabel(s.date),
      totalAssets,
      totalLiabilities,
      netWorth: round2(totalAssets - totalLiabilities),
      note: s.note,
    };
  });

  const firstNw = nwPoints[0];
  const lastNw = nwPoints[nwPoints.length - 1];
  const latestNetWorth = lastNw?.netWorth ?? 0;
  const latestAssets = lastNw?.totalAssets ?? 0;
  const latestLiabilities = lastNw?.totalLiabilities ?? 0;
  const periodChange = firstNw && lastNw ? round2(lastNw.netWorth - firstNw.netWorth) : 0;
  const periodChangePct =
    firstNw && Math.abs(firstNw.netWorth) > 0
      ? Math.round((periodChange / Math.abs(firstNw.netWorth)) * 1000) / 10
      : 0;
  const debtToAssetPct =
    latestAssets > 0 ? Math.round((latestLiabilities / latestAssets) * 1000) / 10 : 0;

  const includedSectionsCount = [
    options.includeMonthlySummary,
    options.includeCashFlowTrends,
    options.includeNetWorthChart,
    options.includeCategoryAndPeriods,
  ].filter(Boolean).length;

  const hasPage1 = options.includeMonthlySummary || options.includeCashFlowTrends;
  const hasPage2 = options.includeNetWorthChart || options.includeCategoryAndPeriods;
  const estimatedPageCount = Math.max(1, (hasPage1 ? 1 : 0) + (hasPage2 ? 1 : 0));

  const scopeLabel =
    options.scope === 'active'
      ? activeBudget?.name ?? 'Current Month'
      : `All Periods (${db.budgets.length} months)`;

  return {
    title: options.reportTitle?.trim() || `Executive Financial Report -- ${scopeLabel}`,
    scopeLabel,
    generatedDate,
    currency,
    forecastScenario,
    estimatedPageCount,
    includedSectionsCount,
    summary: {
      plannedIncome,
      plannedExpense,
      actualIncome,
      actualExpense,
      actualNet,
      projectedNet,
      savingsRate: rawSummary.savingsRate,
      spendRatio: rawSummary.spendRatio,
      transactionCount: scopedTxs.length,
    },
    cashFlow: {
      startingLiquidBalance: forecast.startingLiquidBalance,
      historicalCount: forecast.historicalPoints.length,
      forecastCount: forecast.forecastPoints.length,
      totalProjectedIncome: forecast.summary.totalProjectedIncome,
      totalProjectedExpense: forecast.summary.totalProjectedExpense,
      totalProjectedNet: forecast.summary.totalProjectedNet,
      endingProjectedBalance: forecast.summary.endingProjectedBalance,
      points: forecast.points,
    },
    netWorth: {
      latestNetWorth,
      latestAssets,
      latestLiabilities,
      periodChange,
      periodChangePct,
      debtToAssetPct,
      points: nwPoints,
    },
    categories,
    periods,
  };
}

function drawPdfHeader(
  doc: jsPDF,
  packet: CompiledFinancialReportPacket,
  companyName: string,
  pageNumber: number,
  totalPages: number
) {
  // Subtle executive header band
  doc.setFillColor(18, 28, 45);
  doc.rect(0, 0, 595.28, 76, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(packet.title.slice(0, 58), 40, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(196, 210, 235);
  doc.text(
    `${companyName}  ·  Scope: ${packet.scopeLabel}  ·  Currency: ${packet.currency}  ·  Generated ${packet.generatedDate}`,
    40,
    54
  );

  doc.text(`Page ${pageNumber} of ${totalPages}`, 555, 34, { align: 'right' });

  // Footer rule
  doc.setDrawColor(220, 226, 236);
  doc.setLineWidth(0.5);
  doc.line(40, 810, 555, 810);
  doc.setFontSize(7.5);
  doc.setTextColor(120, 130, 145);
  doc.text('Automated Financial Report · Generated locally with zero external upload', 40, 824);
  doc.text(`${packet.currency} · ${packet.generatedDate}`, 555, 824, { align: 'right' });
}

function formatCompactAxis(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1000) return `${sign}${(abs / 1000).toFixed(0)}k`;
  return `${sign}${Math.round(abs)}`;
}

function drawCashFlowVectorChart(
  doc: jsPDF,
  points: CashFlowForecastPoint[],
  x: number,
  y: number,
  width: number,
  height: number,
  currency: string
) {
  // Chart frame
  doc.setFillColor(248, 250, 253);
  doc.setDrawColor(222, 229, 239);
  doc.setLineWidth(0.7);
  doc.roundedRect(x, y, width, height, 6, 6, 'FD');

  if (points.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(110, 120, 135);
    doc.text('No cash flow data available for charting.', x + 20, y + height / 2);
    return;
  }

  const padLeft = 48;
  const padRight = 18;
  const padTop = 26;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const plotX = x + padLeft;
  const plotY = y + padTop;

  const maxBar = Math.max(
    100,
    ...points.map((p) => Math.max(p.income, p.expense))
  );
  const yMax = Math.ceil(maxBar * 1.15);

  // Legend row
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setFillColor(16, 130, 92);
  doc.rect(plotX, y + 10, 8, 8, 'F');
  doc.setTextColor(40, 50, 66);
  doc.text('Income', plotX + 12, y + 17);

  doc.setFillColor(200, 62, 78);
  doc.rect(plotX + 62, y + 10, 8, 8, 'F');
  doc.text('Expenses', plotX + 74, y + 17);

  doc.setDrawColor(37, 84, 199);
  doc.setLineWidth(1.6);
  doc.line(plotX + 135, y + 14, plotX + 147, y + 14);
  doc.text('Net Cash Flow', plotX + 151, y + 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 112, 130);
  doc.text(`Values in ${currency} (shaded = 6-month forecast)`, x + width - padRight, y + 17, {
    align: 'right',
  });

  // Gridlines & Y-axis ticks
  const gridSteps = 4;
  doc.setFontSize(7.5);
  for (let i = 0; i <= gridSteps; i++) {
    const gy = plotY + (plotH * i) / gridSteps;
    const val = yMax * (1 - i / gridSteps);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(plotX, gy, plotX + plotW, gy);
    doc.setTextColor(100, 112, 130);
    doc.text(formatCompactAxis(val), plotX - 6, gy + 2.5, { align: 'right' });
  }

  // Forecast background tint
  const firstForecastIdx = points.findIndex((p) => p.isForecast);
  const slotW = plotW / points.length;
  if (firstForecastIdx >= 0) {
    const fx = plotX + firstForecastIdx * slotW;
    doc.setFillColor(235, 242, 255);
    doc.rect(fx, plotY, plotX + plotW - fx, plotH, 'F');
  }

  // Grouped bars for Income & Expense
  const barW = Math.max(4, Math.min(14, slotW * 0.34));
  const netCoords: { cx: number; cy: number }[] = [];

  points.forEach((p, idx) => {
    const cx = plotX + idx * slotW + slotW / 2;
    const incH = Math.max(0, (p.income / yMax) * plotH);
    const expH = Math.max(0, (p.expense / yMax) * plotH);

    // Income bar
    doc.setFillColor(p.isForecast ? 52 : 16, p.isForecast ? 168 : 130, p.isForecast ? 128 : 92);
    doc.rect(cx - barW - 1, plotY + plotH - incH, barW, incH, 'F');

    // Expense bar
    doc.setFillColor(p.isForecast ? 226 : 200, p.isForecast ? 105 : 62, p.isForecast ? 118 : 78);
    doc.rect(cx + 1, plotY + plotH - expH, barW, expH, 'F');

    const clampedNet = Math.max(0, p.net);
    const netY = plotY + plotH - (clampedNet / yMax) * plotH;
    netCoords.push({ cx, cy: netY });

    // X-axis label
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(p.label, cx, plotY + plotH + 12, { align: 'center' });
    if (p.isForecast && idx === firstForecastIdx) {
      doc.setFontSize(6.5);
      doc.setTextColor(37, 84, 199);
      doc.text('Forecast', cx, plotY + plotH + 22, { align: 'center' });
    }
  });

  // Net cash flow polyline overlay
  doc.setDrawColor(37, 84, 199);
  doc.setLineWidth(1.5);
  for (let i = 1; i < netCoords.length; i++) {
    doc.line(netCoords[i - 1].cx, netCoords[i - 1].cy, netCoords[i].cx, netCoords[i].cy);
  }
  doc.setFillColor(37, 84, 199);
  netCoords.forEach((pt) => {
    doc.circle(pt.cx, pt.cy, 2.2, 'F');
  });
}

function drawNetWorthVectorChart(
  doc: jsPDF,
  points: CompiledNetWorthPoint[],
  x: number,
  y: number,
  width: number,
  height: number,
  currency: string
) {
  doc.setFillColor(248, 250, 253);
  doc.setDrawColor(222, 229, 239);
  doc.setLineWidth(0.7);
  doc.roundedRect(x, y, width, height, 6, 6, 'FD');

  if (points.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(110, 120, 135);
    doc.text('No net worth snapshots recorded yet.', x + 20, y + height / 2);
    return;
  }

  const padLeft = 52;
  const padRight = 20;
  const padTop = 26;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const plotX = x + padLeft;
  const plotY = y + padTop;

  const allVals = points.flatMap((p) => [p.totalAssets, p.totalLiabilities, p.netWorth, 0]);
  const minVal = Math.min(0, ...allVals);
  const maxVal = Math.max(100, ...allVals) * 1.12;
  const span = Math.max(1, maxVal - minVal);

  // Legend
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setDrawColor(16, 130, 92);
  doc.setLineWidth(1.8);
  doc.line(plotX, y + 14, plotX + 12, y + 14);
  doc.setTextColor(40, 50, 66);
  doc.text('Total Assets', plotX + 16, y + 17);

  doc.setDrawColor(200, 62, 78);
  doc.line(plotX + 86, y + 14, plotX + 98, y + 14);
  doc.text('Total Liabilities', plotX + 102, y + 17);

  doc.setDrawColor(37, 84, 199);
  doc.line(plotX + 186, y + 14, plotX + 198, y + 14);
  doc.text('Net Worth', plotX + 202, y + 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 112, 130);
  doc.text(`Values in ${currency}`, x + width - padRight, y + 17, { align: 'right' });

  // Gridlines
  const steps = 4;
  for (let i = 0; i <= steps; i++) {
    const gy = plotY + (plotH * i) / steps;
    const val = maxVal - (span * i) / steps;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(plotX, gy, plotX + plotW, gy);
    doc.setTextColor(100, 112, 130);
    doc.text(formatCompactAxis(val), plotX - 6, gy + 2.5, { align: 'right' });
  }

  const xForIdx = (idx: number) =>
    points.length === 1 ? plotX + plotW / 2 : plotX + (idx / (points.length - 1)) * plotW;
  const yForVal = (val: number) => plotY + plotH - ((val - minVal) / span) * plotH;

  const drawSeries = (
    getter: (p: CompiledNetWorthPoint) => number,
    rgb: [number, number, number],
    lineW: number
  ) => {
    doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
    doc.setFillColor(rgb[0], rgb[1], rgb[2]);
    doc.setLineWidth(lineW);
    for (let i = 1; i < points.length; i++) {
      doc.line(
        xForIdx(i - 1),
        yForVal(getter(points[i - 1])),
        xForIdx(i),
        yForVal(getter(points[i]))
      );
    }
    points.forEach((p, idx) => {
      doc.circle(xForIdx(idx), yForVal(getter(p)), 2.4, 'F');
    });
  };

  drawSeries((p) => p.totalAssets, [16, 130, 92], 1.6);
  drawSeries((p) => p.totalLiabilities, [200, 62, 78], 1.5);
  drawSeries((p) => p.netWorth, [37, 84, 199], 2.1);

  // X labels
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  points.forEach((p, idx) => {
    doc.text(p.label, xForIdx(idx), plotY + plotH + 14, { align: 'center' });
  });
}

/**
 * Generates a professional multi-page jsPDF document with executive KPI cards,
 * vector Cash Flow Trends chart, vector Net Worth chart, and tabular financial schedules.
 */
export function buildFinancialReportPdfDocument(
  db: BudgetDatabase,
  settings: AppSettings,
  options: FinancialReportOptions
): { doc: jsPDF; packet: CompiledFinancialReportPacket; fileName: string } {
  const packet = compileFinancialReportPacket(db, settings, options);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const companyName = db.companyProfile?.companyName || 'Budget App Workspace';

  const hasPage1 = options.includeMonthlySummary || options.includeCashFlowTrends;
  const hasPage2 = options.includeNetWorthChart || options.includeCategoryAndPeriods;
  const totalPages = Math.max(1, (hasPage1 ? 1 : 0) + (hasPage2 ? 1 : 0));

  let currentPage = 1;
  drawPdfHeader(doc, packet, companyName, currentPage, totalPages);

  let y = 98;

  if (options.includeMonthlySummary) {
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('1. Executive Monthly Summary', 40, y);
    y += 14;

    const kpiCards = [
      {
        label: 'Actual Income',
        value: formatMoney(packet.summary.actualIncome, packet.currency),
        sub: `Planned ${formatMoney(packet.summary.plannedIncome, packet.currency)}`,
        accent: [16, 130, 92] as [number, number, number],
      },
      {
        label: 'Actual Expenses',
        value: formatMoney(packet.summary.actualExpense, packet.currency),
        sub: `Planned ${formatMoney(packet.summary.plannedExpense, packet.currency)}`,
        accent: [15, 23, 42] as [number, number, number],
      },
      {
        label: 'Net Cash Balance',
        value: formatMoney(packet.summary.actualNet, packet.currency),
        sub: `Projected ${formatMoney(packet.summary.projectedNet, packet.currency)}`,
        accent:
          packet.summary.actualNet >= 0
            ? ([37, 84, 199] as [number, number, number])
            : ([200, 62, 78] as [number, number, number]),
      },
      {
        label: 'Savings Rate',
        value: `${packet.summary.savingsRate.toFixed(1)}%`,
        sub: `${packet.summary.transactionCount} ledger entries`,
        accent: [15, 23, 42] as [number, number, number],
      },
    ];

    const cardW = 122;
    const gap = 9;
    kpiCards.forEach((card, idx) => {
      const cx = 40 + idx * (cardW + gap);
      doc.setFillColor(246, 248, 252);
      doc.setDrawColor(222, 229, 239);
      doc.setLineWidth(0.6);
      doc.roundedRect(cx, y, cardW, 64, 6, 6, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(92, 104, 122);
      doc.text(card.label, cx + 10, y + 18);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(card.accent[0], card.accent[1], card.accent[2]);
      doc.text(card.value, cx + 10, y + 38);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(110, 122, 138);
      doc.text(card.sub.slice(0, 24), cx + 10, y + 53);
    });

    y += 86;
  }

  if (options.includeCashFlowTrends) {
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(
      `Cash Flow Trends & 6-Month Forecast (${packet.forecastScenario.toUpperCase()})`,
      40,
      y
    );
    y += 12;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(80, 92, 110);
    doc.text(
      `6-Mo Projected Income: ${formatMoney(
        packet.cashFlow.totalProjectedIncome,
        packet.currency
      )}  ·  Expenses: ${formatMoney(
        packet.cashFlow.totalProjectedExpense,
        packet.currency
      )}  ·  Projected Net: ${formatMoney(
        packet.cashFlow.totalProjectedNet,
        packet.currency
      )}  ·  Ending Cash: ${formatMoney(
        packet.cashFlow.endingProjectedBalance,
        packet.currency
      )}`,
      40,
      y + 4
    );
    y += 14;

    drawCashFlowVectorChart(doc, packet.cashFlow.points, 40, y, 515, 200, packet.currency);
    y += 216;

    // Compact forecast table under chart
    const forecastRows = packet.cashFlow.points.slice(-6);
    doc.setFillColor(238, 243, 250);
    doc.rect(40, y, 515, 19, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text('Month', 48, y + 13);
    doc.text('Phase', 120, y + 13);
    doc.text('Income', 260, y + 13, { align: 'right' });
    doc.text('Expenses', 355, y + 13, { align: 'right' });
    doc.text('Net Flow', 450, y + 13, { align: 'right' });
    doc.text('Projected Cash', 547, y + 13, { align: 'right' });
    y += 24;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    forecastRows.forEach((row) => {
      doc.setTextColor(30, 41, 59);
      doc.text(row.label, 48, y);
      doc.setTextColor(92, 104, 122);
      doc.text(row.isForecast ? 'Forecast' : 'Actual', 120, y);
      doc.setTextColor(16, 130, 92);
      doc.text(formatMoney(row.income, packet.currency), 260, y, { align: 'right' });
      doc.setTextColor(51, 65, 85);
      doc.text(formatMoney(row.expense, packet.currency), 355, y, { align: 'right' });
      doc.setTextColor(row.net >= 0 ? 16 : 200, row.net >= 0 ? 130 : 62, row.net >= 0 ? 92 : 78);
      doc.text(formatMoney(row.net, packet.currency), 450, y, { align: 'right' });
      doc.setTextColor(15, 23, 42);
      doc.text(formatMoney(row.projectedBalance, packet.currency), 547, y, { align: 'right' });
      y += 16;
    });
  }

  if (hasPage2) {
    if (hasPage1) {
      doc.addPage();
      currentPage += 1;
      drawPdfHeader(doc, packet, companyName, currentPage, totalPages);
      y = 98;
    }

    if (options.includeNetWorthChart) {
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('Net Worth Trajectory (Assets vs. Liabilities)', 40, y);
      y += 14;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(80, 92, 110);
      const changePrefix = packet.netWorth.periodChange >= 0 ? '+' : '';
      doc.text(
        `Latest Net Worth: ${formatMoney(
          packet.netWorth.latestNetWorth,
          packet.currency
        )}  ·  Assets: ${formatMoney(
          packet.netWorth.latestAssets,
          packet.currency
        )}  ·  Liabilities: ${formatMoney(
          packet.netWorth.latestLiabilities,
          packet.currency
        )}  ·  Change: ${changePrefix}${formatMoney(
          packet.netWorth.periodChange,
          packet.currency
        )} (${changePrefix}${packet.netWorth.periodChangePct.toFixed(1)}%)`,
        40,
        y + 2
      );
      y += 14;

      drawNetWorthVectorChart(doc, packet.netWorth.points, 40, y, 515, 192, packet.currency);
      y += 212;
    }

    if (options.includeCategoryAndPeriods) {
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('Top Spending Categories & Multi-Period Performance', 40, y);
      y += 16;

      // Top categories bar list (up to 6)
      const topCats = packet.categories.slice(0, 6);
      if (topCats.length === 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(100, 112, 130);
        doc.text('No actual category expenses recorded in this scope.', 40, y);
        y += 20;
      } else {
        topCats.forEach((cat) => {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.setTextColor(30, 41, 59);
          doc.text(cat.name.slice(0, 28), 40, y);

          doc.setFont('helvetica', 'normal');
          doc.setTextColor(71, 85, 105);
          doc.text(
            `${formatMoney(cat.amount, packet.currency)} (${cat.pct.toFixed(1)}%)`,
            555,
            y,
            { align: 'right' }
          );

          // Bar background & fill
          doc.setFillColor(232, 237, 246);
          doc.roundedRect(195, y - 7, 240, 7, 3, 3, 'F');
          const fillW = Math.max(4, Math.min(240, (cat.pct / 100) * 240));
          doc.setFillColor(37, 84, 199);
          doc.roundedRect(195, y - 7, fillW, 7, 3, 3, 'F');
          y += 18;
        });
      }

      y += 14;
      // Multi-period comparison table
      doc.setFillColor(238, 243, 250);
      doc.rect(40, y, 515, 20, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      doc.text('Budget Period', 48, y + 13);
      doc.text('Planned Inc', 215, y + 13, { align: 'right' });
      doc.text('Actual Inc', 295, y + 13, { align: 'right' });
      doc.text('Actual Exp', 378, y + 13, { align: 'right' });
      doc.text('Actual Net', 462, y + 13, { align: 'right' });
      doc.text('Savings %', 547, y + 13, { align: 'right' });
      y += 26;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      packet.periods.slice(0, 8).forEach((row) => {
        if (y > 785) return;
        doc.setTextColor(15, 23, 42);
        doc.text(row.name.slice(0, 24), 48, y);
        doc.setTextColor(100, 112, 130);
        doc.text(formatMoney(row.plannedIncome, packet.currency), 215, y, { align: 'right' });
        doc.setTextColor(16, 130, 92);
        doc.text(formatMoney(row.actualIncome, packet.currency), 295, y, { align: 'right' });
        doc.setTextColor(51, 65, 85);
        doc.text(formatMoney(row.actualExpense, packet.currency), 378, y, { align: 'right' });
        doc.setTextColor(15, 23, 42);
        doc.text(formatMoney(row.actualNet, packet.currency), 462, y, { align: 'right' });
        doc.text(`${row.savingsRate.toFixed(1)}%`, 547, y, { align: 'right' });
        y += 17;
      });
    }
  }

  const slug = packet.scopeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const fileName = sanitizeFileName(
    `financial_report_${slug || 'summary'}_${packet.generatedDate}.pdf`,
    'financial_report.pdf'
  );

  return { doc, packet, fileName };
}

export function downloadAutomatedFinancialPdfReport(
  db: BudgetDatabase,
  settings: AppSettings,
  options: FinancialReportOptions
): { packet: CompiledFinancialReportPacket; fileName: string } {
  const { doc, packet, fileName } = buildFinancialReportPdfDocument(db, settings, options);
  doc.save(fileName);
  return { packet, fileName };
}
