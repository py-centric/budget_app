// SPDX-License-Identifier: AGPL-3.0-only
// Harvested from PyCentric ZarVault into Budget App (offline SA bank statement analyzer).
export type SouthAfricanBank =
  | 'Standard Bank'
  | 'Investec'
  | 'RMB'
  | 'FNB'
  | 'Capitec'
  | 'Nedbank'
  | 'Discovery Bank'
  | 'Absa';

export type AccountOwnership = 'personal' | 'business';

export type AccountClass = 'deposit' | 'credit' | 'loan';

export type AccountType =
  | 'Prestige Current'
  | 'Private Bank Account'
  | 'Private Suite'
  | 'Credit Facility'
  | 'Credit Card'
  | 'Transactional'
  | 'Money Market'
  | 'Prepaid Virtual Wallet'
  | 'Home Loan / Bond'
  | 'Vehicle Finance'
  | 'Personal Loan'
  | 'Business Current'
  | 'Business Revolving Credit'
  | 'Business Term Loan'
  | 'Commercial Money Market'
  | 'Corporate Card Account';

export type VirtualCardKind =
  | 'linked'
  | 'prepaid'
  | 'physical'
  | 'business-card';

export interface VirtualCard {
  id: string;
  accountId: string;
  bank: SouthAfricanBank;
  label: string;
  last4: string;
  kind: VirtualCardKind;
  status: 'active' | 'frozen';
  monthlySpendLimitCents: bigint;
  prepaidBalanceCents?: bigint; // Defined when kind === 'prepaid'
  autoReloadThresholdCents?: bigint;
  lockedMerchantHint?: string;
  cardHolder?: string; // Useful for supplementary or business employee cards
  colorAccent: 'emerald' | 'blue' | 'amber' | 'slate';
}

export type MerchantCategory =
  | 'Bank Fees'
  | 'Interest & Finance'
  | 'Subscriptions & Media'
  | 'Groceries & Household'
  | 'Healthcare & Insurance'
  | 'Utilities & Telecoms'
  | 'Transport & Travel'
  | 'Dining & Lifestyle'
  | 'Shopping & Retail'
  | 'Taxes & Municipal'
  | 'Income & Dividends'
  | 'Inter-Account Transfer'
  | 'Other';

export type FeeSubType =
  | 'Monthly Admin Fee'
  | 'Out-of-Bundle ATM / SASWITCH'
  | 'Penalty / Honorarium'
  | 'International / Forex Fee'
  | 'Transaction / Service Fee'
  | 'Debit / Overdraft Interest'
  | 'Credit Interest Earned'
  | null;

export interface BankAccount {
  id: string;
  bank: SouthAfricanBank;
  accountName: string;
  accountNumberMasked: string;
  accountType: AccountType;
  accountClass?: AccountClass; // Defaults inferred from accountType ('deposit' | 'credit' | 'loan')
  ownership?: AccountOwnership; // Defaults to 'personal'
  businessName?: string; // Populated when ownership === 'business'
  registrationOrVatNumber?: string;
  currency: 'ZAR';
  currentBalanceCents: bigint; // Positive for deposit/asset balance, negative for credit/loan debt owed
  creditRatePct?: number;
  overdraftRatePct?: number;
  creditLimitCents?: bigint;
  originalPrincipalCents?: bigint;
  monthlyInstallmentCents?: bigint;
  termMonths?: number;
}

export interface Transaction {
  id: string;
  accountId: string;
  virtualCardId?: string;
  date: string; // YYYY-MM-DD
  description: string;
  normalizedMerchant: string;
  amountCents: bigint; // Negative = outflow/debit, Positive = inflow/credit
  balanceAfterCents?: bigint;
  category: MerchantCategory;
  feeSubType: FeeSubType;
  isRecurringFee: boolean;
  isSubscription: boolean;
  correlatedTransferId?: string;
  sourceFormat?: 'seed' | 'csv' | 'ofx' | 'pdf' | 'ocr';
  tags?: string[];
  note?: string;
}

