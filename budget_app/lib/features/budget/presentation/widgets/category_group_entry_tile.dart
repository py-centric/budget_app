import 'package:material_ui/material_ui.dart';
import 'package:budget_app/core/utils/currency_formatter.dart';
import 'package:budget_app/features/budget/domain/entities/expense_entry.dart';
import 'package:budget_app/features/budget/domain/entities/income_entry.dart';
import 'slidable_transaction_item.dart';

class CategoryGroupEntryTile extends StatelessWidget {
  final dynamic entry;
  final String currencyCode;
  final Set<String>? disposableBudgetIds;
  final Function(dynamic) onEdit;
  final Function(dynamic) onDelete;
  final Function(dynamic)? onConfirm;

  const CategoryGroupEntryTile({
    super.key,
    required this.entry,
    required this.currencyCode,
    this.disposableBudgetIds,
    required this.onEdit,
    required this.onDelete,
    this.onConfirm,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    if (entry is ExpenseEntry) {
      return _buildExpenseItem(entry as ExpenseEntry, theme);
    }
    if (entry is IncomeEntry) {
      return _buildIncomeItem(entry as IncomeEntry, theme);
    }
    return const SizedBox.shrink();
  }

  Widget _buildExpenseItem(ExpenseEntry item, ThemeData theme) {
    final isDisposable = disposableBudgetIds?.contains(item.budgetId) ?? false;
    return SlidableTransactionItem(
      key: ValueKey(item.id),
      isIncome: false,
      onTap: () => onEdit(item),
      onEdit: () => onEdit(item),
      onDelete: () => onDelete(item),
      onConfirm: item.isPotential ? () => onConfirm?.call(item) : null,
      child: Opacity(
        opacity: item.isPotential ? 0.7 : 1.0,
        child: Card(
          shape: item.isPotential
              ? RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                  side: BorderSide(
                    color: theme.colorScheme.error.withValues(alpha: 0.3),
                    width: 1,
                    style: BorderStyle.solid,
                  ),
                )
              : null,
          child: ListTile(
            leading: CircleAvatar(
              backgroundColor: item.isPotential
                  ? theme.colorScheme.surfaceContainerHighest
                  : theme.colorScheme.errorContainer,
              child: Icon(
                item.isPotential ? Icons.help_outline : Icons.arrow_upward,
                color: item.isPotential
                    ? theme.colorScheme.outline
                    : theme.colorScheme.onErrorContainer,
              ),
            ),
            title: Row(
              children: [
                Text(
                  CurrencyFormatter.format(
                    item.amount,
                    currencyCode: currencyCode,
                  ),
                ),
                if (item.isPotential)
                  Padding(
                    padding: const EdgeInsets.only(left: 8.0),
                    child: Text(
                      '(Potential)',
                      style: TextStyle(
                        fontSize: 12,
                        color: theme.colorScheme.onSurfaceVariant,
                        fontStyle: FontStyle.italic,
                      ),
                    ),
                  ),
                if (isDisposable)
                  Padding(
                    padding: const EdgeInsets.only(left: 6),
                    child: Icon(
                      Icons.all_inbox,
                      size: 14,
                      color: theme.colorScheme.secondary,
                    ),
                  ),
              ],
            ),
            subtitle: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text(
                      'Category: ${item.categoryName ?? item.categoryId}',
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                    if (item.accountName != null) ...[
                      const SizedBox(width: 8),
                      _AccountBadge(
                        accountName: item.accountName!,
                        theme: theme,
                      ),
                    ],
                  ],
                ),
                if (item.description != null) Text(item.description!),
              ],
            ),
            trailing: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (item.isPotential)
                  IconButton(
                    icon: const Icon(Icons.check_circle_outline),
                    color: theme.colorScheme.primary,
                    tooltip: 'Mark as Paid',
                    onPressed: () => onConfirm?.call(item),
                  ),
                Text(
                  item.date.toLocal().toString().split(' ')[0],
                  style: theme.textTheme.bodySmall,
                ),
              ],
            ),
            isThreeLine: item.description != null || item.accountName != null,
          ),
        ),
      ),
    );
  }

  Widget _buildIncomeItem(IncomeEntry item, ThemeData theme) {
    final isDisposable = disposableBudgetIds?.contains(item.budgetId) ?? false;
    return SlidableTransactionItem(
      key: ValueKey(item.id),
      onTap: () => onEdit(item),
      onEdit: () => onEdit(item),
      onDelete: () => onDelete(item),
      onConfirm: item.isPotential ? () => onConfirm?.call(item) : null,
      child: Opacity(
        opacity: item.isPotential ? 0.7 : 1.0,
        child: Card(
          shape: item.isPotential
              ? RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                  side: BorderSide(
                    color: theme.colorScheme.primary.withValues(alpha: 0.3),
                    width: 1,
                    style: BorderStyle.solid,
                  ),
                )
              : null,
          child: ListTile(
            leading: CircleAvatar(
              backgroundColor: item.isPotential
                  ? theme.colorScheme.surfaceContainerHighest
                  : theme.colorScheme.primaryContainer,
              child: Icon(
                item.isPotential ? Icons.help_outline : Icons.arrow_downward,
                color: item.isPotential
                    ? theme.colorScheme.outline
                    : theme.colorScheme.onPrimaryContainer,
              ),
            ),
            title: Row(
              children: [
                Text(
                  CurrencyFormatter.format(
                    item.amount,
                    currencyCode: currencyCode,
                  ),
                ),
                if (item.isPotential)
                  Padding(
                    padding: const EdgeInsets.only(left: 8.0),
                    child: Text(
                      '(Potential)',
                      style: TextStyle(
                        fontSize: 12,
                        color: theme.colorScheme.onSurfaceVariant,
                        fontStyle: FontStyle.italic,
                      ),
                    ),
                  ),
                if (isDisposable)
                  Padding(
                    padding: const EdgeInsets.only(left: 6),
                    child: Icon(
                      Icons.all_inbox,
                      size: 14,
                      color: theme.colorScheme.secondary,
                    ),
                  ),
              ],
            ),
            subtitle: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    if (item.categoryName != null)
                      Text(
                        'Category: ${item.categoryName}',
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                    if (item.accountName != null) ...[
                      if (item.categoryName != null) const SizedBox(width: 8),
                      _AccountBadge(
                        accountName: item.accountName!,
                        theme: theme,
                      ),
                    ],
                  ],
                ),
                if (item.description != null) Text(item.description!),
              ],
            ),
            trailing: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (item.isPotential)
                  IconButton(
                    icon: const Icon(Icons.check_circle_outline),
                    color: theme.colorScheme.primary,
                    tooltip: 'Mark as Received',
                    onPressed: () => onConfirm?.call(item),
                  ),
                Text(
                  item.date.toLocal().toString().split(' ')[0],
                  style: theme.textTheme.bodySmall,
                ),
              ],
            ),
            isThreeLine: item.description != null || item.accountName != null,
          ),
        ),
      ),
    );
  }
}

class _AccountBadge extends StatelessWidget {
  final String accountName;
  final ThemeData theme;

  const _AccountBadge({required this.accountName, required this.theme});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(
        color: theme.colorScheme.surfaceContainerHighest,
        borderRadius: BorderRadius.circular(6),
        border: Border.all(
          color: theme.colorScheme.outline.withValues(alpha: 0.2),
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            Icons.account_balance,
            size: 12,
            color: theme.colorScheme.onSurfaceVariant,
          ),
          const SizedBox(width: 4),
          Text(
            accountName,
            style: TextStyle(
              fontSize: 11,
              color: theme.colorScheme.onSurfaceVariant,
              fontWeight: FontWeight.w500,
            ),
          ),
        ],
      ),
    );
  }
}
