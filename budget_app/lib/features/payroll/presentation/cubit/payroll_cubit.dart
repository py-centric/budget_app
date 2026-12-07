import 'dart:convert';
import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../data/repositories/payroll_repository.dart';
import '../../domain/entities/employee.dart';
import '../../domain/entities/payslip.dart';
import '../../domain/usecases/calculate_employee_payslip.dart';

class PayrollState extends Equatable {
  final List<Employee> employees;
  final List<Payslip> latestPayslips;
  final int totalMonthlyEmployerCostCents;
  final bool loading;

  const PayrollState({
    this.employees = const [],
    this.latestPayslips = const [],
    this.totalMonthlyEmployerCostCents = 0,
    this.loading = false,
  });

  @override
  List<Object?> get props => [
    employees,
    latestPayslips,
    totalMonthlyEmployerCostCents,
    loading,
  ];
}

class PayrollCubit extends Cubit<PayrollState> {
  final PayrollRepository _repository;
  final CalculateEmployeePayslip _calculator;

  PayrollCubit(
    this._repository, {
    CalculateEmployeePayslip calculator = const CalculateEmployeePayslip(),
  }) : _calculator = calculator,
       super(const PayrollState());

  Future<void> loadAll() async {
    emit(PayrollState(employees: state.employees, loading: true));
    final employees = await _repository.getAllEmployees();
    final now = DateTime.now();
    final period = '${now.year}-${now.month.toString().padLeft(2, '0')}';
    final previewSlips = <Payslip>[];
    for (var i = 0; i < employees.length; i++) {
      final emp = employees[i];
      if (emp.status != EmployeeStatus.active) continue;
      previewSlips.add(
        _calculator.call(
          employee: emp,
          payrollRunId: 'preview',
          payslipId: 'ps_prev_${emp.id}',
          payslipNumber: 'PREV-${i + 1}',
          periodMonth: period,
          payDate: now,
          currency: emp.taxSchedule == PayrollTaxSchedule.zaSars
              ? 'ZAR'
              : emp.taxSchedule == PayrollTaxSchedule.ukHmrc
              ? 'GBP'
              : 'USD',
        ),
      );
    }
    final totalCost = previewSlips.fold<int>(
      0,
      (s, p) => s + p.totalEmployerCostCents,
    );
    emit(
      PayrollState(
        employees: employees,
        latestPayslips: previewSlips,
        totalMonthlyEmployerCostCents: totalCost,
        loading: false,
      ),
    );
  }

  Future<void> saveEmployee(Employee employee) async {
    await _repository.saveEmployee(employee);
    await loadAll();
  }

  Future<void> deleteEmployee(String id) async {
    await _repository.deleteEmployee(id);
    await loadAll();
  }

  Future<void> executePayrollRun({
    required String currency,
    required String disbursementAccountId,
    required String expenseCategoryId,
  }) async {
    final now = DateTime.now();
    final period = '${now.year}-${now.month.toString().padLeft(2, '0')}';
    final runId = 'pr_${now.microsecondsSinceEpoch}';
    final active = state.employees
        .where((e) => e.status == EmployeeStatus.active)
        .toList();

    final slips = <Payslip>[];
    for (var i = 0; i < active.length; i++) {
      slips.add(
        _calculator.call(
          employee: active[i],
          payrollRunId: runId,
          payslipId: 'ps_${runId}_${i + 1}',
          payslipNumber: 'PS-$period-${(i + 1).toString().padLeft(3, '0')}',
          periodMonth: period,
          payDate: now,
          currency: currency,
        ),
      );
    }

    final totalGross = slips.fold<int>(0, (s, p) => s + p.totalGrossCents);
    final totalDed = slips.fold<int>(0, (s, p) => s + p.totalDeductionsCents);
    final totalLevies = slips.fold<int>(
      0,
      (s, p) => s + p.employerSocialLeviesCents,
    );
    final totalNet = slips.fold<int>(0, (s, p) => s + p.netPayCents);
    final totalCost = slips.fold<int>(
      0,
      (s, p) => s + p.totalEmployerCostCents,
    );

    await _repository.savePayrollRunRaw(
      {
        'id': runId,
        'run_number': 'PR-$period',
        'period_month': period,
        'period_label': period,
        'pay_date': now.toIso8601String().substring(0, 10),
        'status': PayrollRunStatus.paid.name,
        'currency': currency,
        'disbursement_account_id': disbursementAccountId,
        'expense_category_id': expenseCategoryId,
        'total_gross_cents': totalGross,
        'total_tax_deductions_cents': totalDed,
        'total_employer_levies_cents': totalLevies,
        'total_net_pay_cents': totalNet,
        'total_employer_cost_cents': totalCost,
        'created_at': now.toIso8601String(),
        'paid_at': now.toIso8601String(),
      },
      slips
          .map(
            (p) => {
              'id': p.id,
              'payslip_number': p.payslipNumber,
              'payroll_run_id': p.payrollRunId,
              'employee_id': p.employeeId,
              'employee_snapshot_json': jsonEncode({
                'name': p.employeeName,
                'code': p.employeeCode,
                'role': p.roleTitle,
              }),
              'period_month': p.periodMonth,
              'pay_date': p.payDate.toIso8601String().substring(0, 10),
              'currency': p.currency,
              'hours_worked': p.hoursWorked,
              'overtime_hours': p.overtimeHours,
              'overtime_multiplier': p.overtimeMultiplier,
              'base_pay_cents': p.basePayCents,
              'overtime_pay_cents': p.overtimePayCents,
              'bonus_pay_cents': p.bonusPayCents,
              'allowances_cents': p.allowancesCents,
              'reimbursements_cents': p.reimbursementsCents,
              'gross_taxable_pay_cents': p.grossTaxablePayCents,
              'total_gross_cents': p.totalGrossCents,
              'pension_deduction_cents': p.pensionDeductionCents,
              'income_tax_paye_cents': p.incomeTaxPayeCents,
              'employee_social_levy_cents': p.employeeSocialLevyCents,
              'medical_deduction_cents': p.medicalDeductionCents,
              'other_deductions_cents': p.otherDeductionsCents,
              'total_deductions_cents': p.totalDeductionsCents,
              'employer_social_levies_cents': p.employerSocialLeviesCents,
              'net_pay_cents': p.netPayCents,
              'total_employer_cost_cents': p.totalEmployerCostCents,
              'effective_tax_rate_pct': p.effectiveTaxRatePct,
              'ytd_gross_cents': p.ytdGrossCents,
              'ytd_tax_cents': p.ytdTaxCents,
              'ytd_net_cents': p.ytdNetCents,
            },
          )
          .toList(),
    );

    await loadAll();
  }
}
