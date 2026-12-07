import { calculateBudgetSummary } from './financeEngine';
import type { Budget, BudgetDatabase, Transaction } from './types';

export type RunRateSeverity = 'surplus' | 'tight_margin' | 'projected_deficit' | 'active_deficit';

export interface RunRateWarning {
  id: string;
  level: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  metricLabel: string;
}

export interface RunRateAnalysis {
  periodLabel: string;
  daysElapsed: number;
  daysInMonth: number;
  actualIncome: number;
  actualExpense: number;
  actualNet: number;
  projectedNet: number;
  dailyIncomeRate: number;
  dailyBurnRate: number;
  netDailyRate: number;
  monthlyIncomeRunRate: number;
  monthlyExpenseRunRate: number;
  monthlyNetRunRate: number;
  annualizedIncomeRunRate: number;
  annualizedExpenseRunRate: number;
  annualizedNetRunRate: number;
  trailingAvgMonthlyNet: number;
  deficitPerMonth: number;
  cashRunwayMonths: number | null;
  cashRunwayDays: number | null;
  severity: RunRateSeverity;
  isRunningAtLoss: boolean;
  warnings: RunRateWarning[];
}

export function analyzeRunRateAndDeficit(params: {
  activeBudget: Budget | undefined;
  activeTransactions: Transaction[];
  allBudgets: Budget[];
  allTransactions: Transaction[];
  totalLiquidBalance: number;
  referenceDate?: string;
}): RunRateAnalysis {
  const referenceDate = params.referenceDate ?? new Date().toISOString().slice(0, 10);
  const budget = params.activeBudget;
  const year = budget?.year ?? Number(referenceDate.slice(0, 4));
  const month = budget?.month ?? Number(referenceDate.slice(5, 7));
  const daysInMonth = Math.max(28, new Date(Date.UTC(year, month, 0)).getUTCDate());

  const budgetYm = `${year}-${String(month).padStart(2, '0')}`;
  const refYm = referenceDate.slice(0, 7);
  const refDay = Number(referenceDate.slice(8, 10)) || 15;

  const daysElapsed =
    budgetYm === refYm
      ? Math.max(1, Math.min(daysInMonth, refDay))
      : budgetYm < refYm
      ? daysInMonth
      : 1;

  const summary = calculateBudgetSummary(params.activeTransactions, referenceDate);

  const dailyIncomeRate = Math.round((summary.actualIncome / daysElapsed) * 100) / 100;
  const dailyBurnRate = Math.round((summary.actualExpense / daysElapsed) * 100) / 100;
  const netDailyRate = Math.round((dailyIncomeRate - dailyBurnRate) * 100) / 100;

  // Monthly run-rate blends actual realized flow + remaining month pace (capped reasonably if early in month)
  const remainingDays = Math.max(0, daysInMonth - daysElapsed);
  const monthlyExpenseRunRate =
    Math.round((summary.actualExpense + dailyBurnRate * remainingDays + summary.potentialExpense) * 100) /
    100;
  const monthlyIncomeRunRate =
    summary.actualIncome > 0
      ? Math.round((summary.actualIncome + summary.potentialIncome) * 100) / 100
      : Math.round((dailyIncomeRate * daysInMonth) * 100) / 100;
  const monthlyNetRunRate = Math.round((monthlyIncomeRunRate - monthlyExpenseRunRate) * 100) / 100;

  const annualizedIncomeRunRate = Math.round(monthlyIncomeRunRate * 12 * 100) / 100;
  const annualizedExpenseRunRate = Math.round(monthlyExpenseRunRate * 12 * 100) / 100;
  const annualizedNetRunRate = Math.round(monthlyNetRunRate * 12 * 100) / 100;

  // Trailing multi-month average net across up to 3 most recent budgets
  const recentBudgets = [...params.allBudgets]
    .sort((a, b) => b.year - a.year || b.month - a.month)
    .slice(0, 3);
  let trailingSum = 0;
  let trailingCount = 0;
  for (const b of recentBudgets) {
    const txs = params.allTransactions.filter((t) => t.budgetId === b.id);
    if (txs.length > 0) {
      trailingSum += calculateBudgetSummary(txs, referenceDate).actualNet;
      trailingCount++;
    }
  }
  const trailingAvgMonthlyNet =
    trailingCount > 0 ? Math.round((trailingSum / trailingCount) * 100) / 100 : summary.actualNet;

  // Deficit determination: check actual net, projected net, and monthly run-rate net
  const actualDeficit = summary.actualNet < -0.01;
  const projectedDeficit =
    !actualDeficit && (summary.projectedNet < -0.01 || monthlyNetRunRate < -0.01);

  const deficitBasis = actualDeficit
    ? Math.max(Math.abs(summary.actualNet), Math.abs(Math.min(0, monthlyNetRunRate)))
    : projectedDeficit
    ? Math.max(Math.abs(Math.min(0, summary.projectedNet)), Math.abs(Math.min(0, monthlyNetRunRate)))
    : 0;
  const deficitPerMonth = Math.round(deficitBasis * 100) / 100;

  let cashRunwayMonths: number | null = null;
  let cashRunwayDays: number | null = null;
  if (deficitPerMonth > 0.01) {
    if (params.totalLiquidBalance <= 0) {
      cashRunwayMonths = 0;
      cashRunwayDays = 0;
    } else {
      cashRunwayMonths = Math.round((params.totalLiquidBalance / deficitPerMonth) * 10) / 10;
      cashRunwayDays = Math.max(1, Math.round(cashRunwayMonths * 30));
    }
  }

  let severity: RunRateSeverity = 'surplus';
  if (actualDeficit) {
    severity = 'active_deficit';
  } else if (projectedDeficit) {
    severity = 'projected_deficit';
  } else if (summary.actualIncome > 0 && summary.spendRatio >= 90) {
    severity = 'tight_margin';
  }

  const fmtNum = (n: number) =>
    Math.abs(n).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const warnings: RunRateWarning[] = [];

  if (actualDeficit) {
    warnings.push({
      id: 'warn_active_deficit',
      level: 'critical',
      title: 'Running at an Operating Loss / Deficit',
      detail: `Actual expenses exceed actual income by ${fmtNum(summary.actualNet)} in ${
        budget?.name ?? 'current period'
      } (spend ratio ${summary.spendRatio.toFixed(1)}%).`,
      metricLabel: 'Actual Deficit',
    });
  } else if (projectedDeficit) {
    warnings.push({
      id: 'warn_projected_deficit',
      level: 'warning',
      title: 'Projected Month-End Deficit Run Rate',
      detail: `At ${fmtNum(dailyBurnRate)}/day burn plus scheduled obligations, projected net run rate is -${fmtNum(
        monthlyNetRunRate
      )}/mo.`,
      metricLabel: 'Projected Shortfall',
    });
  } else if (severity === 'tight_margin') {
    warnings.push({
      id: 'warn_tight_margin',
      level: 'warning',
      title: 'Thin Operating Margin Alert',
      detail: `Expenses have absorbed ${summary.spendRatio.toFixed(
        1
      )}% of actual income, leaving less than 10% buffer before a deficit.`,
      metricLabel: 'Margin Buffer',
    });
  }

  if (deficitPerMonth > 0 && cashRunwayMonths !== null) {
    warnings.push({
      id: 'warn_cash_runway',
      level: cashRunwayMonths < 6 ? 'critical' : 'warning',
      title:
        cashRunwayMonths === 0
          ? 'Zero Liquid Cash Buffer Remaining'
          : `${cashRunwayMonths.toFixed(1)}-Month Cash Runway at Current Burn`,
      detail: `Sustaining a ${fmtNum(deficitPerMonth)}/mo net burn depletes liquid reserves in ~${
        cashRunwayDays ?? 0
      } days.`,
      metricLabel: 'Cash Runway',
    });
  }

  if (trailingAvgMonthlyNet < 0) {
    warnings.push({
      id: 'warn_trailing_loss',
      level: 'warning',
      title: 'Multi-Period Trailing Deficit Trend',
      detail: `Average monthly net across the last ${trailingCount} period(s) is -${fmtNum(
        trailingAvgMonthlyNet
      )}.`,
      metricLabel: 'Trailing Avg Net',
    });
  }

  return {
    periodLabel: budget?.name ?? budgetYm,
    daysElapsed,
    daysInMonth,
    actualIncome: summary.actualIncome,
    actualExpense: summary.actualExpense,
    actualNet: summary.actualNet,
    projectedNet: summary.projectedNet,
    dailyIncomeRate,
    dailyBurnRate,
    netDailyRate,
    monthlyIncomeRunRate,
    monthlyExpenseRunRate,
    monthlyNetRunRate,
    annualizedIncomeRunRate,
    annualizedExpenseRunRate,
    annualizedNetRunRate,
    trailingAvgMonthlyNet,
    deficitPerMonth,
    cashRunwayMonths,
    cashRunwayDays,
    severity,
    isRunningAtLoss: actualDeficit || projectedDeficit,
    warnings,
  };
}

