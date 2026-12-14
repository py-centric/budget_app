import 'package:material_ui/material_ui.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/utils/money_units.dart';
import '../../domain/entities/portfolio_rebalance_plan.dart';

/// Displays offline portfolio drift and buy/sell rebalancing actions.
class PortfolioRebalancerPanel extends StatelessWidget {
  final PortfolioRebalancePlan plan;
  final String currencyCode;

  const PortfolioRebalancerPanel({
    super.key,
    required this.plan,
    this.currencyCode = 'USD',
  });

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Card(
      child: Padding(
        padding: const EdgeInsetsDirectional.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'Portfolio Rebalancer',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                Chip(
                  label: Text(
                    plan.needsRebalancing
                        ? 'Drift ${plan.maxAbsDriftPct.toStringAsFixed(1)}%'
                        : 'Balanced',
                  ),
                  backgroundColor: plan.needsRebalancing
                      ? scheme.errorContainer
                      : scheme.secondaryContainer,
                ),
              ],
            ),
            const SizedBox(height: 12),
            for (final item in plan.allocations)
              ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(item.assetClass),
                subtitle: Text(
                  'Current ${item.currentPct.toStringAsFixed(1)}% vs Target ${item.targetPct.toStringAsFixed(1)}%',
                  style: const TextStyle(fontFeatures: AppTheme.tabularFigures),
                ),
                trailing: Text(
                  item.tradeDeltaCents == 0
                      ? 'Hold'
                      : '${item.tradeDeltaCents > 0 ? 'Buy ' : 'Sell '}'
                            '${MoneyUnits.formatCents(item.tradeDeltaCents.abs(), currencyCode)}',
                  style: TextStyle(
                    fontFeatures: AppTheme.tabularFigures,
                    fontWeight: FontWeight.w600,
                    color: item.tradeDeltaCents >= 0
                        ? scheme.primary
                        : scheme.error,
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
