import 'dart:convert';
import 'package:crypto/crypto.dart';
import 'package:equatable/equatable.dart';
import 'package:budget_app/core/utils/money_units.dart';
import 'build_safe_csv.dart';

class AuditLedgerRow extends Equatable {
  final String id;
  final DateTime date;
  final String type;
  final String description;
  final int amountCents;
  final String category;
  final String account;

  const AuditLedgerRow({
    required this.id,
    required this.date,
    required this.type,
    required this.description,
    required this.amountCents,
    required this.category,
    this.account = 'Default',
  });

  @override
  List<Object?> get props => [
    id,
    date,
    type,
    description,
    amountCents,
    category,
    account,
  ];
}

class LedgerAuditPack extends Equatable {
  final String periodLabel;
  final String currencyCode;
  final int entryCount;
  final String sha256Checksum;
  final String csvContent;

  const LedgerAuditPack({
    required this.periodLabel,
    required this.currencyCode,
    required this.entryCount,
    required this.sha256Checksum,
    required this.csvContent,
  });

  @override
  List<Object?> get props => [
    periodLabel,
    currencyCode,
    entryCount,
    sha256Checksum,
    csvContent,
  ];
}

/// Produces a tamper-evident SHA-256 checksummed ledger audit CSV pack offline.
class ExportLedgerAuditPack {
  const ExportLedgerAuditPack();

  LedgerAuditPack call({
    required String periodLabel,
    required String currencyCode,
    required List<AuditLedgerRow> entries,
  }) {
    final sorted = [...entries]
      ..sort((a, b) {
        final dateCmp = a.date.compareTo(b.date);
        return dateCmp != 0 ? dateCmp : a.id.compareTo(b.id);
      });

    final csv = BuildSafeCsv.encode(
      headers: const [
        'EntryID',
        'Date',
        'Type',
        'Description',
        'Category',
        'Account',
        'Amount',
        'Currency',
      ],
      rows: sorted
          .map(
            (e) => [
              e.id,
              e.date.toIso8601String().substring(0, 10),
              e.type,
              e.description,
              e.category,
              e.account,
              MoneyUnits.fromCents(e.amountCents).toStringAsFixed(2),
              currencyCode,
            ],
          )
          .toList(),
    );

    final digest = sha256.convert(utf8.encode(csv)).toString();
    return LedgerAuditPack(
      periodLabel: periodLabel,
      currencyCode: currencyCode,
      entryCount: sorted.length,
      sha256Checksum: digest,
      csvContent: csv,
    );
  }
}
