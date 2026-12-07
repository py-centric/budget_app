import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/reconciliation/domain/entities/reconciliation_entry.dart';

void main() {
  group('ReconciliationEntry', () {
    final now = DateTime(2024, 6, 15);
    final entry = ReconciliationEntry(
      id: 're-1',
      transactionId: 'tx-1',
      transactionType: 'expense',
      appAmountCents: 15000,
      bankAmountCents: 15000,
      date: now,
      status: ReconciliationStatus.reconciled,
      note: 'Verified',
    );

    test('props are correct', () {
      expect(entry.props, [
        're-1',
        'tx-1',
        'expense',
        15000,
        15000,
        now,
        ReconciliationStatus.reconciled,
        'Verified',
      ]);
    });

    test('equality works', () {
      final entry2 = ReconciliationEntry(
        id: 're-1',
        transactionId: 'tx-1',
        transactionType: 'expense',
        appAmountCents: 15000,
        bankAmountCents: 15000,
        date: now,
        status: ReconciliationStatus.reconciled,
        note: 'Verified',
      );
      expect(entry, equals(entry2));
    });

    test('ReconciliationStatus has correct values', () {
      expect(ReconciliationStatus.values.length, 3);
      expect(
        ReconciliationStatus.values,
        contains(ReconciliationStatus.pending),
      );
      expect(
        ReconciliationStatus.values,
        contains(ReconciliationStatus.reconciled),
      );
      expect(
        ReconciliationStatus.values,
        contains(ReconciliationStatus.discrepancy),
      );
    });

    test('default status is pending', () {
      final pending = ReconciliationEntry(
        id: 're-2',
        transactionId: 'tx-2',
        transactionType: 'expense',
        appAmountCents: 10000,
        date: now,
      );
      expect(pending.status, ReconciliationStatus.pending);
    });

    test('nullable bankAmountCents and discrepancyCents', () {
      final noBank = ReconciliationEntry(
        id: 're-3',
        transactionId: 'tx-3',
        transactionType: 'expense',
        appAmountCents: 10000,
        date: now,
      );
      expect(noBank.bankAmountCents, isNull);
      expect(noBank.discrepancyCents, 0);

      final mismatched = noBank.copyWith(
        bankAmountCents: 12550,
        status: ReconciliationStatus.discrepancy,
      );
      expect(mismatched.bankAmountCents, 12550);
      expect(mismatched.discrepancyCents, -2550);
      expect(mismatched.status, ReconciliationStatus.discrepancy);
    });

    test('nullable note', () {
      final noNote = ReconciliationEntry(
        id: 're-4',
        transactionId: 'tx-4',
        transactionType: 'income',
        appAmountCents: 20000,
        date: now,
      );
      expect(noNote.note, isNull);
    });
  });
}
