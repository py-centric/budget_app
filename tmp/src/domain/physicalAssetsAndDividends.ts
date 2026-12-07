import type {
  DepreciationMethod,
  DepreciationRecord,
  DividendFrequency,
  DividendPayment,
  DividendSchedule,
  Investment,
  PhysicalAsset,
  PhysicalAssetCategory,
} from './types';

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 100) / 100;
}

export const PHYSICAL_ASSET_CATEGORIES: {
  id: PhysicalAssetCategory;
  label: string;
  defaultUsefulLifeYears: number;
}[] = [
  { id: 'machinery', label: 'Industrial Machinery & Plant', defaultUsefulLifeYears: 10 },
  { id: 'vehicle', label: 'Commercial Vehicles & Fleet', defaultUsefulLifeYears: 8 },
  { id: 'equipment', label: 'Production & Studio Equipment', defaultUsefulLifeYears: 5 },
  { id: 'technology', label: 'Compute & Server Hardware', defaultUsefulLifeYears: 4 },
  { id: 'real_property', label: 'Fixtures & Leasehold Improvements', defaultUsefulLifeYears: 15 },
];

export const DEPRECIATION_METHODS: {
  id: DepreciationMethod;
  label: string;
  formulaSummary: string;
}[] = [
  {
    id: 'straight_line',
    label: 'Straight-Line (SL)',
    formulaSummary: '(Purchase Cost − Salvage Value) ÷ Useful Life',
  },
  {
    id: 'double_declining',
    label: 'Double-Declining Balance (DDB)',
    formulaSummary: '(2 ÷ Useful Life) × Opening Book Value (floored at Salvage Value)',
  },
  {
    id: 'sum_of_years_digits',
    label: "Sum-of-the-Years'-Digits (SYD)",
    formulaSummary: '(Remaining Life ÷ SYD) × (Purchase Cost − Salvage Value)',
  },
];

export const DIVIDEND_FREQUENCIES: {
  id: DividendFrequency;
  label: string;
  periodsPerYear: number;
}[] = [
  { id: 'monthly', label: 'Monthly (12x/yr)', periodsPerYear: 12 },
  { id: 'quarterly', label: 'Quarterly (4x/yr)', periodsPerYear: 4 },
  { id: 'semi_annual', label: 'Semi-Annual (2x/yr)', periodsPerYear: 2 },
  { id: 'annual', label: 'Annual (1x/yr)', periodsPerYear: 1 },
  { id: 'special', label: 'One-Time / Special Distribution', periodsPerYear: 1 },
];

export interface DepreciationScheduleRow {
  yearIndex: number; // 1..N
  fiscalYear: number;
  openingBookValue: number;
  annualDepreciation: number;
  monthlyDepreciation: number;
  accumulatedDepreciation: number;
  endingBookValue: number;
  depreciatedPct: number; // percentage of depreciable base consumed
  isRecorded: boolean;
  record?: DepreciationRecord;
}

export interface EvaluatedPhysicalAsset {
  asset: PhysicalAsset;
  purchaseYear: number;
  purchaseCost: number;
  salvageValue: number;
  depreciableBase: number;
  usefulLifeYears: number;
  straightLineAnnualAmount: number;
  currentYearAnnualDepreciation: number;
  currentYearMonthlyDepreciation: number;
  accumulatedDepreciationToDate: number;
  currentBookValue: number;
  depreciatedProgressPct: number;
  remainingUsefulLifeYears: number;
  isCurrentYearRecorded: boolean;
  currentYearRecord?: DepreciationRecord;
  recordedTotalAmount: number;
  schedule: DepreciationScheduleRow[];
}

export interface PhysicalAssetsPortfolioSummary {
  totalPurchaseCost: number;
  totalSalvageValue: number;
  totalDepreciableBase: number;
  totalAnnualDepreciation: number;
  totalMonthlyDepreciation: number;
  totalAccumulatedDepreciation: number;
  totalCurrentBookValue: number;
  overallDepreciatedPct: number;
  recordedCountThisYear: number;
  pendingRecordCountThisYear: number;
  evaluatedAssets: EvaluatedPhysicalAsset[];
}

export function calculateDepreciationSchedule(
  asset: PhysicalAsset,
  referenceYear = 2026
): EvaluatedPhysicalAsset {
  const purchaseCost = round2(Math.max(0, Number(asset.purchaseCost) || 0));
  const salvageValue = round2(
    Math.max(0, Math.min(purchaseCost, Number(asset.salvageValue) || 0))
  );
  const depreciableBase = round2(Math.max(0, purchaseCost - salvageValue));
  const usefulLifeYears = Math.max(1, Math.min(50, Math.round(Number(asset.usefulLifeYears) || 1)));
  const parsedYear = Number((asset.purchaseDate || '2026-01-01').slice(0, 4));
  const purchaseYear = Number.isFinite(parsedYear) && parsedYear >= 1970 ? parsedYear : referenceYear;

  const straightLineAnnualAmount = round2(depreciableBase / usefulLifeYears);
  const recordsByYear = new Map<number, DepreciationRecord>();
  for (const rec of asset.depreciationRecords ?? []) {
    recordsByYear.set(rec.fiscalYear, rec);
  }

  const schedule: DepreciationScheduleRow[] = [];
  let openingBookValue = purchaseCost;
  let accumulatedDepreciation = 0;
  const sydDenominator = (usefulLifeYears * (usefulLifeYears + 1)) / 2;

  for (let i = 1; i <= usefulLifeYears; i++) {
    const fiscalYear = purchaseYear + i - 1;
    const remainingDepreciable = round2(Math.max(0, openingBookValue - salvageValue));
    let annualDepreciation = 0;

    if (remainingDepreciable <= 0) {
      annualDepreciation = 0;
    } else if (i === usefulLifeYears) {
      // Final year settles exact remaining depreciable base to reach salvage value
      annualDepreciation = remainingDepreciable;
    } else if (asset.depreciationMethod === 'double_declining') {
      const ddbRate = 2 / usefulLifeYears;
      const rawDdb = round2(openingBookValue * ddbRate);
      const remainingYears = usefulLifeYears - i + 1;
      const switchOverStraightLine = round2(remainingDepreciable / remainingYears);
      annualDepreciation = Math.min(
        remainingDepreciable,
        Math.max(rawDdb, switchOverStraightLine)
      );
    } else if (asset.depreciationMethod === 'sum_of_years_digits') {
      const remainingLife = usefulLifeYears - i + 1;
      annualDepreciation = Math.min(
        remainingDepreciable,
        round2((depreciableBase * remainingLife) / sydDenominator)
      );
    } else {
      // straight_line
      annualDepreciation = Math.min(remainingDepreciable, straightLineAnnualAmount);
    }

    accumulatedDepreciation = round2(accumulatedDepreciation + annualDepreciation);
    const endingBookValue = round2(Math.max(salvageValue, purchaseCost - accumulatedDepreciation));
    const monthlyDepreciation = round2(annualDepreciation / 12);
    const depreciatedPct =
      depreciableBase > 0
        ? Math.min(100, round2((accumulatedDepreciation / depreciableBase) * 100))
        : 100;
    const existingRecord = recordsByYear.get(fiscalYear);

    schedule.push({
      yearIndex: i,
      fiscalYear,
      openingBookValue,
      annualDepreciation,
      monthlyDepreciation,
      accumulatedDepreciation,
      endingBookValue,
      depreciatedPct,
      isRecorded: Boolean(existingRecord),
      record: existingRecord,
    });

    openingBookValue = endingBookValue;
  }

  // Locate the row for referenceYear (or clamp to nearest boundary)
  const currentRow =
    schedule.find((r) => r.fiscalYear === referenceYear) ??
    (referenceYear < purchaseYear
      ? schedule[0]
      : schedule[schedule.length - 1]);

  const currentYearAnnualDepreciation =
    referenceYear >= purchaseYear && referenceYear < purchaseYear + usefulLifeYears
      ? currentRow?.annualDepreciation ?? straightLineAnnualAmount
      : referenceYear < purchaseYear
      ? schedule[0]?.annualDepreciation ?? straightLineAnnualAmount
      : 0;

  const currentYearMonthlyDepreciation = round2(currentYearAnnualDepreciation / 12);

  // Accumulated depreciation to date includes all elapsed years up to referenceYear (plus any explicit records)
  let accumulatedDepreciationToDate = 0;
  if (referenceYear < purchaseYear) {
    accumulatedDepreciationToDate = 0;
  } else {
    const rowsThroughReference = schedule.filter((r) => r.fiscalYear <= referenceYear);
    const scheduledAccumulated =
      rowsThroughReference.length > 0
        ? rowsThroughReference[rowsThroughReference.length - 1].accumulatedDepreciation
        : 0;
    const recordedAccumulated = (asset.depreciationRecords ?? []).reduce(
      (sum, r) => sum + (Number(r.amount) || 0),
      0
    );
    accumulatedDepreciationToDate = round2(
      Math.min(depreciableBase, Math.max(scheduledAccumulated, recordedAccumulated))
    );
  }

  const currentBookValue = round2(
    Math.max(salvageValue, purchaseCost - accumulatedDepreciationToDate)
  );
  const depreciatedProgressPct =
    depreciableBase > 0
      ? Math.min(100, round2((accumulatedDepreciationToDate / depreciableBase) * 100))
      : 100;

  const elapsedYears = Math.max(0, referenceYear - purchaseYear + 1);
  const remainingUsefulLifeYears = Math.max(0, usefulLifeYears - elapsedYears);
  const currentYearRecord = recordsByYear.get(referenceYear);
  const isCurrentYearRecorded = Boolean(currentYearRecord);
  const recordedTotalAmount = round2(
    (asset.depreciationRecords ?? []).reduce((sum, r) => sum + (Number(r.amount) || 0), 0)
  );

  return {
    asset: {
      ...asset,
      purchaseCost,
      salvageValue,
      usefulLifeYears,
    },
    purchaseYear,
    purchaseCost,
    salvageValue,
    depreciableBase,
    usefulLifeYears,
    straightLineAnnualAmount,
    currentYearAnnualDepreciation,
    currentYearMonthlyDepreciation,
    accumulatedDepreciationToDate,
    currentBookValue,
    depreciatedProgressPct,
    remainingUsefulLifeYears,
    isCurrentYearRecorded,
    currentYearRecord,
    recordedTotalAmount,
    schedule,
  };
}

