import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateMathExpression } from './mathExpression';
import { FeatureGateService, ALL_FEATURE_FLAGS } from './featureFlags';
import {
  calculateBudgetSummary,
  evaluateCategoryLimits,
  calculateAccountBalance,
  expandRecurringRules,
  calculateCashFlowProjection,
  calculateLoanAmortization,
  calculateCompoundInterest,
  simulateDebtPayoff,
  compareDebtStrategies,
  calculateProgressiveTax,
  calculateVatGst,
  calculateBillSplit,
  calculateInvoiceTotals,
  calculateInvoiceDraftTotals,
  convertCurrency,
  buildMonthlyCategoryTrends,
} from './financeEngine';
import { createSeedDatabase } from '../store/seedData';
import {
  buildMonthlyCalendar,
  buildSampleBankStatementCsv,
  parseBankStatementFile,
  suggestStatementMatches,
} from './reconciliationAndCalendar';
import {
  sanitizeCsvCell,
  buildSafeCsv,
  sanitizeFileName,
  hashPinV2,
  verifyPinV2,
  validateBackupPayload,
} from './securityAndExport';
import type { Account, Invoice, RecurringRule, Transaction, Transfer } from './types';

test('mathExpression evaluates arithmetic expressions safely', () => {
  assert.equal(evaluateMathExpression('120 + 45.5 * 2').value, 211);
  assert.equal(evaluateMathExpression('(100 + 50) / 3').value, 50);
  assert.equal(evaluateMathExpression('1,250.25 - 50.25').value, 1200);
  assert.equal(evaluateMathExpression('10 / 0').valid, false);
  assert.equal(evaluateMathExpression('alert(1)').valid, false);
  assert.equal(evaluateMathExpression('').valid, false);
});

test('FeatureGateService enforces edition gating across all 15 flags', () => {
  assert.equal(ALL_FEATURE_FLAGS.length, 15);
  assert.equal(FeatureGateService.getActiveFlags('combined').length, 15);

  // Personal edition blocks business-only workflows
  assert.equal(FeatureGateService.isEnabled('personal', 'personalBudgets'), true);
  assert.equal(FeatureGateService.isEnabled('personal', 'debtPayoff'), true);
  assert.equal(FeatureGateService.isEnabled('personal', 'emergencyFund'), true);
  assert.equal(FeatureGateService.isEnabled('personal', 'invoicingPayables'), false);
  assert.equal(FeatureGateService.isEnabled('personal', 'bankReconciliation'), false);
  assert.equal(FeatureGateService.isEnabled('personal', 'taxEstimation'), false);
  assert.equal(FeatureGateService.isEnabled('personal', 'billSplitting'), false);

  // Business edition blocks personal-only workflows
  assert.equal(FeatureGateService.isEnabled('business', 'invoicingPayables'), true);
  assert.equal(FeatureGateService.isEnabled('business', 'bankReconciliation'), true);
  assert.equal(FeatureGateService.isEnabled('business', 'taxEstimation'), true);
  assert.equal(FeatureGateService.isEnabled('business', 'personalBudgets'), false);
  assert.equal(FeatureGateService.isEnabled('business', 'debtPayoff'), false);
  assert.equal(FeatureGateService.isEnabled('business', 'savingsGoals'), false);
});