// ---------------------------------------------------------------------------
// Comprehensive Tax Calculators: VAT, PAYE, CIP / Corporate Income Tax, WHT/CGT
// ---------------------------------------------------------------------------

export interface VatReturnSummary {
  outputVat: number;
  inputVat: number;
  netVatPayable: number;
  position: 'payable' | 'refundable' | 'neutral';
  ratePct: number;
  netTaxableSales: number;
  netTaxablePurchases: number;
}

export function calculateLedgerVatPosition(
  db: Pick<BudgetDatabase, 'invoices' | 'receivedInvoices'>,
  standardVatRatePct = 15
): VatReturnSummary {
  let outputVat = 0;
  let netTaxableSales = 0;
  for (const inv of db.invoices) {
    if (inv.status === 'draft') continue;
    const sub = inv.items.reduce((s, it) => s + it.quantity * it.unitPrice, 0);
    netTaxableSales += sub;
    const invTax = inv.items.some((it) => typeof it.taxRate === 'number')
      ? inv.items.reduce((s, it) => {
          const r = typeof it.taxRate === 'number' ? it.taxRate : inv.taxRate;
          return s + it.quantity * it.unitPrice * (Math.max(0, r) / 100);
        }, 0)
      : sub * (Math.max(0, inv.taxRate) / 100);
    outputVat += invTax;
  }

  let inputVat = 0;
  let netTaxablePurchases = 0;
  for (const bill of db.receivedInvoices) {
    netTaxablePurchases += bill.amount;
    inputVat += bill.taxAmount ?? 0;
  }

  outputVat = Math.round(outputVat * 100) / 100;
  inputVat = Math.round(inputVat * 100) / 100;
  const netVatPayable = Math.round((outputVat - inputVat) * 100) / 100;

  return {
    outputVat,
    inputVat,
    netVatPayable,
    position: netVatPayable > 0.01 ? 'payable' : netVatPayable < -0.01 ? 'refundable' : 'neutral',
    ratePct: standardVatRatePct,
    netTaxableSales: Math.round(netTaxableSales * 100) / 100,
    netTaxablePurchases: Math.round(netTaxablePurchases * 100) / 100,
  };
}

