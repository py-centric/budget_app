import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/cash_flow_forecast/domain/entities/cash_flow_forecast.dart';
import 'package:budget_app/features/cash_flow_forecast/domain/usecases/build_cash_flow_forecast.dart';

void main() {
  group('BuildCashFlowForecast', () {
    const useCase = BuildCashFlowForecast();

    test(
      'projects 6-month baseline forecast with recurring bills and linear trend',
      () {
        final result = useCase.call(
          const CashFlowForecastInput(
            currency: 'ZAR',
            startingLiquidBalanceCents: 1000000,
            scenario: ForecastScenario.baseline,
            horizonMonths: 6,
            startYear: 2026,
            startMonth: 11,
            historicalMonths: [
              MonthlyActualCashFlow(
                monthKey: '2026-08',
                incomeCents: 500000,
                expenseCents: 350000,
              ),
              MonthlyActualCashFlow(
                monthKey: '2026-09',
                incomeCents: 520000,
                expenseCents: 360000,
              ),
              MonthlyActualCashFlow(
                monthKey: '2026-10',
                incomeCents: 540000,
                expenseCents: 370000,
              ),
            ],
            recurringMonthlyIncomeCents: 400000,
            recurringMonthlyExpenseCents: 250000,
          ),
        );

        expect(result.forecastPoints.length, 6);
        expect(result.historicalPoints.length, 3);
        expect(result.endingProjectedBalanceCents, greaterThan(1000000));
        expect(result.deficitMonthsCount, 0);
      },
    );

    test('flags deficit months under conservative high-expense scenario', () {
      final result = useCase.call(
        const CashFlowForecastInput(
          currency: 'USD',
          startingLiquidBalanceCents: 100000,
          scenario: ForecastScenario.conservative,
          horizonMonths: 4,
          startYear: 2026,
          startMonth: 11,
          historicalMonths: [
            MonthlyActualCashFlow(
              monthKey: '2026-10',
              incomeCents: 200000,
              expenseCents: 350000,
            ),
          ],
          recurringMonthlyIncomeCents: 150000,
          recurringMonthlyExpenseCents: 300000,
        ),
      );

      expect(result.deficitMonthsCount, greaterThan(0));
      expect(result.lowestProjectedBalanceCents, lessThan(0));
    });
  });
}
