import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../store/seedData';
import { buildFullLedgerAuditCsv } from './ledgerAuditExport';
import { buildHistoricalCashFlowForecast } from './cashFlowForecast';

test('ledgerAuditExport: exports all periods chronologically with splits, running balance, and CSV formula safety', () => {
  const db = createSeedDatabase();
  // Inject a formula payload in notes to verify CSV formula injection neutralization
  db.transactions[0] = {
    ...db.transactions[0],
    notes: '=CMD|calc!A0',
  };

  const result = buildFullLedgerAuditCsv({
    db,
    targetCurrency: 'USD',
    includePotential: true,
    exportedAtDate: '2026-11-20',
  });

  assert.equal(result.rowCount, db.transactions.length);
  assert.equal(result.stats.transactionCount, db.transactions.length);
  assert.equal(result.stats.budgetCount, 3);
  assert.ok(result.stats.actualCount > 0);
  assert.ok(result.stats.potentialCount > 0);
  assert.equal(result.fileName, 'full_financial_ledger_audit_2026-11-20.csv');

  const lines = result.csv.trim().split(/\r?\n/);
  assert.equal(lines.length, db.transactions.length + 1);
  assert.ok(lines[0].startsWith('TransactionID,Date,BudgetPeriod'));

  // Earliest date appears first (September 2026)
  assert.ok(lines[1].includes('2026-09-01'));
  // Split breakdown resolved for split transaction
  assert.ok(result.csv.includes('Groceries & Dining: 390.00'));
  // Formula-injection neutralized
  assert.ok(result.csv.includes("'=CMD|calc!A0"));
});

test('ledgerAuditExport: supports actual-only export filter and empty ledger gracefully', () => {
  const db = createSeedDatabase();
  const actualOnly = buildFullLedgerAuditCsv({ db, includePotential: false });
  assert.equal(actualOnly.stats.potentialCount, 0);
  assert.equal(
    actualOnly.rowCount,
    db.transactions.filter((t) => t.status === 'actual').length
  );

  db.transactions = [];
  const emptyRes = buildFullLedgerAuditCsv({ db });
  assert.equal(emptyRes.rowCount, 0);
  assert.equal(emptyRes.stats.dateStart, null);
  assert.equal(emptyRes.stats.netActualCashFlow, 0);
});

test('cashFlowForecast: projects 6 future months from historical ledger and respects scenario adjustments', () => {
  const db = createSeedDatabase();
  const baseline = buildHistoricalCashFlowForecast({
    db,
    horizonMonths: 6,
    scenario: 'baseline',
  });

  assert.equal(baseline.historicalPoints.length, 3); // Sep, Oct, Nov 2026
  assert.equal(baseline.forecastPoints.length, 6); // Dec 2026 .. May 2027
  assert.equal(baseline.points.length, 9);
  assert.equal(baseline.forecastPoints[0].monthKey, '2026-12');
  assert.equal(baseline.forecastPoints[5].monthKey, '2027-05');

  for (const fp of baseline.forecastPoints) {
    assert.equal(fp.isForecast, true);
    assert.ok(fp.income > 0);
    assert.ok(fp.expense > 0);
    assert.ok(fp.lowBalance <= fp.projectedBalance);
    assert.ok(fp.projectedBalance <= fp.highBalance);
  }

  const growth = buildHistoricalCashFlowForecast({
    db,
    horizonMonths: 6,
    scenario: 'growth',
  });
  const conservative = buildHistoricalCashFlowForecast({
    db,
    horizonMonths: 6,
    scenario: 'conservative',
  });

  assert.ok(growth.summary.totalProjectedNet > baseline.summary.totalProjectedNet);
  assert.ok(baseline.summary.totalProjectedNet > conservative.summary.totalProjectedNet);
});
