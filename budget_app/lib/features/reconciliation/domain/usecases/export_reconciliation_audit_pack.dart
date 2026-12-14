import 'dart:convert';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:equatable/equatable.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:budget_app/core/utils/money_units.dart';
import 'package:budget_app/features/export/domain/usecases/build_safe_csv.dart';
import '../entities/reconciliation_entry.dart';
import '../receipt_shoebox_analyzer.dart';

class ReconciliationAuditExport extends Equatable {
  final String periodLabel;
  final String currencyCode;
  final int entryCount;
  final int receiptCount;
  final int duplicateCount;
  final int missingProofCount;
  final int uniqueSpendCents;
  final int uniqueTaxCents;
  final String sha256Checksum;
  final String csvContent;
  final Uint8List pdfBytes;

  const ReconciliationAuditExport({
    required this.periodLabel,
    required this.currencyCode,
    required this.entryCount,
    required this.receiptCount,
    required this.duplicateCount,
    required this.missingProofCount,
    required this.uniqueSpendCents,
    required this.uniqueTaxCents,
    required this.sha256Checksum,
    required this.csvContent,
    required this.pdfBytes,
  });

  @override
  List<Object?> get props => [
    periodLabel,
    currencyCode,
    entryCount,
    receiptCount,
    duplicateCount,
    missingProofCount,
    uniqueSpendCents,
    uniqueTaxCents,
    sha256Checksum,
    csvContent,
    pdfBytes,
  ];
}

/// Offline PDF + SHA-256 checksummed CSV audit pack generator for Reconciliation & Shoebox Audit.
class ExportReconciliationAuditPack {
  const ExportReconciliationAuditPack();

  Future<ReconciliationAuditExport> call({
    required String periodLabel,
    required String currencyCode,
    required List<ReconciliationEntry> entries,
    required ReceiptShoeboxSummary shoeboxSummary,
  }) async {
    String fmt(int cents) => MoneyUnits.formatCents(cents, currencyCode);

    final missingProofCount = shoeboxSummary.analyzed
        .where((r) => r.flags.contains(ReceiptAuditFlag.missingTaxReceipt))
        .length;

    final rows = <List<String>>[
      for (final e in entries)
        [
          'LEDGER',
          e.id,
          e.date.toIso8601String().substring(0, 10),
          e.note ?? e.transactionType,
          e.transactionType,
          MoneyUnits.formatCentsPlain(e.appAmountCents),
          e.bankAmountCents != null
              ? MoneyUnits.formatCentsPlain(e.bankAmountCents!)
              : '',
          MoneyUnits.formatCentsPlain(e.discrepancyCents),
          e.status.name,
        ],
      for (final r in shoeboxSummary.analyzed)
        [
          'SHOEBOX',
          r.item.id,
          r.item.isoDate,
          r.normalizedMerchant,
          r.item.category,
          MoneyUnits.formatCentsPlain(r.item.amountCents),
          MoneyUnits.formatCentsPlain(r.item.taxCents),
          r.duplicateOfId ?? '',
          r.flags.map((f) => f.name).join('|'),
        ],
    ];

    final csvContent = BuildSafeCsv.encode(
      headers: const [
        'Section',
        'ID',
        'Date',
        'MerchantOrNote',
        'CategoryOrType',
        'Amount',
        'BankOrTaxAmount',
        'DiscrepancyOrDupRef',
        'StatusOrFlags',
      ],
      rows: rows,
    );
    final sha256Checksum = sha256.convert(utf8.encode(csvContent)).toString();

    final doc = pw.Document(title: 'Reconciliation & Shoebox Audit Pack');
    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4,
        margin: const pw.EdgeInsets.all(28),
        build: (context) => [
          pw.Header(
            level: 0,
            child: pw.Text(
              'Reconciliation & Shoebox Audit Pack',
              style: pw.TextStyle(fontSize: 18, fontWeight: pw.FontWeight.bold),
            ),
          ),
          pw.Text('Period: $periodLabel | Currency: $currencyCode'),
          pw.Text(
            'CSV SHA-256: $sha256Checksum',
            style: const pw.TextStyle(fontSize: 9),
          ),
          pw.SizedBox(height: 12),
          pw.TableHelper.fromTextArray(
            headers: const ['Metric', 'Value'],
            data: [
              ['Ledger Entries', '${entries.length}'],
              ['Shoebox Receipts', '${shoeboxSummary.totalReceipts}'],
              ['Duplicates Flagged', '${shoeboxSummary.duplicateCount}'],
              ['Missing Tax Proofs', '$missingProofCount'],
              ['Unique Spend', fmt(shoeboxSummary.uniqueSpendCents)],
              ['Unique Tax / VAT', fmt(shoeboxSummary.uniqueTaxCents)],
            ],
          ),
          if (shoeboxSummary.analyzed.isNotEmpty) ...[
            pw.SizedBox(height: 16),
            pw.Text(
              'Shoebox Receipt Audit',
              style: pw.TextStyle(fontSize: 13, fontWeight: pw.FontWeight.bold),
            ),
            pw.SizedBox(height: 6),
            pw.TableHelper.fromTextArray(
              headers: const ['ID', 'Date', 'Merchant', 'Amount', 'Flags'],
              data: shoeboxSummary.analyzed
                  .map(
                    (r) => [
                      r.item.id,
                      r.item.isoDate,
                      r.normalizedMerchant,
                      fmt(r.item.amountCents),
                      r.flags.isEmpty
                          ? 'clean'
                          : r.flags.map((f) => f.name).join(', '),
                    ],
                  )
                  .toList(),
            ),
          ],
        ],
      ),
    );

    final pdfBytes = await doc.save();

    return ReconciliationAuditExport(
      periodLabel: periodLabel,
      currencyCode: currencyCode,
      entryCount: entries.length,
      receiptCount: shoeboxSummary.totalReceipts,
      duplicateCount: shoeboxSummary.duplicateCount,
      missingProofCount: missingProofCount,
      uniqueSpendCents: shoeboxSummary.uniqueSpendCents,
      uniqueTaxCents: shoeboxSummary.uniqueTaxCents,
      sha256Checksum: sha256Checksum,
      csvContent: csvContent,
      pdfBytes: pdfBytes,
    );
  }
}
