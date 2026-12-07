import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../store/seedData';
import { convertCurrency } from './financeEngine';
import { evaluateBudgetMilestones } from './milestones';

test('financeEngine: convertCurrency uses live custom FX rates when provided', () => {
  const customRates = { USD: 1, EUR: 0.85, GBP: 0.75 };
  assert.equal(convertCurrency(100, 'USD', 'EUR', customRates), 85);
  assert.equal(convertCurrency(100, 'EUR', 'GBP', customRates), 88.24);
});

test('milestones: evaluates savings_target, linked goal, expense_cap, and key_date across budget periods', () => {
  const db = createSeedDatabase();
  const res = evaluateBudgetMilestones({
    milestones: db.milestones,
    budgets: db.budgets,
    transactions: db.transactions,
    accounts: db.accounts,
    transfers: db.transfers,
    savingsGoals: db.savingsGoals,
    referenceDate: '2026-11-20',
  });

  assert.equal(res.summary.totalCount, 4);
  assert.equal(res.summary.completedCount, 2);
  assert.equal(res.summary.completionPct, 50);
  assert.ok(res.summary.nextUpcoming !== null);
  assert.equal(res.summary.nextUpcoming?.milestone.id, 'ms_nov_emergency');

  const emergencyMs = res.items.find((i) => i.milestone.id === 'ms_nov_emergency')!;
  assert.equal(emergencyMs.budgetName, 'November 2026');
  assert.ok(emergencyMs.progressPct > 70 && emergencyMs.progressPct <= 100);
  assert.equal(emergencyMs.status, 'on_track');

  const overdueResult = evaluateBudgetMilestones({
    milestones: [
      {
        id: 'ms_late',
        budgetId: 'budget_2026_11',
        title: 'Missed Deadline',
        targetDate: '2026-11-10',
        kind: 'key_date',
        completed: false,
      },
    ],
    budgets: db.budgets,
    transactions: db.transactions,
    accounts: db.accounts,
    transfers: db.transfers,
    savingsGoals: db.savingsGoals,
    referenceDate: '2026-11-20',
  });

  assert.equal(overdueResult.items[0].status, 'overdue');
  assert.equal(overdueResult.summary.overdueCount, 1);
});