export type PayeScheduleCode = 'za_sars' | 'uk_hmrc' | 'us_federal';

export interface PayeBracket {
  upTo: number | null;
  ratePct: number;
}

export interface PayeCalculationInput {
  grossPay: number;
  payFrequency: 'monthly' | 'annual';
  schedule: PayeScheduleCode;
  preTaxDeductions: number; // pension/retirement/401k
  includeSocialLevies: boolean;
  taxCreditsOrRebate?: number;
}

export interface PayeCalculationResult {
  schedule: PayeScheduleCode;
  scheduleLabel: string;
  annualGross: number;
  annualTaxable: number;
  annualIncomeTax: number;
  annualEmployeeSocial: number; // UIF / NI / FICA
  annualEmployerLevies: number; // SDL + Employer UIF / Employer NI / Employer FICA
  annualNetPay: number;
  monthlyGross: number;
  monthlyIncomeTax: number;
  monthlyEmployeeSocial: number;
  monthlyEmployerLevies: number;
  monthlyNetPay: number;
  totalMonthlyEmployerCost: number;
  effectiveTaxRatePct: number;
  marginalRatePct: number;
  breakdown: { bandLabel: string; ratePct: number; taxableSlice: number; annualTax: number }[];
}

const PAYE_SCHEDULES: Record<
  PayeScheduleCode,
  {
    label: string;
    defaultAnnualRebate: number;
    employeeSocialRatePct: number;
    employeeSocialMonthlyCap?: number;
    employerLevyRatePct: number; // e.g. UIF + SDL or employer payroll tax
    brackets: PayeBracket[];
  }
