import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeRunRateAndDeficit,
  calculateCapitalGainsTax,
  calculateCipAndCorporateTax,
  calculateLedgerVatPosition,
  calculatePayePayroll,
} from './runRateAndTax';
import {
  DASHBOARD_WIDGET_CATALOG,
  createDefaultDashboardLayout,
  moveWidgetByDelta,
  normalizeDashboardLayout,
  reorderDashboardWidgets,
  resizeDashboardWidget,
  snapDragDeltaToColSpan,
} from './dashboardLayout';
import {
  authenticatePortalClient,
  buildClientConsolidatedPaymentHistory,
  calculateClientPortalSummary,
  generateClientPortalAccessCode,
  validateOnlinePortalPayment,
} from './clientPortal';
import {
  buildXeroBankStatementCsv,
  buildXeroBillsCsv,
  buildXeroChartOfAccountsCsv,
  buildXeroSalesInvoicesCsv,
  calculateAccountantAuditSummary,
  createDefaultXeroMappings,
} from './xeroExport';
import {
  buildFewShotExamplesForAi,
  recordManualCategorization,
  suggestCategoryFromHistory,
} from './expenseCategorizer';
import {
  calculateTagReport,
  filterTransactionsByTags,
  normalizeTagName,
} from './tagAnalytics';
import {
  applyBulkTaxRateToItems,
  buildInvoiceItemFromInventory,
  calculateLineItemTaxBreakdown,
  createSeedInventoryItems,
  filterInventoryItems,
} from './inventoryAndBulkTax';
import { createSeedDatabase } from '../store/seedData';
import type { Budget, Transaction } from './types';

test('runRateAndTax: analyzeRunRateAndDeficit detects surplus, active deficit, projected deficit, and cash runway', () => {
  const db = createSeedDatabase();
  const activeBudget = db.budgets.find((b) => b.id === db.activeBudgetId)!;
  const activeTxs = db.transactions.filter((t) => t.budgetId === activeBudget.id);

  // Baseline Nov 2026 seed data is in surplus
  const baseline = analyzeRunRateAndDeficit({
    activeBudget,
    activeTransactions: activeTxs,
    allBudgets: db.budgets,
    allTransactions: db.transactions,
    totalLiquidBalance: 24000,
    referenceDate: '2026-11-20',
  });
  assert.equal(baseline.severity, 'surplus');
  assert.equal(baseline.isRunningAtLoss, false);
  assert.ok(baseline.dailyBurnRate > 0);
  assert.ok(baseline.monthlyNetRunRate > 0);
  assert.equal(baseline.cashRunwayMonths, null);

  // Inject an $8,500 emergency expense to trigger an active deficit
  const deficitTx: Transaction = {
    id: 'tx_deficit_1',
    budgetId: activeBudget.id,
    accountId: db.accounts[0].id,
    categoryId: 'cat_office',
    type: 'expense',
    status: 'actual',
    description: 'Emergency Server Cluster Replacement',
    amount: 8500,
    date: '2026-11-20',
    tagIds: [],
  };
  const withDeficit = analyzeRunRateAndDeficit({
    activeBudget,
    activeTransactions: [...activeTxs, deficitTx],
    allBudgets: db.budgets,
    allTransactions: [...db.transactions, deficitTx],
    totalLiquidBalance: 12000,
    referenceDate: '2026-11-20',
  });
  assert.equal(withDeficit.severity, 'active_deficit');
  assert.equal(withDeficit.isRunningAtLoss, true);
  assert.ok(withDeficit.actualNet < 0);
  assert.ok(withDeficit.deficitPerMonth > 0);
  assert.ok(withDeficit.cashRunwayMonths !== null && withDeficit.cashRunwayMonths > 0);
  assert.ok(withDeficit.warnings.some((w) => w.id === 'warn_active_deficit'));
  assert.ok(withDeficit.warnings.some((w) => w.id === 'warn_cash_runway'));

  // Projected deficit: small actual surplus eroded by large scheduled obligations
  const simpleBudget: Budget = {
    id: 'b_proj',
    name: 'Proj Period',
    month: 11,
    year: 2026,
    currency: 'USD',
    plannedIncome: 3000,
    plannedExpense: 2500,
    createdAt: '2026-11-01T08:00:00Z',
  };
  const projTxs: Transaction[] = [
    {
      id: 'p_inc',
      budgetId: 'b_proj',
      accountId: 'a1',
      categoryId: 'cat_salary',
      type: 'income',
      status: 'actual',
      description: 'Retainer',
      amount: 3000,
      date: '2026-11-05',
      tagIds: [],
    },
    {
      id: 'p_exp_act',
      budgetId: 'b_proj',
      accountId: 'a1',
      categoryId: 'cat_office',
      type: 'expense',
      status: 'actual',
      description: 'Software',
      amount: 1000,
      date: '2026-11-08',
      tagIds: [],
    },
    {
      id: 'p_exp_pot',
      budgetId: 'b_proj',
      accountId: 'a1',
      categoryId: 'cat_housing',
      type: 'expense',
      status: 'potential',
      description: 'Scheduled Quarter Lease',
      amount: 3500,
      date: '2026-11-28',
      tagIds: [],
    },
  ];
  const projected = analyzeRunRateAndDeficit({
    activeBudget: simpleBudget,
    activeTransactions: projTxs,
    allBudgets: [simpleBudget],
    allTransactions: projTxs,
    totalLiquidBalance: 10000,
    referenceDate: '2026-11-20',
  });
  assert.equal(projected.severity, 'projected_deficit');
  assert.equal(projected.isRunningAtLoss, true);
  assert.ok(projected.warnings.some((w) => w.id === 'warn_projected_deficit'));
});

