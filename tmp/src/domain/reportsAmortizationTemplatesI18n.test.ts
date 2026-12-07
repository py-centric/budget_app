import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase, DEFAULT_SETTINGS } from '../store/seedData';
import { useBudgetStore } from '../store/useBudgetStore';
import {
  buildFinancialReportPdfDocument,
  compileFinancialReportPacket,
} from './financialPdfReport';
import {
  buildAmortizationAnalysis,
  buildAmortizationScheduleCsv,
  buildAmortizationVsDebtPlanComparison,
} from './loanAmortization';
import {
  extractMultiPeriodBudgetTemplate,
  getNextSuggestedCycleStart,
  instantiateBudgetTemplateCycles,
} from './budgetTemplates';
import {
  getMonthNameLocalized,
  resolveAppLanguage,
  SUPPORTED_LANGUAGES,
  translate,
  TRANSLATIONS,
  type TranslationKey,
} from './i18n';

test('financialPdfReport compiles monthly summary, cash flow trends, and net worth packet', () => {
  const db = createSeedDatabase();
  const packet = compileFinancialReportPacket(db, DEFAULT_SETTINGS, {
    reportTitle: 'Q4 Executive Briefing',
    scope: 'active',
    forecastScenario: 'baseline',
    includeMonthlySummary: true,
    includeCashFlowTrends: true,
    includeNetWorthChart: true,
    includeCategoryAndPeriods: true,
    generatedDate: '2026-11-23',
  });

  assert.equal(packet.title, 'Q4 Executive Briefing');
  assert.equal(packet.currency, 'USD');
  assert.equal(packet.estimatedPageCount, 2);
  assert.equal(packet.includedSectionsCount, 4);
  assert.ok(packet.summary.actualIncome > 0);
  assert.ok(packet.summary.actualExpense > 0);
  assert.equal(packet.cashFlow.forecastCount, 6);
  assert.ok(packet.cashFlow.points.length >= 6);
  assert.ok(packet.netWorth.points.length >= 6);
  assert.equal(packet.netWorth.latestNetWorth, 101005);

  const built = buildFinancialReportPdfDocument(db, DEFAULT_SETTINGS, {
    reportTitle: 'Q4 Executive Briefing',
    scope: 'active',
    forecastScenario: 'growth',
    includeMonthlySummary: true,
    includeCashFlowTrends: true,
    includeNetWorthChart: true,
    includeCategoryAndPeriods: true,
    generatedDate: '2026-11-23',
  });
  const pdfArrayBuffer = built.doc.output('arraybuffer');
  assert.ok(pdfArrayBuffer.byteLength > 2000, 'Generated PDF must contain real document bytes');
  assert.equal(built.doc.getNumberOfPages(), 2);
  assert.ok(built.fileName.endsWith('.pdf'));
});

test('financialPdfReport respects global display currency conversion', () => {
  const db = createSeedDatabase();
  const eurSettings = {
    ...DEFAULT_SETTINGS,
    currency: 'EUR',
    convertDisplayToGlobalCurrency: true,
  };
  const packet = compileFinancialReportPacket(db, eurSettings, {
    scope: 'all',
    includeMonthlySummary: true,
    includeCashFlowTrends: true,
    includeNetWorthChart: true,
    includeCategoryAndPeriods: true,
  });

  assert.equal(packet.currency, 'EUR');
  assert.ok(packet.netWorth.latestNetWorth < 101005, 'EUR net worth should be converted at 0.92 rate');
});

test('loanAmortization computes exact monthly payment, schedule, and extra payment savings', () => {
  const base = buildAmortizationAnalysis({
    principal: 24000,
    annualRatePct: 6.0,
    termMonths: 60,
    extraMonthlyPayment: 0,
  });

  assert.equal(base.actualPayoffMonths, 60);
  assert.ok(Math.abs(base.baseMonthlyPayment - 463.99) < 0.05);
  assert.equal(base.schedule.length, 60);
  assert.equal(base.schedule[base.schedule.length - 1].balance, 0);
  assert.equal(base.yearlySummary.length, 5);

  const accelerated = buildAmortizationAnalysis({
    principal: 24000,
    annualRatePct: 6.0,
    termMonths: 60,
    extraMonthlyPayment: 150,
  });

  assert.ok(accelerated.actualPayoffMonths < 60);
  assert.ok(accelerated.monthsSavedByExtra >= 12);
  assert.ok(accelerated.interestSavedByExtra > 800);

  const csv = buildAmortizationScheduleCsv(accelerated, 'USD');
  assert.ok(csv.includes('Remaining Balance (USD)'));
  assert.ok(csv.split('\n').length === accelerated.schedule.length + 1);
});

