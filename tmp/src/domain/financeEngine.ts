import type {
  Account,
  AppSettings,
  Budget,
  BudgetDatabase,
  CategoryLimit,
  CurrencyInfo,
  Invoice,
  RecurringOverride,
  RecurringRule,
  Transaction,
  Transfer,
} from './types';

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', rateToUSD: 1 },
  { code: 'EUR', symbol: '€', name: 'Euro', rateToUSD: 0.92 },
  { code: 'GBP', symbol: '£', name: 'British Pound', rateToUSD: 0.79 },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', rateToUSD: 18.2 },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', rateToUSD: 1.38 },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', rateToUSD: 1.53 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', rateToUSD: 152.0 },
  { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', rateToUSD: 0.88 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', rateToUSD: 84.1 },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', rateToUSD: 5.75 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', rateToUSD: 1.34 },
  { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', rateToUSD: 19.8 },
];

export const REFERENCE_RATES_TO_USD: Record<string, number> = Object.fromEntries(
  CURRENCIES.map((c) => [c.code, c.rateToUSD])
);

export function getCurrencyInfo(code: string): CurrencyInfo {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
}

export function getExchangeRate(
  fromCode: string,
  toCode: string,
  customRatesToUsd?: Record<string, number>
): number {
  if (fromCode === toCode) return 1;
  const fromRate =
    customRatesToUsd?.[fromCode] && customRatesToUsd[fromCode] > 0
      ? customRatesToUsd[fromCode]
      : getCurrencyInfo(fromCode).rateToUSD;
  const toRate =
    customRatesToUsd?.[toCode] && customRatesToUsd[toCode] > 0
      ? customRatesToUsd[toCode]
      : getCurrencyInfo(toCode).rateToUSD;
  return toRate / fromRate;
}

export function convertCurrency(
  amount: number,
  fromCode: string,
  toCode: string,
  customRatesToUsd?: Record<string, number>
): number {
  if (fromCode === toCode) return Math.round(amount * 100) / 100;
  const rate = getExchangeRate(fromCode, toCode, customRatesToUsd);
  return Math.round(amount * rate * 100) / 100;
}

export function resolveDisplayCurrency(
  settings: Pick<AppSettings, 'currency' | 'convertDisplayToGlobalCurrency'>,
  activeBudget?: Pick<Budget, 'currency'>
): string {
  if (settings.convertDisplayToGlobalCurrency !== false) {
    return settings.currency || activeBudget?.currency || 'USD';
  }
  return activeBudget?.currency ?? settings.currency ?? 'USD';
}

export function convertDisplayValue(
  amount: number,
  sourceCurrency: string,
  settings: Pick<AppSettings, 'currency' | 'convertDisplayToGlobalCurrency' | 'fxRatesToUsd'>,
  overrideDisplayCurrency?: string
): number {
  const targetCurrency =
    overrideDisplayCurrency ??
    (settings.convertDisplayToGlobalCurrency !== false ? settings.currency : sourceCurrency);
  return convertCurrency(amount, sourceCurrency || 'USD', targetCurrency || 'USD', settings.fxRatesToUsd);
}

export function formatMoney(amount: number, currencyCode = 'USD'): string {
  const info = getCurrencyInfo(currencyCode);
  const isNeg = amount < 0;
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: info.code === 'JPY' ? 0 : 2,
    maximumFractionDigits: info.code === 'JPY' ? 0 : 2,
  });
  return `${isNeg ? '-' : ''}${info.symbol}${formatted}`;
}

export function formatConvertedMoney(
  amount: number,
  sourceCurrency: string,
  settings: Pick<AppSettings, 'currency' | 'convertDisplayToGlobalCurrency' | 'fxRatesToUsd'>,
  overrideDisplayCurrency?: string
): string {
  const targetCurrency =
    overrideDisplayCurrency ??
    (settings.convertDisplayToGlobalCurrency !== false ? settings.currency : sourceCurrency);
  const converted = convertCurrency(
    amount,
    sourceCurrency || 'USD',
    targetCurrency || 'USD',
    settings.fxRatesToUsd
  );
  return formatMoney(converted, targetCurrency);
}

export interface BudgetSummary {
  actualIncome: number;
  actualExpense: number;
  actualNet: number;
  potentialIncome: number;
  potentialExpense: number;
  projectedIncome: number;
  projectedExpense: number;
  projectedNet: number;
  spendRatio: number; // % of actual income spent
  savingsRate: number; // % of actual income saved
  pastDuePotentialCount: number;
  categoryTotals: Record<string, number>;
}

