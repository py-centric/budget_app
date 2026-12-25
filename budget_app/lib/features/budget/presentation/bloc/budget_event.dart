import 'package:equatable/equatable.dart';
import 'package:budget_app/features/settings/domain/entities/user_settings.dart'
    as app_settings;
import '../../domain/entities/budget_period.dart';
import '../../domain/entities/income_entry.dart';
import '../../domain/entities/expense_entry.dart';
import '../../domain/entities/recurring_transaction.dart';

import '../../domain/entities/budget.dart';

abstract class BudgetEvent extends Equatable {
  const BudgetEvent();

  @override
  List<Object?> get props => [];
}

class DuplicateBudgetEvent extends BudgetEvent {
  final Budget sourceBudget;
  final BudgetPeriod targetPeriod;
  final String newName;
  final bool includeTransactions;

  const DuplicateBudgetEvent({
    required this.sourceBudget,
    required this.targetPeriod,
    required this.newName,
    this.includeTransactions = false,
  });

  @override
  List<Object?> get props => [
    sourceBudget,
    targetPeriod,
    newName,
    includeTransactions,
  ];
}

class AddIncomeEvent extends BudgetEvent {
  final String id;
  final String budgetId;
  final double amount;
  final String categoryId;
  final String? description;
  final DateTime date;
  final String? accountId;
  final bool isPotential;
  final bool isVatApplicable;
  final app_settings.AutoTaxSettings? autoTaxSettings;

  const AddIncomeEvent({
    required this.id,
    required this.budgetId,
    required this.amount,
    required this.categoryId,
    this.description,
    required this.date,
    this.accountId,
    this.isPotential = false,
    this.isVatApplicable = false,
    this.autoTaxSettings,
  });

  @override
  List<Object?> get props => [
    id,
    budgetId,
    amount,
    categoryId,
    description,
    date,
    accountId,
    isPotential,
    isVatApplicable,
    autoTaxSettings,
  ];
}

class AddExpenseEvent extends BudgetEvent {
  final String id;
  final String budgetId;
  final double amount;
  final String category;
  final String? description;
  final DateTime date;
  final String? accountId;
  final bool isPotential;
  final bool isSalaryPayment;
  final double preTaxPension;
  final bool isInputVatClaimable;
  final app_settings.AutoTaxSettings? autoTaxSettings;

  const AddExpenseEvent({
    required this.id,
    required this.budgetId,
    required this.amount,
    required this.category,
    this.description,
    required this.date,
    this.accountId,
    this.isPotential = false,
    this.isSalaryPayment = false,
    this.preTaxPension = 0,
    this.isInputVatClaimable = false,
    this.autoTaxSettings,
  });

  @override
  List<Object?> get props => [
    id,
    budgetId,
    amount,
    category,
    description,
    date,
    accountId,
    isPotential,
    isSalaryPayment,
    preTaxPension,
    isInputVatClaimable,
    autoTaxSettings,
  ];
}

class LoadSummaryEvent extends BudgetEvent {
  final BudgetPeriod? period;
  final String? budgetId;

  const LoadSummaryEvent({this.period, this.budgetId});

  @override
  List<Object?> get props => [period, budgetId];
}

class LoadCategoriesEvent extends BudgetEvent {
  const LoadCategoriesEvent();
}

class DeleteEntryEvent extends BudgetEvent {
  final String id;
  final EntryType type;

  const DeleteEntryEvent(this.id, this.type);

  @override
  List<Object?> get props => [id, type];
}

enum EntryType { income, expense }

class UpdateIncomeEvent extends BudgetEvent {
  final IncomeEntry income;
  final bool isVatApplicable;
  final app_settings.AutoTaxSettings? autoTaxSettings;

  const UpdateIncomeEvent(
    this.income, {
    this.isVatApplicable = false,
    this.autoTaxSettings,
  });

  @override
  List<Object?> get props => [income, isVatApplicable, autoTaxSettings];
}

class UpdateExpenseEvent extends BudgetEvent {
  final ExpenseEntry expense;
  final bool isSalaryPayment;
  final double preTaxPension;
  final app_settings.AutoTaxSettings? autoTaxSettings;

