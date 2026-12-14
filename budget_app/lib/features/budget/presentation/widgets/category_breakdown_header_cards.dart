import 'package:material_ui/material_ui.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/core/utils/currency_formatter.dart';
import 'package:budget_app/features/budget/domain/usecases/calculate_summary.dart';

class CategoryBreakdownDurationBar extends StatelessWidget {
  final List<int> durations;
  final List<String> durationLabels;
  final int selectedDuration;
  final String rangeLabel;
  final VoidCallback onPreviousRange;
  final VoidCallback onNextRange;
  final ValueChanged<int> onSelectDuration;

  const CategoryBreakdownDurationBar({
    super.key,
    required this.durations,
    required this.durationLabels,
    required this.selectedDuration,
    required this.rangeLabel,
    required this.onPreviousRange,
    required this.onNextRange,
    required this.onSelectDuration,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.xs,
          vertical: AppSpacing.sm,
        ),
        child: Column(
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                IconButton(
                  icon: const Icon(Icons.chevron_left),
                  tooltip: 'Previous period range',
                  onPressed: onPreviousRange,
                ),
                Expanded(
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: List.generate(durations.length, (index) {
                        return Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.xs / 2,
                          ),
                          child: ChoiceChip(
                            label: Text(durationLabels[index]),
                            selected: selectedDuration == durations[index],
                            onSelected: (selected) {
                              if (selected) {
                                onSelectDuration(durations[index]);
                              }
                            },
                          ),
                        );
                      }),
                    ),
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.chevron_right),
                  tooltip: 'Next period range',
                  onPressed: onNextRange,
                ),
              ],
            ),
            Text(
              rangeLabel,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class CategoryBreakdownBudgetChips extends StatelessWidget {
  final List<String> availableIds;
  final Set<String> selectedBudgetIds;
  final String Function(String) budgetName;
  final Color Function(String) budgetColor;
  final void Function(String id, bool isSelected) onToggleBudget;

  const CategoryBreakdownBudgetChips({
    super.key,
    required this.availableIds,
    required this.selectedBudgetIds,
    required this.budgetName,
    required this.budgetColor,
    required this.onToggleBudget,
  });

  @override
  Widget build(BuildContext context) {
    if (availableIds.isEmpty) return const SizedBox.shrink();

    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: availableIds.map((id) {
          final selected = selectedBudgetIds.contains(id);
          final name = budgetName(id);
          final color = budgetColor(id);
          return Padding(
            padding: const EdgeInsets.only(right: AppSpacing.sm),
            child: FilterChip(
              avatar: CircleAvatar(backgroundColor: color, radius: 6),
              label: Text(name),
              selected: selected,
              onSelected: (isSelected) => onToggleBudget(id, isSelected),
              selectedColor: color.withValues(alpha: 0.15),
              checkmarkColor: color,
            ),
          );
        }).toList(),
      ),
    );
  }
}

class CategoryBreakdownComparisonCard extends StatelessWidget {
  final BudgetSummary summary;
  final Set<String> selectedBudgetIds;
  final int selectedDuration;
  final String rangeLabel;
  final String currencyCode;
  final String Function(String) budgetName;

