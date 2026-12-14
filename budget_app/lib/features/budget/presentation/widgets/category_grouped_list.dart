import 'package:material_ui/material_ui.dart';
import 'package:intl/intl.dart';
import 'package:budget_app/core/utils/currency_formatter.dart';
import 'package:budget_app/features/budget/domain/entities/expense_entry.dart';
import 'package:budget_app/features/budget/domain/entities/income_entry.dart';
import 'package:budget_app/shared/widgets/empty_state_widget.dart';
import 'category_group_entry_tile.dart';
import 'filter_models.dart';

class CategoryGroupedList extends StatefulWidget {
  final List<dynamic> entries;
  final bool isExpense;
  final String currencyCode;
  final Function(dynamic) onEdit;
  final Function(dynamic) onDelete;
  final Function(dynamic)? onConfirm;
  final SortField sortField;
  final SortOrder sortOrder;
  final GroupMode groupMode;
  final Set<String>? disposableBudgetIds;

  const CategoryGroupedList({
    super.key,
    required this.entries,
    required this.isExpense,
    required this.currencyCode,
    required this.onEdit,
    required this.onDelete,
    this.onConfirm,
    this.sortField = SortField.date,
    this.sortOrder = SortOrder.descending,
    this.groupMode = GroupMode.category,
    this.disposableBudgetIds,
  });

  @override
  State<CategoryGroupedList> createState() => _CategoryGroupedListState();
}

class _CategoryGroupedListState extends State<CategoryGroupedList> {
  final Set<String> _collapsedGroups = {};

  String? _getCategoryId(dynamic e) => e is ExpenseEntry
      ? e.categoryId
      : (e is IncomeEntry ? e.categoryId : null);

  String? _getCategoryName(dynamic e) => e is ExpenseEntry
      ? e.categoryName
      : (e is IncomeEntry ? e.categoryName : null);

  String? _getCategoryIcon(dynamic e) => e is ExpenseEntry
      ? e.categoryIcon
      : (e is IncomeEntry ? e.categoryIcon : null);

  double _getAmount(dynamic e) => _amountOf(e);

  DateTime _getDate(dynamic e) => _dateOf(e);

  IconData _categoryIcon(String? iconName) {
    final fallback = widget.isExpense ? Icons.money_off : Icons.attach_money;
    if (iconName == null || iconName.isEmpty) return fallback;
    const iconMap = <String, IconData>{
      'attach_money': Icons.attach_money,
      'card_giftcard': Icons.card_giftcard,
      'restaurant': Icons.restaurant,
      'directions_car': Icons.directions_car,
      'home': Icons.home,
      'shopping_cart': Icons.shopping_cart,
      'flight': Icons.flight,
      'school': Icons.school,
      'medical_services': Icons.medical_services,
      'sports_esports': Icons.sports_esports,
      'checkroom': Icons.checkroom,
      'pets': Icons.pets,
      'fitness_center': Icons.fitness_center,
      'local_pharmacy': Icons.local_pharmacy,
      'electrical_services': Icons.electrical_services,
      'handyman': Icons.handyman,
      'payments': Icons.payments,
      'savings': Icons.savings,
      'work': Icons.work,
      'business': Icons.business,
      'money_off': Icons.money_off,
    };
    return iconMap[iconName] ?? fallback;
  }

  static List<dynamic> sortEntries(
    List<dynamic> entries,
    SortField field,
    SortOrder order,
  ) {
    final sorted = List<dynamic>.from(entries);
    sorted.sort((a, b) {
      int result;
      switch (field) {
        case SortField.amount:
          result = _amountOf(a).compareTo(_amountOf(b));
        case SortField.date:
          result = _dateOf(a).compareTo(_dateOf(b));
        case SortField.name:
          final aDesc = _descriptionOf(a) ?? '';
          final bDesc = _descriptionOf(b) ?? '';
          if (aDesc.isEmpty && bDesc.isEmpty) {
            result = 0;
          } else if (aDesc.isEmpty) {
            result = 1;
          } else if (bDesc.isEmpty) {
            result = -1;
          } else {
            result = aDesc.toLowerCase().compareTo(bDesc.toLowerCase());
          }
      }
      return order == SortOrder.ascending ? result : -result;
    });
    return sorted;
  }

  static double _amountOf(dynamic e) =>
      e is ExpenseEntry ? e.amount : (e is IncomeEntry ? e.amount : 0);

  static DateTime _dateOf(dynamic e) =>
      e is ExpenseEntry ? e.date : (e is IncomeEntry ? e.date : DateTime(0));

  static String? _descriptionOf(dynamic e) => e is ExpenseEntry
      ? e.description
      : (e is IncomeEntry ? e.description : null);

  @override
  Widget build(BuildContext context) {
    if (widget.entries.isEmpty) {
      return EmptyStateWidget(
        message: widget.isExpense
            ? 'No expense entries yet.\nAdd your first expense!'
            : 'No income entries yet.\nAdd your first income!',
        icon: widget.isExpense ? Icons.money_off : Icons.attach_money,
      );
    }

    final sorted = sortEntries(
      widget.entries,
      widget.sortField,
      widget.sortOrder,
    );

    switch (widget.groupMode) {
      case GroupMode.category:
        return _buildCategoryGrouped(sorted);
      case GroupMode.none:
        return _buildFlatList(sorted);
      case GroupMode.dateWeek:
        return _buildDateGrouped(sorted, _groupByWeek);
      case GroupMode.dateMonth:
        return _buildDateGrouped(sorted, _groupByMonth);
    }
  }

