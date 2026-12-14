import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hydrated_bloc/hydrated_bloc.dart';
import 'package:mocktail/mocktail.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

import 'package:budget_app/core/constants/app_constants.dart';
import 'package:budget_app/core/database/database_schema.dart';
import 'package:budget_app/core/feature_flags/presentation/bloc/feature_flags_bloc.dart';
import 'package:budget_app/core/feature_flags/services/feature_gate_service.dart';
import 'package:budget_app/core/feature_flags/services/feature_gate_service_impl.dart';
import 'package:budget_app/core/localization/app_localizations.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/theme/domain_colors.dart';

import 'package:budget_app/features/accounts/data/repositories/account_repository_impl.dart';
import 'package:budget_app/features/attachments/data/repositories/attachments_repository_impl.dart';
import 'package:budget_app/features/budget/data/datasources/local_database.dart';
import 'package:budget_app/features/budget/data/repositories/budget_repository_impl.dart';
import 'package:budget_app/features/budget/data/repositories/category_limit_repository_impl.dart';
import 'package:budget_app/features/budget/data/repositories/recurring_repository_impl.dart';
import 'package:budget_app/features/budget_templates/data/repositories/budget_templates_repository_impl.dart';
import 'package:budget_app/features/business_tools/data/repositories/business_repository_impl.dart';
import 'package:budget_app/features/credit_cards/data/repositories/credit_card_repository_impl.dart';
import 'package:budget_app/features/emergency_fund/data/repositories/emergency_fund_repository_impl.dart';
import 'package:budget_app/features/financial_tools/data/repositories/financial_repository_impl.dart';
import 'package:budget_app/features/investments/data/repositories/investment_repository_impl.dart';
import 'package:budget_app/features/loans/data/repositories/loan_repository_impl.dart';
import 'package:budget_app/features/loans/domain/entities/loan.dart';
import 'package:budget_app/features/loans/domain/entities/loan_payment.dart';
import 'package:budget_app/features/loans/domain/repositories/loan_repository.dart';
import 'package:budget_app/features/loans/presentation/bloc/loan_bloc.dart';
import 'package:budget_app/features/loans/presentation/bloc/loan_event.dart';
import 'package:budget_app/features/loans/presentation/bloc/loan_state.dart';
import 'package:budget_app/features/loans/presentation/pages/add_loan_page.dart';
import 'package:budget_app/features/loans/presentation/pages/loan_detail_page.dart';
import 'package:budget_app/features/loans/presentation/pages/loans_page.dart';
import 'package:budget_app/features/net_worth/data/repositories/net_worth_repository_impl.dart';
import 'package:budget_app/features/reminders/data/repositories/reminder_repository_impl.dart';
import 'package:budget_app/features/savings/data/repositories/savings_repository_impl.dart';
import 'package:budget_app/features/settings/presentation/bloc/settings_bloc.dart';
import 'package:budget_app/features/tags/data/repositories/tags_repository_impl.dart';

class _MockStorage extends Mock implements Storage {}

