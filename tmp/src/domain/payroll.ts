import { calculatePayePayroll } from './runRateAndTax';
import { buildSafeCsv } from './securityAndExport';
import type {
  Employee,
  PayrollRun,
  PayrollRunStatus,
  PayrollTaxSchedule,
  Payslip,
  PayslipLineAdjustment,
} from './types';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function formatPayrollPeriodLabel(periodMonth: string): string {
  const [yStr, mStr] = periodMonth.split('-');
  const year = Number(yStr) || 2026;
  const monthIdx = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
  return `${MONTH_NAMES[monthIdx]} ${year}`;
}

export function getTaxScheduleShortLabel(schedule: PayrollTaxSchedule): string {
  if (schedule === 'za_sars') return 'SARS PAYE + UIF/SDL';
  if (schedule === 'uk_hmrc') return 'HMRC PAYE + Class 1 NI';
  return 'US Federal + FICA';
}

export interface CalculatePayslipParams {
  employee: Employee;
  periodMonth: string; // YYYY-MM
  payDate: string; // YYYY-MM-DD
  currency: string;
  payrollRunId: string;
  payslipId: string;
  payslipNumber: string;
  adjustment?: PayslipLineAdjustment;
  priorRuns?: PayrollRun[];
}

export function calculateEmployeePayslip(params: CalculatePayslipParams): Payslip {
  const { employee, adjustment, periodMonth, payDate, currency } = params;
  const stdHours = Math.max(1, Number(employee.standardHoursPerMonth) || 160);
  const hoursWorked =
    adjustment?.hoursWorked !== undefined && Number.isFinite(adjustment.hoursWorked)
      ? Math.max(0, Number(adjustment.hoursWorked))
      : stdHours;
  const overtimeHours = Math.max(0, Number(adjustment?.overtimeHours) || 0);
  const overtimeMultiplier =
    adjustment?.overtimeMultiplier !== undefined && Number.isFinite(adjustment.overtimeMultiplier)
      ? Math.max(1, Number(adjustment.overtimeMultiplier))
      : 1.5;

  const basePay =
    employee.payBasis === 'hourly'
      ? round2(Math.max(0, employee.baseRate) * hoursWorked)
      : round2(Math.max(0, employee.baseRate));

  const hourlyEquivalent =
    employee.payBasis === 'hourly'
      ? Math.max(0, employee.baseRate)
      : Math.max(0, employee.baseRate) / stdHours;

  const overtimePay = round2(hourlyEquivalent * overtimeHours * overtimeMultiplier);
  const bonusPay = round2(Math.max(0, Number(adjustment?.bonusAmount) || 0));
  const allowances = round2(
    adjustment?.allowanceAmount !== undefined && Number.isFinite(adjustment.allowanceAmount)
      ? Math.max(0, Number(adjustment.allowanceAmount))
      : Math.max(0, Number(employee.defaultAllowance) || 0)
  );
  const reimbursements = round2(Math.max(0, Number(adjustment?.reimbursementAmount) || 0));

  const grossTaxablePay = round2(basePay + overtimePay + bonusPay + allowances);
  const totalGrossEarnings = round2(grossTaxablePay + reimbursements);

  const pensionPct = Math.max(0, Math.min(50, Number(employee.pensionContributionPct) || 0));
  // Pension contribution is computed on regular base pay (standard payroll practice)
  const pensionDeduction =
    employee.employmentType === 'contractor' ? 0 : round2(basePay * (pensionPct / 100));

  let incomeTaxPaye = 0;
  let employeeSocialLevy = 0;
  let employerSocialLevies = 0;
  let effectiveTaxRatePct = 0;

  // Independent contractors handle their own statutory income tax unless classified as full/part-time employees
  if (employee.employmentType !== 'contractor' && grossTaxablePay > 0) {
    const payeRes = calculatePayePayroll({
      grossPay: grossTaxablePay,
      payFrequency: 'monthly',
      schedule: employee.taxSchedule,
      preTaxDeductions: pensionDeduction,
      includeSocialLevies: true,
    });
    incomeTaxPaye = payeRes.monthlyIncomeTax;
    employeeSocialLevy = payeRes.monthlyEmployeeSocial;
    employerSocialLevies = payeRes.monthlyEmployerLevies;
    effectiveTaxRatePct = payeRes.effectiveTaxRatePct;
  }

  const medicalOrBenefitsDeduction =
    employee.employmentType === 'contractor'
      ? 0
      : round2(Math.max(0, Number(employee.medicalOrBenefitsDeduction) || 0));
  const otherDeductions = round2(Math.max(0, Number(adjustment?.otherDeductionAmount) || 0));

  const totalDeductions = round2(
    pensionDeduction +
      incomeTaxPaye +
      employeeSocialLevy +
      medicalOrBenefitsDeduction +
      otherDeductions
  );

  const netPay = round2(Math.max(0, totalGrossEarnings - totalDeductions));
  const totalEmployerCost = round2(totalGrossEarnings + employerSocialLevies);

  // Compute Year-to-Date (YTD) across prior runs in the same calendar year up to (<) periodMonth
  const targetYear = periodMonth.slice(0, 4);
  let priorGross = 0;
  let priorTax = 0;
  let priorNet = 0;

  for (const run of params.priorRuns ?? []) {
    if (run.id === params.payrollRunId) continue;
    if (!run.periodMonth.startsWith(targetYear)) continue;
    if (run.periodMonth >= periodMonth) continue;
    const match = run.payslips.find((p) => p.employeeId === employee.id);
    if (match) {
      priorGross += match.totalGrossEarnings;
      priorTax += match.incomeTaxPaye + match.employeeSocialLevy;
      priorNet += match.netPay;
    }
  }

  const ytdGross = round2(priorGross + totalGrossEarnings);
  const ytdTax = round2(priorTax + incomeTaxPaye + employeeSocialLevy);
  const ytdNet = round2(priorNet + netPay);

  return {
    id: params.payslipId,
    payslipNumber: params.payslipNumber,
    payrollRunId: params.payrollRunId,
    employeeId: employee.id,
    employeeSnapshot: {
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      roleTitle: employee.roleTitle,
      department: employee.department,
      email: employee.email,
      employmentType: employee.employmentType,
      payBasis: employee.payBasis,
      taxSchedule: employee.taxSchedule,
      taxReferenceNumber: employee.taxReferenceNumber,
      bankName: employee.bankName,
      bankAccountLast4: employee.bankAccountLast4,
      paymentMethod: employee.paymentMethod,
    },
    periodMonth,
    payDate,
    currency,
    hoursWorked,
    overtimeHours,
    overtimeMultiplier,
    basePay,
    overtimePay,
    bonusPay,
    allowances,
    reimbursements,
    grossTaxablePay,
    totalGrossEarnings,
    pensionDeduction,
    incomeTaxPaye,
    employeeSocialLevy,
    medicalOrBenefitsDeduction,
    otherDeductions,
    totalDeductions,
    employerSocialLevies,
    netPay,
    totalEmployerCost,
    effectiveTaxRatePct,
    ytdGross,
    ytdTax,
    ytdNet,
    notes: adjustment?.notes?.trim() || undefined,
  };
}