  const CategoryBreakdownComparisonCard({
    super.key,
    required this.summary,
    required this.selectedBudgetIds,
    required this.selectedDuration,
    required this.rangeLabel,
    required this.currencyCode,
    required this.budgetName,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final budgets = <String, _BudgetTotals>{};

    for (final entry in summary.incomeEntries) {
      if (!selectedBudgetIds.contains(entry.budgetId)) continue;
      budgets.putIfAbsent(entry.budgetId, _BudgetTotals.new);
      if (!entry.isPotential) {
        budgets[entry.budgetId]!.actualIncome += entry.amount;
      }
      budgets[entry.budgetId]!.totalIncome += entry.amount;
    }
    for (final entry in summary.expenseEntries) {
      if (!selectedBudgetIds.contains(entry.budgetId)) continue;
      budgets.putIfAbsent(entry.budgetId, _BudgetTotals.new);
      if (!entry.isPotential) {
        budgets[entry.budgetId]!.actualExpenses += entry.amount;
      }
      budgets[entry.budgetId]!.totalExpenses += entry.amount;
    }

    final budgetIds = budgets.keys.toList();
    if (budgetIds.length < 2) return const SizedBox.shrink();

    final title = selectedDuration == 1
        ? 'Budget Comparison: $rangeLabel'
        : 'Combined ($rangeLabel)';

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: AppSpacing.sm + AppSpacing.xs),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: DataTable(
                columnSpacing: 24,
                columns: [
                  const DataColumn(label: Text('')),
                  ...budgetIds.map(
                    (id) => DataColumn(
                      label: Text(
                        budgetName(id),
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                    ),
                  ),
                ],
                rows: [
                  DataRow(
                    cells: [
                      const DataCell(Text('Income')),
                      ...budgetIds.map(
                        (id) => DataCell(
                          Text(
                            CurrencyFormatter.format(
                              budgets[id]!.actualIncome,
                              currencyCode: currencyCode,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                  DataRow(
                    cells: [
                      const DataCell(Text('Expenses')),
                      ...budgetIds.map(
                        (id) => DataCell(
                          Text(
                            CurrencyFormatter.format(
                              budgets[id]!.actualExpenses,
                              currencyCode: currencyCode,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                  DataRow(
                    cells: [
                      const DataCell(
                        Text(
                          'Net',
                          style: TextStyle(fontWeight: FontWeight.bold),
                        ),
                      ),
                      ...budgetIds.map((id) {
                        final amt =
                            budgets[id]!.actualIncome -
                            budgets[id]!.actualExpenses;
                        return DataCell(
                          Text(
                            CurrencyFormatter.format(
                              amt,
                              currencyCode: currencyCode,
                            ),
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              color: amt >= 0
                                  ? theme.colorScheme.primary
                                  : theme.colorScheme.error,
                            ),
                          ),
                        );
                      }),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              'Categories below show combined totals across all selected budgets.',
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class CategoryBreakdownNetSummaryCard extends StatelessWidget {
  final double net;
  final double totalIncome;
  final double totalExpenses;
  final String currencyCode;

  const CategoryBreakdownNetSummaryCard({
    super.key,
    required this.net,
    required this.totalIncome,
    required this.totalExpenses,
    required this.currencyCode,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final netColor = net >= 0
        ? theme.colorScheme.primary
        : theme.colorScheme.error;

    return Card(
      color: netColor.withValues(alpha: 0.1),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          children: [
            Text(
              'Net: ${CurrencyFormatter.format(net, currencyCode: currencyCode)}',
              style: theme.textTheme.headlineSmall?.copyWith(
                fontWeight: FontWeight.bold,
                color: netColor,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                _buildNetLabel(
                  context,
                  'Income',
                  totalIncome,
                  currencyCode,
                  theme.colorScheme.primary,
                ),
                _buildNetLabel(
                  context,
                  'Expense',
                  totalExpenses,
                  currencyCode,
                  theme.colorScheme.error,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildNetLabel(
    BuildContext context,
    String label,
    double amount,
    String currencyCode,
    Color color,
  ) {
    return Column(
      children: [
        Text(
          label,
          style: Theme.of(context).textTheme.bodySmall?.copyWith(
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
        ),
        Text(
          CurrencyFormatter.format(amount, currencyCode: currencyCode),
          style: Theme.of(context).textTheme.titleSmall?.copyWith(
            fontWeight: FontWeight.bold,
            color: color,
          ),
        ),
      ],
    );
  }
}

class _BudgetTotals {
  double actualIncome = 0;
  double actualExpenses = 0;
  double totalIncome = 0;
  double totalExpenses = 0;
}