test('loanAmortization compares modeled loan against existing debt payoff plans', () => {
  const existingDebts = [
    { id: 'cc_1', name: 'Sapphire', balance: 1420, apr: 21.99, minPayment: 42.6 },
    { id: 'loan_1', name: 'EV Note', balance: 14850, apr: 5.25, minPayment: 493.64 },
  ];

  const comparison = buildAmortizationVsDebtPlanComparison({
    loanName: 'Home Solar Loan',
    principal: 18000,
    annualRatePct: 7.25,
    termMonths: 60,
    loanExtraMonthly: 0,
    existingDebts,
    existingPlanExtraMonthly: 300,
  });

  assert.ok(comparison.deltaMonthlyBudget > 300);
  assert.ok(comparison.deltaAvalancheMonths > 0);
  assert.ok(comparison.deltaAvalancheInterest > 0);
  assert.ok(comparison.chartData.length > 5);
  assert.equal(comparison.chartData[0].modeledLoan, 18000);
  assert.ok(
    comparison.chartData[0].combinedAvalanche > comparison.chartData[0].existingAvalanche
  );
});

test('budgetTemplates extracts multi-period structure and instantiates future cycles with limits and milestones', () => {
  const db = createSeedDatabase();
  let seq = 1;
  const tpl = extractMultiPeriodBudgetTemplate({
    db,
    name: 'Q4 Proven Structure',
    description: 'Captured 3-month operating blueprint',
    category: 'combined',
    captureMode: 'all_periods',
    idFactory: (p) => `${p}_${seq++}`,
  });

  assert.equal(tpl.periodCount, db.budgets.length);
  assert.equal(tpl.periods?.length, db.budgets.length);
  assert.ok(tpl.allocations.length > 0);

  const suggested = getNextSuggestedCycleStart(db.budgets);
  assert.equal(suggested.year, 2026);
  assert.equal(suggested.month, 12);

  const instantiated = instantiateBudgetTemplateCycles({
    template: tpl,
    startYear: suggested.year,
    startMonth: suggested.month,
    periodsToCreate: 2,
    existingBudgets: db.budgets,
    idFactory: (p) => `${p}_${seq++}`,
  });

  assert.equal(instantiated.newBudgets.length, 2);
  assert.equal(instantiated.newBudgets[0].name, 'December 2026');
  assert.equal(instantiated.newBudgets[1].name, 'January 2027');
  assert.ok(instantiated.newCategoryLimits.length > 0);
});

test('i18n utility maintains 100% English/Spanish key parity and interpolates parameters', () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 2);
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  const esKeys = Object.keys(TRANSLATIONS.es).sort();
  assert.deepEqual(enKeys, esKeys, 'English and Spanish dictionaries must have identical keys');

  for (const key of enKeys as TranslationKey[]) {
    assert.ok(TRANSLATIONS.en[key].trim().length > 0, `Empty EN translation for ${key}`);
    assert.ok(TRANSLATIONS.es[key].trim().length > 0, `Empty ES translation for ${key}`);
  }

  assert.equal(resolveAppLanguage('es'), 'es');
  assert.equal(resolveAppLanguage('unknown'), 'en');
  assert.equal(
    translate('es', 'reports.pdf.estimatedPages', { count: 2 }),
    '2 páginas compiladas'
  );
  assert.equal(getMonthNameLocalized(12, 'es'), 'Diciembre');
  assert.equal(getMonthNameLocalized(12, 'en'), 'December');
});

test('useBudgetStore persists language preference and budget template save/apply actions', () => {
  useBudgetStore.getState().factoryReset(true);

  useBudgetStore.getState().setLanguage('es');
  assert.equal(useBudgetStore.getState().settings.language, 'es');

  const savedTpl = useBudgetStore.getState().saveBudgetTemplateFromCurrent({
    name: 'Test Multi-Period Template',
    description: 'Unit test template',
    category: 'combined',
    captureMode: 'all_periods',
  });
  assert.ok(
    useBudgetStore.getState().budgetTemplates.some((t) => t.id === savedTpl.id)
  );

  const budgetsBefore = useBudgetStore.getState().db.budgets.length;
  const applyRes = useBudgetStore.getState().applyBudgetTemplateToFutureCycles({
    templateId: savedTpl.id,
    startYear: 2027,
    startMonth: 1,
    periodsToCreate: 2,
    activateFirst: true,
  });

  assert.equal(applyRes.createdBudgetIds.length, 2);
  assert.equal(useBudgetStore.getState().db.budgets.length, budgetsBefore + 2);
  assert.equal(useBudgetStore.getState().db.activeBudgetId, applyRes.createdBudgetIds[0]);

  useBudgetStore.getState().deleteBudgetTemplate(savedTpl.id);
  assert.equal(
    useBudgetStore.getState().budgetTemplates.some((t) => t.id === savedTpl.id),
    false
  );

  useBudgetStore.getState().factoryReset(true);
});
