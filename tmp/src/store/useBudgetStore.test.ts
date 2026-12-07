import test from 'node:test';
import assert from 'node:assert/strict';
import { useBudgetStore } from './useBudgetStore';

test('useBudgetStore manages budgets, transactions, preferences, and theme state', () => {
  const store = useBudgetStore;
  store.getState().factoryReset(true);

  const initialBudgets = store.getState().budgets.length;
  const newBudgetId = store.getState().addBudget({
    name: 'December 2026',
    year: 2026,
    month: 12,
    currency: 'USD',
    plannedIncome: 11000,
    plannedExpense: 6000,
  });

  assert.equal(store.getState().budgets.length, initialBudgets + 1);
  assert.equal(store.getState().db.activeBudgetId, newBudgetId);

  const txId = store.getState().addTransaction({
    budgetId: newBudgetId,
    accountId: store.getState().db.accounts[0].id,
    categoryId: store.getState().db.categories[0].id,
    type: 'expense',
    status: 'potential',
    description: 'Studio Monitor',
    amount: 299.5,
    date: '2026-12-05',
    tagIds: [],
  });

  const added = store.getState().transactions.find((t) => t.id === txId);
  assert.equal(added?.status, 'potential');
  assert.equal(added?.amount, 299.5);

  store.getState().confirmPotentialTransaction(txId);
  assert.equal(
    store.getState().transactions.find((t) => t.id === txId)?.status,
    'actual'
  );

  store.getState().setThemeMode('dark');
  assert.equal(store.getState().themeMode, 'dark');
  assert.equal(store.getState().settings.themeMode, 'dark');

  store.getState().setCurrency('EUR');
  assert.equal(store.getState().settings.currency, 'EUR');

  store.getState().setEdition('personal');
  assert.equal(store.getState().settings.edition, 'personal');

  // Cleanup back to defaults
  store.getState().factoryReset(true);
});

test('useBudgetStore exports formula-safe CSV from current transactions', () => {
  const store = useBudgetStore;
  store.getState().factoryReset(true);

  store.getState().addTransaction({
    budgetId: store.getState().db.activeBudgetId,
    accountId: store.getState().db.accounts[0].id,
    categoryId: 'cat_office',
    type: 'expense',
    status: 'actual',
    description: '=CMD|calc',
    amount: 42,
    date: '2026-11-19',
    tagIds: [],
  });

  const csv = store.getState().exportTransactionsToCsv({ download: false });
  assert.ok(csv.startsWith('Date,Description,Type,Status,Category,Account,Amount,Reconciled,Tags,Notes'));
  assert.ok(csv.includes("'=CMD|calc"));
  assert.ok(csv.includes('-42'));

  store.getState().factoryReset(true);
});

test('useBudgetStore manages business clients, invoices, payments, payables, and saved calculations', () => {
  const store = useBudgetStore;
  store.getState().factoryReset(true);

  const initialClients = store.getState().clients.length;
  assert.equal(initialClients, store.getState().db.clients.length);
  const clientId = store.getState().addClient({
    name: 'Meridian Analytics',
    contactName: 'Sam Rivera',
    email: 'ap@meridian.example',
    phone: '+1 555-0188',
    address: '100 Market St, San Francisco',
  });
  assert.ok(store.getState().db.clients.some((c) => c.id === clientId));
  assert.ok(store.getState().clients.some((c) => c.id === clientId));
  assert.equal(store.getState().clients.length, initialClients + 1);

  const invoiceId = store.getState().addInvoice({
    invoiceNumber: 'INV-2026-099',
    clientId,
    issueDate: '2026-11-20',
    dueDate: '2026-12-10',
    currency: 'USD',
    taxRate: 10,
    items: [{ id: 'it_1', description: 'Systems Audit', quantity: 2, unitPrice: 500 }],
    payments: [],
    status: 'sent',
  });

  // Total is 1000 + 10% tax = 1100; partial payment moves status to partially_paid
  store.getState().addInvoicePayment(invoiceId, {
    date: '2026-11-21',
    amount: 500,
    method: 'Wire Transfer',
  });
  assert.equal(
    store.getState().db.invoices.find((i) => i.id === invoiceId)?.status,
    'partially_paid'
  );

  // Remaining 600 moves status to paid
  store.getState().addInvoicePayment(invoiceId, {
    date: '2026-11-22',
    amount: 600,
    method: 'ACH Transfer',
  });
  assert.equal(store.getState().db.invoices.find((i) => i.id === invoiceId)?.status, 'paid');

  const rinvId = store.getState().addReceivedInvoice({
    vendorName: 'Cloud Vendor',
    invoiceNumber: 'CV-101',
    issueDate: '2026-11-20',
    dueDate: '2026-12-01',
    amount: 250,
    taxAmount: 20,
    currency: 'USD',
    paid: false,
    categoryId: 'cat_software',
  });
  assert.equal(store.getState().db.receivedInvoices.find((r) => r.id === rinvId)?.paid, false);
  store.getState().toggleReceivedInvoicePaid(rinvId);
  assert.equal(store.getState().db.receivedInvoices.find((r) => r.id === rinvId)?.paid, true);

  const calcId = store.getState().saveCalculation({
    toolType: 'vat_gst',
    title: 'VAT Check',
    summary: '15% exclusive',
    inputsJson: '{}',
    resultValue: '$115.00',
  });
  assert.ok(store.getState().db.savedCalculations.some((c) => c.id === calcId));

  store.getState().factoryReset(true);
});

