import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/core/utils/currency_formatter.dart';
import 'package:budget_app/features/settings/presentation/bloc/settings_bloc.dart';
import '../../domain/entities/savings_goal.dart';
import '../../domain/usecases/calculate_required_contribution.dart';
import 'savings_goal_pickers.dart';

class SavingsGoalDialog extends StatefulWidget {
  final SavingsGoal? existingGoal;
  final Function(
    String name,
    double targetAmount,
    DateTime? deadline,
    String? linkedCategoryId,
    String? icon,
    String? color,
  )
  onSave;

  const SavingsGoalDialog({super.key, this.existingGoal, required this.onSave});

  @override
  State<SavingsGoalDialog> createState() => _SavingsGoalDialogState();
}

class _SavingsGoalDialogState extends State<SavingsGoalDialog> {
  late TextEditingController _nameController;
  late TextEditingController _targetAmountController;
  late TextEditingController _rateController;
  late TextEditingController _yearsController;
  DateTime? _deadline;
  String _selectedIcon = 'savings';
  String _selectedColor = 'blue';

  final _calculator = CalculateRequiredContribution();

  double? _calculatedMonthly;

  static const List<String> _availableIcons = [
    'savings',
    'account_balance_wallet',
    'flight',
    'home',
    'directions_car',
    'school',
    'celebration',
    'shopping_bag',
  ];

  static const List<String> _availableColors = [
    'blue',
    'green',
    'orange',
    'purple',
    'red',
    'teal',
  ];

  @override
  void initState() {
    super.initState();
    _nameController = TextEditingController(
      text: widget.existingGoal?.name ?? '',
    );
    _targetAmountController = TextEditingController(
      text: widget.existingGoal?.targetAmount.toStringAsFixed(2) ?? '',
    );
    _rateController = TextEditingController();
    _yearsController = TextEditingController();
    _deadline = widget.existingGoal?.deadline;
    _selectedIcon = widget.existingGoal?.icon ?? 'savings';
    _selectedColor = widget.existingGoal?.color ?? 'blue';

    _targetAmountController.addListener(_updateCalculation);
    _rateController.addListener(_updateCalculation);
    _yearsController.addListener(_updateCalculation);
  }

  @override
  void dispose() {
    _nameController.dispose();
    _targetAmountController.dispose();
    _rateController.dispose();
    _yearsController.dispose();
    super.dispose();
  }

  void _updateCalculation() {
    final target = double.tryParse(_targetAmountController.text);
    final rate = double.tryParse(_rateController.text);
    final years = int.tryParse(_yearsController.text);

    if (target != null &&
        target > 0 &&
        rate != null &&
        years != null &&
        years > 0) {
      final result = _calculator(
        targetAmount: target,
        currentAmount: widget.existingGoal?.currentAmount ?? 0,
        annualRate: rate,
        years: years,
      );
      setState(() => _calculatedMonthly = result);
    } else {
      setState(() => _calculatedMonthly = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final currencyCode = context
        .read<SettingsBloc>()
        .state
        .settings
        .currencyCode;
    return AlertDialog(
      title: Text(
        widget.existingGoal != null
            ? 'Edit Savings Goal'
            : 'Create Savings Goal',
      ),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextField(
              controller: _nameController,
              decoration: const InputDecoration(
                labelText: 'Goal Name',
                hintText: 'e.g., Emergency Fund, Vacation',
                border: OutlineInputBorder(),
              ),
              textCapitalization: TextCapitalization.words,
            ),
            const SizedBox(height: AppSpacing.md),
            TextField(
              controller: _targetAmountController,
              decoration: InputDecoration(
                labelText: 'Target Amount',
                prefixText:
                    '${CurrencyFormatter.getSymbol(currencyCode: currencyCode)} ',
                border: const OutlineInputBorder(),
              ),
              keyboardType: const TextInputType.numberWithOptions(
                decimal: true,
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            InkWell(
              onTap: _selectDeadline,
              child: InputDecorator(
                decoration: const InputDecoration(
                  labelText: 'Deadline (Optional)',
                  border: OutlineInputBorder(),
                  suffixIcon: Icon(Icons.calendar_today),
                ),
                child: Text(
                  _deadline != null
                      ? '${_deadline!.month}/${_deadline!.day}/${_deadline!.year}'
                      : 'No deadline',
                  style: TextStyle(
                    color: _deadline != null
                        ? null
                        : Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            const Divider(),
            Text(
              'Savings Calculator (Optional)',
              style: Theme.of(
                context,
              ).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              'Set a return rate and duration to see your required monthly contribution.',
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: AppSpacing.sm + AppSpacing.xs),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _rateController,
                    decoration: const InputDecoration(
                      labelText: 'Annual Return (%)',
                      border: OutlineInputBorder(),
                      suffixText: '%',
                    ),
                    keyboardType: TextInputType.number,
                  ),
                ),
                const SizedBox(width: AppSpacing.sm + AppSpacing.xs),
                Expanded(
                  child: TextField(
                    controller: _yearsController,
                    decoration: const InputDecoration(
                      labelText: 'Duration (Years)',
                      border: OutlineInputBorder(),
                      suffixText: 'yr',
                    ),
                    keyboardType: TextInputType.number,
                  ),
                ),
              ],
            ),
            if (_calculatedMonthly != null) ...[
              const SizedBox(height: AppSpacing.sm + AppSpacing.xs),
              SavingsMonthlyContributionCard(
                calculatedMonthly: _calculatedMonthly!,
                currencyCode: currencyCode,
                summaryText: _buildSummaryText(),
              ),
            ],
            const SizedBox(height: AppSpacing.md),
            const Divider(),
            SavingsGoalStylePickers(
              availableIcons: _availableIcons,
              availableColors: _availableColors,
              selectedIcon: _selectedIcon,
              selectedColor: _selectedColor,
              onIconSelected: (icon) => setState(() => _selectedIcon = icon),
              onColorSelected: (color) =>
                  setState(() => _selectedColor = color),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: _isValid ? _handleSave : null,
          child: const Text('Save'),
        ),
      ],
    );
  }

  String _buildSummaryText() {
    final target = double.tryParse(_targetAmountController.text) ?? 0;
    final rate = double.tryParse(_rateController.text) ?? 0;
    final years = int.tryParse(_yearsController.text) ?? 0;
    final currencyCode = context
        .read<SettingsBloc>()
        .state
        .settings
        .currencyCode;
    return 'To reach ${CurrencyFormatter.format(target, currencyCode: currencyCode)} in $years years at ${rate.toStringAsFixed(1)}% APY';
  }

  bool get _isValid {
    if (_nameController.text.trim().isEmpty) return false;
    final amount = double.tryParse(_targetAmountController.text);
    return amount != null && amount > 0;
  }

  Future<void> _selectDeadline() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: _deadline ?? now.add(const Duration(days: 30)),
      firstDate: now,
      lastDate: now.add(const Duration(days: 3650)),
    );
    if (picked != null) {
      setState(() => _deadline = picked);
    }
  }

  void _handleSave() {
    widget.onSave(
      _nameController.text.trim(),
      double.parse(_targetAmountController.text),
      _deadline,
      null,
      _selectedIcon,
      _selectedColor,
    );
    Navigator.of(context).pop();
  }
}