export interface CorrelatedTransferPair {
  id: string;
  debitTxId: string;
  creditTxId: string;
  fromAccountId: string;
  toAccountId: string;
  amountCents: bigint;
  debitDate: string;
  creditDate: string;
  dayDelta: number;
  confidence: 'Exact' | 'High';
  descriptionSummary: string;
}

export interface SubscriptionInsight {
  id: string;
  merchant: string;
  category: MerchantCategory;
  accountIds: string[];
  virtualCardIds: string[];
  monthlyAverageCents: bigint;
  latestAmountCents: bigint;
  annualProjectedCents: bigint;
  occurrences: number;
  lastChargedDate: string;
  isDuplicateAcrossAccounts: boolean;
  hasPriceIncrease: boolean;
}

export interface BankFeeScorecard {
  accountId: string;
  accountName: string;
  accountNumberMasked: string;
  accountType: AccountType;
  ownership: AccountOwnership;
  businessName?: string;
  bank: SouthAfricanBank;
  monthlyAdminFeesCents: bigint;
  avoidableFeesCents: bigint;
  totalFeesCents: bigint;
  interestPaidCents: bigint;
  interestEarnedCents: bigint;
  externalOutflowCents: bigint;
  feeRatioPct: number;
  txCount: number;
}

export interface FeeAuditSummary {
  totalBankFeesCents: bigint;
  totalInterestPaidCents: bigint;
  totalInterestEarnedCents: bigint;
  totalCostOfBankingCents: bigint; // totalBankFeesCents + totalInterestPaidCents
  monthlyAdminFeesCents: bigint;
  atmAndSaswitchFeesCents: bigint;
  penaltyAndHonorariumFeesCents: bigint;
  forexAndSwiftFeesCents: bigint;
  transactionServiceFeesCents: bigint;
  recurringFeeCount: number;
  feeAsPctOfExternalSpend: number;
  byAccount: BankFeeScorecard[];
}

export interface SavingsOpportunity {
  id: string;
  title: string;
  type:
    | 'Bundle Consolidation'
    | 'Avoidable Penalties & ATM'
    | 'Interest Arbitrage'
    | 'Duplicate Subscription'
    | 'Forex Optimization'
    | 'Business Treasury Yield';
  description: string;
  monthlySavingCents: bigint;
  annualSavingCents: bigint;
  affectedAccountIds: string[];
  recommendation: string;
}

export interface SavingsGoalConfig {
  goalName: string;
  targetAmountCents: bigint;
  realizedSavedCents: bigint;
  horizonMonths: 6 | 12;
}

export interface SavingsGoalProgress {
  goalName: string;
  targetAmountCents: bigint;
  realizedSavedCents: bigint;
  projectedActionSavingsCents: bigint;
  totalProgressCents: bigint;
  progressPct: number; // Clamped 0..100 for ring visualization
  uncappedProgressPct: number;
  realizedOnlyPct: number;
  remainingGapCents: bigint;
  estimatedMonthsToGoal: number | null;
  isGoalMet: boolean;
  ringGeometry: {
    radius: number;
    circumference: number;
    totalStrokeDashoffset: number;
    realizedStrokeDashoffset: number;
  };
}

export interface CategoryBreakdownItem {
  category: MerchantCategory;
  totalSpendCents: bigint;
  txCount: number;
  sharePct: number;
  monthlyAverageCents: bigint;
  suggestedBudgetCents: bigint;
}

export interface MonthlyCashflowPoint {
  month: string; // YYYY-MM
  label: string; // e.g., "Sep 2026"
  inflowCents: bigint;
  trueOutflowCents: bigint; // Excludes correlated inter-account transfers
  bankFeesCents: bigint;
  interestPaidCents: bigint;
  internalTransfersCents: bigint;
  netSavingsCents: bigint;
}

