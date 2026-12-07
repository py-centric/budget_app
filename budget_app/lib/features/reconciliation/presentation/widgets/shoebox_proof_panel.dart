import 'package:flutter/material.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/theme/domain_colors.dart';
import 'package:budget_app/core/utils/money_units.dart';
import '../../domain/receipt_shoebox_analyzer.dart';

/// M3E ProofPanel parity widget for inspecting/verifying receipt proof,
/// editing merchant/tax/amount in integer cents, and resolving duplicate flags.
class ShoeboxProofPanel extends StatefulWidget {
  final AnalyzedReceipt receipt;
  final List<AnalyzedReceipt> navigableReceipts;
  final String currencyCode;
  final bool isExcluded;
  final ValueChanged<String> onSelectReceipt;
  final void Function({
    String? rawMerchant,
    String? category,
    int? amountCents,
    int? taxCents,
    bool? hasProofAttachment,
  })
  onUpdateReceipt;
  final ValueChanged<bool> onResolveDuplicate;
  final VoidCallback onToggleExclude;
  final VoidCallback onClose;

  const ShoeboxProofPanel({
    super.key,
    required this.receipt,
    required this.navigableReceipts,
    required this.currencyCode,
    required this.isExcluded,
    required this.onSelectReceipt,
    required this.onUpdateReceipt,
    required this.onResolveDuplicate,
    required this.onToggleExclude,
    required this.onClose,
  });

  @override
  State<ShoeboxProofPanel> createState() => _ShoeboxProofPanelState();
}

class _ShoeboxProofPanelState extends State<ShoeboxProofPanel> {
  late final TextEditingController _merchantCtrl;
  late final TextEditingController _amountCtrl;
  late final TextEditingController _taxCtrl;

  @override
  void initState() {
    super.initState();
    _merchantCtrl = TextEditingController();
    _amountCtrl = TextEditingController();
    _taxCtrl = TextEditingController();
    _syncControllers();
  }