export function calculateBudgetSummary(
  transactions: Transaction[],
  referenceDate: string = new Date().toISOString().slice(0, 10)
): BudgetSummary {
  let actualIncome = 0;
  let actualExpense = 0;
  let potentialIncome = 0;
  let potentialExpense = 0;
  let pastDuePotentialCount = 0;
  const categoryTotals: Record<string, number> = {};

  for (const tx of transactions) {
    if (tx.status === 'actual') {
      if (tx.type === 'income') {
        actualIncome += tx.amount;
      } else {
        actualExpense += tx.amount;
      }
    } else {
      if (tx.type === 'income') {
        potentialIncome += tx.amount;
      } else {
        potentialExpense += tx.amount;
      }
      if (tx.date < referenceDate) {
        pastDuePotentialCount++;
      }
    }

    // Track actual + potential expense breakdown by category (supporting multi-way splits)
    if (tx.type === 'expense' && tx.status === 'actual') {
      if (tx.splits && tx.splits.length > 0) {
        for (const split of tx.splits) {
          categoryTotals[split.categoryId] = (categoryTotals[split.categoryId] ?? 0) + split.amount;
        }
      } else {
        categoryTotals[tx.categoryId] = (categoryTotals[tx.categoryId] ?? 0) + tx.amount;
      }
    }
  }

  const actualNet = Math.round((actualIncome - actualExpense) * 100) / 100;
  const projectedIncome = Math.round((actualIncome + potentialIncome) * 100) / 100;
  const projectedExpense = Math.round((actualExpense + potentialExpense) * 100) / 100;
  const projectedNet = Math.round((projectedIncome - projectedExpense) * 100) / 100;

  const spendRatio = actualIncome > 0 ? Math.round((actualExpense / actualIncome) * 1000) / 10 : 0;
  const savingsRate = actualIncome > 0 ? Math.round(((actualIncome - actualExpense) / actualIncome) * 1000) / 10 : 0;

  return {
    actualIncome: Math.round(actualIncome * 100) / 100,
    actualExpense: Math.round(actualExpense * 100) / 100,
    actualNet,
    potentialIncome: Math.round(potentialIncome * 100) / 100,
    potentialExpense: Math.round(potentialExpense * 100) / 100,
    projectedIncome,
    projectedExpense,
    projectedNet,
    spendRatio,
    savingsRate,
    pastDuePotentialCount,
    categoryTotals,
  };
}

export interface CategoryLimitStatus {
  limitId: string;
  categoryId: string;
  limitAmount: number;
  alertThresholdPct: number;
  spent: number;
  remaining: number;
  utilizationPct: number;
  status: 'nominal' | 'warning' | 'exceeded';
}

export function evaluateCategoryLimits(
  limits: CategoryLimit[],
  categoryTotals: Record<string, number>,
  defaultThresholdPct = 80
): CategoryLimitStatus[] {
  const safeDefaultThreshold = Math.max(1, Math.min(100, Math.round(defaultThresholdPct)));
  return limits.map((limit) => {
    const spent = Math.round((categoryTotals[limit.categoryId] ?? 0) * 100) / 100;
    const remaining = Math.round((limit.limitAmount - spent) * 100) / 100;
    const utilizationPct =
      limit.limitAmount > 0 ? Math.round((spent / limit.limitAmount) * 1000) / 10 : 0;
    const alertThresholdPct =
      typeof limit.alertThresholdPct === 'number' && Number.isFinite(limit.alertThresholdPct)
        ? Math.max(1, Math.min(100, Math.round(limit.alertThresholdPct)))
        : safeDefaultThreshold;
    const status =
      utilizationPct > 100
        ? 'exceeded'
        : utilizationPct >= alertThresholdPct
        ? 'warning'
        : 'nominal';
    return {
      limitId: limit.id,
      categoryId: limit.categoryId,
      limitAmount: limit.limitAmount,
      alertThresholdPct,
      spent,
      remaining,
      utilizationPct,
      status,
    };
  });
}

export function calculateAccountBalance(
  account: Account,
  transactions: Transaction[],
  transfers: Transfer[]
): number {
  let balance = account.openingBalance;
  for (const tx of transactions) {
    if (tx.accountId === account.id && tx.status === 'actual') {
      balance += tx.type === 'income' ? tx.amount : -tx.amount;
    }
  }
  for (const tr of transfers) {
    if (tr.fromAccountId === account.id) balance -= tr.amount;
    if (tr.toAccountId === account.id) balance += tr.amount;
  }
  return Math.round(balance * 100) / 100;
}

export interface ProjectedOccurrence {
  ruleId: string;
  description: string;
  type: 'income' | 'expense';
  amount: number;
  date: string;
  overridden: boolean;
}

function addIntervalToDate(dateStr: string, interval: number, unit: RecurringRule['unit']): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (unit === 'day') dt.setUTCDate(dt.getUTCDate() + interval);
  else if (unit === 'week') dt.setUTCDate(dt.getUTCDate() + interval * 7);
  else if (unit === 'month') dt.setUTCMonth(dt.getUTCMonth() + interval);
  else if (unit === 'year') dt.setUTCFullYear(dt.getUTCFullYear() + interval);
  return dt.toISOString().slice(0, 10);
}

