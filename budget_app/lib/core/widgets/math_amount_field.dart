import 'package:material_ui/material_ui.dart';
import '../theme/app_theme.dart';
import '../utils/math_expression_evaluator.dart';
import '../utils/money_units.dart';

/// Text input field supporting inline arithmetic expressions (e.g. 120+45*2).
class MathAmountField extends StatefulWidget {
  final TextEditingController controller;
  final String labelText;
  final String currencyCode;
  final ValueChanged<int>? onResolvedCents;
  final FormFieldValidator<String>? validator;

  const MathAmountField({
    super.key,
    required this.controller,
    required this.labelText,
    this.currencyCode = 'USD',
    this.onResolvedCents,
    this.validator,
  });

  @override
  State<MathAmountField> createState() => _MathAmountFieldState();
}

class _MathAmountFieldState extends State<MathAmountField> {
  int? _previewCents;

  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_onChanged);
  }

  @override
  void dispose() {
    widget.controller.removeListener(_onChanged);
    super.dispose();
  }

  void _onChanged() {
    final text = widget.controller.text.trim();
    final hasOp = RegExp(r'[+\-*/()]').hasMatch(text);
    final evaluated = hasOp
        ? MathExpressionEvaluator.evaluateToCents(text)
        : null;
    if (evaluated != _previewCents) {
      setState(() => _previewCents = evaluated);
    }
  }

  void _applyEvaluation() {
    final cents = _previewCents;
    if (cents == null) return;
    final formatted = MoneyUnits.fromCents(cents).toStringAsFixed(2);
    widget.controller.text = formatted;
    widget.controller.selection = TextSelection.collapsed(
      offset: formatted.length,
    );
    widget.onResolvedCents?.call(cents);
    setState(() => _previewCents = null);
  }

  @override
  Widget build(BuildContext context) {
    final preview = _previewCents;
    return Semantics(
      label: widget.labelText,
      child: TextFormField(
        controller: widget.controller,
        validator: widget.validator,
        style: const TextStyle(fontFeatures: AppTheme.tabularFigures),
        decoration: InputDecoration(
          labelText: widget.labelText,
          helperText: preview != null
              ? 'Evaluates to ${MoneyUnits.formatCents(preview, widget.currencyCode)}'
              : 'Supports arithmetic expressions (e.g. 120 + 45 * 2)',
          suffixIcon: preview != null
              ? ConstrainedBox(
                  constraints: const BoxConstraints(
                    minWidth: 48,
                    minHeight: 48,
                  ),
                  child: IconButton(
                    tooltip: 'Apply calculated total',
                    icon: const Icon(Icons.calculate_outlined),
                    onPressed: _applyEvaluation,
                  ),
                )
              : null,
        ),
      ),
    );
  }
}