> = {
  za_sars: {
    label: 'South Africa (SARS PAYE + UIF + SDL)',
    defaultAnnualRebate: 17235,
    employeeSocialRatePct: 1.0, // UIF 1% (capped at 177.12/mo equivalent)
    employeeSocialMonthlyCap: 177.12,
    employerLevyRatePct: 2.0, // 1% Employer UIF + 1% SDL
    brackets: [
      { upTo: 237100, ratePct: 18 },
      { upTo: 370500, ratePct: 26 },
      { upTo: 512800, ratePct: 31 },
      { upTo: 673000, ratePct: 36 },
      { upTo: 857900, ratePct: 39 },
      { upTo: 1817000, ratePct: 41 },
      { upTo: null, ratePct: 45 },
    ],
  },
  uk_hmrc: {
    label: 'United Kingdom (PAYE + Class 1 NI)',
    defaultAnnualRebate: 0,
    employeeSocialRatePct: 8.0,
    employerLevyRatePct: 13.8,
    brackets: [
      { upTo: 12570, ratePct: 0 },
      { upTo: 50270, ratePct: 20 },
      { upTo: 125140, ratePct: 40 },
      { upTo: null, ratePct: 45 },
    ],
  },
  us_federal: {
    label: 'United States (Payroll Withholding + FICA)',
    defaultAnnualRebate: 0,
    employeeSocialRatePct: 7.65,
    employerLevyRatePct: 7.65,
    brackets: [
      { upTo: 11600, ratePct: 10 },
      { upTo: 47150, ratePct: 12 },
      { upTo: 100525, ratePct: 22 },
      { upTo: 191950, ratePct: 24 },
      { upTo: 243725, ratePct: 32 },
      { upTo: 609350, ratePct: 35 },
      { upTo: null, ratePct: 37 },
    ],
  },
};

