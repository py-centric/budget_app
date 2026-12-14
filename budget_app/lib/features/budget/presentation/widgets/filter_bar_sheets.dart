import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../../settings/presentation/bloc/settings_bloc.dart';
import '../../../../core/utils/currency_formatter.dart';
import '../../../../core/widgets/adaptive_segmented_control.dart';
import 'filter_models.dart';

class FilterActionChipButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool isActive;
  final VoidCallback onPressed;

  const FilterActionChipButton({
    super.key,
    required this.icon,
    required this.label,
    this.isActive = false,
    required this.onPressed,
  });

  @override
  Widget build(BuildContext context) {
    return Badge(
      isLabelVisible: isActive,
      child: OutlinedButton.icon(
        onPressed: onPressed,
        icon: Icon(icon, size: 18),
        label: Text(label),
      ),
    );
  }
}

class AmountFilterSheet extends StatefulWidget {
  final AmountFilter? initialValue;
  final ValueChanged<AmountFilter?> onChanged;

  const AmountFilterSheet({
    super.key,
    this.initialValue,
    required this.onChanged,
  });

  @override
  State<AmountFilterSheet> createState() => _AmountFilterSheetState();
}

class _AmountFilterSheetState extends State<AmountFilterSheet> {
  late AmountOperator _selectedOperator;
  late TextEditingController _valueController;

  @override
  void initState() {
    super.initState();
    _selectedOperator =
        widget.initialValue?.operator ?? AmountOperator.lessThan;
    _valueController = TextEditingController(
      text: widget.initialValue?.value.toString() ?? '',
    );
  }

  @override
  void dispose() {
    _valueController.dispose();
    super.dispose();
  }

  void _updateFilter() {
    final valueText = _valueController.text.trim();
    if (valueText.isEmpty) {
      widget.onChanged(null);
      return;
    }
    final value = double.tryParse(valueText);
    if (value != null && value >= 0) {
      widget.onChanged(AmountFilter(operator: _selectedOperator, value: value));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Text(
                'Amount Filter',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const Spacer(),
              IconButton(
                icon: const Icon(Icons.close),
                onPressed: () => Navigator.pop(context),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                flex: 2,
                child: DropdownButtonFormField<AmountOperator>(
                  initialValue: _selectedOperator,
                  decoration: InputDecoration(
                    labelText: 'Amount',
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(8),
                    ),
                    contentPadding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 8,
                    ),
                  ),
                  items: AmountOperator.values.map((op) {
                    return DropdownMenuItem(
                      value: op,
                      child: Text('${op.symbol} ${op.label}'),
                    );
                  }).toList(),
                  onChanged: (op) {
                    if (op != null) {
                      setState(() => _selectedOperator = op);
                      _updateFilter();
                    }
                  },
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                flex: 3,
                child: TextField(
                  controller: _valueController,
                  decoration: InputDecoration(
                    labelText: 'Value',
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(8),
                    ),
                    contentPadding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 8,
                    ),
                  ),
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  inputFormatters: [
                    FilteringTextInputFormatter.allow(
                      RegExp(r'^\d*\.?\d{0,2}'),
                    ),
                  ],
                  onChanged: (_) => _updateFilter(),
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              if (widget.initialValue != null ||
                  _valueController.text.isNotEmpty)
                TextButton(
                  onPressed: () {
                    widget.onChanged(null);
                    Navigator.pop(context);
                  },
                  child: const Text('Clear'),
                ),
              const SizedBox(width: 8),
              FilledButton(
                onPressed: () => Navigator.pop(context),
                child: const Text('Done'),
              ),
            ],
          ),
          const SizedBox(height: 16),
        ],
      ),
    );
  }
}

class SortGroupSheet extends StatefulWidget {
  final SortField initialSortField;
  final SortOrder initialSortOrder;
  final GroupMode initialGroupMode;
  final void Function(SortField, SortOrder, GroupMode) onChanged;