export interface HeatmapCellDatum {
  id: string;
  label: string;
  category: MerchantCategory;
  totalVolumeCents: bigint;
  sharePct: number;
  txCount: number;
  isFeeOrInterest: boolean;
  monthlyValuesCents: Record<string, bigint>;
}

export interface ForecastMilestone {
  horizonMonths: number;
  monthLabel: string; // e.g., "Dec 2026 (+30d)"
  projectedInflowCents: bigint;
  projectedRecurringLoadCents: bigint; // Subscriptions + recurring admin fees/interest
  projectedDiscretionarySpendCents: bigint;
  baselineBalanceCents: bigint;
  optimizedBalanceCents: bigint; // With identified savings applied
}

export interface BudgetForecastSummary {
  startingBalanceCents: bigint;
  avgMonthlyInflowCents: bigint;
  committedMonthlySubscriptionsCents: bigint;
  committedMonthlyFeesAndInterestCents: bigint;
  historicalDiscretionaryMonthlyCents: bigint;
  spendingTrendPctPerMonth: number; // Positive = spend growing, negative = shrinking
  projectedMonthlyNetBaselineCents: bigint;
  projectedMonthlyNetOptimizedCents: bigint;
  milestones: ForecastMilestone[]; // +1m, +2m, +3m, +6m
  riskLevel: 'Healthy Surplus' | 'Tight Buffer' | 'Deficit Trajectory';
}

export interface PortfolioAnalysis {
  filteredTransactions: Transaction[];
  correlatedTransfers: CorrelatedTransferPair[];
  crossAccountDuplicates: SubscriptionInsight[];
  subscriptions: SubscriptionInsight[];
  feeAudit: FeeAuditSummary;
  savingsOpportunities: SavingsOpportunity[];
  categoryBreakdown: CategoryBreakdownItem[];
  monthlySeries: MonthlyCashflowPoint[];
  totals: {
    totalInflowCents: bigint;
    trueExternalOutflowCents: bigint;
    grossInternalTransfersCents: bigint;
    netCashflowCents: bigint;
    totalMonthlySubscriptionLoadCents: bigint;
    annualizedSavingsPotentialCents: bigint;
    combinedBalanceCents: bigint;
  };
}

export type CreepItemKind = 'Recurring Bank Fee' | 'Subscription';

export interface PriceCreepAlert {
  id: string;
  merchant: string;
  kind: CreepItemKind;
  category: MerchantCategory;
  accountId: string;
  virtualCardId?: string;
  previousMonth: string; // YYYY-MM
  latestMonth: string; // YYYY-MM
  previousAmountCents: bigint;
  latestAmountCents: bigint;
  monthlyIncreaseCents: bigint;
  increasePct: number;
  annualizedImpactCents: bigint;
  historicalPoints: {month: string; amountCents: bigint}[];
}

export type ReminderRecurrence = 'monthly' | 'once-off' | 'quarterly';

export interface CustomPaymentReminder {
  id: string;
  title: string;
  amountCents: bigint;
  dueDate: string; // YYYY-MM-DD
  accountId: string;
  virtualCardId?: string;
  category: MerchantCategory;
  recurrence: ReminderRecurrence;
  alertLeadDays: number;
  notes?: string;
}

export type ReminderActionStatus = 'upcoming' | 'paid' | 'snoozed';

export type PaymentReminderStateMap = Record<
  string,
  {
    status: ReminderActionStatus;
    snoozedUntil?: string;
    updatedAt: string;
  }
>;

export interface PaymentReminderItem {
  id: string;
  title: string;
  amountCents: bigint;
  dueDate: string; // YYYY-MM-DD
  daysUntilDue: number;
  urgency: 'overdue' | 'due-today' | 'due-soon' | 'scheduled';
  source: 'auto-detected' | 'custom';
  recurrence: ReminderRecurrence;
  category: MerchantCategory;
  accountId: string;
  virtualCardId?: string;
  status: ReminderActionStatus;
  hasPrepaidShortfall: boolean;
  hasRecentPriceCreep: boolean;
  notes?: string;
}
