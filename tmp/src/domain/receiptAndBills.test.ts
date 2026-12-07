import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeOcrExtractionResult,
  parseReceiptTextLocally,
  validateReceiptImageDataUrl,
} from './receiptOcr';
import {
  advanceRecurringBillDueDate,
  calculateRecurringBillsSummary,
  evaluateDueRecurringBills,
} from './recurringBills';
import { createSeedDatabase } from '../store/seedData';

test('validateReceiptImageDataUrl accepts valid base64 PNG/JPEG and rejects invalid schemes', () => {
  const validPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const res = validateReceiptImageDataUrl(validPng);
  assert.equal(res.valid, true);
  assert.equal(res.mimeType, 'image/png');
  assert.ok((res.estimatedBytes ?? 0) > 40);

  const badHtml = 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==';
  assert.equal(validateReceiptImageDataUrl(badHtml).valid, false);
});

test('parseReceiptTextLocally extracts vendor, grand total, tax, date, and matching category', () => {
  const seed = createSeedDatabase();
  const sampleReceipt = [
    'TRADER JOES #142',
    '1700 E Madison St, Seattle WA',
    'Date: 11/19/2026  14:32',
    'Organic Avocados          6.99',
    'Sourdough Loaf            4.49',
    'Cold Brew Concentrate     8.99',
    'Subtotal                 20.47',
    'Sales Tax                 2.07',
    'TOTAL                    22.54',
    'VISA **** 8842',
  ].join('\n');

  const parsed = parseReceiptTextLocally({
    rawText: sampleReceipt,
    categories: seed.categories,
    transactions: seed.transactions,
    learningRules: seed.categoryLearningRules,
    defaultCurrency: 'USD',
    fallbackDate: '2026-11-23',
  });

  assert.ok(parsed);
  assert.equal(parsed.vendor, 'TRADER JOES #142');
  assert.equal(parsed.amount, 22.54);
  assert.equal(parsed.taxAmount, 2.07);
  assert.equal(parsed.date, '2026-11-19');
  assert.equal(parsed.categoryId, 'cat_groceries');
});

test('normalizeOcrExtractionResult sanitizes Gemini JSON output and maps category safely', () => {
  const seed = createSeedDatabase();
  const normalized = normalizeOcrExtractionResult({
    raw: {
      vendor: '  AWS Cloud Services  ',
      amount: 148.926,
      date: 'Nov 21, 2026',
      currency: 'usd',
      taxAmount: 12.4,
      categoryId: 'non_existent_cat',
      confidence: 93,
    },
    categories: seed.categories,
    transactions: seed.transactions,
    learningRules: seed.categoryLearningRules,
  });

  assert.equal(normalized.vendor, 'AWS Cloud Services');
  assert.equal(normalized.amount, 148.93);
  assert.equal(normalized.date, '2026-11-21');
  assert.equal(normalized.currency, 'USD');
  assert.equal(normalized.categoryId, 'cat_software');
  assert.equal(normalized.confidence, 93);
});

test('advanceRecurringBillDueDate clamps month-end billing days accurately', () => {
  assert.equal(advanceRecurringBillDueDate('2026-01-31', 'monthly', 31), '2026-02-28');
  assert.equal(advanceRecurringBillDueDate('2026-02-28', 'monthly', 31), '2026-03-31');
  assert.equal(advanceRecurringBillDueDate('2026-11-20', 'quarterly', 20), '2027-02-20');
  assert.equal(advanceRecurringBillDueDate('2026-11-20', 'annual', 20), '2027-11-20');
});

test('evaluateDueRecurringBills auto-logs due subscriptions and utilities once with strict idempotency', () => {
  const seed = createSeedDatabase();
  let seq = 0;
  const firstRun = evaluateDueRecurringBills({
    bills: seed.recurringBills,
    existingTransactions: seed.transactions,
    budgets: seed.budgets,
    activeBudgetId: seed.activeBudgetId,
    referenceDate: '2026-11-23',
    idFactory: (p) => `${p}_test_${++seq}`,
  });

  // rb_1 (due 2026-11-20) and rb_2 (due 2026-11-22) should auto-log
  assert.equal(firstRun.newTransactions.length, 2);
  assert.deepEqual(firstRun.loggedBillIds, ['rb_1', 'rb_2']);

  const rb1Updated = firstRun.updatedBills.find((b) => b.id === 'rb_1')!;
  const rb2Updated = firstRun.updatedBills.find((b) => b.id === 'rb_2')!;
  assert.equal(rb1Updated.nextDueDate, '2026-12-20');
  assert.equal(rb2Updated.nextDueDate, '2026-12-22');

  const loggedSubTx = firstRun.newTransactions.find((t) => t.recurringBillId === 'rb_1')!;
  assert.equal(loggedSubTx.budgetId, 'budget_2026_11');
  assert.equal(loggedSubTx.amount, 58);
  assert.equal(loggedSubTx.status, 'actual');

  // Re-running on the same referenceDate with updated bills & transactions must produce 0 duplicates
  const secondRun = evaluateDueRecurringBills({
    bills: firstRun.updatedBills,
    existingTransactions: [...firstRun.newTransactions, ...seed.transactions],
    budgets: seed.budgets,
    activeBudgetId: seed.activeBudgetId,
    referenceDate: '2026-11-23',
    idFactory: (p) => `${p}_test_${++seq}`,
  });
  assert.equal(secondRun.newTransactions.length, 0);

  // Even if bill state wasn't persisted yet, existing transaction recurringBillId|date prevents double logging
  const replayWithOldBillState = evaluateDueRecurringBills({
    bills: seed.recurringBills,
    existingTransactions: [...firstRun.newTransactions, ...seed.transactions],
    budgets: seed.budgets,
    activeBudgetId: seed.activeBudgetId,
    referenceDate: '2026-11-23',
    idFactory: (p) => `${p}_test_${++seq}`,
  });
  assert.equal(replayWithOldBillState.newTransactions.length, 0);
});

test('calculateRecurringBillsSummary normalizes monthly subscription and utility commitments with FX', () => {
  const seed = createSeedDatabase();
  const usdSummary = calculateRecurringBillsSummary({
    bills: seed.recurringBills,
    displayCurrency: 'USD',
    referenceDate: '2026-11-23',
  });
  assert.equal(usdSummary.monthlySubscriptionsTotal, 470.5); // 58 + 412.5
  assert.equal(usdSummary.monthlyUtilitiesAndFixedTotal, 421.79); // 146.8 + 89.99 + 185
  assert.equal(usdSummary.totalMonthlyCommitment, 892.29);
  assert.equal(usdSummary.autoLogEnabledCount, 5);
});
