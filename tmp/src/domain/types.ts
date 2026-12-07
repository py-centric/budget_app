export const DATABASE_SCHEMA_VERSION = 29;
export const DATABASE_NAME = 'budget.db';

export type ReleaseEdition = 'personal' | 'business' | 'combined';

export type FeatureFlag =
  | 'personalBudgets'
  | 'disposableBudgets'
  | 'multiAccounts'
  | 'creditCards'
  | 'personalLoans'
  | 'savingsGoals'
  | 'investments'
  | 'netWorthHistory'
  | 'emergencyFund'
  | 'debtPayoff'
  | 'invoicingPayables'
  | 'bankReconciliation'
  | 'taxEstimation'
  | 'billSplitting'
  | 'gamification';

export type ThemeMode = 'light' | 'dark' | 'oled' | 'high-contrast' | 'system';
export type AccentSeed = 'cobalt' | 'emerald' | 'slate' | 'amber' | 'burgundy';
export type AppLanguage = 'en' | 'es';

export type TransactionType = 'income' | 'expense';
export type TransactionStatus = 'actual' | 'potential';

export interface CurrencyInfo {
  code: string;
  symbol: string;
  name: string;
  rateToUSD: number;
}

export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  color: string;
}

export interface CategoryLimit {
  id: string;
  budgetId: string;
  categoryId: string;
  limitAmount: number;
  alertThresholdPct?: number; // 1-100% spend alert trigger threshold
}

export interface Tag {
  id: string;
  name: string;
  color?: string;
}

export interface Attachment {
  id: string;
  transactionId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl?: string;
  addedAt: string;
}

export interface TransactionSplit {
  id: string;
  categoryId: string;
  amount: number;
  note?: string;
}

export interface Transaction {
  id: string;
  budgetId: string;
  accountId: string;
  categoryId: string;
  type: TransactionType;
  status: TransactionStatus;
  description: string;
  vendor?: string;
  amount: number;
  date: string; // YYYY-MM-DD
  notes?: string;
  tagIds: string[];
  splits?: TransactionSplit[];
  reconciled?: boolean;
  recurringRuleId?: string;
  recurringBillId?: string;
  loggedBy?: string;
  workspaceId?: string;
}

export interface Budget {
  id: string;
  name: string;
  year: number;
  month: number; // 1-12
  currency: string;
  plannedIncome: number;
  plannedExpense: number;
  createdAt: string;
}

export type DisposableBudgetState = 'active' | 'completed' | 'archived';

export interface DisposableExpense {
  id: string;
  description: string;
  amount: number;
  date: string;
  category: string;
}

export interface DisposableBudget {
  id: string;
  name: string;
  purpose: string;
  targetAmount: number;
  currency: string;
  startDate: string;
  endDate: string;
  state: DisposableBudgetState;
  expenses: DisposableExpense[];
}

export type RecurrenceUnit = 'day' | 'week' | 'month' | 'year';

export interface RecurringOverride {
  id: string;
  ruleId: string;
  occurrenceDate: string; // YYYY-MM-DD
  amount?: number;
  description?: string;
  skipped?: boolean;
}

export interface RecurringRule {
  id: string;
  description: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  accountId: string;
  interval: number;
  unit: RecurrenceUnit;
  startDate: string;
  endDate?: string;
  active: boolean;
}

export interface RecurringTemplate {
  id: string;
  label: string;
  description: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  accountId: string;
  interval?: number;
  unit?: RecurrenceUnit;
}

export interface BudgetTemplateAllocation {
  categoryId: string;
  plannedAmount: number;
  alertThresholdPct?: number;
}

export interface BudgetTemplateMilestoneBlueprint {
  title: string;
  dayOfMonth: number; // 1..28
  kind: MilestoneKind;
  targetAmount?: number;
  notes?: string;
}

export interface BudgetTemplatePeriodBlueprint {
  periodIndex: number; // 1-based offset within cycle (Month 1, Month 2, ...)
  label: string;
  plannedIncome: number;
  plannedExpense: number;
  allocations: BudgetTemplateAllocation[];
  milestones: BudgetTemplateMilestoneBlueprint[];
}

export type BudgetTemplateCategory = 'personal' | 'business' | 'combined' | 'savings';

