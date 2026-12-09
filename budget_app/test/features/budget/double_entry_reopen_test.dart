import 'package:flutter_test/flutter_test.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'package:budget_app/core/database/database_schema.dart';
import 'package:budget_app/core/database/daos/budget_dao.dart';
import 'package:budget_app/features/budget/domain/entities/budget_period.dart';
import 'package:budget_app/features/budget/domain/entities/expense_entry.dart';
import 'package:budget_app/features/budget/domain/entities/income_entry.dart';
import 'package:budget_app/features/budget/domain/entities/recurring_transaction.dart';
import 'package:budget_app/features/budget/domain/entities/recurring_override.dart';
import 'package:budget_app/features/budget/domain/entities/budget.dart';
import 'package:budget_app/features/budget/domain/entities/category.dart';
import 'package:budget_app/features/budget/domain/repositories/budget_repository.dart';
import 'package:budget_app/features/budget/domain/repositories/recurring_repository.dart';
import 'package:budget_app/features/budget/domain/usecases/calculate_summary.dart';

class _StubBudgetRepository implements BudgetRepository {
  final List<IncomeEntry> incomes;
  final List<ExpenseEntry> expenses;

  _StubBudgetRepository({this.incomes = const [], this.expenses = const []});

  @override
  Future<List<IncomeEntry>> getIncomeForBudget(String budgetId) async =>
      List<IncomeEntry>.from(incomes);

  @override
  Future<List<ExpenseEntry>> getExpensesForBudget(String budgetId) async =>
      List<ExpenseEntry>.from(expenses);

  @override
  Future<List<IncomeEntry>> getIncomeForPeriod(BudgetPeriod period) async =>
      List<IncomeEntry>.from(incomes);

  @override
  Future<List<ExpenseEntry>> getExpensesForPeriod(BudgetPeriod period) async =>
      List<ExpenseEntry>.from(expenses);

  @override
  Future<List<IncomeEntry>> getAllIncome() async =>
      List<IncomeEntry>.from(incomes);

  @override
  Future<List<ExpenseEntry>> getAllExpenses() async =>
      List<ExpenseEntry>.from(expenses);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _StubRecurringRepository implements RecurringRepository {
  final List<RecurringTransaction> templates;

  _StubRecurringRepository(this.templates);

  @override
  Future<List<RecurringTransaction>> getAllRecurringTransactions() async =>
      templates;

  @override
  Future<List<RecurringOverride>> getAllOverrides() async => const [];

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  sqfliteFfiInit();

  test('reopening / re-seeding categories and default budget is idempotent', () async {
    final db = await databaseFactoryFfi.openDatabase(
      inMemoryDatabasePath,
      options: OpenDatabaseOptions(
        version: 30,
        onCreate: DatabaseSchema.onCreate,
      ),
    );
    try {
      // Simulate reopen / re-seed call without throwing UNIQUE constraint failed
      await DatabaseSchema.seedInitialData(db);

      final budgetDao = BudgetDao(() async => db);
      final defaultBudget = {
        'id': 'default_2026_12',
        'name': 'Main Budget',
        'period_month': 12,
        'period_year': 2026,
        'is_active': 1,
        'type': 'standard',
      };
      await budgetDao.insertBudget(defaultBudget);
      // Second insert on reopen must not throw or duplicate
      await budgetDao.insertBudget(defaultBudget);

      final budgets = await budgetDao.getBudgetsForPeriod(2026, 12);
      expect(budgets.length, 1);
    } finally {
      await db.close();
    }
  });

  test('CalculateSummary deduplicates persisted recurring entries on reopen', () async {
    final date = DateTime(2026, 12, 1);
    final persistedExpense = ExpenseEntry(
      id: 'persisted-rent-1',
      budgetId: 'default_2026_12',
      amount: 8500.0,
      categoryId: 'housing',
      description: 'Monthly Rent',
      date: date,
      isPotential: false,
    );
    final recurringTemplate = RecurringTransaction(
      id: 'rec-rent',
      budgetId: 'default_2026_12',
      type: 'EXPENSE',
      amount: 8500.0,
      categoryId: 'housing',
      description: 'Monthly Rent',
      interval: 1,
      unit: RecurrenceUnit.months,
      startDate: date,
    );

    final useCase = CalculateSummary(
      _StubBudgetRepository(expenses: [persistedExpense]),
      recurringRepository: _StubRecurringRepository([recurringTemplate]),
    );

    final summary = await useCase(
      period: const BudgetPeriod(year: 2026, month: 12),
      budgetId: 'default_2026_12',
    );

    // Must NOT double-enter Monthly Rent
    expect(summary.expenseEntries.length, 1);
    expect(summary.totalExpenses, 8500.0);
    expect(summary.totalPotentialExpenses, 8500.0);
  });
}
