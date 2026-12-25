import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_INPUT,
  SA_BOND_INITIATION_FEE,
  SA_DEEDS_LODGEMENT_FEE,
  SA_FICA_ENTITY_EXCL_VAT,
  SA_FICA_NATURAL_EXCL_VAT,
  calculateLegalFeeSchedule,
  calculateMonthlyBondPayment,
  calculateRateSensitivity,
  calculateRentVsBuyProjection,
  calculateTermComparison,
  calculateTransferDuty,
  calculateUpfrontCosts,
  compareBankOffers,
  generateAmortizationSchedule,
  simulateDepositOptions,
  simulateExtraPaymentImpact,
} from './southAfricaMortgage';

test('SARS 2025/2026 transfer duty brackets are exact', () => {
  assert.equal(calculateTransferDuty(1000000), 0);
  assert.equal(calculateTransferDuty(1210000), 0);
  assert.equal(Math.round(calculateTransferDuty(1500000)), 8700); // (1.5M - 1.21M) * 3%
  assert.equal(Math.round(calculateTransferDuty(1663800)), 13614);
  assert.equal(Math.round(calculateTransferDuty(2329300)), 53544);
  assert.equal(Math.round(calculateTransferDuty(2994800)), 106784);
  assert.equal(Math.round(calculateTransferDuty(13310000)), 1241456);
  assert.equal(Math.round(calculateTransferDuty(14310000)), 1241456 + 130000);
});

test('new development skips transfer duty and preserves bond initiation fee', () => {
  const resale = calculateUpfrontCosts(2400000, 10, false);
  const newDev = calculateUpfrontCosts(2400000, 10, true);

  assert.ok(resale.transferDuty > 0);
  assert.equal(newDev.transferDuty, 0);
  assert.equal(newDev.bondInitiationFee, SA_BOND_INITIATION_FEE);
  assert.equal(resale.bondAmount, 2160000);
  assert.equal(resale.deposit, 240000);
  assert.equal(resale.totalCashRequired - newDev.totalCashRequired, resale.transferDuty);
});

test('monthly bond repayment handles standard and zero-interest edge cases', () => {
  const payment = calculateMonthlyBondPayment(2160000, 10.75, 20);
  // Classic SA bond check: ~R21,929/month for R2.16M at 10.75% over 20 years
  assert.ok(payment > 21900 && payment < 21960, `Expected ~21929, got ${payment}`);

  const zeroRatePayment = calculateMonthlyBondPayment(1200000, 0, 10);
  assert.equal(zeroRatePayment, 10000);

  assert.equal(calculateMonthlyBondPayment(0, 10.75, 20), 0);
});

test('amortization schedule closes at zero balance and extra payments save interest & time', () => {
  const base = generateAmortizationSchedule(2000000, 10.75, 20, 0);
  const boosted = generateAmortizationSchedule(2000000, 10.75, 20, 2500);

  assert.equal(base.monthly.length, 240);
  assert.equal(base.yearly.length, 20);
  assert.ok(base.monthly[base.monthly.length - 1].closingBalance < 0.01);

  assert.ok(boosted.actualMonths < base.actualMonths);
  assert.ok(boosted.totalInterest < base.totalInterest);
  assert.ok(boosted.interestSaved > 0);
  assert.ok(boosted.monthsSaved > 0);
});

test('rent-vs-buy projection spans full horizon and returns finite wealth figures', () => {
  const summary = calculateRentVsBuyProjection(DEFAULT_INPUT);
  assert.equal(summary.points.length, DEFAULT_INPUT.termYears + 1);
  assert.equal(summary.points[0].year, 0);
  assert.equal(summary.points[summary.points.length - 1].year, DEFAULT_INPUT.termYears);
  assert.ok(Number.isFinite(summary.finalBuyWealth));
  assert.ok(Number.isFinite(summary.finalRentWealth));
  assert.ok(summary.points[summary.points.length - 1].remainingBond < 1);
});

test('loan term comparison produces 5 SA terms with monotonic interest vs payment trade-off', () => {
  const rows = calculateTermComparison(DEFAULT_INPUT);
  assert.deepEqual(
    rows.map((r) => r.termYears),
    [10, 15, 20, 25, 30]
  );

  for (let i = 1; i < rows.length; i++) {
    assert.ok(rows[i].monthlyBondPayment < rows[i - 1].monthlyBondPayment);
    assert.ok(rows[i].totalInterest > rows[i - 1].totalInterest);
  }

  const row20 = rows.find((r) => r.termYears === 20);
  assert.ok(row20);
  assert.equal(row20.interestDeltaVs20, 0);
  assert.equal(row20.monthlyDeltaVs20, 0);
});

