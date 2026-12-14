import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/payroll/domain/entities/employee.dart';
import 'package:budget_app/features/payroll/domain/usecases/calculate_paye_schedule.dart';
import 'package:budget_app/features/payroll/domain/usecases/calculate_employee_payslip.dart';
import 'package:budget_app/features/payroll/domain/usecases/generate_payslip_pdf.dart';

void main() {
  group('CalculatePayeSchedule', () {
    const paye = CalculatePayeSchedule();

    test('computes ZA SARS PAYE, UIF, and SDL in integer cents', () {
      final result = paye.call(
        monthlyGrossTaxableCents: 4500000,
        preTaxPensionCents: 337500,
        schedule: PayrollTaxSchedule.zaSars,
      );

      expect(result.monthlyIncomeTaxCents, greaterThan(0));
      expect(result.monthlyEmployeeSocialCents, lessThanOrEqualTo(17712));
      expect(result.monthlyEmployerLeviesCents, greaterThan(0));
      expect(result.effectiveTaxRatePct, greaterThan(0));
    });

    test('supports UK HMRC and US Federal schedules', () {
      final uk = paye.call(
        monthlyGrossTaxableCents: 500000,
        preTaxPensionCents: 25000,
        schedule: PayrollTaxSchedule.ukHmrc,
      );
      final us = paye.call(
        monthlyGrossTaxableCents: 600000,
        preTaxPensionCents: 30000,
        schedule: PayrollTaxSchedule.usFederal,
      );

      expect(uk.monthlyIncomeTaxCents, greaterThan(0));
      expect(us.monthlyIncomeTaxCents, greaterThan(0));
    });
  });

  group('CalculateEmployeePayslip & PDF', () {
    const calculator = CalculateEmployeePayslip();
    const pdfGen = GeneratePayslipPdf();

    test(
      'calculates salaried employee with overtime, bonus, and PDF output',
      () async {
        final employee = Employee(
          id: 'emp_1',
          employeeCode: 'EMP-001',
          fullName: 'Thabo Mokoena',
          roleTitle: 'Staff Engineer',
          department: 'Engineering',
          email: 'thabo@example.com',
          employmentType: EmploymentType.fullTime,
          payBasis: PayBasis.salaried,
          baseRateCents: 4500000,
          standardHoursPerMonth: 160,
          taxSchedule: PayrollTaxSchedule.zaSars,
          pensionContributionPct: 7.5,
          medicalDeductionCents: 250000,
          defaultAllowanceCents: 100000,
          bankName: 'FNB',
          bankAccountLast4: '4321',
          startDate: DateTime(2025, 1, 1),
        );

        final slip = calculator.call(
          employee: employee,
          payrollRunId: 'run_1',
          payslipId: 'ps_1',
          payslipNumber: 'PS-2026-11-001',
          periodMonth: '2026-11',
          payDate: DateTime(2026, 11, 25),
          currency: 'ZAR',
          overtimeHours: 8,
          bonusCents: 500000,
        );

        expect(slip.basePayCents, 4500000);
        expect(slip.overtimePayCents, greaterThan(0));
        expect(slip.bonusPayCents, 500000);
        expect(slip.netPayCents, lessThan(slip.totalGrossCents));
        expect(slip.totalEmployerCostCents, greaterThan(slip.totalGrossCents));

        final pdfBytes = await pdfGen.call(slip, companyName: 'PyCentric Ltd');
        expect(pdfBytes.length, greaterThan(400));
        expect(String.fromCharCodes(pdfBytes.take(4)), '%PDF');
      },
    );

    test('exempts independent contractors from PAYE and statutory levies', () {
      final contractor = Employee(
        id: 'emp_2',
        employeeCode: 'CON-001',
        fullName: 'Alex Contractor',
        roleTitle: 'Designer',
        department: 'Design',
        email: 'alex@example.com',
        employmentType: EmploymentType.contractor,
        payBasis: PayBasis.hourly,
        baseRateCents: 10000,
        standardHoursPerMonth: 160,
        taxSchedule: PayrollTaxSchedule.zaSars,
        startDate: DateTime(2026, 1, 1),
      );

      final slip = calculator.call(
        employee: contractor,
        payrollRunId: 'run_1',
        payslipId: 'ps_2',
        payslipNumber: 'PS-2026-11-002',
        periodMonth: '2026-11',
        payDate: DateTime(2026, 11, 25),
        currency: 'USD',
        hoursWorked: 100,
      );

      expect(slip.basePayCents, 1000000);
      expect(slip.incomeTaxPayeCents, 0);
      expect(slip.employeeSocialLevyCents, 0);
      expect(slip.netPayCents, 1000000);
    });
  });
}