  const SortGroupSheet({
    super.key,
    required this.initialSortField,
    required this.initialSortOrder,
    required this.initialGroupMode,
    required this.onChanged,
  });

  @override
  State<SortGroupSheet> createState() => _SortGroupSheetState();
}

class _SortGroupSheetState extends State<SortGroupSheet> {
  late SortField _sortField;
  late SortOrder _sortOrder;
  late GroupMode _groupMode;

  @override
  void initState() {
    super.initState();
    _sortField = widget.initialSortField;
    _sortOrder = widget.initialSortOrder;
    _groupMode = widget.initialGroupMode;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: EdgeInsets.only(
        bottom: MediaQuery.of(context).viewInsets.bottom,
        left: 16,
        right: 16,
        top: 16,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Text('Sort & Group', style: theme.textTheme.titleLarge),
              const Spacer(),
              IconButton(
                icon: const Icon(Icons.close),
                onPressed: () => Navigator.pop(context),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Text(
            'Sort by',
            style: theme.textTheme.titleSmall?.copyWith(
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 8),
          AdaptiveSegmentedControl<SortField>(
            segments: SortField.values.map((f) {
              return AdaptiveSegment(
                value: f,
                label: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(f.icon, size: 18),
                    const SizedBox(width: 4),
                    Text(f.label),
                  ],
                ),
                semanticsLabel: f.label,
              );
            }).toList(),
            selected: _sortField,
            onChanged: (value) => setState(() => _sortField = value!),
          ),
          const SizedBox(height: 8),
          AdaptiveSegmentedControl<SortOrder>(
            segments: SortOrder.values.map((o) {
              return AdaptiveSegment(
                value: o,
                label: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(o.icon, size: 18),
                    const SizedBox(width: 4),
                    Text(o.label),
                  ],
                ),
                semanticsLabel: o.label,
              );
            }).toList(),
            selected: _sortOrder,
            onChanged: (value) => setState(() => _sortOrder = value!),
          ),
          const SizedBox(height: 20),
          Text(
            'Group by',
            style: theme.textTheme.titleSmall?.copyWith(
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 8),
          AdaptiveSegmentedControl<GroupMode>(
            segments: GroupMode.values.map((g) {
              return AdaptiveSegment(
                value: g,
                label: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(g.icon, size: 18),
                    const SizedBox(width: 4),
                    Text(g.label),
                  ],
                ),
                semanticsLabel: g.label,
              );
            }).toList(),
            selected: _groupMode,
            onChanged: (value) => setState(() => _groupMode = value!),
          ),
          const SizedBox(height: 20),
          Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              TextButton(
                onPressed: () {
                  widget.onChanged(
                    SortField.date,
                    SortOrder.descending,
                    GroupMode.category,
                  );
                  Navigator.pop(context);
                },
                child: const Text('Reset'),
              ),
              const SizedBox(width: 8),
              FilledButton(
                onPressed: () {
                  widget.onChanged(_sortField, _sortOrder, _groupMode);
                  Navigator.pop(context);
                },
                child: const Text('Apply'),
              ),
            ],
          ),
          const SizedBox(height: 16),
        ],
      ),
    );
  }
}

class FilterListHeader extends StatelessWidget {
  final String title;
  final int count;
  final double total;
  final bool isFiltered;
  final int totalCount;
  final String? currencyCode;

  const FilterListHeader({
    super.key,
    required this.title,
    required this.count,
    required this.total,
    this.isFiltered = false,
    this.totalCount = 0,
    this.currencyCode,
  });

  @override
  Widget build(BuildContext context) {
    final code =
        currencyCode ??
        context.watch<SettingsBloc>().state.settings.currencyCode;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            isFiltered ? '$title ($count of $totalCount)' : title,
            style: Theme.of(
              context,
            ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold),
          ),
          Text(
            CurrencyFormatter.format(total, currencyCode: code),
            style: Theme.of(
              context,
            ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold),
          ),
        ],
      ),
    );
  }
}