export interface BudgetTemplate {
  id: string;
  name: string;
  description: string;
  plannedIncome: number;
  allocations: BudgetTemplateAllocation[];
  category?: BudgetTemplateCategory;
  currency?: string;
  periodCount?: number;
  periods?: BudgetTemplatePeriodBlueprint[];
  createdAt?: string;
  isCustom?: boolean;
}

export type AccountType = 'checking' | 'savings' | 'cash' | 'business' | 'wallet';

export interface Account {
  id: string;
  name: string;
  institution: string;
  type: AccountType;
  currency: string;
  openingBalance: number;
  accountNumberLast4?: string;
}

export interface Transfer {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  date: string;
  note: string;
}

export interface CreditCard {
  id: string;
  name: string;
  issuer: string;
  last4: string;
  balance: number;
  creditLimit: number;
  apr: number;
  statementDay: number;
  dueDay: number;
}

export interface LoanPayment {
  id: string;
  loanId: string;
  date: string;
  amount: number;
  principalPart: number;
  interestPart: number;
}

export interface Loan {
  id: string;
  name: string;
  lender: string;
  originalPrincipal: number;
  remainingBalance: number;
  interestRate: number; // annual %
  termMonths: number;
  monthlyPayment: number;
  startDate: string;
  payments: LoanPayment[];
}

export interface SavingsContribution {
  id: string;
  goalId: string;
  date: string;
  amount: number;
  note?: string;
}

export type SavingsGoalCategory =
  | 'emergency'
  | 'vacation'
  | 'home'
  | 'education'
  | 'equipment'
  | 'retirement'
  | 'custom';

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
  /** Optional planned monthly contribution used to project completion date alongside contribution history. */
  monthlyContribution?: number;
  category?: SavingsGoalCategory;
  contributions: SavingsContribution[];
}

export interface Investment {
  id: string;
  portfolioName: string;
  symbol: string;
  name: string;
  assetClass: 'Equity' | 'ETF' | 'Bond' | 'Real Estate' | 'Cash Equivalent' | 'Alternative';
  shares: number;
  costBasis: number;
  currentValue: number;
}

export interface NetWorthSnapshot {
  id: string;
  date: string; // YYYY-MM-DD
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  note?: string;
}

export interface BillReminder {
  id: string;
  title: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  categoryId: string;
  accountId: string;
  paid: boolean;
  recurringMonthly: boolean;
}

export type PaymentTermsOption =
  | 'Due on Receipt'
  | 'Net 15'
  | 'Net 20'
  | 'Net 30'
  | 'Net 45'
  | 'Net 60';

export interface Client {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  taxId?: string;
  paymentTerms?: PaymentTermsOption;
  currency?: string;
  creditLimit?: number;
  website?: string;
  notes?: string;
  status?: 'active' | 'inactive';
}

export interface CompanyProfile {
  companyName: string;
  registrationNumber: string;
  taxId: string;
  email: string;
  phone: string;
  address: string;
  bankDetails: string;
  defaultTaxRate: number;
  invoicePrefix: string;
}

export type InvoiceStatus =
  | 'draft'
  | 'sent'
  | 'viewed'
  | 'partially_paid'
  | 'paid'
  | 'overdue';

export type InvoiceLayoutStyle = 'editorial' | 'classic' | 'compact' | 'modern_split';
export type InvoiceFontPair = 'jakarta_mono' | 'serif_editorial' | 'technical_mono';

export interface InvoiceCustomization {
  layoutStyle: InvoiceLayoutStyle;
  fontPair: InvoiceFontPair;
  customFontFamily?: string;
  brandColor: string;
  accentColor: string;
  headerTitle: string;
  showLogo?: boolean;
  logoText: string;
  showTaxId: boolean;
  showRemittance: boolean;
  showQuantityColumn: boolean;
  showUnitPriceColumn: boolean;
  footerTagline: string;
  customHeaderHtml: string;
  customFooterHtml: string;
  customCss: string;
}

export interface InvoiceTemplate {
  id: string;
  name: string;
  description: string;
  defaultTaxRate: number;
  defaultDueDays: number;
  defaultNotes: string;
  defaultItems?: InvoiceItem[];
  customization: InvoiceCustomization;
}

