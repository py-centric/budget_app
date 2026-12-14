import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/investments/domain/usecases/calculate_portfolio_rebalance.dart';

void main() {
  group('CalculatePortfolioRebalance', () {
    const rebalancer = CalculatePortfolioRebalance();

    test('computes drift and buy/sell rebalancing trades in integer cents', () {
      final plan = rebalancer.call(
        holdingsByClassCents: const {
          'Equity': 7000000,
          'Bond': 2000000,
          'Cash Equivalent': 1000000,
        },
        targetPctByClass: const {
          'Equity': 60.0,
          'Bond': 30.0,
          'Cash Equivalent': 10.0,
        },
        driftThresholdPct: 5.0,
      );

      expect(plan.totalPortfolioValueCents, 10000000);
      expect(plan.needsRebalancing, isTrue);

      final equity = plan.allocations.firstWhere(
        (a) => a.assetClass == 'Equity',
      );
      final bond = plan.allocations.firstWhere((a) => a.assetClass == 'Bond');
      expect(equity.tradeDeltaCents, -1000000);
      expect(bond.tradeDeltaCents, 1000000);
    });

    test(
      'allocates new cash strictly to underweight classes in newCashOnly mode',
      () {
        final plan = rebalancer.call(
          holdingsByClassCents: const {'Equity': 800000, 'Bond': 200000},
          targetPctByClass: const {'Equity': 60.0, 'Bond': 40.0},
          newContributionCents: 200000,
          newCashOnly: true,
        );

        final equity = plan.allocations.firstWhere(
          (a) => a.assetClass == 'Equity',
        );
        final bond = plan.allocations.firstWhere((a) => a.assetClass == 'Bond');
        expect(equity.tradeDeltaCents, greaterThanOrEqualTo(0));
        expect(bond.tradeDeltaCents, 200000);
      },
    );
  });
}