export function evaluatePhysicalAssetsPortfolio(
  assets: PhysicalAsset[] = [],
  referenceYear = 2026
): PhysicalAssetsPortfolioSummary {
  const evaluatedAssets = assets.map((a) => calculateDepreciationSchedule(a, referenceYear));

  const totalPurchaseCost = round2(
    evaluatedAssets.reduce((sum, item) => sum + item.purchaseCost, 0)
  );
  const totalSalvageValue = round2(
    evaluatedAssets.reduce((sum, item) => sum + item.salvageValue, 0)
  );
  const totalDepreciableBase = round2(
    evaluatedAssets.reduce((sum, item) => sum + item.depreciableBase, 0)
  );
  const totalAnnualDepreciation = round2(
    evaluatedAssets.reduce((sum, item) => sum + item.currentYearAnnualDepreciation, 0)
  );
  const totalMonthlyDepreciation = round2(totalAnnualDepreciation / 12);
  const totalAccumulatedDepreciation = round2(
    evaluatedAssets.reduce((sum, item) => sum + item.accumulatedDepreciationToDate, 0)
  );
  const totalCurrentBookValue = round2(
    evaluatedAssets.reduce((sum, item) => sum + item.currentBookValue, 0)
  );
  const overallDepreciatedPct =
    totalDepreciableBase > 0
      ? Math.min(100, round2((totalAccumulatedDepreciation / totalDepreciableBase) * 100))
      : 0;

  const recordedCountThisYear = evaluatedAssets.filter((e) => e.isCurrentYearRecorded).length;
  const pendingRecordCountThisYear = evaluatedAssets.filter(
    (e) => !e.isCurrentYearRecorded && e.currentYearAnnualDepreciation > 0
  ).length;

  return {
    totalPurchaseCost,
    totalSalvageValue,
    totalDepreciableBase,
    totalAnnualDepreciation,
    totalMonthlyDepreciation,
    totalAccumulatedDepreciation,
    totalCurrentBookValue,
    overallDepreciatedPct,
    recordedCountThisYear,
    pendingRecordCountThisYear,
    evaluatedAssets,
  };
}

export interface AssetDividendYieldBreakdown {
  investmentId?: string;
  symbol: string;
  assetName: string;
  assetClass: string;
  shares: number;
  costBasis: number;
  currentValue: number;
  paymentCount: number;
  totalDividendsLogged: number;
  totalNetDividendsLogged: number;
  ytdDividends: number;
  annualizedDividend: number;
  scheduledAnnualDividend: number;
  currentDividendYieldPct: number; // Annualized Dividend / Current Value
  realizedYieldPct: number; // Total Logged Dividends / Current Value
  yieldOnCostPct: number; // Annualized Dividend / Cost Basis
  latestPayment?: DividendPayment;
  recurringSchedule?: DividendSchedule;
}

export interface DividendPortfolioEvaluation {
  totalDividendsLogged: number;
  totalNetDividendsLogged: number;
  ytdDividendsLogged: number;
  totalAnnualizedDividends: number;
  monthlyAverageDividend: number;
  totalPortfolioMarketValue: number;
  totalPortfolioCostBasis: number;
  dividendPayingMarketValue: number;
  portfolioDividendYieldPct: number;
  realizedPortfolioYieldPct: number;
  portfolioYieldOnCostPct: number;
  dripReinvestedTotal: number;
  cashPayoutTotal: number;
  assetBreakdowns: AssetDividendYieldBreakdown[];
  sortedPayments: DividendPayment[];
}

export function getFrequencyPeriodsPerYear(frequency: DividendFrequency): number {
  const found = DIVIDEND_FREQUENCIES.find((f) => f.id === frequency);
  return found ? found.periodsPerYear : 4;
}

