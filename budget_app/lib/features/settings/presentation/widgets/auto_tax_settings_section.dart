import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/features/settings/domain/entities/user_settings.dart';
import 'package:budget_app/features/settings/presentation/bloc/settings_bloc.dart';
import 'package:budget_app/features/tax_estimation/domain/usecases/auto_tax_engine.dart';

class AutoTaxSettingsSection extends StatelessWidget {
  const AutoTaxSettingsSection({super.key});

  void _update(BuildContext context, AutoTaxSettings next) {
    context.read<SettingsBloc>().add(UpdateAutoTaxSettingsEvent(next));
  }

  @override
  Widget build(BuildContext context) {
    return BlocBuilder<SettingsBloc, SettingsState>(
      builder: (context, state) {
        final tax = state.settings.autoTax;
        return Card(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Auto-Tax, VAT & Business PAYE',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: AppSpacing.xs),
                Text(
                  'Automatically create linked SARS VAT, Provisional Tax, and PAYE/UIF/SDL expenses.',
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                SwitchListTile.adaptive(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('VAT Registered / Auto-VAT'),
                  subtitle: Text(
                    'Current rate: ${AutoTaxEngine.formatBpsPct(tax.vatRateBps)} (${tax.vatInclusive ? "Inclusive" : "Exclusive"})',
                  ),
                  value: tax.autoVatEnabled,
                  onChanged: (v) =>
                      _update(context, tax.copyWith(autoVatEnabled: v)),
                ),
                DropdownButtonFormField<bool>(
                  initialValue: tax.vatInclusive,
                  decoration: const InputDecoration(
                    labelText: 'Default VAT Basis',
                    border: OutlineInputBorder(),
                  ),
                  items: const [
                    DropdownMenuItem(
                      value: true,
                      child: Text('VAT Inclusive (extract from gross)'),
                    ),
                    DropdownMenuItem(
                      value: false,
                      child: Text('VAT Exclusive (add on top of net)'),
                    ),
                  ],
                  onChanged: (v) {
                    if (v != null) {
                      _update(context, tax.copyWith(vatInclusive: v));
                    }
                  },
                ),
                const SizedBox(height: AppSpacing.md),
                DropdownButtonFormField<int>(
                  initialValue: tax.vatRateBps,
                  decoration: const InputDecoration(
                    labelText: 'VAT Rate (%)',
                    border: OutlineInputBorder(),
                  ),
                  items: const [
                    DropdownMenuItem(value: 0, child: Text('0% (Zero-rated)')),
                    DropdownMenuItem(value: 1500, child: Text('15% (SA SARS)')),
                    DropdownMenuItem(value: 1550, child: Text('15.5%')),
                    DropdownMenuItem(value: 1600, child: Text('16%')),
                    DropdownMenuItem(value: 2000, child: Text('20% (UK HMRC)')),
                  ],
                  onChanged: (v) {
                    if (v != null) {
                      _update(context, tax.copyWith(vatRateBps: v));
                    }
                  },
                ),
                const SizedBox(height: AppSpacing.md),
                DropdownButtonFormField<int>(
                  initialValue: tax.incomeTaxReserveBps,
                  decoration: const InputDecoration(
                    labelText: 'Income / Provisional Tax Reserve (%)',
                    border: OutlineInputBorder(),
                  ),
                  items: const [
                    DropdownMenuItem(value: 0, child: Text('0% (Disabled)')),
                    DropdownMenuItem(value: 1800, child: Text('18%')),
                    DropdownMenuItem(value: 2600, child: Text('26%')),
                    DropdownMenuItem(
                      value: 2700,
                      child: Text('27% (SA CIT standard)'),
                    ),
                    DropdownMenuItem(value: 3100, child: Text('31%')),
                  ],
                  onChanged: (v) {
                    if (v != null) {
                      _update(context, tax.copyWith(incomeTaxReserveBps: v));
                    }
                  },
                ),
                SwitchListTile.adaptive(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Track Input VAT credits on expenses'),
                  value: tax.trackInputVat,
                  onChanged: (v) =>
                      _update(context, tax.copyWith(trackInputVat: v)),
                ),
                SwitchListTile.adaptive(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Business Salary PAYE Calculator'),
                  subtitle: const Text(
                    'Show SARS PAYE, UIF & SDL on salary expense entries',
                  ),
                  value: tax.businessPayeEnabled,
                  onChanged: (v) =>
                      _update(context, tax.copyWith(businessPayeEnabled: v)),
                ),
                SwitchListTile.adaptive(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Include 1% Employer SDL Levy'),
                  value: tax.includeEmployerSdl,
                  onChanged: (v) =>
                      _update(context, tax.copyWith(includeEmployerSdl: v)),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}
