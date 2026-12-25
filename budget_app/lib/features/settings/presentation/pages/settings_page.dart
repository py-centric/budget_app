import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/core/widgets/color_picker_field.dart';
import 'package:budget_app/core/feature_flags/presentation/widgets/edition_selector_tile.dart';
import 'package:budget_app/shared/widgets/adaptive_workspace_shell.dart';
import 'package:budget_app/shared/widgets/branding_footer.dart';
import '../../../app_lock/presentation/bloc/app_lock_bloc.dart';
import '../../../backup/domain/services/backup_service.dart';
import '../../../backup/presentation/bloc/backup_bloc.dart';
import '../../../budget/presentation/bloc/budget_bloc.dart';
import '../bloc/settings_bloc.dart';
import '../widgets/auto_tax_settings_section.dart';
import '../widgets/settings_sections.dart';

class SettingsPage extends StatelessWidget {
  const SettingsPage({super.key});

  BackupService _resolveBackupService(BuildContext context) {
    try {
      return context.read<BackupService>();
    } catch (_) {
      return const FallbackBackupService();
    }
  }

  @override
  Widget build(BuildContext context) {
    return AdaptiveWorkspaceShell(
      selectedIndex: 4,
      appBar: AppBar(title: const Text('Settings')),
      body: BlocBuilder<SettingsBloc, SettingsState>(
        builder: (context, state) {
          return ListView(
            padding: const EdgeInsets.all(AppSpacing.md),
            children: [
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Currency',
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      Text(
                        'Select your preferred currency for formatting values.',
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(height: 16),
                      DropdownButtonFormField<String>(
                        initialValue: state.settings.currencyCode,
                        decoration: const InputDecoration(
                          labelText: 'Currency Code',
                          border: OutlineInputBorder(),
                        ),
                        items: const [
                          DropdownMenuItem(
                            value: 'USD',
                            child: Text('USD - US Dollar (\$)'),
                          ),
                          DropdownMenuItem(
                            value: 'EUR',
                            child: Text('EUR - Euro (€)'),
                          ),
                          DropdownMenuItem(
                            value: 'GBP',
                            child: Text('GBP - British Pound (£)'),
                          ),
                          DropdownMenuItem(
                            value: 'JPY',
                            child: Text('JPY - Japanese Yen (¥)'),
                          ),
                          DropdownMenuItem(
                            value: 'CAD',
                            child: Text('CAD - Canadian Dollar (\$)'),
                          ),
                          DropdownMenuItem(
                            value: 'AUD',
                            child: Text('AUD - Australian Dollar (\$)'),
                          ),
                          DropdownMenuItem(
                            value: 'CNY',
                            child: Text('CNY - Chinese Yuan (¥)'),
                          ),
                          DropdownMenuItem(
                            value: 'INR',
                            child: Text('INR - Indian Rupee (₹)'),
                          ),
                          DropdownMenuItem(
                            value: 'BRL',
                            child: Text('BRL - Brazilian Real (R\$)'),
                          ),
                          DropdownMenuItem(
                            value: 'PLN',
                            child: Text('PLN - Polish Złoty (zł)'),
                          ),
                          DropdownMenuItem(
                            value: 'ZAR',
                            child: Text('ZAR - South African Rand (R)'),
                          ),
                          DropdownMenuItem(
                            value: 'NGN',
                            child: Text('NGN - Nigerian Naira (₦)'),
                          ),
                          DropdownMenuItem(
                            value: 'EGP',
                            child: Text('EGP - Egyptian Pound (E£)'),
                          ),
                          DropdownMenuItem(
                            value: 'KES',
                            child: Text('KES - Kenyan Shilling (KSh)'),
                          ),
                          DropdownMenuItem(
                            value: 'GHS',
                            child: Text('GHS - Ghanaian Cedi (GH₵)'),
                          ),
                          DropdownMenuItem(
                            value: 'MAD',
                            child: Text('MAD - Moroccan Dirham (MAD)'),
                          ),
                        ],
                        onChanged: (value) {
                          if (value != null) {
                            context.read<SettingsBloc>().add(
                              UpdateCurrencyEvent(value),
                            );
                          }
                        },
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Appearance',
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      Text(
                        'Choose between Light, Dark, OLED, High Contrast, or System Default themes.',
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(height: 16),
                      DropdownButtonFormField<String>(
                        initialValue: state.settings.themeMode,
                        decoration: const InputDecoration(
                          labelText: 'Theme Mode',
                          border: OutlineInputBorder(),
                        ),
                        items: const [
                          DropdownMenuItem(
                            value: 'system',
                            child: Text('System Default'),
                          ),
                          DropdownMenuItem(
                            value: 'light',
                            child: Text('Light'),
                          ),
                          DropdownMenuItem(value: 'dark', child: Text('Dark')),
                          DropdownMenuItem(
                            value: 'oled',
                            child: Text('OLED (Pure Black)'),
                          ),
                          DropdownMenuItem(
                            value: 'high_contrast',
                            child: Text('High Contrast (WCAG AA/AAA)'),
                          ),
                        ],
                        onChanged: (value) {
                          if (value != null) {
                            context.read<SettingsBloc>().add(
                              UpdateThemeEvent(value),
                            );
                          }
                        },
                      ),
                      const SizedBox(height: AppSpacing.lg),
                      ColorPickerField(
                        label: 'Accent Color',
                        selectedColor: Color(state.settings.seedColor),
                        onColorSelected: (color) {
                          context.read<SettingsBloc>().add(
                            UpdateSeedColorEvent(color.toARGB32()),
                          );
                        },
                      ),
                      const SizedBox(height: AppSpacing.lg),
                      ColorPickerField(
                        label: 'Income Color',
                        selectedColor: Color(state.settings.incomeColor),
                        onColorSelected: (color) {
                          context.read<SettingsBloc>().add(
                            UpdateIncomeColorEvent(color.toARGB32()),
                          );
                        },
                      ),
                      const SizedBox(height: AppSpacing.lg),
                      ColorPickerField(
                        label: 'Expense Color',
                        selectedColor: Color(state.settings.expenseColor),
                        onColorSelected: (color) {
                          context.read<SettingsBloc>().add(
                            UpdateExpenseColorEvent(color.toARGB32()),
                          );
                        },
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              const AutoTaxSettingsSection(),
              const SizedBox(height: AppSpacing.md),
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(AppSpacing.md),
                  child: EditionSelectorTile(),
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              BlocProvider.value(
                value: context.read<AppLockBloc>(),
                child: const AppLockSettingsSection(),
              ),
              const SizedBox(height: AppSpacing.md),
              BlocProvider(
                create: (ctx) =>
                    BackupBloc(backupService: _resolveBackupService(ctx)),
                child: const BackupSettingsSection(),
              ),
              const SizedBox(height: AppSpacing.md),
              BlocProvider.value(
                value: context.read<BudgetBloc>(),
                child: const FactoryResetSettingsSection(),
              ),
              const BrandingFooter(),
            ],
          );
        },
      ),
    );
  }
}