export function evaluateDividendPortfolio(
  investments: Investment[] = [],
  payments: DividendPayment[] = [],
  referenceYear = 2026,
  schedules: DividendSchedule[] = []
): DividendPortfolioEvaluation {
  const sortedPayments = [...payments].sort((a, b) =>
    b.paymentDate.localeCompare(a.paymentDate)
  );

  const paymentsBySymbol = new Map<string, DividendPayment[]>();
  for (const p of sortedPayments) {
    const sym = (p.symbol || 'OTHER').trim().toUpperCase();
    const list = paymentsBySymbol.get(sym) ?? [];
    list.push(p);
    paymentsBySymbol.set(sym, list);
  }

  const scheduleBySymbol = new Map<string, DividendSchedule>();
  for (const s of schedules) {
    const sym = (s.symbol || '').trim().toUpperCase();
    if (sym && (!scheduleBySymbol.has(sym) || s.active)) {
      scheduleBySymbol.set(sym, s);
    }
  }

  const seenSymbols = new Set<string>();
  const assetBreakdowns: AssetDividendYieldBreakdown[] = [];

  const buildBreakdown = (params: {
    investmentId?: string;
    symbol: string;
    assetName: string;
    assetClass: string;
    shares: number;
    costBasis: number;
    currentValue: number;
    assetPayments: DividendPayment[];
  }): AssetDividendYieldBreakdown => {
    const {
      investmentId,
      symbol,
      assetName,
      assetClass,
      shares,
      costBasis,
      currentValue,
      assetPayments,
    } = params;

    const totalDividendsLogged = round2(
      assetPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
    );
    const totalNetDividendsLogged = round2(
      assetPayments.reduce((sum, p) => sum + (Number(p.netAmount ?? p.amount) || 0), 0)
    );
    const ytdPrefix = `${referenceYear}-`;
    const ytdDividends = round2(
      assetPayments
        .filter((p) => p.paymentDate.startsWith(ytdPrefix))
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
    );

    const recurringSchedule = scheduleBySymbol.get(symbol);
    const scheduledAnnualDividend =
      recurringSchedule && recurringSchedule.active
        ? round2(
            (Number(recurringSchedule.amountPerDistribution) || 0) *
              getFrequencyPeriodsPerYear(recurringSchedule.frequency)
          )
        : 0;

    const latestPayment = assetPayments[0];
    let annualizedFromPayments = 0;
    if (latestPayment) {
      const latestRegular =
        assetPayments.find((p) => p.frequency !== 'special') ?? latestPayment;
      const multiplier = getFrequencyPeriodsPerYear(latestRegular.frequency);
      const projectedFromLatest = round2((Number(latestRegular.amount) || 0) * multiplier);
      annualizedFromPayments = Math.max(ytdDividends, projectedFromLatest);
    }

    const annualizedDividend =
      scheduledAnnualDividend > 0
        ? Math.max(scheduledAnnualDividend, ytdDividends)
        : annualizedFromPayments;

    const currentDividendYieldPct =
      currentValue > 0 ? round2((annualizedDividend / currentValue) * 100) : 0;
    const realizedYieldPct =
      currentValue > 0 ? round2((totalDividendsLogged / currentValue) * 100) : 0;
    const yieldOnCostPct =
      costBasis > 0 ? round2((annualizedDividend / costBasis) * 100) : 0;

    return {
      investmentId,
      symbol,
      assetName,
      assetClass,
      shares,
      costBasis,
      currentValue,
      paymentCount: assetPayments.length,
      totalDividendsLogged,
      totalNetDividendsLogged,
      ytdDividends,
      annualizedDividend,
      scheduledAnnualDividend,
      currentDividendYieldPct,
      realizedYieldPct,
      yieldOnCostPct,
      latestPayment,
      recurringSchedule,
    };
  };

  for (const inv of investments) {
    const sym = inv.symbol.trim().toUpperCase();
    seenSymbols.add(sym);
    const assetPayments = paymentsBySymbol.get(sym) ?? [];
    assetBreakdowns.push(
      buildBreakdown({
        investmentId: inv.id,
        symbol: sym,
        assetName: inv.name,
        assetClass: inv.assetClass,
        shares: inv.shares,
        costBasis: inv.costBasis,
        currentValue: inv.currentValue,
        assetPayments,
      })
    );
  }

  // Also include any custom dividend symbols that aren't in db.investments
  for (const [sym, assetPayments] of paymentsBySymbol.entries()) {
    if (seenSymbols.has(sym)) continue;
    seenSymbols.add(sym);
    const first = assetPayments[0];
    const impliedValue =
      first && first.sharesHeldAtDistribution && first.sharesHeldAtDistribution > 0
        ? round2(first.sharesHeldAtDistribution * 100)
        : round2((first?.amount ?? 100) * 25);
    assetBreakdowns.push(
      buildBreakdown({
        symbol: sym,
        assetName: first?.assetName || sym,
        assetClass: 'Equity',
        shares: first?.sharesHeldAtDistribution ?? 100,
        costBasis: impliedValue,
        currentValue: impliedValue,
        assetPayments,
      })
    );
  }

  // Also include any custom schedule symbols not in db.investments or payments
  for (const [sym, sched] of scheduleBySymbol.entries()) {
    if (seenSymbols.has(sym)) continue;
    seenSymbols.add(sym);
    const impliedValue = round2(
      Math.max(1000, sched.amountPerDistribution * getFrequencyPeriodsPerYear(sched.frequency) * 25)
    );
    assetBreakdowns.push(
      buildBreakdown({
        symbol: sym,
        assetName: sched.assetName || sym,
        assetClass: 'Equity',
        shares: sched.shares ?? 100,
        costBasis: impliedValue,
        currentValue: impliedValue,
        assetPayments: [],
      })
    );
  }

  // Sort breakdowns by total dividends logged descending, then annualized dividend descending
  assetBreakdowns.sort(
    (a, b) =>
      b.totalDividendsLogged - a.totalDividendsLogged ||
      b.annualizedDividend - a.annualizedDividend ||
      b.currentValue - a.currentValue
  );

  const totalDividendsLogged = round2(
    sortedPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  );
  const totalNetDividendsLogged = round2(
    sortedPayments.reduce((sum, p) => sum + (Number(p.netAmount ?? p.amount) || 0), 0)
  );
  const ytdPrefix = `${referenceYear}-`;
  const ytdDividendsLogged = round2(
    sortedPayments
      .filter((p) => p.paymentDate.startsWith(ytdPrefix))
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  );

  const totalAnnualizedDividends = round2(
    assetBreakdowns.reduce((sum, a) => sum + a.annualizedDividend, 0)
  );
  const monthlyAverageDividend = round2(totalAnnualizedDividends / 12);

  const totalPortfolioMarketValue = round2(
    assetBreakdowns.reduce((sum, a) => sum + a.currentValue, 0)
  );
  const totalPortfolioCostBasis = round2(
    assetBreakdowns.reduce((sum, a) => sum + a.costBasis, 0)
  );
  const dividendPayingMarketValue = round2(
    assetBreakdowns
      .filter((a) => a.paymentCount > 0 || a.annualizedDividend > 0)
      .reduce((sum, a) => sum + a.currentValue, 0)
  );

  const portfolioDividendYieldPct =
    totalPortfolioMarketValue > 0
      ? round2((totalAnnualizedDividends / totalPortfolioMarketValue) * 100)
      : 0;
  const realizedPortfolioYieldPct =
    totalPortfolioMarketValue > 0
      ? round2((totalDividendsLogged / totalPortfolioMarketValue) * 100)
      : 0;
  const portfolioYieldOnCostPct =
    totalPortfolioCostBasis > 0
      ? round2((totalAnnualizedDividends / totalPortfolioCostBasis) * 100)
      : 0;

  const dripReinvestedTotal = round2(
    sortedPayments
      .filter((p) => p.reinvested)
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  );
  const cashPayoutTotal = round2(
    sortedPayments
      .filter((p) => !p.reinvested)
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  );

  return {
    totalDividendsLogged,
    totalNetDividendsLogged,
    ytdDividendsLogged,
    totalAnnualizedDividends,
    monthlyAverageDividend,
    totalPortfolioMarketValue,
    totalPortfolioCostBasis,
    dividendPayingMarketValue,
    portfolioDividendYieldPct,
    realizedPortfolioYieldPct,
    portfolioYieldOnCostPct,
    dripReinvestedTotal,
    cashPayoutTotal,
    assetBreakdowns,
    sortedPayments,
  };
}

