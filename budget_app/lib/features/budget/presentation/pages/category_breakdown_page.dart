import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:intl/intl.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/features/settings/presentation/bloc/settings_bloc.dart';
import 'package:budget_app/features/budget/domain/entities/income_entry.dart';
import 'package:budget_app/features/budget/domain/entities/expense_entry.dart';
import 'package:budget_app/features/budget/domain/entities/budget_period.dart';
import 'package:budget_app/features/budget/presentation/bloc/navigation_bloc.dart';
import 'package:budget_app/features/budget/presentation/bloc/budget_bloc.dart';
import 'package:budget_app/features/budget/presentation/bloc/budget_state.dart';
import 'package:budget_app/features/accounts/domain/entities/account.dart';
import 'package:budget_app/features/accounts/presentation/bloc/account_bloc.dart';
import 'package:budget_app/features/accounts/presentation/bloc/account_state.dart';
import 'package:budget_app/features/budget/presentation/widgets/account_filter_sheet.dart';
import 'package:budget_app/features/budget/presentation/widgets/filter_models.dart';
import 'package:budget_app/features/budget/presentation/widgets/category_breakdown_header_cards.dart';
import 'package:budget_app/features/budget/presentation/widgets/category_breakdown_group_card.dart';
import 'package:budget_app/features/budget/domain/usecases/calculate_summary.dart';
import 'package:budget_app/shared/widgets/adaptive_workspace_shell.dart';
import 'package:budget_app/shared/widgets/branding_footer.dart';

class CategoryBreakdownPage extends StatefulWidget {
  const CategoryBreakdownPage({super.key});

  @override
  State<CategoryBreakdownPage> createState() => _CategoryBreakdownPageState();
}

class _CategoryBreakdownPageState extends State<CategoryBreakdownPage> {
  final Set<String> _collapsedIncomeCategories = {};
  final Set<String> _collapsedExpenseCategories = {};
  int _selectedDuration = 1;
  BudgetPeriod _rangeEndPeriod = BudgetPeriod.current();
  Set<String> _selectedBudgetIds = {};
  AccountFilter _accountFilter = const AccountFilter();
  final Map<String, BudgetSummary> _loadedSummaries = {};
  bool _isLoadingRange = false;
  String? _rangeError;
  int _loadGeneration = 0;