export interface RecurringInvoiceSchedule {
  id: string;
  title: string;
  clientId: string;
  currency: string;
  taxRate: number;
  taxMode: 'exclusive' | 'inclusive';
  items: InvoiceItem[];
  notes?: string;
  interval: number;
  unit: RecurrenceUnit;
  nextIssueDate: string; // YYYY-MM-DD
  dueDaysOffset: number;
  endDate?: string;
  autoLogToLedger: boolean;
  ledgerAccountId: string;
  ledgerCategoryId: string;
  ledgerTransactionStatus: TransactionStatus;
  invoiceStatus: Extract<InvoiceStatus, 'draft' | 'sent'>;
  templateId?: string;
  customization?: InvoiceCustomization;
  active: boolean;
  lastGeneratedDate?: string;
  generatedCount: number;
}

export type InventoryItemType = 'service' | 'product';

export interface InventoryItem {
  id: string;
  sku?: string;
  name: string;
  description: string;
  unitPrice: number;
  unit: string;
  category?: string;
  itemType: InventoryItemType;
  defaultTaxRate?: number;
  currency?: string;
  active?: boolean;
}

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate?: number; // per-line tax percentage (%)
  inventoryItemId?: string;
  unit?: string;
}

export interface InvoicePayment {
  id: string;
  date: string;
  amount: number;
  method: string;
  reference?: string;
  notes?: string;
  accountId?: string;
  ledgerTransactionId?: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  clientId: string;
  issueDate: string;
  dueDate: string;
  currency: string;
  taxRate: number; // %
  items: InvoiceItem[];
  payments: InvoicePayment[];
  status: InvoiceStatus;
  notes?: string;
  paymentTerms?: PaymentTermsOption;
  poNumber?: string;
  lastReminderSentAt?: string;
  reminderCount?: number;
  viewedAt?: string;
  templateId?: string;
  customization?: InvoiceCustomization;
  recurringScheduleId?: string;
  ledgerTransactionId?: string;
}

export interface ReceivedInvoice {
  id: string;
  vendorName: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  amount: number;
  taxAmount: number;
  currency: string;
  paid: boolean;
  categoryId: string;
  notes?: string;
}

export interface SavedCalculation {
  id: string;
  toolType: 'loan_amortization' | 'compound_interest' | 'emergency_fund' | 'net_worth' | 'currency' | 'debt_payoff' | 'tax_estimate' | 'vat_gst' | 'portfolio_rebalance';
  title: string;
  summary: string;
  inputsJson: string;
  resultValue: string;
  createdAt: string;
}

export type DashboardWidgetId =
  | 'net_worth'
  | 'monthly_budget'
  | 'recent_transactions'
  | 'run_rate'
  | 'currency_converter'
  | 'cash_flow'
  | 'financial_health'
  | 'savings_goals'
  | 'category_limits'
  | 'upcoming_bills'
  | 'milestones'
  | 'calendar_view';

export type DashboardWidgetColSpan = 4 | 6 | 8 | 12;
export type DashboardWidgetHeight = 'compact' | 'standard' | 'tall';

export interface DashboardWidgetConfig {
  id: DashboardWidgetId;
  visible: boolean;
  colSpan: DashboardWidgetColSpan;
  height: DashboardWidgetHeight;
}

export interface CategoryLearningEntry {
  id: string;
  pattern: string;
  vendor?: string;
  normalizedPattern: string;
  tokens: string[];
  categoryId: string;
  type: TransactionType;
  weight: number;
  hitCount: number;
  lastUsedAt: string;
  source: 'manual' | 'correction';
}

export interface DashboardPreferences {
  showCashFlowChart: boolean;
  showHealthScore: boolean;
  showGamification: boolean;
  showBillReminders: boolean;
  showCategoryLimits: boolean;
  widgets?: DashboardWidgetConfig[];
}

export interface AppLockConfig {
  enabled: boolean;
  pinHash: string | null; // v2:<saltHex>:<hashHex>
  biometricEnabled: boolean;
  autoLockMinutes: number;
  failedAttempts: number;
  lockedUntilTimestamp: number | null;
}

