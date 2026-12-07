import {
  calculateLoanAmortization,
  compareDebtStrategies,
  type AmortizationRow,
  type DebtComparisonResult,
  type DebtItemInput,
} from './financeEngine';
import { buildSafeCsv } from './securityAndExport';

export interface DetailedAmortizationRow extends AmortizationRow {
  year: number;
  extraPayment: number;
  cumulativePrincipal: number;
  cumulativeInterest: number;
}

export interface YearlyAmortizationSummary {
  year: number;
  monthsCovered: number;
  totalPayment: number;
  principalPaid: number;
  interestPaid: number;
  cumulativeInterest: number;
  endingBalance: number;
}

export interface LoanAmortizationAnalysis {
  principal: number;
  annualRatePct: number;
  termMonths: number;
  extraMonthlyPayment: number;
  baseMonthlyPayment: number;
  effectiveMonthlyPayment: number;
  actualPayoffMonths: number;
  monthsSavedByExtra: number;
  totalPayment: number;
  totalInterest: number;
  interestSavedByExtra: number;
  interestToPrincipalPct: number;
  schedule: DetailedAmortizationRow[];
  yearlySummary: YearlyAmortizationSummary[];
}

export interface DebtOverlayChartPoint {
  month: number;
  label: string;
  modeledLoan: number;
  existingAvalanche: number;
  existingSnowball: number;
  combinedAvalanche: number;
  combinedSnowball: number;
}