test('useBudgetStore manages recurring templates slice and quick-add application with intervals', () => {
  const store = useBudgetStore;
  store.getState().factoryReset(true);

  const initialTplCount = store.getState().recurringTemplates.length;
  assert.equal(initialTplCount, store.getState().db.recurringTemplates.length);

  const tplId = store.getState().addRecurringTemplate({
    label: 'Monthly Coworking Desk',
    description: 'Flex Coworking Membership',
    type: 'expense',
    amount: 450,
    categoryId: 'cat_office',
    accountId: store.getState().db.accounts[0].id,
    interval: 1,
    unit: 'month',
  });

  assert.equal(store.getState().recurringTemplates.length, initialTplCount + 1);
  assert.equal(store.getState().db.recurringTemplates.length, initialTplCount + 1);
  const created = store.getState().recurringTemplates.find((t) => t.id === tplId);
  assert.equal(created?.interval, 1);
  assert.equal(created?.unit, 'month');

  store.getState().updateRecurringTemplate({
    ...created!,
    amount: 475,
    interval: 2,
    unit: 'week',
  });
  const updated = store.getState().recurringTemplates.find((t) => t.id === tplId);
  assert.equal(updated?.amount, 475);
  assert.equal(updated?.interval, 2);
  assert.equal(updated?.unit, 'week');

  // Quick-add into active budget + schedule recurring rule
  const initialTxCount = store.getState().transactions.length;
  const initialRuleCount = store.getState().db.recurringRules.length;
  const txId = store.getState().applyRecurringTemplate(tplId, {
    date: '2026-11-22',
    alsoCreateRule: true,
  });

  assert.ok(txId);
  assert.equal(store.getState().transactions.length, initialTxCount + 1);
  const loggedTx = store.getState().transactions.find((t) => t.id === txId);
  assert.equal(loggedTx?.description, 'Flex Coworking Membership');
  assert.equal(loggedTx?.amount, 475);
  assert.equal(loggedTx?.budgetId, store.getState().db.activeBudgetId);

  assert.equal(store.getState().db.recurringRules.length, initialRuleCount + 1);
  const newRule = store.getState().db.recurringRules.find((r) => r.id === loggedTx?.recurringRuleId);
  assert.ok(newRule);
  assert.equal(newRule.interval, 2);
  assert.equal(newRule.unit, 'week');

  store.getState().deleteRecurringTemplate(tplId);
  assert.equal(store.getState().recurringTemplates.length, initialTplCount);
  assert.equal(store.getState().db.recurringTemplates.length, initialTplCount);

  store.getState().factoryReset(true);
});