export function expandRecurringRules(
  rules: RecurringRule[],
  overrides: RecurringOverride[],
  rangeStart: string,
  rangeEnd: string
): ProjectedOccurrence[] {
  const occurrences: ProjectedOccurrence[] = [];
  const overrideMap = new Map<string, RecurringOverride>();
  for (const ov of overrides) {
    overrideMap.set(`${ov.ruleId}|${ov.occurrenceDate}`, ov);
  }

  for (const rule of rules) {
    if (!rule.active || rule.interval <= 0) continue;
    let cursor = rule.startDate;
    let guard = 0;
    const maxDate = rule.endDate && rule.endDate < rangeEnd ? rule.endDate : rangeEnd;

    while (cursor <= maxDate && guard < 500) {
      guard++;
      if (cursor >= rangeStart && cursor <= maxDate) {
        const ov = overrideMap.get(`${rule.id}|${cursor}`);
        if (!ov?.skipped) {
          occurrences.push({
            ruleId: rule.id,
            description: ov?.description ?? rule.description,
            type: rule.type,
            amount: ov?.amount ?? rule.amount,
            date: cursor,
            overridden: Boolean(ov),
          });
        }
      }
      const next = addIntervalToDate(cursor, rule.interval, rule.unit);
      if (next <= cursor) break;
      cursor = next;
    }
  }

  return occurrences.sort((a, b) => a.date.localeCompare(b.date));
}

export interface CashFlowMonthPoint {
  monthKey: string; // YYYY-MM
  label: string;
  income: number;
  expense: number;
  net: number;
  endingBalance: number;
}

export function calculateCashFlowProjection(
  startingBalance: number,
  rules: RecurringRule[],
  overrides: RecurringOverride[],
  potentialTransactions: Transaction[],
  horizonMonths: 3 | 6 | 12,
  startYearMonth: string // e.g. '2026-11'
): CashFlowMonthPoint[] {
  const [startY, startM] = startYearMonth.split('-').map(Number);
  const startDate = `${startY}-${String(startM).padStart(2, '0')}-01`;
  const endDt = new Date(Date.UTC(startY, startM - 1 + horizonMonths, 0));
  const endDate = endDt.toISOString().slice(0, 10);

  const recurring = expandRecurringRules(rules, overrides, startDate, endDate);
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const points: CashFlowMonthPoint[] = [];
  let runningBalance = startingBalance;

  for (let i = 0; i < horizonMonths; i++) {
    const dt = new Date(Date.UTC(startY, startM - 1 + i, 1));
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth() + 1;
    const monthKey = `${y}-${String(m).padStart(2, '0')}`;
    const label = `${monthNames[m - 1]} ${String(y).slice(2)}`;

    let income = 0;
    let expense = 0;

    for (const occ of recurring) {
      if (occ.date.startsWith(monthKey)) {
        if (occ.type === 'income') income += occ.amount;
        else expense += occ.amount;
      }
    }

    for (const tx of potentialTransactions) {
      if (tx.status === 'potential' && tx.date.startsWith(monthKey)) {
        if (tx.type === 'income') income += tx.amount;
        else expense += tx.amount;
      }
    }

    const net = Math.round((income - expense) * 100) / 100;
    runningBalance = Math.round((runningBalance + net) * 100) / 100;

    points.push({
      monthKey,
      label,
      income: Math.round(income * 100) / 100,
      expense: Math.round(expense * 100) / 100,
      net,
      endingBalance: runningBalance,
    });
  }

  return points;
}

export interface FinancialHealthReport {
  overallScore: number; // 0-100
  rating: 'Strong' | 'Steady' | 'Needs Attention';
  savingsRatePct: number;
  debtToIncomePct: number;
  emergencyMonths: number;
  creditUtilizationPct: number;
  components: {
    label: string;
    score: number;
    maxScore: number;
    detail: string;
  }[];
}

