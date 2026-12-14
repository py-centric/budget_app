import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/auto_categorizer/domain/entities/category_learning_rule.dart';
import 'package:budget_app/features/auto_categorizer/domain/usecases/predict_transaction_category.dart';
import 'package:budget_app/features/auto_categorizer/domain/usecases/record_manual_categorization.dart';

void main() {
  group('Offline Auto-Categorizer Engine', () {
    const recorder = RecordManualCategorization();
    const predictor = PredictTransactionCategory();

    test('learns vendor pattern and predicts category offline', () {
      final rules = recorder.call(
        existingRules: const [],
        vendor: 'Woolworths Food',
        description: 'Weekly groceries INV 9912',
        categoryId: 'food',
        type: 'expense',
        now: DateTime(2026, 11, 24),
      );

      expect(rules.length, 1);
      final prediction = predictor.call(
        vendor: 'Woolworths',
        description: 'Groceries checkout',
        type: 'expense',
        rules: rules,
      );

      expect(prediction, isNotNull);
      expect(prediction!.categoryId, 'food');
      expect(prediction.confidencePct, greaterThanOrEqualTo(60));
    });

    test('manual correction boosts new rule and decays conflicting rule', () {
      final initial = recorder.call(
        existingRules: const [],
        vendor: 'Uber',
        description: 'Uber Eats dinner',
        categoryId: 'transport',
        type: 'expense',
        now: DateTime(2026, 11, 20),
      );

      final updated = recorder.call(
        existingRules: initial,
        vendor: 'Uber',
        description: 'Uber Eats dinner',
        categoryId: 'food',
        previousCategoryId: 'transport',
        type: 'expense',
        now: DateTime(2026, 11, 24),
      );

      final foodRule = updated.firstWhere((r) => r.categoryId == 'food');
      final transportRule = updated.firstWhere(
        (r) => r.categoryId == 'transport',
      );
      expect(foodRule.source, LearningSource.correction);
      expect(foodRule.weight, greaterThan(transportRule.weight));

      final prediction = predictor.call(
        vendor: 'Uber',
        description: 'Uber Eats lunch',
        type: 'expense',
        rules: updated,
      );
      expect(prediction?.categoryId, 'food');
    });
  });
}