void main() {
  late Database db;
  late LocalDatabase localDatabase;
  late _MockStorage mockStorage;

  setUpAll(() {
    TestWidgetsFlutterBinding.ensureInitialized();
    sqfliteFfiInit();
    databaseFactory = databaseFactoryFfi;
  });

  setUp(() async {
    mockStorage = _MockStorage();
    when(
      () => mockStorage.write(any(), any<dynamic>()),
    ).thenAnswer((_) async {});
    when(() => mockStorage.read(any())).thenReturn(null);
    HydratedBloc.storage = mockStorage;

    db = await databaseFactoryFfi.openDatabase(
      inMemoryDatabasePath,
      options: OpenDatabaseOptions(
        version: AppConstants.databaseVersion,
        onCreate: DatabaseSchema.onCreate,
        onConfigure: (db) async {
          await db.execute('PRAGMA foreign_keys = ON');
        },
      ),
    );
    LocalDatabase.setTestDatabase(db);
    localDatabase = LocalDatabase.instance;
  });

  tearDown(() async {
    LocalDatabase.resetForTesting();
    await db.close();
  });

  test(
    'All 16 feature SQLite repositories execute full read/query paths with zero sqflite exceptions',
    () async {
      final budgetRepository = BudgetRepositoryImpl(localDatabase);
      final recurringRepository = RecurringRepositoryImpl(localDatabase);
      final financialRepository = FinancialRepositoryImpl(localDatabase);
      final emergencyFundRepository = EmergencyFundRepositoryImpl(
        localDatabase,
      );
      final businessRepository = BusinessRepositoryImpl(localDatabase);
      final accountRepository = AccountRepositoryImpl(localDatabase);
      final creditCardRepository = CreditCardRepositoryImpl(localDatabase);
      final investmentRepository = InvestmentRepositoryImpl(localDatabase);
      final loanRepository = LoanRepositoryImpl(localDatabase);
      final categoryLimitRepository = CategoryLimitRepositoryImpl(
        localDatabase,
      );
      final savingsRepository = SavingsRepositoryImpl(localDatabase);
      final reminderRepository = ReminderRepositoryImpl(localDatabase);
      final tagsRepository = TagsRepositoryImpl(localDatabase);
      final attachmentsRepository = AttachmentsRepositoryImpl(localDatabase);
      final budgetTemplatesRepository = BudgetTemplatesRepositoryImpl(
        localDatabase,
      );
      final netWorthRepository = NetWorthRepositoryImpl(localDatabase);

      // Traverse every repository query path
      expect(await budgetRepository.getCategories(), isNotEmpty);
      expect(
        await budgetRepository.getAvailablePeriods(),
        isA<List<dynamic>>(),
      );
      expect(
        await recurringRepository.getAllRecurringTransactions(),
        isA<List<dynamic>>(),
      );
      expect(await recurringRepository.getAllOverrides(), isA<List<dynamic>>());
      expect(
        await financialRepository.getSavedCalculations(),
        isA<List<dynamic>>(),
      );
      expect(await emergencyFundRepository.getExpenses(), isA<List<dynamic>>());
      expect(await businessRepository.getProfiles(), isA<List<dynamic>>());
      expect(await businessRepository.getInvoices(), isA<List<dynamic>>());
      expect(await businessRepository.getClients(), isA<List<dynamic>>());
      expect(
        await businessRepository.getReceivedInvoices(),
        isA<List<dynamic>>(),
      );
      expect(await accountRepository.getAllAccounts(), isA<List<dynamic>>());
      expect(await accountRepository.getLoanAccounts(), isA<List<dynamic>>());
      expect(
        await accountRepository.getSavingsAccounts(),
        isA<List<dynamic>>(),
      );
      expect(
        await accountRepository.getInvestmentPortfolios(),
        isA<List<dynamic>>(),
      );
      expect(
        await creditCardRepository.getAllCreditCards(),
        isA<List<dynamic>>(),
      );
      expect(
        await investmentRepository.getAllInvestments(),
        isA<List<dynamic>>(),
      );
      expect(
        await categoryLimitRepository.getLimitsForBudget('budget_1'),
        isA<List<dynamic>>(),
      );
      expect(await savingsRepository.getAllGoals(), isA<List<dynamic>>());
      expect(await reminderRepository.getAllReminders(), isA<List<dynamic>>());
      expect(await tagsRepository.getAllTags(), isA<List<dynamic>>());
      expect(
        await attachmentsRepository.getAttachmentsForTransaction(
          'tx_1',
          'expense',
        ),
        isA<List<dynamic>>(),
      );
      expect(
        await budgetTemplatesRepository.getAllTemplates(),
        isA<List<dynamic>>(),
      );
      expect(await netWorthRepository.getSnapshots(), isA<List<dynamic>>());

      // Exercise Loans feature end-to-end (LoansPage, AddLoanPage, LoanDetailPage data paths)
      final now = DateTime(2026, 8, 20);
      final sampleLoan = Loan(
        id: 'loan_sample_1',
        borrowerName: 'Horizon Ventures Pty Ltd',
        loanAmount: 18500.0,
        loanDate: now,
        status: LoanStatus.outstanding,
        remainingBalance: 18500.0,
        notes: 'Equipment bridge financing',
        direction: LoanDirection.lent,
        includeInProjections: true,
        createdAt: now,
        updatedAt: now,
      );
      await loanRepository.saveLoan(sampleLoan);
      final loans = await loanRepository.getLoans();
      expect(loans.length, 1);
      expect(loans.first.borrowerName, 'Horizon Ventures Pty Ltd');

      final payment = LoanPayment(
        id: 'payment_sample_1',
        loanId: sampleLoan.id,
        amount: 3500.0,
        paymentDate: now,
        createdAt: now,
      );
      await loanRepository.savePayment(payment);
      final summary = await loanRepository.getLoanSummary();
      expect(summary.totalOutstanding, 15000.0);
      expect(summary.partialCount, 1);
    },
  );

  testWidgets(
    'LoansPage, AddLoanPage, and LoanDetailPage render with real SQLite LoanBloc without sqflite errors',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(1280, 900));

      final featureFlagsBloc = FeatureFlagsBloc();
      final featureGateService = FeatureGateServiceImpl(featureFlagsBloc);
      final loanRepository = LoanRepositoryImpl(localDatabase);
      final now = DateTime(2026, 8, 20);
      final sampleLoan = Loan(
        id: 'loan_ui_1',
        borrowerName: 'Horizon Ventures Pty Ltd',
        loanAmount: 18500.0,
        loanDate: now,
        status: LoanStatus.outstanding,
        remainingBalance: 18500.0,
        notes: 'Equipment bridge financing',
        direction: LoanDirection.lent,
        includeInProjections: true,
        createdAt: now,
        updatedAt: now,
      );

      late LoanBloc loanBloc;
      await tester.runAsync(() async {
        await loanRepository.saveLoan(sampleLoan);
        loanBloc = LoanBloc(loanRepository)..add(const LoadLoans());
        await Future<void>.delayed(const Duration(milliseconds: 50));
      });

      expect(loanBloc.state, isA<LoanLoaded>());

      Widget wrapLoanPage(Widget page) {
        const seedColor = Color(0xFF4F46E5);
        const domainColors = DomainColors(
          incomeColor: Color(0xFF059669),
          expenseColor: Color(0xFFDC2626),
        );
        return MultiRepositoryProvider(
          providers: [
            RepositoryProvider<LoanRepository>.value(value: loanRepository),
            RepositoryProvider<FeatureGateService>.value(
              value: featureGateService,
            ),
          ],
          child: MultiBlocProvider(
            providers: [
              BlocProvider<FeatureFlagsBloc>.value(value: featureFlagsBloc),
              BlocProvider<SettingsBloc>(
                create: (_) =>
                    SettingsBloc()..add(const InitializeSettingsEvent()),
              ),
              BlocProvider<LoanBloc>.value(value: loanBloc),
            ],
            child: MaterialApp(
              localizationsDelegates: const [AppLocalizations.delegate],
              supportedLocales: const [Locale('en')],
              theme: AppTheme.lightTheme(seedColor, domainColors),
              home: page,
            ),
          ),
        );
      }

      // 1. LoansPage
      await tester.pumpWidget(wrapLoanPage(const LoansPage()));
      await tester.pump();
      expect(tester.takeException(), isNull);
      expect(find.textContaining('no such table'), findsNothing);
      expect(find.text('Horizon Ventures Pty Ltd'), findsOneWidget);

      // 2. AddLoanPage
      await tester.pumpWidget(wrapLoanPage(const AddLoanPage()));
      await tester.pump();
      expect(tester.takeException(), isNull);

      // 3. LoanDetailPage
      await tester.runAsync(() async {
        loanBloc.add(LoadLoanPayments(sampleLoan.id));
        await Future<void>.delayed(const Duration(milliseconds: 50));
      });
      await tester.pumpWidget(
        wrapLoanPage(LoanDetailPage(loanId: sampleLoan.id)),
      );
      await tester.pump();
      expect(tester.takeException(), isNull);
      expect(find.text('Loan Details'), findsOneWidget);
      expect(find.text('Horizon Ventures Pty Ltd'), findsOneWidget);

      await tester.binding.setSurfaceSize(null);
    },
  );
}
