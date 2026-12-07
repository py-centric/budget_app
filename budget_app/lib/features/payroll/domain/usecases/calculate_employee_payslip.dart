import 'dart:math' as math;
import 'package:budget_app/core/utils/money_units.dart';
import '../entities/employee.dart';
import '../entities/payslip.dart';
import 'calculate_paye_schedule.dart';

class CalculateEmployeePayslip {
  final CalculatePayeSchedule _payeSchedule;

  const CalculateEmployeePayslip({
    CalculatePayeSchedule payeSchedule = const CalculatePayeSchedule(),
  }) : _payeSchedule = payeSchedule;

  Payslip call({
    required Employee employee,
    required String payrollRunId,
    required String payslipId,
    required String payslipNumber,
    required String periodMonth,
    required DateTime payDate,
    required String currency,
    double? hoursWorked,
    double overtimeHours = 0,
    double overtimeMultiplier = 1.5,
    int bonusCents = 0,
    int? allowanceCents,
    int reimbursementCents = 0,
    int otherDeductionsCents = 0,
    List<Payslip> priorYearPayslips = const [],
    String? notes,
  }) {
    final stdHours = math.max(1.0, employee.standardHoursPerMonth);
    final actualHours = hoursWorked != null
        ? math.max(0.0, hoursWorked)
        : stdHours;
    final otHours = math.max(0.0, overtimeHours);
    final otMult = math.max(1.0, overtimeMultiplier);

    final basePayCents = employee.payBasis == PayBasis.hourly
        ? (math.max(0, employee.baseRateCents) * actualHours).round()
        : math.max(0, employee.baseRateCents);

    final hourlyEquivCents = employee.payBasis == PayBasis.hourly
        ? math.max(0, employee.baseRateCents).toDouble()
        : math.max(0, employee.baseRateCents) / stdHours;

    final overtimePayCents = (hourlyEquivCents * otHours * otMult).round();
    final safeBonus = math.max(0, bonusCents);
    final safeAllowances = math.max(
      0,
      allowanceCents ?? employee.defaultAllowanceCents,
    );
    final safeReimbursements = math.max(0, reimbursementCents);

    final grossTaxable =
        basePayCents + overtimePayCents + safeBonus + safeAllowances;
    final totalGross = grossTaxable + safeReimbursements;

    final isContractor = employee.employmentType == EmploymentType.contractor;
    final pensionCents = isContractor
        ? 0
        : MoneyUnits.percentOfCents(
            basePayCents,
            employee.pensionContributionPct.clamp(0.0, 50.0),
          );

    var payeCents = 0;
    var empSocialCents = 0;
    var employerLeviesCents = 0;
    var effectiveTaxPct = 0.0;

    if (!isContractor && grossTaxable > 0) {
      final paye = _payeSchedule.call(
        monthlyGrossTaxableCents: grossTaxable,
        preTaxPensionCents: pensionCents,
        schedule: employee.taxSchedule,
      );
      payeCents = paye.monthlyIncomeTaxCents;
      empSocialCents = paye.monthlyEmployeeSocialCents;
      employerLeviesCents = paye.monthlyEmployerLeviesCents;
      effectiveTaxPct = paye.effectiveTaxRatePct;
    }

    final medicalCents = isContractor
        ? 0
        : math.max(0, employee.medicalDeductionCents);
    final safeOtherDed = math.max(0, otherDeductionsCents);
    final totalDeductions =
        pensionCents + payeCents + empSocialCents + medicalCents + safeOtherDed;
    final netPay = math.max(0, totalGross - totalDeductions);
    final employerCost = totalGross + employerLeviesCents;

    final priorGross = priorYearPayslips.fold<int>(
      0,
      (s, p) => s + p.totalGrossCents,
    );
    final priorTax = priorYearPayslips.fold<int>(
      0,
      (s, p) => s + p.incomeTaxPayeCents,
    );
    final priorNet = priorYearPayslips.fold<int>(
      0,
      (s, p) => s + p.netPayCents,
    );

    return Payslip(
      id: payslipId,
      payslipNumber: payslipNumber,
      payrollRunId: payrollRunId,
      employeeId: employee.id,
      employeeName: employee.fullName,
      employeeCode: employee.employeeCode,
      roleTitle: employee.roleTitle,
      taxSchedule: employee.taxSchedule,
      periodMonth: periodMonth,
      payDate: payDate,
      currency: currency,
      hoursWorked: actualHours,
      overtimeHours: otHours,
      overtimeMultiplier: otMult,
      basePayCents: basePayCents,
      overtimePayCents: overtimePayCents,
      bonusPayCents: safeBonus,
      allowancesCents: safeAllowances,
      reimbursementsCents: safeReimbursements,
      grossTaxablePayCents: grossTaxable,
      totalGrossCents: totalGross,
      pensionDeductionCents: pensionCents,
      incomeTaxPayeCents: payeCents,
      employeeSocialLevyCents: empSocialCents,
      medicalDeductionCents: medicalCents,
      otherDeductionsCents: safeOtherDed,
      totalDeductionsCents: totalDeductions,
      employerSocialLeviesCents: employerLeviesCents,
      netPayCents: netPay,
      totalEmployerCostCents: employerCost,
      effectiveTaxRatePct: effectiveTaxPct,
      ytdGrossCents: priorGross + totalGross,
      ytdTaxCents: priorTax + payeCents,
      ytdNetCents: priorNet + netPay,
      notes: notes,
    );
  }
}