// ============================================================================
// VISUAL DIVIDEND YIELD VS. HISTORICAL BENCHMARKS & MARKET AVERAGES ENGINE
// ============================================================================

export type MarketBenchmarkId =
  | 'sp500'
  | 'dividend_aristocrats'
  | 'global_ex_us'
  | 'reit_index'
  | 'us_10y_treasury'
  | 'us_3m_tbill';

export interface MarketYieldBenchmark {
  id: MarketBenchmarkId;
  label: string;
  shortLabel: string;
  yieldPct: number;
  historical5YrAvgPct: number;
  category: string;
  description: string;
}

export const MARKET_DIVIDEND_BENCHMARKS: MarketYieldBenchmark[] = [
  {
    id: 'sp500',
    label: 'S&P 500 Market Average (1.35%)',
    shortLabel: 'S&P 500 Avg',
    yieldPct: 1.35,
    historical5YrAvgPct: 1.54,
    category: 'Broad US Equity',
    description: 'Large-cap US equity market capitalization-weighted dividend yield average',
  },
  {
    id: 'dividend_aristocrats',
    label: 'S&P 500 Dividend Aristocrats (3.45%)',
    shortLabel: 'Div Aristocrats',
    yieldPct: 3.45,
    historical5YrAvgPct: 3.25,
    category: 'High-Yield Equity',
    description: 'Companies with 25+ consecutive years of annual dividend increases',
  },
  {
    id: 'global_ex_us',
    label: 'MSCI ACWI Ex-US Market Average (3.10%)',
    shortLabel: 'Global Ex-US Avg',
    yieldPct: 3.1,
    historical5YrAvgPct: 3.02,
    category: 'International Equity',
    description: 'Developed and emerging international equity market average dividend yield',
  },
  {
    id: 'reit_index',
    label: 'FTSE Nareit Equity REITs Average (3.95%)',
    shortLabel: 'US REIT Avg',
    yieldPct: 3.95,
    historical5YrAvgPct: 3.82,
    category: 'Real Estate / REIT',
    description: 'Commercial and residential real estate investment trust average yield',
  },
  {
    id: 'us_10y_treasury',
    label: 'US 10-Year Treasury Note (4.20%)',
    shortLabel: '10Y Treasury',
    yieldPct: 4.2,
    historical5YrAvgPct: 3.15,
    category: 'Fixed Income',
    description: 'Risk-free sovereign intermediate duration fixed-income benchmark',
  },
  {
    id: 'us_3m_tbill',
    label: 'US 3-Month T-Bill / Money Market (5.15%)',
    shortLabel: '3M T-Bill Rate',
    yieldPct: 5.15,
    historical5YrAvgPct: 3.4,
    category: 'Cash & Short Duration',
    description: 'Short-term sovereign Treasury bill and institutional money market yield',
  },
];

export interface AssetHistoricalYieldProfile {
  symbol: string;
  historical5YrAvgYieldPct: number;
  min5YrYieldPct: number;
  max5YrYieldPct: number;
  sectorMarketAvgYieldPct: number;
  sectorBenchmarkLabel: string;
}

const KNOWN_ASSET_BENCHMARK_PROFILES: Record<string, AssetHistoricalYieldProfile> = {
  VTI: {
    symbol: 'VTI',
    historical5YrAvgYieldPct: 1.52,
    min5YrYieldPct: 1.24,
    max5YrYieldPct: 1.85,
    sectorMarketAvgYieldPct: 1.35,
    sectorBenchmarkLabel: 'US Total Market Equity Avg',
  },
  VXUS: {
    symbol: 'VXUS',
    historical5YrAvgYieldPct: 3.05,
    min5YrYieldPct: 2.65,
    max5YrYieldPct: 3.55,
    sectorMarketAvgYieldPct: 3.1,
    sectorBenchmarkLabel: 'Global Ex-US Equity Avg',
  },
  SGOV: {
    symbol: 'SGOV',
    historical5YrAvgYieldPct: 3.6,
    min5YrYieldPct: 0.15,
    max5YrYieldPct: 5.35,
    sectorMarketAvgYieldPct: 4.85,
    sectorBenchmarkLabel: 'Short-Term Treasury ETF Avg',
  },
  VNQ: {
    symbol: 'VNQ',
    historical5YrAvgYieldPct: 3.85,
    min5YrYieldPct: 3.1,
    max5YrYieldPct: 4.45,
    sectorMarketAvgYieldPct: 3.95,
    sectorBenchmarkLabel: 'US Equity REIT Sector Avg',
  },
  MSFT: {
    symbol: 'MSFT',
    historical5YrAvgYieldPct: 0.82,
    min5YrYieldPct: 0.68,
    max5YrYieldPct: 1.05,
    sectorMarketAvgYieldPct: 0.9,
    sectorBenchmarkLabel: 'Large-Cap Technology Avg',
  },
  SPAXX: {
    symbol: 'SPAXX',
    historical5YrAvgYieldPct: 3.4,
    min5YrYieldPct: 0.05,
    max5YrYieldPct: 5.05,
    sectorMarketAvgYieldPct: 4.65,
    sectorBenchmarkLabel: 'Gov Money Market Fund Avg',
  },
  SCHD: {
    symbol: 'SCHD',
    historical5YrAvgYieldPct: 3.38,
    min5YrYieldPct: 2.85,
    max5YrYieldPct: 3.85,
    sectorMarketAvgYieldPct: 3.45,
    sectorBenchmarkLabel: 'US Dividend Equity ETF Avg',
  },
};

export function getAssetHistoricalBenchmarkProfile(
  symbol: string,
  assetClass = 'Equity'
): AssetHistoricalYieldProfile {
  const sym = (symbol || '').trim().toUpperCase();
  if (KNOWN_ASSET_BENCHMARK_PROFILES[sym]) {
    return KNOWN_ASSET_BENCHMARK_PROFILES[sym];
  }
  switch (assetClass) {
    case 'Bond':
      return {
        symbol: sym,
        historical5YrAvgYieldPct: 3.65,
        min5YrYieldPct: 1.8,
        max5YrYieldPct: 5.2,
        sectorMarketAvgYieldPct: 4.2,
        sectorBenchmarkLabel: 'Fixed Income Bond Avg',
      };
    case 'Real Estate':
      return {
        symbol: sym,
        historical5YrAvgYieldPct: 3.85,
        min5YrYieldPct: 3.0,
        max5YrYieldPct: 4.6,
        sectorMarketAvgYieldPct: 3.95,
        sectorBenchmarkLabel: 'Real Estate / REIT Avg',
      };
    case 'Cash Equivalent':
      return {
        symbol: sym,
        historical5YrAvgYieldPct: 3.4,
        min5YrYieldPct: 0.1,
        max5YrYieldPct: 5.1,
        sectorMarketAvgYieldPct: 4.65,
        sectorBenchmarkLabel: 'Money Market Average',
      };
    case 'ETF':
      return {
        symbol: sym,
        historical5YrAvgYieldPct: 1.95,
        min5YrYieldPct: 1.3,
        max5YrYieldPct: 2.6,
        sectorMarketAvgYieldPct: 1.85,
        sectorBenchmarkLabel: 'Broad Index ETF Avg',
      };
    default:
      return {
        symbol: sym,
        historical5YrAvgYieldPct: 1.65,
        min5YrYieldPct: 1.1,
        max5YrYieldPct: 2.4,
        sectorMarketAvgYieldPct: 1.55,
        sectorBenchmarkLabel: 'Broad Equity Market Avg',
      };
  }
}

