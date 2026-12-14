import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/features/budget/domain/entities/expense_entry.dart';
import 'package:budget_app/features/budget/domain/entities/income_entry.dart';
import 'package:budget_app/features/budget/domain/usecases/calculate_summary.dart';
import 'package:budget_app/features/budget/presentation/bloc/budget_bloc.dart';
import 'package:budget_app/features/budget/presentation/bloc/budget_state.dart';
import 'package:budget_app/features/reconciliation/domain/receipt_shoebox_analyzer.dart';
import 'package:budget_app/features/reconciliation/presentation/cubit/reconciliation_cubit.dart';
import 'package:budget_app/features/reconciliation/presentation/pages/reconciliation_page.dart';
import 'package:budget_app/features/settings/presentation/bloc/settings_bloc.dart';

class _StubSettingsBloc extends Cubit<SettingsState> implements SettingsBloc {
  _StubSettingsBloc() : super(const SettingsState());

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _StubBudgetBloc extends Cubit<BudgetState> implements BudgetBloc {
  _StubBudgetBloc(BudgetSummary summary) : super(SummaryLoaded(summary));

  @override
  BudgetSummary? get cachedSummary =>
      state is SummaryLoaded ? (state as SummaryLoaded).summary : null;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  final summary = BudgetSummary(
    totalIncome: 2500.0,
    totalExpenses: 650.25,
    balance: 1849.75,
    totalPotentialIncome: 2500.0,
    totalPotentialExpenses: 650.25,
    incomeEntries: [
      IncomeEntry(
        id: 'inc_1',
        budgetId: 'b_1',
        amount: 2500.0,
        description: 'Retainer Payment',
        date: DateTime(2026, 4, 1),
      ),
    ],
    expenseEntries: [
      ExpenseEntry(
        id: 'exp_1',
        budgetId: 'b_1',
        amount: 650.25,
        categoryId: 'cat_supplies',
        categoryName: 'Supplies',
        description: 'Makro Store 14',
        date: DateTime(2026, 4, 4),
      ),
    ],
  );

  Widget buildHarness(ReconciliationCubit cubit) {
    return MultiBlocProvider(
      providers: [
        BlocProvider<SettingsBloc>(create: (_) => _StubSettingsBloc()),
        BlocProvider<BudgetBloc>(create: (_) => _StubBudgetBloc(summary)),
        BlocProvider<ReconciliationCubit>.value(value: cubit),
      ],
      child: const MaterialApp(home: ReconciliationPage()),
    );
  }

  group('ReconciliationPage widget tests', () {
    testWidgets(
      'renders Ledger Matching and Shoebox & Proof Audit tabs with ProofPanel and Audit Export',
      (tester) async {
        tester.view.physicalSize = const Size(1280, 900);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(() => tester.view.resetPhysicalSize());
        addTearDown(() => tester.view.resetDevicePixelRatio());

        final cubit = ReconciliationCubit();
        addTearDown(cubit.close);

        await tester.pumpWidget(buildHarness(cubit));
        await tester.pumpAndSettle();

        expect(find.text('Ledger Matching'), findsOneWidget);
        expect(find.text('Shoebox & Proof Audit'), findsOneWidget);
        expect(find.text('Retainer Payment'), findsOneWidget);
        expect(find.text('Makro Store 14'), findsOneWidget);

        // Mark all reconciled on Ledger tab
        await tester.tap(find.text('Mark All Reconciled'));
        await tester.pumpAndSettle();
        expect(find.text('Reconciled: 2 / 2'), findsOneWidget);

        // Add duplicate receipt in cubit before switching to Shoebox tab
        final syncedCurrency = cubit.state.receipts.first.currencyCode;
        cubit.addShoeboxReceipt(
          ReceiptLineItem(
            id: 'dup_makro',
            isoDate: '2026-04-04',
            rawMerchant: 'MAKRO STORE 14',
            category: 'Supplies',
            currencyCode: syncedCurrency,
            amountCents: 65025,
            taxCents: 8482,
            sourceType: ReceiptSourceType.scannedPdf,
            hasProofAttachment: false,
          ),
        );

        await tester.tap(find.text('Shoebox & Proof Audit'));
        await tester.pumpAndSettle();

        expect(find.text('Unique Spend'), findsOneWidget);
        expect(find.text('Duplicates Flagged'), findsOneWidget);
        expect(find.text('Missing Tax Proofs'), findsOneWidget);
        expect(
          find.byKey(const ValueKey('shoebox_proof_panel')),
          findsOneWidget,
        );
        expect(find.text('Proof Panel | MAKRO STORE 14'), findsOneWidget);
        expect(find.text('Merge Duplicate'), findsOneWidget);
        expect(find.text('Keep Distinct'), findsOneWidget);

        // Export PDF & CSV Pack
        await tester.tap(find.byKey(const ValueKey('export_audit_pack_btn')));
        await tester.pumpAndSettle();

        expect(
          find.byKey(const ValueKey('audit_export_summary_tile')),
          findsOneWidget,
        );
        expect(cubit.state.lastExport, isNotNull);
        expect(cubit.state.lastExport!.receiptCount, 2);
      },
    );

    testWidgets(
      'parses boundary decimals without float drift in Statement dialog and ProofPanel',
      (tester) async {
        tester.view.physicalSize = const Size(1280, 900);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(() => tester.view.resetPhysicalSize());
        addTearDown(() => tester.view.resetDevicePixelRatio());

        final cubit = ReconciliationCubit();
        addTearDown(cubit.close);

        await tester.pumpWidget(buildHarness(cubit));
        await tester.pumpAndSettle();

        // Edit first ledger entry's bank statement amount with "1.005" -> 101 cents
        await tester.tap(find.byIcon(Icons.edit_outlined).first);
        await tester.pumpAndSettle();

        final dialogField = find.descendant(
          of: find.byType(AlertDialog),
          matching: find.byType(TextField),
        );
        await tester.enterText(dialogField, '1.005');
        await tester.tap(find.text('Apply'));
        await tester.pumpAndSettle();

        expect(cubit.state.entries.first.bankAmountCents, 101);

        // Switch to Shoebox tab and submit "2.675" in ProofPanel Amount field -> 268 cents
        await tester.tap(find.text('Shoebox & Proof Audit'));
        await tester.pumpAndSettle();

        final proofPanel = find.byKey(const ValueKey('shoebox_proof_panel'));
        final proofFields = find.descendant(
          of: proofPanel,
          matching: find.byType(TextField),
        );
        await tester.enterText(proofFields.at(1), '2.675');
        await tester.testTextInput.receiveAction(TextInputAction.done);
        await tester.pumpAndSettle();

        expect(cubit.state.receipts.first.amountCents, 268);
      },
    );
  });
}
