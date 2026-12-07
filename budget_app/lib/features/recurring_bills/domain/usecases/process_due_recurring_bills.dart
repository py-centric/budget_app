import 'dart:math' as math;
import 'package:equatable/equatable.dart';
import '../entities/recurring_bill.dart';

class GeneratedBillLedgerEntry extends Equatable {
  final String billId;
  final String description;
  final String vendor;
  final int amountCents;
  final DateTime date;
  final String accountId;
  final String categoryId;

  const GeneratedBillLedgerEntry({
    required this.billId,
    required this.description,
    required this.vendor,
    required this.amountCents,
    required this.date,
    required this.accountId,
    required this.categoryId,
  });

  @override
  List<Object?> get props => [
    billId,
    description,
    vendor,
    amountCents,
    date,
    accountId,
    categoryId,
  ];
}

class RecurringBillProcessResult extends Equatable {
  final List<RecurringBill> updatedBills;
  final List<GeneratedBillLedgerEntry> generatedEntries;

  const RecurringBillProcessResult({
    required this.updatedBills,
    required this.generatedEntries,
  });

  @override
  List<Object?> get props => [updatedBills, generatedEntries];
}

class ProcessDueRecurringBills {
  const ProcessDueRecurringBills();

  RecurringBillProcessResult call({
    required List<RecurringBill> bills,
    required DateTime asOfDate,
    int maxCyclesPerBill = 12,
  }) {
    final cutoff = DateTime(asOfDate.year, asOfDate.month, asOfDate.day);
    final updatedBills = <RecurringBill>[];
    final entries = <GeneratedBillLedgerEntry>[];

    for (final bill in bills) {
      if (!bill.active || !bill.autoLogToLedger) {
        updatedBills.add(bill);
        continue;
      }

      var currentDue = DateTime(
        bill.nextDueDate.year,
        bill.nextDueDate.month,
        bill.nextDueDate.day,
      );
      var count = bill.loggedCount;
      DateTime? lastLogged = bill.lastLoggedDate;
      var cycles = 0;

      while (!currentDue.isAfter(cutoff) && cycles < maxCyclesPerBill) {
        entries.add(
          GeneratedBillLedgerEntry(
            billId: bill.id,
            description: bill.name,
            vendor: bill.vendor,
            amountCents: bill.amountCents,
            date: currentDue,
            accountId: bill.accountId,
            categoryId: bill.categoryId,
          ),
        );
        lastLogged = currentDue;
        count++;
        cycles++;
        currentDue = advanceDueDate(
          currentDue,
          bill.frequency,
          bill.billingDay,
        );
      }

      updatedBills.add(
        bill.copyWith(
          nextDueDate: currentDue,
          lastLoggedDate: lastLogged,
          loggedCount: count,
        ),
      );
    }

    return RecurringBillProcessResult(
      updatedBills: updatedBills,
      generatedEntries: entries,
    );
  }

  /// Computes total annualized recurring bill cost in integer cents.
  int annualizedCostCents(List<RecurringBill> bills) {
    var total = 0;
    for (final bill in bills) {
      if (!bill.active) continue;
      final multiplier = switch (bill.frequency) {
        RecurringBillFrequency.monthly => 12,
        RecurringBillFrequency.quarterly => 4,
        RecurringBillFrequency.annual => 1,
      };
      total += bill.amountCents * multiplier;
    }
    return total;
  }

  static DateTime advanceDueDate(
    DateTime from,
    RecurringBillFrequency frequency,
    int billingDay,
  ) {
    final monthDelta = switch (frequency) {
      RecurringBillFrequency.monthly => 1,
      RecurringBillFrequency.quarterly => 3,
      RecurringBillFrequency.annual => 12,
    };
    final targetMonthDate = DateTime(from.year, from.month + monthDelta, 1);
    final lastDayOfMonth = DateTime(
      targetMonthDate.year,
      targetMonthDate.month + 1,
      0,
    ).day;
    final day = math.min(billingDay.clamp(1, 31), lastDayOfMonth);
    return DateTime(targetMonthDate.year, targetMonthDate.month, day);
  }
}
