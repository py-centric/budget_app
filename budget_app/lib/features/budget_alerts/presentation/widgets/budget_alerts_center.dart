import 'package:material_ui/material_ui.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/utils/money_units.dart';
import '../../domain/entities/budget_alert.dart';

/// Displays active per-category threshold warnings and critical overspend alerts.
class BudgetAlertsCenter extends StatelessWidget {
  final List<BudgetAlert> alerts;
  final String currencyCode;
  final ValueChanged<String>? onAcknowledge;

  const BudgetAlertsCenter({
    super.key,
    required this.alerts,
    this.currencyCode = 'USD',
    this.onAcknowledge,
  });

  @override
  Widget build(BuildContext context) {
    final active = alerts.where((a) => !a.acknowledged).toList();
    if (active.isEmpty) {
      return const Card(
        child: Padding(
          padding: EdgeInsetsDirectional.all(16),
          child: Row(
            children: [
              Icon(Icons.check_circle_outline),
              SizedBox(width: 12),
              Expanded(
                child: Text('All category budgets are within threshold.'),
              ),
            ],
          ),
        ),
      );
    }

    final scheme = Theme.of(context).colorScheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final alert in active)
          Card(
            color: alert.severity == BudgetAlertSeverity.critical
                ? scheme.errorContainer
                : scheme.tertiaryContainer,
            child: ListTile(
              leading: Icon(
                alert.severity == BudgetAlertSeverity.critical
                    ? Icons.error_outline
                    : Icons.warning_amber_rounded,
              ),
              title: Text(
                '${alert.categoryName}: ${alert.usagePct.toStringAsFixed(0)}% used',
                style: const TextStyle(fontFeatures: AppTheme.tabularFigures),
              ),
              subtitle: Text(
                '${MoneyUnits.formatCents(alert.spentCents, currencyCode)} / '
                '${MoneyUnits.formatCents(alert.limitCents, currencyCode)}',
                style: const TextStyle(fontFeatures: AppTheme.tabularFigures),
              ),
              trailing: onAcknowledge != null
                  ? ConstrainedBox(
                      constraints: const BoxConstraints(
                        minWidth: 48,
                        minHeight: 48,
                      ),
                      child: IconButton(
                        tooltip: 'Dismiss alert',
                        icon: const Icon(Icons.close),
                        onPressed: () => onAcknowledge!(alert.alertKey),
                      ),
                    )
                  : null,
            ),
          ),
      ],
    );
  }
}