test('runRateAndTax: calculateLedgerVatPosition, PAYE (ZA/UK/US), CIP & CIT, and CGT', () => {
  const db = createSeedDatabase();
  const vatPos = calculateLedgerVatPosition(db, 15);
  assert.ok(vatPos.outputVat > 0);
  assert.ok(vatPos.inputVat > 0);
  assert.equal(
    vatPos.netVatPayable,
    Math.round((vatPos.outputVat - vatPos.inputVat) * 100) / 100
  );

  // SARS PAYE + UIF + SDL
  const zaPaye = calculatePayePayroll({
    grossPay: 45000,
    payFrequency: 'monthly',
    schedule: 'za_sars',
    preTaxDeductions: 3000,
    includeSocialLevies: true,
  });
  assert.equal(zaPaye.annualGross, 540000);
  assert.equal(zaPaye.annualTaxable, 504000);
  assert.ok(zaPaye.annualIncomeTax > 0);
  assert.equal(zaPaye.monthlyEmployeeSocial, 177.12); // UIF capped at 177.12/mo
  assert.equal(zaPaye.monthlyEmployerLevies, 900); // 2% of 45,000
  assert.ok(zaPaye.monthlyNetPay < 45000);
  assert.ok(zaPaye.breakdown.length >= 3);

  // UK HMRC PAYE + Class 1 NI
  const ukPaye = calculatePayePayroll({
    grossPay: 60000,
    payFrequency: 'annual',
    schedule: 'uk_hmrc',
    preTaxDeductions: 0,
    includeSocialLevies: true,
  });
  assert.equal(ukPaye.marginalRatePct, 40);
  assert.ok(ukPaye.annualEmployeeSocial > 0);

  // US Federal Payroll + FICA
  const usPaye = calculatePayePayroll({
    grossPay: 120000,
    payFrequency: 'annual',
    schedule: 'us_federal',
    preTaxDeductions: 10000,
    includeSocialLevies: true,
  });
  assert.equal(usPaye.annualTaxable, 110000);
  assert.equal(usPaye.marginalRatePct, 24);

  // CIP & Corporate Tax (CIT)
  const cip = calculateCipAndCorporateTax({
    annualRevenue: 500000,
    operatingExpenses: 200000,
    cipCapitalInvestment: 100000,
    cipAllowanceRatePct: 50,
    corporateTaxRatePct: 27,
    priorProvisionalPaid: 30000,
    dividendDeclared: 40000,
    dividendWithholdingRatePct: 20,
  });
  assert.equal(cip.ebitdaProfit, 300000);
  assert.equal(cip.cipAllowanceDeduction, 50000);
  assert.equal(cip.cipRemainingDepreciableBase, 50000);
  assert.equal(cip.taxableCorporateIncome, 250000);
  assert.equal(cip.annualCorporateTax, 67500);
  assert.equal(cip.cipTaxShieldSavings, 13500); // 50,000 * 27%
  assert.equal(cip.firstProvisionalDue, 33750);
  assert.equal(cip.secondProvisionalDue, 33750);
  assert.equal(cip.netBalanceDueAfterProvisional, 37500);
  assert.equal(cip.dividendWithholdingTax, 8000);

  // Capital Gains Tax (CGT)
  const cgt = calculateCapitalGainsTax({
    proceeds: 250000,
    costBase: 110000,
    annualExclusion: 40000,
    inclusionRatePct: 40,
    marginalRatePct: 36,
  });
  assert.equal(cgt.grossGain, 140000);
  assert.equal(cgt.netGainAfterExclusion, 100000);
  assert.equal(cgt.taxableCapitalGain, 40000);
  assert.equal(cgt.estimatedCgt, 14400);
});

