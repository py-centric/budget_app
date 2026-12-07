import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceDividendScheduleDate,
  calculateDepreciationSchedule,
  calculateStandaloneDividendYield,
  createSeedDividendPayments,
  createSeedDividendSchedules,
  createSeedPhysicalAssets,
  evaluateDividendPortfolio,
  evaluatePhysicalAssetsPortfolio,
  evaluateYieldBenchmarkComparison,
  projectFutureDividendIncome,
} from './physicalAssetsAndDividends';
import { useBudgetStore } from '../store/useBudgetStore';

test('calculateDepreciationSchedule computes exact straight-line annual depreciation and net book value', () => {
  const scheduleResult = calculateDepreciationSchedule(
    {
      id: 'test_cnc',
      name: 'Industrial 3D Laser Printer',
      category: 'machinery',
      purchaseDate: '2025-01-15',
      purchaseCost: 24000,
      salvageValue: 3000,
      usefulLifeYears: 7,
      depreciationMethod: 'straight_line',
      expenseCategoryId: 'cat_depreciation',
      accountId: 'acc_business',
      depreciationRecords: [],
    },
    2026
  );

  // Depreciable base = 24000 - 3000 = 21000; 21000 / 7 = 3000/yr
  assert.equal(scheduleResult.depreciableBase, 21000);
  assert.equal(scheduleResult.straightLineAnnualAmount, 3000);
  assert.equal(scheduleResult.currentYearAnnualDepreciation, 3000);
  assert.equal(scheduleResult.currentYearMonthlyDepreciation, 250);
  assert.equal(scheduleResult.schedule.length, 7);

  // After 2025 (Year 1) and 2026 (Year 2), accumulated depreciation = 6000, book value = 18000
  assert.equal(scheduleResult.accumulatedDepreciationToDate, 6000);
  assert.equal(scheduleResult.currentBookValue, 18000);

  // Final year (Year 7, FY 2031) ends exactly at salvage value 3000
  const finalRow = scheduleResult.schedule[scheduleResult.schedule.length - 1];
  assert.equal(finalRow.fiscalYear, 2031);
  assert.equal(finalRow.endingBookValue, 3000);
  assert.equal(finalRow.accumulatedDepreciation, 21000);
});

test('calculateDepreciationSchedule supports double-declining balance and sum-of-years-digits floored at salvage value', () => {
  const ddbResult = calculateDepreciationSchedule(
    {
      id: 'test_vehicle_ddb',
      name: 'Fleet Cargo Van',
      category: 'vehicle',
      purchaseDate: '2026-01-01',
      purchaseCost: 50000,
      salvageValue: 10000,
      usefulLifeYears: 5,
      depreciationMethod: 'double_declining',
      expenseCategoryId: 'cat_depreciation',
      accountId: 'acc_business',
      depreciationRecords: [],
    },
    2026
  );

  // Year 1 DDB rate = 2/5 = 40% of 50,000 = 20,000
  assert.equal(ddbResult.schedule[0].annualDepreciation, 20000);
  assert.equal(ddbResult.schedule[0].endingBookValue, 30000);
  // Final year ends at salvage value 10,000
  assert.equal(ddbResult.schedule[4].endingBookValue, 10000);

  const sydResult = calculateDepreciationSchedule(
    {
      id: 'test_equip_syd',
      name: 'Cinema Camera Rig',
      category: 'equipment',
      purchaseDate: '2026-01-01',
      purchaseCost: 16000,
      salvageValue: 1000,
      usefulLifeYears: 5,
      depreciationMethod: 'sum_of_years_digits',
      expenseCategoryId: 'cat_depreciation',
      accountId: 'acc_business',
      depreciationRecords: [],
    },
    2026
  );

  // SYD denominator for 5 yrs = 15; Depreciable base = 15,000; Year 1 = (5/15)*15000 = 5000
  assert.equal(sydResult.schedule[0].annualDepreciation, 5000);
  assert.equal(sydResult.schedule[1].annualDepreciation, 4000);
  assert.equal(sydResult.schedule[4].endingBookValue, 1000);
});

test('evaluatePhysicalAssetsPortfolio aggregates seed machinery, vehicles, and equipment', () => {
  const seedAssets = createSeedPhysicalAssets();
  const summary = evaluatePhysicalAssetsPortfolio(seedAssets, 2026);

  assert.equal(summary.evaluatedAssets.length, 3);
  // Total purchase cost: 58000 + 44000 + 18500 = 120500
  assert.equal(summary.totalPurchaseCost, 120500);
  // Total salvage value: 10000 + 6500 + 2500 = 19000
  assert.equal(summary.totalSalvageValue, 19000);
  // Annual depreciation for FY 2026: 6000 (Van) + 3750 (CNC) + 3200 (Rig) = 12950
  assert.equal(summary.totalAnnualDepreciation, 12950);
  assert.equal(summary.pendingRecordCountThisYear, 3);
});