export function calculatePayePayroll(input: PayeCalculationInput): PayeCalculationResult {
  const cfg = PAYE_SCHEDULES[input.schedule] ?? PAYE_SCHEDULES.za_sars;
  const mult = input.payFrequency === 'monthly' ? 12 : 1;
  const annualGross = Math.max(0, (Number(input.grossPay) || 0) * mult);
  const annualDeductions = Math.max(0, (Number(input.preTaxDeductions) || 0) * mult);
  const annualTaxable = Math.max(0, annualGross - annualDeductions);
  const annualRebate =
    typeof input.taxCreditsOrRebate === 'number' && Number.isFinite(input.taxCreditsOrRebate)
      ? Math.max(0, input.taxCreditsOrRebate)
      : cfg.defaultAnnualRebate;

  let prevCap = 0;
  let grossBracketTax = 0;
  let marginalRatePct = cfg.brackets[0]?.ratePct ?? 0;
  const breakdown: PayeCalculationResult['breakdown'] = [];

  for (const b of cfg.brackets) {
    const cap = b.upTo ?? Infinity;
    if (annualTaxable > prevCap) {
      const slice = Math.min(annualTaxable, cap) - prevCap;
      const annualTax = slice * (b.ratePct / 100);
      grossBracketTax += annualTax;
      marginalRatePct = b.ratePct;
      breakdown.push({
        bandLabel:
          b.upTo === null
            ? `Over ${prevCap.toLocaleString('en-US')}`
            : `${prevCap.toLocaleString('en-US')} - ${b.upTo.toLocaleString('en-US')}`,
        ratePct: b.ratePct,
        taxableSlice: Math.round(slice * 100) / 100,
        annualTax: Math.round(annualTax * 100) / 100,
      });
    }
    prevCap = cap;
  }

  const annualIncomeTax = Math.max(0, Math.round((grossBracketTax - annualRebate) * 100) / 100);

  let annualEmployeeSocial = 0;
  let annualEmployerLevies = 0;
  if (input.includeSocialLevies && annualGross > 0) {
    const rawMonthlyEmp = (annualGross / 12) * (cfg.employeeSocialRatePct / 100);
    const cappedMonthlyEmp = cfg.employeeSocialMonthlyCap
      ? Math.min(cfg.employeeSocialMonthlyCap, rawMonthlyEmp)
      : rawMonthlyEmp;
    annualEmployeeSocial = Math.round(cappedMonthlyEmp * 12 * 100) / 100;
    annualEmployerLevies = Math.round(annualGross * (cfg.employerLevyRatePct / 100) * 100) / 100;
  }

  const annualNetPay = Math.round((annualGross - annualIncomeTax - annualEmployeeSocial) * 100) / 100;
  const effectiveTaxRatePct =
    annualGross > 0
      ? Math.round(((annualIncomeTax + annualEmployeeSocial) / annualGross) * 1000) / 10
      : 0;

  return {
    schedule: input.schedule,
    scheduleLabel: cfg.label,
    annualGross: Math.round(annualGross * 100) / 100,
    annualTaxable: Math.round(annualTaxable * 100) / 100,
    annualIncomeTax,
    annualEmployeeSocial,
    annualEmployerLevies,
    annualNetPay,
    monthlyGross: Math.round((annualGross / 12) * 100) / 100,
    monthlyIncomeTax: Math.round((annualIncomeTax / 12) * 100) / 100,
    monthlyEmployeeSocial: Math.round((annualEmployeeSocial / 12) * 100) / 100,
    monthlyEmployerLevies: Math.round((annualEmployerLevies / 12) * 100) / 100,
    monthlyNetPay: Math.round((annualNetPay / 12) * 100) / 100,
    totalMonthlyEmployerCost: Math.round(((annualGross + annualEmployerLevies) / 12) * 100) / 100,
    effectiveTaxRatePct,
    marginalRatePct,
    breakdown,
  };
}

export interface CipAndCorporateTaxInput {
  annualRevenue: number;
  operatingExpenses: number;
  cipCapitalInvestment: number; // Capital Investment / CIP qualifying spend
  cipAllowanceRatePct: number; // e.g., 20%, 40%, 50%, or 100% accelerated write-off
  corporateTaxRatePct: number; // CIT / Corporate tax rate %
  priorProvisionalPaid: number; // 1st provisional payment already remitted
  dividendDeclared: number;
  dividendWithholdingRatePct: number;
}

export interface CipAndCorporateTaxResult {
  ebitdaProfit: number;
  cipAllowanceDeduction: number;
  cipTaxShieldSavings: number;
  cipRemainingDepreciableBase: number;
  taxableCorporateIncome: number;
  annualCorporateTax: number;
  firstProvisionalDue: number;
  secondProvisionalDue: number;
  netBalanceDueAfterProvisional: number;
  dividendWithholdingTax: number;
  totalCorporateAndDividendTax: number;
  netRetainedAfterTax: number;
  effectiveCorporateRatePct: number;
}

