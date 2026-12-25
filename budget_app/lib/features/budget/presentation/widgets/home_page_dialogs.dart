import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/features/settings/domain/entities/user_settings.dart'
    as app_settings;
import 'package:uuid/uuid.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/core/widgets/adaptive_modal_sheet.dart';
import 'package:budget_app/shared/widgets/confirm_action_dialog.dart';
import 'package:budget_app/features/settings/presentation/bloc/settings_bloc.dart';
import '../../domain/entities/budget.dart';
import '../../domain/entities/category.dart';
import '../../domain/entities/recurring_transaction.dart';
import '../../domain/usecases/calculate_summary.dart';
import '../bloc/budget_bloc.dart';
import '../bloc/budget_event.dart';
import '../bloc/budget_state.dart';
import '../bloc/category_bloc.dart';
import '../bloc/category_limit_bloc.dart';
import '../bloc/category_limit_event.dart';
import '../bloc/category_limit_state.dart';
import '../bloc/navigation_bloc.dart';
import 'category_limit_card.dart';
import 'category_limit_dialog.dart';
import 'split_transaction_dialog.dart';
import 'transaction_form.dart';

const _uuid = Uuid();

/// Shows the Add Income or Add Expense dialog for [HomePage].
void showHomeTransactionDialog({
  required BuildContext outerContext,
  required String budgetId,
  required bool showIncomeForm,
  required List<Category> categories,
}) {
  final navState = outerContext.read<NavigationBloc>().state;
  final budgetBloc = outerContext.read<BudgetBloc>();
  final budgetBlocState = budgetBloc.state;
  final period = navState.currentPeriod;

  final allBudgets = <Budget>[
    if (navState.activeBudget != null) navState.activeBudget!,
  ];
  final disposableList = budgetBlocState is DisposableBudgetsLoaded
      ? budgetBlocState.active
      : budgetBloc.cachedActiveDisposableBudgets;
  for (final b in disposableList) {
    if (!allBudgets.any((existing) => existing.id == b.id)) allBudgets.add(b);
  }

  showAdaptiveModalSheet<void>(
    context: outerContext,
    builder: (sheetContext) {
      var selectedBudget = allBudgets.isNotEmpty ? allBudgets.first : null;
      final secondaryColor = Theme.of(sheetContext).colorScheme.secondary;

      return StatefulBuilder(
        builder: (ctx, setSheetState) => SafeArea(
          child: Padding(
            padding: EdgeInsets.only(
              left: AppSpacing.md,
              right: AppSpacing.md,
              top: AppSpacing.sm,
              bottom: MediaQuery.viewInsetsOf(ctx).bottom + AppSpacing.md,
            ),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        showIncomeForm ? 'Add Income' : 'Add Expense',
                        style: Theme.of(ctx).textTheme.titleLarge,
                      ),
                      IconButton(
                        icon: const Icon(Icons.close_rounded),
                        tooltip: 'Cancel',
                        onPressed: () => Navigator.pop(sheetContext),
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  if (allBudgets.length > 1)
                    Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.md),
                      child: DropdownButtonFormField<Budget>(
                        initialValue: selectedBudget,
                        decoration: InputDecoration(
                          labelText: 'Target Budget',
                          prefixIcon: Icon(
                            Icons.account_balance_wallet,
                            color: secondaryColor,
                          ),
                        ),
                        items: allBudgets.map((b) {
                          return DropdownMenuItem(
                            value: b,
                            child: Row(
                              children: [
                                if (b.type == BudgetType.disposable)
                                  Padding(
                                    padding: const EdgeInsets.only(right: 6),
                                    child: Icon(
                                      Icons.all_inbox,
                                      size: 16,
                                      color: secondaryColor,
                                    ),
                                  ),
                                Text(b.name),
                              ],
                            ),
                          );
                        }).toList(),
                        onChanged: (b) {
                          if (b != null) {
                            setSheetState(() => selectedBudget = b);
                          }
                        },
                      ),
                    ),
                  TransactionForm(
                    isIncome: showIncomeForm,
                    categories: categories
                        .where(
                          (c) =>
                              c.type ==
                              (showIncomeForm
                                  ? CategoryType.income
                                  : CategoryType.expense),
                        )
                        .toList(),
                    periodYear: period.year,
                    periodMonth: period.month,
                    onSubmit:
                        (
                          id,
                          amount,
                          categoryId,
                          description,
                          date, {
                          bool isRecurring = false,
                          int? interval,
                          RecurrenceUnit? unit,
                          DateTime? endDate,
                          bool isPotential = false,
                          List<SplitItem>? splits,
                          String? targetBudgetId,
                          String? accountId,
                          bool isVatApplicable = false,
                          bool isSalaryPayment = false,
                          double preTaxPension = 0,
                          bool isInputVatClaimable = false,
                        }) {
                          final effectiveBudgetId =
                              targetBudgetId ?? selectedBudget?.id ?? budgetId;
                          final bloc = outerContext.read<BudgetBloc>();
                          app_settings.AutoTaxSettings? autoTaxSettings;
                          try {
                            autoTaxSettings = outerContext
                                .read<SettingsBloc>()
                                .state
                                .settings
                                .autoTax;
                          } catch (_) {}
                          if (isRecurring && interval != null && unit != null) {
                            bloc.add(
                              SaveRecurringTransactionEvent(
                                RecurringTransaction(
                                  id: _uuid.v4(),
                                  budgetId: effectiveBudgetId,
                                  type: showIncomeForm ? 'INCOME' : 'EXPENSE',
                                  amount: amount,
                                  categoryId: categoryId,
                                  description:
                                      description ??
                                      (showIncomeForm
                                          ? 'Recurring Income'
                                          : 'Recurring Expense'),
                                  startDate: date,
                                  endDate: endDate,
                                  interval: interval,
                                  unit: unit,
                                ),
                              ),
                            );
                          } else if (showIncomeForm) {
                            bloc.add(
                              AddIncomeEvent(
                                id: id,
                                budgetId: effectiveBudgetId,
                                amount: amount,
                                categoryId: categoryId,
                                description: description,
                                date: date,
                                accountId: accountId,
                                isPotential: isPotential,
                                isVatApplicable: isVatApplicable,
                                autoTaxSettings: autoTaxSettings,
                              ),
                            );
                          } else {
                            bloc.add(
                              AddExpenseEvent(
                                id: id,
                                budgetId: effectiveBudgetId,
                                amount: amount,
                                category: categoryId,
                                description: description,
                                date: date,
                                accountId: accountId,
                                isPotential: isPotential,
                                isSalaryPayment: isSalaryPayment,
                                preTaxPension: preTaxPension,
                                isInputVatClaimable: isInputVatClaimable,
                                autoTaxSettings: autoTaxSettings,
                              ),
                            );
                          }
                          Navigator.pop(sheetContext);
                        },
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    },
  );
}

/// Renders the Category Limits section on [HomePage].
class HomeCategoryLimitsSection extends StatelessWidget {
  final BudgetSummary summary;

  const HomeCategoryLimitsSection({super.key, required this.summary});

  @override
  Widget build(BuildContext context) {
    final navState = context.read<NavigationBloc>().state;
    final budgetId = navState.activeBudget?.id;

    if (budgetId == null) {
      return const SizedBox.shrink();
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'Category Limits',
              style: Theme.of(
                context,
              ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold),
            ),
            TextButton.icon(
              onPressed: () => _showAddLimitDialog(context, budgetId),
              icon: const Icon(Icons.add, size: 18),
              label: const Text('Add Limit'),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.sm),
        BlocBuilder<CategoryLimitBloc, CategoryLimitState>(
          builder: (context, state) {
            if (state is CategoryLimitLoading) {
              return const Center(child: CircularProgressIndicator.adaptive());
            }
            if (state is CategoryLimitLoaded) {
              if (state.limits.isEmpty) {
                return Card(
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.lg),
                    child: Center(
                      child: Text(
                        'No category limits set. Tap "Add Limit" to get started.',
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
                        ),
                        textAlign: TextAlign.center,
                      ),
                    ),
                  ),
                );
              }
              return Column(
                children: state.limits.map((limitWithSpending) {
                  return CategoryLimitCard(
                    limitWithSpending: limitWithSpending,
                    onEdit: () => _showEditLimitDialog(
                      context,
                      budgetId,
                      limitWithSpending,
                    ),
                    onDelete: () =>
                        _deleteLimit(context, limitWithSpending.limit.id),
                  );
                }).toList(),
              );
            }
            return const SizedBox.shrink();
          },
        ),
      ],
    );
  }

  List<Category> _resolveCategories(BuildContext context) {
    final categoryState = context.read<CategoryBloc>().state;
    return categoryState is CategoriesLoadedState
        ? categoryState.categories
        : <Category>[];
  }

  void _showAddLimitDialog(BuildContext context, String budgetId) {
    final categories = _resolveCategories(context);
    final bloc = context.read<CategoryLimitBloc>();

    showDialog(
      context: context,
      builder: (dialogContext) => CategoryLimitDialog(
        categories: categories,
        onSave: (categoryId, amount, period) {
          bloc.add(
            AddCategoryLimit(
              categoryId: categoryId,
              amount: amount,
              period: period,
              budgetId: budgetId,
            ),
          );
        },
      ),
    );
  }

  void _showEditLimitDialog(
    BuildContext context,
    String budgetId,
    CategoryLimitWithSpending limitWithSpending,
  ) {
    final categories = _resolveCategories(context);
    final bloc = context.read<CategoryLimitBloc>();

    showDialog(
      context: context,
      builder: (dialogContext) => CategoryLimitDialog(
        categories: categories,
        existingLimit: limitWithSpending.limit,
        onSave: (categoryId, amount, period) {
          bloc.add(
            UpdateCategoryLimit(
              limitWithSpending.limit.copyWith(
                categoryId: categoryId,
                amount: amount,
                period: period,
              ),
            ),
          );
        },
      ),
    );
  }

  void _deleteLimit(BuildContext context, String limitId) {
    showDialog(
      context: context,
      builder: (dialogContext) => ConfirmActionDialog(
        title: 'Delete Limit',
        message: 'Are you sure you want to delete this category limit?',
        confirmLabel: 'Delete',
        isDestructive: true,
        onConfirm: () {
          context.read<CategoryLimitBloc>().add(DeleteCategoryLimit(limitId));
        },
      ),
    );
  }
}