export type YieldComparisonMode = 'current_yield' | 'yield_on_cost';
export type BenchmarkPerformanceStatus = 'outperforming' | 'inline' | 'underperforming';

export interface AssetYieldBenchmarkComparisonRow {
  symbol: string;
  assetName: string;
  assetClass: string;
  currentValue: number;
  annualizedDividend: number;
  currentYieldPct: number;
  yieldOnCostPct: number;
  activeYieldPct: number; // currentYieldPct or yieldOnCostPct based on mode
  historical5YrAvgYieldPct: number;
  min5YrYieldPct: number;
  max5YrYieldPct: number;
  sectorMarketAvgYieldPct: number;
  sectorBenchmarkLabel: string;
  selectedMarketBenchmarkYieldPct: number;
  spreadVsHistoricalPct: number;
  spreadVsHistoricalBps: number;
  spreadVsSectorPct: number;
  spreadVsSectorBps: number;
  spreadVsMarketBenchmarkPct: number;
  spreadVsMarketBenchmarkBps: number;
  statusVsHistorical: BenchmarkPerformanceStatus;
  statusVsMarketBenchmark: BenchmarkPerformanceStatus;
  activeBarWidthPct: number;
  historicalBarWidthPct: number;
  sectorBarWidthPct: number;
}

export interface PortfolioYieldBenchmarkSummary {
  selectedBenchmark: MarketYieldBenchmark;
  comparisonMode: YieldComparisonMode;
  maxChartYieldPct: number;
  benchmarkLinePositionPct: number;
  portfolioActiveYieldPct: number;
  weightedHistorical5YrAvgPct: number;
  weightedSectorMarketAvgPct: number;
  portfolioSpreadVsHistoricalBps: number;
  portfolioSpreadVsBenchmarkBps: number;
  outperformingHistoricalCount: number;
  outperformingBenchmarkCount: number;
  rows: AssetYieldBenchmarkComparisonRow[];
}

function classifyYieldSpreadStatus(spreadPct: number): BenchmarkPerformanceStatus {
  if (spreadPct >= 0.1) return 'outperforming';
  if (spreadPct <= -0.1) return 'underperforming';
  return 'inline';
}

export function evaluateYieldBenchmarkComparison(params: {
  assetBreakdowns: AssetDividendYieldBreakdown[];
  portfolioDividendYieldPct: number;
  portfolioYieldOnCostPct: number;
  selectedBenchmarkId?: MarketBenchmarkId;
  comparisonMode?: YieldComparisonMode;
}): PortfolioYieldBenchmarkSummary {
  const selectedBenchmark =
    MARKET_DIVIDEND_BENCHMARKS.find((b) => b.id === params.selectedBenchmarkId) ??
    MARKET_DIVIDEND_BENCHMARKS[0];
  const comparisonMode: YieldComparisonMode = params.comparisonMode ?? 'current_yield';

  const totalValue = params.assetBreakdowns.reduce((sum, a) => sum + Math.max(0, a.currentValue), 0);

  // Determine raw rows first to find maximum scale for the visual bars
  const rawRows = params.assetBreakdowns.map((asset) => {
    const profile = getAssetHistoricalBenchmarkProfile(asset.symbol, asset.assetClass);
    const activeYieldPct =
      comparisonMode === 'yield_on_cost'
        ? asset.yieldOnCostPct
        : asset.currentDividendYieldPct;

    const spreadVsHistoricalPct = round2(activeYieldPct - profile.historical5YrAvgYieldPct);
    const spreadVsSectorPct = round2(activeYieldPct - profile.sectorMarketAvgYieldPct);
    const spreadVsMarketBenchmarkPct = round2(activeYieldPct - selectedBenchmark.yieldPct);

    return {
      symbol: asset.symbol,
      assetName: asset.assetName,
      assetClass: asset.assetClass,
      currentValue: asset.currentValue,
      annualizedDividend: asset.annualizedDividend,
      currentYieldPct: asset.currentDividendYieldPct,
      yieldOnCostPct: asset.yieldOnCostPct,
      activeYieldPct,
      historical5YrAvgYieldPct: profile.historical5YrAvgYieldPct,
      min5YrYieldPct: profile.min5YrYieldPct,
      max5YrYieldPct: profile.max5YrYieldPct,
      sectorMarketAvgYieldPct: profile.sectorMarketAvgYieldPct,
      sectorBenchmarkLabel: profile.sectorBenchmarkLabel,
      selectedMarketBenchmarkYieldPct: selectedBenchmark.yieldPct,
      spreadVsHistoricalPct,
      spreadVsHistoricalBps: Math.round(spreadVsHistoricalPct * 100),
      spreadVsSectorPct,
      spreadVsSectorBps: Math.round(spreadVsSectorPct * 100),
      spreadVsMarketBenchmarkPct,
      spreadVsMarketBenchmarkBps: Math.round(spreadVsMarketBenchmarkPct * 100),
      statusVsHistorical: classifyYieldSpreadStatus(spreadVsHistoricalPct),
      statusVsMarketBenchmark: classifyYieldSpreadStatus(spreadVsMarketBenchmarkPct),
    };
  });

  const highestDataValue = rawRows.reduce(
    (max, r) =>
      Math.max(
        max,
        r.activeYieldPct,
        r.historical5YrAvgYieldPct,
        r.sectorMarketAvgYieldPct,
        r.max5YrYieldPct
      ),
    selectedBenchmark.yieldPct
  );
  const maxChartYieldPct = round2(Math.max(5.5, highestDataValue * 1.15));
  const benchmarkLinePositionPct = round2(
    Math.min(100, Math.max(0, (selectedBenchmark.yieldPct / maxChartYieldPct) * 100))
  );

  const rows: AssetYieldBenchmarkComparisonRow[] = rawRows.map((r) => ({
    ...r,
    activeBarWidthPct: round2(
      Math.min(100, Math.max(2, (r.activeYieldPct / maxChartYieldPct) * 100))
    ),
    historicalBarWidthPct: round2(
      Math.min(100, Math.max(2, (r.historical5YrAvgYieldPct / maxChartYieldPct) * 100))
    ),
    sectorBarWidthPct: round2(
      Math.min(100, Math.max(2, (r.sectorMarketAvgYieldPct / maxChartYieldPct) * 100))
    ),
  }));

  const portfolioActiveYieldPct =
    comparisonMode === 'yield_on_cost'
      ? params.portfolioYieldOnCostPct
      : params.portfolioDividendYieldPct;

  const weightedHistorical5YrAvgPct =
    totalValue > 0
      ? round2(
          rows.reduce((sum, r) => sum + r.historical5YrAvgYieldPct * r.currentValue, 0) /
            totalValue
        )
      : selectedBenchmark.historical5YrAvgPct;

  const weightedSectorMarketAvgPct =
    totalValue > 0
      ? round2(
          rows.reduce((sum, r) => sum + r.sectorMarketAvgYieldPct * r.currentValue, 0) /
            totalValue
        )
      : selectedBenchmark.yieldPct;

  const portfolioSpreadVsHistoricalBps = Math.round(
    (portfolioActiveYieldPct - weightedHistorical5YrAvgPct) * 100
  );
  const portfolioSpreadVsBenchmarkBps = Math.round(
    (portfolioActiveYieldPct - selectedBenchmark.yieldPct) * 100
  );

  const outperformingHistoricalCount = rows.filter(
    (r) => r.statusVsHistorical === 'outperforming'
  ).length;
  const outperformingBenchmarkCount = rows.filter(
    (r) => r.statusVsMarketBenchmark === 'outperforming'
  ).length;

  return {
    selectedBenchmark,
    comparisonMode,
    maxChartYieldPct,
    benchmarkLinePositionPct,
    portfolioActiveYieldPct,
    weightedHistorical5YrAvgPct,
    weightedSectorMarketAvgPct,
    portfolioSpreadVsHistoricalBps,
    portfolioSpreadVsBenchmarkBps,
    outperformingHistoricalCount,
    outperformingBenchmarkCount,
    rows,
  };
}

