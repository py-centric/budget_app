import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/widgets/adaptive_date_picker.dart';
import 'package:intl/intl.dart';
import '../../../../core/utils/currency_formatter.dart';
import '../../../../core/utils/math_expression_parser.dart';
import 'package:budget_app/features/settings/domain/entities/user_settings.dart'
    as app_settings;
import 'package:budget_app/features/tax_estimation/domain/usecases/auto_tax_engine.dart';
import '../../../../features/settings/presentation/bloc/settings_bloc.dart';
import '../../../../features/accounts/domain/entities/account.dart';
import '../../../../features/accounts/presentation/bloc/account_bloc.dart';
import '../../../../features/accounts/presentation/bloc/account_state.dart';
import '../../domain/entities/budget.dart';
import '../../domain/entities/budget_period.dart';
import '../../domain/entities/category.dart';
import '../../domain/entities/income_entry.dart';
import '../../domain/entities/expense_entry.dart';
import '../../domain/entities/recurring_transaction.dart';
import '../bloc/navigation_bloc.dart';
import 'category_dropdown.dart';
import 'split_transaction_dialog.dart';
import 'transaction_form_shared_fields.dart';

class TransactionForm extends StatefulWidget {
  final bool isIncome;
  final List<Category> categories;
  final List<Account>? accounts;
  final Function(
    String id,
    double amount,
    String categoryId,
    String? description,
    DateTime date, {
    bool isRecurring,
    int? interval,
    RecurrenceUnit? unit,
    DateTime? endDate,
    bool isPotential,
    List<SplitItem>? splits,
    String? targetBudgetId,
    String? accountId,
    bool isVatApplicable,
    bool isSalaryPayment,
    double preTaxPension,
    bool isInputVatClaimable,
  })
  onSubmit;
  final dynamic existingEntry;
  final int periodYear;
  final int periodMonth;

  const TransactionForm({
    super.key,
    required this.isIncome,
    required this.categories,
    this.accounts,
    required this.onSubmit,
    this.existingEntry,
    required this.periodYear,
    required this.periodMonth,
  });

  @override
  State<TransactionForm> createState() => _TransactionFormState();
}

class _TransactionFormState extends State<TransactionForm> {
  final _formKey = GlobalKey<FormState>();
  final _amountController = TextEditingController();
  final _descriptionController = TextEditingController();
  final _intervalController = TextEditingController(text: '1');
  final _pensionController = TextEditingController();
  String? _selectedCategoryId;
  String? _selectedAccountId;
  late DateTime _selectedDate;
  bool _isRecurring = false;
  bool _isPotential = false;
  bool _isVatApplicable = false;
  bool _isSalaryPayment = false;
  bool _isInputVatClaimable = false;
  RecurrenceUnit _selectedUnit = RecurrenceUnit.months;
  DateTime? _endDate;
  List<SplitItem>? _splits;
  bool _isSplit = false;

  @override
  void initState() {
    super.initState();
    _selectedDate = DateTime(widget.periodYear, widget.periodMonth, 1);
    final entry = widget.existingEntry;
    if (entry is IncomeEntry) {
      _selectedAccountId = entry.accountId;
      _selectedCategoryId = entry.categoryId;
      _amountController.text = entry.amount.toString();
      _descriptionController.text = entry.description ?? '';
      _selectedDate = entry.date;
      _isPotential = entry.isPotential;
    } else if (entry is ExpenseEntry) {
      _selectedAccountId = entry.accountId;
      _selectedCategoryId = entry.categoryId;
      _amountController.text = entry.amount.toString();
      _descriptionController.text = entry.description ?? '';
      _selectedDate = entry.date;
      _isPotential = entry.isPotential;
    } else {
      final matching = widget.categories
          .where((c) => c.type == _categoryType)
          .toList();
      if (matching.isNotEmpty) _selectedCategoryId = matching.first.id;
    }
  }

  @override
  void dispose() {
    _amountController.dispose();
    _descriptionController.dispose();
    _intervalController.dispose();
    _pensionController.dispose();
    super.dispose();
  }

  String get _title => widget.isIncome ? 'Add Income' : 'Add Expense';

  String get _potentialLabel => widget.isIncome
      ? 'Potential Income (Not Guaranteed)'
      : 'Potential Expense (Not Guaranteed)';