test('useBudgetStore manages savings goals, contributions, credit cards, and loans', () => {
  const store = useBudgetStore;
  store.getState().factoryReset(true);

  const initialGoalCount = store.getState().savingsGoals.length;
  assert.equal(initialGoalCount, store.getState().db.savingsGoals.length);
  const goalId = store.getState().addSavingsGoal({
    name: 'Home Down Payment',
    targetAmount: 20000,
    currentAmount: 5000,
    targetDate: '2028-01-01',
  });
  assert.equal(store.getState().db.savingsGoals.length, initialGoalCount + 1);
  assert.equal(store.getState().savingsGoals.length, initialGoalCount + 1);

  const contribId = store.getState().logSavingsContribution(goalId, {
    date: '2026-11-21',
    amount: 750,
    note: 'Bonus deposit',
  });
  assert.ok(contribId);
  const afterContrib = store.getState().savingsGoals.find((g) => g.id === goalId);
  assert.equal(afterContrib?.currentAmount, 5750);
  assert.equal(afterContrib?.contributions.length, 1);

  store.getState().deleteSavingsContribution(goalId, contribId!);
  const afterDeleteContrib = store.getState().savingsGoals.find((g) => g.id === goalId);
  assert.equal(afterDeleteContrib?.currentAmount, 5000);
  assert.equal(afterDeleteContrib?.contributions.length, 0);

  store.getState().deleteSavingsGoal(goalId);
  assert.equal(store.getState().db.savingsGoals.length, initialGoalCount);
  assert.equal(store.getState().savingsGoals.length, initialGoalCount);

  const initialCards = store.getState().db.creditCards.length;
  const cardId = store.getState().addCreditCard({
    name: 'Travel Rewards Card',
    issuer: 'Capital One',
    last4: '4321',
    balance: 2400,
    creditLimit: 10000,
    apr: 23.99,
    statementDay: 20,
    dueDay: 15,
  });
  assert.equal(store.getState().db.creditCards.length, initialCards + 1);

  const initialLoans = store.getState().db.loans.length;
  const loanId = store.getState().addLoan({
    name: 'Graduate Student Loan',
    lender: 'SoFi',
    originalPrincipal: 12000,
    remainingBalance: 9500,
    interestRate: 6.25,
    termMonths: 48,
    monthlyPayment: 230,
    startDate: '2025-09-01',
  });
  assert.equal(store.getState().db.loans.length, initialLoans + 1);

  store.getState().deleteCreditCard(cardId);
  store.getState().deleteLoan(loanId);
  assert.equal(store.getState().db.creditCards.length, initialCards);
  assert.equal(store.getState().db.loans.length, initialLoans);

  store.getState().factoryReset(true);
});

test('useBudgetStore batch-updates reconciled status via setTransactionsReconciled', () => {
  const store = useBudgetStore;
  store.getState().factoryReset(true);

  const pendingTxs = store
    .getState()
    .transactions.filter((t) => t.status === 'actual' && !t.reconciled);
  assert.ok(pendingTxs.length >= 2);
  const targetIds = pendingTxs.slice(0, 2).map((t) => t.id);

  store.getState().setTransactionsReconciled(targetIds, true);
  for (const id of targetIds) {
    assert.equal(store.getState().transactions.find((t) => t.id === id)?.reconciled, true);
    assert.equal(store.getState().db.transactions.find((t) => t.id === id)?.reconciled, true);
  }

  store.getState().setTransactionsReconciled([targetIds[0]], false);
  assert.equal(store.getState().transactions.find((t) => t.id === targetIds[0])?.reconciled, false);
  assert.equal(store.getState().transactions.find((t) => t.id === targetIds[1])?.reconciled, true);

  store.getState().factoryReset(true);
});

test('useBudgetStore schedules recurring invoices and automatically generates due invoices in the ledger store', () => {
  const store = useBudgetStore;
  store.getState().factoryReset(true);

  const initialInvoiceCount = store.getState().db.invoices.length;
  const initialTxCount = store.getState().transactions.length;
  const clientId = store.getState().clients[0].id;

  const scheduleId = store.getState().addRecurringInvoiceSchedule({
    title: 'Monthly DevOps Advisory Retainer',
    clientId,
    currency: 'USD',
    taxRate: 10,
    taxMode: 'exclusive',
    items: [
      {
        id: 'sch_item_1',
        description: 'Monthly DevOps Retainer',
        quantity: 1,
        unitPrice: 2000,
      },
    ],
    notes: 'Auto-scheduled monthly invoice',
    interval: 1,
    unit: 'month',
    nextIssueDate: '2026-11-15',
    dueDaysOffset: 15,
    autoLogToLedger: true,
    ledgerAccountId: 'acc_business',
    ledgerCategoryId: 'cat_retainer',
    ledgerTransactionStatus: 'actual',
    invoiceStatus: 'sent',
    active: true,
  });

  // Process due recurring invoices as of 2026-11-22 -> should generate the 2026-11-15 occurrence and advance nextIssueDate to 2026-12-15
  const gen1 = store.getState().processDueRecurringInvoices('2026-11-22');
  assert.equal(gen1.generatedInvoiceIds.length, 1);
  assert.equal(gen1.generatedTransactionIds.length, 1);
  assert.equal(store.getState().db.invoices.length, initialInvoiceCount + 1);
  assert.equal(store.getState().transactions.length, initialTxCount + 1);

  const generatedInvoice = store
    .getState()
    .db.invoices.find((i) => i.id === gen1.generatedInvoiceIds[0]);
  assert.ok(generatedInvoice);
  assert.equal(generatedInvoice.recurringScheduleId, scheduleId);
  assert.equal(generatedInvoice.issueDate, '2026-11-15');
  assert.equal(generatedInvoice.dueDate, '2026-11-30');

  const generatedTx = store
    .getState()
    .transactions.find((t) => t.id === gen1.generatedTransactionIds[0]);
  assert.ok(generatedTx);
  assert.equal(generatedTx.type, 'income');
  assert.equal(generatedTx.status, 'actual');
  // 2000 + 10% tax = 2200
  assert.equal(generatedTx.amount, 2200);
  assert.equal(generatedTx.date, '2026-11-15');
  assert.ok(generatedTx.description.includes('Monthly DevOps Advisory Retainer'));

  const updatedSchedule = store
    .getState()
    .recurringInvoiceSchedules.find((s) => s.id === scheduleId);
  assert.equal(updatedSchedule?.nextIssueDate, '2026-12-15');
  assert.equal(updatedSchedule?.generatedCount, 1);

  // Calling again on the same date should not duplicate
  const genDuplicateCheck = store.getState().processDueRecurringInvoices('2026-11-22');
  assert.equal(genDuplicateCheck.generatedInvoiceIds.length, 0);

  store.getState().factoryReset(true);
});

