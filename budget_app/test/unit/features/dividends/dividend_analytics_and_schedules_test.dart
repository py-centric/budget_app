import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/dividends/domain/entities/dividend_payment.dart';
import 'package:budget_app/features/dividends/domain/entities/dividend_schedule.dart';
import 'package:budget_app/features/dividends/domain/usecases/calculate_dividend_analytics.dart';
import 'package:budget_app/features/dividends/domain/usecases/process_due_dividend_schedules.dart';

void main() {
  group('CalculateDividendAnalytics', () {
    const analytics = CalculateDividendAnalytics();

    test(
      'computes gross, net, tax withheld, DRIP totals, and portfolio yield',
      () {
        final payments = [
          DividendPayment(
            id: 'd1',
            symbol: 'VTI',
            assetName: 'Vanguard Total Stock',
            amountCents: 20000,
            taxWithheldCents: 3000,
            netAmountCents: 17000,
            paymentDate: DateTime(2026, 6, 30),
            frequency: DividendFrequency.quarterly,
            reinvested: true,
            accountId: 'acc_1',
          ),
          DividendPayment(
            id: 'd2',
            symbol: 'SCHD',
            assetName: 'Schwab US Dividend',
            amountCents: 30000,
            taxWithheldCents: 4500,
            netAmountCents: 25500,
            paymentDate: DateTime(2026, 9, 30),
            frequency: DividendFrequency.quarterly,
            reinvested: false,
            accountId: 'acc_1',
          ),
        ];

        final summary = analytics.call(
          payments: payments,
          schedules: const [],
          portfolioMarketValueCents: 1000000,
          portfolioCostBasisCents: 800000,
          referenceDate: DateTime(2026, 11, 24),
        );

        expect(summary.trailing12MonthGrossCents, 50000);
        expect(summary.trailing12MonthNetCents, 42500);
        expect(summary.totalTaxWithheldCents, 7500);
        expect(summary.reinvestedCents, 17000);
        expect(summary.portfolioYieldPct, closeTo(5.0, 0.01));
        expect(summary.yieldOnCostPct, closeTo(6.25, 0.01));
      },
    );
  });

  group('ProcessDueDividendSchedules', () {
    const processor = ProcessDueDividendSchedules();

    test('generates due dividend payments and advances nextPaymentDate', () {
      final schedule = DividendSchedule(
        id: 'ds_1',
        symbol: 'VTI',
        assetName: 'Vanguard Total Stock',
        frequency: DividendFrequency.quarterly,
        amountPerDistributionCents: 15000,
        nextPaymentDate: DateTime(2026, 11, 1),
        reinvested: true,
        accountId: 'acc_1',
        active: true,
      );

      final result = processor.call(
        schedules: [schedule],
        asOfDate: DateTime(2026, 11, 24),
      );

      expect(result.generatedPayments.length, 1);
      expect(result.generatedPayments.first.amountCents, 15000);
      expect(
        result.updatedSchedules.first.nextPaymentDate,
        DateTime(2027, 2, 1),
      );
    });
  });
}
