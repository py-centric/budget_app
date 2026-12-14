import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../../core/utils/currency_formatter.dart';
import '../../../../core/utils/math_expression_parser.dart';
import '../../../../features/settings/presentation/bloc/settings_bloc.dart';
import '../../../../features/accounts/domain/entities/account.dart';
import '../../../../features/accounts/presentation/bloc/account_bloc.dart';
import '../../../../features/accounts/presentation/bloc/account_state.dart';
import '../../domain/entities/category.dart';
import '../../domain/entities/recurring_transaction.dart';
import 'split_transaction_dialog.dart';
import 'transaction_form_shared_fields.dart';

class IncomeForm extends StatefulWidget {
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
    String? accountId,
  })
  onSubmit;

  const IncomeForm({
    super.key,
    required this.onSubmit,
    required this.categories,
    this.accounts,
  });

  @override
  State<IncomeForm> createState() => _IncomeFormState();
}

class _IncomeFormState extends State<IncomeForm> {
  final _formKey = GlobalKey<FormState>();
  final _amountController = TextEditingController();
  final _descriptionController = TextEditingController();
  final _intervalController = TextEditingController(text: '1');
  String? _selectedCategoryId;
  String? _selectedAccountId;
  DateTime _selectedDate = DateTime(
    DateTime.now().year,
    DateTime.now().month,
    1,
  );
  bool _isRecurring = false;
  bool _isPotential = false;
  RecurrenceUnit _selectedUnit = RecurrenceUnit.months;
  DateTime? _endDate;
  List<SplitItem>? _splits;
  bool _isSplit = false;

  @override
  void initState() {
    super.initState();
    if (widget.categories.isNotEmpty) {
      _selectedCategoryId = widget.categories.first.id;
    }
  }

  @override
  void dispose() {
    _amountController.dispose();
    _descriptionController.dispose();
    _intervalController.dispose();
    super.dispose();
  }

  void _submit() {
    if (_formKey.currentState!.validate()) {
      final amount = MathExpressionParser.evaluate(_amountController.text);
      if (amount != null && amount > 0) {
        if (_isSplit && _splits != null && _splits!.isNotEmpty) {
          widget.onSubmit(
            '',
            amount,
            _selectedCategoryId ?? widget.categories.first.id,
            _descriptionController.text.isEmpty
                ? null
                : _descriptionController.text,
            _selectedDate,
            isRecurring: _isRecurring,
            interval: _isRecurring
                ? int.tryParse(_intervalController.text)
                : null,
            unit: _isRecurring ? _selectedUnit : null,
            endDate: _isRecurring ? _endDate : null,
            isPotential: _isPotential,
            splits: _splits,
            accountId: _selectedAccountId,
          );
        } else if (_selectedCategoryId != null) {
          widget.onSubmit(
            '',
            amount,
            _selectedCategoryId!,
            _descriptionController.text.isEmpty
                ? null
                : _descriptionController.text,
            _selectedDate,
            isRecurring: _isRecurring,
            interval: _isRecurring
                ? int.tryParse(_intervalController.text)
                : null,
            unit: _isRecurring ? _selectedUnit : null,
            endDate: _isRecurring ? _endDate : null,
            isPotential: _isPotential,
            accountId: _selectedAccountId,
          );
        }
        _amountController.clear();
        _descriptionController.clear();
        setState(() {
          _selectedDate = DateTime(
            DateTime.now().year,
            DateTime.now().month,
            1,
          );
          _selectedAccountId = null;
          _isRecurring = false;
          _isPotential = false;
          _endDate = null;
          _intervalController.text = '1';
          _isSplit = false;
          _splits = null;
        });
      }
    }
  }

  List<Account> _resolveAccounts(BuildContext context) {
    if (widget.accounts != null) {
      return widget.accounts!;
    }
    try {
      final accountState = context.read<AccountBloc>().state;
      if (accountState is AccountLoaded) {
        return accountState.accounts;
      }
    } catch (_) {}
    return <Account>[];
  }

  void _showSplitDialog() {
    final amount = MathExpressionParser.evaluate(_amountController.text);
    if (amount == null || amount <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter an amount first')),
      );
      return;
    }
    showDialog(
      context: context,
      builder: (context) => SplitTransactionDialog(
        totalAmount: amount,
        categories: widget.categories,
        existingSplits: _splits,
        onSave: (splits) {
          setState(() {
            _splits = splits;
            _isSplit = splits.isNotEmpty;
            if (_isSplit) {
              _selectedCategoryId = splits.first.categoryId;
            }
          });
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final availableAccounts = _resolveAccounts(context);

    return Card(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(16.0),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Add Income',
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
              DropdownButtonFormField<String>(
                initialValue: _selectedCategoryId,
                decoration: const InputDecoration(labelText: 'Category'),
                items: widget.categories.map((category) {
                  return DropdownMenuItem(
                    value: category.id,
                    child: Text(category.name),
                  );
                }).toList(),
                onChanged: (value) {
                  setState(() => _selectedCategoryId = value);
                },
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
                onCancelSplit: () {
                  setState(() {
                    _isSplit = false;
                    _splits = null;
                  });
                },
              ),
              const SizedBox(height: 12),
              TransactionAccountDropdown(
                dropdownKey: const Key('income_account_dropdown'),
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
                  final picked = await showDatePicker(
                    context: context,
                    initialDate: _selectedDate,
                    firstDate: DateTime(2000),
                    lastDate: DateTime(2100),
                  );
                  if (picked != null) {
                    setState(() => _selectedDate = picked);
                  }
                },
              ),
              const Divider(),
              SwitchListTile.adaptive(
                contentPadding: EdgeInsets.zero,
                title: const Text('Pending / Expected Income (Planned)'),
                subtitle: const Text('Keep as expected until received'),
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
                icon: const Icon(Icons.add),
                label: const Text('Add Income'),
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