  static const List<int> _durations = [1, 3, 6, 12];
  static const List<String> _durationLabels = ['1M', '3M', '6M', '1Y'];
  static const List<Color> _budgetColors = [
    Colors.blue,
    Colors.teal,
    Colors.orange,
    Colors.purple,
    Colors.red,
    Colors.green,
    Colors.indigo,
    Colors.pink,
    Colors.cyan,
    Colors.brown,
  ];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _loadData());
  }

  void _loadData() {
    final navState = context.read<NavigationBloc>().state;
    setState(() {
      _rangeEndPeriod = navState.currentPeriod;
      _selectedDuration = 1;
      _selectedBudgetIds = {};
      _rangeError = null;
    });
    _startRangeLoad();
  }

  BudgetPeriod _offsetPeriod(BudgetPeriod base, int deltaMonths) {
    int m = base.month + deltaMonths;
    int y = base.year;
    while (m < 1) {
      m += 12;
      y -= 1;
    }
    while (m > 12) {
      m -= 12;
      y += 1;
    }
    return BudgetPeriod(year: y, month: m);
  }

  void _shiftRange(int deltaMonths) {
    setState(() {
      _rangeEndPeriod = _offsetPeriod(_rangeEndPeriod, deltaMonths);
      _collapsedIncomeCategories.clear();
      _collapsedExpenseCategories.clear();
    });
    _startRangeLoad();
  }

  void _previousRange() => _shiftRange(-_selectedDuration);

  void _nextRange() => _shiftRange(_selectedDuration);

  void _loadDataForPeriod(BudgetPeriod period) {
    setState(() {
      _rangeEndPeriod = period;
      _collapsedIncomeCategories.clear();
      _collapsedExpenseCategories.clear();
    });
    _startRangeLoad();
  }

  List<BudgetPeriod> _buildRangePeriods() => [
    for (int i = 0; i < _selectedDuration; i++)
      _offsetPeriod(_rangeEndPeriod, -i),
  ];

  Future<void> _startRangeLoad() async {
    final generation = ++_loadGeneration;
    final periods = _buildRangePeriods();
    setState(() {
      _isLoadingRange = true;
      _rangeError = null;
      _loadedSummaries.clear();
    });

    final bloc = context.read<BudgetBloc>();
    try {
      final results = <String, BudgetSummary>{};
      for (final period in periods) {
        final summary = await bloc.calculateSummaryUseCase(period: period);
        if (!mounted || generation != _loadGeneration) return;
        results['${period.year}-${period.month}'] = summary;
      }
      if (!mounted || generation != _loadGeneration) return;
      _loadedSummaries
        ..clear()
        ..addAll(results);
      final available = _getAvailableBudgetIds();
      _selectedBudgetIds.retainWhere(available.contains);
      if (_selectedBudgetIds.isEmpty) _selectedBudgetIds.addAll(available);
      setState(() => _isLoadingRange = false);
    } catch (e) {
      if (!mounted || generation != _loadGeneration) return;
      final currentState = bloc.state;
      if (currentState is SummaryLoaded) {
        _loadedSummaries['${_rangeEndPeriod.year}-${_rangeEndPeriod.month}'] =
            currentState.summary;
        final available = _getAvailableBudgetIds();
        if (_selectedBudgetIds.isEmpty) _selectedBudgetIds.addAll(available);
        setState(() => _isLoadingRange = false);
      } else {
        setState(() {
          _isLoadingRange = false;
          _rangeError = e.toString();
        });
      }
    }
  }

  BudgetSummary _getMergedSummary() => mergeRangeSummaries(_loadedSummaries);

  BudgetSummary _getFilteredSummary() => filterMergedSummary(
    _getMergedSummary(),
    _selectedBudgetIds,
    _accountFilter,
  );

  Set<String> _getAvailableBudgetIds() {
    final merged = _getMergedSummary();
    return {
      ...merged.incomeEntries.map((e) => e.budgetId),
      ...merged.expenseEntries.map((e) => e.budgetId),
    };
  }

  Color _budgetColor(String budgetId) =>
      _budgetColors[budgetId.hashCode.abs() % _budgetColors.length];

  String _budgetName(String budgetId) {
    final navState = context.read<NavigationBloc>().state;
    for (final b in navState.availableBudgetsForPeriod) {
      if (b.id == budgetId) return b.name;
    }
    if (budgetId.startsWith('default_')) return 'Main Budget';
    return budgetId.length > 12 ? budgetId.substring(0, 12) : budgetId;
  }

  String _rangeLabel() {
    final lastDate = DateTime(_rangeEndPeriod.year, _rangeEndPeriod.month);
    if (_selectedDuration == 1) return DateFormat('MMMM yyyy').format(lastDate);
    final firstPeriod = _offsetPeriod(
      _rangeEndPeriod,
      -(_selectedDuration - 1),
    );
    final firstDate = DateTime(firstPeriod.year, firstPeriod.month);
    final firstFmt = firstPeriod.year == _rangeEndPeriod.year
        ? 'MMMM'
        : 'MMMM yyyy';
    return '${DateFormat(firstFmt).format(firstDate)} - ${DateFormat('MMMM yyyy').format(lastDate)}';
  }

  void _showAccountFilterSheet() {
    List<Account> accounts = [];
    try {
      final accountState = context.read<AccountBloc>().state;
      if (accountState is AccountLoaded) accounts = accountState.accounts;
    } catch (_) {}

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (context) => AccountFilterSheet(
        accounts: accounts,
        initialFilter: _accountFilter,
        onApply: (filter) => setState(() => _accountFilter = filter),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return AdaptiveWorkspaceShell(
      selectedIndex: 1,
      appBar: AppBar(
        title: const Text('Category Breakdown'),
        actions: [
          IconButton(
            icon: Icon(
              Icons.account_balance,
              color: _accountFilter.isActive
                  ? Theme.of(context).colorScheme.primary
                  : null,
            ),
            tooltip: 'Filter by Account',
            onPressed: _showAccountFilterSheet,
          ),
        ],
      ),
      body: BlocListener<NavigationBloc, NavigationState>(
        listenWhen: (previous, current) =>
            previous.currentPeriod != current.currentPeriod,
        listener: (context, state) {
          if (state.currentPeriod != _rangeEndPeriod) {
            _loadDataForPeriod(state.currentPeriod);
          }
        },
        child: _buildBody(context),
      ),
    );
  }

  Widget _buildBody(BuildContext context) {
    if (_isLoadingRange && _loadedSummaries.isEmpty) {
      return const Center(child: CircularProgressIndicator.adaptive());
    }
    if (_rangeError != null && _loadedSummaries.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.error_outline,
              size: 64,
              color: Theme.of(context).colorScheme.error,
            ),
            const SizedBox(height: AppSpacing.md),
            Text('Error: $_rangeError'),
            const SizedBox(height: AppSpacing.md),
            ElevatedButton(onPressed: _loadData, child: const Text('Retry')),
          ],
        ),
      );
    }
    if (_loadedSummaries.isEmpty) {
      return const Center(child: Text('No data available'));
    }

    final summary = _getFilteredSummary();
    final currencyCode = context
        .watch<SettingsBloc>()
        .state
        .settings
        .currencyCode;
    final totalIncome = summary.totalIncome;
    final totalExpenses = summary.totalExpenses;
    final net = totalIncome - totalExpenses;

    final incomeByCategory = groupBreakdownEntries<IncomeEntry>(
      summary.incomeEntries,
      (e) => e.categoryId ?? '__uncategorized__',
      (e) => e.categoryName ?? 'Uncategorized',
    );
    final expenseByCategory = groupBreakdownEntries<ExpenseEntry>(
      summary.expenseEntries,
      (e) => e.categoryId,
      (e) => e.categoryName ?? 'Uncategorized',
    );
    final availableIds = _getAvailableBudgetIds().toList()..sort();

    return SingleChildScrollView(
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          CategoryBreakdownDurationBar(
            durations: _durations,
            durationLabels: _durationLabels,
            selectedDuration: _selectedDuration,
            rangeLabel: _rangeLabel(),
            onPreviousRange: _previousRange,
            onNextRange: _nextRange,
            onSelectDuration: (duration) {
              setState(() => _selectedDuration = duration);
              _startRangeLoad();
            },
          ),
          const SizedBox(height: AppSpacing.sm),
          if (availableIds.length > 1) ...[
            CategoryBreakdownBudgetChips(
              availableIds: availableIds,
              selectedBudgetIds: _selectedBudgetIds,
              budgetName: _budgetName,
              budgetColor: _budgetColor,
              onToggleBudget: (id, isSelected) => setState(() {
                isSelected
                    ? _selectedBudgetIds.add(id)
                    : _selectedBudgetIds.remove(id);
                if (_selectedBudgetIds.isEmpty) {
                  _selectedBudgetIds.addAll(_getAvailableBudgetIds());
                }
              }),
            ),
            const SizedBox(height: AppSpacing.sm),
          ],
          if (_isLoadingRange) ...[
            const LinearProgressIndicator(),
            const SizedBox(height: AppSpacing.sm),
          ],
          const SizedBox(height: AppSpacing.md),
          if (_selectedBudgetIds.length >= 2)
            CategoryBreakdownComparisonCard(
              summary: summary,
              selectedBudgetIds: _selectedBudgetIds,
              selectedDuration: _selectedDuration,
              rangeLabel: _rangeLabel(),
              currencyCode: currencyCode,
              budgetName: _budgetName,
            )
          else
            CategoryBreakdownNetSummaryCard(
              net: net,
              totalIncome: totalIncome,
              totalExpenses: totalExpenses,
              currencyCode: currencyCode,
            ),
          const SizedBox(height: AppSpacing.lg),
          if (incomeByCategory.isNotEmpty) ...[
            ..._buildCategorySection(
              context: context,
              header: 'INCOME BY CATEGORY',
              totalLabel: 'Total Income',
              groups: incomeByCategory,
              grandTotal: totalIncome,
              currencyCode: currencyCode,
              isExpense: false,
              collapsedSet: _collapsedIncomeCategories,
              totalColor: Theme.of(context).colorScheme.primary,
            ),
            const SizedBox(height: AppSpacing.lg),
          ],
          if (expenseByCategory.isNotEmpty)
            ..._buildCategorySection(
              context: context,
              header: 'EXPENSES BY CATEGORY',
              totalLabel: 'Total Expenses',
              groups: expenseByCategory,
              grandTotal: totalExpenses,
              currencyCode: currencyCode,
              isExpense: true,
              collapsedSet: _collapsedExpenseCategories,
              totalColor: Theme.of(context).colorScheme.error,
            ),
          if (incomeByCategory.isEmpty && expenseByCategory.isEmpty)
            Padding(
              padding: const EdgeInsets.all(AppSpacing.xl),
              child: Center(
                child: Text(
                  _selectedBudgetIds.length < availableIds.length
                      ? 'No entries match the selected budgets.'
                      : 'No entries found for this period.',
                  style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
              ),
            ),
          const BrandingFooter(),
        ],
      ),
    );
  }

  List<Widget> _buildCategorySection({
    required BuildContext context,
    required String header,
    required String totalLabel,
    required CategoryGroupResult groups,
    required double grandTotal,
    required String currencyCode,
    required bool isExpense,
    required Set<String> collapsedSet,
    required Color totalColor,
  }) => [
    Text(
      header,
      style: Theme.of(context).textTheme.titleSmall?.copyWith(
        fontWeight: FontWeight.bold,
        color: Theme.of(context).colorScheme.onSurfaceVariant,
      ),
    ),
    const SizedBox(height: AppSpacing.sm),
    for (final e in groups.entries)
      CategoryBreakdownGroupCard(
        categoryId: e.key,
        categoryName: e.value.name,
        entries: e.value.entries,
        total: e.value.total,
        grandTotal: grandTotal,
        currencyCode: currencyCode,
        isExpense: isExpense,
        isCollapsed: collapsedSet.contains(e.key),
        onToggleCollapse: () => setState(() {
          if (!collapsedSet.remove(e.key)) collapsedSet.add(e.key);
        }),
      ),
    CategoryBreakdownTotalRow(
      label: totalLabel,
      total: grandTotal,
      currencyCode: currencyCode,
      color: totalColor,
    ),
  ];
}