  const UpdateExpenseEvent(
    this.expense, {
    this.isSalaryPayment = false,
    this.preTaxPension = 0,
    this.autoTaxSettings,
  });

  @override
  List<Object?> get props => [
    expense,
    isSalaryPayment,
    preTaxPension,
    autoTaxSettings,
  ];
}

class SaveRecurringTransactionEvent extends BudgetEvent {
  final RecurringTransaction recurring;

  const SaveRecurringTransactionEvent(this.recurring);

  @override
  List<Object?> get props => [recurring];
}

class ConfirmPotentialTransactionEvent extends BudgetEvent {
  final String? incomeId;
  final String? expenseId;

  const ConfirmPotentialTransactionEvent({this.incomeId, this.expenseId});

  @override
  List<Object?> get props => [incomeId, expenseId];
}

class DeleteBudgetEvent extends BudgetEvent {
  final String budgetId;

  const DeleteBudgetEvent(this.budgetId);

  @override
  List<Object?> get props => [budgetId];
}

class ClearAllBudgetsEvent extends BudgetEvent {
  const ClearAllBudgetsEvent();
}

class FactoryResetEvent extends BudgetEvent {
  const FactoryResetEvent();
}

class ConvertBudgetEvent extends BudgetEvent {
  final String budgetId;
  final String targetCurrencyCode;
  final double exchangeRate;

  const ConvertBudgetEvent({
    required this.budgetId,
    required this.targetCurrencyCode,
    required this.exchangeRate,
  });

  @override
  List<Object?> get props => [budgetId, targetCurrencyCode, exchangeRate];
}

class UpdateExchangeRateEvent extends BudgetEvent {
  final String budgetId;
  final double exchangeRate;

  const UpdateExchangeRateEvent({
    required this.budgetId,
    required this.exchangeRate,
  });

  @override
  List<Object?> get props => [budgetId, exchangeRate];
}

class CreateDisposableBudgetEvent extends BudgetEvent {
  final String name;
  final double targetIncome;
  final String sourceDescription;
  final int periodMonth;
  final int periodYear;
  final String? linkedIncomeId;

  const CreateDisposableBudgetEvent({
    required this.name,
    required this.targetIncome,
    required this.sourceDescription,
    required this.periodMonth,
    required this.periodYear,
    this.linkedIncomeId,
  });

  @override
  List<Object?> get props => [
    name,
    targetIncome,
    sourceDescription,
    periodMonth,
    periodYear,
    linkedIncomeId,
  ];
}

class UpdateDisposableBudgetEvent extends BudgetEvent {
  final String budgetId;
  final double? targetIncome;
  final String? sourceDescription;

  const UpdateDisposableBudgetEvent({
    required this.budgetId,
    this.targetIncome,
    this.sourceDescription,
  });

  @override
  List<Object?> get props => [budgetId, targetIncome, sourceDescription];
}

class DisposeBudgetEvent extends BudgetEvent {
  final String budgetId;

  const DisposeBudgetEvent(this.budgetId);

  @override
  List<Object?> get props => [budgetId];
}

class PersistBudgetEvent extends BudgetEvent {
  final String budgetId;

  const PersistBudgetEvent(this.budgetId);

  @override
  List<Object?> get props => [budgetId];
}

class LoadDisposableHistoryEvent extends BudgetEvent {
  const LoadDisposableHistoryEvent();
}

class LinkIncomeToBudgetEvent extends BudgetEvent {
  final String budgetId;
  final String incomeTransactionId;

  const LinkIncomeToBudgetEvent({
    required this.budgetId,
    required this.incomeTransactionId,
  });

  @override
  List<Object?> get props => [budgetId, incomeTransactionId];
}

class UnlinkIncomeFromBudgetEvent extends BudgetEvent {
  final String budgetId;

  const UnlinkIncomeFromBudgetEvent(this.budgetId);

  @override
  List<Object?> get props => [budgetId];
}

class LoadIncomeListEvent extends BudgetEvent {
  const LoadIncomeListEvent();
}
