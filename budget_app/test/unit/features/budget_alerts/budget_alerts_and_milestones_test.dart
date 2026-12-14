import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/budget_alerts/domain/entities/budget_alert.dart';
import 'package:budget_app/features/budget_alerts/domain/usecases/evaluate_budget_alerts.dart';
import 'package:budget_app/features/milestones/domain/entities/budget_milestone.dart';
import 'package:budget_app/features/milestones/domain/usecases/evaluate_milestones.dart';

void main() {
  group('EvaluateBudgetAlerts', () {
    const evaluator = EvaluateBudgetAlerts();

    test('triggers warning at threshold and critical at >=100%', () {
      final alerts = evaluator.call(
        budgetId: 'b_2026_11',
        categoryNames: {
          'food': 'Food',
          'travel': 'Travel',
          'util': 'Utilities',
        },
        limitsCents: {'food': 100000, 'travel': 50000, 'util': 40000},
        thresholdsPct: {'food': 80.0, 'travel': 75.0, 'util': 80.0},
        spentCents: {'food': 85000, 'travel': 60000, 'util': 20000},
        acknowledgedKeys: const {'b_2026_11:food:warning'},
      );

      expect(alerts.length, 2);
      final travelAlert = alerts.firstWhere((a) => a.categoryId == 'travel');
      expect(travelAlert.severity, BudgetAlertSeverity.critical);
      expect(travelAlert.acknowledged, isFalse);

      final foodAlert = alerts.firstWhere((a) => a.categoryId == 'food');
      expect(foodAlert.severity, BudgetAlertSeverity.warning);
      expect(foodAlert.acknowledged, isTrue);
    });
  });

  group('EvaluateMilestones', () {
    const evaluator = EvaluateMilestones();

    test('computes progress and completion status across milestone kinds', () {
      final milestones = [
        BudgetMilestone(
          id: 'm1',
          budgetId: 'b1',
          title: 'Save R10,000',
          targetDate: DateTime(2026, 12, 31),
          kind: MilestoneKind.savingsTarget,
          targetAmountCents: 1000000,
          completed: false,
        ),
        BudgetMilestone(
          id: 'm2',
          budgetId: 'b1',
          title: 'Keep spend under R5,000',
          targetDate: DateTime(2026, 11, 30),
          kind: MilestoneKind.expenseCap,
          targetAmountCents: 500000,
          completed: false,
        ),
      ];

      final evaluated = evaluator.call(
        milestones: milestones,
        currentSavingsCents: 750000,
        currentNetWorthCents: 2000000,
        currentExpenseCents: 400000,
        referenceDate: DateTime(2026, 11, 24),
      );

      expect(evaluated[0].progressPct, closeTo(75.0, 0.01));
      expect(evaluated[1].isOnTrack, isTrue);
    });
  });
}