test('prime rate sensitivity matrix covers -1.0% to +1.0% monotonically', () => {
  const rows = calculateRateSensitivity(2160000, 10.75, 20);
  assert.deepEqual(
    rows.map((r) => r.deltaPct),
    [-1, -0.5, 0, 0.5, 1]
  );

  for (let i = 1; i < rows.length; i++) {
    assert.ok(rows[i].monthlyBondPayment > rows[i - 1].monthlyBondPayment);
    assert.ok(rows[i].totalInterest > rows[i - 1].totalInterest);
  }

  const base = rows.find((r) => r.deltaPct === 0);
  assert.ok(base);
  assert.equal(base.monthlyDelta, 0);
  assert.equal(base.interestDelta, 0);
  assert.equal(base.ratePct, 10.75);
});

test('extra R2,000 monthly payment simulation reduces total interest and shortens bond term', () => {
  const sim = simulateExtraPaymentImpact(2160000, 10.75, 20, 2000);
  assert.equal(sim.extraMonthlyPayment, 2000);
  assert.ok(sim.interestSaved > 0);
  assert.ok(sim.monthsSaved > 0);
  assert.ok(sim.newMonths < sim.baseMonths);
  assert.ok(sim.interestSavedPct > 10 && sim.interestSavedPct < 45);

  const zeroBond = simulateExtraPaymentImpact(0, 10.75, 20, 2000);
  assert.equal(zeroBond.interestSaved, 0);
  assert.equal(zeroBond.monthsSaved, 0);
  assert.equal(zeroBond.newMonths, 0);
});

test('Deeds Office & FICA legal fee schedule matches 2026 SA guidelines and reconciles with upfront costs', () => {
  const schedule = calculateLegalFeeSchedule(2400000, 2160000, 'individual');
  const upfront = calculateUpfrontCosts(2400000, 10, false);

  // R2.4M falls into R2M - R4M band => R2,408 registry + R52 lodgement = R2,460
  assert.equal(schedule.transfer.deedsRegistryFee, 2408);
  assert.equal(schedule.transfer.deedsLodgementFee, SA_DEEDS_LODGEMENT_FEE);
  assert.equal(schedule.transfer.ficaFeeExclVat, SA_FICA_NATURAL_EXCL_VAT);
  assert.ok(schedule.bond);
  assert.equal(schedule.bond.deedsRegistryFee, 2408);
  assert.equal(schedule.totalDeedsOfficeCharges, (2408 + SA_DEEDS_LODGEMENT_FEE) * 2);

  // Reconciles exactly with upfront costs
  assert.equal(upfront.transferDeedsFee, 2408 + SA_DEEDS_LODGEMENT_FEE);
  assert.equal(
    upfront.transferAttorneyFee + upfront.transferDeedsFee + upfront.bondAttorneyFee + upfront.bondDeedsFee,
    schedule.grandTotalLegalAndDeeds
  );

  // Joint buyers & entity profiles adjust FICA fee cleanly
  const jointSchedule = calculateLegalFeeSchedule(2400000, 2160000, 'joint');
  const entitySchedule = calculateLegalFeeSchedule(2400000, 2160000, 'entity');
  assert.equal(jointSchedule.transfer.ficaFeeExclVat, SA_FICA_NATURAL_EXCL_VAT * 2);
  assert.equal(entitySchedule.transfer.ficaFeeExclVat, SA_FICA_ENTITY_EXCL_VAT);
  assert.ok(entitySchedule.grandTotalLegalAndDeeds > schedule.grandTotalLegalAndDeeds);
});

test('SA bank offer comparison computes Prime - 0.5% vs Prime monthly and total interest savings', () => {
  const cmp = compareBankOffers(
    2160000,
    20,
    { bankName: 'FNB', ratePct: 10.25 },
    { bankName: 'Standard Bank', ratePct: 10.75 }
  );

  assert.equal(cmp.winner, 'A');
  assert.equal(cmp.offerA.spreadFromPrimePct, -0.5);
  assert.equal(cmp.offerB.spreadFromPrimePct, 0);
  assert.ok(cmp.monthlySavings > 700 && cmp.monthlySavings < 750);
  assert.ok(cmp.totalInterestSavings > 170000 && cmp.totalInterestSavings < 180000);
  assert.equal(cmp.fiveYearSavings, cmp.monthlySavings * 60);

  const tie = compareBankOffers(
    2160000,
    20,
    { bankName: 'Absa', ratePct: 10.75 },
    { bankName: 'Nedbank', ratePct: 10.75 }
  );
  assert.equal(tie.winner, 'tie');
  assert.equal(tie.monthlySavings, 0);
});

test('quick deposit options simulate 0%, 10%, 20%, and 30% with monotonic savings', () => {
  const options = simulateDepositOptions(2400000, 10.75, 20);
  assert.deepEqual(
    options.map((o) => o.depositPct),
    [0, 10, 20, 30]
  );
  assert.equal(options[0].depositAmount, 0);
  assert.equal(options[0].interestSavedVsZero, 0);
  assert.equal(options[3].depositAmount, 720000);
  assert.equal(options[3].bondAmount, 1680000);

  for (let i = 1; i < options.length; i++) {
    assert.ok(options[i].monthlyBondPayment < options[i - 1].monthlyBondPayment);
    assert.ok(options[i].interestSavedVsZero > options[i - 1].interestSavedVsZero);
  }
});