export function calculateFinancialHealth(db: BudgetDatabase): FinancialHealthReport {
  const activeTxs = db.transactions.filter((t) => t.budgetId === db.activeBudgetId);
  const summary = calculateBudgetSummary(activeTxs);

  const liquidCash = db.accounts.reduce(
    (sum, acc) => sum + Math.max(0, calculateAccountBalance(acc, db.transactions, db.transfers)),
    0
  );

  const monthlyExpenses = Math.max(summary.actualExpense, 1);
  const emergencyMonths = Math.round((liquidCash / monthlyExpenses) * 10) / 10;

  const monthlyDebtObligation =
    db.loans.reduce((s, l) => s + l.monthlyPayment, 0) +
    db.creditCards.reduce((s, c) => s + Math.max(25, c.balance * 0.03), 0);

  const debtToIncomePct =
    summary.actualIncome > 0
      ? Math.round((monthlyDebtObligation / summary.actualIncome) * 1000) / 10
      : 0;

  const totalCardBalance = db.creditCards.reduce((s, c) => s + c.balance, 0);
  const totalCardLimit = db.creditCards.reduce((s, c) => s + c.creditLimit, 0);
  const creditUtilizationPct =
    totalCardLimit > 0 ? Math.round((totalCardBalance / totalCardLimit) * 1000) / 10 : 0;

  // Component scores (each out of 25, total 100)
  const savingsScore = Math.min(25, Math.max(0, Math.round((summary.savingsRate / 25) * 25)));
  const emergencyScore = Math.min(25, Math.max(0, Math.round((emergencyMonths / 6) * 25)));
  const dtiScore =
    debtToIncomePct <= 15
      ? 25
      : debtToIncomePct >= 50
      ? 0
      : Math.round(((50 - debtToIncomePct) / 35) * 25);
  const creditScore =
    creditUtilizationPct <= 10
      ? 25
      : creditUtilizationPct >= 80
      ? 0
      : Math.round(((80 - creditUtilizationPct) / 70) * 25);

  const overallScore = savingsScore + emergencyScore + dtiScore + creditScore;
  const rating = overallScore >= 75 ? 'Strong' : overallScore >= 50 ? 'Steady' : 'Needs Attention';

  return {
    overallScore,
    rating,
    savingsRatePct: summary.savingsRate,
    debtToIncomePct,
    emergencyMonths,
    creditUtilizationPct,
    components: [
      {
        label: 'Savings Rate',
        score: savingsScore,
        maxScore: 25,
        detail: `${summary.savingsRate.toFixed(1)}% of monthly income retained`,
      },
      {
        label: 'Emergency Readiness',
        score: emergencyScore,
        maxScore: 25,
        detail: `${emergencyMonths.toFixed(1)} months of expenses covered`,
      },
      {
        label: 'Debt-to-Income',
        score: dtiScore,
        maxScore: 25,
        detail: `${debtToIncomePct.toFixed(1)}% monthly debt ratio`,
      },
      {
        label: 'Credit Utilization',
        score: creditScore,
        maxScore: 25,
        detail: `${creditUtilizationPct.toFixed(1)}% of total credit limit used`,
      },
    ],
  };
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progressText: string;
}

export function evaluateGamification(db: BudgetDatabase): {
  streakMonths: number;
  achievements: AchievementBadge[];
} {
  // Count consecutive budgets with positive net actual balance
  const sortedBudgets = [...db.budgets].sort((a, b) => (b.year - a.year) || (b.month - a.month));
  let streakMonths = 0;
  for (const b of sortedBudgets) {
    const txs = db.transactions.filter((t) => t.budgetId === b.id);
    const sum = calculateBudgetSummary(txs);
    if (sum.actualNet > 0) streakMonths++;
    else break;
  }

  const totalSaved = db.savingsGoals.reduce((s, g) => s + g.currentAmount, 0);
  const reconciledCount = db.transactions.filter((t) => t.reconciled).length;
  const paidInvoices = db.invoices.filter((i) => i.status === 'paid').length;

  const achievements: AchievementBadge[] = [
    {
      id: 'positive_streak',
      title: 'Surplus Streak',
      description: 'Maintain positive net cash flow across 3 consecutive monthly budgets.',
      unlocked: streakMonths >= 3,
      progressText: `${Math.min(streakMonths, 3)} / 3 months`,
    },
    {
      id: 'reserve_builder',
      title: 'Reserve Builder',
      description: 'Accumulate at least $10,000 across dedicated savings goals.',
      unlocked: totalSaved >= 10000,
      progressText: `${formatMoney(totalSaved)} / $10,000`,
    },
    {
      id: 'clean_books',
      title: 'Reconciled Ledger',
      description: 'Reconcile at least 5 transactions against bank statements.',
      unlocked: reconciledCount >= 5,
      progressText: `${Math.min(reconciledCount, 5)} / 5 reconciled`,
    },
    {
      id: 'commercial_collector',
      title: 'Receivables Cleared',
      description: 'Record full payment on at least 1 client invoice.',
      unlocked: paidInvoices >= 1,
      progressText: `${paidInvoices} paid`,
    },
  ];

  return { streakMonths, achievements };
}

// --- Financial Calculators ---

export interface AmortizationRow {
  month: number;
  payment: number;
  principal: number;
  interest: number;
  balance: number;
}

export function calculateLoanAmortization(
  principal: number,
  annualRatePct: number,
  termMonths: number
): {
  monthlyPayment: number;
  totalPayment: number;
  totalInterest: number;
  schedule: AmortizationRow[];
} {
  if (principal <= 0 || termMonths <= 0) {
    return { monthlyPayment: 0, totalPayment: 0, totalInterest: 0, schedule: [] };
  }
  const monthlyRate = annualRatePct / 100 / 12;
  const monthlyPayment =
    monthlyRate === 0
      ? principal / termMonths
      : (principal * (monthlyRate * Math.pow(1 + monthlyRate, termMonths))) /
        (Math.pow(1 + monthlyRate, termMonths) - 1);

  let balance = principal;
  let totalInterest = 0;
  const schedule: AmortizationRow[] = [];

  for (let m = 1; m <= termMonths; m++) {
    const interest = balance * monthlyRate;
    const principalPart = Math.min(balance, monthlyPayment - interest);
    balance = Math.max(0, balance - principalPart);
    totalInterest += interest;
    schedule.push({
      month: m,
      payment: Math.round((principalPart + interest) * 100) / 100,
      principal: Math.round(principalPart * 100) / 100,
      interest: Math.round(interest * 100) / 100,
      balance: Math.round(balance * 100) / 100,
    });
  }

  return {
    monthlyPayment: Math.round(monthlyPayment * 100) / 100,
    totalPayment: Math.round((principal + totalInterest) * 100) / 100,
    totalInterest: Math.round(totalInterest * 100) / 100,
    schedule,
  };
}