export interface BudgetAlertPreferences {
  enabled: boolean;
  defaultThresholdPct: number;
  pushNotificationsEnabled: boolean;
  acknowledgedAlertKeys: string[];
}

export interface AppSettings {
  edition: ReleaseEdition;
  language?: AppLanguage;
  currency: string;
  convertDisplayToGlobalCurrency?: boolean;
  fxRatesToUsd?: Record<string, number>;
  fxRatesSource?: 'live' | 'reference';
  fxRatesUpdatedAt?: string | null;
  themeMode: ThemeMode;
  accentSeed: AccentSeed;
  reduceMotion: boolean;
  dashboard: DashboardPreferences;
  budgetAlerts?: BudgetAlertPreferences;
  appLock: AppLockConfig;
}

export type EmploymentType = 'full_time' | 'part_time' | 'contractor';
export type PayBasis = 'salaried' | 'hourly';
export type EmployeeStatus = 'active' | 'on_leave' | 'terminated';
export type PayrollTaxSchedule = 'za_sars' | 'uk_hmrc' | 'us_federal';
export type PayrollRunStatus = 'draft' | 'approved' | 'paid';

export interface Employee {
  id: string;
  employeeCode: string;
  fullName: string;
  roleTitle: string;
  department: string;
  email: string;
  employmentType: EmploymentType;
  payBasis: PayBasis;
  baseRate: number; // monthly gross salary if salaried, hourly rate if hourly
  standardHoursPerMonth: number;
  taxSchedule: PayrollTaxSchedule;
  taxReferenceNumber?: string;
  pensionContributionPct: number; // pre-tax employee contribution %
  medicalOrBenefitsDeduction: number; // fixed monthly post-tax employee deduction
  defaultAllowance: number; // fixed monthly taxable allowance
  bankName: string;
  bankAccountLast4: string;
  paymentMethod: 'ACH / EFT' | 'Wire Transfer' | 'Check';
  startDate: string; // YYYY-MM-DD
  status: EmployeeStatus;
}

export interface PayslipLineAdjustment {
  hoursWorked?: number;
  overtimeHours?: number;
  overtimeMultiplier?: number;
  bonusAmount?: number;
  allowanceAmount?: number;
  reimbursementAmount?: number;
  otherDeductionAmount?: number;
  notes?: string;
}

export interface PayslipEmployeeSnapshot {
  employeeCode: string;
  fullName: string;
  roleTitle: string;
  department: string;
  email: string;
  employmentType: EmploymentType;
  payBasis: PayBasis;
  taxSchedule: PayrollTaxSchedule;
  taxReferenceNumber?: string;
  bankName: string;
  bankAccountLast4: string;
  paymentMethod: string;
}

export interface Payslip {
  id: string;
  payslipNumber: string;
  payrollRunId: string;
  employeeId: string;
  employeeSnapshot: PayslipEmployeeSnapshot;
  periodMonth: string; // YYYY-MM
  payDate: string; // YYYY-MM-DD
  currency: string;
  hoursWorked: number;
  overtimeHours: number;
  overtimeMultiplier: number;
  basePay: number;
  overtimePay: number;
  bonusPay: number;
  allowances: number;
  reimbursements: number; // non-taxable expense reimbursement
  grossTaxablePay: number;
  totalGrossEarnings: number;
  pensionDeduction: number;
  incomeTaxPaye: number;
  employeeSocialLevy: number;
  medicalOrBenefitsDeduction: number;
  otherDeductions: number;
  totalDeductions: number;
  employerSocialLevies: number;
  netPay: number;
  totalEmployerCost: number;
  effectiveTaxRatePct: number;
  ytdGross: number;
  ytdTax: number;
  ytdNet: number;
  notes?: string;
}

export interface PayrollRun {
  id: string;
  runNumber: string;
  periodMonth: string; // YYYY-MM
  periodLabel: string;
  payDate: string; // YYYY-MM-DD
  status: PayrollRunStatus;
  currency: string;
  disbursementAccountId: string;
  expenseCategoryId: string;
  payslips: Payslip[];
  totalGross: number;
  totalTaxAndDeductions: number;
  totalEmployerLevies: number;
  totalNetPay: number;
  totalEmployerCost: number;
  ledgerTransactionId?: string;
  notes?: string;
  createdAt: string;
  paidAt?: string;
}