test('evaluateDividendPortfolio and calculateStandaloneDividendYield compute accurate dividend yields', () => {
  const investments = useBudgetStore.getState().db.investments;
  const seedDividends = createSeedDividendPayments();
  const seedSchedules = createSeedDividendSchedules();
  const evalResult = evaluateDividendPortfolio(
    investments,
    seedDividends,
    2026,
    seedSchedules
  );

  // 168.45 + 51.8 + 112.6 + 64.08 + 28.22 = 425.15
  assert.equal(evalResult.totalDividendsLogged, 425.15);
  assert.ok(evalResult.totalAnnualizedDividends > 1500);
  assert.ok(evalResult.portfolioDividendYieldPct > 1.5);
  assert.ok(evalResult.portfolioYieldOnCostPct > evalResult.portfolioDividendYieldPct);

  const calc = calculateStandaloneDividendYield({
    sharePrice: 200,
    dividendPerPeriod: 2,
    frequency: 'quarterly',
    shares: 50,
    costBasisPerShare: 160,
  });

  // Annual dividend/share = 2 * 4 = 8; Yield = 8 / 200 = 4.00%; YoC = 8 / 160 = 5.00%
  assert.equal(calc.annualDividendPerShare, 8);
  assert.equal(calc.totalAnnualDividendIncome, 400);
  assert.equal(calc.dividendYieldPct, 4);
  assert.equal(calc.yieldOnCostPct, 5);
});

test('evaluateYieldBenchmarkComparison compares asset yields against historical 5Y averages and market benchmarks', () => {
  const investments = useBudgetStore.getState().db.investments;
  const evalResult = evaluateDividendPortfolio(
    investments,
    createSeedDividendPayments(),
    2026,
    createSeedDividendSchedules()
  );

  const sp500Comparison = evaluateYieldBenchmarkComparison({
    assetBreakdowns: evalResult.assetBreakdowns,
    portfolioDividendYieldPct: evalResult.portfolioDividendYieldPct,
    portfolioYieldOnCostPct: evalResult.portfolioYieldOnCostPct,
    selectedBenchmarkId: 'sp500',
    comparisonMode: 'current_yield',
  });

  assert.equal(sp500Comparison.selectedBenchmark.yieldPct, 1.35);
  assert.equal(sp500Comparison.rows.length, evalResult.assetBreakdowns.length);
  // Portfolio yield (~2.49%) exceeds S&P 500 average (1.35%)
  assert.ok(sp500Comparison.portfolioSpreadVsBenchmarkBps > 50);
  assert.ok(sp500Comparison.outperformingBenchmarkCount >= 4);

  const sgovRow = sp500Comparison.rows.find((r) => r.symbol === 'SGOV');
  assert.ok(sgovRow);
  assert.equal(sgovRow.historical5YrAvgYieldPct, 3.6);
  // SGOV yield (~5.14%) exceeds its 3.60% 5-year historical average
  assert.ok(sgovRow.spreadVsHistoricalBps > 100);
  assert.equal(sgovRow.statusVsHistorical, 'outperforming');

  // Switching to Yield on Cost mode increases portfolio active yield
  const yocComparison = evaluateYieldBenchmarkComparison({
    assetBreakdowns: evalResult.assetBreakdowns,
    portfolioDividendYieldPct: evalResult.portfolioDividendYieldPct,
    portfolioYieldOnCostPct: evalResult.portfolioYieldOnCostPct,
    selectedBenchmarkId: 'us_10y_treasury',
    comparisonMode: 'yield_on_cost',
  });
  assert.equal(yocComparison.selectedBenchmark.yieldPct, 4.2);
  assert.ok(yocComparison.portfolioActiveYieldPct > sp500Comparison.portfolioActiveYieldPct);
});

