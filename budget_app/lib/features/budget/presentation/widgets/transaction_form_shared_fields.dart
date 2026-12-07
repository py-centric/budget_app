import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../../../features/accounts/domain/entities/account.dart';
import '../../domain/entities/recurring_transaction.dart';

/// Shared split-transaction button or active split status banner.
class TransactionSplitSection extends StatelessWidget {
  final bool isSplit;
  final int splitCount;
  final VoidCallback onShowSplitDialog;
  final VoidCallback onCancelSplit;

  const TransactionSplitSection({
    super.key,
    required this.isSplit,
    required this.splitCount,
    required this.onShowSplitDialog,
    required this.onCancelSplit,
  });

  @override
  Widget build(BuildContext context) {
    final splitColor = Theme.of(context).colorScheme.tertiary;
    if (!isSplit) {
      return OutlinedButton.icon(
        onPressed: onShowSplitDialog,
        icon: const Icon(Icons.call_split, size: 18),
        label: const Text('Split Transaction'),
      );
    }
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: splitColor.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: splitColor.withValues(alpha: 0.3)),
      ),
      child: Row(
        children: [
          Icon(Icons.check_circle, color: splitColor, size: 20),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              'Split into $splitCount categories',
              style: TextStyle(color: splitColor),
            ),
          ),
          TextButton(
            onPressed: onCancelSplit,
            child: const Text('Cancel'),
          ),
        ],
      ),
    );
  }
}

/// Shared optional account selector dropdown for transaction forms.
class TransactionAccountDropdown extends StatelessWidget {
  final Key dropdownKey;
  final String? selectedAccountId;
  final List<Account> availableAccounts;
  final ValueChanged<String?> onChanged;

  const TransactionAccountDropdown({
    super.key,
    required this.dropdownKey,
    required this.selectedAccountId,
    required this.availableAccounts,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return DropdownButtonFormField<String?>(
      key: dropdownKey,
      initialValue: selectedAccountId,
      decoration: InputDecoration(
        labelText: 'Account (optional)',
        prefixIcon: Icon(
          Icons.account_balance,
          color: Theme.of(context).colorScheme.secondary,
        ),
      ),
      items: [
        const DropdownMenuItem<String?>(
          value: null,
          child: Text('None (Unassigned)'),
        ),
        ...availableAccounts.map(
          (acc) => DropdownMenuItem<String?>(
            value: acc.id,
            child: Row(
              children: [
                Text(acc.name),
                const SizedBox(width: 8),
                Text(
                  '(${acc.type.displayName})',
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.outline,
                    fontSize: 12,
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
      onChanged: onChanged,
    );
  }
}

/// Shared recurring transaction toggle, interval/unit inputs, and end-date selector.
class TransactionRecurrenceSection extends StatelessWidget {
  final bool isRecurring;
  final ValueChanged<bool> onRecurringChanged;
  final TextEditingController intervalController;
  final RecurrenceUnit selectedUnit;
  final ValueChanged<RecurrenceUnit> onUnitChanged;
  final DateTime selectedDate;
  final DateTime? endDate;
  final ValueChanged<DateTime?> onEndDateChanged;

  const TransactionRecurrenceSection({
    super.key,
    required this.isRecurring,
    required this.onRecurringChanged,
    required this.intervalController,
    required this.selectedUnit,
    required this.onUnitChanged,
    required this.selectedDate,
    required this.endDate,
    required this.onEndDateChanged,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          title: const Text('Recurring Transaction'),
          value: isRecurring,
          onChanged: onRecurringChanged,
        ),
        if (isRecurring) ...[
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                flex: 1,
                child: TextFormField(
                  controller: intervalController,
                  decoration: const InputDecoration(labelText: 'Every'),
                  keyboardType: TextInputType.number,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                  validator: (value) {
                    if (isRecurring && (value == null || value.isEmpty)) {
                      return 'Required';
                    }
                    return null;
                  },
                ),
              ),
              const SizedBox(width: 16),
              Expanded(
                flex: 2,
                child: DropdownButtonFormField<RecurrenceUnit>(
                  initialValue: selectedUnit,
                  decoration: const InputDecoration(labelText: 'Unit'),
                  items: RecurrenceUnit.values.map((unit) {
                    return DropdownMenuItem(
                      value: unit,
                      child: Text(
                        unit.toString().split('.').last.toUpperCase(),
                      ),
                    );
                  }).toList(),
                  onChanged: (value) {
                    if (value != null) {
                      onUnitChanged(value);
                    }
                  },
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: const Icon(Icons.event_busy),
            title: Text(
              endDate == null
                  ? 'No End Date (Never expires)'
                  : 'End Date: ${endDate!.toLocal().toString().split(' ')[0]}',
            ),
            trailing: endDate != null
                ? IconButton(
                    icon: const Icon(Icons.clear),
                    onPressed: () => onEndDateChanged(null),
                  )
                : null,
            onTap: () async {
              final picked = await showDatePicker(
                context: context,
                initialDate: endDate ?? selectedDate,
                firstDate: selectedDate,
                lastDate: DateTime(2100),
              );
              if (picked != null) {
                onEndDateChanged(picked);
              }
            },
          ),
        ],
      ],
    );
  }
}
