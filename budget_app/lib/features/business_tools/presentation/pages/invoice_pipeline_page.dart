import 'package:material_ui/material_ui.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/utils/money_units.dart';

class PipelineInvoiceCard {
  final String id;
  final String invoiceNumber;
  final String clientName;
  final String status;
  final int totalCents;
  final String currencyCode;

  const PipelineInvoiceCard({
    required this.id,
    required this.invoiceNumber,
    required this.clientName,
    required this.status,
    required this.totalCents,
    required this.currencyCode,
  });
}

/// Responsive Kanban invoice pipeline board grouped by stage.
class InvoicePipelinePage extends StatelessWidget {
  final List<PipelineInvoiceCard> invoices;
  final ValueChanged<({String id, String nextStatus})>? onMoveStage;

  const InvoicePipelinePage({
    super.key,
    this.invoices = const [],
    this.onMoveStage,
  });

  static const _stages = [
    ('draft', 'Draft'),
    ('sent', 'Sent'),
    ('viewed', 'Viewed'),
    ('partially_paid', 'Partially Paid'),
    ('paid', 'Paid'),
    ('overdue', 'Overdue'),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Invoice Pipeline Board')),
      body: LayoutBuilder(
        builder: (context, constraints) {
          final isWide = constraints.maxWidth >= 760;
          final columns = _stages.map((stage) {
            final (key, label) = stage;
            final stageItems = invoices.where((i) => i.status == key).toList();
            final stageTotal = stageItems.fold<int>(
              0,
              (s, i) => s + i.totalCents,
            );
            final currency = stageItems.isNotEmpty
                ? stageItems.first.currencyCode
                : 'USD';
            return _StageColumn(
              label: label,
              items: stageItems,
              totalCents: stageTotal,
              currencyCode: currency,
              width: isWide ? 280 : constraints.maxWidth - 32,
            );
          }).toList();

          return SingleChildScrollView(
            scrollDirection: isWide ? Axis.horizontal : Axis.vertical,
            padding: const EdgeInsetsDirectional.all(16),
            child: isWide
                ? Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      for (final col in columns) ...[
                        col,
                        const SizedBox(width: 12),
                      ],
                    ],
                  )
                : Column(
                    children: [
                      for (final col in columns) ...[
                        col,
                        const SizedBox(height: 12),
                      ],
                    ],
                  ),
          );
        },
      ),
    );
  }
}

class _StageColumn extends StatelessWidget {
  final String label;
  final List<PipelineInvoiceCard> items;
  final int totalCents;
  final String currencyCode;
  final double width;

  const _StageColumn({
    required this.label,
    required this.items,
    required this.totalCents,
    required this.currencyCode,
    required this.width,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: width,
      child: Card(
        child: Padding(
          padding: const EdgeInsetsDirectional.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      '$label (${items.length})',
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.titleSmall,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Text(
                    MoneyUnits.formatCents(totalCents, currencyCode),
                    style: Theme.of(context).textTheme.labelMedium?.copyWith(
                      fontFeatures: AppTheme.tabularFigures,
                    ),
                  ),
                ],
              ),
              const Divider(height: 16),
              if (items.isEmpty)
                const Padding(
                  padding: EdgeInsetsDirectional.symmetric(vertical: 8),
                  child: Text('No invoices in this stage.'),
                )
              else
                for (final item in items)
                  ListTile(
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    title: Text(item.invoiceNumber),
                    subtitle: Text(item.clientName),
                    trailing: Text(
                      MoneyUnits.formatCents(
                        item.totalCents,
                        item.currencyCode,
                      ),
                      style: const TextStyle(
                        fontFeatures: AppTheme.tabularFigures,
                      ),
                    ),
                  ),
            ],
          ),
        ),
      ),
    );
  }
}
