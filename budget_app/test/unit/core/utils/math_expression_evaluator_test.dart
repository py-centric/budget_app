import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/core/utils/math_expression_evaluator.dart';

void main() {
  group('MathExpressionEvaluator', () {
    test('evaluates basic arithmetic with operator precedence', () {
      expect(MathExpressionEvaluator.evaluateToCents('100 + 25 * 2'), 15000);
      expect(MathExpressionEvaluator.evaluateToCents('(100 + 25) * 2'), 25000);
      expect(MathExpressionEvaluator.evaluateToCents('125.50 - 25.25'), 10025);
      expect(MathExpressionEvaluator.evaluateToCents('300 / 4'), 7500);
    });

    test('handles unary minus, commas, and whitespace', () {
      expect(
        MathExpressionEvaluator.evaluateToCents('1,200.50 + 99.50'),
        130000,
      );
      expect(MathExpressionEvaluator.evaluateToCents('-50 + 120'), 7000);
    });

    test('returns null on division by zero or invalid expressions', () {
      expect(MathExpressionEvaluator.evaluateToCents('100 / 0'), isNull);
      expect(MathExpressionEvaluator.evaluateToCents('abc + 10'), isNull);
      expect(MathExpressionEvaluator.evaluateToCents('(10 + 5'), isNull);
      expect(MathExpressionEvaluator.evaluateToCents(''), isNull);
    });
  });
}