export type MilestoneKind =
  | 'savings_target'
  | 'net_worth_checkpoint'
  | 'expense_cap'
  | 'key_date';

export interface BudgetMilestone {
  id: string;
  budgetId: string;
  title: string;
  targetDate: string; // YYYY-MM-DD
  kind: MilestoneKind;
  targetAmount?: number;
  linkedGoalId?: string;
  completed: boolean;
  completedAt?: string;
  notes?: string;
}

export type RecurringBillKind =
  | 'subscription'
  | 'utility'
  | 'insurance'
  | 'housing'
  | 'other';

export type RecurringBillFrequency = 'monthly' | 'quarterly' | 'annual';

export interface RecurringBill {
  id: string;
  name: string;
  vendor: string;
  kind: RecurringBillKind;
  amount: number;
  currency: string;
  frequency: RecurringBillFrequency;
  billingDay: number; // 1..31
  nextDueDate: string; // YYYY-MM-DD
  accountId: string;
  categoryId: string;
  autoLogToLedger: boolean;
  active: boolean;
  lastLoggedDate?: string;
  lastLoggedTransactionId?: string;
  loggedCount: number;
  notes?: string;
}

export interface CryptoHolding {
  id: string;
  symbol: string; // e.g. 'BTC', 'ETH', 'SOL', 'USDC', 'AVAX', 'LINK'
  name: string; // e.g. 'Bitcoin', 'Ethereum', 'Solana'
  coingeckoId?: string; // e.g. 'bitcoin', 'ethereum', 'solana'
  amount: number; // custom holding quantity
  avgBuyPriceUsd: number; // cost basis per token in USD
  walletLabel?: string; // e.g. 'Ledger Cold Vault', 'Coinbase Prime'
  notes?: string;
  updatedAt: string;
}

export interface CryptoMarketQuote {
  symbol: string;
  name: string;
  coingeckoId?: string;
  priceUsd: number;
  change24hPct: number;
  marketCapUsd?: number;
  lastUpdated: string;
}

export type PhysicalAssetCategory =
  | 'vehicle'
  | 'machinery'
  | 'equipment'
  | 'real_property'
  | 'technology';

export type DepreciationMethod =
  | 'straight_line'
  | 'double_declining'
  | 'sum_of_years_digits';

export interface DepreciationRecord {
  id: string;
  assetId: string;
  fiscalYear: number;
  amount: number;
  recordedDate: string; // YYYY-MM-DD
  ledgerTransactionId?: string;
  note?: string;
}

export interface PhysicalAsset {
  id: string;
  name: string;
  category: PhysicalAssetCategory;
  serialOrIdentifier?: string;
  purchaseDate: string; // YYYY-MM-DD
  purchaseCost: number;
  salvageValue: number;
  usefulLifeYears: number;
  depreciationMethod: DepreciationMethod;
  expenseCategoryId: string;
  accountId: string;
  depreciationRecords: DepreciationRecord[];
  notes?: string;
}

export type DividendFrequency =
  | 'monthly'
  | 'quarterly'
  | 'semi_annual'
  | 'annual'
  | 'special';

export interface DividendPayment {
  id: string;
  investmentId?: string;
  symbol: string;
  assetName: string;
  amount: number; // gross dividend amount
  taxWithheld?: number;
  netAmount: number;
  sharesHeldAtDistribution?: number;
  dividendPerShare?: number;
  paymentDate: string; // YYYY-MM-DD
  frequency: DividendFrequency;
  reinvested: boolean;
  accountId: string;
  ledgerTransactionId?: string;
  scheduleId?: string;
  notes?: string;
}

export interface DividendSchedule {
  id: string;
  investmentId?: string;
  symbol: string;
  assetName: string;
  frequency: Exclude<DividendFrequency, 'special'>; // 'monthly' | 'quarterly' | 'semi_annual' | 'annual'
  amountPerDistribution: number; // gross expected amount per distribution
  dividendPerShare?: number;
  shares?: number;
  nextPaymentDate: string; // YYYY-MM-DD
  reinvested: boolean;
  accountId: string;
  active: boolean;
  lastLoggedDate?: string;
  notes?: string;
}

