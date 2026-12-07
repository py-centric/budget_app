import 'package:equatable/equatable.dart';

enum RecurringBillKind { subscription, utility, insurance, housing, other }

enum RecurringBillFrequency { monthly, quarterly, annual }

class RecurringBill extends Equatable {
  final String id;
  final String name;
  final String vendor;
  final RecurringBillKind kind;
  final int amountCents;
  final String currency;
  final RecurringBillFrequency frequency;
  final int billingDay;
  final DateTime nextDueDate;
  final String accountId;
  final String categoryId;
  final bool autoLogToLedger;
  final bool active;
  final DateTime? lastLoggedDate;
  final String? lastLoggedTxId;
  final int loggedCount;
  final String? notes;

  const RecurringBill({
    required this.id,
    required this.name,
    required this.vendor,
    required this.kind,
    required this.amountCents,
    required this.currency,
    required this.frequency,
    required this.billingDay,
    required this.nextDueDate,
    required this.accountId,
    required this.categoryId,
    this.autoLogToLedger = true,
    this.active = true,
    this.lastLoggedDate,
    this.lastLoggedTxId,
    this.loggedCount = 0,
    this.notes,
  });

  factory RecurringBill.fromMap(Map<String, dynamic> map) {
    return RecurringBill(
      id: map['id'] as String,
      name: map['name'] as String,
      vendor: map['vendor'] as String,
      kind: RecurringBillKind.values.firstWhere(
        (k) => k.name == map['kind'],
        orElse: () => RecurringBillKind.other,
      ),
      amountCents: map['amount_cents'] as int,
      currency: map['currency'] as String? ?? 'USD',
      frequency: RecurringBillFrequency.values.firstWhere(
        (f) => f.name == map['frequency'],
        orElse: () => RecurringBillFrequency.monthly,
      ),
      billingDay: map['billing_day'] as int? ?? 1,
      nextDueDate: DateTime.parse(map['next_due_date'] as String),
      accountId: map['account_id'] as String,
      categoryId: map['category_id'] as String,
      autoLogToLedger: (map['auto_log_to_ledger'] as int? ?? 1) == 1,
      active: (map['active'] as int? ?? 1) == 1,
      lastLoggedDate: map['last_logged_date'] != null
          ? DateTime.parse(map['last_logged_date'] as String)
          : null,
      lastLoggedTxId: map['last_logged_tx_id'] as String?,
      loggedCount: map['logged_count'] as int? ?? 0,
      notes: map['notes'] as String?,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'name': name,
      'vendor': vendor,
      'kind': kind.name,
      'amount_cents': amountCents,
      'currency': currency,
      'frequency': frequency.name,
      'billing_day': billingDay,
      'next_due_date': nextDueDate.toIso8601String().substring(0, 10),
      'account_id': accountId,
      'category_id': categoryId,
      'auto_log_to_ledger': autoLogToLedger ? 1 : 0,
      'active': active ? 1 : 0,
      'last_logged_date': lastLoggedDate?.toIso8601String().substring(0, 10),
      'last_logged_tx_id': lastLoggedTxId,
      'logged_count': loggedCount,
      'notes': notes,
    };
  }

  RecurringBill copyWith({
    String? name,
    String? vendor,
    RecurringBillKind? kind,
    int? amountCents,
    String? currency,
    RecurringBillFrequency? frequency,
    int? billingDay,
    DateTime? nextDueDate,
    String? accountId,
    String? categoryId,
    bool? autoLogToLedger,
    bool? active,
    DateTime? lastLoggedDate,
    String? lastLoggedTxId,
    int? loggedCount,
    String? notes,
  }) {
    return RecurringBill(
      id: id,
      name: name ?? this.name,
      vendor: vendor ?? this.vendor,
      kind: kind ?? this.kind,
      amountCents: amountCents ?? this.amountCents,
      currency: currency ?? this.currency,
      frequency: frequency ?? this.frequency,
      billingDay: billingDay ?? this.billingDay,
      nextDueDate: nextDueDate ?? this.nextDueDate,
      accountId: accountId ?? this.accountId,
      categoryId: categoryId ?? this.categoryId,
      autoLogToLedger: autoLogToLedger ?? this.autoLogToLedger,
      active: active ?? this.active,
      lastLoggedDate: lastLoggedDate ?? this.lastLoggedDate,
      lastLoggedTxId: lastLoggedTxId ?? this.lastLoggedTxId,
      loggedCount: loggedCount ?? this.loggedCount,
      notes: notes ?? this.notes,
    );
  }

  @override
  List<Object?> get props => [
    id,
    name,
    vendor,
    kind,
    amountCents,
    currency,
    frequency,
    billingDay,
    nextDueDate,
    accountId,
    categoryId,
    autoLogToLedger,
    active,
    lastLoggedDate,
    lastLoggedTxId,
    loggedCount,
    notes,
  ];
}
