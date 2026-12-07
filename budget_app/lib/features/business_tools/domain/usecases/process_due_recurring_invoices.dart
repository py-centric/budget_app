import 'package:equatable/equatable.dart';
import 'package:budget_app/core/utils/money_units.dart';
import '../entities/recurring_invoice_schedule.dart';

class GeneratedInvoiceDraft extends Equatable {
  final String scheduleId;
  final String clientId;
  final String currency;
  final DateTime issueDate;
  final DateTime dueDate;
  final int subtotalCents;
  final int taxCents;
  final int totalCents;
  final List<ScheduledInvoiceLine> items;

  const GeneratedInvoiceDraft({
    required this.scheduleId,
    required this.clientId,
    required this.currency,
    required this.issueDate,
    required this.dueDate,
    required this.subtotalCents,
    required this.taxCents,
    required this.totalCents,
    required this.items,
  });

  @override
  List<Object?> get props => [
    scheduleId,
    clientId,
    currency,
    issueDate,
    dueDate,
    subtotalCents,
    taxCents,
    totalCents,
    items,
  ];
}

class RecurringInvoiceProcessResult extends Equatable {
  final List<RecurringInvoiceSchedule> updatedSchedules;
  final List<GeneratedInvoiceDraft> generatedDrafts;

  const RecurringInvoiceProcessResult({
    required this.updatedSchedules,
    required this.generatedDrafts,
  });

  @override
  List<Object?> get props => [updatedSchedules, generatedDrafts];
}

class ProcessDueRecurringInvoices {
  const ProcessDueRecurringInvoices();

  RecurringInvoiceProcessResult call({
    required List<RecurringInvoiceSchedule> schedules,
    required DateTime asOfDate,
    int maxCyclesPerSchedule = 12,
  }) {
    final cutoff = DateTime(asOfDate.year, asOfDate.month, asOfDate.day);
    final updated = <RecurringInvoiceSchedule>[];
    final drafts = <GeneratedInvoiceDraft>[];

    for (final s in schedules) {
      if (!s.active) {
        updated.add(s);
        continue;
      }

      var issue = DateTime(
        s.nextIssueDate.year,
        s.nextIssueDate.month,
        s.nextIssueDate.day,
      );
      var count = s.generatedCount;
      DateTime? lastGen = s.lastGeneratedDate;
      var cycles = 0;

      while (!issue.isAfter(cutoff) &&
          (s.endDate == null || !issue.isAfter(s.endDate!)) &&
          cycles < maxCyclesPerSchedule) {
        final subtotal = s.lineItems.fold<int>(
          0,
          (sum, item) => sum + item.lineSubtotalCents,
        );
        final tax = s.lineItems.fold<int>(0, (sum, item) {
          final rate = item.taxRate ?? s.taxRate;
          return sum + MoneyUnits.percentOfCents(item.lineSubtotalCents, rate);
        });
        final total = s.taxMode == 'inclusive' ? subtotal : subtotal + tax;

        drafts.add(
          GeneratedInvoiceDraft(
            scheduleId: s.id,
            clientId: s.clientId,
            currency: s.currency,
            issueDate: issue,
            dueDate: issue.add(Duration(days: s.dueDaysOffset)),
            subtotalCents: subtotal,
            taxCents: tax,
            totalCents: total,
            items: s.lineItems,
          ),
        );

        lastGen = issue;
        count++;
        cycles++;
        issue = _advance(issue, s.intervalCount, s.unit);
      }

      updated.add(
        s.copyWith(
          nextIssueDate: issue,
          lastGeneratedDate: lastGen,
          generatedCount: count,
        ),
      );
    }

    return RecurringInvoiceProcessResult(
      updatedSchedules: updated,
      generatedDrafts: drafts,
    );
  }

  static DateTime _advance(DateTime from, int interval, String unit) {
    final step = interval < 1 ? 1 : interval;
    switch (unit) {
      case 'day':
        return from.add(Duration(days: step));
      case 'week':
        return from.add(Duration(days: step * 7));
      case 'year':
        return DateTime(from.year + step, from.month, from.day);
      case 'month':
      default:
        return DateTime(from.year, from.month + step, from.day);
    }
  }
}
