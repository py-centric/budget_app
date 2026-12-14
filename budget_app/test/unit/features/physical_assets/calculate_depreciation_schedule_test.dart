import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/physical_assets/domain/entities/physical_asset.dart';
import 'package:budget_app/features/physical_assets/domain/usecases/calculate_depreciation_schedule.dart';

void main() {
  group('CalculateDepreciationSchedule', () {
    const calculator = CalculateDepreciationSchedule();

    test('computes Straight-Line schedule accurately in integer cents', () {
      final asset = PhysicalAsset(
        id: 'pa_1',
        name: 'Delivery Van',
        category: PhysicalAssetCategory.vehicle,
        purchaseDate: DateTime(2025, 1, 1),
        purchaseCostCents: 10000000,
        salvageValueCents: 2000000,
        usefulLifeYears: 4,
        depreciationMethod: DepreciationMethod.straightLine,
        expenseCategoryId: 'transport',
        accountId: 'acc_1',
      );

      final result = calculator.call(asset, referenceYear: 2026);
      expect(result.schedule.length, 4);
      expect(result.schedule[0].annualDepreciationCents, 2000000);
      expect(result.schedule[3].endingBookValueCents, 2000000);
      expect(result.depreciableBaseCents, 8000000);
    });

    test('computes Double-Declining Balance floored at salvage value', () {
      final asset = PhysicalAsset(
        id: 'pa_2',
        name: 'CNC Router',
        category: PhysicalAssetCategory.machinery,
        purchaseDate: DateTime(2026, 1, 1),
        purchaseCostCents: 5000000,
        salvageValueCents: 1000000,
        usefulLifeYears: 5,
        depreciationMethod: DepreciationMethod.doubleDeclining,
        expenseCategoryId: 'equipment',
        accountId: 'acc_1',
      );

      final result = calculator.call(asset, referenceYear: 2026);
      expect(result.schedule.first.annualDepreciationCents, 2000000);
      expect(
        result.schedule.last.endingBookValueCents,
        greaterThanOrEqualTo(1000000),
      );
    });

    test(
      'computes Sum-of-Years-Digits schedule totaling exact depreciable base',
      () {
        final asset = PhysicalAsset(
          id: 'pa_3',
          name: 'Server Rack',
          category: PhysicalAssetCategory.technology,
          purchaseDate: DateTime(2026, 1, 1),
          purchaseCostCents: 6000000,
          salvageValueCents: 0,
          usefulLifeYears: 3,
          depreciationMethod: DepreciationMethod.sumOfYearsDigits,
          expenseCategoryId: 'tech',
          accountId: 'acc_1',
        );

        final result = calculator.call(asset, referenceYear: 2026);
        expect(result.schedule[0].annualDepreciationCents, 3000000);
        expect(result.schedule[1].annualDepreciationCents, 2000000);
        expect(result.schedule[2].annualDepreciationCents, 1000000);
        expect(result.schedule.last.endingBookValueCents, 0);
      },
    );
  });
}
