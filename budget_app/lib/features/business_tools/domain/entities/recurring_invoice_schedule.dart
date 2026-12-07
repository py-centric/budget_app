import 'dart:convert';
import 'package:equatable/equatable.dart';

class ScheduledInvoiceLine extends Equatable {
  final String description;
  final double quantity;
  final int unitPriceCents;
  final double? taxRate;

  const ScheduledInvoiceLine({
    required this.description,
    required this.quantity,
    required this.unitPriceCents,
    this.taxRate,
  });

  int get lineSubtotalCents => (quantity * unitPriceCents).round();

  factory ScheduledInvoiceLine.fromMap(Map<String, dynamic> map) {
    return ScheduledInvoiceLine(
      description: map['description'] as String,
      quantity: (map['quantity'] as num).toDouble(),
      unitPriceCents: map['unit_price_cents'] as int,
      taxRate: (map['tax_rate'] as num?)?.toDouble(),
    );
  }

  Map<String, dynamic> toMap() => {
    'description': description,
    'quantity': quantity,
    'unit_price_cents': unitPriceCents,
    'tax_rate': taxRate,
  };

  @override
  List<Object?> get props => [description, quantity, unitPriceCents, taxRate];
}

class RecurringInvoiceSchedule extends Equatable {
  final String id;
  final String title;
  final String clientId;
  final String currency;
  final double taxRate;
  final String taxMode;
  final List<ScheduledInvoiceLine> lineItems;
  final String? notes;
  final int intervalCount;
  final String unit;
  final DateTime nextIssueDate;
  final int dueDaysOffset;
  final DateTime? endDate;
  final bool autoLogToLedger;
  final bool active;
  final DateTime? lastGeneratedDate;
  final int generatedCount;

  const RecurringInvoiceSchedule({
    required this.id,
    required this.title,
    required this.clientId,
    required this.currency,
    required this.taxRate,
    this.taxMode = 'exclusive',
    required this.lineItems,
    this.notes,
    this.intervalCount = 1,
    this.unit = 'month',
    required this.nextIssueDate,
    this.dueDaysOffset = 30,
    this.endDate,
    this.autoLogToLedger = false,
    this.active = true,
    this.lastGeneratedDate,
    this.generatedCount = 0,
  });

  factory RecurringInvoiceSchedule.fromMap(Map<String, dynamic> map) {
    final decoded = jsonDecode(map['items_json'] as String? ?? '[]') as List;
    return RecurringInvoiceSchedule(
      id: map['id'] as String,
      title: map['title'] as String,
      clientId: map['client_id'] as String,
      currency: map['currency'] as String? ?? 'USD',
      taxRate: (map['tax_rate'] as num? ?? 0).toDouble(),
      taxMode: map['tax_mode'] as String? ?? 'exclusive',
      lineItems: decoded
          .map((e) => ScheduledInvoiceLine.fromMap(e as Map<String, dynamic>))
          .toList(),
      notes: map['notes'] as String?,
      intervalCount: map['interval_count'] as int? ?? 1,
      unit: map['unit'] as String? ?? 'month',
      nextIssueDate: DateTime.parse(map['next_issue_date'] as String),
      dueDaysOffset: map['due_days_offset'] as int? ?? 30,
      endDate: map['end_date'] != null
          ? DateTime.parse(map['end_date'] as String)
          : null,
      autoLogToLedger: (map['auto_log_to_ledger'] as int? ?? 0) == 1,
      active: (map['active'] as int? ?? 1) == 1,
      lastGeneratedDate: map['last_generated_date'] != null
          ? DateTime.parse(map['last_generated_date'] as String)
          : null,
      generatedCount: map['generated_count'] as int? ?? 0,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'title': title,
      'client_id': clientId,
      'currency': currency,
      'tax_rate': taxRate,
      'tax_mode': taxMode,
      'items_json': jsonEncode(lineItems.map((e) => e.toMap()).toList()),
      'notes': notes,
      'interval_count': intervalCount,
      'unit': unit,
      'next_issue_date': nextIssueDate.toIso8601String().substring(0, 10),
      'due_days_offset': dueDaysOffset,
      'end_date': endDate?.toIso8601String().substring(0, 10),
      'auto_log_to_ledger': autoLogToLedger ? 1 : 0,
      'active': active ? 1 : 0,
      'last_generated_date': lastGeneratedDate?.toIso8601String().substring(
        0,
        10,
      ),
      'generated_count': generatedCount,
    };
  }

  RecurringInvoiceSchedule copyWith({
    DateTime? nextIssueDate,
    DateTime? lastGeneratedDate,
    int? generatedCount,
    bool? active,
  }) {
    return RecurringInvoiceSchedule(
      id: id,
      title: title,
      clientId: clientId,
      currency: currency,
      taxRate: taxRate,
      taxMode: taxMode,
      lineItems: lineItems,
      notes: notes,
      intervalCount: intervalCount,
      unit: unit,
      nextIssueDate: nextIssueDate ?? this.nextIssueDate,
      dueDaysOffset: dueDaysOffset,
      endDate: endDate,
      autoLogToLedger: autoLogToLedger,
      active: active ?? this.active,
      lastGeneratedDate: lastGeneratedDate ?? this.lastGeneratedDate,
      generatedCount: generatedCount ?? this.generatedCount,
    );
  }

  @override
  List<Object?> get props => [
    id,
    title,
    clientId,
    currency,
    taxRate,
    lineItems,
    nextIssueDate,
    generatedCount,
    active,
  ];
}