  @override
  void didUpdateWidget(covariant ShoeboxProofPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.receipt.item.id != widget.receipt.item.id ||
        oldWidget.receipt.item.rawMerchant != widget.receipt.item.rawMerchant ||
        oldWidget.receipt.item.amountCents != widget.receipt.item.amountCents ||
        oldWidget.receipt.item.taxCents != widget.receipt.item.taxCents) {
      _syncControllers();
    }
  }

  void _syncControllers() {
    _merchantCtrl.text = widget.receipt.item.rawMerchant;
    _amountCtrl.text = MoneyUnits.formatCentsPlain(
      widget.receipt.item.amountCents,
    );
    _taxCtrl.text = MoneyUnits.formatCentsPlain(
      widget.receipt.item.taxCents,
    );
  }

  @override
  void dispose() {
    _merchantCtrl.dispose();
    _amountCtrl.dispose();
    _taxCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final domainColors = DomainColors.of(context);
    final idx = widget.navigableReceipts.indexWhere(
      (r) => r.item.id == widget.receipt.item.id,
    );
    final prev = idx > 0 ? widget.navigableReceipts[idx - 1] : null;
    final next = idx >= 0 && idx < widget.navigableReceipts.length - 1
        ? widget.navigableReceipts[idx + 1]
        : null;
    final item = widget.receipt.item;

    return Card(
      key: const ValueKey('shoebox_proof_panel'),
      color: cs.surfaceContainerLow,
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Proof Panel | ${widget.receipt.normalizedMerchant}',
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      Text(
                        '${item.isoDate} | ${item.sourceType.name} | '
                        'Total: ${MoneyUnits.formatCents(item.amountCents, widget.currencyCode)}',
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: cs.onSurfaceVariant,
                          fontFeatures: AppTheme.tabularFigures,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: 'Previous receipt',
                  onPressed: prev == null
                      ? null
                      : () => widget.onSelectReceipt(prev.item.id),
                  icon: const Icon(Icons.chevron_left),
                ),
                IconButton(
                  tooltip: 'Next receipt',
                  onPressed: next == null
                      ? null
                      : () => widget.onSelectReceipt(next.item.id),
                  icon: const Icon(Icons.chevron_right),
                ),
                IconButton(
                  tooltip: 'Close proof panel',
                  onPressed: widget.onClose,
                  icon: const Icon(Icons.close),
                ),
              ],
            ),
            if (widget.receipt.flags.isNotEmpty) ...[
              const SizedBox(height: AppSpacing.sm),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  for (final flag in widget.receipt.flags)
                    Chip(
                      backgroundColor:
                          flag == ReceiptAuditFlag.crossSourceDuplicate ||
                                  flag == ReceiptAuditFlag.verifiedDuplicate
                              ? cs.errorContainer
                              : domainColors.warningContainer(
                                  Theme.of(context).brightness,
                                ),
                      label: Text(
                        _flagLabel(flag),
                        style: TextStyle(
                          color:
                              flag == ReceiptAuditFlag.crossSourceDuplicate ||
                                      flag == ReceiptAuditFlag.verifiedDuplicate
                                  ? cs.onErrorContainer
                                  : cs.onSurface,
                        ),
                      ),
                    ),
                ],
              ),
            ],
            const SizedBox(height: AppSpacing.md),
            Wrap(
              spacing: 12,
              runSpacing: 12,
              children: [
                SizedBox(
                  width: 220,
                  child: TextField(
                    controller: _merchantCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Merchant',
                      border: OutlineInputBorder(),
                    ),
                    onSubmitted: (val) =>
                        widget.onUpdateReceipt(rawMerchant: val.trim()),
                  ),
                ),
                SizedBox(
                  width: 150,
                  child: TextField(
                    controller: _amountCtrl,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                    ),
                    decoration: InputDecoration(
                      labelText: 'Amount (${widget.currencyCode})',
                      border: const OutlineInputBorder(),
                    ),
                    onSubmitted: (val) {
                      final parsedCents = MoneyUnits.parseDecimalToCents(val);
                      if (parsedCents != null && parsedCents >= 0) {
                        widget.onUpdateReceipt(amountCents: parsedCents);
                      }
                    },
                  ),
                ),
                SizedBox(
                  width: 140,
                  child: TextField(
                    controller: _taxCtrl,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                    ),
                    decoration: InputDecoration(
                      labelText: 'Tax (${widget.currencyCode})',
                      border: const OutlineInputBorder(),
                    ),
                    onSubmitted: (val) {
                      final parsedCents = MoneyUnits.parseDecimalToCents(val);
                      if (parsedCents != null && parsedCents >= 0) {
                        widget.onUpdateReceipt(taxCents: parsedCents);
                      }
                    },
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                FilledButton.tonalIcon(
                  onPressed: () {
                    final amtCents = MoneyUnits.parseDecimalToCents(
                      _amountCtrl.text,
                    );
                    final taxCents = MoneyUnits.parseDecimalToCents(
                      _taxCtrl.text,
                    );
                    widget.onUpdateReceipt(
                      rawMerchant: _merchantCtrl.text.trim().isEmpty
                          ? null
                          : _merchantCtrl.text.trim(),
                      amountCents: amtCents != null && amtCents >= 0
                          ? amtCents
                          : null,
                      taxCents: taxCents != null && taxCents >= 0
                          ? taxCents
                          : null,
                      hasProofAttachment: !item.hasProofAttachment,
                    );
                  },
                  icon: Icon(
                    item.hasProofAttachment
                        ? Icons.verified
                        : Icons.attach_file,
                  ),
                  label: Text(
                    item.hasProofAttachment
                        ? 'Proof Verified (Toggle)'
                        : 'Attach & Verify Proof',
                  ),
                ),
                if (widget.receipt.isDuplicate) ...[
                  FilledButton.icon(
                    onPressed: () => widget.onResolveDuplicate(false),
                    icon: const Icon(Icons.merge_type),
                    label: const Text('Merge Duplicate'),
                  ),
                  OutlinedButton.icon(
                    onPressed: () => widget.onResolveDuplicate(true),
                    icon: const Icon(Icons.call_split),
                    label: const Text('Keep Distinct'),
                  ),
                ],
                OutlinedButton.icon(
                  onPressed: widget.onToggleExclude,
                  icon: Icon(
                    widget.isExcluded ? Icons.restore : Icons.block,
                  ),
                  label: Text(
                    widget.isExcluded
                        ? 'Include in Ledger'
                        : 'Exclude from Ledger',
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  String _flagLabel(ReceiptAuditFlag flag) {
    return switch (flag) {
      ReceiptAuditFlag.verifiedDuplicate => 'Verified Duplicate',
      ReceiptAuditFlag.crossSourceDuplicate => 'Cross-Source Duplicate',
      ReceiptAuditFlag.missingTaxReceipt => 'Missing Tax Receipt Proof',
      ReceiptAuditFlag.highValueOutlier => 'High-Value Outlier',
    };
  }
}
