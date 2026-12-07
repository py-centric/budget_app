import '../../features/budget/domain/entities/budget_period.dart';
import '../../features/budget/domain/repositories/budget_repository.dart';
import '../../features/budget/domain/usecases/calculate_summary.dart';
import '../../features/export/data/services/export_service_impl.dart';
import '../../features/export/domain/entities/export_configuration.dart';
import '../../features/export/domain/entities/export_period.dart';
import '../../features/export/domain/services/export_service.dart';

(DateTime, DateTime) _resolveExportRange(ExportConfiguration config) {
  final now = DateTime.now();
  switch (config.period) {
    case ExportPeriod.currentMonth:
      final start = DateTime(now.year, now.month, 1);
      final end = DateTime(now.year, now.month + 1, 0, 23, 59, 59);
      return (start, end);
    case ExportPeriod.customRange:
      final start = config.startDate ?? DateTime(now.year, now.month, 1);
      final end = config.endDate ?? now;
      return (start, end);
    case ExportPeriod.allTime:
      return (DateTime(2000, 1, 1), DateTime(2100, 12, 31));
  }
}

/// Builds an [ExportService] backed by the local [BudgetRepository] and [CalculateSummary].
ExportService buildAppExportService({
  required BudgetRepository budgetRepository,
  required CalculateSummary calculateSummary,
}) {
  return ExportServiceImpl(
    fetchTransactions: (ExportConfiguration config) async {
      final range = _resolveExportRange(config);
      final categories = await budgetRepository.getCategories();
      final categoryNames = {for (final c in categories) c.id: c.name};

      final incomes = await budgetRepository.getIncomeForDateRange(
        range.$1,
        range.$2,
      );
      final expenses = await budgetRepository.getExpensesForDateRange(
        range.$1,
        range.$2,
      );

      final rows = <Map<String, dynamic>>[];
      for (final income in incomes) {
        rows.add({
          'date': income.date,
          'description': income.description ?? 'Income',
          'category': categoryNames[income.categoryId] ?? income.categoryId,
          'amount': income.amount,
          'type': 'income',
        });
      }
      for (final expense in expenses) {
        rows.add({
          'date': expense.date,
          'description': expense.description ?? 'Expense',
          'category': categoryNames[expense.categoryId] ?? expense.categoryId,
          'amount': expense.amount,
          'type': 'expense',
        });
      }
      rows.sort((a, b) {
        final dateA = a['date'] as DateTime;
        final dateB = b['date'] as DateTime;
        return dateB.compareTo(dateA);
      });
      return rows;
    },
    fetchSummary: (ExportConfiguration config) async {
      final range = _resolveExportRange(config);
      final period = BudgetPeriod.fromDate(range.$1);
      final summary = await calculateSummary(period: period);
      return {
        'totalIncome': summary.totalIncome,
        'totalExpenses': summary.totalExpenses,
        'balance': summary.balance,
        'netBalance': summary.balance,
      };
    },
  );
}