test('useBudgetStore manages custom invoice templates and safe HTML/CSS customizations', async () => {
  const {
    DEFAULT_INVOICE_CUSTOMIZATION,
    buildInvoiceVariableContext,
    interpolateInvoiceVariables,
    parseSafeHtmlToAst,
    parseSafeScopedCss,
  } = await import('../domain/invoiceCustomizations');

  const store = useBudgetStore;
  store.getState().factoryReset(true);

  const initialTemplates = store.getState().invoiceTemplates.length;
  const tplId = store.getState().addInvoiceTemplate({
    name: 'Custom Branded Studio Template',
    description: 'Includes custom HTML header and scoped CSS',
    defaultTaxRate: 8.5,
    defaultDueDays: 20,
    defaultNotes: 'Thank you for your business.',
    customization: {
      ...DEFAULT_INVOICE_CUSTOMIZATION,
      layoutStyle: 'modern_split',
      brandColor: '#047857',
      headerTitle: 'COMMERCIAL INVOICE',
      customHeaderHtml:
        '<div class="custom-banner">Client: <strong>{{clientName}}</strong><script>alert(1)</script><a href="javascript:alert(2)" onclick="evil()">bad</a></div>',
      customCss:
        '.custom-banner { background-color: #ecfdf5; color: #047857; padding: 8px; }\n.bad { background: url(https://evil.example/track); }',
    },
  });

  assert.equal(store.getState().invoiceTemplates.length, initialTemplates + 1);

  const ctx = buildInvoiceVariableContext({
    companyProfile: store.getState().db.companyProfile,
    client: store.getState().clients[0],
    invoiceNumber: 'INV-2026-077',
    issueDate: '2026-11-22',
    dueDate: '2026-12-12',
    currency: 'USD',
    subtotal: 1000,
    taxAmount: 85,
    total: 1085,
  });

  const tpl = store.getState().invoiceTemplates.find((t) => t.id === tplId)!;
  const interpolated = interpolateInvoiceVariables(tpl.customization.customHeaderHtml, ctx);
  assert.ok(interpolated.includes('Northstar Labs Inc.'));

  const ast = parseSafeHtmlToAst(interpolated);
  assert.equal(ast.length, 1);
  const rootNode = ast[0];
  assert.equal(rootNode.type, 'element');
  if (rootNode.type === 'element') {
    assert.equal(rootNode.tag, 'div');
    assert.equal(rootNode.attrs.className, 'custom-banner');
    // Ensure <script> tag and its contents were completely dropped
    const serialized = JSON.stringify(rootNode);
    assert.ok(!serialized.includes('alert(1)'));
    assert.ok(!serialized.includes('javascript:'));
    assert.ok(!serialized.includes('onclick'));
  }

  const scopedCss = parseSafeScopedCss(tpl.customization.customCss);
  assert.equal(scopedCss.selectors['.custom-banner']?.backgroundColor, '#ecfdf5');
  assert.equal(scopedCss.selectors['.custom-banner']?.color, '#047857');
  // Ensure url(...) CSS rule was blocked
  assert.equal(scopedCss.selectors['.bad'], undefined);

  store.getState().deleteInvoiceTemplate(tplId);
  assert.equal(store.getState().invoiceTemplates.length, initialTemplates);
  store.getState().factoryReset(true);
});

