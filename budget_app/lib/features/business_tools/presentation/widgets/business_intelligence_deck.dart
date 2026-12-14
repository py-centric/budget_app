import 'package:material_ui/material_ui.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/utils/money_units.dart';
import '../../domain/usecases/calculate_business_intelligence.dart';

/// Displays AR aging buckets, collection rate, and DSO analytics offline.
class BusinessIntelligenceDeck extends StatelessWidget {
  final BusinessIntelligenceReport report;
  final String currencyCode;

  const BusinessIntelligenceDeck({
    super.key,
    required this.report,
    this.currencyCode = 'USD',
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsetsDirectional.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Business Intelligence Deck',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 24,
              runSpacing: 12,
              children: [
                _KpiTile(
                  label: 'Total Billed',
                  value: MoneyUnits.formatCents(
                    report.totalBilledCents,
                    currencyCode,
                  ),
                ),
                _KpiTile(
                  label: 'Collected',
                  value:
                      '${MoneyUnits.formatCents(report.totalCollectedCents, currencyCode)} '
                      '(${report.collectionRatePct.toStringAsFixed(1)}%)',
                ),
                _KpiTile(
                  label: 'Outstanding AR',
                  value: MoneyUnits.formatCents(
                    report.totalOutstandingCents,
                    currencyCode,
                  ),
                ),
                _KpiTile(
                  label: 'Est. DSO',
                  value: '${report.estimatedDsoDays.toStringAsFixed(0)} days',
                ),
              ],
            ),
            const Divider(height: 24),
            Text(
              'Accounts Receivable Aging',
              style: Theme.of(context).textTheme.labelLarge,
            ),
            const SizedBox(height: 8),
            _AgingRow(
              label: 'Current',
              amount: MoneyUnits.formatCents(
                report.agingCurrentCents,
                currencyCode,
              ),
            ),
            _AgingRow(
              label: '1-30 Days Past Due',
              amount: MoneyUnits.formatCents(
                report.aging1To30Cents,
                currencyCode,
              ),
            ),
            _AgingRow(
              label: '31-60 Days Past Due',
              amount: MoneyUnits.formatCents(
                report.aging31To60Cents,
                currencyCode,
              ),
            ),
            _AgingRow(
              label: '61-90 Days Past Due',
              amount: MoneyUnits.formatCents(
                report.aging61To90Cents,
                currencyCode,
              ),
            ),
            _AgingRow(
              label: '90+ Days Past Due',
              amount: MoneyUnits.formatCents(
                report.aging90PlusCents,
                currencyCode,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _KpiTile extends StatelessWidget {
  final String label;
  final String value;

  const _KpiTile({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: Theme.of(context).textTheme.labelSmall),
        Text(
          value,
          style: Theme.of(context).textTheme.titleSmall?.copyWith(
            fontFeatures: AppTheme.tabularFigures,
          ),
        ),
      ],
    );
  }
}

class _AgingRow extends StatelessWidget {
  final String label;
  final String amount;

  const _AgingRow({required this.label, required this.amount});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsetsDirectional.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label),
          Text(
            amount,
            style: const TextStyle(fontFeatures: AppTheme.tabularFigures),
          ),
        ],
      ),
    );
  }
}
