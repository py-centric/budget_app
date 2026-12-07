import 'package:equatable/equatable.dart';
import 'employee.dart';

enum PayrollRunStatus { draft, approved, paid }

class Payslip extends Equatable {
  final String id;
  final String payslipNumber;
  final String payrollRunId;
  final String employeeId;
  final String employeeName;
  final String employeeCode;
  final String roleTitle;
  final PayrollTaxSchedule taxSchedule;
  final String periodMonth;
  final DateTime payDate;
  final String currency;
  final double hoursWorked;
  final double overtimeHours;
  final double overtimeMultiplier;
  final int basePayCents;
  final int overtimePayCents;
  final int bonusPayCents;
  final int allowancesCents;
  final int reimbursementsCents;
  final int grossTaxablePayCents;
  final int totalGrossCents;
  final int pensionDeductionCents;
  final int incomeTaxPayeCents;
  final int employeeSocialLevyCents;
  final int medicalDeductionCents;
  final int otherDeductionsCents;
  final int totalDeductionsCents;
  final int employerSocialLeviesCents;
  final int netPayCents;
  final int totalEmployerCostCents;
  final double effectiveTaxRatePct;
  final int ytdGrossCents;
  final int ytdTaxCents;
  final int ytdNetCents;
  final String? notes;

  const Payslip({
    required this.id,
    required this.payslipNumber,
    required this.payrollRunId,
    required this.employeeId,
    required this.employeeName,
    required this.employeeCode,
    required this.roleTitle,
    required this.taxSchedule,
    required this.periodMonth,
    required this.payDate,
    required this.currency,
    required this.hoursWorked,
    required this.overtimeHours,
    required this.overtimeMultiplier,
    required this.basePayCents,
    required this.overtimePayCents,
    required this.bonusPayCents,
    required this.allowancesCents,
    required this.reimbursementsCents,
    required this.grossTaxablePayCents,
    required this.totalGrossCents,
    required this.pensionDeductionCents,
    required this.incomeTaxPayeCents,
    required this.employeeSocialLevyCents,
    required this.medicalDeductionCents,
    required this.otherDeductionsCents,
    required this.totalDeductionsCents,
    required this.employerSocialLeviesCents,
    required this.netPayCents,
    required this.totalEmployerCostCents,
    required this.effectiveTaxRatePct,
    required this.ytdGrossCents,
    required this.ytdTaxCents,
    required this.ytdNetCents,
    this.notes,
  });

  @override
  List<Object?> get props => [
    id,
    payslipNumber,
    payrollRunId,
    employeeId,
    periodMonth,
    payDate,
    currency,
    totalGrossCents,
    totalDeductionsCents,
    netPayCents,
    totalEmployerCostCents,
  ];
}

class PayrollRun extends Equatable {
  final String id;
  final String runNumber;
  final String periodMonth;
  final String periodLabel;
  final DateTime payDate;
  final PayrollRunStatus status;
  final String currency;
  final String disbursementAccountId;
  final String expenseCategoryId;
  final List<Payslip> payslips;
  final int totalGrossCents;
  final int totalTaxAndDeductionsCents;
  final int totalEmployerLeviesCents;
  final int totalNetPayCents;
  final int totalEmployerCostCents;
  final String? ledgerTransactionId;
  final String? notes;
  final DateTime createdAt;
  final DateTime? paidAt;

  const PayrollRun({
    required this.id,
    required this.runNumber,
    required this.periodMonth,
    required this.periodLabel,
    required this.payDate,
    required this.status,
    required this.currency,
    required this.disbursementAccountId,
    required this.expenseCategoryId,
    required this.payslips,
    required this.totalGrossCents,
    required this.totalTaxAndDeductionsCents,
    required this.totalEmployerLeviesCents,
    required this.totalNetPayCents,
    required this.totalEmployerCostCents,
    this.ledgerTransactionId,
    this.notes,
    required this.createdAt,
    this.paidAt,
  });

  @override
  List<Object?> get props => [
    id,
    runNumber,
    periodMonth,
    status,
    totalGrossCents,
    totalNetPayCents,
    totalEmployerCostCents,
  ];
}