export function calculateCompoundInterest(
  initialPrincipal: number,
  monthlyContribution: number,
  annualRatePct: number,
  years: number,
  compoundsPerYear = 12
): {
  futureValue: number;
  totalContributions: number;
  totalInterestEarned: number;
  yearlyBreakdown: { year: number; balance: number; contributions: number; interest: number }[];
} {
  const totalMonths = Math.max(1, Math.round(years * 12));
  const ratePerPeriod = annualRatePct / 100 / compoundsPerYear;
  const periodsPerMonth = compoundsPerYear / 12;

  let balance = initialPrincipal;
  let totalContributions = initialPrincipal;
  const yearlyBreakdown: { year: number; balance: number; contributions: number; interest: number }[] = [];

  for (let month = 1; month <= totalMonths; month++) {
    balance = balance * Math.pow(1 + ratePerPeriod, periodsPerMonth) + monthlyContribution;
    totalContributions += monthlyContribution;
    if (month % 12 === 0 || month === totalMonths) {
      yearlyBreakdown.push({
        year: Math.ceil(month / 12),
        balance: Math.round(balance * 100) / 100,
        contributions: Math.round(totalContributions * 100) / 100,
        interest: Math.round((balance - totalContributions) * 100) / 100,
      });
    }
  }

  return {
    futureValue: Math.round(balance * 100) / 100,
    totalContributions: Math.round(totalContributions * 100) / 100,
    totalInterestEarned: Math.round((balance - totalContributions) * 100) / 100,
    yearlyBreakdown,
  };
}

export interface DebtItemInput {
  id: string;
  name: string;
  balance: number;
  apr: number;
  minPayment: number;
}

export interface DebtMonthPoint {
  month: number;
  remainingBalance: number;
  cumulativeInterest: number;
}

export interface DebtStrategyResult {
  strategy: 'snowball' | 'avalanche';
  monthsToPayoff: number;
  totalInterestPaid: number;
  totalPaid: number;
  payoffOrder: { name: string; payoffMonth: number }[];
  monthlyBalances: DebtMonthPoint[];
}

export interface DebtComparisonResult {
  snowball: DebtStrategyResult;
  avalanche: DebtStrategyResult;
  interestSavedByAvalanche: number;
  monthsSavedByAvalanche: number;
  totalPrincipal: number;
  totalMinPayment: number;
  weightedAvgApr: number;
  recommendedStrategy: 'avalanche' | 'snowball' | 'tie';
  chartData: {
    month: number;
    label: string;
    snowball: number;
    avalanche: number;
  }[];
}

export function simulateDebtPayoff(
  debts: DebtItemInput[],
  extraMonthlyPayment: number,
  strategy: 'snowball' | 'avalanche'
): DebtStrategyResult {
  const active = debts
    .filter((d) => d.balance > 0)
    .map((d) => ({ ...d, paidOffMonth: 0 }));

  if (active.length === 0) {
    return {
      strategy,
      monthsToPayoff: 0,
      totalInterestPaid: 0,
      totalPaid: 0,
      payoffOrder: [],
      monthlyBalances: [],
    };
  }

  const initialBalance = active.reduce((s, d) => s + d.balance, 0);
  let month = 0;
  let totalInterestPaid = 0;
  let totalPaid = 0;
  const payoffOrder: { name: string; payoffMonth: number }[] = [];
  const monthlyBalances: DebtMonthPoint[] = [
    {
      month: 0,
      remainingBalance: Math.round(initialBalance * 100) / 100,
      cumulativeInterest: 0,
    },
  ];

  while (active.some((d) => d.balance > 0.01) && month < 600) {
    month++;
    // Accrue monthly interest
    for (const d of active) {
      if (d.balance <= 0.01) continue;
      const interest = d.balance * (d.apr / 100 / 12);
      d.balance += interest;
      totalInterestPaid += interest;
    }

    // Pay minimum on all active debts; collect freed-up minimums from paid-off debts into snowball/avalanche pool
    let extraPool = Math.max(0, extraMonthlyPayment);
    for (const d of active) {
      if (d.balance <= 0.01) {
        extraPool += d.minPayment;
        continue;
      }
      const pay = Math.min(d.balance, d.minPayment);
      d.balance -= pay;
      totalPaid += pay;
      if (d.balance <= 0.01 && d.paidOffMonth === 0) {
        d.balance = 0;
        d.paidOffMonth = month;
        payoffOrder.push({ name: d.name, payoffMonth: month });
      }
    }

    // Sort remaining debts by strategy priority
    const remaining = active.filter((d) => d.balance > 0.01);
    remaining.sort((a, b) =>
      strategy === 'snowball' ? a.balance - b.balance : b.apr - a.apr
    );

    for (const target of remaining) {
      if (extraPool <= 0.01) break;
      const pay = Math.min(target.balance, extraPool);
      target.balance -= pay;
      extraPool -= pay;
      totalPaid += pay;
      if (target.balance <= 0.01 && target.paidOffMonth === 0) {
        target.balance = 0;
        target.paidOffMonth = month;
        payoffOrder.push({ name: target.name, payoffMonth: month });
      }
    }

    const remainingTotal = active.reduce((s, d) => s + Math.max(0, d.balance), 0);
    monthlyBalances.push({
      month,
      remainingBalance: Math.round(remainingTotal * 100) / 100,
      cumulativeInterest: Math.round(totalInterestPaid * 100) / 100,
    });
  }

  return {
    strategy,
    monthsToPayoff: month,
    totalInterestPaid: Math.round(totalInterestPaid * 100) / 100,
    totalPaid: Math.round(totalPaid * 100) / 100,
    payoffOrder,
    monthlyBalances,
  };
}

