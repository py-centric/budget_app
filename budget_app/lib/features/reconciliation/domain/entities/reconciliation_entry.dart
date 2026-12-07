import 'package:equatable/equatable.dart';

enum ReconciliationStatus { pending, reconciled, discrepancy }

/// Ledger vs statement reconciliation item storing amounts strictly in integer minor cents ([INV-ZAR-CENTS]).
class ReconciliationEntry extends Equatable {
  final String id;
  final String transactionId;
  final String transactionType;
  final int appAmountCents;
  final int? bankAmountCents;
  final DateTime date;
  final ReconciliationStatus status;
  final String? note;

  const ReconciliationEntry({
    required this.id,
    required this.transactionId,
    required this.transactionType,
    required this.appAmountCents,
    this.bankAmountCents,
    required this.date,
    this.status = ReconciliationStatus.pending,
    this.note,
  });

  int get discrepancyCents =>
      bankAmountCents == null ? 0 : appAmountCents - bankAmountCents!;

  ReconciliationEntry copyWith({
    String? id,
    String? transactionId,
    String? transactionType,
    int? appAmountCents,
    int? bankAmountCents,
    DateTime? date,
    ReconciliationStatus? status,
    String? note,
  }) {
    return ReconciliationEntry(
      id: id ?? this.id,
      transactionId: transactionId ?? this.transactionId,
      transactionType: transactionType ?? this.transactionType,
      appAmountCents: appAmountCents ?? this.appAmountCents,
      bankAmountCents: bankAmountCents ?? this.bankAmountCents,
      date: date ?? this.date,
      status: status ?? this.status,
      note: note ?? this.note,
    );
  }

  @override
  List<Object?> get props => [
    id,
    transactionId,
    transactionType,
    appAmountCents,
    bankAmountCents,
    date,
    status,
    note,
  ];
}