test('dashboardLayout: includes run_rate & currency_converter, normalizes legacy layouts, reorders & resizes', () => {
  assert.ok(DASHBOARD_WIDGET_CATALOG.some((w) => w.id === 'run_rate'));
  assert.ok(DASHBOARD_WIDGET_CATALOG.some((w) => w.id === 'currency_converter'));

  const normalized = normalizeDashboardLayout([
    { id: 'net_worth', visible: true, colSpan: 6, height: 'tall' },
  ]);
  assert.equal(normalized[0].id, 'net_worth');
  assert.equal(normalized[0].colSpan, 6);
  assert.equal(normalized[0].height, 'tall');
  assert.ok(normalized.some((w) => w.id === 'run_rate'));
  assert.ok(normalized.some((w) => w.id === 'currency_converter'));

  const defaults = createDefaultDashboardLayout();
  const reordered = reorderDashboardWidgets(defaults, 'recent_transactions', 'net_worth');
  assert.equal(reordered[0].id, 'recent_transactions');

  const moved = moveWidgetByDelta(defaults, 'net_worth', 1);
  assert.equal(moved[1].id, 'net_worth');

  const resized = resizeDashboardWidget(defaults, 'net_worth', { colSpan: 8, height: 'tall' });
  assert.equal(resized[0].colSpan, 8);
  assert.equal(resized[0].height, 'tall');

  assert.equal(snapDragDeltaToColSpan(4, 300, 1200, [4, 6, 8, 12]), 6);
});

test('clientPortal: authenticates via access code or invoice #, validates payments, and builds consolidated history', () => {
  const db = createSeedDatabase();
  const helios = db.clients.find((c) => c.id === 'cli_2')!;
  const code = generateClientPortalAccessCode(helios);
  assert.ok(code.startsWith('HEL-'));

  const authByCode = authenticatePortalClient({
    email: helios.email,
    accessCredential: code,
    clients: db.clients,
    invoices: db.invoices,
  });
  assert.equal(authByCode.ok, true);
  assert.equal(authByCode.client?.id, helios.id);

  const heliosInvoices = db.invoices.filter((i) => i.clientId === helios.id);
  const authByInv = authenticatePortalClient({
    email: helios.email,
    accessCredential: heliosInvoices[0].invoiceNumber,
    clients: db.clients,
    invoices: db.invoices,
  });
  assert.equal(authByInv.ok, true);

  const badAuth = authenticatePortalClient({
    email: helios.email,
    accessCredential: 'WRONG-0000',
    clients: db.clients,
    invoices: db.invoices,
  });
  assert.equal(badAuth.ok, false);

  const summary = calculateClientPortalSummary(heliosInvoices, '2026-11-20');
  assert.ok(summary.totalBilled > 0);
  assert.ok(summary.outstandingBalance > 0);

  const paymentValidation = validateOnlinePortalPayment({
    amount: 250,
    balanceDue: 1000,
    methodType: 'card',
    payerName: 'Elena Vance',
    accountLast4OrRef: '4242 4242 4242 4242',
  });
  assert.equal(paymentValidation.valid, true);
  assert.equal(paymentValidation.methodLabel, 'Online Card •••• 4242');

  const overpay = validateOnlinePortalPayment({
    amount: 1500,
    balanceDue: 1000,
    methodType: 'ach',
    payerName: 'Elena Vance',
    accountLast4OrRef: '9876',
  });
  assert.equal(overpay.valid, false);

  const allHistory = buildClientConsolidatedPaymentHistory(heliosInvoices, 'all');
  const completed = buildClientConsolidatedPaymentHistory(heliosInvoices, 'completed');
  const pending = buildClientConsolidatedPaymentHistory(heliosInvoices, 'pending');
  assert.ok(completed.length > 0);
  assert.ok(pending.length > 0);
  assert.equal(allHistory.length, completed.length + pending.length);
  assert.equal(allHistory[0].status, 'pending'); // Pending obligations ordered first
});