export function compareDebtStrategies(
  debts: DebtItemInput[],
  extraMonthlyPayment: number
): DebtComparisonResult {
  const activeDebts = debts.filter((d) => d.balance > 0);
  const snowball = simulateDebtPayoff(activeDebts, extraMonthlyPayment, 'snowball');
  const avalanche = simulateDebtPayoff(activeDebts, extraMonthlyPayment, 'avalanche');

  const totalPrincipal = Math.round(activeDebts.reduce((s, d) => s + d.balance, 0) * 100) / 100;
  const totalMinPayment = Math.round(activeDebts.reduce((s, d) => s + d.minPayment, 0) * 100) / 100;
  const weightedAvgApr =
    totalPrincipal > 0
      ? Math.round(
          (activeDebts.reduce((s, d) => s + d.balance * d.apr, 0) / totalPrincipal) * 100
        ) / 100
      : 0;

  const interestSavedByAvalanche =
    Math.round((snowball.totalInterestPaid - avalanche.totalInterestPaid) * 100) / 100;
  const monthsSavedByAvalanche = snowball.monthsToPayoff - avalanche.monthsToPayoff;

  const maxMonths = Math.max(snowball.monthsToPayoff, avalanche.monthsToPayoff);
  const step = maxMonths > 48 ? Math.ceil(maxMonths / 36) : 1;
  const chartData: DebtComparisonResult['chartData'] = [];
  for (let m = 0; m <= maxMonths; m += step) {
    const sb = snowball.monthlyBalances[m]?.remainingBalance ?? 0;
    const av = avalanche.monthlyBalances[m]?.remainingBalance ?? 0;
    chartData.push({
      month: m,
      label: m === 0 ? 'Start' : `M${m}`,
      snowball: sb,
      avalanche: av,
    });
  }
  if (maxMonths > 0 && chartData[chartData.length - 1]?.month !== maxMonths) {
    chartData.push({
      month: maxMonths,
      label: `M${maxMonths}`,
      snowball: snowball.monthlyBalances[maxMonths]?.remainingBalance ?? 0,
      avalanche: avalanche.monthlyBalances[maxMonths]?.remainingBalance ?? 0,
    });
  }

  const recommendedStrategy: DebtComparisonResult['recommendedStrategy'] =
    interestSavedByAvalanche > 1
      ? 'avalanche'
      : interestSavedByAvalanche < -1
      ? 'snowball'
      : 'tie';

  return {
    snowball,
    avalanche,
    interestSavedByAvalanche,
    monthsSavedByAvalanche,
    totalPrincipal,
    totalMinPayment,
    weightedAvgApr,
    recommendedStrategy,
    chartData,
  };
}

export interface TaxBracket {
  upTo: number | null; // null = infinity
  ratePct: number;
}

export const DEFAULT_PROGRESSIVE_BRACKETS: TaxBracket[] = [
  { upTo: 11600, ratePct: 10 },
  { upTo: 47150, ratePct: 12 },
  { upTo: 100525, ratePct: 22 },
  { upTo: 191950, ratePct: 24 },
  { upTo: 243725, ratePct: 32 },
  { upTo: 609350, ratePct: 35 },
  { upTo: null, ratePct: 37 },
];