  String _groupByWeek(DateTime d) {
    final startOfWeek = d.subtract(Duration(days: d.weekday - 1));
    final endOfWeek = startOfWeek.add(const Duration(days: 6));
    return '${DateFormat('MMM d').format(startOfWeek)} - ${DateFormat('MMM d, yyyy').format(endOfWeek)}';
  }

  String _groupByMonth(DateTime d) => DateFormat('MMMM yyyy').format(d);

  Widget _buildTotalRow(double totalAll, ThemeData theme) {
    final groupColor = widget.isExpense
        ? theme.colorScheme.error
        : theme.colorScheme.primary;
    return Column(
      children: [
        const Divider(height: 24),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Total',
                style: theme.textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.bold,
                ),
              ),
              Text(
                CurrencyFormatter.format(
                  totalAll,
                  currencyCode: widget.currencyCode,
                ),
                style: theme.textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.bold,
                  color: groupColor,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildCategoryGrouped(List<dynamic> sorted) {
    final theme = Theme.of(context);
    final groupColor = widget.isExpense
        ? theme.colorScheme.error
        : theme.colorScheme.primary;

    final Map<String, List<dynamic>> groups = {};
    for (final entry in sorted) {
      final catId = _getCategoryId(entry) ?? '__uncategorized__';
      groups.putIfAbsent(catId, () => []).add(entry);
    }

    final sortedGroupKeys = groups.keys.toList()
      ..sort((a, b) {
        final aTotal = groups[a]!.fold<double>(0, (s, e) => s + _getAmount(e));
        final bTotal = groups[b]!.fold<double>(0, (s, e) => s + _getAmount(e));
        return bTotal.compareTo(aTotal);
      });

    final totalAll = sorted.fold<double>(0, (sum, e) => sum + _getAmount(e));

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ...sortedGroupKeys.map((catId) {
          final groupEntries = groups[catId]!;
          final firstEntry = groupEntries.first;
          final catName = _getCategoryName(firstEntry) ?? 'Uncategorized';
          final catIcon = _getCategoryIcon(firstEntry);
          final groupTotal = groupEntries.fold<double>(
            0,
            (sum, e) => sum + _getAmount(e),
          );
          final isCollapsed = _collapsedGroups.contains(catId);

          return _buildGroupSection(
            groupKey: catId,
            label: catName,
            icon: _categoryIcon(catIcon),
            groupTotal: groupTotal,
            groupColor: groupColor,
            isCollapsed: isCollapsed,
            groupEntries: groupEntries,
            theme: theme,
          );
        }),
        _buildTotalRow(totalAll, theme),
      ],
    );
  }

  Widget _buildFlatList(List<dynamic> sorted) {
    final theme = Theme.of(context);
    final totalAll = sorted.fold<double>(0, (sum, e) => sum + _getAmount(e));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ...sorted.map(_buildEntryItem),
        _buildTotalRow(totalAll, theme),
      ],
    );
  }

  Widget _buildDateGrouped(
    List<dynamic> sorted,
    String Function(DateTime) keyFn,
  ) {
    final theme = Theme.of(context);
    final groupColor = widget.isExpense
        ? theme.colorScheme.error
        : theme.colorScheme.primary;

    final Map<String, List<dynamic>> groups = {};
    for (final entry in sorted) {
      final key = keyFn(_getDate(entry));
      groups.putIfAbsent(key, () => []).add(entry);
    }

    final totalAll = sorted.fold<double>(0, (sum, e) => sum + _getAmount(e));
    final iconData = widget.groupMode == GroupMode.dateWeek
        ? Icons.view_week
        : Icons.calendar_month;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ...groups.keys.map((key) {
          final groupEntries = groups[key]!;
          final groupTotal = groupEntries.fold<double>(
            0,
            (sum, e) => sum + _getAmount(e),
          );
          return _buildGroupSection(
            groupKey: key,
            label: key,
            icon: iconData,
            groupTotal: groupTotal,
            groupColor: groupColor,
            isCollapsed: _collapsedGroups.contains(key),
            groupEntries: groupEntries,
            theme: theme,
          );
        }),
        _buildTotalRow(totalAll, theme),
      ],
    );
  }

  Widget _buildGroupSection({
    required String groupKey,
    required String label,
    required IconData icon,
    required double groupTotal,
    required Color groupColor,
    required bool isCollapsed,
    required List<dynamic> groupEntries,
    required ThemeData theme,
  }) {
    return Column(
      children: [
        InkWell(
          onTap: () {
            setState(() {
              if (isCollapsed) {
                _collapsedGroups.remove(groupKey);
              } else {
                _collapsedGroups.add(groupKey);
              }
            });
          },
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: groupColor.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Icon(icon, size: 18, color: groupColor),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    label,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w600,
                    ),
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                Text(
                  CurrencyFormatter.format(
                    groupTotal,
                    currencyCode: widget.currencyCode,
                  ),
                  style: theme.textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.bold,
                    color: groupColor,
                  ),
                ),
                const SizedBox(width: 4),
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
            children: groupEntries.map(_buildEntryItem).toList(),
          ),
          secondChild: const SizedBox.shrink(),
        ),
      ],
    );
  }

  Widget _buildEntryItem(dynamic entry) {
    return CategoryGroupEntryTile(
      entry: entry,
      currencyCode: widget.currencyCode,
      disposableBudgetIds: widget.disposableBudgetIds,
      onEdit: widget.onEdit,
      onDelete: widget.onDelete,
      onConfirm: widget.onConfirm,
    );
  }
}
