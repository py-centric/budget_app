import 'dart:math' as math;
import 'package:equatable/equatable.dart';
import '../entities/employee.dart';

class PayeCalculationResult extends Equatable {
  final int monthlyIncomeTaxCents;
  final int monthlyEmployeeSocialCents;
  final int monthlyEmployerLeviesCents;
  final double effectiveTaxRatePct;

  const PayeCalculationResult({
    required this.monthlyIncomeTaxCents,
    required this.monthlyEmployeeSocialCents,
    required this.monthlyEmployerLeviesCents,
    required this.effectiveTaxRatePct,
  });

  @override
  List<Object?> get props => [
    monthlyIncomeTaxCents,
    monthlyEmployeeSocialCents,
    monthlyEmployerLeviesCents,
    effectiveTaxRatePct,
  ];
}

/// Deterministic offline PAYE and statutory levy calculator in integer cents.
class CalculatePayeSchedule {
  const CalculatePayeSchedule();

  PayeCalculationResult call({
    required int monthlyGrossTaxableCents,
    required int preTaxPensionCents,
    required PayrollTaxSchedule schedule,
  }) {
    if (monthlyGrossTaxableCents <= 0) {
      return const PayeCalculationResult(
        monthlyIncomeTaxCents: 0,
        monthlyEmployeeSocialCents: 0,
        monthlyEmployerLeviesCents: 0,
        effectiveTaxRatePct: 0,
      );
    }

    final taxableMonthly = math.max<int>(
      0,
      monthlyGrossTaxableCents - math.max<int>(0, preTaxPensionCents),
    );
    final annualTaxable = taxableMonthly * 12;

    int annualTaxCents;
    int monthlyEmpSocial;
    int monthlyEmprLevies;

    switch (schedule) {
      case PayrollTaxSchedule.zaSars:
        // South African SARS progressive brackets (minor units = ZAR cents)
        annualTaxCents = _progressiveTax(annualTaxable, const [
          (23710000, 0.18),
          (37050000, 0.26),
          (51280000, 0.31),
          (67300000, 0.36),
          (85790000, 0.39),
          (181700000, 0.41),
          (null, 0.45),
        ]);
        // Primary rebate R17,235/yr = 1,723,500 cents
        annualTaxCents = math.max<int>(0, annualTaxCents - 1723500);
        // UIF 1% capped at R177.12/mo (17,712 cents); Employer UIF 1% + SDL 1%
        monthlyEmpSocial = math.min<int>(
          (monthlyGrossTaxableCents * 0.01).round(),
          17712,
        );
        final employerSdl = (monthlyGrossTaxableCents * 0.01).round();
        monthlyEmprLevies = monthlyEmpSocial + employerSdl;

      case PayrollTaxSchedule.ukHmrc:
        // UK HMRC Personal Allowance 12,570 GBP (1,257,000 pence)
        final ukTaxable = math.max<int>(0, annualTaxable - 1257000);
        annualTaxCents = _progressiveTax(ukTaxable, const [
          (3770000, 0.20),
          (11257000, 0.40),
          (null, 0.45),
        ]);
        final niBase = math.max<int>(0, monthlyGrossTaxableCents - 104800);
        monthlyEmpSocial = (niBase * 0.08).round();
        monthlyEmprLevies =
            (math.max<int>(0, monthlyGrossTaxableCents - 75800) * 0.138)
                .round();

      case PayrollTaxSchedule.usFederal:
        // US Federal standard deduction 14,600 USD (1,460,000 cents)
        final usTaxable = math.max<int>(0, annualTaxable - 1460000);
        annualTaxCents = _progressiveTax(usTaxable, const [
          (1160000, 0.10),
          (4715000, 0.12),
          (10052500, 0.22),
          (19195000, 0.24),
          (24372500, 0.32),
          (60935000, 0.35),
          (null, 0.37),
        ]);
        // FICA 6.2% Social Security + 1.45% Medicare = 7.65%
        monthlyEmpSocial = (monthlyGrossTaxableCents * 0.0765).round();
        monthlyEmprLevies = monthlyEmpSocial;
    }

    final monthlyTax = (annualTaxCents / 12.0).round();
    final effectivePct = monthlyGrossTaxableCents > 0
        ? ((monthlyTax + monthlyEmpSocial) / monthlyGrossTaxableCents) * 100.0
        : 0.0;

    return PayeCalculationResult(
      monthlyIncomeTaxCents: monthlyTax,
      monthlyEmployeeSocialCents: monthlyEmpSocial,
      monthlyEmployerLeviesCents: monthlyEmprLevies,
      effectiveTaxRatePct: effectivePct,
    );
  }

  static int _progressiveTax(int annualCents, List<(int?, double)> brackets) {
    var tax = 0.0;
    var prevLimit = 0;
    for (final (upper, rate) in brackets) {
      if (annualCents <= prevLimit) break;
      final slice = upper == null
          ? annualCents - prevLimit
          : math.min(annualCents, upper) - prevLimit;
      if (slice > 0) {
        tax += slice * rate;
      }
      if (upper == null) break;
      prevLimit = upper;
    }
    return tax.round();
  }
}
