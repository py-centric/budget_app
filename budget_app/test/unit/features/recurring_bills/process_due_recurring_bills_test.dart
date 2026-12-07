import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/recurring_bills/domain/entities/recurring_bill.dart';
import 'package:budget_app/features/recurring_bills/domain/usecases/process_due_recurring_bills.dart';

void main() {
  group('ProcessDueRecurringBills', () {
    const processor = ProcessDueRecurringBills();

    test('advances due bills and emits ledger entries in integer cents', () {
      final bill = RecurringBill(
        id: 'rb_1',
        name: 'Cloud Hosting',
        vendor: 'Hetzner',
        kind: RecurringBillKind.subscription,
        amountCents: 29900,
        currency: 'ZAR',
        frequency: RecurringBillFrequency.monthly,
        billingDay: 15,
        nextDueDate: DateTime(2026, 11, 15),
        accountId: 'acc_1',
        categoryId: 'utilities',
        autoLogToLedger: true,
        active: true,
        loggedCount: 2,
      );

      final result = processor.call(
        bills: [bill],
        asOfDate: DateTime(2026, 11, 24),
      );

      expect(result.generatedEntries.length, 1);
      expect(result.generatedEntries.first.amountCents, 29900);
      expect(result.updatedBills.first.loggedCount, 3);
      expect(result.updatedBills.first.nextDueDate, DateTime(2026, 12, 15));
    });

    test('computes annualized subscription burn accurately', () {
      final bills = [
        RecurringBill(
          id: 'rb_m',
          name: 'Fiber',
          vendor: 'ISP',
          kind: RecurringBillKind.utility,
          amountCents: 10000,
          currency: 'USD',
          frequency: RecurringBillFrequency.monthly,
          billingDay: 1,
          nextDueDate: DateTime(2026, 12, 1),
          accountId: 'a1',
          categoryId: 'util',
          autoLogToLedger: true,
          active: true,
          loggedCount: 0,
        ),
        RecurringBill(
          id: 'rb_q',
          name: 'Insurance',
          vendor: 'InsureCo',
          kind: RecurringBillKind.insurance,
          amountCents: 30000,
          currency: 'USD',
          frequency: RecurringBillFrequency.quarterly,
          billingDay: 1,
          nextDueDate: DateTime(2027, 1, 1),
          accountId: 'a1',
          categoryId: 'util',
          autoLogToLedger: true,
          active: true,
          loggedCount: 0,
        ),
      ];

      expect(processor.annualizedCostCents(bills), 240000);
    });
  });
}
