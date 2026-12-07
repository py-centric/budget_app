import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPayrollRunDraft,
  buildPayrollRunRegisterCsv,
  buildXeroPayrollJournalCsv,
  calculateEmployeePayslip,
  createSeedEmployees,
  createSeedPayrollRuns,
  summarizePayrollAnalytics,
} from './payroll';
import type { Employee } from './types';

test('payroll: salaried employee payslip computes base, overtime, bonus, non-taxable reimbursement, PAYE, and net pay', () => {
  const employees = createSeedEmployees();
  const maya = employees[0]; // $6,800 salaried, 160h, 5% pension, $180 medical, $150 allowance, us_federal

  const slip = calculateEmployeePayslip({
    employee: maya,
    periodMonth: '2026-11',
    payDate: '2026-11-27',
    currency: 'USD',
    payrollRunId: 'pr_test',
    payslipId: 'psl_test_1',
    payslipNumber: 'PSL-2026-11-001',
    adjustment: {
      overtimeHours: 4, // hourly = 6800 / 160 = 42.5 -> 4 * 42.5 * 1.5 = 255
      bonusAmount: 450,
      reimbursementAmount: 120,
    },
  });

  assert.equal(slip.basePay, 6800);
  assert.equal(slip.overtimePay, 255);
  assert.equal(slip.bonusPay, 450);
  assert.equal(slip.allowances, 150);
  assert.equal(slip.grossTaxablePay, 7655);
  assert.equal(slip.reimbursements, 120);
  assert.equal(slip.totalGrossEarnings, 7775);
  assert.equal(slip.pensionDeduction, 340); // 5% of 6800
  assert.ok(slip.incomeTaxPaye > 0);
  assert.ok(slip.employeeSocialLevy > 0);
  assert.ok(slip.employerSocialLevies > 0);
  assert.equal(
    slip.netPay,
    Math.round((slip.totalGrossEarnings - slip.totalDeductions) * 100) / 100
  );
  assert.equal(
    slip.totalEmployerCost,
    Math.round((slip.totalGrossEarnings + slip.employerSocialLevies) * 100) / 100
  );
});

test('payroll: contractor payslip applies hourly rate without statutory PAYE or employer social levies', () => {
  const contractor: Employee = {
    id: 'emp_ contractor',
    employeeCode: 'CON-01',
    fullName: 'Alex Rivera',
    roleTitle: 'External Consultant',
    department: 'Advisory',
    email: 'alex@example.com',
    employmentType: 'contractor',
    payBasis: 'hourly',
    baseRate: 80,
    standardHoursPerMonth: 50,
    taxSchedule: 'us_federal',
    pensionContributionPct: 5, // ignored for contractors
    medicalOrBenefitsDeduction: 100, // ignored for contractors
    defaultAllowance: 0,
    bankName: 'Mercury',
    bankAccountLast4: '1234',
    paymentMethod: 'ACH / EFT',
    startDate: '2026-05-01',
    status: 'active',
  };

  const slip = calculateEmployeePayslip({
    employee: contractor,
    periodMonth: '2026-11',
    payDate: '2026-11-28',
    currency: 'USD',
    payrollRunId: 'pr_c',
    payslipId: 'psl_c',
    payslipNumber: 'PSL-2026-11-099',
    adjustment: { hoursWorked: 45, reimbursementAmount: 50 },
  });

  assert.equal(slip.basePay, 3600);
  assert.equal(slip.totalGrossEarnings, 3650);
  assert.equal(slip.incomeTaxPaye, 0);
  assert.equal(slip.employeeSocialLevy, 0);
  assert.equal(slip.employerSocialLevies, 0);
  assert.equal(slip.totalDeductions, 0);
  assert.equal(slip.netPay, 3650);
  assert.equal(slip.totalEmployerCost, 3650);
});

test('payroll: YTD cumulative totals roll up across prior runs in the same calendar year', () => {
  const roster = createSeedEmployees();
  const runs = createSeedPayrollRuns(roster);
  const novRun = runs.find((r) => r.periodMonth === '2026-11')!;
  const octRun = runs.find((r) => r.periodMonth === '2026-10')!;

  const mayaOct = octRun.payslips.find((p) => p.employeeId === 'emp_1')!;
  const mayaNov = novRun.payslips.find((p) => p.employeeId === 'emp_1')!;

  assert.equal(
    mayaNov.ytdGross,
    Math.round((mayaOct.totalGrossEarnings + mayaNov.totalGrossEarnings) * 100) / 100
  );
  assert.equal(
    mayaNov.ytdNet,
    Math.round((mayaOct.netPay + mayaNov.netPay) * 100) / 100
  );
});

test('payroll: buildPayrollRunDraft excludes terminated/on-leave staff and balances Xero payroll journal debits & credits', () => {
  const roster = createSeedEmployees();
  const modifiedRoster: Employee[] = [
    ...roster.slice(0, 2),
    { ...roster[2], status: 'on_leave' },
    { ...roster[3], status: 'terminated' },
  ];

  const run = buildPayrollRunDraft({
    runId: 'pr_dec',
    runNumber: 'PR-2026-12',
    periodMonth: '2026-12',
    payDate: '2026-12-24',
    currency: 'USD',
    disbursementAccountId: 'acc_business',
    expenseCategoryId: 'cat_office',
    employees: modifiedRoster,
  });

  assert.equal(run.payslips.length, 2);
  assert.ok(run.totalGross > run.totalNetPay);
  assert.ok(run.totalEmployerCost > run.totalGross);

  const registerCsv = buildPayrollRunRegisterCsv(run);
  assert.ok(registerCsv.includes('PayslipNumber,Period,PayDate'));
  assert.ok(registerCsv.includes('Maya Lin-Kowalski'));

  const xeroJournal = buildXeroPayrollJournalCsv(run);
  const lines = xeroJournal.trim().split(/\r?\n/).slice(1);
  const netJournalSum = lines.reduce((sum, line) => {
    const cols = line.split(',');
    const rawAmount = (cols[cols.length - 1] ?? '').replace(/^"|"$/g, '').replace(/^'/, '');
    return sum + Number(rawAmount);
  }, 0);
  // Balanced double-entry payroll journal sums to 0.00
  assert.ok(Math.abs(netJournalSum) < 0.02);

  const analytics = summarizePayrollAnalytics(modifiedRoster, [run], '2026');
  assert.equal(analytics.activeHeadcount, 2);
  assert.equal(analytics.fullTimeCount, 2);
});