export function calculateProgressiveTax(
  grossIncome: number,
  deductions: number,
  brackets: TaxBracket[] = DEFAULT_PROGRESSIVE_BRACKETS
): {
  taxableIncome: number;
  totalTax: number;
  effectiveRatePct: number;
  marginalRatePct: number;
  afterTaxIncome: number;
  breakdown: { rangeLabel: string; ratePct: number; taxedAmount: number; taxOwed: number }[];
} {
  const taxableIncome = Math.max(0, grossIncome - deductions);
  let previousCap = 0;
  let totalTax = 0;
  let marginalRatePct = brackets[0]?.ratePct ?? 0;
  const breakdown: { rangeLabel: string; ratePct: number; taxedAmount: number; taxOwed: number }[] = [];

  for (const b of brackets) {
    const cap = b.upTo ?? Infinity;
    if (taxableIncome > previousCap) {
      const slice = Math.min(taxableIncome, cap) - previousCap;
      const taxOwed = slice * (b.ratePct / 100);
      totalTax += taxOwed;
      marginalRatePct = b.ratePct;
      breakdown.push({
        rangeLabel:
          b.upTo === null
            ? `Over ${formatMoney(previousCap)}`
            : `${formatMoney(previousCap)} - ${formatMoney(b.upTo)}`,
        ratePct: b.ratePct,
        taxedAmount: Math.round(slice * 100) / 100,
        taxOwed: Math.round(taxOwed * 100) / 100,
      });
    }
    previousCap = cap;
  }

  const effectiveRatePct =
    grossIncome > 0 ? Math.round((totalTax / grossIncome) * 1000) / 10 : 0;

  return {
    taxableIncome: Math.round(taxableIncome * 100) / 100,
    totalTax: Math.round(totalTax * 100) / 100,
    effectiveRatePct,
    marginalRatePct,
    afterTaxIncome: Math.round((grossIncome - totalTax) * 100) / 100,
    breakdown,
  };
}

export function calculateVatGst(
  amount: number,
  ratePct: number,
  mode: 'exclusive' | 'inclusive'
): { netAmount: number; taxAmount: number; grossAmount: number } {
  const rate = ratePct / 100;
  if (mode === 'exclusive') {
    const taxAmount = Math.round(amount * rate * 100) / 100;
    return {
      netAmount: Math.round(amount * 100) / 100,
      taxAmount,
      grossAmount: Math.round((amount + taxAmount) * 100) / 100,
    };
  }
  const netAmount = Math.round((amount / (1 + rate)) * 100) / 100;
  const taxAmount = Math.round((amount - netAmount) * 100) / 100;
  return {
    netAmount,
    taxAmount,
    grossAmount: Math.round(amount * 100) / 100,
  };
}

export interface SplitParticipant {
  id: string;
  name: string;
  value: number; // custom amount or percentage depending on mode
}

export function calculateBillSplit(
  totalAmount: number,
  mode: 'equal' | 'custom' | 'percentage',
  participants: SplitParticipant[]
): {
  valid: boolean;
  error?: string;
  shares: { id: string; name: string; amount: number; pct: number }[];
} {
  if (participants.length === 0) {
    return { valid: false, error: 'Add at least one participant.', shares: [] };
  }
  if (totalAmount <= 0) {
    return { valid: false, error: 'Total amount must be greater than zero.', shares: [] };
  }

  if (mode === 'equal') {
    const base = Math.floor((totalAmount / participants.length) * 100) / 100;
    const remainder = Math.round((totalAmount - base * participants.length) * 100);
    const shares = participants.map((p, idx) => {
      const amt = Math.round((base + (idx < remainder ? 0.01 : 0)) * 100) / 100;
      return {
        id: p.id,
        name: p.name,
        amount: amt,
        pct: Math.round((amt / totalAmount) * 1000) / 10,
      };
    });
    return { valid: true, shares };
  }

  if (mode === 'percentage') {
    const sumPct = Math.round(participants.reduce((s, p) => s + p.value, 0) * 100) / 100;
    if (Math.abs(sumPct - 100) > 0.01) {
      return {
        valid: false,
        error: `Percentages sum to ${sumPct}% (must equal 100%).`,
        shares: participants.map((p) => ({
          id: p.id,
          name: p.name,
          amount: Math.round(totalAmount * (p.value / 100) * 100) / 100,
          pct: p.value,
        })),
      };
    }
    return {
      valid: true,
      shares: participants.map((p) => ({
        id: p.id,
        name: p.name,
        amount: Math.round(totalAmount * (p.value / 100) * 100) / 100,
        pct: p.value,
      })),
    };
  }

  // custom amounts
  const sumCustom = Math.round(participants.reduce((s, p) => s + p.value, 0) * 100) / 100;
  if (Math.abs(sumCustom - totalAmount) > 0.01) {
    return {
      valid: false,
      error: `Custom amounts sum to ${formatMoney(sumCustom)} (expected ${formatMoney(totalAmount)}).`,
      shares: participants.map((p) => ({
        id: p.id,
        name: p.name,
        amount: p.value,
        pct: Math.round((p.value / totalAmount) * 1000) / 10,
      })),
    };
  }
  return {
    valid: true,
    shares: participants.map((p) => ({
      id: p.id,
      name: p.name,
      amount: Math.round(p.value * 100) / 100,
      pct: Math.round((p.value / totalAmount) * 1000) / 10,
    })),
  };
}

