import 'dart:math' as math;
import 'package:equatable/equatable.dart';

class BiInvoiceSnapshot extends Equatable {
  final String clientId;
  final String clientName;
  final DateTime issueDate;
  final DateTime dueDate;
  final int totalCents;
  final int paidCents;
  final bool isPaid;

  const BiInvoiceSnapshot({
    required this.clientId,
    required this.clientName,
    required this.issueDate,
    required this.dueDate,
    required this.totalCents,
    required this.paidCents,
    required this.isPaid,
  });

  int get outstandingCents => isPaid ? 0 : math.max(0, totalCents - paidCents);

  @override
  List<Object?> get props => [
    clientId,
    clientName,
    issueDate,
    dueDate,
    totalCents,
    paidCents,
    isPaid,
  ];
}

class BusinessIntelligenceReport extends Equatable {
  final int totalBilledCents;
  final int totalCollectedCents;
  final int totalOutstandingCents;
  final double collectionRatePct;
  final int agingCurrentCents;
  final int aging1To30Cents;
  final int aging31To60Cents;
  final int aging61To90Cents;
  final int aging90PlusCents;
  final double estimatedDsoDays;

  const BusinessIntelligenceReport({
    required this.totalBilledCents,
    required this.totalCollectedCents,
    required this.totalOutstandingCents,
    required this.collectionRatePct,
    required this.agingCurrentCents,
    required this.aging1To30Cents,
    required this.aging31To60Cents,
    required this.aging61To90Cents,
    required this.aging90PlusCents,
    required this.estimatedDsoDays,
  });

  @override
  List<Object?> get props => [
    totalBilledCents,
    totalCollectedCents,
    totalOutstandingCents,
    collectionRatePct,
    agingCurrentCents,
    aging1To30Cents,
    aging31To60Cents,
    aging61To90Cents,
    aging90PlusCents,
    estimatedDsoDays,
  ];
}

class CalculateBusinessIntelligence {
  const CalculateBusinessIntelligence();

  BusinessIntelligenceReport call({
    required DateTime asOfDate,
    required List<BiInvoiceSnapshot> invoices,
  }) {
    final today = DateTime(asOfDate.year, asOfDate.month, asOfDate.day);
    var totalBilled = 0;
    var totalCollected = 0;
    var totalOutstanding = 0;
    var current = 0;
    var d1To30 = 0;
    var d31To60 = 0;
    var d61To90 = 0;
    var d90Plus = 0;

    for (final inv in invoices) {
      totalBilled += inv.totalCents;
      totalCollected += math.min(inv.totalCents, inv.paidCents);
      final outstanding = inv.outstandingCents;
      if (outstanding <= 0) continue;

      totalOutstanding += outstanding;
      final daysPastDue = today.difference(inv.dueDate).inDays;
      if (daysPastDue <= 0) {
        current += outstanding;
      } else if (daysPastDue <= 30) {
        d1To30 += outstanding;
      } else if (daysPastDue <= 60) {
        d31To60 += outstanding;
      } else if (daysPastDue <= 90) {
        d61To90 += outstanding;
      } else {
        d90Plus += outstanding;
      }
    }

    final collectionRate = totalBilled > 0
        ? (totalCollected / totalBilled) * 100.0
        : 0.0;
    final dso = totalBilled > 0
        ? (totalOutstanding / totalBilled) * 365.0
        : 0.0;

    return BusinessIntelligenceReport(
      totalBilledCents: totalBilled,
      totalCollectedCents: totalCollected,
      totalOutstandingCents: totalOutstanding,
      collectionRatePct: collectionRate,
      agingCurrentCents: current,
      aging1To30Cents: d1To30,
      aging31To60Cents: d31To60,
      aging61To90Cents: d61To90,
      aging90PlusCents: d90Plus,
      estimatedDsoDays: dso,
    );
  }
}
