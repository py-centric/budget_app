import { create, type StateCreator } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type {
  AccentSeed,
  AppLanguage,
  AppSettings,
  Attachment,
  Budget,
  BudgetAlertPreferences,
  BudgetDatabase,
  BudgetMilestone,
  BudgetTemplate,
  BudgetTemplateCategory,
  Category,
  CategoryLearningEntry,
  Client,
  CompanyProfile,
  CreditCard,
  CryptoHolding,
  CryptoMarketQuote,
  DashboardPreferences,
  DashboardWidgetColSpan,
  DashboardWidgetHeight,
  DashboardWidgetId,
  DepreciationRecord,
  DividendFrequency,
  DividendPayment,
  DividendSchedule,
  Employee,
  InventoryItem,
  Invoice,
  InvoicePayment,
  InvoiceStatus,
  InvoiceTemplate,
  Loan,
  PayrollRun,
  PayslipLineAdjustment,
  PhysicalAsset,
  ReceivedInvoice,
  RecurringBill,
  RecurringInvoiceSchedule,
  RecurringTemplate,
  ReleaseEdition,
  SavedCalculation,
  SavingsContribution,
  SavingsGoal,
  Tag,
  ThemeMode,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../domain/types';
import {
  calculateInvoiceTotals,
  convertCurrency,
  REFERENCE_RATES_TO_USD,
} from '../domain/financeEngine';
import {
  addDaysToIsoDate,
  advanceInvoiceScheduleDate,
  createDefaultInvoiceTemplates,
  evaluateDueRecurringInvoices,
  resolveBudgetIdForDate,
} from '../domain/invoiceCustomizations';
import {
  createDefaultDashboardLayout,
  moveWidgetByDelta,
  normalizeDashboardLayout,
  reorderDashboardWidgets as reorderWidgetsHelper,
  resizeDashboardWidget as resizeWidgetHelper,
  toggleDashboardWidgetVisibility,
} from '../domain/dashboardLayout';
import {
  createSeedCategoryLearningRules,
  recordManualCategorization,
} from '../domain/expenseCategorizer';
import { createSeedInventoryItems } from '../domain/inventoryAndBulkTax';
import {
  buildPayrollRunDraft,
  calculateEmployeePayslip,
  createSeedEmployees,
  createSeedPayrollRuns,
  recalculatePayrollRunTotals,
} from '../domain/payroll';
import { TAG_COLOR_SWATCHES, normalizeTagName } from '../domain/tagAnalytics';
import { calculateInvoiceDraftTotals } from '../domain/financeEngine';
import {
  buildFullLedgerAuditCsv,
  type FullLedgerAuditExportResult,
} from '../domain/ledgerAuditExport';
import { createSeedMilestones } from '../domain/milestones';
import {
  advanceRecurringBillDueDate,
  createSeedRecurringBills,
  evaluateDueRecurringBills,
} from '../domain/recurringBills';
import { normalizeBudgetAlertPreferences } from '../domain/budgetAlerts';
import {
  applyKanbanStageTransition,
  type InvoicePipelineStage,
} from '../domain/invoicePipeline';
import { buildSafeCsv, sanitizeFileName, validateBackupPayload } from '../domain/securityAndExport';
import {
  extractMultiPeriodBudgetTemplate,
  instantiateBudgetTemplateCycles,
  normalizeBudgetTemplates,
} from '../domain/budgetTemplates';
import { resolveAppLanguage } from '../domain/i18n';
import {
  createDefaultCryptoQuotes,
  createSeedCryptoHoldings,
  getTokenMetaBySymbol,
  normalizeCryptoQuotes,
  normalizeCryptoSymbol,
  simulateLiveCryptoQuotesTick,
} from '../domain/cryptoPortfolio';
import {
  advanceDividendScheduleDate,
  calculateDepreciationSchedule,
  createSeedDividendPayments,
  createSeedDividendSchedules,
  createSeedPhysicalAssets,
} from '../domain/physicalAssetsAndDividends';
import { createSeedDatabase, DEFAULT_SETTINGS } from './seedData';

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export interface CsvExportOptions {
  transactions?: Transaction[];
  fileName?: string;
  download?: boolean;
}

export interface RecurringTemplatesSlice {
  recurringTemplates: RecurringTemplate[];
  addRecurringTemplate: (tpl: Omit<RecurringTemplate, 'id'>) => string;
  updateRecurringTemplate: (tpl: RecurringTemplate) => void;
  deleteRecurringTemplate: (id: string) => void;
  applyRecurringTemplate: (
    templateId: string,
    options?: { date?: string; status?: TransactionStatus; alsoCreateRule?: boolean }
  ) => string | null;
}

export interface BudgetStoreState extends RecurringTemplatesSlice {
  // Core relational budget data (schema v29)
  db: BudgetDatabase;
  // User preferences & theme settings
  settings: AppSettings;
  isLocked: boolean;

  // Convenient top-level mirrors for direct selectors
  budgets: Budget[];
  budgetTemplates: BudgetTemplate[];
  milestones: BudgetMilestone[];
  recurringBills: RecurringBill[];
  transactions: Transaction[];
  tags: Tag[];
  categoryLearningRules: CategoryLearningEntry[];
  savingsGoals: SavingsGoal[];
  clients: Client[];
  invoiceTemplates: InvoiceTemplate[];
  inventoryItems: InventoryItem[];
  recurringInvoiceSchedules: RecurringInvoiceSchedule[];
  employees: Employee[];
  payrollRuns: PayrollRun[];
  cryptoHoldings: CryptoHolding[];
  cryptoQuotes: Record<string, CryptoMarketQuote>;
  physicalAssets: PhysicalAsset[];
  dividendPayments: DividendPayment[];
  dividendSchedules: DividendSchedule[];
  themeMode: ThemeMode;

  // Budget actions
  setActiveBudgetId: (id: string) => void;
  addBudget: (budget: Omit<Budget, 'id' | 'createdAt'>) => string;
  duplicateBudget: (
    sourceId: string,
    year: number,
    month: number,
    name: string,
    includeTransactions: boolean
  ) => string;
  convertBudgetCurrency: (budgetId: string, targetCurrency: string) => void;
  deleteBudget: (budgetId: string) => void;

  // Multi-Period Budget Templates Gallery actions
  saveBudgetTemplateFromCurrent: (params: {
    name: string;
    description: string;
    category: BudgetTemplateCategory;
    captureMode: 'active_only' | 'all_periods';
  }) => BudgetTemplate;
  addBudgetTemplate: (template: Omit<BudgetTemplate, 'id'>) => string;
  deleteBudgetTemplate: (templateId: string) => void;
  applyBudgetTemplateToFutureCycles: (params: {
    templateId: string;
    startYear: number;
    startMonth: number;
    periodsToCreate?: number;
    activateFirst?: boolean;
  }) => { createdBudgetIds: string[]; createdLimitsCount: number; createdMilestonesCount: number };

  // Milestone actions
  addMilestone: (milestone: Omit<BudgetMilestone, 'id'>) => string;
  updateMilestone: (milestone: BudgetMilestone) => void;
  toggleMilestoneCompleted: (id: string) => void;
  deleteMilestone: (id: string) => void;

  // Recurring Bills (Subscriptions & Utilities) actions
  addRecurringBill: (bill: Omit<RecurringBill, 'id' | 'loggedCount'>) => string;
  updateRecurringBill: (bill: RecurringBill) => void;
  toggleRecurringBillActive: (id: string) => void;
  toggleRecurringBillAutoLog: (id: string) => void;
  deleteRecurringBill: (id: string) => void;
  processDueRecurringBills: (
    referenceDate?: string
  ) => { loggedBillIds: string[]; generatedTransactionIds: string[] };
  logRecurringBillNow: (billId: string, dateOverride?: string) => string | null;

  // Transaction, Attachment & CSV export actions
  addTransaction: (tx: Omit<Transaction, 'id'>) => string;
  syncCollaborativeTransaction: (tx: Transaction) => boolean;
  addAttachment: (attachment: Omit<Attachment, 'id' | 'addedAt'>) => string;
  updateTransaction: (tx: Transaction) => void;
  deleteTransaction: (id: string) => void;
  confirmPotentialTransaction: (id: string) => void;
  toggleReconciled: (id: string) => void;
  setTransactionsReconciled: (ids: string[], reconciled: boolean) => void;
  toggleTransactionTag: (transactionId: string, tagId: string) => void;
  exportTransactionsToCsv: (options?: CsvExportOptions) => string;
  exportFullLedgerAuditCsv: (options?: {
    targetCurrency?: string;
    includePotential?: boolean;
    download?: boolean;
  }) => FullLedgerAuditExportResult;

  // Custom Tag actions
  addTag: (name: string, color?: string) => string | null;
  updateTag: (tag: Tag) => void;
  deleteTag: (id: string) => void;

  // AI Expense Categorization learning actions
  learnTransactionCategory: (
    description: string,
    categoryId: string,
    type: TransactionType,
    previousCategoryId?: string
  ) => void;
  deleteCategoryLearningRule: (id: string) => void;
  resetCategoryLearningRules: () => void;

  // Category, budget alert & reminder actions
  addCategory: (cat: Omit<Category, 'id'>) => void;
  upsertCategoryLimit: (
    budgetId: string,
    categoryId: string,
    limitAmount: number,
    alertThresholdPct?: number
  ) => void;
  deleteCategoryLimit: (limitId: string) => void;
  updateBudgetAlertPreferences: (patch: Partial<BudgetAlertPreferences>) => void;
  acknowledgeBudgetAlert: (alertKey: string) => void;
  clearAcknowledgedBudgetAlerts: () => void;
  toggleBillReminderPaid: (id: string) => void;

  // Business & commercial operations actions
  addClient: (client: Omit<Client, 'id'>) => string;
  updateClient: (client: Client) => void;
  deleteClient: (id: string) => void;
  updateCompanyProfile: (patch: Partial<CompanyProfile>) => void;
  addInvoice: (invoice: Omit<Invoice, 'id'>) => string;
  updateInvoice: (invoice: Invoice) => void;
  updateInvoiceStatus: (invoiceId: string, status: InvoiceStatus) => void;
  moveInvoicePipelineStage: (
    invoiceId: string,
    targetStage: InvoicePipelineStage,
    referenceDate?: string
  ) => void;
  addInvoicePayment: (
    invoiceId: string,
    payment: Omit<InvoicePayment, 'id'>,
    options?: {
      syncToLedger?: boolean;
      ledgerAccountId?: string;
      ledgerCategoryId?: string;
    }
  ) => string | null;
  deleteInvoicePayment: (invoiceId: string, paymentId: string) => void;
  duplicateInvoice: (invoiceId: string, issueDateOverride?: string) => string | null;
  recordInvoiceReminder: (invoiceId: string, timestamp?: string) => void;
  deleteInvoice: (invoiceId: string) => void;
  addInvoiceTemplate: (template: Omit<InvoiceTemplate, 'id'>) => string;
  updateInvoiceTemplate: (template: InvoiceTemplate) => void;
  deleteInvoiceTemplate: (id: string) => void;
  addInventoryItem: (item: Omit<InventoryItem, 'id'>) => string;
  updateInventoryItem: (item: InventoryItem) => void;
  deleteInventoryItem: (id: string) => void;
  addRecurringInvoiceSchedule: (
    schedule: Omit<RecurringInvoiceSchedule, 'id' | 'generatedCount'>
  ) => string;
  updateRecurringInvoiceSchedule: (schedule: RecurringInvoiceSchedule) => void;
  toggleRecurringInvoiceScheduleActive: (id: string) => void;
  deleteRecurringInvoiceSchedule: (id: string) => void;
  processDueRecurringInvoices: (
    referenceDate?: string
  ) => { generatedInvoiceIds: string[]; generatedTransactionIds: string[] };
  triggerRecurringInvoiceNow: (
    scheduleId: string,
    issueDateOverride?: string
  ) => { invoiceId: string; transactionId?: string } | null;
  addReceivedInvoice: (inv: Omit<ReceivedInvoice, 'id'>) => string;
  toggleReceivedInvoicePaid: (id: string) => void;
  deleteReceivedInvoice: (id: string) => void;
  saveCalculation: (calc: Omit<SavedCalculation, 'id' | 'createdAt'>) => string;
  deleteSavedCalculation: (id: string) => void;

  // Payroll management & payslip generation actions
  addEmployee: (employee: Omit<Employee, 'id'>) => string;
  updateEmployee: (employee: Employee) => void;
  deleteEmployee: (id: string) => void;
  createPayrollRun: (params: {
    periodMonth: string;
    payDate: string;
    disbursementAccountId: string;
    expenseCategoryId: string;
    adjustments?: Record<string, PayslipLineAdjustment>;
    notes?: string;
  }) => string;
  updatePayrollRunPayslip: (
    runId: string,
    employeeId: string,
    adjustment: PayslipLineAdjustment
  ) => void;
  approvePayrollRun: (runId: string) => void;
  disbursePayrollRun: (runId: string, options?: { syncToLedger?: boolean }) => string | null;
  deletePayrollRun: (runId: string) => void;

  // Savings goals & contributions actions
  addSavingsGoal: (goal: Omit<SavingsGoal, 'id' | 'contributions'>) => string;
  updateSavingsGoal: (goal: SavingsGoal) => void;
  deleteSavingsGoal: (id: string) => void;
  logSavingsContribution: (
    goalId: string,
    contribution: Omit<SavingsContribution, 'id' | 'goalId'>
  ) => string | null;
  deleteSavingsContribution: (goalId: string, contributionId: string) => void;

  // Debt (credit cards & loans) actions
  addCreditCard: (card: Omit<CreditCard, 'id'>) => string;
  updateCreditCard: (card: CreditCard) => void;
  deleteCreditCard: (id: string) => void;
  addLoan: (loan: Omit<Loan, 'id' | 'payments'>) => string;
  updateLoan: (loan: Loan) => void;
  deleteLoan: (id: string) => void;

  // Cryptocurrency portfolio & real-time price sync actions
  addCryptoHolding: (
    holding: Omit<CryptoHolding, 'id' | 'updatedAt'>,
    customPriceUsd?: number
  ) => string;
  updateCryptoHolding: (holding: CryptoHolding, customPriceUsd?: number) => void;
  updateCryptoHoldingAmount: (id: string, nextAmount: number) => void;
  deleteCryptoHolding: (id: string) => void;
  syncCryptoMarketPrices: (options?: {
    simulateTick?: boolean;
  }) => Promise<{
    ok: boolean;
    source: 'live' | 'reference';
    updatedAt: string;
    quotes: Record<string, CryptoMarketQuote>;
  }>;

  // Physical assets & annual depreciation calculator / ledger recording actions
  addPhysicalAsset: (
    asset: Omit<PhysicalAsset, 'id' | 'depreciationRecords'> & {
      depreciationRecords?: DepreciationRecord[];
    },
    options?: { autoRecordCurrentYear?: boolean; fiscalYear?: number; recordedDate?: string }
  ) => string;
  updatePhysicalAsset: (asset: PhysicalAsset) => void;
  deletePhysicalAsset: (id: string) => void;
  recordAnnualDepreciation: (
    assetId: string,
    options?: {
      fiscalYear?: number;
      recordedDate?: string;
      syncToLedger?: boolean;
    }
  ) => {
    recordId: string;
    transactionId?: string;
    amount: number;
    fiscalYear: number;
  } | null;
  recordAllDueAnnualDepreciation: (
    fiscalYear?: number,
    recordedDate?: string
  ) => {
    recordedCount: number;
    totalAmount: number;
    transactionIds: string[];
  };

  // Wealth dividend payments, recurring schedules & yield tracking actions
  logDividendPayment: (
    payment: Omit<DividendPayment, 'id' | 'netAmount' | 'ledgerTransactionId'>,
    options?: { syncToLedger?: boolean }
  ) => { dividendId: string; transactionId?: string };
  deleteDividendPayment: (id: string) => void;
  upsertDividendSchedule: (
    schedule: Omit<DividendSchedule, 'id'> & { id?: string }
  ) => string;
  updateAssetDividendFrequency: (
    symbol: string,
    frequency: Exclude<DividendFrequency, 'special'>,
    amountPerDistribution?: number,
    nextPaymentDate?: string
  ) => string;
  toggleDividendScheduleActive: (id: string) => void;
  deleteDividendSchedule: (id: string) => void;
  executeScheduledDividendPayout: (
    scheduleId: string,
    options?: { syncToLedger?: boolean; paymentDateOverride?: string }
  ) => { dividendId: string; transactionId?: string; nextPaymentDate: string } | null;

  // Theme, language, dashboard layout & user preference actions
  setLanguage: (language: AppLanguage) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setAccentSeed: (accent: AccentSeed) => void;
  setCurrency: (currency: string) => void;
  setConvertDisplayToGlobalCurrency: (enabled: boolean) => void;
  refreshExchangeRates: () => Promise<{
    ok: boolean;
    source: 'live' | 'reference';
    updatedAt: string;
  }>;
  setEdition: (edition: ReleaseEdition) => void;
  setReduceMotion: (reduce: boolean) => void;
  updateDashboardPreferences: (patch: Partial<DashboardPreferences>) => void;
  reorderDashboardWidgets: (sourceId: DashboardWidgetId, targetId: DashboardWidgetId) => void;
  moveDashboardWidget: (id: DashboardWidgetId, delta: -1 | 1) => void;
  resizeDashboardWidget: (
    id: DashboardWidgetId,
    patch: { colSpan?: DashboardWidgetColSpan; height?: DashboardWidgetHeight }
  ) => void;
  toggleDashboardWidget: (id: DashboardWidgetId) => void;
  resetDashboardLayout: () => void;
  updateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  setIsLocked: (locked: boolean) => void;

  // Backup, restore & reset
  exportBackupJson: () => string;
  restoreBackupJson: (rawJson: string) => { ok: boolean; errors: string[] };
  factoryReset: (reseedDemo: boolean) => void;
}

const initialDb = createSeedDatabase();

const safeStorage = createJSONStorage(() => {
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  const memory = new Map<string, string>();
  return {
    getItem: (name: string) => memory.get(name) ?? null,
    setItem: (name: string, value: string) => {
      memory.set(name, value);
    },
    removeItem: (name: string) => {
      memory.delete(name);
    },
  };
});

export function applyThemeToDocument(settings: AppSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const prefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;

  const isDark =
    settings.themeMode === 'dark' ||
    settings.themeMode === 'oled' ||
    (settings.themeMode === 'system' && prefersDark);

  root.classList.toggle('dark', isDark);
  root.classList.toggle('theme-oled', settings.themeMode === 'oled');
  root.classList.toggle('theme-high-contrast', settings.themeMode === 'high-contrast');
  root.classList.toggle('reduce-motion', settings.reduceMotion);
  root.setAttribute('data-accent', settings.accentSeed);
  root.lang = resolveAppLanguage(settings.language);
}

export const createRecurringTemplatesSlice: StateCreator<
  BudgetStoreState,
  [],
  [],
  RecurringTemplatesSlice
> = (set, get) => ({
  recurringTemplates: initialDb.recurringTemplates,

  addRecurringTemplate: (tpl) => {
    const id = uid('qt');
    set((state) => {
      const nextTemplates = [{ ...tpl, id }, ...state.db.recurringTemplates];
      return {
        recurringTemplates: nextTemplates,
        db: {
          ...state.db,
          recurringTemplates: nextTemplates,
        },
      };
    });
    return id;
  },

  updateRecurringTemplate: (tpl) =>
    set((state) => {
      const nextTemplates = state.db.recurringTemplates.map((t) =>
        t.id === tpl.id ? tpl : t
      );
      return {
        recurringTemplates: nextTemplates,
        db: {
          ...state.db,
          recurringTemplates: nextTemplates,
        },
      };
    }),

  deleteRecurringTemplate: (id) =>
    set((state) => {
      const nextTemplates = state.db.recurringTemplates.filter((t) => t.id !== id);
      return {
        recurringTemplates: nextTemplates,
        db: {
          ...state.db,
          recurringTemplates: nextTemplates,
        },
      };
    }),

  applyRecurringTemplate: (templateId, options) => {
    const state = get();
    const tpl = state.db.recurringTemplates.find((t) => t.id === templateId);
    if (!tpl) return null;
    const activeBudget =
      state.db.budgets.find((b) => b.id === state.db.activeBudgetId) ?? state.db.budgets[0];
    if (!activeBudget) return null;

    const txId = uid('tx');
    const date =
      options?.date ??
      `${activeBudget.year}-${String(activeBudget.month).padStart(2, '0')}-20`;
    const status: TransactionStatus = options?.status ?? 'actual';

    let recurringRuleId: string | undefined;
    let nextRecurringRules = state.db.recurringRules;
    if (options?.alsoCreateRule) {
      recurringRuleId = uid('rec');
      nextRecurringRules = [
        ...state.db.recurringRules,
        {
          id: recurringRuleId,
          description: tpl.description,
          type: tpl.type,
          amount: tpl.amount,
          categoryId: tpl.categoryId,
          accountId: tpl.accountId,
          interval: Math.max(1, tpl.interval ?? 1),
          unit: tpl.unit ?? 'month',
          startDate: date,
          active: true,
        },
      ];
    }

    const createdTx: Transaction = {
      id: txId,
      budgetId: activeBudget.id,
      accountId: tpl.accountId,
      categoryId: tpl.categoryId,
      type: tpl.type,
      status,
      description: tpl.description,
      amount: tpl.amount,
      date,
      tagIds: ['tag_recurring'],
      reconciled: false,
      recurringRuleId,
    };

    const nextTransactions = [createdTx, ...state.db.transactions];
    set({
      transactions: nextTransactions,
      db: {
        ...state.db,
        transactions: nextTransactions,
        recurringRules: nextRecurringRules,
      },
    });
    return txId;
  },
});

export const useBudgetStore = create<BudgetStoreState>()(
  persist(
    (set, get, api) => ({
      ...createRecurringTemplatesSlice(set, get, api),
      db: initialDb,
      settings: DEFAULT_SETTINGS,
      isLocked: false,
      budgets: initialDb.budgets,
      budgetTemplates: normalizeBudgetTemplates(initialDb.budgetTemplates),
      milestones: initialDb.milestones,
      recurringBills: initialDb.recurringBills,
      transactions: initialDb.transactions,
      tags: initialDb.tags,
      categoryLearningRules: initialDb.categoryLearningRules,
      savingsGoals: initialDb.savingsGoals,
      clients: initialDb.clients,
      invoiceTemplates: initialDb.invoiceTemplates,
      inventoryItems: initialDb.inventoryItems,
      recurringInvoiceSchedules: initialDb.recurringInvoiceSchedules,
      employees: initialDb.employees,
      payrollRuns: initialDb.payrollRuns,
      cryptoHoldings: initialDb.cryptoHoldings ?? createSeedCryptoHoldings(),
      cryptoQuotes: normalizeCryptoQuotes(initialDb.cryptoQuotes),
      physicalAssets: initialDb.physicalAssets ?? createSeedPhysicalAssets(),
      dividendPayments: initialDb.dividendPayments ?? createSeedDividendPayments(),
      dividendSchedules: initialDb.dividendSchedules ?? createSeedDividendSchedules(),
      themeMode: DEFAULT_SETTINGS.themeMode,

      setActiveBudgetId: (id) =>
        set((state) => ({
          db: { ...state.db, activeBudgetId: id },
        })),

      saveBudgetTemplateFromCurrent: (params) => {
        const state = get();
        const created = extractMultiPeriodBudgetTemplate({
          db: state.db,
          name: params.name,
          description: params.description,
          category: params.category,
          captureMode: params.captureMode,
          idFactory: uid,
        });
        const nextTemplates = [created, ...normalizeBudgetTemplates(state.db.budgetTemplates)];
        set({
          budgetTemplates: nextTemplates,
          db: {
            ...state.db,
            budgetTemplates: nextTemplates,
          },
        });
        return created;
      },

      addBudgetTemplate: (template) => {
        const id = uid('bt');
        const created: BudgetTemplate = {
          ...template,
          id,
          createdAt: template.createdAt ?? new Date().toISOString(),
          isCustom: template.isCustom ?? true,
        };
        set((state) => {
          const nextTemplates = [created, ...normalizeBudgetTemplates(state.db.budgetTemplates)];
          return {
            budgetTemplates: nextTemplates,
            db: {
              ...state.db,
              budgetTemplates: nextTemplates,
            },
          };
        });
        return id;
      },

      deleteBudgetTemplate: (templateId) =>
        set((state) => {
          const nextTemplates = normalizeBudgetTemplates(state.db.budgetTemplates).filter(
            (t) => t.id !== templateId
          );
          return {
            budgetTemplates: nextTemplates,
            db: {
              ...state.db,
              budgetTemplates: nextTemplates,
            },
          };
        }),

      applyBudgetTemplateToFutureCycles: (params) => {
        const state = get();
        const templates = normalizeBudgetTemplates(state.db.budgetTemplates);
        const template = templates.find((t) => t.id === params.templateId);
        if (!template) {
          return { createdBudgetIds: [], createdLimitsCount: 0, createdMilestonesCount: 0 };
        }
        const instantiated = instantiateBudgetTemplateCycles({
          template,
          startYear: params.startYear,
          startMonth: params.startMonth,
          periodsToCreate: params.periodsToCreate,
          currencyOverride: state.settings.currency,
          existingBudgets: state.db.budgets,
          idFactory: uid,
        });

        const nextBudgets = [...state.db.budgets, ...instantiated.newBudgets];
        const nextLimits = [...state.db.categoryLimits, ...instantiated.newCategoryLimits];
        const nextMilestones = [...(state.db.milestones ?? []), ...instantiated.newMilestones];
        const nextActiveId =
          params.activateFirst !== false && instantiated.firstBudgetId
            ? instantiated.firstBudgetId
            : state.db.activeBudgetId;

        set({
          budgets: nextBudgets,
          milestones: nextMilestones,
          db: {
            ...state.db,
            activeBudgetId: nextActiveId,
            budgets: nextBudgets,
            categoryLimits: nextLimits,
            milestones: nextMilestones,
          },
        });

        return {
          createdBudgetIds: instantiated.newBudgets.map((b) => b.id),
          createdLimitsCount: instantiated.newCategoryLimits.length,
          createdMilestonesCount: instantiated.newMilestones.length,
        };
      },

      addBudget: (budget) => {
        const id = uid('budget');
        const created: Budget = { ...budget, id, createdAt: new Date().toISOString() };
        set((state) => {
          const nextBudgets = [...state.db.budgets, created];
          return {
            budgets: nextBudgets,
            db: { ...state.db, activeBudgetId: id, budgets: nextBudgets },
          };
        });
        return id;
      },

      duplicateBudget: (sourceId, year, month, name, includeTransactions) => {
        const id = uid('budget');
        set((state) => {
          const src = state.db.budgets.find((b) => b.id === sourceId);
          if (!src) return state;
          const newBudget: Budget = {
            ...src,
            id,
            year,
            month,
            name,
            createdAt: new Date().toISOString(),
          };
          const newLimits = state.db.categoryLimits
            .filter((l) => l.budgetId === sourceId)
            .map((l) => ({ ...l, id: uid('cl'), budgetId: id }));
          const newTxs: Transaction[] = includeTransactions
            ? state.db.transactions
                .filter((t) => t.budgetId === sourceId)
                .map((t) => {
                  const day = t.date.slice(8, 10) || '01';
                  const maxDay = new Date(year, month, 0).getDate();
                  const clamped = String(Math.min(Number(day), maxDay)).padStart(2, '0');
                  return {
                    ...t,
                    id: uid('tx'),
                    budgetId: id,
                    date: `${year}-${String(month).padStart(2, '0')}-${clamped}`,
                    status: 'potential',
                    reconciled: false,
                  };
                })
            : [];

          const nextBudgets = [...state.db.budgets, newBudget];
          const nextTransactions = [...state.db.transactions, ...newTxs];
          return {
            budgets: nextBudgets,
            transactions: nextTransactions,
            db: {
              ...state.db,
              activeBudgetId: id,
              budgets: nextBudgets,
              categoryLimits: [...state.db.categoryLimits, ...newLimits],
              transactions: nextTransactions,
            },
          };
        });
        return id;
      },

      convertBudgetCurrency: (budgetId, targetCurrency) =>
        set((state) => {
          const target = state.db.budgets.find((b) => b.id === budgetId);
          if (!target || target.currency === targetCurrency) return state;
          const from = target.currency;
          const nextBudgets = state.db.budgets.map((b) =>
            b.id === budgetId
              ? {
                  ...b,
                  currency: targetCurrency,
                  plannedIncome: convertCurrency(b.plannedIncome, from, targetCurrency),
                  plannedExpense: convertCurrency(b.plannedExpense, from, targetCurrency),
                }
              : b
          );
          const nextTransactions = state.db.transactions.map((t) =>
            t.budgetId === budgetId
              ? {
                  ...t,
                  amount: convertCurrency(t.amount, from, targetCurrency),
                  splits: t.splits?.map((sp) => ({
                    ...sp,
                    amount: convertCurrency(sp.amount, from, targetCurrency),
                  })),
                }
              : t
          );
          const nextLimits = state.db.categoryLimits.map((l) =>
            l.budgetId === budgetId
              ? { ...l, limitAmount: convertCurrency(l.limitAmount, from, targetCurrency) }
              : l
          );
          return {
            budgets: nextBudgets,
            transactions: nextTransactions,
            db: {
              ...state.db,
              budgets: nextBudgets,
              transactions: nextTransactions,
              categoryLimits: nextLimits,
            },
          };
        }),

      deleteBudget: (budgetId) =>
        set((state) => {
          const remaining = state.db.budgets.filter((b) => b.id !== budgetId);
          if (remaining.length === 0) return state;
          const nextTransactions = state.db.transactions.filter((t) => t.budgetId !== budgetId);
          const nextMilestones = (state.db.milestones ?? []).filter((m) => m.budgetId !== budgetId);
          const nextActiveId =
            state.db.activeBudgetId === budgetId
              ? remaining[remaining.length - 1].id
              : state.db.activeBudgetId;
          return {
            budgets: remaining,
            milestones: nextMilestones,
            transactions: nextTransactions,
            db: {
              ...state.db,
              activeBudgetId: nextActiveId,
              budgets: remaining,
              milestones: nextMilestones,
              transactions: nextTransactions,
              categoryLimits: state.db.categoryLimits.filter((l) => l.budgetId !== budgetId),
            },
          };
        }),

      addMilestone: (milestone) => {
        const id = uid('ms');
        const created: BudgetMilestone = {
          ...milestone,
          id,
          title: milestone.title.trim(),
          notes: milestone.notes?.trim() || undefined,
        };
        set((state) => {
          const nextMilestones = [...(state.db.milestones ?? []), created];
          return {
            milestones: nextMilestones,
            db: { ...state.db, milestones: nextMilestones },
          };
        });
        return id;
      },

      updateMilestone: (milestone) =>
        set((state) => {
          const nextMilestones = (state.db.milestones ?? []).map((m) =>
            m.id === milestone.id
              ? {
                  ...milestone,
                  title: milestone.title.trim(),
                  notes: milestone.notes?.trim() || undefined,
                }
              : m
          );
          return {
            milestones: nextMilestones,
            db: { ...state.db, milestones: nextMilestones },
          };
        }),

      toggleMilestoneCompleted: (id) =>
        set((state) => {
          const today = new Date().toISOString().slice(0, 10);
          const nextMilestones = (state.db.milestones ?? []).map((m) => {
            if (m.id !== id) return m;
            const nextCompleted = !m.completed;
            return {
              ...m,
              completed: nextCompleted,
              completedAt: nextCompleted ? today : undefined,
            };
          });
          return {
            milestones: nextMilestones,
            db: { ...state.db, milestones: nextMilestones },
          };
        }),

      deleteMilestone: (id) =>
        set((state) => {
          const nextMilestones = (state.db.milestones ?? []).filter((m) => m.id !== id);
          return {
            milestones: nextMilestones,
            db: { ...state.db, milestones: nextMilestones },
          };
        }),

      addRecurringBill: (bill) => {
        const id = uid('rb');
        const created: RecurringBill = {
          ...bill,
          id,
          name: bill.name.trim(),
          vendor: bill.vendor.trim(),
          amount: Math.max(0, Math.round((Number(bill.amount) || 0) * 100) / 100),
          billingDay: Math.max(1, Math.min(31, Math.round(Number(bill.billingDay) || 1))),
          loggedCount: 0,
          notes: bill.notes?.trim() || undefined,
        };
        set((state) => {
          const nextBills = [created, ...(state.db.recurringBills ?? [])];
          return {
            recurringBills: nextBills,
            db: { ...state.db, recurringBills: nextBills },
          };
        });
        return id;
      },

      updateRecurringBill: (bill) =>
        set((state) => {
          const nextBills = (state.db.recurringBills ?? []).map((b) =>
            b.id === bill.id
              ? {
                  ...bill,
                  name: bill.name.trim(),
                  vendor: bill.vendor.trim(),
                  amount: Math.max(0, Math.round((Number(bill.amount) || 0) * 100) / 100),
                  billingDay: Math.max(1, Math.min(31, Math.round(Number(bill.billingDay) || 1))),
                  notes: bill.notes?.trim() || undefined,
                }
              : b
          );
          return {
            recurringBills: nextBills,
            db: { ...state.db, recurringBills: nextBills },
          };
        }),

      toggleRecurringBillActive: (id) =>
        set((state) => {
          const nextBills = (state.db.recurringBills ?? []).map((b) =>
            b.id === id ? { ...b, active: !b.active } : b
          );
          return {
            recurringBills: nextBills,
            db: { ...state.db, recurringBills: nextBills },
          };
        }),

      toggleRecurringBillAutoLog: (id) =>
        set((state) => {
          const nextBills = (state.db.recurringBills ?? []).map((b) =>
            b.id === id ? { ...b, autoLogToLedger: !b.autoLogToLedger } : b
          );
          return {
            recurringBills: nextBills,
            db: { ...state.db, recurringBills: nextBills },
          };
        }),

      deleteRecurringBill: (id) =>
        set((state) => {
          const nextBills = (state.db.recurringBills ?? []).filter((b) => b.id !== id);
          return {
            recurringBills: nextBills,
            db: { ...state.db, recurringBills: nextBills },
          };
        }),

      processDueRecurringBills: (referenceDate) => {
        const state = get();
        const refDate = referenceDate ?? new Date().toISOString().slice(0, 10);
        const result = evaluateDueRecurringBills({
          bills: state.db.recurringBills ?? [],
          existingTransactions: state.db.transactions,
          budgets: state.db.budgets,
          activeBudgetId: state.db.activeBudgetId,
          referenceDate: refDate,
          idFactory: uid,
        });

        if (result.newTransactions.length === 0) {
          return { loggedBillIds: [], generatedTransactionIds: [] };
        }

        const nextTransactions = [...result.newTransactions, ...state.db.transactions];
        set({
          transactions: nextTransactions,
          recurringBills: result.updatedBills,
          db: {
            ...state.db,
            transactions: nextTransactions,
            recurringBills: result.updatedBills,
          },
        });

        return {
          loggedBillIds: result.loggedBillIds,
          generatedTransactionIds: result.newTransactions.map((t) => t.id),
        };
      },

      logRecurringBillNow: (billId, dateOverride) => {
        const state = get();
        const bill = (state.db.recurringBills ?? []).find((b) => b.id === billId);
        if (!bill || bill.amount <= 0) return null;

        const logDate = dateOverride ?? bill.nextDueDate;
        const alreadyExists = state.db.transactions.some(
          (tx) => tx.recurringBillId === bill.id && tx.date === logDate
        );
        if (alreadyExists) {
          return null;
        }

        const txId = uid('tx');
        const targetBudgetId = resolveBudgetIdForDate(
          state.db.budgets,
          state.db.activeBudgetId,
          logDate
        );

        const createdTx: Transaction = {
          id: txId,
          budgetId: targetBudgetId,
          accountId: bill.accountId || 'acc_checking',
          categoryId: bill.categoryId || 'cat_utilities',
          type: 'expense',
          status: 'actual',
          description: `${bill.vendor} -- ${bill.name}`,
          amount: Math.round(bill.amount * 100) / 100,
          date: logDate,
          notes: [`Logged from Recurring Bills tracker`, bill.notes ?? '']
            .filter(Boolean)
            .join(' · '),
          tagIds: ['tag_recurring', ...(bill.kind === 'utility' || bill.kind === 'housing' ? ['tag_essential'] : [])],
          reconciled: false,
          recurringBillId: bill.id,
        };

        const nextDueDate = advanceRecurringBillDueDate(
          logDate,
          bill.frequency,
          bill.billingDay
        );
        const nextBills = (state.db.recurringBills ?? []).map((b) =>
          b.id === billId
            ? {
                ...b,
                nextDueDate,
                lastLoggedDate: logDate,
                lastLoggedTransactionId: txId,
                loggedCount: (b.loggedCount ?? 0) + 1,
              }
            : b
        );
        const nextTransactions = [createdTx, ...state.db.transactions];

        set({
          transactions: nextTransactions,
          recurringBills: nextBills,
          db: {
            ...state.db,
            transactions: nextTransactions,
            recurringBills: nextBills,
          },
        });
        return txId;
      },

      addTransaction: (tx) => {
        const id = uid('tx');
        set((state) => {
          const nextTransactions = [{ ...tx, id }, ...state.db.transactions];
          const nextRules = recordManualCategorization(
            state.db.categoryLearningRules ?? [],
            {
              vendor: tx.vendor,
              description: tx.description,
              categoryId: tx.categoryId,
              type: tx.type,
              idFactory: uid,
            }
          );
          return {
            transactions: nextTransactions,
            categoryLearningRules: nextRules,
            db: {
              ...state.db,
              transactions: nextTransactions,
              categoryLearningRules: nextRules,
            },
          };
        });
        return id;
      },

      syncCollaborativeTransaction: (tx) => {
        const existing = get().db.transactions.some((item) => item.id === tx.id);
        if (existing) return false;
        set((state) => {
          if (state.db.transactions.some((item) => item.id === tx.id)) {
            return state;
          }
          const nextTransactions = [tx, ...state.db.transactions];
          const nextRules = recordManualCategorization(
            state.db.categoryLearningRules ?? [],
            {
              vendor: tx.vendor,
              description: tx.description,
              categoryId: tx.categoryId,
              type: tx.type,
              idFactory: uid,
            }
          );
          return {
            transactions: nextTransactions,
            categoryLearningRules: nextRules,
            db: {
              ...state.db,
              transactions: nextTransactions,
              categoryLearningRules: nextRules,
            },
          };
        });
        return true;
      },

      addAttachment: (attachment) => {
        const id = uid('att');
        const safeDataUrl =
          typeof attachment.dataUrl === 'string' &&
          /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(attachment.dataUrl)
            ? attachment.dataUrl
            : undefined;
        const created: Attachment = {
          id,
          transactionId: attachment.transactionId,
          fileName: sanitizeFileName(attachment.fileName, 'receipt.jpg'),
          mimeType: attachment.mimeType || 'image/jpeg',
          sizeBytes: Math.max(0, Math.round(Number(attachment.sizeBytes) || 0)),
          dataUrl: safeDataUrl,
          addedAt: new Date().toISOString(),
        };
        set((state) => ({
          db: {
            ...state.db,
            attachments: [created, ...(state.db.attachments ?? [])],
          },
        }));
        return id;
      },

      updateTransaction: (tx) =>
        set((state) => {
          const prevTx = state.db.transactions.find((t) => t.id === tx.id);
          const nextTransactions = state.db.transactions.map((t) => (t.id === tx.id ? tx : t));
          const nextRules = recordManualCategorization(
            state.db.categoryLearningRules ?? [],
            {
              vendor: tx.vendor,
              description: tx.description,
              categoryId: tx.categoryId,
              type: tx.type,
              previousCategoryId: prevTx?.categoryId,
              idFactory: uid,
            }
          );
          return {
            transactions: nextTransactions,
            categoryLearningRules: nextRules,
            db: {
              ...state.db,
              transactions: nextTransactions,
              categoryLearningRules: nextRules,
            },
          };
        }),

      deleteTransaction: (id) =>
        set((state) => {
          const nextTransactions = state.db.transactions.filter((t) => t.id !== id);
          return {
            transactions: nextTransactions,
            db: {
              ...state.db,
              transactions: nextTransactions,
              attachments: state.db.attachments.filter((a) => a.transactionId !== id),
            },
          };
        }),

      confirmPotentialTransaction: (id) =>
        set((state) => {
          const nextTransactions = state.db.transactions.map((t) =>
            t.id === id ? { ...t, status: 'actual' as const } : t
          );
          return {
            transactions: nextTransactions,
            db: { ...state.db, transactions: nextTransactions },
          };
        }),

      toggleReconciled: (id) =>
        set((state) => {
          const nextTransactions = state.db.transactions.map((t) =>
            t.id === id ? { ...t, reconciled: !t.reconciled } : t
          );
          return {
            transactions: nextTransactions,
            db: { ...state.db, transactions: nextTransactions },
          };
        }),

      setTransactionsReconciled: (ids, reconciled) =>
        set((state) => {
          const idSet = new Set(ids);
          const nextTransactions = state.db.transactions.map((t) =>
            idSet.has(t.id) ? { ...t, reconciled } : t
          );
          return {
            transactions: nextTransactions,
            db: { ...state.db, transactions: nextTransactions },
          };
        }),

      toggleTransactionTag: (transactionId, tagId) =>
        set((state) => {
          const nextTransactions = state.db.transactions.map((t) => {
            if (t.id !== transactionId) return t;
            const exists = t.tagIds.includes(tagId);
            const nextTagIds = exists
              ? t.tagIds.filter((id) => id !== tagId)
              : [...t.tagIds, tagId];
            return { ...t, tagIds: nextTagIds };
          });
          return {
            transactions: nextTransactions,
            db: { ...state.db, transactions: nextTransactions },
          };
        }),

      addTag: (rawName, color) => {
        const name = normalizeTagName(rawName);
        if (!name) return null;
        const state = get();
        const existing = state.db.tags.find(
          (t) => t.name.toLowerCase() === name.toLowerCase()
        );
        if (existing) return existing.id;

        const id = uid('tag');
        const chosenColor =
          color || TAG_COLOR_SWATCHES[state.db.tags.length % TAG_COLOR_SWATCHES.length];
        const nextTags = [...state.db.tags, { id, name, color: chosenColor }];
        set({
          tags: nextTags,
          db: { ...state.db, tags: nextTags },
        });
        return id;
      },

      updateTag: (tag) =>
        set((state) => {
          const name = normalizeTagName(tag.name);
          if (!name) return state;
          const nextTags = state.db.tags.map((t) =>
            t.id === tag.id ? { ...t, name, color: tag.color ?? t.color } : t
          );
          return {
            tags: nextTags,
            db: { ...state.db, tags: nextTags },
          };
        }),

      deleteTag: (id) =>
        set((state) => {
          const nextTags = state.db.tags.filter((t) => t.id !== id);
          const nextTransactions = state.db.transactions.map((tx) =>
            tx.tagIds.includes(id)
              ? { ...tx, tagIds: tx.tagIds.filter((tid) => tid !== id) }
              : tx
          );
          return {
            tags: nextTags,
            transactions: nextTransactions,
            db: {
              ...state.db,
              tags: nextTags,
              transactions: nextTransactions,
            },
          };
        }),

      learnTransactionCategory: (description, categoryId, type, previousCategoryId) =>
        set((state) => {
          const nextRules = recordManualCategorization(
            state.db.categoryLearningRules ?? [],
            {
              description,
              categoryId,
              type,
              previousCategoryId,
              idFactory: uid,
            }
          );
          return {
            categoryLearningRules: nextRules,
            db: { ...state.db, categoryLearningRules: nextRules },
          };
        }),

      deleteCategoryLearningRule: (id) =>
        set((state) => {
          const nextRules = (state.db.categoryLearningRules ?? []).filter((r) => r.id !== id);
          return {
            categoryLearningRules: nextRules,
            db: { ...state.db, categoryLearningRules: nextRules },
          };
        }),

      resetCategoryLearningRules: () =>
        set((state) => {
          const nextRules = createSeedCategoryLearningRules();
          return {
            categoryLearningRules: nextRules,
            db: { ...state.db, categoryLearningRules: nextRules },
          };
        }),

      exportTransactionsToCsv: (options) => {
        const state = get();
        const rowsSource = options?.transactions ?? state.transactions;
        const catMap = new Map(state.db.categories.map((c) => [c.id, c.name]));
        const accMap = new Map(state.db.accounts.map((a) => [a.id, a.name]));
        const tagMap = new Map(state.db.tags.map((t) => [t.id, t.name]));

        const headers = [
          'Date',
          'Description',
          'Type',
          'Status',
          'Category',
          'Account',
          'Amount',
          'Reconciled',
          'Tags',
          'Notes',
        ];

        const rows = rowsSource.map((tx) => [
          tx.date,
          tx.description,
          tx.type,
          tx.status,
          catMap.get(tx.categoryId) ?? 'Uncategorized',
          accMap.get(tx.accountId) ?? 'Primary',
          tx.type === 'expense' ? -tx.amount : tx.amount,
          tx.reconciled ? 'Yes' : 'No',
          tx.tagIds.map((id) => tagMap.get(id)).filter(Boolean).join('; '),
          tx.notes ?? '',
        ]);

        const csv = buildSafeCsv(headers, rows);
        const shouldDownload = options?.download !== false;
        if (shouldDownload && typeof document !== 'undefined' && typeof URL !== 'undefined') {
          const safeName = sanitizeFileName(
            options?.fileName ?? `ledger_transactions_${new Date().toISOString().slice(0, 10)}.csv`,
            'ledger_transactions.csv'
          );
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = safeName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }
        return csv;
      },

      exportFullLedgerAuditCsv: (options) => {
        const state = get();
        const result = buildFullLedgerAuditCsv({
          db: state.db,
          targetCurrency: options?.targetCurrency ?? state.settings.currency,
          includePotential: options?.includePotential ?? true,
          fxRatesToUsd: state.settings.fxRatesToUsd,
        });
        const shouldDownload = options?.download !== false;
        if (shouldDownload && typeof document !== 'undefined' && typeof URL !== 'undefined') {
          const blob = new Blob([result.csv], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = result.fileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }
        return result;
      },

      addCategory: (cat) =>
        set((state) => ({
          db: {
            ...state.db,
            categories: [...state.db.categories, { ...cat, id: uid('cat') }],
          },
        })),

      upsertCategoryLimit: (budgetId, categoryId, limitAmount, alertThresholdPct) =>
        set((state) => {
          const safeLimit = Math.max(0, Math.round((Number(limitAmount) || 0) * 100) / 100);
          const normalizedThreshold =
            typeof alertThresholdPct === 'number' && Number.isFinite(alertThresholdPct)
              ? Math.max(1, Math.min(100, Math.round(alertThresholdPct)))
              : undefined;
          const existing = state.db.categoryLimits.find(
            (l) => l.budgetId === budgetId && l.categoryId === categoryId
          );
          const nextLimits = existing
            ? state.db.categoryLimits.map((l) =>
                l.id === existing.id
                  ? {
                      ...l,
                      limitAmount: safeLimit,
                      alertThresholdPct: normalizedThreshold ?? l.alertThresholdPct,
                    }
                  : l
              )
            : [
                ...state.db.categoryLimits,
                {
                  id: uid('cl'),
                  budgetId,
                  categoryId,
                  limitAmount: safeLimit,
                  alertThresholdPct: normalizedThreshold,
                },
              ];
          return { db: { ...state.db, categoryLimits: nextLimits } };
        }),

      deleteCategoryLimit: (limitId) =>
        set((state) => ({
          db: {
            ...state.db,
            categoryLimits: state.db.categoryLimits.filter((l) => l.id !== limitId),
          },
        })),

      updateBudgetAlertPreferences: (patch) =>
        set((state) => {
          const current = normalizeBudgetAlertPreferences(state.settings.budgetAlerts);
          const nextPrefs = normalizeBudgetAlertPreferences({
            ...current,
            ...patch,
          });
          return {
            settings: {
              ...state.settings,
              budgetAlerts: nextPrefs,
            },
          };
        }),

      acknowledgeBudgetAlert: (alertKey) =>
        set((state) => {
          const current = normalizeBudgetAlertPreferences(state.settings.budgetAlerts);
          if (current.acknowledgedAlertKeys.includes(alertKey)) return state;
          return {
            settings: {
              ...state.settings,
              budgetAlerts: {
                ...current,
                acknowledgedAlertKeys: [...current.acknowledgedAlertKeys, alertKey],
              },
            },
          };
        }),

      clearAcknowledgedBudgetAlerts: () =>
        set((state) => {
          const current = normalizeBudgetAlertPreferences(state.settings.budgetAlerts);
          return {
            settings: {
              ...state.settings,
              budgetAlerts: {
                ...current,
                acknowledgedAlertKeys: [],
              },
            },
          };
        }),

      toggleBillReminderPaid: (id) =>
        set((state) => ({
          db: {
            ...state.db,
            billReminders: state.db.billReminders.map((r) =>
              r.id === id ? { ...r, paid: !r.paid } : r
            ),
          },
        })),

      addClient: (client) => {
        const id = uid('cli');
        set((state) => {
          const nextClients = [...state.db.clients, { ...client, id }];
          return {
            clients: nextClients,
            db: { ...state.db, clients: nextClients },
          };
        });
        return id;
      },

      updateClient: (client) =>
        set((state) => {
          const nextClients = state.db.clients.map((c) => (c.id === client.id ? client : c));
          return {
            clients: nextClients,
            db: { ...state.db, clients: nextClients },
          };
        }),

      deleteClient: (id) =>
        set((state) => {
          const nextClients = state.db.clients.filter((c) => c.id !== id);
          return {
            clients: nextClients,
            db: { ...state.db, clients: nextClients },
          };
        }),

      updateCompanyProfile: (patch) =>
        set((state) => ({
          db: {
            ...state.db,
            companyProfile: { ...state.db.companyProfile, ...patch },
          },
        })),

      addInvoice: (invoice) => {
        const id = uid('inv_out');
        set((state) => ({
          db: { ...state.db, invoices: [{ ...invoice, id }, ...state.db.invoices] },
        }));
        return id;
      },

      updateInvoice: (invoice) =>
        set((state) => ({
          db: {
            ...state.db,
            invoices: state.db.invoices.map((inv) => (inv.id === invoice.id ? invoice : inv)),
          },
        })),

      updateInvoiceStatus: (invoiceId, status) =>
        set((state) => ({
          db: {
            ...state.db,
            invoices: state.db.invoices.map((inv) =>
              inv.id === invoiceId
                ? {
                    ...inv,
                    status,
                    viewedAt:
                      status === 'viewed' ? inv.viewedAt ?? '2026-11-23' : inv.viewedAt,
                  }
                : inv
            ),
          },
        })),

      moveInvoicePipelineStage: (invoiceId, targetStage, referenceDate) =>
        set((state) => ({
          db: {
            ...state.db,
            invoices: state.db.invoices.map((inv) =>
              inv.id === invoiceId
                ? applyKanbanStageTransition(
                    inv,
                    targetStage,
                    referenceDate ?? '2026-11-23',
                    () => uid('ip')
                  )
                : inv
            ),
          },
        })),

      addInvoicePayment: (invoiceId, payment, options) => {
        const state = get();
        const targetInv = state.db.invoices.find((inv) => inv.id === invoiceId);
        if (!targetInv) return null;
        const amt = Math.round(Math.max(0, payment.amount) * 100) / 100;
        if (!Number.isFinite(amt) || amt <= 0) return null;

        const paymentId = uid('ip');
        let ledgerTxId: string | undefined = payment.ledgerTransactionId;
        let nextTransactions = state.db.transactions;

        if (options?.syncToLedger) {
          ledgerTxId = uid('tx');
          const clientName =
            state.db.clients.find((c) => c.id === targetInv.clientId)?.name ?? 'Client';
          const targetBudgetId = resolveBudgetIdForDate(
            state.db.budgets,
            state.db.activeBudgetId,
            payment.date
          );
          const accountId =
            options.ledgerAccountId ||
            payment.accountId ||
            state.db.accounts.find((a) => a.type === 'business')?.id ||
            state.db.accounts[0]?.id ||
            'acc_business';
          const categoryId =
            options.ledgerCategoryId ||
            state.db.categories.find((c) => c.type === 'income')?.id ||
            'cat_retainer';

          const createdTx: Transaction = {
            id: ledgerTxId,
            budgetId: targetBudgetId,
            accountId,
            categoryId,
            type: 'income',
            status: 'actual',
            description: `Payment Received: ${clientName} (${targetInv.invoiceNumber})`,
            amount: amt,
            date: payment.date,
            notes: [
              `Method: ${payment.method}`,
              payment.reference ? `Ref: ${payment.reference}` : '',
              payment.notes ?? '',
            ]
              .filter(Boolean)
              .join(' · '),
            tagIds: ['tag_client'],
            reconciled: false,
          };
          nextTransactions = [createdTx, ...state.db.transactions];
        }

        const createdPayment: InvoicePayment = {
          ...payment,
          id: paymentId,
          amount: amt,
          ledgerTransactionId: ledgerTxId,
        };

        const nextInvoices = state.db.invoices.map((inv) => {
          if (inv.id !== invoiceId) return inv;
          const updatedPayments = [...inv.payments, createdPayment];
          const draftInv: Invoice = { ...inv, payments: updatedPayments };
          const totals = calculateInvoiceTotals(draftInv);
          const nextStatus: InvoiceStatus =
            totals.balanceDue <= 0.01
              ? 'paid'
              : totals.paidAmount > 0
              ? 'partially_paid'
              : inv.status;
          return { ...draftInv, status: nextStatus };
        });

        set({
          transactions: nextTransactions,
          db: {
            ...state.db,
            invoices: nextInvoices,
            transactions: nextTransactions,
          },
        });
        return paymentId;
      },

      deleteInvoicePayment: (invoiceId, paymentId) =>
        set((state) => {
          let removedLedgerTxId: string | undefined;
          const nextInvoices = state.db.invoices.map((inv) => {
            if (inv.id !== invoiceId) return inv;
            const targetPay = inv.payments.find((p) => p.id === paymentId);
            if (targetPay?.ledgerTransactionId) {
              removedLedgerTxId = targetPay.ledgerTransactionId;
            }
            const updatedPayments = inv.payments.filter((p) => p.id !== paymentId);
            const draftInv: Invoice = { ...inv, payments: updatedPayments };
            const totals = calculateInvoiceTotals(draftInv);
            const nextStatus: InvoiceStatus =
              totals.balanceDue <= 0.01
                ? 'paid'
                : totals.paidAmount > 0
                ? 'partially_paid'
                : inv.status === 'paid' || inv.status === 'partially_paid'
                ? 'sent'
                : inv.status;
            return { ...draftInv, status: nextStatus };
          });

          const nextTransactions = removedLedgerTxId
            ? state.db.transactions.filter((t) => t.id !== removedLedgerTxId)
            : state.db.transactions;

          return {
            transactions: nextTransactions,
            db: {
              ...state.db,
              invoices: nextInvoices,
              transactions: nextTransactions,
            },
          };
        }),

      duplicateInvoice: (invoiceId, issueDateOverride) => {
        const state = get();
        const src = state.db.invoices.find((i) => i.id === invoiceId);
        if (!src) return null;
        const newId = uid('inv_out');
        const issueDate = issueDateOverride ?? '2026-11-22';
        const dueDate = addDaysToIsoDate(issueDate, 20);
        const newNumber = `${state.db.companyProfile.invoicePrefix}-${String(
          state.db.invoices.length + 41
        ).padStart(3, '0')}`;
        const cloned: Invoice = {
          ...src,
          id: newId,
          invoiceNumber: newNumber,
          issueDate,
          dueDate,
          payments: [],
          status: 'sent',
          items: src.items.map((it, idx) => ({
            ...it,
            id: `${newId}_item_${idx + 1}`,
          })),
          lastReminderSentAt: undefined,
          recurringScheduleId: undefined,
          ledgerTransactionId: undefined,
        };
        set({
          db: {
            ...state.db,
            invoices: [cloned, ...state.db.invoices],
          },
        });
        return newId;
      },

      recordInvoiceReminder: (invoiceId, timestamp) =>
        set((state) => ({
          db: {
            ...state.db,
            invoices: state.db.invoices.map((inv) => {
              if (inv.id !== invoiceId) return inv;
              const priorCount = inv.reminderCount ?? (inv.lastReminderSentAt ? 1 : 0);
              return {
                ...inv,
                lastReminderSentAt: timestamp ?? '2026-11-23',
                reminderCount: priorCount + 1,
              };
            }),
          },
        })),

      deleteInvoice: (invoiceId) =>
        set((state) => ({
          db: {
            ...state.db,
            invoices: state.db.invoices.filter((inv) => inv.id !== invoiceId),
          },
        })),

      addInvoiceTemplate: (template) => {
        const id = uid('inv_tpl');
        set((state) => {
          const nextTemplates = [...(state.db.invoiceTemplates ?? []), { ...template, id }];
          return {
            invoiceTemplates: nextTemplates,
            db: { ...state.db, invoiceTemplates: nextTemplates },
          };
        });
        return id;
      },

      updateInvoiceTemplate: (template) =>
        set((state) => {
          const nextTemplates = (state.db.invoiceTemplates ?? []).map((t) =>
            t.id === template.id ? template : t
          );
          return {
            invoiceTemplates: nextTemplates,
            db: { ...state.db, invoiceTemplates: nextTemplates },
          };
        }),

      deleteInvoiceTemplate: (id) =>
        set((state) => {
          const current = state.db.invoiceTemplates ?? [];
          if (current.length <= 1) return state;
          const nextTemplates = current.filter((t) => t.id !== id);
          return {
            invoiceTemplates: nextTemplates,
            db: { ...state.db, invoiceTemplates: nextTemplates },
          };
        }),

      addInventoryItem: (item) => {
        const id = uid('inv_item');
        const created: InventoryItem = {
          ...item,
          id,
          name: item.name.trim(),
          description: item.description.trim(),
          sku: item.sku?.trim() || undefined,
          category: item.category?.trim() || undefined,
          unit: item.unit.trim() || 'unit',
          unitPrice: Math.max(0, Math.round((Number(item.unitPrice) || 0) * 100) / 100),
          defaultTaxRate:
            item.defaultTaxRate !== undefined && Number.isFinite(item.defaultTaxRate)
              ? Math.max(0, Math.min(100, Math.round(item.defaultTaxRate * 100) / 100))
              : undefined,
          active: item.active !== false,
        };
        set((state) => {
          const nextItems = [created, ...(state.db.inventoryItems ?? [])];
          return {
            inventoryItems: nextItems,
            db: { ...state.db, inventoryItems: nextItems },
          };
        });
        return id;
      },

      updateInventoryItem: (item) =>
        set((state) => {
          const nextItems = (state.db.inventoryItems ?? []).map((it) =>
            it.id === item.id
              ? {
                  ...item,
                  name: item.name.trim(),
                  description: item.description.trim(),
                  sku: item.sku?.trim() || undefined,
                  category: item.category?.trim() || undefined,
                  unit: item.unit.trim() || 'unit',
                  unitPrice: Math.max(0, Math.round((Number(item.unitPrice) || 0) * 100) / 100),
                }
              : it
          );
          return {
            inventoryItems: nextItems,
            db: { ...state.db, inventoryItems: nextItems },
          };
        }),

      deleteInventoryItem: (id) =>
        set((state) => {
          const nextItems = (state.db.inventoryItems ?? []).filter((it) => it.id !== id);
          return {
            inventoryItems: nextItems,
            db: { ...state.db, inventoryItems: nextItems },
          };
        }),

      addRecurringInvoiceSchedule: (schedule) => {
        const id = uid('ris');
        const created: RecurringInvoiceSchedule = {
          ...schedule,
          id,
          generatedCount: 0,
        };
        set((state) => {
          const nextSchedules = [created, ...(state.db.recurringInvoiceSchedules ?? [])];
          return {
            recurringInvoiceSchedules: nextSchedules,
            db: { ...state.db, recurringInvoiceSchedules: nextSchedules },
          };
        });
        return id;
      },

      updateRecurringInvoiceSchedule: (schedule) =>
        set((state) => {
          const nextSchedules = (state.db.recurringInvoiceSchedules ?? []).map((s) =>
            s.id === schedule.id ? schedule : s
          );
          return {
            recurringInvoiceSchedules: nextSchedules,
            db: { ...state.db, recurringInvoiceSchedules: nextSchedules },
          };
        }),

      toggleRecurringInvoiceScheduleActive: (id) =>
        set((state) => {
          const nextSchedules = (state.db.recurringInvoiceSchedules ?? []).map((s) =>
            s.id === id ? { ...s, active: !s.active } : s
          );
          return {
            recurringInvoiceSchedules: nextSchedules,
            db: { ...state.db, recurringInvoiceSchedules: nextSchedules },
          };
        }),

      deleteRecurringInvoiceSchedule: (id) =>
        set((state) => {
          const nextSchedules = (state.db.recurringInvoiceSchedules ?? []).filter(
            (s) => s.id !== id
          );
          return {
            recurringInvoiceSchedules: nextSchedules,
            db: { ...state.db, recurringInvoiceSchedules: nextSchedules },
          };
        }),

      processDueRecurringInvoices: (referenceDate) => {
        const state = get();
        const refDate = referenceDate ?? new Date().toISOString().slice(0, 10);
        const result = evaluateDueRecurringInvoices({
          schedules: state.db.recurringInvoiceSchedules ?? [],
          existingInvoices: state.db.invoices,
          existingTransactions: state.db.transactions,
          budgets: state.db.budgets,
          activeBudgetId: state.db.activeBudgetId,
          clients: state.db.clients,
          companyProfile: state.db.companyProfile,
          referenceDate: refDate,
          idFactory: uid,
        });

        if (result.newInvoices.length === 0 && result.newTransactions.length === 0) {
          return { generatedInvoiceIds: [], generatedTransactionIds: [] };
        }

        const nextInvoices = [...result.newInvoices, ...state.db.invoices];
        const nextTransactions = [...result.newTransactions, ...state.db.transactions];

        set({
          transactions: nextTransactions,
          recurringInvoiceSchedules: result.updatedSchedules,
          db: {
            ...state.db,
            invoices: nextInvoices,
            transactions: nextTransactions,
            recurringInvoiceSchedules: result.updatedSchedules,
          },
        });

        return {
          generatedInvoiceIds: result.newInvoices.map((i) => i.id),
          generatedTransactionIds: result.newTransactions.map((t) => t.id),
        };
      },

      triggerRecurringInvoiceNow: (scheduleId, issueDateOverride) => {
        const state = get();
        const schedule = (state.db.recurringInvoiceSchedules ?? []).find(
          (s) => s.id === scheduleId
        );
        if (!schedule) return null;

        const issueDate = issueDateOverride ?? schedule.nextIssueDate;
        const dueDate = addDaysToIsoDate(issueDate, schedule.dueDaysOffset);
        const invId = uid('inv_out');
        const invNum = `${state.db.companyProfile.invoicePrefix}-${String(
          state.db.invoices.length + 41
        ).padStart(3, '0')}`;

        const divisor =
          schedule.taxMode === 'inclusive' && schedule.taxRate > 0
            ? 1 + schedule.taxRate / 100
            : 1;
        const normalizedItems = schedule.items.map((it, idx) => ({
          ...it,
          id: `${invId}_item_${idx + 1}`,
          description: it.description.trim() || schedule.title,
          unitPrice: Math.round((it.unitPrice / divisor) * 100) / 100,
        }));

        const totals = calculateInvoiceDraftTotals(
          schedule.items,
          schedule.taxRate,
          schedule.taxMode
        );

        let transactionId: string | undefined;
        let nextTransactions = state.db.transactions;

        if (schedule.autoLogToLedger) {
          transactionId = uid('tx');
          const clientName =
            state.db.clients.find((c) => c.id === schedule.clientId)?.name ?? 'Client';
          const targetBudgetId = resolveBudgetIdForDate(
            state.db.budgets,
            state.db.activeBudgetId,
            issueDate
          );

          const createdTx: Transaction = {
            id: transactionId,
            budgetId: targetBudgetId,
            accountId: schedule.ledgerAccountId || 'acc_business',
            categoryId: schedule.ledgerCategoryId || 'cat_retainer',
            type: 'income',
            status: schedule.ledgerTransactionStatus || 'actual',
            description: `${clientName} -- ${schedule.title} (${invNum})`,
            amount: totals.total,
            date: issueDate,
            notes: `Auto-generated from recurring invoice schedule "${schedule.title}"`,
            tagIds: ['tag_client', 'tag_recurring'],
            reconciled: false,
          };
          nextTransactions = [createdTx, ...state.db.transactions];
        }

        const createdInvoice: Invoice = {
          id: invId,
          invoiceNumber: invNum,
          clientId: schedule.clientId,
          issueDate,
          dueDate,
          currency: schedule.currency,
          taxRate: schedule.taxRate,
          items: normalizedItems,
          payments: [],
          status: schedule.invoiceStatus || 'sent',
          notes: schedule.notes,
          templateId: schedule.templateId,
          customization: schedule.customization
            ? { ...schedule.customization }
            : undefined,
          recurringScheduleId: schedule.id,
          ledgerTransactionId: transactionId,
        };

        const nextIssueDate = advanceInvoiceScheduleDate(
          issueDate,
          schedule.interval,
          schedule.unit
        );
        const nextSchedules = (state.db.recurringInvoiceSchedules ?? []).map((s) =>
          s.id === scheduleId
            ? {
                ...s,
                nextIssueDate,
                lastGeneratedDate: issueDate,
                generatedCount: s.generatedCount + 1,
              }
            : s
        );
        const nextInvoices = [createdInvoice, ...state.db.invoices];

        set({
          transactions: nextTransactions,
          recurringInvoiceSchedules: nextSchedules,
          db: {
            ...state.db,
            invoices: nextInvoices,
            transactions: nextTransactions,
            recurringInvoiceSchedules: nextSchedules,
          },
        });

        return { invoiceId: invId, transactionId };
      },

      addReceivedInvoice: (inv) => {
        const id = uid('rinv');
        set((state) => ({
          db: {
            ...state.db,
            receivedInvoices: [{ ...inv, id }, ...state.db.receivedInvoices],
          },
        }));
        return id;
      },

      toggleReceivedInvoicePaid: (id) =>
        set((state) => ({
          db: {
            ...state.db,
            receivedInvoices: state.db.receivedInvoices.map((r) =>
              r.id === id ? { ...r, paid: !r.paid } : r
            ),
          },
        })),

      deleteReceivedInvoice: (id) =>
        set((state) => ({
          db: {
            ...state.db,
            receivedInvoices: state.db.receivedInvoices.filter((r) => r.id !== id),
          },
        })),

      saveCalculation: (calc) => {
        const id = uid('calc');
        set((state) => ({
          db: {
            ...state.db,
            savedCalculations: [
              { ...calc, id, createdAt: new Date().toISOString() },
              ...state.db.savedCalculations,
            ],
          },
        }));
        return id;
      },

      deleteSavedCalculation: (id) =>
        set((state) => ({
          db: {
            ...state.db,
            savedCalculations: state.db.savedCalculations.filter((c) => c.id !== id),
          },
        })),

      addEmployee: (employee) => {
        const id = uid('emp');
        const created: Employee = {
          ...employee,
          id,
          employeeCode:
            employee.employeeCode.trim() ||
            `EMP-${String((get().db.employees?.length ?? 0) + 1).padStart(3, '0')}`,
          fullName: employee.fullName.trim(),
          roleTitle: employee.roleTitle.trim(),
          department: employee.department.trim() || 'General',
          email: employee.email.trim(),
          baseRate: Math.max(0, Math.round((Number(employee.baseRate) || 0) * 100) / 100),
          standardHoursPerMonth: Math.max(1, Number(employee.standardHoursPerMonth) || 160),
          pensionContributionPct: Math.max(
            0,
            Math.min(50, Number(employee.pensionContributionPct) || 0)
          ),
          medicalOrBenefitsDeduction: Math.max(
            0,
            Math.round((Number(employee.medicalOrBenefitsDeduction) || 0) * 100) / 100
          ),
          defaultAllowance: Math.max(
            0,
            Math.round((Number(employee.defaultAllowance) || 0) * 100) / 100
          ),
          bankName: employee.bankName.trim() || 'Primary Bank',
          bankAccountLast4: employee.bankAccountLast4.trim() || '0000',
        };
        set((state) => {
          const nextEmployees = [...(state.db.employees ?? []), created];
          return {
            employees: nextEmployees,
            db: {
              ...state.db,
              employees: nextEmployees,
            },
          };
        });
        return id;
      },

      updateEmployee: (employee) =>
        set((state) => {
          const nextEmployees = (state.db.employees ?? []).map((e) =>
            e.id === employee.id
              ? {
                  ...employee,
                  fullName: employee.fullName.trim(),
                  roleTitle: employee.roleTitle.trim(),
                  department: employee.department.trim() || 'General',
                  email: employee.email.trim(),
                  baseRate: Math.max(0, Math.round((Number(employee.baseRate) || 0) * 100) / 100),
                }
              : e
          );
          return {
            employees: nextEmployees,
            db: {
              ...state.db,
              employees: nextEmployees,
            },
          };
        }),

      deleteEmployee: (id) =>
        set((state) => {
          const nextEmployees = (state.db.employees ?? []).filter((e) => e.id !== id);
          return {
            employees: nextEmployees,
            db: {
              ...state.db,
              employees: nextEmployees,
            },
          };
        }),

      createPayrollRun: (params) => {
        const state = get();
        const runId = uid('pr');
        const existingSamePeriod = (state.db.payrollRuns ?? []).filter(
          (r) => r.periodMonth === params.periodMonth
        ).length;
        const suffix = existingSamePeriod > 0 ? `-${existingSamePeriod + 1}` : '';
        const runNumber = `PR-${params.periodMonth}${suffix}`;

        const createdRun = buildPayrollRunDraft({
          runId,
          runNumber,
          periodMonth: params.periodMonth,
          payDate: params.payDate,
          currency: state.settings.currency,
          disbursementAccountId:
            params.disbursementAccountId ||
            state.db.accounts.find((a) => a.type === 'business')?.id ||
            state.db.accounts[0]?.id ||
            'acc_business',
          expenseCategoryId:
            params.expenseCategoryId ||
            state.db.categories.find((c) => c.id === 'cat_payroll_exp')?.id ||
            state.db.categories.find((c) => c.type === 'expense')?.id ||
            'cat_office',
          employees: state.db.employees ?? [],
          adjustmentsByEmployeeId: params.adjustments,
          priorRuns: state.db.payrollRuns ?? [],
          status: 'draft',
          notes: params.notes,
          idFactory: uid,
        });

        set((curr) => {
          const nextRuns = [createdRun, ...(curr.db.payrollRuns ?? [])];
          return {
            payrollRuns: nextRuns,
            db: {
              ...curr.db,
              payrollRuns: nextRuns,
            },
          };
        });
        return runId;
      },

      updatePayrollRunPayslip: (runId, employeeId, adjustment) =>
        set((state) => {
          const run = (state.db.payrollRuns ?? []).find((r) => r.id === runId);
          if (!run || run.status === 'paid') return state;
          const emp = (state.db.employees ?? []).find((e) => e.id === employeeId);
          if (!emp) return state;

          const existingSlip = run.payslips.find((p) => p.employeeId === employeeId);
          const slipId = existingSlip?.id ?? uid('psl');
          const slipNumber =
            existingSlip?.payslipNumber ??
            `PSL-${run.periodMonth}-${String(run.payslips.length + 1).padStart(3, '0')}`;

          const recomputedSlip = calculateEmployeePayslip({
            employee: emp,
            periodMonth: run.periodMonth,
            payDate: run.payDate,
            currency: run.currency,
            payrollRunId: run.id,
            payslipId: slipId,
            payslipNumber: slipNumber,
            adjustment,
            priorRuns: (state.db.payrollRuns ?? []).filter((r) => r.id !== run.id),
          });

          const updatedSlips = existingSlip
            ? run.payslips.map((p) => (p.employeeId === employeeId ? recomputedSlip : p))
            : [...run.payslips, recomputedSlip];

          const updatedRun = recalculatePayrollRunTotals({
            ...run,
            payslips: updatedSlips,
          });

          const nextRuns = (state.db.payrollRuns ?? []).map((r) =>
            r.id === runId ? updatedRun : r
          );

          return {
            payrollRuns: nextRuns,
            db: {
              ...state.db,
              payrollRuns: nextRuns,
            },
          };
        }),

      approvePayrollRun: (runId) =>
        set((state) => {
          const nextRuns = (state.db.payrollRuns ?? []).map((r) =>
            r.id === runId && r.status === 'draft' ? { ...r, status: 'approved' as const } : r
          );
          return {
            payrollRuns: nextRuns,
            db: {
              ...state.db,
              payrollRuns: nextRuns,
            },
          };
        }),

      disbursePayrollRun: (runId, options) => {
        const state = get();
        const run = (state.db.payrollRuns ?? []).find((r) => r.id === runId);
        if (!run) return null;
        if (run.status === 'paid' && run.ledgerTransactionId) {
          return run.ledgerTransactionId;
        }

        const syncToLedger = options?.syncToLedger !== false;
        let ledgerTxId = run.ledgerTransactionId;
        let nextTransactions = state.db.transactions;

        if (syncToLedger && !ledgerTxId && run.totalEmployerCost > 0) {
          ledgerTxId = uid('tx');
          const targetBudgetId = resolveBudgetIdForDate(
            state.db.budgets,
            state.db.activeBudgetId,
            run.payDate
          );
          const accountId =
            run.disbursementAccountId ||
            state.db.accounts.find((a) => a.type === 'business')?.id ||
            state.db.accounts[0]?.id ||
            'acc_business';
          const categoryId =
            state.db.categories.find((c) => c.id === run.expenseCategoryId)?.id ||
            state.db.categories.find((c) => c.id === 'cat_payroll_exp')?.id ||
            state.db.categories.find((c) => c.type === 'expense')?.id ||
            'cat_office';

          const payrollTx: Transaction = {
            id: ledgerTxId,
            budgetId: targetBudgetId,
            accountId,
            categoryId,
            type: 'expense',
            status: 'actual',
            description: `Payroll Disbursement -- ${run.periodLabel} (${run.runNumber})`,
            amount: run.totalEmployerCost,
            date: run.payDate,
            notes: `${run.payslips.length} payslips · Net Pay ${run.totalNetPay.toFixed(
              2
            )} · Statutory & Deductions ${(
              run.totalTaxAndDeductions + run.totalEmployerLevies
            ).toFixed(2)}`,
            tagIds: ['tag_deductible', 'tag_essential'],
            reconciled: false,
          };
          nextTransactions = [payrollTx, ...state.db.transactions];
        }

        const paidAt = new Date().toISOString();
        const nextRuns = (state.db.payrollRuns ?? []).map((r) =>
          r.id === runId
            ? {
                ...r,
                status: 'paid' as const,
                paidAt,
                ledgerTransactionId: ledgerTxId,
              }
            : r
        );

        set({
          transactions: nextTransactions,
          payrollRuns: nextRuns,
          db: {
            ...state.db,
            transactions: nextTransactions,
            payrollRuns: nextRuns,
          },
        });

        return ledgerTxId ?? run.id;
      },

      deletePayrollRun: (runId) =>
        set((state) => {
          const target = (state.db.payrollRuns ?? []).find((r) => r.id === runId);
          const nextRuns = (state.db.payrollRuns ?? []).filter((r) => r.id !== runId);
          const nextTransactions = target?.ledgerTransactionId
            ? state.db.transactions.filter((t) => t.id !== target.ledgerTransactionId)
            : state.db.transactions;
          return {
            transactions: nextTransactions,
            payrollRuns: nextRuns,
            db: {
              ...state.db,
              transactions: nextTransactions,
              payrollRuns: nextRuns,
            },
          };
        }),

      addSavingsGoal: (goal) => {
        const id = uid('sg');
        set((state) => {
          const nextGoals = [{ ...goal, id, contributions: [] }, ...state.db.savingsGoals];
          return {
            savingsGoals: nextGoals,
            db: {
              ...state.db,
              savingsGoals: nextGoals,
            },
          };
        });
        return id;
      },

      updateSavingsGoal: (goal) =>
        set((state) => {
          const nextGoals = state.db.savingsGoals.map((g) => (g.id === goal.id ? goal : g));
          return {
            savingsGoals: nextGoals,
            db: {
              ...state.db,
              savingsGoals: nextGoals,
            },
          };
        }),

      deleteSavingsGoal: (id) =>
        set((state) => {
          const nextGoals = state.db.savingsGoals.filter((g) => g.id !== id);
          return {
            savingsGoals: nextGoals,
            db: {
              ...state.db,
              savingsGoals: nextGoals,
            },
          };
        }),

      logSavingsContribution: (goalId, contribution) => {
        const state = get();
        if (!state.db.savingsGoals.some((g) => g.id === goalId)) return null;
        const id = uid('sc');
        const amount = Math.round(Math.max(0, contribution.amount) * 100) / 100;
        if (amount <= 0) return null;
        set((curr) => {
          const nextGoals = curr.db.savingsGoals.map((g) => {
            if (g.id !== goalId) return g;
            return {
              ...g,
              currentAmount: Math.round((g.currentAmount + amount) * 100) / 100,
              contributions: [{ ...contribution, id, goalId, amount }, ...g.contributions],
            };
          });
          return {
            savingsGoals: nextGoals,
            db: {
              ...curr.db,
              savingsGoals: nextGoals,
            },
          };
        });
        return id;
      },

      deleteSavingsContribution: (goalId, contributionId) =>
        set((state) => {
          const nextGoals = state.db.savingsGoals.map((g) => {
            if (g.id !== goalId) return g;
            const target = g.contributions.find((c) => c.id === contributionId);
            if (!target) return g;
            return {
              ...g,
              currentAmount: Math.max(0, Math.round((g.currentAmount - target.amount) * 100) / 100),
              contributions: g.contributions.filter((c) => c.id !== contributionId),
            };
          });
          return {
            savingsGoals: nextGoals,
            db: {
              ...state.db,
              savingsGoals: nextGoals,
            },
          };
        }),

      addCreditCard: (card) => {
        const id = uid('cc');
        set((state) => ({
          db: {
            ...state.db,
            creditCards: [{ ...card, id }, ...state.db.creditCards],
          },
        }));
        return id;
      },

      updateCreditCard: (card) =>
        set((state) => ({
          db: {
            ...state.db,
            creditCards: state.db.creditCards.map((c) => (c.id === card.id ? card : c)),
          },
        })),

      deleteCreditCard: (id) =>
        set((state) => ({
          db: {
            ...state.db,
            creditCards: state.db.creditCards.filter((c) => c.id !== id),
          },
        })),

      addLoan: (loan) => {
        const id = uid('loan');
        set((state) => ({
          db: {
            ...state.db,
            loans: [{ ...loan, id, payments: [] }, ...state.db.loans],
          },
        }));
        return id;
      },

      updateLoan: (loan) =>
        set((state) => ({
          db: {
            ...state.db,
            loans: state.db.loans.map((l) => (l.id === loan.id ? loan : l)),
          },
        })),

      deleteLoan: (id) =>
        set((state) => ({
          db: {
            ...state.db,
            loans: state.db.loans.filter((l) => l.id !== id),
          },
        })),

      addCryptoHolding: (holding, customPriceUsd) => {
        const id = uid('crypto');
        const nowIso = new Date().toISOString();
        const symbol = normalizeCryptoSymbol(holding.symbol);
        const meta = getTokenMetaBySymbol(symbol);
        const amount = Math.max(0, Number(holding.amount) || 0);
        const avgBuyPriceUsd = Math.max(
          0,
          Number(holding.avgBuyPriceUsd) || meta?.defaultPriceUsd || 0
        );
        const created: CryptoHolding = {
          id,
          symbol,
          name: holding.name?.trim() || meta?.name || symbol,
          coingeckoId: holding.coingeckoId || meta?.coingeckoId,
          amount,
          avgBuyPriceUsd,
          walletLabel: holding.walletLabel?.trim() || 'Primary Self-Custody Vault',
          notes: holding.notes?.trim() || undefined,
          updatedAt: nowIso,
        };

        set((state) => {
          const currentHoldings = state.db.cryptoHoldings ?? [];
          const nextHoldings = [created, ...currentHoldings];
          const currentQuotes = normalizeCryptoQuotes(state.db.cryptoQuotes, nowIso);
          const nextQuotes = { ...currentQuotes };
          if (
            typeof customPriceUsd === 'number' &&
            Number.isFinite(customPriceUsd) &&
            customPriceUsd > 0
          ) {
            nextQuotes[symbol] = {
              symbol,
              name: created.name,
              coingeckoId: created.coingeckoId,
              priceUsd: Number(customPriceUsd.toFixed(customPriceUsd < 2 ? 4 : 2)),
              change24hPct: currentQuotes[symbol]?.change24hPct ?? meta?.defaultChange24hPct ?? 0,
              lastUpdated: nowIso,
            };
          } else if (!nextQuotes[symbol]) {
            nextQuotes[symbol] = {
              symbol,
              name: created.name,
              coingeckoId: created.coingeckoId,
              priceUsd: avgBuyPriceUsd > 0 ? avgBuyPriceUsd : 1,
              change24hPct: 0,
              lastUpdated: nowIso,
            };
          }

          return {
            cryptoHoldings: nextHoldings,
            cryptoQuotes: nextQuotes,
            db: {
              ...state.db,
              cryptoHoldings: nextHoldings,
              cryptoQuotes: nextQuotes,
            },
          };
        });
        return id;
      },

      updateCryptoHolding: (holding, customPriceUsd) =>
        set((state) => {
          const nowIso = new Date().toISOString();
          const symbol = normalizeCryptoSymbol(holding.symbol);
          const meta = getTokenMetaBySymbol(symbol);
          const amount = Math.max(0, Number(holding.amount) || 0);
          const avgBuyPriceUsd = Math.max(0, Number(holding.avgBuyPriceUsd) || 0);
          const nextHoldings = (state.db.cryptoHoldings ?? []).map((item) =>
            item.id === holding.id
              ? {
                  ...holding,
                  symbol,
                  name: holding.name?.trim() || meta?.name || symbol,
                  coingeckoId: holding.coingeckoId || meta?.coingeckoId,
                  amount,
                  avgBuyPriceUsd,
                  walletLabel: holding.walletLabel?.trim() || item.walletLabel,
                  notes: holding.notes?.trim() || undefined,
                  updatedAt: nowIso,
                }
              : item
          );

          const nextQuotes = { ...normalizeCryptoQuotes(state.db.cryptoQuotes, nowIso) };
          if (
            typeof customPriceUsd === 'number' &&
            Number.isFinite(customPriceUsd) &&
            customPriceUsd > 0
          ) {
            nextQuotes[symbol] = {
              ...(nextQuotes[symbol] ?? {
                symbol,
                name: holding.name?.trim() || meta?.name || symbol,
                change24hPct: meta?.defaultChange24hPct ?? 0,
              }),
              priceUsd: Number(customPriceUsd.toFixed(customPriceUsd < 2 ? 4 : 2)),
              lastUpdated: nowIso,
            };
          }

          return {
            cryptoHoldings: nextHoldings,
            cryptoQuotes: nextQuotes,
            db: {
              ...state.db,
              cryptoHoldings: nextHoldings,
              cryptoQuotes: nextQuotes,
            },
          };
        }),

      updateCryptoHoldingAmount: (id, nextAmount) =>
        set((state) => {
          const nowIso = new Date().toISOString();
          const cleanAmount = Math.max(0, Number(nextAmount) || 0);
          const nextHoldings = (state.db.cryptoHoldings ?? []).map((item) =>
            item.id === id
              ? {
                  ...item,
                  amount: cleanAmount,
                  updatedAt: nowIso,
                }
              : item
          );
          return {
            cryptoHoldings: nextHoldings,
            db: {
              ...state.db,
              cryptoHoldings: nextHoldings,
            },
          };
        }),

      deleteCryptoHolding: (id) =>
        set((state) => {
          const nextHoldings = (state.db.cryptoHoldings ?? []).filter((item) => item.id !== id);
          return {
            cryptoHoldings: nextHoldings,
            db: {
              ...state.db,
              cryptoHoldings: nextHoldings,
            },
          };
        }),

      syncCryptoMarketPrices: async (options) => {
        const nowIso = new Date().toISOString();
        const simulateQuery = options?.simulateTick ? '?simulate=1' : '';
        try {
          const res = await fetch(`/api/crypto/prices${simulateQuery}`);
          if (res.ok) {
            const data = (await res.json()) as {
              ok?: boolean;
              source?: 'live' | 'reference';
              updatedAt?: string;
              quotes?: Record<string, CryptoMarketQuote>;
            };
            if (data?.quotes && typeof data.quotes === 'object') {
              const currentQuotes = normalizeCryptoQuotes(get().db.cryptoQuotes, nowIso);
              const mergedQuotes = normalizeCryptoQuotes(
                { ...currentQuotes, ...data.quotes },
                data.updatedAt ?? nowIso
              );
              const source: 'live' | 'reference' =
                data.source === 'live' ? 'live' : 'reference';
              const updatedAt = data.updatedAt ?? nowIso;

              set((state) => ({
                cryptoQuotes: mergedQuotes,
                db: {
                  ...state.db,
                  cryptoQuotes: mergedQuotes,
                  cryptoPricesSource: source,
                  cryptoPricesUpdatedAt: updatedAt,
                },
              }));
              return { ok: true, source, updatedAt, quotes: mergedQuotes };
            }
          }
        } catch {
          // Fall back to deterministic live quote tick when offline or running in unit tests
        }

        const tickedQuotes = simulateLiveCryptoQuotesTick(
          normalizeCryptoQuotes(get().db.cryptoQuotes, nowIso),
          Date.now() % 2 === 0 ? 1 : 2,
          nowIso
        );
        set((state) => ({
          cryptoQuotes: tickedQuotes,
          db: {
            ...state.db,
            cryptoQuotes: tickedQuotes,
            cryptoPricesSource: 'live',
            cryptoPricesUpdatedAt: nowIso,
          },
        }));
        return { ok: true, source: 'live', updatedAt: nowIso, quotes: tickedQuotes };
      },

      addPhysicalAsset: (asset, options) => {
        const id = uid('asset');
        const purchaseCost = Math.max(0, Math.round((Number(asset.purchaseCost) || 0) * 100) / 100);
        const salvageValue = Math.max(
          0,
          Math.min(purchaseCost, Math.round((Number(asset.salvageValue) || 0) * 100) / 100)
        );
        const usefulLifeYears = Math.max(
          1,
          Math.min(50, Math.round(Number(asset.usefulLifeYears) || 5))
        );
        const created: PhysicalAsset = {
          id,
          name: asset.name.trim(),
          category: asset.category,
          serialOrIdentifier: asset.serialOrIdentifier?.trim() || undefined,
          purchaseDate: asset.purchaseDate || '2026-01-15',
          purchaseCost,
          salvageValue,
          usefulLifeYears,
          depreciationMethod: asset.depreciationMethod || 'straight_line',
          expenseCategoryId: asset.expenseCategoryId || 'cat_depreciation',
          accountId: asset.accountId || 'acc_business',
          depreciationRecords: asset.depreciationRecords ? [...asset.depreciationRecords] : [],
          notes: asset.notes?.trim() || undefined,
        };

        set((state) => {
          const nextAssets = [created, ...(state.db.physicalAssets ?? [])];
          return {
            physicalAssets: nextAssets,
            db: {
              ...state.db,
              physicalAssets: nextAssets,
            },
          };
        });

        if (options?.autoRecordCurrentYear) {
          get().recordAnnualDepreciation(id, {
            fiscalYear: options.fiscalYear ?? 2026,
            recordedDate: options.recordedDate ?? '2026-11-23',
            syncToLedger: true,
          });
        }
        return id;
      },

      updatePhysicalAsset: (asset) =>
        set((state) => {
          const purchaseCost = Math.max(
            0,
            Math.round((Number(asset.purchaseCost) || 0) * 100) / 100
          );
          const salvageValue = Math.max(
            0,
            Math.min(purchaseCost, Math.round((Number(asset.salvageValue) || 0) * 100) / 100)
          );
          const usefulLifeYears = Math.max(
            1,
            Math.min(50, Math.round(Number(asset.usefulLifeYears) || 5))
          );
          const nextAssets = (state.db.physicalAssets ?? []).map((item) =>
            item.id === asset.id
              ? {
                  ...asset,
                  name: asset.name.trim(),
                  serialOrIdentifier: asset.serialOrIdentifier?.trim() || undefined,
                  purchaseCost,
                  salvageValue,
                  usefulLifeYears,
                  notes: asset.notes?.trim() || undefined,
                }
              : item
          );
          return {
            physicalAssets: nextAssets,
            db: {
              ...state.db,
              physicalAssets: nextAssets,
            },
          };
        }),

      deletePhysicalAsset: (id) =>
        set((state) => {
          const nextAssets = (state.db.physicalAssets ?? []).filter((item) => item.id !== id);
          return {
            physicalAssets: nextAssets,
            db: {
              ...state.db,
              physicalAssets: nextAssets,
            },
          };
        }),

      recordAnnualDepreciation: (assetId, options) => {
        const state = get();
        const asset = (state.db.physicalAssets ?? []).find((a) => a.id === assetId);
        if (!asset) return null;

        const fiscalYear = options?.fiscalYear ?? 2026;
        const recordedDate = options?.recordedDate ?? '2026-11-23';
        const syncToLedger = options?.syncToLedger !== false;

        // Avoid duplicate records for the same fiscalYear
        const existingRecord = (asset.depreciationRecords ?? []).find(
          (r) => r.fiscalYear === fiscalYear
        );
        if (existingRecord) {
          return {
            recordId: existingRecord.id,
            transactionId: existingRecord.ledgerTransactionId,
            amount: existingRecord.amount,
            fiscalYear,
          };
        }

        const evaluated = calculateDepreciationSchedule(asset, fiscalYear);
        const targetRow =
          evaluated.schedule.find((r) => r.fiscalYear === fiscalYear) ??
          evaluated.schedule[evaluated.schedule.length - 1];
        const amount =
          Math.round(
            ((targetRow?.annualDepreciation ?? evaluated.currentYearAnnualDepreciation) || 0) * 100
          ) / 100;
        if (amount <= 0) return null;

        let transactionId: string | undefined;
        let nextTransactions = state.db.transactions;

        if (syncToLedger) {
          transactionId = uid('tx');
          const targetBudgetId = resolveBudgetIdForDate(
            state.db.budgets,
            state.db.activeBudgetId,
            recordedDate
          );
          const categoryId =
            state.db.categories.some((c) => c.id === asset.expenseCategoryId)
              ? asset.expenseCategoryId
              : state.db.categories.some((c) => c.id === 'cat_depreciation')
              ? 'cat_depreciation'
              : 'cat_office';

          const createdTx: Transaction = {
            id: transactionId,
            budgetId: targetBudgetId,
            accountId: asset.accountId || 'acc_business',
            categoryId,
            type: 'expense',
            status: 'actual',
            vendor: asset.name,
            description: `Annual Depreciation (FY ${fiscalYear}) -- ${asset.name}`,
            amount,
            date: recordedDate,
            notes: `Cost $${evaluated.purchaseCost.toLocaleString()} · Salvage $${evaluated.salvageValue.toLocaleString()} · ${evaluated.usefulLifeYears}yr useful life (${asset.depreciationMethod.replace(/_/g, ' ')})`,
            tagIds: ['tag_deductible'],
            reconciled: false,
          };
          nextTransactions = [createdTx, ...state.db.transactions];
        }

        const recordId = uid('dep_rec');
        const nextRecord: DepreciationRecord = {
          id: recordId,
          assetId: asset.id,
          fiscalYear,
          amount,
          recordedDate,
          ledgerTransactionId: transactionId,
          note: `FY ${fiscalYear} annual depreciation (${asset.depreciationMethod.replace(/_/g, ' ')})`,
        };

        const nextAssets = (state.db.physicalAssets ?? []).map((item) =>
          item.id === assetId
            ? {
                ...item,
                depreciationRecords: [...(item.depreciationRecords ?? []), nextRecord].sort(
                  (a, b) => a.fiscalYear - b.fiscalYear
                ),
              }
            : item
        );

        set({
          physicalAssets: nextAssets,
          transactions: nextTransactions,
          db: {
            ...state.db,
            physicalAssets: nextAssets,
            transactions: nextTransactions,
          },
        });

        return { recordId, transactionId, amount, fiscalYear };
      },

      recordAllDueAnnualDepreciation: (fiscalYear = 2026, recordedDate = '2026-11-23') => {
        const assets = get().db.physicalAssets ?? [];
        let recordedCount = 0;
        let totalAmount = 0;
        const transactionIds: string[] = [];

        for (const asset of assets) {
          const alreadyRecorded = (asset.depreciationRecords ?? []).some(
            (r) => r.fiscalYear === fiscalYear
          );
          if (alreadyRecorded) continue;

          const res = get().recordAnnualDepreciation(asset.id, {
            fiscalYear,
            recordedDate,
            syncToLedger: true,
          });
          if (res) {
            recordedCount += 1;
            totalAmount = Math.round((totalAmount + res.amount) * 100) / 100;
            if (res.transactionId) {
              transactionIds.push(res.transactionId);
            }
          }
        }

        return { recordedCount, totalAmount, transactionIds };
      },

      logDividendPayment: (payment, options) => {
        const state = get();
        const dividendId = uid('div');
        const symbol = (payment.symbol || 'DIV').trim().toUpperCase();
        const grossAmount = Math.max(0, Math.round((Number(payment.amount) || 0) * 100) / 100);
        const taxWithheld = Math.max(
          0,
          Math.min(grossAmount, Math.round((Number(payment.taxWithheld) || 0) * 100) / 100)
        );
        const netAmount = Math.round(Math.max(0, grossAmount - taxWithheld) * 100) / 100;
        const paymentDate = payment.paymentDate || '2026-11-23';
        const syncToLedger = options?.syncToLedger !== false;

        let transactionId: string | undefined;
        let nextTransactions = state.db.transactions;

        if (syncToLedger && netAmount > 0) {
          transactionId = uid('tx');
          const targetBudgetId = resolveBudgetIdForDate(
            state.db.budgets,
            state.db.activeBudgetId,
            paymentDate
          );
          const categoryId = state.db.categories.some((c) => c.id === 'cat_dividends')
            ? 'cat_dividends'
            : state.db.categories.find((c) => c.type === 'income')?.id || 'cat_salary';

          const createdTx: Transaction = {
            id: transactionId,
            budgetId: targetBudgetId,
            accountId: payment.accountId || 'acc_savings',
            categoryId,
            type: 'income',
            status: 'actual',
            vendor: payment.assetName || symbol,
            description: `${symbol} Dividend Distribution -- ${payment.assetName || symbol}`,
            amount: netAmount,
            date: paymentDate,
            notes: [
              `${payment.frequency.replace(/_/g, '-')} dividend`,
              payment.reinvested ? 'DRIP Reinvested' : 'Cash Payout',
              taxWithheld > 0 ? `Gross $${grossAmount.toFixed(2)} (Tax withheld $${taxWithheld.toFixed(2)})` : '',
              payment.notes ?? '',
            ]
              .filter(Boolean)
              .join(' · '),
            tagIds: [],
            reconciled: false,
          };
          nextTransactions = [createdTx, ...state.db.transactions];
        }

        // If DRIP reinvested and linked to an investment in db.investments, also increment its currentValue & costBasis
        let nextInvestments = state.db.investments;
        if (payment.reinvested && netAmount > 0) {
          nextInvestments = (state.db.investments ?? []).map((inv) => {
            if (
              (payment.investmentId && inv.id === payment.investmentId) ||
              inv.symbol.toUpperCase() === symbol
            ) {
              return {
                ...inv,
                costBasis: Math.round((inv.costBasis + netAmount) * 100) / 100,
                currentValue: Math.round((inv.currentValue + netAmount) * 100) / 100,
              };
            }
            return inv;
          });
        }

        const createdDividend: DividendPayment = {
          ...payment,
          id: dividendId,
          symbol,
          assetName: payment.assetName?.trim() || symbol,
          amount: grossAmount,
          taxWithheld,
          netAmount,
          paymentDate,
          accountId: payment.accountId || 'acc_savings',
          ledgerTransactionId: transactionId,
          notes: payment.notes?.trim() || undefined,
        };

        const nextDividends = [createdDividend, ...(state.db.dividendPayments ?? [])];

        set({
          dividendPayments: nextDividends,
          transactions: nextTransactions,
          db: {
            ...state.db,
            dividendPayments: nextDividends,
            investments: nextInvestments,
            transactions: nextTransactions,
          },
        });

        return { dividendId, transactionId };
      },

      deleteDividendPayment: (id) =>
        set((state) => {
          const nextDividends = (state.db.dividendPayments ?? []).filter((d) => d.id !== id);
          return {
            dividendPayments: nextDividends,
            db: {
              ...state.db,
              dividendPayments: nextDividends,
            },
          };
        }),

      upsertDividendSchedule: (schedule) => {
        const state = get();
        const symbol = (schedule.symbol || 'DIV').trim().toUpperCase();
        const existingList = state.db.dividendSchedules ?? [];
        const existing = schedule.id
          ? existingList.find((s) => s.id === schedule.id)
          : existingList.find((s) => s.symbol.toUpperCase() === symbol);

        const id = existing?.id ?? schedule.id ?? uid('dsched');
        const amountPerDistribution = Math.max(
          0,
          Math.round((Number(schedule.amountPerDistribution) || 0) * 100) / 100
        );
        const matchingInv = (state.db.investments ?? []).find(
          (inv) => inv.symbol.toUpperCase() === symbol
        );

        const normalized: DividendSchedule = {
          id,
          investmentId: schedule.investmentId ?? matchingInv?.id ?? existing?.investmentId,
          symbol,
          assetName: schedule.assetName?.trim() || matchingInv?.name || existing?.assetName || symbol,
          frequency: schedule.frequency || 'quarterly',
          amountPerDistribution,
          shares:
            schedule.shares !== undefined
              ? Math.max(0, Number(schedule.shares) || 0)
              : matchingInv?.shares ?? existing?.shares,
          dividendPerShare:
            schedule.dividendPerShare !== undefined
              ? Math.max(0, Number(schedule.dividendPerShare) || 0)
              : matchingInv && matchingInv.shares > 0
              ? Math.round((amountPerDistribution / matchingInv.shares) * 10000) / 10000
              : existing?.dividendPerShare,
          nextPaymentDate: schedule.nextPaymentDate || existing?.nextPaymentDate || '2026-12-15',
          reinvested: Boolean(schedule.reinvested),
          accountId: schedule.accountId || existing?.accountId || 'acc_savings',
          active: schedule.active !== false,
          lastLoggedDate: schedule.lastLoggedDate ?? existing?.lastLoggedDate,
          notes: schedule.notes?.trim() || existing?.notes,
        };

        const nextSchedules = existing
          ? existingList.map((s) => (s.id === existing.id ? normalized : s))
          : [normalized, ...existingList];

        set({
          dividendSchedules: nextSchedules,
          db: {
            ...state.db,
            dividendSchedules: nextSchedules,
          },
        });
        return id;
      },

      updateAssetDividendFrequency: (
        symbol,
        frequency,
        amountPerDistribution,
        nextPaymentDate
      ) => {
        const state = get();
        const cleanSymbol = (symbol || 'DIV').trim().toUpperCase();
        const existing = (state.db.dividendSchedules ?? []).find(
          (s) => s.symbol.toUpperCase() === cleanSymbol
        );
        const matchingInv = (state.db.investments ?? []).find(
          (inv) => inv.symbol.toUpperCase() === cleanSymbol
        );
        const latestPayment = (state.db.dividendPayments ?? []).find(
          (p) => p.symbol.toUpperCase() === cleanSymbol
        );

        const resolvedAmount =
          typeof amountPerDistribution === 'number' &&
          Number.isFinite(amountPerDistribution) &&
          amountPerDistribution > 0
            ? amountPerDistribution
            : existing?.amountPerDistribution ??
              latestPayment?.amount ??
              Math.round(((matchingInv?.currentValue ?? 4000) * 0.025) / 4 * 100) / 100;

        return get().upsertDividendSchedule({
          id: existing?.id,
          investmentId: existing?.investmentId ?? matchingInv?.id,
          symbol: cleanSymbol,
          assetName:
            existing?.assetName ?? matchingInv?.name ?? latestPayment?.assetName ?? cleanSymbol,
          frequency,
          amountPerDistribution: resolvedAmount,
          shares: existing?.shares ?? matchingInv?.shares,
          nextPaymentDate:
            nextPaymentDate || existing?.nextPaymentDate || '2026-12-15',
          reinvested: existing?.reinvested ?? latestPayment?.reinvested ?? true,
          accountId: existing?.accountId ?? latestPayment?.accountId ?? 'acc_savings',
          active: true,
          lastLoggedDate: existing?.lastLoggedDate ?? latestPayment?.paymentDate,
          notes: existing?.notes,
        });
      },

      toggleDividendScheduleActive: (id) =>
        set((state) => {
          const nextSchedules = (state.db.dividendSchedules ?? []).map((s) =>
            s.id === id ? { ...s, active: !s.active } : s
          );
          return {
            dividendSchedules: nextSchedules,
            db: {
              ...state.db,
              dividendSchedules: nextSchedules,
            },
          };
        }),

      deleteDividendSchedule: (id) =>
        set((state) => {
          const nextSchedules = (state.db.dividendSchedules ?? []).filter((s) => s.id !== id);
          return {
            dividendSchedules: nextSchedules,
            db: {
              ...state.db,
              dividendSchedules: nextSchedules,
            },
          };
        }),

      executeScheduledDividendPayout: (scheduleId, options) => {
        const state = get();
        const sched = (state.db.dividendSchedules ?? []).find((s) => s.id === scheduleId);
        if (!sched || sched.amountPerDistribution <= 0) return null;

        const payoutDate = options?.paymentDateOverride || sched.nextPaymentDate || '2026-11-23';
        const syncToLedger = options?.syncToLedger !== false;

        const logged = get().logDividendPayment(
          {
            investmentId: sched.investmentId,
            symbol: sched.symbol,
            assetName: sched.assetName,
            amount: sched.amountPerDistribution,
            taxWithheld: 0,
            sharesHeldAtDistribution: sched.shares,
            dividendPerShare: sched.dividendPerShare,
            paymentDate: payoutDate,
            frequency: sched.frequency,
            reinvested: sched.reinvested,
            accountId: sched.accountId,
            scheduleId: sched.id,
            notes: sched.notes
              ? `Recurring schedule payout · ${sched.notes}`
              : `Automated recurring ${sched.frequency.replace(/_/g, '-')} dividend schedule`,
          },
          { syncToLedger }
        );

        const nextPaymentDate = advanceDividendScheduleDate(payoutDate, sched.frequency);
        const latestState = get();
        const nextSchedules = (latestState.db.dividendSchedules ?? []).map((s) =>
          s.id === scheduleId
            ? {
                ...s,
                lastLoggedDate: payoutDate,
                nextPaymentDate,
              }
            : s
        );

        set({
          dividendSchedules: nextSchedules,
          db: {
            ...latestState.db,
            dividendSchedules: nextSchedules,
          },
        });

        return {
          dividendId: logged.dividendId,
          transactionId: logged.transactionId,
          nextPaymentDate,
        };
      },

      setLanguage: (language) =>
        set((state) => {
          const resolved = resolveAppLanguage(language);
          const nextSettings: AppSettings = { ...state.settings, language: resolved };
          applyThemeToDocument(nextSettings);
          return { settings: nextSettings };
        }),

      setThemeMode: (mode) =>
        set((state) => {
          const nextSettings: AppSettings = { ...state.settings, themeMode: mode };
          applyThemeToDocument(nextSettings);
          return { settings: nextSettings, themeMode: mode };
        }),

      setAccentSeed: (accent) =>
        set((state) => {
          const nextSettings: AppSettings = { ...state.settings, accentSeed: accent };
          applyThemeToDocument(nextSettings);
          return { settings: nextSettings };
        }),

      setCurrency: (currency) =>
        set((state) => ({
          settings: { ...state.settings, currency },
        })),

      setConvertDisplayToGlobalCurrency: (enabled) =>
        set((state) => ({
          settings: { ...state.settings, convertDisplayToGlobalCurrency: enabled },
        })),

      refreshExchangeRates: async () => {
        const fallbackDate = new Date().toISOString().slice(0, 10);
        try {
          const res = await fetch('/api/fx/rates');
          if (res.ok) {
            const data = (await res.json()) as {
              ok?: boolean;
              source?: 'live' | 'reference';
              date?: string;
              rates?: Record<string, number>;
            };
            if (data?.rates && typeof data.rates === 'object') {
              const merged = { ...REFERENCE_RATES_TO_USD, ...data.rates, USD: 1 };
              const source: 'live' | 'reference' =
                data.source === 'live' ? 'live' : 'reference';
              const updatedAt = data.date ?? fallbackDate;
              set((state) => ({
                settings: {
                  ...state.settings,
                  fxRatesToUsd: merged,
                  fxRatesSource: source,
                  fxRatesUpdatedAt: updatedAt,
                },
              }));
              return { ok: true, source, updatedAt };
            }
          }
        } catch {
          // Fall back cleanly if offline or in test environment
        }
        set((state) => ({
          settings: {
            ...state.settings,
            fxRatesToUsd: state.settings.fxRatesToUsd ?? REFERENCE_RATES_TO_USD,
            fxRatesSource: state.settings.fxRatesSource ?? 'reference',
            fxRatesUpdatedAt: state.settings.fxRatesUpdatedAt ?? fallbackDate,
          },
        }));
        return { ok: false, source: 'reference', updatedAt: fallbackDate };
      },

      setEdition: (edition) =>
        set((state) => ({
          settings: { ...state.settings, edition },
        })),

      setReduceMotion: (reduceMotion) =>
        set((state) => {
          const nextSettings: AppSettings = { ...state.settings, reduceMotion };
          applyThemeToDocument(nextSettings);
          return { settings: nextSettings };
        }),

      updateDashboardPreferences: (patch) =>
        set((state) => ({
          settings: {
            ...state.settings,
            dashboard: { ...state.settings.dashboard, ...patch },
          },
        })),

      reorderDashboardWidgets: (sourceId, targetId) =>
        set((state) => {
          const current = normalizeDashboardLayout(state.settings.dashboard.widgets);
          const nextWidgets = reorderWidgetsHelper(current, sourceId, targetId);
          return {
            settings: {
              ...state.settings,
              dashboard: { ...state.settings.dashboard, widgets: nextWidgets },
            },
          };
        }),

      moveDashboardWidget: (id, delta) =>
        set((state) => {
          const current = normalizeDashboardLayout(state.settings.dashboard.widgets);
          const nextWidgets = moveWidgetByDelta(current, id, delta);
          return {
            settings: {
              ...state.settings,
              dashboard: { ...state.settings.dashboard, widgets: nextWidgets },
            },
          };
        }),

      resizeDashboardWidget: (id, patch) =>
        set((state) => {
          const current = normalizeDashboardLayout(state.settings.dashboard.widgets);
          const nextWidgets = resizeWidgetHelper(current, id, patch);
          return {
            settings: {
              ...state.settings,
              dashboard: { ...state.settings.dashboard, widgets: nextWidgets },
            },
          };
        }),

      toggleDashboardWidget: (id) =>
        set((state) => {
          const current = normalizeDashboardLayout(state.settings.dashboard.widgets);
          const nextWidgets = toggleDashboardWidgetVisibility(current, id);
          return {
            settings: {
              ...state.settings,
              dashboard: { ...state.settings.dashboard, widgets: nextWidgets },
            },
          };
        }),

      resetDashboardLayout: () =>
        set((state) => ({
          settings: {
            ...state.settings,
            dashboard: {
              ...state.settings.dashboard,
              widgets: createDefaultDashboardLayout(),
            },
          },
        })),

      updateSettings: (updater) =>
        set((state) => {
          const nextSettings = updater(state.settings);
          applyThemeToDocument(nextSettings);
          return { settings: nextSettings, themeMode: nextSettings.themeMode };
        }),

      setIsLocked: (locked) => set({ isLocked: locked }),

      exportBackupJson: () => JSON.stringify(get().db, null, 2),

      restoreBackupJson: (rawJson) => {
        const check = validateBackupPayload(rawJson);
        if (!check.valid || !check.database) {
          return { ok: false, errors: check.errors };
        }
        const templates =
          check.database.invoiceTemplates?.length > 0
            ? check.database.invoiceTemplates
            : createDefaultInvoiceTemplates();
        const schedules = check.database.recurringInvoiceSchedules ?? [];
        const invItems =
          check.database.inventoryItems && check.database.inventoryItems.length > 0
            ? check.database.inventoryItems
            : createSeedInventoryItems();
        const hydratedEmployees =
          check.database.employees && check.database.employees.length > 0
            ? check.database.employees
            : createSeedEmployees();
        const hydratedRuns =
          check.database.payrollRuns && check.database.payrollRuns.length > 0
            ? check.database.payrollRuns
            : createSeedPayrollRuns(hydratedEmployees);
        const hydratedMilestones = Array.isArray(check.database.milestones)
          ? check.database.milestones
          : [];
        const hydratedBills = Array.isArray(check.database.recurringBills)
          ? check.database.recurringBills
          : [];
        const hydratedTemplates = normalizeBudgetTemplates(check.database.budgetTemplates);
        const hydratedCryptoHoldings = Array.isArray(check.database.cryptoHoldings)
          ? check.database.cryptoHoldings
          : createSeedCryptoHoldings();
        const hydratedCryptoQuotes = normalizeCryptoQuotes(check.database.cryptoQuotes);
        const hydratedPhysicalAssets = Array.isArray(check.database.physicalAssets)
          ? check.database.physicalAssets
          : createSeedPhysicalAssets();
        const hydratedDividends = Array.isArray(check.database.dividendPayments)
          ? check.database.dividendPayments
          : createSeedDividendPayments();
        const hydratedDividendSchedules = Array.isArray(check.database.dividendSchedules)
          ? check.database.dividendSchedules
          : createSeedDividendSchedules();
        const hydratedDb: BudgetDatabase = {
          ...check.database,
          budgetTemplates: hydratedTemplates,
          milestones: hydratedMilestones,
          recurringBills: hydratedBills,
          invoiceTemplates: templates,
          inventoryItems: invItems,
          recurringInvoiceSchedules: schedules,
          categoryLearningRules:
            check.database.categoryLearningRules ?? createSeedCategoryLearningRules(),
          employees: hydratedEmployees,
          payrollRuns: hydratedRuns,
          cryptoHoldings: hydratedCryptoHoldings,
          cryptoQuotes: hydratedCryptoQuotes,
          physicalAssets: hydratedPhysicalAssets,
          dividendPayments: hydratedDividends,
          dividendSchedules: hydratedDividendSchedules,
        };
        set({
          db: hydratedDb,
          budgets: hydratedDb.budgets,
          budgetTemplates: hydratedTemplates,
          milestones: hydratedMilestones,
          recurringBills: hydratedBills,
          transactions: hydratedDb.transactions,
          tags: hydratedDb.tags ?? [],
          categoryLearningRules: hydratedDb.categoryLearningRules,
          savingsGoals: hydratedDb.savingsGoals ?? [],
          clients: hydratedDb.clients ?? [],
          invoiceTemplates: templates,
          inventoryItems: invItems,
          recurringInvoiceSchedules: schedules,
          employees: hydratedEmployees,
          payrollRuns: hydratedRuns,
          cryptoHoldings: hydratedCryptoHoldings,
          cryptoQuotes: hydratedCryptoQuotes,
          physicalAssets: hydratedPhysicalAssets,
          dividendPayments: hydratedDividends,
          dividendSchedules: hydratedDividendSchedules,
          recurringTemplates: hydratedDb.recurringTemplates ?? [],
        });
        return { ok: true, errors: [] };
      },

      factoryReset: (reseedDemo) => {
        const freshDb = reseedDemo
          ? createSeedDatabase()
          : {
              ...createSeedDatabase(),
              budgets: [
                {
                  id: 'budget_fresh',
                  name: 'November 2026',
                  year: 2026,
                  month: 11,
                  currency: get().settings.currency,
                  plannedIncome: 0,
                  plannedExpense: 0,
                  createdAt: new Date().toISOString(),
                },
              ],
              activeBudgetId: 'budget_fresh',
              milestones: [],
              recurringBills: [],
              transactions: [],
              categoryLimits: [],
              billReminders: [],
              disposableBudgets: [],
              invoices: [],
              recurringInvoiceSchedules: [],
              receivedInvoices: [],
              categoryLearningRules: [],
              employees: [],
              payrollRuns: [],
              cryptoHoldings: [],
              physicalAssets: [],
              dividendPayments: [],
              dividendSchedules: [],
            };
        const nextSettings = reseedDemo ? DEFAULT_SETTINGS : get().settings;
        applyThemeToDocument(nextSettings);
        set({
          db: freshDb,
          budgets: freshDb.budgets,
          budgetTemplates: normalizeBudgetTemplates(freshDb.budgetTemplates),
          milestones: freshDb.milestones,
          recurringBills: freshDb.recurringBills,
          transactions: freshDb.transactions,
          tags: freshDb.tags,
          categoryLearningRules: freshDb.categoryLearningRules,
          savingsGoals: freshDb.savingsGoals,
          clients: freshDb.clients,
          invoiceTemplates: freshDb.invoiceTemplates,
          inventoryItems: freshDb.inventoryItems,
          recurringInvoiceSchedules: freshDb.recurringInvoiceSchedules,
          employees: freshDb.employees,
          payrollRuns: freshDb.payrollRuns,
          cryptoHoldings: freshDb.cryptoHoldings ?? [],
          cryptoQuotes: normalizeCryptoQuotes(freshDb.cryptoQuotes),
          physicalAssets: freshDb.physicalAssets ?? [],
          dividendPayments: freshDb.dividendPayments ?? [],
          dividendSchedules: freshDb.dividendSchedules ?? [],
          recurringTemplates: freshDb.recurringTemplates,
          settings: nextSettings,
          themeMode: nextSettings.themeMode,
          isLocked: false,
        });
      },
    }),
    {
      name: 'budget_app_zustand_v29',
      storage: safeStorage,
      partialize: (state) => ({
        db: state.db,
        settings: state.settings,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          if (!state.db.milestones) {
            state.db.milestones = createSeedMilestones();
          }
          if (!state.db.recurringBills) {
            state.db.recurringBills = createSeedRecurringBills();
          }
          if (!state.db.invoiceTemplates || state.db.invoiceTemplates.length === 0) {
            state.db.invoiceTemplates = createDefaultInvoiceTemplates();
          }
          if (!state.db.inventoryItems) {
            state.db.inventoryItems = createSeedInventoryItems();
          }
          if (!state.db.recurringInvoiceSchedules) {
            state.db.recurringInvoiceSchedules = createSeedDatabase().recurringInvoiceSchedules;
          }
          if (!state.db.categoryLearningRules) {
            state.db.categoryLearningRules = createSeedCategoryLearningRules();
          }
          if (!state.db.employees) {
            state.db.employees = createSeedEmployees();
          }
          if (!state.db.payrollRuns) {
            state.db.payrollRuns = createSeedPayrollRuns(state.db.employees);
          }
          if (!state.db.cryptoHoldings) {
            state.db.cryptoHoldings = createSeedCryptoHoldings();
          }
          if (!state.db.physicalAssets) {
            state.db.physicalAssets = createSeedPhysicalAssets();
          }
          if (!state.db.dividendPayments) {
            state.db.dividendPayments = createSeedDividendPayments();
          }
          if (!state.db.dividendSchedules) {
            state.db.dividendSchedules = createSeedDividendSchedules();
          }
          state.db.cryptoQuotes = normalizeCryptoQuotes(state.db.cryptoQuotes);
          if (!state.db.categories.some((c) => c.id === 'cat_payroll_exp')) {
            state.db.categories = [
              ...state.db.categories,
              {
                id: 'cat_payroll_exp',
                name: 'Payroll & Statutory Wages',
                type: 'expense',
                color: '#0f766e',
              },
            ];
          }
          if (!state.db.categories.some((c) => c.id === 'cat_depreciation')) {
            state.db.categories = [
              ...state.db.categories,
              {
                id: 'cat_depreciation',
                name: 'Asset Depreciation',
                type: 'expense',
                color: '#475569',
              },
            ];
          }
          if (state.settings.convertDisplayToGlobalCurrency === undefined) {
            state.settings.convertDisplayToGlobalCurrency = true;
          }
          if (!state.settings.fxRatesToUsd) {
            state.settings.fxRatesToUsd = REFERENCE_RATES_TO_USD;
          }
          state.settings.budgetAlerts = normalizeBudgetAlertPreferences(
            state.settings.budgetAlerts
          );
          if (!state.settings.dashboard.widgets || state.settings.dashboard.widgets.length === 0) {
            state.settings.dashboard.widgets = createDefaultDashboardLayout();
          } else {
            state.settings.dashboard.widgets = normalizeDashboardLayout(
              state.settings.dashboard.widgets
            );
          }
          state.db.budgetTemplates = normalizeBudgetTemplates(state.db.budgetTemplates);
          state.settings.language = resolveAppLanguage(state.settings.language);
          state.budgets = state.db.budgets;
          state.budgetTemplates = state.db.budgetTemplates;
          state.milestones = state.db.milestones;
          state.recurringBills = state.db.recurringBills;
          state.transactions = state.db.transactions;
          state.tags = state.db.tags ?? [];
          state.categoryLearningRules = state.db.categoryLearningRules;
          state.savingsGoals = state.db.savingsGoals ?? [];
          state.clients = state.db.clients ?? [];
          state.invoiceTemplates = state.db.invoiceTemplates;
          state.inventoryItems = state.db.inventoryItems;
          state.recurringInvoiceSchedules = state.db.recurringInvoiceSchedules;
          state.employees = state.db.employees;
          state.payrollRuns = state.db.payrollRuns;
          state.cryptoHoldings = state.db.cryptoHoldings;
          state.cryptoQuotes = state.db.cryptoQuotes;
          state.physicalAssets = state.db.physicalAssets;
          state.dividendPayments = state.db.dividendPayments;
          state.dividendSchedules = state.db.dividendSchedules;
          state.recurringTemplates = state.db.recurringTemplates ?? [];
          state.themeMode = state.settings.themeMode;
          applyThemeToDocument(state.settings);
        }
      },
    }
  )
);