// ============================================================================
// RECURRING DIVIDEND SCHEDULES & AUTOMATED FUTURE INCOME PROJECTION ENGINE
// ============================================================================

export const RECURRING_DIVIDEND_FREQUENCIES: {
  id: Exclude<DividendFrequency, 'special'>;
  label: string;
  shortLabel: string;
  periodsPerYear: number;
  monthsStep: number;
}[] = [
  { id: 'monthly', label: 'Monthly (12x/yr)', shortLabel: 'Monthly', periodsPerYear: 12, monthsStep: 1 },
  { id: 'quarterly', label: 'Quarterly (4x/yr)', shortLabel: 'Quarterly', periodsPerYear: 4, monthsStep: 3 },
  { id: 'semi_annual', label: 'Semi-Annual (2x/yr)', shortLabel: 'Semi-Annual', periodsPerYear: 2, monthsStep: 6 },
  { id: 'annual', label: 'Annually (1x/yr)', shortLabel: 'Annually', periodsPerYear: 1, monthsStep: 12 },
];

export function advanceDividendScheduleDate(
  dateIso: string,
  frequency: Exclude<DividendFrequency, 'special'>
): string {
  const parts = (dateIso || '2026-12-01').split('-').map((n) => Number(n));
  const year = Number.isFinite(parts[0]) && parts[0] >= 1970 ? parts[0] : 2026;
  const month = Number.isFinite(parts[1]) && parts[1] >= 1 && parts[1] <= 12 ? parts[1] : 12;
  const day = Number.isFinite(parts[2]) && parts[2] >= 1 && parts[2] <= 31 ? parts[2] : 15;

  const stepMonths =
    frequency === 'monthly'
      ? 1
      : frequency === 'quarterly'
      ? 3
      : frequency === 'semi_annual'
      ? 6
      : 12;

  const totalMonths = (year * 12 + (month - 1)) + stepMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  const maxDaysInTargetMonth = new Date(nextYear, nextMonth, 0).getDate();
  const clampedDay = Math.min(day, maxDaysInTargetMonth);

  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export interface ProjectedDividendDistribution {
  id: string;
  scheduleId: string;
  symbol: string;
  assetName: string;
  frequency: Exclude<DividendFrequency, 'special'>;
  paymentDate: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  amount: number;
  reinvested: boolean;
  accountId: string;
}

export interface MonthlyDividendProjectionBucket {
  monthKey: string; // YYYY-MM
  label: string; // e.g. 'Dec 2026'
  shortMonth: string; // e.g. 'Dec'
  year: number;
  month: number;
  totalAmount: number;
  dripAmount: number;
  cashAmount: number;
  barHeightPct: number;
  distributions: ProjectedDividendDistribution[];
}

export interface FutureDividendProjectionSummary {
  horizonMonths: number;
  startDate: string;
  endDate: string;
  totalProjectedIncome: number;
  projectedMonthlyAverage: number;
  projectedNextQuarterIncome: number;
  projectedDripTotal: number;
  projectedCashTotal: number;
  activeScheduleCount: number;
  totalDistributionEventsCount: number;
  byFrequency: Record<Exclude<DividendFrequency, 'special'>, { count: number; annualTotal: number }>;
  monthlyBuckets: MonthlyDividendProjectionBucket[];
  upcomingDistributions: ProjectedDividendDistribution[];
}

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function projectFutureDividendIncome(
  schedules: DividendSchedule[] = [],
  options?: {
    horizonMonths?: number;
    startDate?: string;
    simulateDripCompounding?: boolean;
  }
): FutureDividendProjectionSummary {
  const horizonMonths = Math.max(1, Math.min(36, Math.round(options?.horizonMonths ?? 12)));
  const startDate = options?.startDate || '2026-11-23';
  const simulateDrip = options?.simulateDripCompounding ?? false;

  const startParts = startDate.split('-').map(Number);
  const startYear = Number.isFinite(startParts[0]) ? startParts[0] : 2026;
  const startMonth = Number.isFinite(startParts[1]) ? startParts[1] : 11;

  // Build N monthly buckets starting from the month of startDate (or next month if past 25th, let's start Dec 2026 when startDate is 2026-11-23 so all 12 upcoming calendar months Dec 2026 - Nov 2027 are shown clearly, while still capturing any late-Nov distributions in the first bucket if startMonth is included).
  // Wait: let's make the 12 buckets start from the earliest upcoming month (Dec 2026 if all nextPaymentDates are >= 2026-12-01, or startMonth if there is an active schedule in startMonth >= startDate).
  const activeSchedules = schedules.filter((s) => s.active && s.amountPerDistribution > 0);
  const hasCurrentMonthUpcoming = activeSchedules.some(
    (s) =>
      s.nextPaymentDate >= startDate &&
      s.nextPaymentDate.slice(0, 7) === `${startYear}-${String(startMonth).padStart(2, '0')}`
  );

  const firstBucketMonthOffset = hasCurrentMonthUpcoming ? 0 : 1;
  const bucketMap = new Map<string, MonthlyDividendProjectionBucket>();
  const monthlyBuckets: MonthlyDividendProjectionBucket[] = [];

  for (let i = 0; i < horizonMonths; i++) {
    const absMonth = startYear * 12 + (startMonth - 1) + firstBucketMonthOffset + i;
    const yr = Math.floor(absMonth / 12);
    const mo = (absMonth % 12) + 1;
    const monthKey = `${yr}-${String(mo).padStart(2, '0')}`;
    const shortMonth = SHORT_MONTH_NAMES[mo - 1] ?? 'Jan';
    const label = `${shortMonth} ${yr}`;

    const bucket: MonthlyDividendProjectionBucket = {
      monthKey,
      label,
      shortMonth,
      year: yr,
      month: mo,
      totalAmount: 0,
      dripAmount: 0,
      cashAmount: 0,
      barHeightPct: 0,
      distributions: [],
    };
    bucketMap.set(monthKey, bucket);
    monthlyBuckets.push(bucket);
  }

  const lastBucket = monthlyBuckets[monthlyBuckets.length - 1];
  const endDate = lastBucket
    ? `${lastBucket.year}-${String(lastBucket.month).padStart(2, '0')}-31`
    : '2027-11-30';

  const byFrequency: Record<
    Exclude<DividendFrequency, 'special'>,
    { count: number; annualTotal: number }
  > = {
    monthly: { count: 0, annualTotal: 0 },
    quarterly: { count: 0, annualTotal: 0 },
    semi_annual: { count: 0, annualTotal: 0 },
    annual: { count: 0, annualTotal: 0 },
  };

  const upcomingDistributions: ProjectedDividendDistribution[] = [];

  for (const sched of activeSchedules) {
    const freq = sched.frequency;
    const periodsPerYear = getFrequencyPeriodsPerYear(freq);
    const baseAmount = round2(Math.max(0, Number(sched.amountPerDistribution) || 0));

    byFrequency[freq].count += 1;
    byFrequency[freq].annualTotal = round2(
      byFrequency[freq].annualTotal + baseAmount * periodsPerYear
    );

    // Roll forward from nextPaymentDate until it is >= startDate
    let cursorDate = sched.nextPaymentDate || '2026-12-15';
    let safety = 0;
    while (cursorDate < startDate && safety < 48) {
      cursorDate = advanceDividendScheduleDate(cursorDate, freq);
      safety += 1;
    }

    let currentPayout = baseAmount;
    let occurrenceIndex = 0;
    while (cursorDate <= endDate && occurrenceIndex < 48) {
      const monthKey = cursorDate.slice(0, 7);
      const bucket = bucketMap.get(monthKey);
      if (bucket) {
        const eventAmount = round2(currentPayout);
        const dist: ProjectedDividendDistribution = {
          id: `${sched.id}_proj_${occurrenceIndex + 1}`,
          scheduleId: sched.id,
          symbol: sched.symbol,
          assetName: sched.assetName,
          frequency: freq,
          paymentDate: cursorDate,
          monthKey,
          amount: eventAmount,
          reinvested: sched.reinvested,
          accountId: sched.accountId,
        };
        bucket.distributions.push(dist);
        bucket.totalAmount = round2(bucket.totalAmount + eventAmount);
        if (sched.reinvested) {
          bucket.dripAmount = round2(bucket.dripAmount + eventAmount);
        } else {
          bucket.cashAmount = round2(bucket.cashAmount + eventAmount);
        }
        upcomingDistributions.push(dist);
      }

      if (simulateDrip && sched.reinvested) {
        // Modest DRIP compounding boost (~0.75% per distribution period)
        const periodYieldBoost = 0.03 / periodsPerYear;
        currentPayout = round2(currentPayout * (1 + periodYieldBoost));
      }

      cursorDate = advanceDividendScheduleDate(cursorDate, freq);
      occurrenceIndex += 1;
    }
  }

  upcomingDistributions.sort((a, b) => a.paymentDate.localeCompare(b.paymentDate));

  const maxBucketTotal = monthlyBuckets.reduce(
    (max, b) => Math.max(max, b.totalAmount),
    1
  );
  for (const b of monthlyBuckets) {
    b.barHeightPct =
      b.totalAmount > 0
        ? round2(Math.min(100, Math.max(8, (b.totalAmount / maxBucketTotal) * 100)))
        : 0;
  }

  const totalProjectedIncome = round2(
    monthlyBuckets.reduce((sum, b) => sum + b.totalAmount, 0)
  );
  const projectedMonthlyAverage = round2(totalProjectedIncome / horizonMonths);
  const projectedNextQuarterIncome = round2(
    monthlyBuckets.slice(0, 3).reduce((sum, b) => sum + b.totalAmount, 0)
  );
  const projectedDripTotal = round2(
    monthlyBuckets.reduce((sum, b) => sum + b.dripAmount, 0)
  );
  const projectedCashTotal = round2(
    monthlyBuckets.reduce((sum, b) => sum + b.cashAmount, 0)
  );

  return {
    horizonMonths,
    startDate,
    endDate,
    totalProjectedIncome,
    projectedMonthlyAverage,
    projectedNextQuarterIncome,
    projectedDripTotal,
    projectedCashTotal,
    activeScheduleCount: activeSchedules.length,
    totalDistributionEventsCount: upcomingDistributions.length,
    byFrequency,
    monthlyBuckets,
    upcomingDistributions,
  };
}

export interface StandaloneDividendYieldCalculation {
  annualDividendPerShare: number;
  totalAnnualDividendIncome: number;
  totalPositionMarketValue: number;
  totalPositionCostBasis: number;
  dividendYieldPct: number;
  yieldOnCostPct: number;
  quarterlyPayoutEstimate: number;
  monthlyEquivalentIncome: number;
}

export function calculateStandaloneDividendYield(params: {
  sharePrice: number;
  dividendPerPeriod: number;
  frequency: DividendFrequency;
  shares?: number;
  costBasisPerShare?: number;
}): StandaloneDividendYieldCalculation {
  const sharePrice = Math.max(0, Number(params.sharePrice) || 0);
  const dividendPerPeriod = Math.max(0, Number(params.dividendPerPeriod) || 0);
  const shares = Math.max(0, Number(params.shares ?? 100) || 0);
  const costBasisPerShare = Math.max(
    0,
    Number(params.costBasisPerShare ?? sharePrice) || sharePrice
  );
  const periodsPerYear = getFrequencyPeriodsPerYear(params.frequency);

  const annualDividendPerShare = round2(dividendPerPeriod * periodsPerYear);
  const totalAnnualDividendIncome = round2(annualDividendPerShare * shares);
  const totalPositionMarketValue = round2(sharePrice * shares);
  const totalPositionCostBasis = round2(costBasisPerShare * shares);

  const dividendYieldPct =
    sharePrice > 0 ? round2((annualDividendPerShare / sharePrice) * 100) : 0;
  const yieldOnCostPct =
    costBasisPerShare > 0
      ? round2((annualDividendPerShare / costBasisPerShare) * 100)
      : 0;

  return {
    annualDividendPerShare,
    totalAnnualDividendIncome,
    totalPositionMarketValue,
    totalPositionCostBasis,
    dividendYieldPct,
    yieldOnCostPct,
    quarterlyPayoutEstimate: round2(totalAnnualDividendIncome / 4),
    monthlyEquivalentIncome: round2(totalAnnualDividendIncome / 12),
  };
}

export function createSeedPhysicalAssets(): PhysicalAsset[] {
  return [
    {
      id: 'asset_van_1',
      name: 'Rivian Commercial Delivery Van (Fleet #01)',
      category: 'vehicle',
      serialOrIdentifier: 'VIN-7FCE48120',
      purchaseDate: '2024-03-15',
      purchaseCost: 58000,
      salvageValue: 10000,
      usefulLifeYears: 8,
      depreciationMethod: 'straight_line',
      expenseCategoryId: 'cat_depreciation',
      accountId: 'acc_business',
      notes: 'Primary electric cargo & field client logistics vehicle',
      depreciationRecords: [
        {
          id: 'dep_rec_van_2024',
          assetId: 'asset_van_1',
          fiscalYear: 2024,
          amount: 6000,
          recordedDate: '2024-12-31',
          note: 'FY 2024 annual straight-line depreciation',
        },
        {
          id: 'dep_rec_van_2025',
          assetId: 'asset_van_1',
          fiscalYear: 2025,
          amount: 6000,
          recordedDate: '2025-12-31',
          note: 'FY 2025 annual straight-line depreciation',
        },
      ],
    },
    {
      id: 'asset_cnc_1',
      name: 'Haas VF-2 CNC Precision Milling Machine',
      category: 'machinery',
      serialOrIdentifier: 'SN-1194820',
      purchaseDate: '2025-01-20',
      purchaseCost: 44000,
      salvageValue: 6500,
      usefulLifeYears: 10,
      depreciationMethod: 'straight_line',
      expenseCategoryId: 'cat_depreciation',
      accountId: 'acc_business',
      notes: '3-axis vertical machining center for hardware prototyping',
      depreciationRecords: [
        {
          id: 'dep_rec_cnc_2025',
          assetId: 'asset_cnc_1',
          fiscalYear: 2025,
          amount: 3750,
          recordedDate: '2025-12-31',
          note: 'FY 2025 annual straight-line depreciation',
        },
      ],
    },
    {
      id: 'asset_rig_1',
      name: 'RED V-Raptor Studio Cinema & Lighting Rig',
      category: 'equipment',
      serialOrIdentifier: 'RIG-VR8K-09',
      purchaseDate: '2025-06-10',
      purchaseCost: 18500,
      salvageValue: 2500,
      usefulLifeYears: 5,
      depreciationMethod: 'straight_line',
      expenseCategoryId: 'cat_depreciation',
      accountId: 'acc_business',
      notes: '8K cinema camera body, prime lens kit & Aputure lighting array',
      depreciationRecords: [
        {
          id: 'dep_rec_rig_2025',
          assetId: 'asset_rig_1',
          fiscalYear: 2025,
          amount: 3200,
          recordedDate: '2025-12-31',
          note: 'FY 2025 annual straight-line depreciation',
        },
      ],
    },
  ];
}

export function createSeedDividendPayments(): DividendPayment[] {
  return [
    {
      id: 'div_1',
      investmentId: 'inv_1',
      symbol: 'VTI',
      assetName: 'Vanguard Total Stock Market ETF',
      amount: 168.45,
      taxWithheld: 0,
      netAmount: 168.45,
      sharesHeldAtDistribution: 145,
      dividendPerShare: 1.1617,
      paymentDate: '2026-10-28',
      frequency: 'quarterly',
      reinvested: true,
      accountId: 'acc_savings',
      notes: 'Q3 2026 quarterly distribution (DRIP reinvested)',
    },
    {
      id: 'div_2',
      investmentId: 'inv_3',
      symbol: 'SGOV',
      assetName: 'iShares 0-3 Month Treasury Bond ETF',
      amount: 51.8,
      taxWithheld: 0,
      netAmount: 51.8,
      sharesHeldAtDistribution: 120,
      dividendPerShare: 0.4317,
      paymentDate: '2026-11-05',
      frequency: 'monthly',
      reinvested: false,
      accountId: 'acc_savings',
      notes: 'November monthly Treasury ETF yield payout',
    },
    {
      id: 'div_3',
      investmentId: 'inv_2',
      symbol: 'VXUS',
      assetName: 'Vanguard Total International ETF',
      amount: 112.6,
      taxWithheld: 11.26,
      netAmount: 101.34,
      sharesHeldAtDistribution: 210,
      dividendPerShare: 0.5362,
      paymentDate: '2026-09-25',
      frequency: 'quarterly',
      reinvested: true,
      accountId: 'acc_savings',
      notes: 'International equity quarterly distribution',
    },
    {
      id: 'div_4',
      investmentId: 'inv_5',
      symbol: 'VNQ',
      assetName: 'Vanguard Real Estate Index ETF',
      amount: 64.08,
      taxWithheld: 0,
      netAmount: 64.08,
      sharesHeldAtDistribution: 72,
      dividendPerShare: 0.89,
      paymentDate: '2026-10-02',
      frequency: 'quarterly',
      reinvested: false,
      accountId: 'acc_checking',
      notes: 'REIT quarterly cash dividend payout',
    },
    {
      id: 'div_5',
      investmentId: 'inv_4',
      symbol: 'MSFT',
      assetName: 'Microsoft Corporation',
      amount: 28.22,
      taxWithheld: 0,
      netAmount: 28.22,
      sharesHeldAtDistribution: 34,
      dividendPerShare: 0.83,
      paymentDate: '2026-11-12',
      frequency: 'quarterly',
      reinvested: true,
      accountId: 'acc_savings',
      notes: 'Q4 quarterly common stock dividend',
    },
  ];
}

export function createSeedDividendSchedules(): DividendSchedule[] {
  return [
    {
      id: 'dsched_vti',
      investmentId: 'inv_1',
      symbol: 'VTI',
      assetName: 'Vanguard Total Stock Market ETF',
      frequency: 'quarterly',
      amountPerDistribution: 168.45,
      dividendPerShare: 1.1617,
      shares: 145,
      nextPaymentDate: '2026-12-28',
      reinvested: true,
      accountId: 'acc_savings',
      active: true,
      lastLoggedDate: '2026-10-28',
      notes: 'Quarterly core US index distribution schedule',
    },
    {
      id: 'dsched_sgov',
      investmentId: 'inv_3',
      symbol: 'SGOV',
      assetName: 'iShares 0-3 Month Treasury Bond ETF',
      frequency: 'monthly',
      amountPerDistribution: 51.8,
      dividendPerShare: 0.4317,
      shares: 120,
      nextPaymentDate: '2026-12-05',
      reinvested: false,
      accountId: 'acc_savings',
      active: true,
      lastLoggedDate: '2026-11-05',
      notes: 'Monthly short-duration Treasury yield distribution',
    },
    {
      id: 'dsched_vxus',
      investmentId: 'inv_2',
      symbol: 'VXUS',
      assetName: 'Vanguard Total International ETF',
      frequency: 'quarterly',
      amountPerDistribution: 112.6,
      dividendPerShare: 0.5362,
      shares: 210,
      nextPaymentDate: '2026-12-25',
      reinvested: true,
      accountId: 'acc_savings',
      active: true,
      lastLoggedDate: '2026-09-25',
      notes: 'Quarterly international developed/EM distribution',
    },
    {
      id: 'dsched_vnq',
      investmentId: 'inv_5',
      symbol: 'VNQ',
      assetName: 'Vanguard Real Estate Index ETF',
      frequency: 'quarterly',
      amountPerDistribution: 64.08,
      dividendPerShare: 0.89,
      shares: 72,
      nextPaymentDate: '2027-01-02',
      reinvested: false,
      accountId: 'acc_checking',
      active: true,
      lastLoggedDate: '2026-10-02',
      notes: 'Quarterly REIT cash distribution schedule',
    },
    {
      id: 'dsched_msft',
      investmentId: 'inv_4',
      symbol: 'MSFT',
      assetName: 'Microsoft Corporation',
      frequency: 'quarterly',
      amountPerDistribution: 28.22,
      dividendPerShare: 0.83,
      shares: 34,
      nextPaymentDate: '2027-02-12',
      reinvested: true,
      accountId: 'acc_savings',
      active: true,
      lastLoggedDate: '2026-11-12',
      notes: 'Quarterly common equity dividend schedule',
    },
    {
      id: 'dsched_spaxx',
      investmentId: 'inv_6',
      symbol: 'SPAXX',
      assetName: 'Fidelity Government Money Market',
      frequency: 'monthly',
      amountPerDistribution: 18.82,
      dividendPerShare: 0.004,
      shares: 4706,
      nextPaymentDate: '2026-11-30',
      reinvested: true,
      accountId: 'acc_savings',
      active: true,
      notes: 'Monthly money market liquidity yield sweep',
    },
  ];
}

