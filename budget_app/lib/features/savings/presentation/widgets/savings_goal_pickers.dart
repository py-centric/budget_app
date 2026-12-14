import 'package:material_ui/material_ui.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/core/utils/currency_formatter.dart';

/// Displays the calculated required monthly contribution card in [SavingsGoalDialog].
class SavingsMonthlyContributionCard extends StatelessWidget {
  final double calculatedMonthly;
  final String currencyCode;
  final String summaryText;

  const SavingsMonthlyContributionCard({
    super.key,
    required this.calculatedMonthly,
    required this.currencyCode,
    required this.summaryText,
  });

  @override
  Widget build(BuildContext context) {
    final calcTheme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: calcTheme.colorScheme.tertiaryContainer,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(
          color: calcTheme.colorScheme.tertiary.withValues(alpha: 0.3),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                Icons.calculate,
                size: 16,
                color: calcTheme.colorScheme.tertiary,
              ),
              const SizedBox(width: AppSpacing.sm - 2),
              Text(
                'Required Monthly Contribution',
                style: calcTheme.textTheme.bodySmall?.copyWith(
                  color: calcTheme.colorScheme.tertiary,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            CurrencyFormatter.format(
              calculatedMonthly,
              currencyCode: currencyCode,
            ),
            style: calcTheme.textTheme.titleLarge?.copyWith(
              fontWeight: FontWeight.bold,
              color: calcTheme.colorScheme.tertiary,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            summaryText,
            style: calcTheme.textTheme.bodySmall?.copyWith(
              color: calcTheme.colorScheme.onSurfaceVariant,
            ),
          ),
        ],
      ),
    );
  }
}

/// Icon and color picker grids for [SavingsGoalDialog].
class SavingsGoalStylePickers extends StatelessWidget {
  final List<String> availableIcons;
  final List<String> availableColors;
  final String selectedIcon;
  final String selectedColor;
  final ValueChanged<String> onIconSelected;
  final ValueChanged<String> onColorSelected;

  const SavingsGoalStylePickers({
    super.key,
    required this.availableIcons,
    required this.availableColors,
    required this.selectedIcon,
    required this.selectedColor,
    required this.onIconSelected,
    required this.onColorSelected,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Icon', style: Theme.of(context).textTheme.bodyMedium),
        const SizedBox(height: AppSpacing.sm),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: availableIcons.map((iconName) {
            final isSelected = iconName == selectedIcon;
            return Semantics(
              button: true,
              selected: isSelected,
              label: 'Select icon $iconName',
              child: SizedBox(
                width: 48,
                height: 48,
                child: InkWell(
                  onTap: () => onIconSelected(iconName),
                  borderRadius: BorderRadius.circular(8),
                  child: Center(
                    child: Container(
                      width: 40,
                      height: 40,
                      decoration: BoxDecoration(
                        color: isSelected
                            ? resolveSavingsColor(
                                selectedColor,
                              ).withValues(alpha: 0.2)
                            : Theme.of(
                                context,
                              ).colorScheme.surfaceContainerHighest,
                        borderRadius: BorderRadius.circular(8),
                        border: isSelected
                            ? Border.all(
                                color: resolveSavingsColor(selectedColor),
                                width: 2,
                              )
                            : null,
                      ),
                      child: Icon(
                        resolveSavingsIcon(iconName),
                        color: isSelected
                            ? resolveSavingsColor(selectedColor)
                            : Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                ),
              ),
            );
          }).toList(),
        ),
        const SizedBox(height: AppSpacing.md),
        Text('Color', style: Theme.of(context).textTheme.bodyMedium),
        const SizedBox(height: AppSpacing.sm),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: availableColors.map((colorName) {
            final isSelected = colorName == selectedColor;
            return Semantics(
              button: true,
              selected: isSelected,
              label: 'Select color $colorName',
              child: SizedBox(
                width: 48,
                height: 48,
                child: InkWell(
                  onTap: () => onColorSelected(colorName),
                  borderRadius: BorderRadius.circular(24),
                  child: Center(
                    child: Container(
                      width: 36,
                      height: 36,
                      decoration: BoxDecoration(
                        color: resolveSavingsColor(colorName),
                        shape: BoxShape.circle,
                        border: isSelected
                            ? Border.all(
                                color: Theme.of(context).colorScheme.surface,
                                width: 3,
                              )
                            : null,
                        boxShadow: isSelected
                            ? [
                                BoxShadow(
                                  color: resolveSavingsColor(
                                    colorName,
                                  ).withValues(alpha: 0.5),
                                  blurRadius: 8,
                                  spreadRadius: 2,
                                ),
                              ]
                            : null,
                      ),
                      child: isSelected
                          ? const Icon(
                              Icons.check,
                              color: Colors.white,
                              size: 20,
                            )
                          : null,
                    ),
                  ),
                ),
              ),
            );
          }).toList(),
        ),
      ],
    );
  }
}

IconData resolveSavingsIcon(String iconName) {
  switch (iconName) {
    case 'savings':
      return Icons.savings;
    case 'account_balance_wallet':
      return Icons.account_balance_wallet;
    case 'flight':
      return Icons.flight;
    case 'home':
      return Icons.home;
    case 'directions_car':
      return Icons.directions_car;
    case 'school':
      return Icons.school;
    case 'celebration':
      return Icons.celebration;
    case 'shopping_bag':
      return Icons.shopping_bag;
    default:
      return Icons.savings;
  }
}

Color resolveSavingsColor(String colorName) {
  switch (colorName) {
    case 'blue':
      return Colors.blue;
    case 'green':
      return Colors.green;
    case 'orange':
      return Colors.orange;
    case 'purple':
      return Colors.purple;
    case 'red':
      return Colors.red;
    case 'teal':
      return Colors.teal;
    default:
      return Colors.blue;
  }
}