/// AppBar theme selector popup button for [HomePage].
class HomeThemeMenuButton extends StatelessWidget {
  const HomeThemeMenuButton({super.key});

  static const _modes = <(String, IconData, String)>[
    ('system', Icons.brightness_auto, 'System'),
    ('light', Icons.light_mode, 'Light'),
    ('dark', Icons.dark_mode, 'Dark'),
    ('oled', Icons.contrast, 'OLED'),
    ('high_contrast', Icons.tonality, 'High Contrast'),
  ];

  @override
  Widget build(BuildContext context) {
    return BlocBuilder<SettingsBloc, SettingsState>(
      builder: (context, settingsState) {
        final currentMode = settingsState.settings.themeMode;
        return PopupMenuButton<String>(
          icon: Icon(_themeIcon(currentMode)),
          tooltip: 'Theme',
          onSelected: (value) =>
              context.read<SettingsBloc>().add(UpdateThemeEvent(value)),
          itemBuilder: (ctx) => _modes
              .map(
                (m) => PopupMenuItem<String>(
                  value: m.$1,
                  child: Row(
                    children: [
                      Icon(m.$2, size: 20),
                      const SizedBox(width: 12),
                      Text(m.$3),
                      if (m.$1 == currentMode) ...[
                        const Spacer(),
                        Icon(
                          Icons.check,
                          size: 18,
                          color: Theme.of(ctx).colorScheme.primary,
                        ),
                      ],
                    ],
                  ),
                ),
              )
              .toList(),
        );
      },
    );
  }

  IconData _themeIcon(String mode) {
    for (final m in _modes) {
      if (m.$1 == mode) return m.$2;
    }
    return Icons.brightness_auto;
  }
}
