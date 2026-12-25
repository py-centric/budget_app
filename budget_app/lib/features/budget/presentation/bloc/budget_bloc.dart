import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:uuid/uuid.dart';

import '../../domain/entities/income_entry.dart';
import '../../domain/entities/expense_entry.dart';
import 'package:budget_app/features/tax_estimation/domain/usecases/auto_tax_engine.dart';
import '../../domain/entities/budget_period.dart';
import '../../domain/entities/budget.dart';
import '../../domain/entities/category.dart';
import '../../domain/repositories/budget_repository.dart';
import '../../domain/usecases/add_income.dart';
import '../../domain/usecases/add_expense.dart';
import '../../domain/usecases/calculate_summary.dart';
import '../../domain/usecases/delete_entry.dart' as usecase;
import '../../domain/usecases/update_entry.dart';
import '../../domain/usecases/duplicate_budget.dart';
import '../../domain/usecases/save_recurring_transaction.dart';
import '../../domain/usecases/confirm_potential_transaction.dart';
import 'budget_event.dart';
import 'budget_state.dart';

part 'budget_bloc_disposable.dart';

/// Business-logic controller for the budget feature.
/// Dispatches use cases for income/expense CRUD, summary calculations,
/// budget duplication, and currency conversion. Emits state changes to the UI
/// while maintaining non-destructive caches so orthogonal state slices
/// (summary, categories, disposable budgets) do not clobber each other.
class BudgetBloc extends Bloc<BudgetEvent, BudgetState> {
  final BudgetRepository repository;
  final AddIncome addIncomeUseCase;
  final AddExpense addExpenseUseCase;
  final CalculateSummary calculateSummaryUseCase;
  final usecase.DeleteEntry deleteEntryUseCase;
  final UpdateEntry updateEntryUseCase;
  final SaveRecurringTransaction saveRecurringTransactionUseCase;
  final DuplicateBudget duplicateBudgetUseCase;
  final ConfirmPotentialTransaction confirmPotentialTransactionUseCase;
  final Uuid _uuid = const Uuid();

  BudgetSummary? _cachedSummary;
  List<Category> _cachedCategories = const [];
  List<Budget> _cachedActiveDisposableBudgets = const [];
  List<Budget> _cachedDisposableHistory = const [];
  Map<String, double> _cachedBudgetExpenseTotals = const {};
  Set<String> _cachedEndedBudgetIds = const {};

  BudgetSummary? get cachedSummary => _cachedSummary;
  List<Category> get cachedCategories => _cachedCategories;
  List<Budget> get cachedActiveDisposableBudgets =>
      _cachedActiveDisposableBudgets;
  List<Budget> get cachedDisposableHistory => _cachedDisposableHistory;
  Map<String, double> get cachedBudgetExpenseTotals =>
      _cachedBudgetExpenseTotals;
  Set<String> get cachedEndedBudgetIds => _cachedEndedBudgetIds;

  BudgetBloc({
    required this.repository,
    required this.addIncomeUseCase,
    required this.addExpenseUseCase,
    required this.calculateSummaryUseCase,
    required this.deleteEntryUseCase,
    required this.updateEntryUseCase,
    required this.saveRecurringTransactionUseCase,
    required this.duplicateBudgetUseCase,
    required this.confirmPotentialTransactionUseCase,
  }) : super(const BudgetInitial()) {
    on<AddIncomeEvent>(_onAddIncome);
    on<AddExpenseEvent>(_onAddExpense);
    on<LoadSummaryEvent>(_onLoadSummary);
    on<LoadCategoriesEvent>(_onLoadCategories);
    on<DeleteEntryEvent>(_onDeleteEntry);
    on<UpdateIncomeEvent>(_onUpdateIncome);
    on<UpdateExpenseEvent>(_onUpdateExpense);
    on<SaveRecurringTransactionEvent>(_onSaveRecurringTransaction);
    on<DuplicateBudgetEvent>(_onDuplicateBudget);
    on<ConfirmPotentialTransactionEvent>(_onConfirmPotentialTransaction);
    on<DeleteBudgetEvent>(_onDeleteBudget);
    on<ClearAllBudgetsEvent>(_onClearAllBudgets);
    on<FactoryResetEvent>(_onFactoryReset);
    on<ConvertBudgetEvent>(_onConvertBudget);
    on<UpdateExchangeRateEvent>(_onUpdateExchangeRate);
    on<CreateDisposableBudgetEvent>(_onCreateDisposableBudget);
    on<UpdateDisposableBudgetEvent>(_onUpdateDisposableBudget);
    on<DisposeBudgetEvent>(_onDisposeBudget);
    on<PersistBudgetEvent>(_onPersistBudget);
    on<LoadDisposableHistoryEvent>(_onLoadDisposableHistory);
    on<LinkIncomeToBudgetEvent>(_onLinkIncomeToBudget);
    on<UnlinkIncomeFromBudgetEvent>(_onUnlinkIncomeFromBudget);
    on<LoadIncomeListEvent>(_onLoadIncomeList);
  }