export interface BuildPayrollRunInput {
  runId: string;
  runNumber: string;
  periodMonth: string; // YYYY-MM
  payDate: string; // YYYY-MM-DD
  currency: string;
  disbursementAccountId: string;
  expenseCategoryId: string;
  employees: Employee[];
  adjustmentsByEmployeeId?: Record<string, PayslipLineAdjustment>;
  priorRuns?: PayrollRun[];
  status?: PayrollRunStatus;
  notes?: string;
  createdAt?: string;
  idFactory?: (prefix: string) => string;
}

export function buildPayrollRunDraft(input: BuildPayrollRunInput): PayrollRun {
  const makeId =
    input.idFactory ??
    ((prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`);

  const eligibleEmployees = input.employees.filter((e) => e.status === 'active');

  const payslips: Payslip[] = eligibleEmployees.map((emp, idx) => {
    const seq = String(idx + 1).padStart(3, '0');
    const payslipNumber = `PSL-${input.periodMonth}-${seq}`;
    return calculateEmployeePayslip({
      employee: emp,
      periodMonth: input.periodMonth,
      payDate: input.payDate,
      currency: input.currency,
      payrollRunId: input.runId,
      payslipId: makeId('psl'),
      payslipNumber,
      adjustment: input.adjustmentsByEmployeeId?.[emp.id],
      priorRuns: input.priorRuns,
    });
  });

  return recalculatePayrollRunTotals({
    id: input.runId,
    runNumber: input.runNumber,
    periodMonth: input.periodMonth,
    periodLabel: formatPayrollPeriodLabel(input.periodMonth),
    payDate: input.payDate,
    status: input.status ?? 'draft',
    currency: input.currency,
    disbursementAccountId: input.disbursementAccountId,
    expenseCategoryId: input.expenseCategoryId,
    payslips,
    totalGross: 0,
    totalTaxAndDeductions: 0,
    totalEmployerLevies: 0,
    totalNetPay: 0,
    totalEmployerCost: 0,
    notes: input.notes?.trim() || undefined,
    createdAt: input.createdAt ?? new Date().toISOString(),
  });
}

export function recalculatePayrollRunTotals(run: PayrollRun): PayrollRun {
  const totalGross = round2(run.payslips.reduce((s, p) => s + p.totalGrossEarnings, 0));
  const totalTaxAndDeductions = round2(run.payslips.reduce((s, p) => s + p.totalDeductions, 0));
  const totalEmployerLevies = round2(
    run.payslips.reduce((s, p) => s + p.employerSocialLevies, 0)
  );
  const totalNetPay = round2(run.payslips.reduce((s, p) => s + p.netPay, 0));
  const totalEmployerCost = round2(
    run.payslips.reduce((s, p) => s + p.totalEmployerCost, 0)
  );

  return {
    ...run,
    totalGross,
    totalTaxAndDeductions,
    totalEmployerLevies,
    totalNetPay,
    totalEmployerCost,
  };
}

export interface PayrollAnalyticsSummary {
  activeHeadcount: number;
  fullTimeCount: number;
  partTimeCount: number;
  contractorCount: number;
  monthlyBaselineEmployerCost: number;
  latestRunPeriodLabel: string;
  latestRunGross: number;
  latestRunNetPay: number;
  latestRunStatutoryLiability: number; // PAYE + Employee Social + Employer Levies
  latestRunEmployerCost: number;
  ytdDisbursedNet: number;
  ytdTotalEmployerCost: number;
  departmentBreakdown: { department: string; headcount: number; monthlyCost: number }[];
}

export function summarizePayrollAnalytics(
  employees: Employee[],
  payrollRuns: PayrollRun[],
  referenceYear = '2026'
): PayrollAnalyticsSummary {
  const active = employees.filter((e) => e.status === 'active');
  const fullTimeCount = active.filter((e) => e.employmentType === 'full_time').length;
  const partTimeCount = active.filter((e) => e.employmentType === 'part_time').length;
  const contractorCount = active.filter((e) => e.employmentType === 'contractor').length;

  const deptMap = new Map<string, { headcount: number; monthlyCost: number }>();
  let monthlyBaselineEmployerCost = 0;

  for (const emp of active) {
    const est = calculateEmployeePayslip({
      employee: emp,
      periodMonth: `${referenceYear}-11`,
      payDate: `${referenceYear}-11-25`,
      currency: 'USD',
      payrollRunId: 'est',
      payslipId: 'est_psl',
      payslipNumber: 'EST',
    });
    monthlyBaselineEmployerCost += est.totalEmployerCost;
    const dept = emp.department || 'General';
    const curr = deptMap.get(dept) ?? { headcount: 0, monthlyCost: 0 };
    curr.headcount += 1;
    curr.monthlyCost = round2(curr.monthlyCost + est.totalEmployerCost);
    deptMap.set(dept, curr);
  }

  const sortedRuns = [...payrollRuns].sort((a, b) =>
    b.periodMonth.localeCompare(a.periodMonth)
  );
  const latest = sortedRuns[0];

  const latestStatutory = latest
    ? round2(
        latest.payslips.reduce(
          (s, p) => s + p.incomeTaxPaye + p.employeeSocialLevy + p.employerSocialLevies,
          0
        )
      )
    : 0;

  const paidRunsInYear = payrollRuns.filter(
    (r) => r.status === 'paid' && r.periodMonth.startsWith(referenceYear)
  );
  const ytdDisbursedNet = round2(paidRunsInYear.reduce((s, r) => s + r.totalNetPay, 0));
  const ytdTotalEmployerCost = round2(
    paidRunsInYear.reduce((s, r) => s + r.totalEmployerCost, 0)
  );

  const departmentBreakdown = Array.from(deptMap.entries())
    .map(([department, info]) => ({ department, ...info }))
    .sort((a, b) => b.monthlyCost - a.monthlyCost);

  return {
    activeHeadcount: active.length,
    fullTimeCount,
    partTimeCount,
    contractorCount,
    monthlyBaselineEmployerCost: round2(monthlyBaselineEmployerCost),
    latestRunPeriodLabel: latest?.periodLabel ?? 'No runs yet',
    latestRunGross: latest?.totalGross ?? 0,
    latestRunNetPay: latest?.totalNetPay ?? 0,
    latestRunStatutoryLiability: latestStatutory,
    latestRunEmployerCost: latest?.totalEmployerCost ?? 0,
    ytdDisbursedNet,
    ytdTotalEmployerCost,
    departmentBreakdown,
  };
}

export function buildPayrollRunRegisterCsv(run: PayrollRun): string {
  const headers = [
    'PayslipNumber',
    'Period',
    'PayDate',
    'EmployeeCode',
    'EmployeeName',
    'Department',
    'Role',
    'EmploymentType',
    'TaxSchedule',
    'HoursWorked',
    'OvertimeHours',
    'BasePay',
    'OvertimePay',
    'BonusPay',
    'Allowances',
    'Reimbursements',
    'TotalGrossEarnings',
    'PensionDeduction',
    'IncomeTaxPAYE',
    'EmployeeSocialLevy',
    'BenefitsDeduction',
    'OtherDeductions',
    'TotalDeductions',
    'NetPay',
    'EmployerSocialLevies',
    'TotalEmployerCost',
    'PaymentMethod',
    'BankLast4',
  ];

  const rows = run.payslips.map((p) => [
    p.payslipNumber,
    run.periodMonth,
    p.payDate,
    p.employeeSnapshot.employeeCode,
    p.employeeSnapshot.fullName,
    p.employeeSnapshot.department,
    p.employeeSnapshot.roleTitle,
    p.employeeSnapshot.employmentType,
    p.employeeSnapshot.taxSchedule,
    p.hoursWorked,
    p.overtimeHours,
    p.basePay,
    p.overtimePay,
    p.bonusPay,
    p.allowances,
    p.reimbursements,
    p.totalGrossEarnings,
    p.pensionDeduction,
    p.incomeTaxPaye,
    p.employeeSocialLevy,
    p.medicalOrBenefitsDeduction,
    p.otherDeductions,
    p.totalDeductions,
    p.netPay,
    p.employerSocialLevies,
    p.totalEmployerCost,
    p.employeeSnapshot.paymentMethod,
    p.employeeSnapshot.bankAccountLast4,
  ]);

  return buildSafeCsv(headers, rows);
}

export function buildXeroPayrollJournalCsv(run: PayrollRun): string {
  const headers = [
    '*Narration',
    '*Date',
    'Description',
    '*AccountCode',
    '*TaxRate',
    '*LineAmount',
  ];

  const narration = `Payroll Journal ${run.runNumber} (${run.periodLabel})`;
  const totalWagesGross = round2(
    run.payslips.reduce((s, p) => s + p.grossTaxablePay, 0)
  );
  const totalReimbursements = round2(
    run.payslips.reduce((s, p) => s + p.reimbursements, 0)
  );
  const totalPayeAndSocial = round2(
    run.payslips.reduce((s, p) => s + p.incomeTaxPaye + p.employeeSocialLevy + p.employerSocialLevies, 0)
  );
  const totalPensionAndBenefits = round2(
    run.payslips.reduce(
      (s, p) => s + p.pensionDeduction + p.medicalOrBenefitsDeduction + p.otherDeductions,
      0
    )
  );

  const rows: (string | number)[][] = [
    [narration, run.payDate, 'Gross Salaries & Wages Expense', '477', 'Tax Exempt (0%)', totalWagesGross],
  ];

  if (totalReimbursements > 0) {
    rows.push([
      narration,
      run.payDate,
      'Employee Expense Reimbursements',
      '478',
      'Tax Exempt (0%)',
      totalReimbursements,
    ]);
  }
  if (run.totalEmployerLevies > 0) {
    rows.push([
      narration,
      run.payDate,
      'Employer Statutory Payroll Taxes & Levies',
      '479',
      'Tax Exempt (0%)',
      run.totalEmployerLevies,
    ]);
  }
  if (totalPayeAndSocial > 0) {
    rows.push([
      narration,
      run.payDate,
      'PAYE & Statutory Levies Payable',
      '825',
      'Tax Exempt (0%)',
      -totalPayeAndSocial,
    ]);
  }
  if (totalPensionAndBenefits > 0) {
    rows.push([
      narration,
      run.payDate,
      'Retirement & Benefits Deductions Payable',
      '826',
      'Tax Exempt (0%)',
      -totalPensionAndBenefits,
    ]);
  }
  rows.push([
    narration,
    run.payDate,
    'Net Wages Payable / Bank Clearing',
    '804',
    'Tax Exempt (0%)',
    -run.totalNetPay,
  ]);

  return buildSafeCsv(headers, rows);
}

export function createSeedEmployees(): Employee[] {
  return [
    {
      id: 'emp_1',
      employeeCode: 'EMP-001',
      fullName: 'Maya Lin-Kowalski',
      roleTitle: 'Principal Systems Architect',
      department: 'Engineering',
      email: 'maya.lin@alderstone.example',
      employmentType: 'full_time',
      payBasis: 'salaried',
      baseRate: 6800,
      standardHoursPerMonth: 160,
      taxSchedule: 'us_federal',
      taxReferenceNumber: 'TIN-904-22-8810',
      pensionContributionPct: 5,
      medicalOrBenefitsDeduction: 180,
      defaultAllowance: 150,
      bankName: 'First Republic Trust',
      bankAccountLast4: '7741',
      paymentMethod: 'ACH / EFT',
      startDate: '2025-03-01',
      status: 'active',
    },
    {
      id: 'emp_2',
      employeeCode: 'EMP-002',
      fullName: 'Sipho Ndlovu',
      roleTitle: 'Lead Financial Data Analyst',
      department: 'Advisory',
      email: 'sipho.ndlovu@alderstone.example',
      employmentType: 'full_time',
      payBasis: 'salaried',
      baseRate: 5200,
      standardHoursPerMonth: 160,
      taxSchedule: 'za_sars',
      taxReferenceNumber: 'SARS-9410283119',
      pensionContributionPct: 7.5,
      medicalOrBenefitsDeduction: 145,
      defaultAllowance: 100,
      bankName: 'Standard Treasury Bank',
      bankAccountLast4: '3109',
      paymentMethod: 'ACH / EFT',
      startDate: '2025-06-15',
      status: 'active',
    },
    {
      id: 'emp_3',
      employeeCode: 'EMP-003',
      fullName: 'Clara Beaumont',
      roleTitle: 'Product Design Specialist',
      department: 'Design',
      email: 'clara.beaumont@alderstone.example',
      employmentType: 'part_time',
      payBasis: 'hourly',
      baseRate: 48,
      standardHoursPerMonth: 80,
      taxSchedule: 'uk_hmrc',
      taxReferenceNumber: 'NI-QQ-481209-C',
      pensionContributionPct: 4,
      medicalOrBenefitsDeduction: 0,
      defaultAllowance: 60,
      bankName: 'Barclays Commercial',
      bankAccountLast4: '5592',
      paymentMethod: 'Wire Transfer',
      startDate: '2026-01-10',
      status: 'active',
    },
    {
      id: 'emp_4',
      employeeCode: 'EMP-004',
      fullName: 'Devon Patel',
      roleTitle: 'Security Compliance Auditor',
      department: 'Operations',
      email: 'devon.patel@alderstone.example',
      employmentType: 'contractor',
      payBasis: 'hourly',
      baseRate: 75,
      standardHoursPerMonth: 40,
      taxSchedule: 'us_federal',
      taxReferenceNumber: 'EIN-88-3920144',
      pensionContributionPct: 0,
      medicalOrBenefitsDeduction: 0,
      defaultAllowance: 0,
      bankName: 'Mercury Commercial',
      bankAccountLast4: '9024',
      paymentMethod: 'ACH / EFT',
      startDate: '2026-04-01',
      status: 'active',
    },
  ];
}

export function createSeedPayrollRuns(employees?: Employee[]): PayrollRun[] {
  const roster = employees ?? createSeedEmployees();

  const octRun = buildPayrollRunDraft({
    runId: 'pr_2026_10',
    runNumber: 'PR-2026-10',
    periodMonth: '2026-10',
    payDate: '2026-10-28',
    currency: 'USD',
    disbursementAccountId: 'acc_business',
    expenseCategoryId: 'cat_payroll_exp',
    employees: roster,
    status: 'paid',
    notes: 'October 2026 monthly payroll settled via ACH & SWIFT batch.',
    createdAt: '2026-10-25T10:00:00Z',
    idFactory: (prefix) => `${prefix}_oct_${Math.random().toString(36).slice(2, 6)}`,
  });
  // Stabilize deterministic payslip IDs for seed consistency
  octRun.payslips = octRun.payslips.map((p, i) => ({
    ...p,
    id: `psl_2026_10_${i + 1}`,
  }));
  octRun.paidAt = '2026-10-28T15:30:00Z';

  const novRun = buildPayrollRunDraft({
    runId: 'pr_2026_11',
    runNumber: 'PR-2026-11',
    periodMonth: '2026-11',
    payDate: '2026-11-27',
    currency: 'USD',
    disbursementAccountId: 'acc_business',
    expenseCategoryId: 'cat_payroll_exp',
    employees: roster,
    adjustmentsByEmployeeId: {
      emp_1: {
        overtimeHours: 4,
        bonusAmount: 450,
        reimbursementAmount: 120,
        notes: 'Q4 production migration bonus & cloud travel reimbursement',
      },
      emp_3: {
        hoursWorked: 84,
        overtimeHours: 2,
        notes: 'Includes Client Portal UI sprint hours',
      },
    },
    priorRuns: [octRun],
    status: 'approved',
    notes: 'November 2026 payroll verified and ready for disbursement.',
    createdAt: '2026-11-20T09:15:00Z',
    idFactory: (prefix) => `${prefix}_nov_${Math.random().toString(36).slice(2, 6)}`,
  });
  novRun.payslips = novRun.payslips.map((p, i) => ({
    ...p,
    id: `psl_2026_11_${i + 1}`,
  }));

  return [novRun, octRun];
}
