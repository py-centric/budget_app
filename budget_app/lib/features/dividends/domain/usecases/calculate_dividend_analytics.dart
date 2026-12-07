import 'package:equatable/equatable.dart';
import '../entities/dividend_payment.dart';
import '../entities/dividend_schedule.dart';

class DividendPortfolioSummary extends Equatable {
  final int trailing12MonthGrossCents;
  final int trailing12MonthNetCents;
  final int totalTaxWithheldCents;
  final int reinvestedCents;
  final int cashPaidCents;
  final int projectedAnnualFromSchedulesCents;
  final double portfolioYieldPct;
  final double yieldOnCostPct;

  const DividendPortfolioSummary({
    required this.trailing12MonthGrossCents,
    required this.trailing12MonthNetCents,
    required this.totalTaxWithheldCents,
    required this.reinvestedCents,
    required this.cashPaidCents,
    required this.projectedAnnualFromSchedulesCents,
    required this.portfolioYieldPct,
    required this.yieldOnCostPct,
  });

  @override
  List<Object?> get props => [
    trailing12MonthGrossCents,
    trailing12MonthNetCents,
    totalTaxWithheldCents,
    reinvestedCents,
    cashPaidCents,
    projectedAnnualFromSchedulesCents,
    portfolioYieldPct,
    yieldOnCostPct,
  ];
}

class CalculateDividendAnalytics {
  const CalculateDividendAnalytics();

  DividendPortfolioSummary call({
    required List<DividendPayment> payments,
    required List<DividendSchedule> schedules,
    required int portfolioMarketValueCents,
    required int portfolioCostBasisCents,
    DateTime? referenceDate,
  }) {
    final now = referenceDate ?? DateTime.now();
    final cutoff = DateTime(now.year - 1, now.month, now.day);

    var gross12m = 0;
    var net12m = 0;
    var tax12m = 0;
    var reinvested12m = 0;
    var cash12m = 0;

    for (final p in payments) {
      if (p.paymentDate.isBefore(cutoff)) continue;
      gross12m += p.amountCents;
      net12m += p.netAmountCents;
      tax12m += p.taxWithheldCents;
      if (p.reinvested) {
        reinvested12m += p.netAmountCents;
      } else {
        cash12m += p.netAmountCents;
      }
    }

    var projectedAnnual = 0;
    for (final s in schedules) {
      if (!s.active) continue;
      projectedAnnual +=
          s.amountPerDistributionCents * s.frequency.periodsPerYear;
    }

    final annualIncome = gross12m > 0 ? gross12m : projectedAnnual;
    final yieldPct = portfolioMarketValueCents > 0
        ? (annualIncome / portfolioMarketValueCents) * 100.0
        : 0.0;
    final yieldOnCost = portfolioCostBasisCents > 0
        ? (annualIncome / portfolioCostBasisCents) * 100.0
        : 0.0;

    return DividendPortfolioSummary(
      trailing12MonthGrossCents: gross12m,
      trailing12MonthNetCents: net12m,
      totalTaxWithheldCents: tax12m,
      reinvestedCents: reinvested12m,
      cashPaidCents: cash12m,
      projectedAnnualFromSchedulesCents: projectedAnnual,
      portfolioYieldPct: yieldPct,
      yieldOnCostPct: yieldOnCost,
    );
  }
}