test('calculateBudgetSummary handles actual, potential, past-due, and splits', () => {
  const txs: Transaction[] = [
    {
      id: 't1',
      budgetId: 'b1',
      accountId: 'a1',
      categoryId: 'inc1',
      type: 'income',
      status: 'actual',
      description: 'Salary',
      amount: 5000,
      date: '2026-11-01',
      tagIds: [],
    },
    {
      id: 't2',
      budgetId: 'b1',
      accountId: 'a1',
      categoryId: 'exp1',
      type: 'expense',
      status: 'actual',
      description: 'Split Shopping',
      amount: 300,
      date: '2026-11-05',
      tagIds: [],
      splits: [
        { id: 's1', categoryId: 'cat_food', amount: 200 },
        { id: 's2', categoryId: 'cat_home', amount: 100 },
      ],
    },
    {
      id: 't3',
      budgetId: 'b1',
      accountId: 'a1',
      categoryId: 'cat_food',
      type: 'expense',
      status: 'potential',
      description: 'Past-Due Potential Dinner',
      amount: 120,
      date: '2026-11-10',
      tagIds: [],
    },
  ];

  const summary = calculateBudgetSummary(txs, '2026-11-20');
  assert.equal(summary.actualIncome, 5000);
  assert.equal(summary.actualExpense, 300);
  assert.equal(summary.actualNet, 4700);
  assert.equal(summary.potentialExpense, 120);
  assert.equal(summary.projectedNet, 4580);
  assert.equal(summary.pastDuePotentialCount, 1);
  assert.equal(summary.categoryTotals['cat_food'], 200);
  assert.equal(summary.categoryTotals['cat_home'], 100);

  const limits = evaluateCategoryLimits(
    [{ id: 'l1', budgetId: 'b1', categoryId: 'cat_food', limitAmount: 180 }],
    summary.categoryTotals
  );
  assert.equal(limits[0].status, 'exceeded');
  assert.equal(limits[0].remaining, -20);
});

test('calculateAccountBalance includes actual transactions and inter-account transfers', () => {
  const acc: Account = {
    id: 'a1',
    name: 'Checking',
    institution: 'Bank',
    type: 'checking',
    currency: 'USD',
    openingBalance: 1000,
  };
  const txs: Transaction[] = [
    {
      id: 't1',
      budgetId: 'b1',
      accountId: 'a1',
      categoryId: 'c1',
      type: 'income',
      status: 'actual',
      description: 'Deposit',
      amount: 500,
      date: '2026-11-02',
      tagIds: [],
    },
    {
      id: 't2',
      budgetId: 'b1',
      accountId: 'a1',
      categoryId: 'c2',
      type: 'expense',
      status: 'potential',
      description: 'Pending not counted',
      amount: 400,
      date: '2026-11-05',
      tagIds: [],
    },
  ];
  const transfers: Transfer[] = [
    { id: 'tr1', fromAccountId: 'a1', toAccountId: 'a2', amount: 250, date: '2026-11-03', note: 'Save' },
  ];
  assert.equal(calculateAccountBalance(acc, txs, transfers), 1250);
});

test('expandRecurringRules and cash-flow projections respect overrides', () => {
  const rules: RecurringRule[] = [
    {
      id: 'r1',
      description: 'Rent',
      type: 'expense',
      amount: 1500,
      categoryId: 'cat_housing',
      accountId: 'a1',
      interval: 1,
      unit: 'month',
      startDate: '2026-11-01',
      active: true,
    },
    {
      id: 'r2',
      description: 'Salary',
      type: 'income',
      amount: 4000,
      categoryId: 'cat_salary',
      accountId: 'a1',
      interval: 1,
      unit: 'month',
      startDate: '2026-11-01',
      active: true,
    },
  ];
  const overrides = [
    { id: 'o1', ruleId: 'r1', occurrenceDate: '2026-12-01', amount: 1600 },
  ];

  const occs = expandRecurringRules(rules, overrides, '2026-11-01', '2027-01-31');
  const decRent = occs.find((o) => o.ruleId === 'r1' && o.date === '2026-12-01');
  assert.equal(decRent?.amount, 1600);
  assert.equal(decRent?.overridden, true);

  const projection = calculateCashFlowProjection(5000, rules, overrides, [], 3, '2026-11');
  assert.equal(projection.length, 3);
  assert.equal(projection[0].endingBalance, 7500);
  assert.equal(projection[1].endingBalance, 9900); // 4000 - 1600 = +2400
  assert.equal(projection[2].endingBalance, 12400);
});

