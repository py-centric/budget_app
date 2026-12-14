import 'package:material_ui/material_ui.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/core/utils/currency_formatter.dart';
import 'package:budget_app/features/budget/domain/entities/income_entry.dart';
import 'package:budget_app/features/budget/domain/entities/expense_entry.dart';
import 'package:budget_app/features/budget/domain/entities/account_filter.dart';
import 'package:budget_app/features/budget/domain/usecases/calculate_summary.dart';

BudgetSummary mergeRangeSummaries(Map<String, BudgetSummary> loadedSummaries) {
  if (loadedSummaries.isEmpty) {
    return const BudgetSummary(
      totalIncome: 0,
      totalExpenses: 0,
      balance: 0,
      totalPotentialIncome: 0,
      totalPotentialExpenses: 0,
      incomeEntries: [],
      expenseEntries: [],
    );
  }
  if (loadedSummaries.length == 1) {
    return loadedSummaries.values.first;
  }
  final allIncome = <IncomeEntry>[];
  final allExpenses = <ExpenseEntry>[];
  double totalIncome = 0;
  double totalExpenses = 0;
  double totalPotentialIncome = 0;
  double totalPotentialExpenses = 0;
  int missedCount = 0;
  for (final summary in loadedSummaries.values) {
    allIncome.addAll(summary.incomeEntries);
    allExpenses.addAll(summary.expenseEntries);
    totalIncome += summary.totalIncome;
    totalExpenses += summary.totalExpenses;
    totalPotentialIncome += summary.totalPotentialIncome;
    totalPotentialExpenses += summary.totalPotentialExpenses;
    missedCount += summary.missedPotentialCount;
  }
  return BudgetSummary(
    totalIncome: totalIncome,
    totalExpenses: totalExpenses,
    balance: totalIncome - totalExpenses,
    totalPotentialIncome: totalPotentialIncome,
    totalPotentialExpenses: totalPotentialExpenses,
    incomeEntries: allIncome,
    expenseEntries: allExpenses,
    missedPotentialCount: missedCount,
  );
}

BudgetSummary filterMergedSummary(
  BudgetSummary merged,
  Set<String> selectedBudgetIds,
  AccountFilter accountFilter,
) {
  var filteredIncome = merged.incomeEntries;
  var filteredExpenses = merged.expenseEntries;

  if (selectedBudgetIds.isNotEmpty) {
    filteredIncome = filteredIncome
        .where((e) => selectedBudgetIds.contains(e.budgetId))
        .toList();
    filteredExpenses = filteredExpenses
        .where((e) => selectedBudgetIds.contains(e.budgetId))
        .toList();
  }

  if (accountFilter.isActive) {
    filteredIncome = filteredIncome
        .where((e) => accountFilter.matches(e.accountId))
        .toList();
    filteredExpenses = filteredExpenses
        .where((e) => accountFilter.matches(e.accountId))
        .toList();
  }

  double calcTotalIncome = 0;
  double calcTotalExpenses = 0;
  double calcTotalPotentialIncome = 0;
  double calcTotalPotentialExpenses = 0;

  for (final e in filteredIncome) {
    if (!e.isPotential) calcTotalIncome += e.amount;
    calcTotalPotentialIncome += e.amount;
  }
  for (final e in filteredExpenses) {
    if (!e.isPotential) calcTotalExpenses += e.amount;
    calcTotalPotentialExpenses += e.amount;
  }

  return BudgetSummary(
    totalIncome: calcTotalIncome,
    totalExpenses: calcTotalExpenses,
    balance: calcTotalIncome - calcTotalExpenses,
    totalPotentialIncome: calcTotalPotentialIncome,
    totalPotentialExpenses: calcTotalPotentialExpenses,
    incomeEntries: filteredIncome,
    expenseEntries: filteredExpenses,
    missedPotentialCount: merged.missedPotentialCount,
  );
}

class CategoryGroupData {
  final String name;
  final List<dynamic> entries = [];
  double total = 0;

  CategoryGroupData({required this.name});
}

class CategoryGroupResult {
  final List<MapEntry<String, CategoryGroupData>> entries;

  CategoryGroupResult({required this.entries});

  bool get isNotEmpty => entries.isNotEmpty;
  bool get isEmpty => entries.isEmpty;
}

