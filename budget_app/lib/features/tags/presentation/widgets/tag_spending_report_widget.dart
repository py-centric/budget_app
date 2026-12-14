import 'package:material_ui/material_ui.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/utils/money_units.dart';
import '../../domain/usecases/calculate_tag_analytics.dart';

/// Displays tag-level spend breakdown with proportional bars and tabular totals.
class TagSpendingReportWidget extends StatelessWidget {
  final TagAnalyticsReport report;
  final String currencyCode;

  const TagSpendingReportWidget({
    super.key,
    required this.report,
    this.currencyCode = 'USD',
  });

  @override
  Widget build(BuildContext context) {
    if (report.items.isEmpty) {
      return const Card(
        child: Padding(
          padding: EdgeInsetsDirectional.all(16),
          child: Text('No tagged transactions found for this period.'),
        ),
      );
    }

    return Card(
      child: Padding(
        padding: const EdgeInsetsDirectional.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Tag Spending Breakdown',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 12),
            for (final item in report.items) ...[
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      '${item.tagName} (${item.transactionCount})',
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  Text(
                    '${MoneyUnits.formatCents(item.totalCents, currencyCode)} '
                    '(${item.sharePct.toStringAsFixed(1)}%)',
                    style: const TextStyle(
                      fontFeatures: AppTheme.tabularFigures,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              LinearProgressIndicator(
                value: (item.sharePct / 100.0).clamp(0, 1),
              ),
              const SizedBox(height: 12),
            ],
          ],
        ),
      ),
    );
  }
}