  IconData get _submitIcon => widget.isIncome ? Icons.add : Icons.remove;

  String get _submitLabel => widget.isIncome ? 'Add Income' : 'Add Expense';

  String get _successMessage => widget.isIncome
      ? 'Income added successfully!'
      : 'Expense added successfully!';

  CategoryType get _categoryType =>
      widget.isIncome ? CategoryType.income : CategoryType.expense;

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    final amount = MathExpressionParser.evaluate(_amountController.text);
    if (amount == null || amount <= 0) return;

    String? targetBudgetId;
    if (_selectedDate.year != widget.periodYear ||
        _selectedDate.month != widget.periodMonth) {
      final choice = await _showDateOutsidePeriodDialog();
      if (choice == _DateChoice.cancel) return;
      if (choice == _DateChoice.move && mounted) {
        final newPeriod = BudgetPeriod.fromDate(_selectedDate);
        final newBudgetId = 'default_${newPeriod.year}_${newPeriod.month}';
        targetBudgetId = newBudgetId;
        final navBloc = context.read<NavigationBloc>();
        final budgets = await navBloc.budgetRepository.getBudgetsForPeriod(
          newPeriod,
        );
        if (budgets.isEmpty) {
          await navBloc.budgetRepository.addBudget(
            Budget(
              id: newBudgetId,
              name: 'Main Budget',
              periodMonth: newPeriod.month,
              periodYear: newPeriod.year,
              isActive: true,
            ),
          );
        }
        navBloc.add(ChangePeriod(newPeriod));
      }
    }