  Future<void> _onConfirmPotentialTransaction(
    ConfirmPotentialTransactionEvent event,
    Emitter<BudgetState> emit,
  ) async {
    try {
      await confirmPotentialTransactionUseCase(
        incomeId: event.incomeId,
        expenseId: event.expenseId,
      );
      emit(const OperationSuccess(message: 'Transaction confirmed'));
    } catch (e) {
      emit(BudgetError(e.toString()));
    }
  }

  Future<void> _onDuplicateBudget(
    DuplicateBudgetEvent event,
    Emitter<BudgetState> emit,
  ) async {
    try {
      emit(const BudgetLoading());
      await duplicateBudgetUseCase(
        sourceBudget: event.sourceBudget,
        targetPeriod: event.targetPeriod,
        newName: event.newName,
        includeTransactions: event.includeTransactions,
      );
      add(LoadSummaryEvent(period: event.targetPeriod));
    } catch (e) {
      emit(BudgetError(e.toString()));
    }
  }

  Future<void> _onSaveRecurringTransaction(
    SaveRecurringTransactionEvent event,
    Emitter<BudgetState> emit,
  ) async {
    try {
      await saveRecurringTransactionUseCase(event.recurring);
      add(
        LoadSummaryEvent(
          period: BudgetPeriod.fromDate(event.recurring.startDate),
        ),
      );
    } catch (e) {
      emit(BudgetError(e.toString()));
    }
  }

  String _resolveTaxCategoryId(String fallbackCategoryId) {
    for (final cat in _cachedCategories) {
      if (cat.type == CategoryType.expense &&
          cat.name.toLowerCase().contains('tax')) {
        return cat.id;
      }
    }
    for (final cat in _cachedCategories) {
      if (cat.type == CategoryType.expense) return cat.id;
    }
    return fallbackCategoryId;
  }

  Future<void> _clearLinkedExpenses(String parentId) async {
    for (final linkedId in AutoTaxEngine.linkedExpenseIdsFor(parentId)) {
      try {
        await deleteEntryUseCase(linkedId, usecase.EntryType.expense);
      } catch (_) {}
    }
  }

  Future<void> _onAddIncome(
    AddIncomeEvent event,
    Emitter<BudgetState> emit,
  ) async {
    try {
      final incomeId = event.id.isEmpty ? _uuid.v4() : event.id;
      final income = IncomeEntry(
        id: incomeId,
        budgetId: event.budgetId,
        amount: event.amount,
        categoryId: event.categoryId,
        description: event.description,
        date: event.date,
        accountId: event.accountId,
        isPotential: event.isPotential,
      );
      await addIncomeUseCase(income);
      final taxSettings = event.autoTaxSettings;
      if (taxSettings != null) {
        await _clearLinkedExpenses(incomeId);
        final linked = AutoTaxEngine.buildLinkedIncomeTaxExpenses(
          income: income,
          settings: taxSettings,
          isVatApplicable: event.isVatApplicable,
          taxCategoryId: _resolveTaxCategoryId(event.categoryId),
        );
        for (final exp in linked) {
          await addExpenseUseCase(exp);
        }
      }
      emit(const OperationSuccess(message: 'Income added'));
      add(
        LoadSummaryEvent(
          period: BudgetPeriod.fromDate(event.date),
          budgetId: event.budgetId,
        ),
      );
    } catch (e) {
      emit(BudgetError(e.toString()));
    }
  }

  Future<void> _onAddExpense(
    AddExpenseEvent event,
    Emitter<BudgetState> emit,
  ) async {
    try {
      final expenseId = event.id.isEmpty ? _uuid.v4() : event.id;
      final baseDesc = (event.description ?? '').trim();
      final finalDesc = event.isInputVatClaimable &&
              !baseDesc.contains(AutoTaxEngine.inputVatMarker)
          ? '${baseDesc.isEmpty ? 'Expense' : baseDesc} ${AutoTaxEngine.inputVatMarker}'
          : (event.description);
      final expense = ExpenseEntry(
        id: expenseId,
        budgetId: event.budgetId,
        amount: event.amount,
        categoryId: event.category,
        description: finalDesc,
        date: event.date,
        accountId: event.accountId,
        isPotential: event.isPotential,
      );
      await addExpenseUseCase(expense);
      final taxSettings = event.autoTaxSettings;
      if (taxSettings != null && event.isSalaryPayment) {
        await _clearLinkedExpenses(expenseId);
        final calc = AutoTaxEngine.buildLinkedSalaryPayeExpenses(
          salaryExpense: expense,
          settings: taxSettings,
          preTaxPensionCents: (event.preTaxPension * 100).round(),
          taxCategoryId: _resolveTaxCategoryId(event.category),
        );
        for (final exp in calc.linkedExpenses) {
          await addExpenseUseCase(exp);
        }
      }
      emit(const OperationSuccess(message: 'Expense added'));
      add(
        LoadSummaryEvent(
          period: BudgetPeriod.fromDate(event.date),
          budgetId: event.budgetId,
        ),
      );
    } catch (e) {
      emit(BudgetError(e.toString()));
    }
  }

