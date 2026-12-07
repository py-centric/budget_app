import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/budget/domain/entities/expense_entry.dart';
import 'package:budget_app/features/budget/domain/entities/income_entry.dart';
import 'package:budget_app/features/budget/domain/usecases/calculate_summary.dart';
import 'package:budget_app/features/reconciliation/domain/entities/reconciliation_entry.dart';
import 'package:budget_app/features/reconciliation/domain/receipt_shoebox_analyzer.dart';
import 'package:budget_app/features/reconciliation/presentation/cubit/reconciliation_cubit.dart';

void main() {
  group('ReconciliationCubit', () {
    late ReconciliationCubit cubit;

    final sampleSummary = BudgetSummary(
      totalIncome: 1500.0,
      totalExpenses: 625.50,
      balance: 874.50,
      totalPotentialIncome: 1500.0,
      totalPotentialExpenses: 625.50,
      incomeEntries: [
        IncomeEntry(
          id: 'inc_1',
          budgetId: 'b_1',
          amount: 1500.0,
          description: 'Consulting Fee',
          date: DateTime(2026, 4, 2),
        ),
      ],
      expenseEntries: [
        ExpenseEntry(
          id: 'exp_1',
          budgetId: 'b_1',
          amount: 625.50,
          categoryId: 'cat_office',
          categoryName: 'Office',
          description: 'Woolworths #102',
          date: DateTime(2026, 4, 3),
        ),
      ],
    );

    setUp(() {
      cubit = ReconciliationCubit();
    });

    tearDown(() async {
      await cubit.close();
    });

    test('syncFromBudgetSummary converts ledger amounts to integer cents', () {
      cubit.syncFromBudgetSummary(sampleSummary, currencyCode: 'ZAR');

      expect(cubit.state.entries.length, 2);
      final expenseEntry = cubit.state.entries.firstWhere(
        (e) => e.transactionId == 'exp_1',
      );
      expect(expenseEntry.appAmountCents, 62550);
      expect(expenseEntry.bankAmountCents, 62550);
      expect(expenseEntry.discrepancyCents, 0);

      expect(cubit.state.receipts.length, 1);
      expect(cubit.state.shoeboxSummary.uniqueSpendCents, 62550);
      expect(
        cubit.state.shoeboxSummary.analyzed.first.flags,
        contains(ReceiptAuditFlag.missingTaxReceipt),
      );
    });

    test('updateBankAmountCents detects discrepancy in integer cents', () {
      cubit.syncFromBudgetSummary(sampleSummary, currencyCode: 'ZAR');
      cubit.updateBankAmountCents('exp_1', 65075);

      final updated = cubit.state.entries.firstWhere(
        (e) => e.transactionId == 'exp_1',
      );
      expect(updated.bankAmountCents, 65075);
      expect(updated.discrepancyCents, -2525);
      expect(updated.status, ReconciliationStatus.discrepancy);

      cubit.updateBankAmountCents('exp_1', 62550);
      final matched = cubit.state.entries.firstWhere(
        (e) => e.transactionId == 'exp_1',
      );
      expect(matched.discrepancyCents, 0);
      expect(matched.status, ReconciliationStatus.reconciled);
    });

    test(
      'addShoeboxReceipt flags cross-source duplicate and supports resolution',
      () {
        cubit.syncFromBudgetSummary(sampleSummary, currencyCode: 'ZAR');
        cubit.addShoeboxReceipt(
          const ReceiptLineItem(
            id: 'rcpt_dup_1',
            isoDate: '2026-04-03',
            rawMerchant: 'WOOLWORTHS *9910',
            category: 'Office',
            currencyCode: 'ZAR',
            amountCents: 62550,
            taxCents: 8159,
            sourceType: ReceiptSourceType.scannedPdf,
            hasProofAttachment: true,
          ),
        );

        expect(cubit.state.shoeboxSummary.duplicateCount, 1);
        final dupItem = cubit.state.shoeboxSummary.analyzed.firstWhere(
          (a) => a.item.id == 'rcpt_dup_1',
        );
        expect(dupItem.flags, contains(ReceiptAuditFlag.crossSourceDuplicate));

        // Keep distinct clears duplicate collision while preserving receipt
        cubit.resolveDuplicate('rcpt_dup_1', keepAsSeparate: true);
        expect(cubit.state.shoeboxSummary.duplicateCount, 0);
        expect(cubit.state.receipts.length, 2);

        // Merge duplicate removes redundant receipt
        cubit.addShoeboxReceipt(
          const ReceiptLineItem(
            id: 'rcpt_dup_2',
            isoDate: '2026-04-03',
            rawMerchant: 'Woolworths #102',
            category: 'Office',
            currencyCode: 'ZAR',
            amountCents: 62550,
            taxCents: 8159,
            sourceType: ReceiptSourceType.bankCsvImport,
            hasProofAttachment: true,
          ),
        );
        expect(cubit.state.receipts.length, 3);
        cubit.resolveDuplicate('rcpt_dup_2', keepAsSeparate: false);
        expect(cubit.state.receipts.length, 2);
      },
    );

    test(
      'updateReceiptDetails verifies proof and setOutlierThresholdCents flags outlier',
      () {
        cubit.syncFromBudgetSummary(sampleSummary, currencyCode: 'ZAR');
        final receiptId = cubit.state.receipts.first.id;

        cubit.updateReceiptDetails(
          receiptId,
          taxCents: 8159,
          hasProofAttachment: true,
        );
        expect(
          cubit.state.shoeboxSummary.analyzed.first.flags,
          isNot(contains(ReceiptAuditFlag.missingTaxReceipt)),
        );

        cubit.setOutlierThresholdCents(30000);
        expect(
          cubit.state.shoeboxSummary.analyzed.first.flags,
          contains(ReceiptAuditFlag.highValueOutlier),
        );

        cubit.toggleExcludeReceipt(receiptId);
        expect(cubit.state.shoeboxSummary.totalReceipts, 0);
      },
    );

    test('exportAuditPack produces valid PDF header and SHA-256 CSV', () async {
      cubit.syncFromBudgetSummary(sampleSummary, currencyCode: 'ZAR');
      final pack = await cubit.exportAuditPack(
        currencyCode: 'ZAR',
        periodLabel: 'Apr 2026',
      );

      expect(pack.entryCount, 2);
      expect(pack.receiptCount, 1);
      expect(pack.uniqueSpendCents, 62550);
      expect(pack.sha256Checksum.length, 64);
      expect(pack.csvContent, contains('SHOEBOX'));
      expect(pack.csvContent, contains('625.50'));
      expect(pack.pdfBytes.length, greaterThan(200));
      expect(
        String.fromCharCodes(pack.pdfBytes.take(4)),
        equals('%PDF'),
      );
      expect(cubit.state.lastExport, equals(pack));
      expect(cubit.state.exporting, isFalse);
    });
  });
}