CategoryGroupResult groupBreakdownEntries<T>(
  List<T> entries,
  String Function(T) getCategoryId,
  String Function(T) getCategoryName,
) {
  final map = <String, CategoryGroupData>{};

  for (final entry in entries) {
    final catId = getCategoryId(entry);
    final catName = getCategoryName(entry);

    map.putIfAbsent(catId, () => CategoryGroupData(name: catName));
    map[catId]!.entries.add(entry);

    double amount = 0;
    if (entry is ExpenseEntry) {
      amount = entry.amount;
    } else if (entry is IncomeEntry) {
      amount = entry.amount;
    }
    map[catId]!.total += amount;
  }

  final sortedEntries = map.entries.toList()
    ..sort((a, b) => b.value.total.compareTo(a.value.total));

  return CategoryGroupResult(entries: sortedEntries);
}

class CategoryBreakdownGroupCard extends StatelessWidget {
  final String categoryId;
  final String categoryName;
  final List<dynamic> entries;
  final double total;
  final double grandTotal;
  final String currencyCode;
  final bool isExpense;
  final bool isCollapsed;
  final VoidCallback onToggleCollapse;

  const CategoryBreakdownGroupCard({
    super.key,
    required this.categoryId,
    required this.categoryName,
    required this.entries,
    required this.total,
    required this.grandTotal,
    required this.currencyCode,
    required this.isExpense,
    required this.isCollapsed,
    required this.onToggleCollapse,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final groupColor = isExpense
        ? theme.colorScheme.error
        : theme.colorScheme.primary;
    final percentage = grandTotal > 0 ? (total / grandTotal * 100).round() : 0;

    return Card(
      margin: const EdgeInsets.only(bottom: AppSpacing.sm),
      child: Column(
        children: [
          InkWell(
            onTap: onToggleCollapse,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(AppSpacing.sm),
                    decoration: BoxDecoration(
                      color: groupColor.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(AppRadius.sm),
                    ),
                    child: Icon(
                      isExpense ? Icons.money_off : Icons.attach_money,
                      size: 18,
                      color: groupColor,
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm + AppSpacing.xs),
                  Expanded(
                    child: Text(
                      categoryName,
                      style: theme.textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  Text(
                    '${CurrencyFormatter.format(total, currencyCode: currencyCode)}  $percentage%',
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.bold,
                      color: groupColor,
                    ),
                  ),
                  const SizedBox(width: AppSpacing.xs),
                  AnimatedRotation(
                    turns: isCollapsed ? 0.5 : 0.0,
                    duration: const Duration(milliseconds: 200),
                    child: Icon(
                      Icons.expand_more,
                      size: 20,
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
          ),
          AnimatedCrossFade(
            duration: const Duration(milliseconds: 200),
            crossFadeState: isCollapsed
                ? CrossFadeState.showSecond
                : CrossFadeState.showFirst,
            firstChild: Column(
              children: [
                const Divider(height: 1),
                ...entries.map((entry) {
                  return _buildBreakdownEntry(entry, theme, currencyCode);
                }),
              ],
            ),
            secondChild: const SizedBox.shrink(),
          ),
        ],
      ),
    );
  }

  Widget _buildBreakdownEntry(
    dynamic entry,
    ThemeData theme,
    String currencyCode,
  ) {
    String date;
    String amount;
    String? description;

    if (entry is ExpenseEntry) {
      date = entry.date.toLocal().toString().split(' ')[0];
      amount = CurrencyFormatter.format(
        entry.amount,
        currencyCode: currencyCode,
      );
      description = entry.description;
    } else if (entry is IncomeEntry) {
      date = entry.date.toLocal().toString().split(' ')[0];
      amount = CurrencyFormatter.format(
        entry.amount,
        currencyCode: currencyCode,
      );
      description = entry.description;
    } else {
      return const SizedBox.shrink();
    }

    return ListTile(
      dense: true,
      title: Text(
        '$amount${description != null ? ' - $description' : ''}',
        style: theme.textTheme.bodyMedium,
      ),
      trailing: Text(
        date,
        style: theme.textTheme.bodySmall?.copyWith(
          color: theme.colorScheme.onSurfaceVariant,
        ),
      ),
    );
  }
}

class CategoryBreakdownTotalRow extends StatelessWidget {
  final String label;
  final double total;
  final String currencyCode;
  final Color color;

  const CategoryBreakdownTotalRow({
    super.key,
    required this.label,
    required this.total,
    required this.currencyCode,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.md,
        vertical: AppSpacing.sm,
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: Theme.of(
              context,
            ).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.bold),
          ),
          Text(
            CurrencyFormatter.format(total, currencyCode: currencyCode),
            style: Theme.of(context).textTheme.titleSmall?.copyWith(
              fontWeight: FontWeight.bold,
              color: color,
            ),
          ),
        ],
      ),
    );
  }
}