export interface AmortizationVsDebtPlanResult {
  analysis: LoanAmortizationAnalysis;
  existingPlan: DebtComparisonResult;
  combinedPlan: DebtComparisonResult;
  deltaMonthlyBudget: number;
  deltaAvalancheMonths: number;
  deltaAvalancheInterest: number;
  deltaSnowballMonths: number;
  deltaSnowballInterest: number;
  chartData: DebtOverlayChartPoint[];
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/**
 * Computes a complete loan amortization schedule supporting optional extra monthly payments,
 * cumulative totals, interest savings vs baseline term, and annual rollups.
 */
export function buildAmortizationAnalysis(params: {
  principal: number;
  annualRatePct: number;
  termMonths: number;
  extraMonthlyPayment?: number;
}): LoanAmortizationAnalysis {
  const principal = Math.max(0, round2(params.principal));
  const annualRatePct = Math.max(0, Math.min(100, Number(params.annualRatePct) || 0));
  const termMonths = Math.max(1, Math.min(600, Math.round(params.termMonths || 0)));
  const extraMonthlyPayment = Math.max(0, round2(params.extraMonthlyPayment ?? 0));

  if (principal <= 0) {
    return {
      principal: 0,
      annualRatePct,
      termMonths,
      extraMonthlyPayment,
      baseMonthlyPayment: 0,
      effectiveMonthlyPayment: 0,
      actualPayoffMonths: 0,
      monthsSavedByExtra: 0,
      totalPayment: 0,
      totalInterest: 0,
      interestSavedByExtra: 0,
      interestToPrincipalPct: 0,
      schedule: [],
      yearlySummary: [],
    };
  }

  const baseline = calculateLoanAmortization(principal, annualRatePct, termMonths);
  const monthlyRate = annualRatePct / 100 / 12;
  const baseMonthlyPayment =
    monthlyRate === 0
      ? principal / termMonths
      : (principal * (monthlyRate * Math.pow(1 + monthlyRate, termMonths))) /
        (Math.pow(1 + monthlyRate, termMonths) - 1);

  let balance = principal;
  let cumulativePrincipal = 0;
  let cumulativeInterest = 0;
  let totalPaid = 0;
  const schedule: DetailedAmortizationRow[] = [];

  for (let m = 1; m <= termMonths && balance > 0.005; m++) {
    const interest = balance * monthlyRate;
    const plannedPrincipal = Math.max(0, baseMonthlyPayment - interest);
    const appliedPrincipalBase = Math.min(balance, plannedPrincipal);
    const remainingAfterBase = Math.max(0, balance - appliedPrincipalBase);
    const appliedExtra = Math.min(remainingAfterBase, extraMonthlyPayment);
    const totalPrincipalThisMonth = appliedPrincipalBase + appliedExtra;
    balance = Math.max(0, balance - totalPrincipalThisMonth);
    if (balance < 0.01) {
      balance = 0;
    }

    const paymentThisMonth = totalPrincipalThisMonth + interest;
    cumulativePrincipal += totalPrincipalThisMonth;
    cumulativeInterest += interest;
    totalPaid += paymentThisMonth;

    schedule.push({
      month: m,
      year: Math.ceil(m / 12),
      payment: round2(paymentThisMonth),
      principal: round2(totalPrincipalThisMonth),
      interest: round2(interest),
      extraPayment: round2(appliedExtra),
      cumulativePrincipal: round2(cumulativePrincipal),
      cumulativeInterest: round2(cumulativeInterest),
      balance: round2(balance),
    });
  }

  const yearlySummary = summarizeAmortizationByYear(schedule);
  const actualPayoffMonths = schedule.length;
  const totalInterest = round2(cumulativeInterest);
  const monthsSavedByExtra = Math.max(0, termMonths - actualPayoffMonths);
  const interestSavedByExtra = Math.max(0, round2(baseline.totalInterest - totalInterest));
  const interestToPrincipalPct =
    principal > 0 ? Math.round((totalInterest / principal) * 1000) / 10 : 0;

  return {
    principal,
    annualRatePct,
    termMonths,
    extraMonthlyPayment,
    baseMonthlyPayment: round2(baseMonthlyPayment),
    effectiveMonthlyPayment: round2(baseMonthlyPayment + extraMonthlyPayment),
    actualPayoffMonths,
    monthsSavedByExtra,
    totalPayment: round2(totalPaid),
    totalInterest,
    interestSavedByExtra,
    interestToPrincipalPct,
    schedule,
    yearlySummary,
  };
}

export function summarizeAmortizationByYear(
  schedule: DetailedAmortizationRow[]
): YearlyAmortizationSummary[] {
  const byYear = new Map<number, YearlyAmortizationSummary>();
  for (const row of schedule) {
    const existing = byYear.get(row.year);
    if (!existing) {
      byYear.set(row.year, {
        year: row.year,
        monthsCovered: 1,
        totalPayment: row.payment,
        principalPaid: row.principal,
        interestPaid: row.interest,
        cumulativeInterest: row.cumulativeInterest,
        endingBalance: row.balance,
      });
    } else {
      existing.monthsCovered += 1;
      existing.totalPayment = round2(existing.totalPayment + row.payment);
      existing.principalPaid = round2(existing.principalPaid + row.principal);
      existing.interestPaid = round2(existing.interestPaid + row.interest);
      existing.cumulativeInterest = row.cumulativeInterest;
      existing.endingBalance = row.balance;
    }
  }
  return Array.from(byYear.values()).sort((a, b) => a.year - b.year);
}

/**
 * Overlays a modeled loan amortization trajectory directly against the user's
 * existing Snowball and Avalanche debt payoff plans, and computes the combined
 * liability impact if the loan is added to their existing debt inventory.
 */
export function buildAmortizationVsDebtPlanComparison(params: {
  loanName?: string;
  principal: number;
  annualRatePct: number;
  termMonths: number;
  loanExtraMonthly?: number;
  existingDebts: DebtItemInput[];
  existingPlanExtraMonthly: number;
  replaceExistingDebtId?: string;
}): AmortizationVsDebtPlanResult {
  const analysis = buildAmortizationAnalysis({
    principal: params.principal,
    annualRatePct: params.annualRatePct,
    termMonths: params.termMonths,
    extraMonthlyPayment: params.loanExtraMonthly ?? 0,
  });

  const existingPlan = compareDebtStrategies(params.existingDebts, params.existingPlanExtraMonthly);

  const baseForCombined = params.replaceExistingDebtId
    ? params.existingDebts.filter((d) => d.id !== params.replaceExistingDebtId)
    : params.existingDebts;

  const modeledDebtInput: DebtItemInput | null =
    analysis.principal > 0 && analysis.effectiveMonthlyPayment > 0
      ? {
          id: '__modeled_loan__',
          name: params.loanName?.trim() || 'Modeled Loan',
          balance: analysis.principal,
          apr: analysis.annualRatePct,
          minPayment: Math.max(25, analysis.effectiveMonthlyPayment),
        }
      : null;

  const combinedDebts = modeledDebtInput
    ? [...baseForCombined, modeledDebtInput]
    : baseForCombined;

  const combinedPlan = compareDebtStrategies(combinedDebts, params.existingPlanExtraMonthly);

  const maxMonths = Math.max(
    analysis.actualPayoffMonths,
    existingPlan.avalanche.monthsToPayoff,
    existingPlan.snowball.monthsToPayoff,
    combinedPlan.avalanche.monthsToPayoff,
    combinedPlan.snowball.monthsToPayoff
  );

  const step = maxMonths > 60 ? Math.ceil(maxMonths / 40) : maxMonths > 36 ? 2 : 1;
  const chartData: DebtOverlayChartPoint[] = [];

  const getLoanBalanceAtMonth = (m: number): number => {
    if (m <= 0) return analysis.principal;
    if (m > analysis.schedule.length) return 0;
    return analysis.schedule[m - 1]?.balance ?? 0;
  };

  for (let m = 0; m <= maxMonths; m += step) {
    chartData.push({
      month: m,
      label: m === 0 ? 'Start' : `M${m}`,
      modeledLoan: getLoanBalanceAtMonth(m),
      existingAvalanche: existingPlan.avalanche.monthlyBalances[m]?.remainingBalance ?? 0,
      existingSnowball: existingPlan.snowball.monthlyBalances[m]?.remainingBalance ?? 0,
      combinedAvalanche: combinedPlan.avalanche.monthlyBalances[m]?.remainingBalance ?? 0,
      combinedSnowball: combinedPlan.snowball.monthlyBalances[m]?.remainingBalance ?? 0,
    });
  }

  if (maxMonths > 0 && chartData[chartData.length - 1]?.month !== maxMonths) {
    chartData.push({
      month: maxMonths,
      label: `M${maxMonths}`,
      modeledLoan: getLoanBalanceAtMonth(maxMonths),
      existingAvalanche: existingPlan.avalanche.monthlyBalances[maxMonths]?.remainingBalance ?? 0,
      existingSnowball: existingPlan.snowball.monthlyBalances[maxMonths]?.remainingBalance ?? 0,
      combinedAvalanche: combinedPlan.avalanche.monthlyBalances[maxMonths]?.remainingBalance ?? 0,
      combinedSnowball: combinedPlan.snowball.monthlyBalances[maxMonths]?.remainingBalance ?? 0,
    });
  }

  return {
    analysis,
    existingPlan,
    combinedPlan,
    deltaMonthlyBudget: round2(combinedPlan.totalMinPayment - existingPlan.totalMinPayment),
    deltaAvalancheMonths:
      combinedPlan.avalanche.monthsToPayoff - existingPlan.avalanche.monthsToPayoff,
    deltaAvalancheInterest: round2(
      combinedPlan.avalanche.totalInterestPaid - existingPlan.avalanche.totalInterestPaid
    ),
    deltaSnowballMonths:
      combinedPlan.snowball.monthsToPayoff - existingPlan.snowball.monthsToPayoff,
    deltaSnowballInterest: round2(
      combinedPlan.snowball.totalInterestPaid - existingPlan.snowball.totalInterestPaid
    ),
    chartData,
  };
}

export function buildAmortizationScheduleCsv(
  analysis: LoanAmortizationAnalysis,
  currency: string
): string {
  const headers = [
    'Month',
    'Year',
    `Payment (${currency})`,
    `Principal (${currency})`,
    `Interest (${currency})`,
    `Extra Payment (${currency})`,
    `Cumulative Interest (${currency})`,
    `Remaining Balance (${currency})`,
  ];
  const rows = analysis.schedule.map((r) => [
    r.month,
    r.year,
    r.payment.toFixed(2),
    r.principal.toFixed(2),
    r.interest.toFixed(2),
    r.extraPayment.toFixed(2),
    r.cumulativeInterest.toFixed(2),
    r.balance.toFixed(2),
  ]);
  return buildSafeCsv(headers, rows);
}
