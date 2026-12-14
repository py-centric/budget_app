import 'package:equatable/equatable.dart';

/// Source channel of a receipt entry in the offline shoebox pipeline.
enum ReceiptSourceType {
  manualUpload,
  bankCsvImport,
  localEmailAttachment,
  scannedPdf,
}

/// Anomaly or audit flag attached during deterministic shoebox analysis.
enum ReceiptAuditFlag {
  verifiedDuplicate,
  crossSourceDuplicate,
  missingTaxReceipt,
  highValueOutlier,
}

/// Immutable receipt line item strictly storing money in integer minor cents ([INV-ZAR-CENTS]).
class ReceiptLineItem extends Equatable {
  final String id;
  final String isoDate;
  final String rawMerchant;
  final String category;
  final String currencyCode;
  final int amountCents;
  final int taxCents;
  final ReceiptSourceType sourceType;
  final bool hasProofAttachment;

  const ReceiptLineItem({
    required this.id,
    required this.isoDate,
    required this.rawMerchant,
    required this.category,
    this.currencyCode = 'ZAR',
    required this.amountCents,
    this.taxCents = 0,
    this.sourceType = ReceiptSourceType.manualUpload,
    this.hasProofAttachment = false,
  }) : assert(amountCents >= 0, 'amountCents must be non-negative'),
       assert(taxCents >= 0, 'taxCents must be non-negative');

  @override
  List<Object?> get props => [
    id,
    isoDate,
    rawMerchant,
    category,
    currencyCode,
    amountCents,
    taxCents,
    sourceType,
    hasProofAttachment,
  ];
}

class AnalyzedReceipt extends Equatable {
  final ReceiptLineItem item;
  final String normalizedMerchant;
  final List<ReceiptAuditFlag> flags;
  final String? duplicateOfId;

  const AnalyzedReceipt({
    required this.item,
    required this.normalizedMerchant,
    required this.flags,
    this.duplicateOfId,
  });

  bool get isDuplicate => duplicateOfId != null;

  @override
  List<Object?> get props => [item, normalizedMerchant, flags, duplicateOfId];
}

class ReceiptShoeboxSummary extends Equatable {
  final int totalReceipts;
  final int duplicateCount;
  final int uniqueSpendCents;
  final int uniqueTaxCents;
  final Map<String, int> categoryTotalsCents;
  final List<AnalyzedReceipt> analyzed;

  const ReceiptShoeboxSummary({
    required this.totalReceipts,
    required this.duplicateCount,
    required this.uniqueSpendCents,
    required this.uniqueTaxCents,
    required this.categoryTotalsCents,
    required this.analyzed,
  });

  @override
  List<Object?> get props => [
    totalReceipts,
    duplicateCount,
    uniqueSpendCents,
    uniqueTaxCents,
    categoryTotalsCents,
    analyzed,
  ];
}

/// Deterministic offline shoebox analyzer ported from Wave 2 expense-receipts-analytics.
class ReceiptShoeboxAnalyzer {
  static final RegExp _trailingStoreDigits = RegExp(
    r'(?:\s+#?\d{3,}|\*+\d{4,})$',
  );
  static final RegExp _multiSpace = RegExp(r'\s+');

  /// Normalizes merchant strings by stripping trailing store/card references.
  static String normalizeMerchant(String raw) {
    final trimmed = raw.trim();
    if (trimmed.isEmpty) return 'Unknown Merchant';
    final stripped = trimmed.replaceAll(_trailingStoreDigits, '').trim();
    final collapsed = stripped.replaceAll(_multiSpace, ' ');
    return collapsed.isEmpty ? 'Unknown Merchant' : collapsed;
  }

  /// Runs deterministic duplicate detection, anomaly flagging, and integer-cent rollups.
  static ReceiptShoeboxSummary analyze(
    List<ReceiptLineItem> items, {
    int outlierThresholdCents = 500000,
  }) {
    final seenByKey = <String, ReceiptLineItem>{};
    final analyzed = <AnalyzedReceipt>[];
    final categoryTotals = <String, int>{};

    var duplicateCount = 0;
    var uniqueSpendCents = 0;
    var uniqueTaxCents = 0;

    for (final item in items) {
      final normMerchant = normalizeMerchant(item.rawMerchant);
      final dedupKey =
          '${item.isoDate}|${normMerchant.toLowerCase()}|${item.currencyCode.toUpperCase()}|${item.amountCents}';
      final flags = <ReceiptAuditFlag>[];
      String? duplicateOfId;

      final prior = seenByKey[dedupKey];
      if (prior != null) {
        duplicateOfId = prior.id;
        duplicateCount += 1;
        flags.add(ReceiptAuditFlag.verifiedDuplicate);
        if (prior.sourceType != item.sourceType) {
          flags.add(ReceiptAuditFlag.crossSourceDuplicate);
        }
      } else {
        seenByKey[dedupKey] = item;
        uniqueSpendCents += item.amountCents;
        uniqueTaxCents += item.taxCents;
        categoryTotals[item.category] =
            (categoryTotals[item.category] ?? 0) + item.amountCents;
      }

      if (!item.hasProofAttachment && item.amountCents >= 50000) {
        flags.add(ReceiptAuditFlag.missingTaxReceipt);
      }
      if (item.amountCents >= outlierThresholdCents) {
        flags.add(ReceiptAuditFlag.highValueOutlier);
      }

      analyzed.add(
        AnalyzedReceipt(
          item: item,
          normalizedMerchant: normMerchant,
          flags: List<ReceiptAuditFlag>.unmodifiable(flags),
          duplicateOfId: duplicateOfId,
        ),
      );
    }

    return ReceiptShoeboxSummary(
      totalReceipts: items.length,
      duplicateCount: duplicateCount,
      uniqueSpendCents: uniqueSpendCents,
      uniqueTaxCents: uniqueTaxCents,
      categoryTotalsCents: Map<String, int>.unmodifiable(categoryTotals),
      analyzed: List<AnalyzedReceipt>.unmodifiable(analyzed),
    );
  }
}