    final hasSplits = _isSplit && _splits != null && _splits!.isNotEmpty;
    final effectiveCategoryId = hasSplits
        ? (_selectedCategoryId ?? widget.categories.first.id)
        : _selectedCategoryId;
    if (effectiveCategoryId != null) {
      widget.onSubmit(
        '',
        amount,
        effectiveCategoryId,
        _descriptionController.text.isEmpty
            ? null
            : _descriptionController.text,
        _selectedDate,
        isRecurring: _isRecurring,
        interval: _isRecurring ? int.tryParse(_intervalController.text) : null,
        unit: _isRecurring ? _selectedUnit : null,
        endDate: _isRecurring ? _endDate : null,
        isPotential: _isPotential,
        splits: hasSplits ? _splits : null,
        targetBudgetId: targetBudgetId,
        accountId: _selectedAccountId,
        isVatApplicable: _isVatApplicable,
        isSalaryPayment: _isSalaryPayment,
        preTaxPension: MathExpressionParser.evaluate(_pensionController.text) ?? 0,
        isInputVatClaimable: _isInputVatClaimable,
      );
    }
    if (!mounted) return;
    _amountController.clear();
    _descriptionController.clear();
    _pensionController.clear();
    setState(() {
      _selectedDate = DateTime(widget.periodYear, widget.periodMonth, 1);
      _selectedAccountId = null;
      _isRecurring = false;
      _isPotential = false;
      _isVatApplicable = false;
      _isSalaryPayment = false;
      _isInputVatClaimable = false;
      _endDate = null;
      _intervalController.text = '1';
      _isSplit = false;
      _splits = null;
    });
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(_successMessage)));
  }

  Widget _buildAutoTaxSection(BuildContext context) {
    app_settings.AutoTaxSettings tax = const app_settings.AutoTaxSettings();
    var currencyCode = 'ZAR';
    try {
      final s = context.watch<SettingsBloc>().state.settings;
      tax = s.autoTax;
      currencyCode = s.currencyCode;
    } catch (_) {}

    final amount = MathExpressionParser.evaluate(_amountController.text) ?? 0;
    final amountCents = (amount * 100).round();

    if (widget.isIncome) {
      String? preview;
      if (_isVatApplicable && tax.autoVatEnabled && amountCents > 0) {
        final vat = AutoTaxEngine.calculateVatCents(
          amountCents,
          tax.vatRateBps,
          inclusive: tax.vatInclusive,
        );
        preview =
            'Output VAT (${AutoTaxEngine.formatBpsPct(tax.vatRateBps)}): ${CurrencyFormatter.format(vat.vatCents / 100.0, currencyCode: currencyCode)} | Net: ${CurrencyFormatter.format(vat.netCents / 100.0, currencyCode: currencyCode)}';
      }
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SwitchListTile.adaptive(
            contentPadding: EdgeInsets.zero,
            title: const Text('VAT Applicable (Auto-create SARS VAT expense)'),
            subtitle: Text(
              tax.autoVatEnabled
                  ? '${AutoTaxEngine.formatBpsPct(tax.vatRateBps)} ${tax.vatInclusive ? "Inclusive" : "Exclusive"}'
                  : 'Enable Auto-VAT in Settings to link expenses automatically',
            ),
            value: _isVatApplicable,
            onChanged: (v) => setState(() => _isVatApplicable = v),
          ),
          if (preview != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text(
                preview,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: Theme.of(context).colorScheme.primary,
                ),
              ),
            ),
        ],
      );
    }

    final pension = MathExpressionParser.evaluate(_pensionController.text) ?? 0;
    String? payePreview;
    if (_isSalaryPayment && amountCents > 0) {
      final dummy = ExpenseEntry(
        id: 'preview',
        budgetId: 'preview',
        amount: amount,
        categoryId: 'preview',
        date: _selectedDate,
      );
      final calc = AutoTaxEngine.buildLinkedSalaryPayeExpenses(
        salaryExpense: dummy,
        settings: tax,
        preTaxPensionCents: (pension * 100).round(),
        taxCategoryId: 'preview',
      );
      payePreview =
          'PAYE: ${CurrencyFormatter.format(calc.paye.monthlyIncomeTaxCents / 100.0, currencyCode: currencyCode)} | Emp UIF: ${CurrencyFormatter.format(calc.paye.monthlyEmployeeSocialCents / 100.0, currencyCode: currencyCode)} | Employer Levies: ${CurrencyFormatter.format(calc.paye.monthlyEmployerLeviesCents / 100.0, currencyCode: currencyCode)}';
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          title: const Text('Claim Input VAT credit'),
          value: _isInputVatClaimable,
          onChanged: (v) => setState(() => _isInputVatClaimable = v),
        ),
        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          title: const Text('Business Salary Payment (SARS PAYE)'),
          value: _isSalaryPayment,
          onChanged: (v) => setState(() => _isSalaryPayment = v),
        ),
        if (_isSalaryPayment) ...[
          TextFormField(
            controller: _pensionController,
            decoration: const InputDecoration(
              labelText: 'Pre-Tax Pension / RA Deduction (optional)',
            ),
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            onChanged: (_) => setState(() {}),
          ),
          if (payePreview != null)
            Padding(
              padding: const EdgeInsets.only(top: 6, bottom: 8),
              child: Text(
                payePreview,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: Theme.of(context).colorScheme.primary,
                ),
              ),
            ),
        ],
      ],
    );
  }

  Future<_DateChoice> _showDateOutsidePeriodDialog() async {
    final currentMonthName = DateFormat(
      'MMMM',
    ).format(DateTime(widget.periodYear, widget.periodMonth, 1));
    final entryMonthName = DateFormat('MMMM').format(_selectedDate);
    final formattedDate = DateFormat(
      'EEEE, MMMM d, yyyy',
    ).format(_selectedDate);
    return await showDialog<_DateChoice>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Date Outside Budget Period'),
        content: Text(
          'This entry is dated $formattedDate. It falls outside the current $currentMonthName ${widget.periodYear} budget. Would you like to move it to the $entryMonthName ${_selectedDate.year} budget instead?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, _DateChoice.keep),
            child: Text('Keep in $currentMonthName ${widget.periodYear}'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(context, _DateChoice.move),
            child: Text('Move to $entryMonthName ${_selectedDate.year}'),
          ),
        ],
      ),
    ).then((v) => v ?? _DateChoice.cancel);
  }

  void _showSplitDialog() {
    final amount = MathExpressionParser.evaluate(_amountController.text);
    if (amount == null || amount <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter an amount first')),
      );
      return;
    }

    final filteredCategories = widget.categories
        .where((c) => c.type == _categoryType)
        .toList();
    if (filteredCategories.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            widget.isIncome
                ? 'No income categories available'
                : 'No expense categories available',
          ),
        ),
      );
      return;
    }

    showDialog(
      context: context,
      builder: (context) => SplitTransactionDialog(
        totalAmount: amount,
        categories: filteredCategories,
        existingSplits: _splits,
        onSave: (splits) => setState(() {
          _splits = splits;
          _isSplit = splits.isNotEmpty;
          if (_isSplit) _selectedCategoryId = splits.first.categoryId;
        }),
      ),
    );
  }

  List<Account> _resolveAccounts(BuildContext context) {
    if (widget.accounts != null) return widget.accounts!;
    try {
      final accountState = context.read<AccountBloc>().state;
      if (accountState is AccountLoaded) return accountState.accounts;
    } catch (_) {}
    return <Account>[];
  }

  @override
  Widget build(BuildContext context) {
    final availableAccounts = _resolveAccounts(context);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                _title,
                style: Theme.of(
                  context,
                ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 16),
              BlocBuilder<SettingsBloc, SettingsState>(
                builder: (context, state) {
                  final currencyCode = state.settings.currencyCode;
                  final currencySymbol = CurrencyFormatter.getSymbol(
                    currencyCode: currencyCode,
                  );

                  return TextFormField(
                    controller: _amountController,
                    decoration: InputDecoration(
                      labelText: 'Amount',
                      prefixText: '$currencySymbol ',
                      helperText: 'You can enter math like 10+5*2',
                    ),
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                      signed: false,
                    ),
                    validator: (value) {
                      if (value == null || value.isEmpty) {
                        return 'Please enter an amount';
                      }
                      final parsed = MathExpressionParser.evaluate(value);
                      if (parsed == null || parsed <= 0) {
                        return 'Please enter a valid positive amount or expression';
                      }
                      return null;
                    },
                  );
                },
              ),
              const SizedBox(height: 12),
              CategoryDropdown(
                categories: widget.categories,
                filterType: _categoryType,
                initialValue: _selectedCategoryId,
                labelText: 'Category',
                onChanged: (value) =>
                    setState(() => _selectedCategoryId = value),
                validator: (value) {
                  if ((value == null || value.isEmpty) && !_isSplit) {
                    return 'Please select a category';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 8),
              TransactionSplitSection(
                isSplit: _isSplit,
                splitCount: _splits?.length ?? 0,
                onShowSplitDialog: _showSplitDialog,
                onCancelSplit: () => setState(() {
                  _isSplit = false;
                  _splits = null;
                }),
              ),
              const SizedBox(height: 12),
              TransactionAccountDropdown(
                dropdownKey: const Key('transaction_account_dropdown'),
                selectedAccountId: _selectedAccountId,
                availableAccounts: availableAccounts,
                onChanged: (value) =>
                    setState(() => _selectedAccountId = value),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _descriptionController,
                decoration: const InputDecoration(
                  labelText: 'Description (optional)',
                ),
                maxLength: 200,
              ),
              const SizedBox(height: 12),
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.calendar_today),
                title: Text(
                  'Date: ${_selectedDate.toLocal().toString().split(' ')[0]}',
                ),
                onTap: () async {
                  final picked = await showAdaptiveDatePicker(
                    context: context,
                    initialDate: _selectedDate,
                    firstDate: DateTime(2000),
                    lastDate: DateTime(2100),
                  );
                  if (picked != null) setState(() => _selectedDate = picked);
                },
              ),
              const Divider(),
              _buildAutoTaxSection(context),
              SwitchListTile.adaptive(
                contentPadding: EdgeInsets.zero,
                title: Text(_potentialLabel),
                value: _isPotential,
                onChanged: (value) => setState(() => _isPotential = value),
              ),
              TransactionRecurrenceSection(
                isRecurring: _isRecurring,
                onRecurringChanged: (value) =>
                    setState(() => _isRecurring = value),
                intervalController: _intervalController,
                selectedUnit: _selectedUnit,
                onUnitChanged: (value) => setState(() => _selectedUnit = value),
                selectedDate: _selectedDate,
                endDate: _endDate,
                onEndDateChanged: (value) => setState(() => _endDate = value),
              ),
              const SizedBox(height: 16),
              ElevatedButton.icon(
                onPressed: _submit,
                icon: Icon(_submitIcon),
                label: Text(_submitLabel),
                style: ElevatedButton.styleFrom(
                  padding: const EdgeInsets.symmetric(vertical: 16),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

enum _DateChoice { keep, move, cancel }