test('debt payoff avalanche saves interest vs snowball and respects payoff order', () => {
  const debts = [
    { id: 'd1', name: 'Small Low APR', balance: 1200, apr: 6, minPayment: 60 },
    { id: 'd2', name: 'High APR Card', balance: 4000, apr: 24, minPayment: 120 },
  ];
  const snowball = simulateDebtPayoff(debts, 300, 'snowball');
  const avalanche = simulateDebtPayoff(debts, 300, 'avalanche');

  assert.equal(snowball.payoffOrder[0].name, 'Small Low APR');
  assert.equal(avalanche.payoffOrder[0].name, 'High APR Card');
  assert.ok(avalanche.totalInterestPaid < snowball.totalInterestPaid);
});

test('calculators: amortization, compound interest, tax, VAT/GST, bill split, currency, invoices', () => {
  const amort = calculateLoanAmortization(10000, 6, 12);
  assert.equal(amort.schedule.length, 12);
  assert.equal(amort.schedule[11].balance, 0);
  assert.ok(amort.monthlyPayment > 860 && amort.monthlyPayment < 861);

  const comp = calculateCompoundInterest(1000, 100, 6, 2);
  assert.equal(comp.yearlyBreakdown.length, 2);
  assert.ok(comp.futureValue > comp.totalContributions);

  const tax = calculateProgressiveTax(100000, 14600);
  assert.equal(tax.taxableIncome, 85400);
  assert.ok(tax.totalTax > 13000 && tax.totalTax < 15000);
  assert.equal(tax.marginalRatePct, 22);

  const vatEx = calculateVatGst(100, 15, 'exclusive');
  assert.equal(vatEx.taxAmount, 15);
  assert.equal(vatEx.grossAmount, 115);

  const vatIn = calculateVatGst(115, 15, 'inclusive');
  assert.equal(vatIn.netAmount, 100);
  assert.equal(vatIn.taxAmount, 15);

  const splitEq = calculateBillSplit(100, 'equal', [
    { id: 'p1', name: 'A', value: 0 },
    { id: 'p2', name: 'B', value: 0 },
    { id: 'p3', name: 'C', value: 0 },
  ]);
  assert.equal(splitEq.valid, true);
  assert.equal(
    Math.round(splitEq.shares.reduce((s, sh) => s + sh.amount, 0) * 100) / 100,
    100
  );

  assert.equal(convertCurrency(100, 'USD', 'EUR'), 92);

  const inv: Invoice = {
    id: 'i1',
    invoiceNumber: 'INV-1',
    clientId: 'c1',
    issueDate: '2026-11-01',
    dueDate: '2026-11-30',
    currency: 'USD',
    taxRate: 10,
    items: [{ id: 'it1', description: 'Consulting', quantity: 10, unitPrice: 150 }],
    payments: [{ id: 'pay1', date: '2026-11-10', amount: 500, method: 'Wire' }],
    status: 'partially_paid',
  };
  const totals = calculateInvoiceTotals(inv);
  assert.equal(totals.subtotal, 1500);
  assert.equal(totals.taxAmount, 150);
  assert.equal(totals.total, 1650);
  assert.equal(totals.balanceDue, 1150);
});