test('useBudgetStore manages recurring bills auto-logging, milestones, receipt attachments, and full audit CSV export', () => {
  const store = useBudgetStore;
  store.getState().factoryReset(true);

  const initialTxCount = store.getState().transactions.length;
  const dueRes = store.getState().processDueRecurringBills('2026-11-23');
  assert.equal(dueRes.loggedBillIds.length, 2);
  assert.equal(store.getState().transactions.length, initialTxCount + 2);

  // Idempotent replay
  const secondDueRes = store.getState().processDueRecurringBills('2026-11-23');
  assert.equal(secondDueRes.loggedBillIds.length, 0);

  // Add a new recurring utility bill and log now
  const billId = store.getState().addRecurringBill({
    name: 'Cloudflare Pro Plan',
    vendor: 'Cloudflare Inc.',
    kind: 'subscription',
    amount: 25,
    currency: 'USD',
    frequency: 'monthly',
    billingDay: 24,
    nextDueDate: '2026-11-24',
    accountId: 'acc_business',
    categoryId: 'cat_software',
    autoLogToLedger: true,
    active: true,
  });
  const manualTxId = store.getState().logRecurringBillNow(billId, '2026-11-24');
  assert.ok(manualTxId);
  const loggedBill = store.getState().recurringBills.find((b) => b.id === billId);
  assert.equal(loggedBill?.nextDueDate, '2026-12-24');
  assert.equal(loggedBill?.loggedCount, 1);

  // Receipt attachment sanitization
  const attId = store.getState().addAttachment({
    transactionId: manualTxId!,
    fileName: '../receipt_scan.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 12040,
    dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
  });
  const savedAtt = store.getState().db.attachments.find((a) => a.id === attId);
  assert.equal(savedAtt?.fileName, 'receipt_scan.jpg');
  assert.ok(savedAtt?.dataUrl?.startsWith('data:image/jpeg;base64,'));

  // Milestones CRUD
  const msId = store.getState().addMilestone({
    budgetId: store.getState().db.activeBudgetId,
    title: 'Year-End Reserve Checkpoint',
    targetDate: '2026-11-30',
    kind: 'savings_target',
    targetAmount: 25000,
    completed: false,
  });
  store.getState().toggleMilestoneCompleted(msId);
  assert.equal(store.getState().milestones.find((m) => m.id === msId)?.completed, true);

  // Full audit CSV
  const audit = store.getState().exportFullLedgerAuditCsv({ download: false });
  assert.ok(audit.rowCount >= store.getState().transactions.length);
  assert.ok(audit.csv.includes('Cloudflare Inc. -- Cloudflare Pro Plan'));

  store.getState().factoryReset(true);
});

test('useBudgetStore manages category alert thresholds, alert acknowledgments, Kanban stage moves, and reminder counters', () => {
  const store = useBudgetStore;
  store.getState().factoryReset(true);

  const activeBudgetId = store.getState().db.activeBudgetId;
  store.getState().upsertCategoryLimit(activeBudgetId, 'cat_utilities', 250, 75);
  const utilLimit = store
    .getState()
    .db.categoryLimits.find((l) => l.budgetId === activeBudgetId && l.categoryId === 'cat_utilities');
  assert.ok(utilLimit);
  assert.equal(utilLimit.limitAmount, 250);
  assert.equal(utilLimit.alertThresholdPct, 75);

  store.getState().acknowledgeBudgetAlert('budget_2026_11:cat_housing:threshold_warning:t85');
  assert.ok(
    store
      .getState()
      .settings.budgetAlerts?.acknowledgedAlertKeys.includes(
        'budget_2026_11:cat_housing:threshold_warning:t85'
      )
  );
  store.getState().clearAcknowledgedBudgetAlerts();
  assert.equal(store.getState().settings.budgetAlerts?.acknowledgedAlertKeys.length, 0);

  // Move INV-2026-044 ('inv_out_8') from 'sent' -> 'viewed' and resend reminder twice
  store.getState().moveInvoicePipelineStage('inv_out_8', 'viewed', '2026-11-23');
  const afterMove = store.getState().db.invoices.find((i) => i.id === 'inv_out_8');
  assert.equal(afterMove?.status, 'viewed');
  assert.equal(afterMove?.viewedAt, '2026-11-23');

  store.getState().recordInvoiceReminder('inv_out_8', '2026-11-23');
  store.getState().recordInvoiceReminder('inv_out_8', '2026-11-23');
  const afterRemind = store.getState().db.invoices.find((i) => i.id === 'inv_out_8');
  assert.equal(afterRemind?.lastReminderSentAt, '2026-11-23');
  assert.equal(afterRemind?.reminderCount, 2);

  store.getState().factoryReset(true);
});

