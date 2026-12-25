import 'package:material_ui/material_ui.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/core/utils/currency_formatter.dart';
import 'package:budget_app/features/tax_estimation/domain/usecases/auto_tax_engine.dart';

class SarsTaxSummaryCard extends StatelessWidget {
  final SarsTaxSummary summary;
  final String currencyCode;

  const SarsTaxSummaryCard({
    super.key,
    required this.summary,
    required this.currencyCode,
  });

  String _fmt(int cents) =>
      CurrencyFormatter.format(cents / 100.0, currencyCode: currencyCode);

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final isPayable = summary.netVatPayableCents >= 0;
    final absNetVat = isPayable
        ? summary.netVatPayableCents
        : -summary.netVatPayableCents;
    final payrollTotal =
        summary.payeCents + summary.uifSdlCents + summary.provisionalTaxCents;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'SARS Net VAT & Payroll Tax',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.bold,
                  ),
                ),
                Chip(
                  label: Text('${summary.linkedCount} linked'),
                  visualDensity: VisualDensity.compact,
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.lg,
              runSpacing: AppSpacing.sm,
              children: [
                _metric(context, 'Output VAT', _fmt(summary.outputVatCents)),
                _metric(context, 'Input VAT', _fmt(summary.inputVatCents)),
                _metric(
                  context,
                  isPayable ? 'Net VAT Payable' : 'Net VAT Refund',
                  _fmt(absNetVat),
                  valueColor: isPayable ? scheme.error : scheme.primary,
                ),
                _metric(context, 'PAYE + UIF/SDL + Prov', _fmt(payrollTotal)),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _metric(
    BuildContext context,
    String label,
    String value, {
    Color? valueColor,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
        ),
        Text(
          value,
          style: Theme.of(context).textTheme.titleMedium?.copyWith(
            fontWeight: FontWeight.w700,
            color: valueColor,
          ),
        ),
      ],
    );
  }
}
