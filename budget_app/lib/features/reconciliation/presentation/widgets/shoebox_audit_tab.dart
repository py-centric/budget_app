import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/theme/domain_colors.dart';
import 'package:budget_app/core/utils/money_units.dart';
import '../../domain/receipt_shoebox_analyzer.dart';
import '../cubit/reconciliation_cubit.dart';
import 'shoebox_proof_panel.dart';

class ShoeboxAuditTab extends StatelessWidget {
  final String currencyCode;

  const ShoeboxAuditTab({super.key, required this.currencyCode});

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final domainColors = DomainColors.of(context);
    final brightness = Theme.of(context).brightness;

    return BlocBuilder<ReconciliationCubit, ReconciliationState>(
      builder: (context, state) {
        final cubit = context.read<ReconciliationCubit>();
        final summary = state.shoeboxSummary;
        final missingProofCount = summary.analyzed
            .where((r) => r.flags.contains(ReceiptAuditFlag.missingTaxReceipt))
            .length;
        final selectedProof = state.selectedProofReceipt;

        return ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      spacing: 16,
                      runSpacing: 12,
                      children: [
                        _KpiTile(
                          label: 'Unique Spend',
                          value: MoneyUnits.formatCents(
                            summary.uniqueSpendCents,
                            currencyCode,
                          ),
                        ),
                        _KpiTile(
                          label: 'Unique Tax / VAT',
                          value: MoneyUnits.formatCents(
                            summary.uniqueTaxCents,
                            currencyCode,
                          ),
                        ),
                        _KpiTile(
                          label: 'Duplicates Flagged',
                          value: '${summary.duplicateCount}',
                          highlightColor: summary.duplicateCount > 0
                              ? cs.error
                              : domainColors.incomeColor,
                        ),
                        _KpiTile(
                          label: 'Missing Tax Proofs',
                          value: '$missingProofCount',
                          highlightColor: missingProofCount > 0
                              ? domainColors.warningColor
                              : domainColors.incomeColor,
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.md),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(
                          'Outlier threshold:',
                          style: Theme.of(context).textTheme.labelMedium,
                        ),
                        for (final thresholdCents in const [
                          100000,
                          500000,
                          1000000,
                        ])
                          ChoiceChip(
                            label: Text(
                              MoneyUnits.formatCents(
                                thresholdCents,
                                currencyCode,
                              ),
                            ),
                            selected:
                                state.outlierThresholdCents == thresholdCents,
                            onSelected: (_) =>
                                cubit.setOutlierThresholdCents(thresholdCents),
                          ),
                        FilledButton.tonalIcon(
                          key: const ValueKey('add_shoebox_receipt_btn'),
                          onPressed: () =>
                              _showAddReceiptDialog(context, cubit),
                          icon: const Icon(Icons.receipt_long),
                          label: const Text('Add Receipt'),
                        ),
                        FilledButton.icon(
                          key: const ValueKey('export_audit_pack_btn'),
                          onPressed: state.exporting
                              ? null
                              : () async {
                                  final pack = await cubit.exportAuditPack(
                                    currencyCode: currencyCode,
                                  );
                                  if (context.mounted) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      SnackBar(
                                        content: Text(
                                          'Audit Pack PDF (${pack.pdfBytes.length}B) & CSV SHA-256 ${pack.sha256Checksum.substring(0, 10)} ready.',
                                        ),
                                      ),
                                    );
                                  }
                                },
                          icon: const Icon(Icons.picture_as_pdf),
                          label: Text(
                            state.exporting
                                ? 'Exporting...'
                                : 'Export PDF & CSV Pack',
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            if (state.lastExport != null) ...[
              const SizedBox(height: AppSpacing.sm),
              Card(
                color: domainColors.incomeContainer(brightness),
                child: ListTile(
                  key: const ValueKey('audit_export_summary_tile'),
                  leading: Icon(
                    Icons.verified,
                    color: domainColors.incomeColor,
                  ),
                  title: Text(
                    'Audit Pack Ready | ${state.lastExport!.receiptCount} receipts | '
                    '${state.lastExport!.pdfBytes.length} PDF bytes',
                  ),
                  subtitle: Text(
                    'SHA-256: ${state.lastExport!.sha256Checksum}',
                    style: const TextStyle(
                      fontFeatures: AppTheme.tabularFigures,
                    ),
                  ),
                ),
              ),
            ],
            if (selectedProof != null) ...[
              const SizedBox(height: AppSpacing.sm),
              ShoeboxProofPanel(
                receipt: selectedProof,
                navigableReceipts: summary.analyzed,
                currencyCode: currencyCode,
                isExcluded: state.excludedReceiptIds.contains(
                  selectedProof.item.id,
                ),
                onSelectReceipt: cubit.selectProofReceipt,
                onUpdateReceipt:
                    ({
                      String? rawMerchant,
                      String? category,
                      int? amountCents,
                      int? taxCents,
                      bool? hasProofAttachment,
                    }) {
                      cubit.updateReceiptDetails(
                        selectedProof.item.id,
                        rawMerchant: rawMerchant,
                        category: category,
                        amountCents: amountCents,
                        taxCents: taxCents,
                        hasProofAttachment: hasProofAttachment,
                      );
                    },
                onResolveDuplicate: (keep) => cubit.resolveDuplicate(
                  selectedProof.item.id,
                  keepAsSeparate: keep,
                ),
                onToggleExclude: () =>
                    cubit.toggleExcludeReceipt(selectedProof.item.id),
                onClose: () => cubit.selectProofReceipt(null),
              ),
            ],
            const SizedBox(height: AppSpacing.sm),
            if (summary.analyzed.isEmpty)
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(AppSpacing.lg),
                  child: Center(
                    child: Text(
                      'No receipts in shoebox yet. Sync transactions or add a receipt.',
                    ),
                  ),
                ),
              )
            else
              for (final analyzed in summary.analyzed)
                Card(
                  child: ListTile(
                    selected: state.selectedReceiptId == analyzed.item.id,
                    onTap: () => cubit.selectProofReceipt(analyzed.item.id),
                    leading: Icon(
                      analyzed.isDuplicate
                          ? Icons.content_copy
                          : analyzed.flags.contains(
                              ReceiptAuditFlag.missingTaxReceipt,
                            )
                          ? Icons.warning_amber_rounded
                          : Icons.verified_outlined,
                      color: analyzed.isDuplicate
                          ? cs.error
                          : analyzed.flags.isNotEmpty
                          ? domainColors.warningColor
                          : domainColors.incomeColor,
                    ),
                    title: Text(analyzed.normalizedMerchant),
                    subtitle: Text(
                      '${analyzed.item.isoDate} | ${analyzed.item.category} | '
                      '${analyzed.flags.isEmpty ? 'Clean' : analyzed.flags.map((f) => f.name).join(', ')}',
                    ),
                    trailing: Text(
                      MoneyUnits.formatCents(
                        analyzed.item.amountCents,
                        currencyCode,
                      ),
                      style: const TextStyle(
                        fontWeight: FontWeight.bold,
                        fontFeatures: AppTheme.tabularFigures,
                      ),
                    ),
                  ),
                ),
          ],
        );
      },
    );
  }

  Future<void> _showAddReceiptDialog(
    BuildContext context,
    ReconciliationCubit cubit,
  ) async {
    final merchantCtrl = TextEditingController();
    final amountCtrl = TextEditingController();
    final categoryCtrl = TextEditingController(text: 'Office');
    var sourceType = ReceiptSourceType.manualUpload;
    var hasProof = false;

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(
          title: const Text('Add Shoebox Receipt'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: merchantCtrl,
                decoration: const InputDecoration(labelText: 'Merchant'),
              ),
              TextField(
                controller: amountCtrl,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: InputDecoration(
                  labelText: 'Amount ($currencyCode)',
                ),
              ),
              TextField(
                controller: categoryCtrl,
                decoration: const InputDecoration(labelText: 'Category'),
              ),
              DropdownButtonFormField<ReceiptSourceType>(
                initialValue: sourceType,
                decoration: const InputDecoration(labelText: 'Source'),
                items: ReceiptSourceType.values
                    .map((s) => DropdownMenuItem(value: s, child: Text(s.name)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setState(() => sourceType = v);
                },
              ),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: hasProof,
                onChanged: (v) => setState(() => hasProof = v ?? false),
                title: const Text('Tax Proof Attached'),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Add'),
            ),
          ],
        ),
      ),
    );

    if (confirmed == true && merchantCtrl.text.trim().isNotEmpty) {
      final cents = MoneyUnits.parseDecimalToCents(amountCtrl.text) ?? 0;
      if (cents > 0) {
        cubit.addShoeboxReceipt(
          ReceiptLineItem(
            id: 'rcpt_${DateTime.now().microsecondsSinceEpoch}',
            isoDate: DateTime.now().toIso8601String().substring(0, 10),
            rawMerchant: merchantCtrl.text.trim(),
            category: categoryCtrl.text.trim().isEmpty
                ? 'General'
                : categoryCtrl.text.trim(),
            currencyCode: currencyCode,
            amountCents: cents,
            taxCents: (cents * 15) ~/ 115,
            sourceType: sourceType,
            hasProofAttachment: hasProof,
          ),
        );
      }
    }
    merchantCtrl.dispose();
    amountCtrl.dispose();
    categoryCtrl.dispose();
  }
}

class _KpiTile extends StatelessWidget {
  final String label;
  final String value;
  final Color? highlightColor;

  const _KpiTile({
    required this.label,
    required this.value,
    this.highlightColor,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: Theme.of(context).textTheme.labelMedium),
        Text(
          value,
          style: Theme.of(context).textTheme.titleMedium?.copyWith(
            color: highlightColor,
            fontFeatures: AppTheme.tabularFigures,
            fontWeight: FontWeight.bold,
          ),
        ),
      ],
    );
  }
}