export function calculateInvoiceTotals(invoice: Invoice): {
  subtotal: number;
  taxAmount: number;
  total: number;
  paidAmount: number;
  balanceDue: number;
} {
  const subtotal = Math.round(
    invoice.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0) * 100
  ) / 100;
  const hasLineRates = invoice.items.some(
    (item) => typeof item.taxRate === 'number' && Number.isFinite(item.taxRate)
  );
  const taxAmount = hasLineRates
    ? Math.round(
        invoice.items.reduce((sum, item) => {
          const rate =
            typeof item.taxRate === 'number' && Number.isFinite(item.taxRate)
              ? Math.max(0, item.taxRate)
              : Math.max(0, invoice.taxRate);
          return sum + Math.round(item.quantity * item.unitPrice * (rate / 100) * 100) / 100;
        }, 0) * 100
      ) / 100
    : Math.round(subtotal * (invoice.taxRate / 100) * 100) / 100;
  const total = Math.round((subtotal + taxAmount) * 100) / 100;
  const paidAmount = Math.round(
    invoice.payments.reduce((sum, p) => sum + p.amount, 0) * 100
  ) / 100;
  const balanceDue = Math.max(0, Math.round((total - paidAmount) * 100) / 100);
  return { subtotal, taxAmount, total, paidAmount, balanceDue };
}

export function calculateInvoiceDraftTotals(
  items: { quantity: number; unitPrice: number }[],
  taxRatePct: number,
  taxMode: 'exclusive' | 'inclusive' = 'exclusive'
): {
  rawItemsSum: number;
  subtotal: number;
  taxAmount: number;
  total: number;
  effectiveExclusiveRatePct: number;
} {
  const rawItemsSum =
    Math.round(
      items.reduce(
        (sum, item) => sum + Math.max(0, item.quantity) * Math.max(0, item.unitPrice),
        0
      ) * 100
    ) / 100;
  const rate = Math.max(0, taxRatePct);
  const vat = calculateVatGst(rawItemsSum, rate, taxMode);
  return {
    rawItemsSum,
    subtotal: vat.netAmount,
    taxAmount: vat.taxAmount,
    total: vat.grossAmount,
    effectiveExclusiveRatePct: rate,
  };
}

export interface MonthlyCategoryTrendSeries {
  categories: { id: string; name: string; color: string }[];
  rows: Record<string, string | number>[];
}

export function buildMonthlyCategoryTrends(
  db: BudgetDatabase,
  includePotential = false
): MonthlyCategoryTrendSeries {
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const sortedBudgets = [...db.budgets].sort((a, b) => a.year - b.year || a.month - b.month);
  const expenseCategories = db.categories.filter((c) => c.type === 'expense');

  const usedCategoryIds = new Set<string>();
  const rawRows: {
    monthKey: string;
    label: string;
    total: number;
    byCat: Record<string, number>;
  }[] = [];

  for (const budget of sortedBudgets) {
    const monthKey = `${budget.year}-${String(budget.month).padStart(2, '0')}`;
    const label = `${monthNames[Math.max(0, Math.min(11, budget.month - 1))]} ${String(budget.year).slice(2)}`;
    const byCat: Record<string, number> = {};
    let total = 0;

    const budgetTxs = db.transactions.filter(
      (tx) =>
        tx.budgetId === budget.id &&
        tx.type === 'expense' &&
        (includePotential || tx.status === 'actual')
    );

    for (const tx of budgetTxs) {
      if (tx.splits && tx.splits.length > 0) {
        for (const sp of tx.splits) {
          byCat[sp.categoryId] = Math.round(((byCat[sp.categoryId] ?? 0) + sp.amount) * 100) / 100;
          total += sp.amount;
          usedCategoryIds.add(sp.categoryId);
        }
      } else {
        byCat[tx.categoryId] = Math.round(((byCat[tx.categoryId] ?? 0) + tx.amount) * 100) / 100;
        total += tx.amount;
        usedCategoryIds.add(tx.categoryId);
      }
    }

    rawRows.push({
      monthKey,
      label,
      total: Math.round(total * 100) / 100,
      byCat,
    });
  }

  const activeCategories = expenseCategories
    .filter((c) => usedCategoryIds.has(c.id))
    .map((c) => ({ id: c.id, name: c.name, color: c.color }));

  const rows: Record<string, string | number>[] = rawRows.map((r) => {
    const row: Record<string, string | number> = {
      monthKey: r.monthKey,
      month: r.label,
      total: r.total,
    };
    for (const cat of activeCategories) {
      row[cat.id] = r.byCat[cat.id] ?? 0;
    }
    return row;
  });

  return { categories: activeCategories, rows };
}

