import '../entities/budget_alert.dart';

/// Evaluates per-category spend against configurable alert thresholds.
class EvaluateBudgetAlerts {
  const EvaluateBudgetAlerts();

  List<BudgetAlert> call({
    required String budgetId,
    required Map<String, String> categoryNames,
    required Map<String, int> limitsCents,
    required Map<String, double> thresholdsPct,
    required Map<String, int> spentCents,
    Set<String> acknowledgedKeys = const {},
    double defaultThresholdPct = 80.0,
  }) {
    final alerts = <BudgetAlert>[];
    for (final entry in limitsCents.entries) {
      final categoryId = entry.key;
      final limit = entry.value;
      if (limit <= 0) continue;

      final spent = spentCents[categoryId] ?? 0;
      final threshold = (thresholdsPct[categoryId] ?? defaultThresholdPct)
          .clamp(1.0, 100.0);
      final usagePct = (spent / limit) * 100.0;

      if (usagePct < threshold) continue;

      final severity = usagePct >= 100.0
          ? BudgetAlertSeverity.critical
          : BudgetAlertSeverity.warning;
      final key = '$budgetId:$categoryId:${severity.name}';

      alerts.add(
        BudgetAlert(
          alertKey: key,
          budgetId: budgetId,
          categoryId: categoryId,
          categoryName: categoryNames[categoryId] ?? categoryId,
          limitCents: limit,
          spentCents: spent,
          thresholdPct: threshold,
          usagePct: usagePct,
          severity: severity,
          acknowledged: acknowledgedKeys.contains(key),
        ),
      );
    }

    alerts.sort((a, b) {
      if (a.severity != b.severity) {
        return a.severity == BudgetAlertSeverity.critical ? -1 : 1;
      }
      return b.usagePct.compareTo(a.usagePct);
    });
    return alerts;
  }
}