test('advanceDividendScheduleDate and projectFutureDividendIncome automate future dividend projections across frequencies', () => {
  assert.equal(advanceDividendScheduleDate('2026-11-05', 'monthly'), '2026-12-05');
  assert.equal(advanceDividendScheduleDate('2026-10-28', 'quarterly'), '2027-01-28');
  assert.equal(advanceDividendScheduleDate('2026-06-15', 'semi_annual'), '2026-12-15');
  assert.equal(advanceDividendScheduleDate('2026-12-20', 'annual'), '2027-12-20');

  const projection = projectFutureDividendIncome(createSeedDividendSchedules(), {
    horizonMonths: 12,
    startDate: '2026-11-23',
    simulateDripCompounding: false,
  });

  assert.equal(projection.monthlyBuckets.length, 12);
  assert.equal(projection.activeScheduleCount, 6);
  assert.equal(projection.byFrequency.monthly.count, 2); // SGOV + SPAXX
  assert.equal(projection.byFrequency.quarterly.count, 4); // VTI + VXUS + VNQ + MSFT
  // Without compounding, 12-month total should equal sum of annual totals (~2338.84)
  assert.ok(projection.totalProjectedIncome > 2200);
  assert.ok(projection.projectedMonthlyAverage > 180);

  // With DRIP compounding enabled, projected total is higher
  const compoundedProjection = projectFutureDividendIncome(createSeedDividendSchedules(), {
    horizonMonths: 12,
    startDate: '2026-11-23',
    simulateDripCompounding: true,
  });
  assert.ok(compoundedProjection.totalProjectedIncome > projection.totalProjectedIncome);
});

test('useBudgetStore records annual depreciation, logs dividend payments, and manages recurring dividend schedules', () => {
  const store = useBudgetStore.getState();
  store.factoryReset(true);

  const initialTxCount = useBudgetStore.getState().db.transactions.length;

  // 1. Add a new physical asset and auto-record FY 2026 annual depreciation
  const newAssetId = useBudgetStore.getState().addPhysicalAsset(
    {
      name: 'Precision Laser Cutter XL',
      category: 'machinery',
      purchaseDate: '2026-02-01',
      purchaseCost: 30000,
      salvageValue: 5000,
      usefulLifeYears: 5,
      depreciationMethod: 'straight_line',
      expenseCategoryId: 'cat_depreciation',
      accountId: 'acc_business',
    },
    { autoRecordCurrentYear: true, fiscalYear: 2026, recordedDate: '2026-11-23' }
  );

  const afterAssetState = useBudgetStore.getState();
  const createdAsset = afterAssetState.physicalAssets.find((a) => a.id === newAssetId);
  assert.ok(createdAsset);
  assert.equal(createdAsset.depreciationRecords.length, 1);
  // (30000 - 5000) / 5 = 5000 annual depreciation
  assert.equal(createdAsset.depreciationRecords[0].amount, 5000);
  assert.equal(afterAssetState.db.transactions.length, initialTxCount + 1);
  assert.equal(afterAssetState.db.transactions[0].amount, 5000);
  assert.equal(afterAssetState.db.transactions[0].type, 'expense');

  // 2. Log a new incoming dividend payment synced to the ledger
  const divRes = useBudgetStore.getState().logDividendPayment(
    {
      symbol: 'VTI',
      assetName: 'Vanguard Total Stock Market ETF',
      amount: 345,
      taxWithheld: 0,
      paymentDate: '2026-11-23',
      frequency: 'quarterly',
      reinvested: false,
      accountId: 'acc_savings',
      notes: 'Q4 Special & Regular Dividend',
    },
    { syncToLedger: true }
  );

  assert.ok(divRes.dividendId);
  assert.ok(divRes.transactionId);

  const afterDivState = useBudgetStore.getState();
  assert.equal(afterDivState.db.transactions.length, initialTxCount + 2);
  assert.equal(afterDivState.db.transactions[0].amount, 345);
  assert.equal(afterDivState.db.transactions[0].type, 'income');
  assert.equal(afterDivState.db.transactions[0].categoryId, 'cat_dividends');

  // 3. Update recurring dividend schedule frequency for VTI from quarterly to monthly
  useBudgetStore.getState().updateAssetDividendFrequency('VTI', 'monthly');
  const vtiSchedule = useBudgetStore
    .getState()
    .dividendSchedules.find((s) => s.symbol === 'VTI');
  assert.ok(vtiSchedule);
  assert.equal(vtiSchedule.frequency, 'monthly');

  // 4. Execute scheduled dividend payout for SGOV and verify nextPaymentDate advances by 1 month
  const sgovScheduleBefore = useBudgetStore
    .getState()
    .dividendSchedules.find((s) => s.symbol === 'SGOV');
  assert.ok(sgovScheduleBefore);
  assert.equal(sgovScheduleBefore.nextPaymentDate, '2026-12-05');

  const execRes = useBudgetStore
    .getState()
    .executeScheduledDividendPayout(sgovScheduleBefore.id, { syncToLedger: true });
  assert.ok(execRes);
  assert.equal(execRes.nextPaymentDate, '2027-01-05');

  const sgovScheduleAfter = useBudgetStore
    .getState()
    .dividendSchedules.find((s) => s.symbol === 'SGOV');
  assert.equal(sgovScheduleAfter?.nextPaymentDate, '2027-01-05');
});