  Future<void> _onLoadSummary(
    LoadSummaryEvent event,
    Emitter<BudgetState> emit,
  ) async {
    emit(const BudgetLoading());
    try {
      final summary = await calculateSummaryUseCase(
        period: event.period,
        budgetId: event.budgetId,
      );
      _cachedSummary = summary;
      emit(SummaryLoaded(summary));
    } catch (e) {
      emit(BudgetError(e.toString()));
    }
  }

  Future<void> _onLoadCategories(
    LoadCategoriesEvent event,
    Emitter<BudgetState> emit,
  ) async {
    try {
      final categories = await repository.getCategories();
      _cachedCategories = categories;
      emit(CategoriesLoaded(categories));
    } catch (e) {
      emit(BudgetError(e.toString()));
    }
  }

  Future<void> _onDeleteEntry(
    DeleteEntryEvent event,
    Emitter<BudgetState> emit,
  ) async {
    try {
      await deleteEntryUseCase(
        event.id,
        event.type == EntryType.income
            ? usecase.EntryType.income
            : usecase.EntryType.expense,
      );
      await _clearLinkedExpenses(event.id);
      emit(const OperationSuccess(message: 'Entry deleted'));
    } catch (e) {
      emit(BudgetError(e.toString()));
    }
  }

  Future<void> _onUpdateIncome(
    UpdateIncomeEvent event,
    Emitter<BudgetState> emit,
  ) async {
    try {
      await updateEntryUseCase(income: event.income);
      if (event.autoTaxSettings != null) {
        await _clearLinkedExpenses(event.income.id);
        final linked = AutoTaxEngine.buildLinkedIncomeTaxExpenses(
          income: event.income,
          settings: event.autoTaxSettings!,
          isVatApplicable: event.isVatApplicable,
          taxCategoryId: _resolveTaxCategoryId(
            event.income.categoryId ?? 'other',
          ),
        );
        for (final exp in linked) {
          await addExpenseUseCase(exp);
        }
      }
      emit(const OperationSuccess(message: 'Income updated'));
      add(
        LoadSummaryEvent(
          period: BudgetPeriod.fromDate(event.income.date),
          budgetId: event.income.budgetId,
        ),
      );
    } catch (e) {
      emit(BudgetError(e.toString()));
    }
  }

  Future<void> _onUpdateExpense(
    UpdateExpenseEvent event,
    Emitter<BudgetState> emit,
  ) async {
    try {
      await updateEntryUseCase(expense: event.expense);
      if (event.autoTaxSettings != null) {
        await _clearLinkedExpenses(event.expense.id);
        if (event.isSalaryPayment) {
          final calc = AutoTaxEngine.buildLinkedSalaryPayeExpenses(
            salaryExpense: event.expense,
            settings: event.autoTaxSettings!,
            preTaxPensionCents: (event.preTaxPension * 100).round(),
            taxCategoryId: _resolveTaxCategoryId(event.expense.categoryId),
          );
          for (final exp in calc.linkedExpenses) {
            await addExpenseUseCase(exp);
          }
        }
      }
      emit(const OperationSuccess(message: 'Expense updated'));
      add(
        LoadSummaryEvent(
          period: BudgetPeriod.fromDate(event.expense.date),
          budgetId: event.expense.budgetId,
        ),
      );
    } catch (e) {
      emit(BudgetError(e.toString()));
    }
  }

  Future<void> _onDeleteBudget(
    DeleteBudgetEvent event,
    Emitter<BudgetState> emit,
  ) async {
    try {
      await repository.deleteBudget(event.budgetId);
      _cachedActiveDisposableBudgets = _cachedActiveDisposableBudgets
          .where((b) => b.id != event.budgetId)
          .toList();
      _cachedDisposableHistory = _cachedDisposableHistory
          .where((b) => b.id != event.budgetId)
          .toList();
      emit(const OperationSuccess(message: 'Budget deleted'));
    } catch (e) {
      emit(BudgetError(e.toString()));
    }
  }

  Future<void> _onClearAllBudgets(
    ClearAllBudgetsEvent event,
    Emitter<BudgetState> emit,
  ) async {
    try {
      await repository.clearAllBudgets();
      _cachedSummary = null;
      _cachedActiveDisposableBudgets = const [];
      _cachedDisposableHistory = const [];
      emit(const OperationSuccess(message: 'All budgets cleared'));
    } catch (e) {
      emit(BudgetError(e.toString()));
    }
  }

  Future<void> _onFactoryReset(
    FactoryResetEvent event,
    Emitter<BudgetState> emit,
  ) async {
    try {
      await repository.factoryReset();
      _cachedSummary = null;
      _cachedCategories = const [];
      _cachedActiveDisposableBudgets = const [];
      _cachedDisposableHistory = const [];
      emit(const OperationSuccess(message: 'Factory reset complete'));
    } catch (e) {
      emit(BudgetError(e.toString()));
    }
  }
}