export interface BudgetDatabase {
  schemaVersion: number;
  activeBudgetId: string;
  budgets: Budget[];
  milestones: BudgetMilestone[];
  disposableBudgets: DisposableBudget[];
  categories: Category[];
  categoryLimits: CategoryLimit[];
  tags: Tag[];
  transactions: Transaction[];
  attachments: Attachment[];
  recurringRules: RecurringRule[];
  recurringOverrides: RecurringOverride[];
  recurringTemplates: RecurringTemplate[];
  recurringBills: RecurringBill[];
  budgetTemplates: BudgetTemplate[];
  accounts: Account[];
  transfers: Transfer[];
  creditCards: CreditCard[];
  loans: Loan[];
  savingsGoals: SavingsGoal[];
  investments: Investment[];
  portfolioTargets?: Partial<Record<Investment['assetClass'], number>>;
  cryptoHoldings?: CryptoHolding[];
  cryptoQuotes?: Record<string, CryptoMarketQuote>;
  cryptoPricesSource?: 'live' | 'reference';
  cryptoPricesUpdatedAt?: string | null;
  physicalAssets?: PhysicalAsset[];
  dividendPayments?: DividendPayment[];
  dividendSchedules?: DividendSchedule[];
  netWorthSnapshots: NetWorthSnapshot[];
  billReminders: BillReminder[];
  clients: Client[];
  companyProfile: CompanyProfile;
  invoices: Invoice[];
  invoiceTemplates: InvoiceTemplate[];
  inventoryItems: InventoryItem[];
  recurringInvoiceSchedules: RecurringInvoiceSchedule[];
  receivedInvoices: ReceivedInvoice[];
  savedCalculations: SavedCalculation[];
  categoryLearningRules: CategoryLearningEntry[];
  employees: Employee[];
  payrollRuns: PayrollRun[];
}

export type WorkspaceRole = 'owner' | 'editor' | 'viewer';

export interface WorkspaceTokenSummary {
  id: string;
  label: string;
  role: Exclude<WorkspaceRole, 'owner'>;
  tokenPreview: string; // e.g. ws_ab12…9z8y (never stores raw secret after creation)
  createdAt: string;
  expiresAt: string | null;
  revoked: boolean;
  usageCount: number;
  lastUsedAt: string | null;
}

export interface WorkspaceMemberPresence {
  clientId: string;
  displayName: string;
  role: WorkspaceRole;
  color: string;
  joinedAt: string;
  isTyping?: boolean;
}

export interface CollaborativeExpenseEntry {
  id: string;
  workspaceId: string;
  budgetId: string;
  type: TransactionType;
  vendor: string;
  description: string;
  amount: number;
  date: string; // YYYY-MM-DD
  categoryId: string;
  categoryName: string;
  accountId: string;
  notes?: string;
  loggedBy: string;
  loggedByRole: WorkspaceRole;
  createdAt: string;
  source: 'owner_seed' | 'collaborative';
}

export interface WorkspaceActivityItem {
  id: string;
  timestamp: string;
  actor: string;
  action: 'workspace_created' | 'member_joined' | 'member_left' | 'entry_logged' | 'entry_deleted' | 'token_created' | 'token_revoked';
  message: string;
}

export interface SharedWorkspaceSnapshot {
  id: string;
  title: string;
  budgetId: string;
  budgetName: string;
  year: number;
  month: number;
  currency: string;
  plannedIncome: number;
  plannedExpense: number;
  ownerName: string;
  createdAt: string;
  categories: Category[];
  accounts: { id: string; name: string; currency: string }[];
  entries: CollaborativeExpenseEntry[];
  tokens: WorkspaceTokenSummary[];
  presence: WorkspaceMemberPresence[];
  activity: WorkspaceActivityItem[];
}

export type NavigationSection =
  | 'overview'
  | 'ledger'
  | 'workspace'
  | 'disposable'
  | 'recurring'
  | 'calendar'
  | 'accounts'
  | 'debt'
  | 'wealth'
  | 'net_worth'
  | 'invoicing'
  | 'payroll'
  | 'reconciliation'
  | 'tax'
  | 'bill_splitting'
  | 'tools'
  | 'export_backup'
  | 'settings';