test('xeroExport: generates formula-safe CSV bundles and audit metrics', () => {
  const db = createSeedDatabase();
  const mappings = createDefaultXeroMappings(db.categories);
  assert.equal(mappings.length, db.categories.length);

  // Inject formula-like payload to ensure buildSafeCsv neutralizes CSV injection
  const trickyTx: Transaction = {
    id: 'tx_formula',
    budgetId: db.activeBudgetId,
    accountId: db.accounts[0].id,
    categoryId: 'cat_office',
    type: 'expense',
    status: 'actual',
    description: '=CMD("calc")',
    amount: 42,
    date: '2026-11-19',
    tagIds: [],
  };

  const bankCsv = buildXeroBankStatementCsv([trickyTx, ...db.transactions], db, mappings, '2026-11-20');
  assert.ok(bankCsv.headers.includes('*Date'));
  assert.ok(bankCsv.headers.includes('*Amount'));
  assert.ok(bankCsv.csv.includes("'=CMD"));

  const salesCsv = buildXeroSalesInvoicesCsv(db.invoices, db.clients, '205', '2026-11-20');
  assert.ok(salesCsv.rows.length > 0);
  assert.ok(salesCsv.headers.includes('*InvoiceNumber'));

  const billsCsv = buildXeroBillsCsv(db.receivedInvoices, mappings, '2026-11-20');
  assert.equal(billsCsv.rows.length, db.receivedInvoices.length);

  const coaCsv = buildXeroChartOfAccountsCsv(mappings, '2026-11-20');
  assert.equal(coaCsv.rows.length, mappings.length);

  const audit = calculateAccountantAuditSummary(db);
  assert.ok(audit.totalActualIncome > 0);
  assert.ok(audit.reconciledPct >= 0 && audit.reconciledPct <= 100);
  assert.ok(audit.accountsReceivableOpen > 0);
});

test('expenseCategorizer: learns from manual categorizations and corrections', () => {
  const db = createSeedDatabase();
  let rules = [...db.categoryLearningRules];

  rules = recordManualCategorization(rules, {
    description: 'AWS Kubernetes Cluster Production',
    categoryId: 'cat_software',
    type: 'expense',
    timestamp: '2026-11-20T10:00:00Z',
  });

  const suggestion = suggestCategoryFromHistory({
    description: 'AWS Kubernetes Staging Nodes',
    type: 'expense',
    categories: db.categories,
    transactions: db.transactions,
    learningRules: rules,
  });
  assert.ok(suggestion);
  assert.equal(suggestion.categoryId, 'cat_software');
  assert.ok(suggestion.confidence >= 60);

  // User corrects it to Office Supplies
  rules = recordManualCategorization(rules, {
    description: 'AWS Kubernetes Cluster Production',
    categoryId: 'cat_office',
    previousCategoryId: 'cat_software',
    type: 'expense',
    timestamp: '2026-11-20T10:05:00Z',
  });

  const corrected = suggestCategoryFromHistory({
    description: 'AWS Kubernetes Cluster Production',
    type: 'expense',
    categories: db.categories,
    transactions: db.transactions,
    learningRules: rules,
  });
  assert.ok(corrected);
  assert.equal(corrected.categoryId, 'cat_office');

  const fewShot = buildFewShotExamplesForAi({
    description: 'AWS Cluster',
    type: 'expense',
    categories: db.categories,
    transactions: db.transactions,
    learningRules: rules,
  });
  assert.ok(fewShot.length > 0);
});

test('tagAnalytics and inventoryAndBulkTax: tag filters/reports and bulk tax rate calculations', () => {
  const db = createSeedDatabase();
  assert.equal(normalizeTagName('  ##Client   Travel  '), 'Client Travel');

  const filteredAny = filterTransactionsByTags(db.transactions, ['tag_deductible'], 'any');
  assert.ok(filteredAny.length > 0);

  const report = calculateTagReport(db.transactions, db.tags, db.categories, false);
  assert.equal(report.rows.length, db.tags.length);

  const invItems = createSeedInventoryItems();
  const filteredInv = filterInventoryItems(invItems, 'hardware', 'product');
  assert.equal(filteredInv.length, 1);

  const line1 = buildInvoiceItemFromInventory(invItems[0], { quantity: 2 });
  const line2 = buildInvoiceItemFromInventory(invItems[4], { quantity: 1 });
  const bulkUpdated = applyBulkTaxRateToItems([line1, line2], 15);
  assert.equal(bulkUpdated[0].taxRate, 15);
  assert.equal(bulkUpdated[1].taxRate, 15);

  const breakdown = calculateLineItemTaxBreakdown(bulkUpdated, 15, 'exclusive');
  assert.equal(breakdown.effectiveTaxRatePct, 15);
  assert.equal(breakdown.hasMixedTaxRates, false);
  assert.equal(
    breakdown.total,
    Math.round((breakdown.subtotal + breakdown.taxAmount) * 100) / 100
  );
});