export function calculateCipAndCorporateTax(
  input: CipAndCorporateTaxInput
): CipAndCorporateTaxResult {
  const rev = Math.max(0, Number(input.annualRevenue) || 0);
  const opex = Math.max(0, Number(input.operatingExpenses) || 0);
  const cipCost = Math.max(0, Number(input.cipCapitalInvestment) || 0);
  const cipRate = Math.max(0, Math.min(100, Number(input.cipAllowanceRatePct) || 0)) / 100;
  const citRate = Math.max(0, Math.min(60, Number(input.corporateTaxRatePct) || 0)) / 100;
  const paidProv = Math.max(0, Number(input.priorProvisionalPaid) || 0);
  const divDeclared = Math.max(0, Number(input.dividendDeclared) || 0);
  const whtRate = Math.max(0, Math.min(50, Number(input.dividendWithholdingRatePct) || 0)) / 100;

  const ebitdaProfit = Math.round((rev - opex) * 100) / 100;
  const cipAllowanceDeduction = Math.round(cipCost * cipRate * 100) / 100;
  const cipRemainingDepreciableBase = Math.round((cipCost - cipAllowanceDeduction) * 100) / 100;

  const preAllowanceTaxable = Math.max(0, ebitdaProfit);
  const taxableCorporateIncome = Math.max(
    0,
    Math.round((ebitdaProfit - cipAllowanceDeduction) * 100) / 100
  );

  const taxWithoutCip = Math.round(preAllowanceTaxable * citRate * 100) / 100;
  const annualCorporateTax = Math.round(taxableCorporateIncome * citRate * 100) / 100;
  const cipTaxShieldSavings = Math.max(0, Math.round((taxWithoutCip - annualCorporateTax) * 100) / 100);

  const firstProvisionalDue = Math.round(annualCorporateTax * 0.5 * 100) / 100;
  const secondProvisionalDue = Math.round((annualCorporateTax - firstProvisionalDue) * 100) / 100;
  const netBalanceDueAfterProvisional = Math.round((annualCorporateTax - paidProv) * 100) / 100;

  const dividendWithholdingTax = Math.round(divDeclared * whtRate * 100) / 100;
  const totalCorporateAndDividendTax =
    Math.round((annualCorporateTax + dividendWithholdingTax) * 100) / 100;

  const netRetainedAfterTax =
    Math.round((ebitdaProfit - annualCorporateTax - divDeclared) * 100) / 100;
  const effectiveCorporateRatePct =
    ebitdaProfit > 0 ? Math.round((annualCorporateTax / ebitdaProfit) * 1000) / 10 : 0;

  return {
    ebitdaProfit,
    cipAllowanceDeduction,
    cipTaxShieldSavings,
    cipRemainingDepreciableBase,
    taxableCorporateIncome,
    annualCorporateTax,
    firstProvisionalDue,
    secondProvisionalDue,
    netBalanceDueAfterProvisional,
    dividendWithholdingTax,
    totalCorporateAndDividendTax,
    netRetainedAfterTax,
    effectiveCorporateRatePct,
  };
}

export interface CapitalGainsTaxInput {
  proceeds: number;
  costBase: number;
  annualExclusion: number;
  inclusionRatePct: number; // e.g., 40% (ZA individual), 80% (ZA company), 50% (CA), 100% (short-term)
  marginalRatePct: number;
}

export interface CapitalGainsTaxResult {
  grossGain: number;
  netGainAfterExclusion: number;
  taxableCapitalGain: number;
  estimatedCgt: number;
  effectiveGainRatePct: number;
}

export function calculateCapitalGainsTax(input: CapitalGainsTaxInput): CapitalGainsTaxResult {
  const proceeds = Math.max(0, Number(input.proceeds) || 0);
  const cost = Math.max(0, Number(input.costBase) || 0);
  const exclusion = Math.max(0, Number(input.annualExclusion) || 0);
  const inclusion = Math.max(0, Math.min(100, Number(input.inclusionRatePct) || 0)) / 100;
  const marginal = Math.max(0, Math.min(60, Number(input.marginalRatePct) || 0)) / 100;

  const grossGain = Math.round((proceeds - cost) * 100) / 100;
  const netGainAfterExclusion = Math.max(0, Math.round((grossGain - exclusion) * 100) / 100);
  const taxableCapitalGain = Math.round(netGainAfterExclusion * inclusion * 100) / 100;
  const estimatedCgt = Math.round(taxableCapitalGain * marginal * 100) / 100;
  const effectiveGainRatePct =
    grossGain > 0 ? Math.round((estimatedCgt / grossGain) * 1000) / 10 : 0;

  return {
    grossGain,
    netGainAfterExclusion,
    taxableCapitalGain,
    estimatedCgt,
    effectiveGainRatePct,
  };
}
