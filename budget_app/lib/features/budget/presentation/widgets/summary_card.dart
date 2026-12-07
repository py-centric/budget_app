import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/theme/domain_colors.dart';
import 'package:budget_app/core/theme/expressive_shapes.dart';
import 'package:budget_app/features/budget/domain/usecases/calculate_summary.dart';
import 'package:budget_app/core/utils/currency_formatter.dart';
import 'package:budget_app/features/settings/presentation/bloc/settings_bloc.dart';

class SummaryCard extends StatelessWidget {
  final BudgetSummary summary;

  const SummaryCard({super.key, required this.summary});

  @override
  Widget build(BuildContext context) {
    final currencyCode = context
        .watch<SettingsBloc>()
        .state
        .settings
        .currencyCode;

    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final domain = DomainColors.of(context);
    final spendRatio = summary.totalIncome > 0
        ? (summary.totalExpenses / summary.totalIncome).clamp(0.0, 1.0)
        : 0.0;
    final savingsRate = summary.totalIncome > 0
        ? ((summary.balance / summary.totalIncome) * 100).round()
        : null;

    return Semantics(
      container: true,
      label: 'Budget Summary Card',
      child: Column(
        children: [
          if (summary.missedPotentialCount > 0)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.md),
              child: Material(
                color: domain.warningContainer(theme.brightness),
                borderRadius: ExpressiveShapes.cardRadius,
                child: ListTile(
                  shape: RoundedRectangleBorder(
                    borderRadius: ExpressiveShapes.cardRadius,
                    side: BorderSide(
                      color: domain.warningColor.withValues(alpha: 0.35),
                    ),
                  ),
                  leading: Icon(
                    Icons.warning_amber_rounded,
                    color: domain.warningColor,
                  ),
                  title: Text(
                    '${summary.missedPotentialCount} past-due potential transactions',
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w700,
                      color: domain.warningColor,
                    ),
                  ),
                  subtitle: const Text(
                    'Confirm or delete these hypothetical items.',
                  ),
                ),
              ),
            ),
          Card(
            elevation: 0,
            color: scheme.surfaceContainer,
            shape: RoundedRectangleBorder(
              borderRadius: ExpressiveShapes.heroCardRadius,
              side: BorderSide(
                color: scheme.outlineVariant.withValues(alpha: 0.45),
              ),
            ),
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.lg),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Net Balance',
                        style: theme.textTheme.labelLarge?.copyWith(
                          color: scheme.onSurfaceVariant,
                        ),
                      ),
                      if (savingsRate != null)
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.sm + 4,
                            vertical: AppSpacing.xs + 2,
                          ),
                          decoration: BoxDecoration(
                            color: savingsRate >= 0
                                ? domain.incomeContainer(theme.brightness)
                                : domain.expenseContainer(theme.brightness),
                            borderRadius: ExpressiveShapes.pillRadius,
                          ),
                          child: Text(
                            'Savings $savingsRate%',
                            style: theme.textTheme.labelMedium?.copyWith(
                              fontWeight: FontWeight.w700,
                              color: savingsRate >= 0
                                  ? domain.incomeColor
                                  : domain.expenseColor,
                              fontFeatures: AppTheme.tabularFigures,
                            ),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  _BalanceDisplay(
                    actualBalance: summary.balance,
                    projectedBalance:
                        summary.totalPotentialIncome -
                        summary.totalPotentialExpenses,
                    currencyCode: currencyCode,
                  ),
                  const SizedBox(height: AppSpacing.md),
                  Row(
                    children: [
                      Expanded(
                        child: _SummaryItem(
                          label: 'Income',
                          actualAmount: summary.totalIncome,
                          projectedAmount: summary.totalPotentialIncome,
                          color: domain.incomeColor,
                          icon: Icons.south_west_rounded,
                          currencyCode: currencyCode,
                        ),
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(
                        child: _SummaryItem(
                          label: 'Expenses',
                          actualAmount: summary.totalExpenses,
                          projectedAmount: summary.totalPotentialExpenses,
                          color: domain.expenseColor,
                          icon: Icons.north_east_rounded,
                          currencyCode: currencyCode,
                        ),
                      ),
                    ],
                  ),
                  if (summary.totalIncome > 0) ...[
                    const SizedBox(height: AppSpacing.md),
                    ClipRRect(
                      borderRadius: ExpressiveShapes.pillRadius,
                      child: LinearProgressIndicator(
                        value: spendRatio,
                        minHeight: 8,
                        backgroundColor: scheme.surfaceContainerHighest,
                        valueColor: AlwaysStoppedAnimation<Color>(
                          spendRatio > 0.9
                              ? domain.expenseColor
                              : domain.incomeColor,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _BalanceDisplay extends StatelessWidget {
  final double actualBalance;
  final double projectedBalance;
  final String currencyCode;

  const _BalanceDisplay({
    required this.actualBalance,
    required this.projectedBalance,
    required this.currencyCode,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final domain = DomainColors.of(context);
    final isPositive = actualBalance >= 0;
    final projectedIsPositive = projectedBalance >= 0;
    final hasProjection = (projectedBalance - actualBalance).abs() > 0.01;
    final balanceColor = isPositive ? domain.incomeColor : domain.expenseColor;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          CurrencyFormatter.format(
            actualBalance,
            currencyCode: currencyCode,
          ),
          style: theme.textTheme.displaySmall?.copyWith(
            color: balanceColor,
            fontWeight: FontWeight.w700,
            fontFeatures: AppTheme.tabularFigures,
          ),
        ),
        if (hasProjection) ...[
          const SizedBox(height: AppSpacing.xs),
          Text(
            'Projected: ${projectedIsPositive ? '+' : ''}${CurrencyFormatter.format(projectedBalance, currencyCode: currencyCode)}',
            style: theme.textTheme.bodySmall?.copyWith(
              color: projectedIsPositive
                  ? domain.incomeColor
                  : domain.expenseColor,
              fontWeight: FontWeight.w600,
              fontFeatures: AppTheme.tabularFigures,
            ),
          ),
        ],
      ],
    );
  }
}

class _SummaryItem extends StatelessWidget {
  final String label;
  final double actualAmount;
  final double projectedAmount;
  final Color color;
  final IconData icon;
  final String currencyCode;

  const _SummaryItem({
    required this.label,
    required this.actualAmount,
    required this.projectedAmount,
    required this.color,
    required this.icon,
    required this.currencyCode,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final hasProjection = (projectedAmount - actualAmount).abs() > 0.01;

    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.sm,
        vertical: AppSpacing.sm + 2,
      ),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.06),
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(color: color.withValues(alpha: 0.16)),
      ),
      child: Column(
        children: [
          Icon(icon, color: color, size: 20),
          const SizedBox(height: 4),
          Text(label, style: theme.textTheme.bodyMedium),
          Text(
            CurrencyFormatter.format(actualAmount, currencyCode: currencyCode),
            style: theme.textTheme.titleMedium?.copyWith(
              color: color,
              fontWeight: FontWeight.bold,
              fontFeatures: AppTheme.tabularFigures,
            ),
          ),
          if (hasProjection) ...[
            const SizedBox(height: 2),
            Text(
              '(${projectedAmount >= 0 ? '+' : ''}${CurrencyFormatter.format(projectedAmount, currencyCode: currencyCode)})',
              style: theme.textTheme.bodySmall?.copyWith(
                color: color.withValues(alpha: 0.7),
                fontFeatures: AppTheme.tabularFigures,
              ),
            ),
          ],
        ],
      ),
    );
  }
}
