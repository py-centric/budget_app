import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/core/theme/domain_colors.dart';
import 'package:budget_app/core/theme/expressive_shapes.dart';
import 'package:budget_app/shared/widgets/adaptive_workspace_shell.dart';
import 'package:budget_app/features/settings/domain/entities/user_settings.dart'
    as app_settings;
import 'package:budget_app/features/settings/presentation/bloc/settings_bloc.dart';
import 'package:budget_app/features/tax_estimation/domain/usecases/auto_tax_engine.dart';
import 'package:budget_app/features/tax_estimation/presentation/widgets/sars_tax_summary_card.dart';
import 'package:budget_app/shared/widgets/branding_footer.dart';

import '../bloc/budget_bloc.dart';
import '../bloc/budget_event.dart';
import '../bloc/budget_state.dart';
import '../bloc/navigation_bloc.dart';
import '../bloc/projection_bloc.dart';
import '../bloc/projection_event.dart';
import '../widgets/budget_selector.dart';
import '../widgets/delete_confirmation_dialog.dart';
import '../widgets/expense_list.dart';
import '../widgets/filter_bar.dart';
import '../widgets/home_page_app_bar_actions.dart';
import '../widgets/home_page_dialogs.dart';
import '../widgets/home_projection_overview.dart';
import '../widgets/income_list.dart';
import '../widgets/navigation_drawer_widget.dart';
import '../widgets/outstanding_balances_card.dart';
import '../widgets/summary_card.dart';
import '../widgets/transaction_edit_dialog.dart';
import '../../domain/entities/category.dart';
import '../../domain/usecases/calculate_summary.dart';

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  List<Category> _categories = [];
  BudgetSummary? _lastSummary;
  bool _showIncomeForm = true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<BudgetBloc>().add(const LoadCategoriesEvent());
      final navState = context.read<NavigationBloc>().state;
      context.read<BudgetBloc>().add(
        LoadSummaryEvent(
          period: navState.currentPeriod,
          budgetId: navState.budgetIdForPeriod(navState.currentPeriod),
        ),
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    return BlocListener<NavigationBloc, NavigationState>(
      listenWhen: (previous, current) =>
          previous.currentPeriod != current.currentPeriod,
      listener: (context, navState) {
        context.read<BudgetBloc>().add(
          LoadSummaryEvent(
            period: navState.currentPeriod,
            budgetId: navState.budgetIdForPeriod(navState.currentPeriod),
          ),
        );
      },
      child: AdaptiveWorkspaceShell(
        isHomePage: true,
        selectedIndex: 0,
        appBar: AppBar(
          title: BlocBuilder<NavigationBloc, NavigationState>(
            builder: (context, state) {
              if (state.activeBudget != null) {
                return BudgetSelector(
                  budgets: state.availableBudgetsForPeriod,
                  activeBudget: state.activeBudget!,
                );
              }
              return const Text('Budget App');
            },
          ),
          actions: buildHomePageAppBarActions(context),
        ),
        drawer: const NavigationDrawerWidget(),
        floatingActionButtonLocation: FloatingActionButtonLocation.centerFloat,
        floatingActionButton: Builder(
          builder: (context) {
            final domain = DomainColors.of(context);
            return SizedBox(
              width: MediaQuery.sizeOf(context).width * 0.9,
              height: 50,
              child: Row(
                children: [
                  Expanded(
                    child: SizedBox(
                      height: 50,
                      child: FloatingActionButton.extended(
                        heroTag: 'fab_add_income',
                        onPressed: () => _openAddIncomeDialog(context),
                        backgroundColor: domain.incomeColor,
                        foregroundColor: Colors.white,
                        shape: ExpressiveShapes.pillShape,
                        icon: const Icon(Icons.add_rounded),
                        label: const Text(
                          'Add Income',
                          style: TextStyle(fontWeight: FontWeight.w700),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.md),
                  Expanded(
                    child: SizedBox(
                      height: 50,
                      child: FloatingActionButton.extended(
                        heroTag: 'fab_add_expense',
                        onPressed: () => _openAddExpenseDialog(context),
                        backgroundColor: domain.expenseColor,
                        foregroundColor: Colors.white,
                        shape: ExpressiveShapes.pillShape,
                        icon: const Icon(Icons.remove_rounded),
                        label: const Text(
                          'Add Expense',
                          style: TextStyle(fontWeight: FontWeight.w700),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            );
          },
        ),
        body: BlocListener<BudgetBloc, BudgetState>(
          listener: (context, state) {
            if (state is CategoriesLoaded) {
              setState(() => _categories = state.categories);
            }
            if (state is SummaryLoaded) {
              setState(() => _lastSummary = state.summary);
            }
            if (state is OperationSuccess) {
              final navState = context.read<NavigationBloc>().state;
              context.read<BudgetBloc>().add(
                LoadSummaryEvent(
                  period: navState.currentPeriod,
                  budgetId: navState.budgetIdForPeriod(navState.currentPeriod),
                ),
              );
              context.read<ProjectionBloc>().add(const LoadProjection());
              final snackText = state.message ?? 'Operation completed';
              ScaffoldMessenger.of(
                context,
              ).showSnackBar(SnackBar(content: Text(snackText)));
            }
          },
          child: BlocBuilder<BudgetBloc, BudgetState>(
            buildWhen: (previous, current) {
              if (current is BudgetInitial ||
                  current is BudgetLoading ||
                  current is BudgetError) {
                return true;
              }
              if (current is SummaryLoaded) return true;
              return false;
            },
            builder: (context, state) {
              if (_lastSummary == null &&
                  (state is BudgetInitial || state is BudgetLoading)) {
                return const Center(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      CircularProgressIndicator.adaptive(),
                      SizedBox(height: AppSpacing.md),
                      Text('Loading...'),
                    ],
                  ),
                );
              }

              if (state is BudgetError) {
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
                      Text('Error: ${state.message}'),
                      const SizedBox(height: AppSpacing.md),
                      ElevatedButton(
                        onPressed: () {
                          final navState = context.read<NavigationBloc>().state;
                          context.read<BudgetBloc>().add(
                            LoadSummaryEvent(
                              period: navState.currentPeriod,
                              budgetId: navState.budgetIdForPeriod(
                                navState.currentPeriod,
                              ),
                            ),
                          );
                          context.read<BudgetBloc>().add(
                            const LoadCategoriesEvent(),
                          );
                        },
                        child: const Text('Retry'),
                      ),
                    ],
                  ),
                );
              }

              return Column(
                children: [
                  if (state is BudgetLoading) const LinearProgressIndicator(),
                  Expanded(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.fromLTRB(
                        AppSpacing.md,
                        AppSpacing.md,
                        AppSpacing.md,
                        88,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const HomeProjectionOverview(),
                          const SizedBox(height: AppSpacing.md),
                          BlocBuilder<BudgetBloc, BudgetState>(
                            buildWhen: (previous, current) =>
                                current is SummaryLoaded ||
                                current is BudgetError,
                            builder: (context, state) {
                              final s = state is SummaryLoaded
                                  ? state.summary
                                  : _lastSummary;
                              if (s == null) return const SizedBox.shrink();
                              return Column(
                                children: [
                                  SummaryCard(summary: s),
                                  const SizedBox(height: AppSpacing.md),
                                  OutstandingBalancesCard(summary: s),
                                  Builder(
                                    builder: (ctx) {
                                      var tax = const app_settings.AutoTaxSettings();
                                      var currencyCode = 'ZAR';
                                      try {
                                        final settings = ctx
                                            .watch<SettingsBloc>()
                                            .state
                                            .settings;
                                        tax = settings.autoTax;
                                        currencyCode = settings.currencyCode;
                                      } catch (_) {}
                                      final sars =
                                          AutoTaxEngine.computeMonthlySarsSummary(
                                        expenses: s.expenseEntries,
                                        vatRateBps: tax.vatRateBps,
                                        vatInclusive: tax.vatInclusive,
                                      );
                                      final show = tax.autoVatEnabled ||
                                          tax.businessPayeEnabled ||
                                          tax.incomeTaxReserveBps > 0 ||
                                          sars.linkedCount > 0 ||
                                          sars.inputVatCents > 0;
                                      if (!show) return const SizedBox.shrink();
                                      return Padding(
                                        padding: const EdgeInsets.only(
                                          top: AppSpacing.md,
                                        ),
                                        child: SarsTaxSummaryCard(
                                          summary: sars,
                                          currencyCode: currencyCode,
                                        ),
                                      );
                                    },
                                  ),
                                  const SizedBox(height: AppSpacing.lg),
                                  HomeCategoryLimitsSection(summary: s),
                                  const SizedBox(height: AppSpacing.lg),
                                ],
                              );
                            },
                          ),
                          BlocBuilder<BudgetBloc, BudgetState>(
                            buildWhen: (previous, current) =>
                                current is SummaryLoaded,
                            builder: (context, state) {
                              final s = state is SummaryLoaded
                                  ? state.summary
                                  : _lastSummary;
                              if (s == null) return const SizedBox.shrink();
                              return FilterBar(
                                incomeEntries: s.incomeEntries,
                                expenseEntries: s.expenseEntries,
                                onEditIncome: (entry) => showDialog(
                                  context: context,
                                  builder: (context) => TransactionEditDialog(
                                    income: entry,
                                    categories: _categories,
                                  ),
                                ),
                                onDeleteIncome: (entry) => showDialog(
                                  context: context,
                                  builder: (context) => DeleteConfirmationDialog(
                                    title: 'Delete Income',
                                    content:
                                        'Are you sure you want to delete this income entry?',
                                    onConfirm: () =>
                                        context.read<BudgetBloc>().add(
                                          DeleteEntryEvent(
                                            entry.id,
                                            EntryType.income,
                                          ),
                                        ),
                                  ),
                                ),
                                onConfirmIncome: (entry) =>
                                    context.read<BudgetBloc>().add(
                                      ConfirmPotentialTransactionEvent(
                                        incomeId: entry.id,
                                      ),
                                    ),
                                onEditExpense: (entry) => showDialog(
                                  context: context,
                                  builder: (context) => TransactionEditDialog(
                                    expense: entry,
                                    categories: _categories,
                                  ),
                                ),
                                onDeleteExpense: (entry) => showDialog(
                                  context: context,
                                  builder: (context) => DeleteConfirmationDialog(
                                    title: 'Delete Expense',
                                    content:
                                        'Are you sure you want to delete this expense entry?',
                                    onConfirm: () =>
                                        context.read<BudgetBloc>().add(
                                          DeleteEntryEvent(
                                            entry.id,
                                            EntryType.expense,
                                          ),
                                        ),
                                  ),
                                ),
                                onConfirmExpense: (entry) =>
                                    context.read<BudgetBloc>().add(
                                      ConfirmPotentialTransactionEvent(
                                        expenseId: entry.id,
                                      ),
                                    ),
                                incomeListBuilder:
                                    (
                                      entries,
                                      onEdit,
                                      onDelete,
                                      onConfirm,
                                      sortField,
                                      sortOrder,
                                      groupMode,
                                    ) => IncomeList(
                                      entries: entries,
                                      onEdit: onEdit,
                                      onDelete: onDelete,
                                      onConfirm: onConfirm,
                                      sortField: sortField,
                                      sortOrder: sortOrder,
                                      groupMode: groupMode,
                                      disposableBudgetIds:
                                          _resolveDisposableIds(context),
                                    ),
                                expenseListBuilder:
                                    (
                                      entries,
                                      onEdit,
                                      onDelete,
                                      onConfirm,
                                      sortField,
                                      sortOrder,
                                      groupMode,
                                    ) => ExpenseList(
                                      entries: entries,
                                      onEdit: onEdit,
                                      onDelete: onDelete,
                                      onConfirm: onConfirm,
                                      sortField: sortField,
                                      sortOrder: sortOrder,
                                      groupMode: groupMode,
                                      disposableBudgetIds:
                                          _resolveDisposableIds(context),
                                    ),
                              );
                            },
                          ),
                          const BrandingFooter(),
                        ],
                      ),
                    ),
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }

  Set<String> _resolveDisposableIds(BuildContext context) {
    final bloc = context.read<BudgetBloc>();
    final blocState = bloc.state;
    if (blocState is DisposableBudgetsLoaded) {
      return blocState.active.map((b) => b.id).toSet();
    }
    return bloc.cachedActiveDisposableBudgets.map((b) => b.id).toSet();
  }

  void _openTransactionDialog(BuildContext context, {required bool isIncome}) {
    final budgetId = context.read<NavigationBloc>().state.activeBudget?.id;
    if (budgetId == null) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('No active budget')));
      return;
    }
    setState(() => _showIncomeForm = isIncome);
    showHomeTransactionDialog(
      outerContext: context,
      budgetId: budgetId,
      showIncomeForm: _showIncomeForm,
      categories: _categories,
    );
  }

  void _openAddIncomeDialog(BuildContext context) =>
      _openTransactionDialog(context, isIncome: true);

  void _openAddExpenseDialog(BuildContext context) =>
      _openTransactionDialog(context, isIncome: false);
}