test('security: CSV formula sanitization, filename sanitization, PBKDF2 PIN v2, and backup validation', async () => {
  assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(sanitizeCsvCell('+cmd|calc'), "'+cmd|calc");
  assert.equal(sanitizeCsvCell('-10+2'), "'-10+2");
  assert.equal(sanitizeCsvCell('@HYPERLINK'), "'@HYPERLINK");
  assert.ok(buildSafeCsv(['Name', 'Formula'], [['Safe', '=1+1']]).includes("'=1+1"));

  assert.equal(sanitizeFileName('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeFileName('budget 2026.csv'), 'budget_2026.csv');

  const hash = await hashPinV2('4829');
  assert.ok(hash.startsWith('v2:'));
  assert.equal(await verifyPinV2('4829', hash), true);
  assert.equal(await verifyPinV2('9999', hash), false);

  const invalidBackup = validateBackupPayload('{"schemaVersion": 999}');
  assert.equal(invalidBackup.valid, false);
  const brokenFk = validateBackupPayload(
    JSON.stringify({
      schemaVersion: 29,
      budgets: [{ id: 'b1' }],
      categories: [{ id: 'c1' }],
      accounts: [{ id: 'a1' }],
      recurringRules: [],
      clients: [],
      invoices: [],
      transactions: [{ id: 't1', budgetId: 'MISSING', accountId: 'a1', categoryId: 'c1', description: 'Bad' }],
    })
  );
  assert.equal(brokenFk.valid, false);
});

test('buildMonthlyCategoryTrends aggregates multi-month expenses by category including splits', () => {
  const db = createSeedDatabase();
  const actualOnly = buildMonthlyCategoryTrends(db, false);

  assert.equal(actualOnly.rows.length, 3);
  assert.equal(actualOnly.rows[0].month, 'Sep 26');
  assert.equal(actualOnly.rows[1].month, 'Oct 26');
  assert.equal(actualOnly.rows[2].month, 'Nov 26');
  // Nov 26 includes split transaction ($390 groceries + $95 office) + $396.25 groceries = $786.25
  assert.equal(actualOnly.rows[2]['cat_groceries'], 786.25);
  assert.equal(actualOnly.rows[2]['cat_office'], 95);

  const withPotential = buildMonthlyCategoryTrends(db, true);
  // Nov 26 potential adds $320 office + $290 health
  assert.equal(withPotential.rows[2]['cat_office'], 415);
  assert.equal(withPotential.rows[2]['cat_health'], 290);
});

test('calculateInvoiceDraftTotals handles exclusive and inclusive VAT/GST line items', () => {
  const items = [
    { id: '1', description: 'Advisory', quantity: 2, unitPrice: 500 },
    { id: '2', description: 'Audit', quantity: 1, unitPrice: 150 },
  ];

  // Exclusive: subtotal 1150, 15% VAT = 172.50, total = 1322.50
  const ex = calculateInvoiceDraftTotals(items, 15, 'exclusive');
  assert.equal(ex.subtotal, 1150);
  assert.equal(ex.taxAmount, 172.5);
  assert.equal(ex.total, 1322.5);

  // Inclusive: gross 1150 at 15% VAT => net 1000, tax 150, total 1150
  const inc = calculateInvoiceDraftTotals(items, 15, 'inclusive');
  assert.equal(inc.subtotal, 1000);
  assert.equal(inc.taxAmount, 150);
  assert.equal(inc.total, 1150);
});

test('compareDebtStrategies produces Snowball vs Avalanche comparison and balance trajectory', () => {
  const debts = [
    { id: 'd1', name: 'Low APR Small Loan', balance: 1500, apr: 5.0, minPayment: 75 },
    { id: 'd2', name: 'High APR Credit Card', balance: 4200, apr: 24.99, minPayment: 125 },
  ];

  const cmp = compareDebtStrategies(debts, 250);
  assert.equal(cmp.totalPrincipal, 5700);
  assert.equal(cmp.totalMinPayment, 200);
  assert.ok(cmp.weightedAvgApr > 19 && cmp.weightedAvgApr < 21);
  assert.equal(cmp.recommendedStrategy, 'avalanche');
  assert.ok(cmp.interestSavedByAvalanche > 0);
  assert.equal(cmp.snowball.payoffOrder[0].name, 'Low APR Small Loan');
  assert.equal(cmp.avalanche.payoffOrder[0].name, 'High APR Credit Card');
  assert.ok(cmp.chartData.length > 2);
  assert.equal(cmp.chartData[0].snowball, 5700);
  assert.equal(cmp.chartData[cmp.chartData.length - 1].avalanche, 0);
});

test('parseBankStatementFile parses CSV (Amount & Debit/Credit) and OFX/QFX statements', () => {
  const csv = [
    'Date,Description,Amount,Reference',
    '2026-11-01,"Apartment Lease -- November",-2200.00,CHK-101',
    '11/03/2026,Monthly Net Salary,"$6,400.00",ACH-882',
    '2026-11-19,"Bank Wire Fee",(14.50),FEE-11',
  ].join('\n');

  const parsedCsv = parseBankStatementFile(csv, 'checking.csv');
  assert.equal(parsedCsv.format, 'csv');
  assert.equal(parsedCsv.errors.length, 0);
  assert.equal(parsedCsv.lines.length, 3);
  assert.equal(parsedCsv.lines[0].amount, -2200);
  assert.equal(parsedCsv.lines[1].date, '2026-11-03');
  assert.equal(parsedCsv.lines[1].amount, 6400);
  assert.equal(parsedCsv.lines[2].amount, -14.5);

  const debitCreditCsv = [
    'Posted Date,Payee,Debit,Credit',
    '2026-11-08,Coffee Roasters,18.75,',
    '2026-11-10,Client Wire,,1250.00',
  ].join('\n');
  const parsedDC = parseBankStatementFile(debitCreditCsv, 'dc.csv');
  assert.equal(parsedDC.lines.length, 2);
  assert.equal(parsedDC.lines[0].amount, -18.75);
  assert.equal(parsedDC.lines[1].amount, 1250);

  const ofx = `
    <OFX>
      <STMTTRN>
        <DTPOSTED>20261112120000
        <TRNAMT>-185.00
        <FITID>FIT901
        <NAME>Utilities & Fiber
      </STMTTRN>
      <STMTTRN>
        <DTPOSTED>20261115120000
        <TRNAMT>4800.00
        <FITID>FIT902
        <NAME>Retainer Deposit
      </STMTTRN>
    </OFX>
  `;
  const parsedOfx = parseBankStatementFile(ofx, 'export.ofx');
  assert.equal(parsedOfx.format, 'ofx');
  assert.equal(parsedOfx.lines.length, 2);
  assert.equal(parsedOfx.lines[0].date, '2026-11-12');
  assert.equal(parsedOfx.lines[0].amount, -185);
  assert.equal(parsedOfx.lines[1].amount, 4800);
});

test('suggestStatementMatches pairs bank lines to account ledger without double-matching', () => {
  const db = createSeedDatabase();
  const primaryId = db.accounts[0].id;
  const accountTxs = db.transactions.filter((t) => t.accountId === primaryId && t.status === 'actual');
  const sampleCsv = buildSampleBankStatementCsv(accountTxs);
  const parsed = parseBankStatementFile(sampleCsv, 'sample.csv');

  const matches = suggestStatementMatches(parsed.lines, accountTxs);
  const matchedIds = Object.values(matches).filter((id): id is string => Boolean(id));

  assert.equal(matchedIds.length, Math.min(5, accountTxs.length));
  assert.equal(new Set(matchedIds).size, matchedIds.length);
  const feeLine = parsed.lines.find((l) => l.description.includes('Monthly Wire'));
  assert.ok(feeLine);
  assert.equal(matches[feeLine.id], null);
});

test('buildMonthlyCalendar maps Nov 2026 without duplicates and expands Dec 2026 recurring overrides', () => {
  const db = createSeedDatabase();

  const nov = buildMonthlyCalendar(db, 2026, 11);
  assert.equal(nov.monthLabel, 'November 2026');
  assert.ok(nov.days.length % 7 === 0);
  assert.ok(nov.chronologicalEvents.length > 0);
  for (let i = 1; i < nov.chronologicalEvents.length; i++) {
    assert.ok(nov.chronologicalEvents[i - 1].date <= nov.chronologicalEvents[i].date);
  }
  assert.ok(nov.recurringCount > 0);
  assert.ok(nov.oneTimeCount > 0);

  const novRecurringOnly = buildMonthlyCalendar(db, 2026, 11, { source: 'recurring' });
  assert.equal(novRecurringOnly.oneTimeCount, 0);
  assert.ok(novRecurringOnly.recurringCount > 0);

  const dec = buildMonthlyCalendar(db, 2026, 12);
  assert.equal(dec.monthLabel, 'December 2026');
  const winterUtil = dec.chronologicalEvents.find((e) =>
    e.title.includes('Winter Heating')
  );
  assert.ok(winterUtil);
  assert.equal(winterUtil.date, '2026-12-12');
  assert.equal(winterUtil.source, 'recurring');
  assert.equal(winterUtil.status, 'scheduled');
});



