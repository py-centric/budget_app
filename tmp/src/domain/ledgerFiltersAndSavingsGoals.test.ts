import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../store/seedData';
import {
  buildActiveFilterSummary,
  computeLedgerDatePreset,
  countActiveLedgerFilters,
  DEFAULT_LEDGER_FILTERS,
  filterAndSortLedgerTransactions,
  validateLedgerFilters,
} from './ledgerFilters';
import {
  computeSavingsPortfolioSummary,
  estimateHistoricalMonthlyPace,
  projectSavingsGoal,
} from './savingsGoals';

test('ledgerFilters: combines category, date range, amount bounds, type, and multi-term search accurately', () => {
  const db = createSeedDatabase();

  const criteria = {
    ...DEFAULT_LEDGER_FILTERS,
    type: 'expense' as const,
    categoryId: 'cat_groceries',
    dateFrom: '2026-11-01',
    dateTo: '2026-11-20',
    minAmount: '400',
    maxAmount: '600',
  };

  const results = filterAndSortLedgerTransactions({
    transactions: db.transactions,
    activeBudgetId: db.activeBudgetId,
    criteria,
    categories: db.categories,
    accounts: db.accounts,
    tags: db.tags,
  });

  assert.equal(results.length, 1);
  assert.equal(results[0].description, 'Trader Joes & Farmers Market (Split)');
  assert.equal(results[0].amount, 485);
  assert.equal(countActiveLedgerFilters(criteria), 4);

  const summaryTokens = buildActiveFilterSummary({
    criteria,
    catMap: new Map(db.categories.map((c) => [c.id, c.name])),
    accMap: new Map(db.accounts.map((a) => [a.id, a.name])),
    currencySymbol: '$',
  });
  assert.equal(summaryTokens.length, 4);
  assert.ok(summaryTokens.some((t) => t.key === 'categoryId' && t.label.includes('Groceries')));
  assert.ok(summaryTokens.some((t) => t.key === 'amountRange' && t.label.includes('$400-$600')));
});

test('ledgerFilters: validates inverted date and amount bounds and supports all-periods search + sorting', () => {
  const db = createSeedDatabase();

  const invalid = validateLedgerFilters({
    ...DEFAULT_LEDGER_FILTERS,
    dateFrom: '2026-11-25',
    dateTo: '2026-11-10',
    minAmount: '500',
    maxAmount: '100',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.dateRangeError);
  assert.ok(invalid.amountRangeError);

  // All-periods multi-term search finds all Apartment Lease records across Sept/Oct/Nov 2026
  const multiPeriodLeases = filterAndSortLedgerTransactions({
    transactions: db.transactions,
    activeBudgetId: db.activeBudgetId,
    criteria: {
      ...DEFAULT_LEDGER_FILTERS,
      periodScope: 'all_periods',
      query: 'apartment lease',
      sortBy: 'date_asc',
    },
    categories: db.categories,
    accounts: db.accounts,
    tags: db.tags,
  });
  assert.ok(multiPeriodLeases.length >= 3);
  assert.ok(multiPeriodLeases[0].date <= multiPeriodLeases[multiPeriodLeases.length - 1].date);

  // Amount descending sort places largest entry first
  const byHighest = filterAndSortLedgerTransactions({
    transactions: db.transactions,
    activeBudgetId: db.activeBudgetId,
    criteria: { ...DEFAULT_LEDGER_FILTERS, sortBy: 'amount_desc' },
    categories: db.categories,
    accounts: db.accounts,
    tags: db.tags,
  });
  assert.ok(byHighest[0].amount >= byHighest[1].amount);

  const firstHalf = computeLedgerDatePreset('first_half', 2026, 11, '2026-11-23');
  assert.deepEqual(firstHalf, { dateFrom: '2026-11-01', dateTo: '2026-11-15' });
});

test('savingsGoals: computes completion percentages, projected completion dates, ahead/behind status, and historical fallback pace', () => {
  // 1. Ahead / on-track goal with planned monthly pace
  const vacationProj = projectSavingsGoal(
    {
      id: 'sg_vac',
      name: 'Summer Vacation Fund',
      category: 'vacation',
      targetAmount: 6000,
      currentAmount: 3000,
      targetDate: '2027-08-01',
      monthlyContribution: 500,
      contributions: [],
    },
    '2026-11-23'
  );
  assert.equal(vacationProj.completionPct, 50);
  assert.equal(vacationProj.remainingAmount, 3000);
  assert.equal(vacationProj.projectedMonthsRemaining, 6);
  assert.equal(vacationProj.projectedCompletionDate, '2027-05-23');
  assert.equal(vacationProj.projectedCompletionLabel, 'May 2027');
  assert.equal(vacationProj.scheduleStatus, 'ahead');
  assert.ok((vacationProj.monthsDeltaVsTarget ?? 0) >= 2);

  // 2. Behind target goal
  const studioProj = projectSavingsGoal(
    {
      id: 'sg_studio',
      name: 'Studio Gear',
      category: 'equipment',
      targetAmount: 5500,
      currentAmount: 3250,
      targetDate: '2027-03-01',
      monthlyContribution: 450,
      contributions: [],
    },
    '2026-11-23'
  );
  assert.equal(studioProj.projectedMonthsRemaining, 5); // 2250 / 450 = 5 months -> Apr 2027
  assert.equal(studioProj.projectedCompletionLabel, 'Apr 2027');
  assert.equal(studioProj.scheduleStatus, 'behind');
  assert.ok(studioProj.requiredMonthlyForTarget > 450);

  // 3. Fallback to historical contribution velocity when monthlyContribution is omitted
  const histGoal = {
    id: 'sg_hist',
    name: 'Emergency Reserve',
    targetAmount: 10000,
    currentAmount: 4000,
    targetDate: '2027-08-01',
    contributions: [
      { id: 'c1', goalId: 'sg_hist', date: '2026-10-05', amount: 1000 },
      { id: 'c2', goalId: 'sg_hist', date: '2026-11-05', amount: 1000 },
    ],
  };
  const histPace = estimateHistoricalMonthlyPace(histGoal, '2026-11-23');
  assert.equal(histPace, 1000);
  const histProj = projectSavingsGoal(histGoal, '2026-11-23');
  assert.equal(histProj.paceSource, 'history');
  assert.equal(histProj.projectedMonthsRemaining, 6);
  assert.equal(histProj.projectedCompletionLabel, 'May 2027');

  // 4. Completed goal & portfolio summary
  const doneProj = projectSavingsGoal(
    {
      id: 'sg_done',
      name: 'Laptop Upgrade',
      targetAmount: 2000,
      currentAmount: 2000,
      targetDate: '2027-01-01',
      contributions: [{ id: 'c3', goalId: 'sg_done', date: '2026-11-10', amount: 2000 }],
    },
    '2026-11-23'
  );
  assert.equal(doneProj.isCompleted, true);
  assert.equal(doneProj.completionPct, 100);
  assert.equal(doneProj.scheduleStatus, 'completed');

  const db = createSeedDatabase();
  const portfolio = computeSavingsPortfolioSummary(db.savingsGoals, '2026-11-23');
  assert.equal(portfolio.summary.goalCount, 3);
  assert.ok(portfolio.summary.totalSaved > 0);
  assert.ok(portfolio.summary.totalMonthlyPace > 0);
  assert.ok(portfolio.summary.nextProjectedGoal !== null);
});
