import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/core/feature_flags/config/default_feature_mapping.dart';
import 'package:budget_app/core/feature_flags/models/feature_flag.dart';
import 'package:budget_app/core/feature_flags/models/release_edition.dart';

void main() {
  group('FeatureFlag v30 Edition Mapping', () {
    test(
      'Personal edition enables personal/shared flags and disables business flags',
      () {
        final flags = DefaultFeatureMapping.resolveFlags(
          ReleaseEdition.personal,
        );

        expect(flags[FeatureFlag.cashFlowForecast], isTrue);
        expect(flags[FeatureFlag.budgetAlerts], isTrue);
        expect(flags[FeatureFlag.budgetMilestones], isTrue);
        expect(flags[FeatureFlag.recurringBills], isTrue);
        expect(flags[FeatureFlag.localAutoCategorizer], isTrue);
        expect(flags[FeatureFlag.physicalAssets], isTrue);
        expect(flags[FeatureFlag.dividendTracking], isTrue);
        expect(flags[FeatureFlag.portfolioRebalancer], isTrue);

        expect(flags[FeatureFlag.payrollManagement], isFalse);
        expect(flags[FeatureFlag.inventoryCatalog], isFalse);
        expect(flags[FeatureFlag.invoicePipelineAndSchedules], isFalse);
        expect(flags[FeatureFlag.accountingExports], isFalse);
      },
    );

    test(
      'Business edition enables business/shared flags and disables personal wealth flags',
      () {
        final flags = DefaultFeatureMapping.resolveFlags(
          ReleaseEdition.business,
        );

        expect(flags[FeatureFlag.cashFlowForecast], isTrue);
        expect(flags[FeatureFlag.budgetAlerts], isTrue);
        expect(flags[FeatureFlag.budgetMilestones], isTrue);
        expect(flags[FeatureFlag.recurringBills], isTrue);
        expect(flags[FeatureFlag.localAutoCategorizer], isTrue);
        expect(flags[FeatureFlag.physicalAssets], isTrue);

        expect(flags[FeatureFlag.dividendTracking], isFalse);
        expect(flags[FeatureFlag.portfolioRebalancer], isFalse);

        expect(flags[FeatureFlag.payrollManagement], isTrue);
        expect(flags[FeatureFlag.inventoryCatalog], isTrue);
        expect(flags[FeatureFlag.invoicePipelineAndSchedules], isTrue);
        expect(flags[FeatureFlag.accountingExports], isTrue);
      },
    );

    test('Combined edition enables every FeatureFlag', () {
      final flags = DefaultFeatureMapping.resolveFlags(ReleaseEdition.combined);
      for (final flag in FeatureFlag.values) {
        expect(
          flags[flag],
          isTrue,
          reason: 'Expected $flag enabled in combined',
        );
      }
    });
  });
}
