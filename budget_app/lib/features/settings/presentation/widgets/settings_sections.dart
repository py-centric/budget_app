import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:file_picker/file_picker.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/shared/widgets/confirm_action_dialog.dart';
import '../../../app_lock/domain/entities/app_lock_settings.dart';
import '../../../app_lock/presentation/bloc/app_lock_bloc.dart';
import '../../../app_lock/presentation/bloc/app_lock_event.dart';
import '../../../app_lock/presentation/bloc/app_lock_state.dart';
import '../../../app_lock/presentation/widgets/lock_setup_dialog.dart';
import '../../../backup/domain/entities/import_result.dart';
import '../../../backup/domain/services/backup_service.dart';
import '../../../backup/presentation/bloc/backup_bloc.dart';
import '../../../backup/presentation/bloc/backup_event.dart';
import '../../../backup/presentation/bloc/backup_state.dart';
import '../../../budget/presentation/bloc/budget_bloc.dart';
import '../../../budget/presentation/bloc/budget_event.dart';

/// Fallback no-op [BackupService] used when widget tests pump [SettingsPage]
/// without registering [RepositoryProvider<BackupService>].
class FallbackBackupService implements BackupService {
  const FallbackBackupService();

  @override
  Future<String> exportDatabase() async => '';

  @override
  Future<String> getDatabasePath() async => '';

  @override
  Future<ImportResult> importDatabase(String filePath) async =>
      ImportResult.failure('BackupService not configured');

  @override
  Future<void> shareBackup(String filePath) async {}

  @override
  Future<bool> validateBackup(String filePath) async => false;
}

class AppLockSettingsSection extends StatelessWidget {
  const AppLockSettingsSection({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocBuilder<AppLockBloc, AppLockState>(
      builder: (context, state) {
        return Card(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'App Lock',
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                    Switch.adaptive(
                      value: state.settings.isEnabled,
                      onChanged: (value) {
                        if (value) {
                          _showEnableDialog(context, state);
                        } else {
                          _showDisableDialog(context);
                        }
                      },
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),
                Text(
                  state.settings.isEnabled
                      ? 'App is locked with ${state.settings.authMethod == AuthMethod.biometrics ? "biometrics" : "PIN"}'
                      : 'Require authentication to open the app',
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                if (state.settings.isEnabled) ...[
                  const SizedBox(height: AppSpacing.sm),
                  Semantics(
                    button: true,
                    label: state.settings.authMethod == AuthMethod.biometrics
                        ? 'Change authentication method to PIN'
                        : 'Change authentication method to biometrics',
                    child: InkWell(
                      onTap: () => _showChangeMethodDialog(context, state),
                      borderRadius: BorderRadius.circular(4),
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(minHeight: 48),
                        child: Align(
                          alignment: Alignment.centerLeft,
                          child: Text(
                            'Tap to ${state.settings.authMethod == AuthMethod.biometrics ? "change to PIN" : "change to biometrics"}',
                            style: TextStyle(
                              color: Theme.of(context).colorScheme.primary,
                              fontSize: 12,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }

  void _showEnableDialog(BuildContext context, AppLockState state) {
    showDialog(
      context: context,
      builder: (dialogContext) => LockSetupDialog(
        isBiometricAvailable: state.isBiometricAvailable,
        onComplete: (method, pin) {
          context.read<AppLockBloc>().add(
            AppLockEnable(method: method, pin: pin),
          );
        },
      ),
    );
  }

  void _showDisableDialog(BuildContext context) {
    showDialog(
      context: context,
      builder: (dialogContext) {
        final pinController = TextEditingController();
        return AlertDialog(
          title: const Text('Disable App Lock'),
          content: TextField(
            controller: pinController,
            obscureText: true,
            keyboardType: TextInputType.number,
            maxLength: 6,
            decoration: const InputDecoration(
              labelText: 'Enter PIN',
              hintText: '6-digit PIN',
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(),
              child: const Text('Cancel'),
            ),
            TextButton(
              onPressed: () {
                if (pinController.text.length == 6) {
                  context.read<AppLockBloc>().add(
                    AppLockDisable(pin: pinController.text),
                  );
                  Navigator.of(dialogContext).pop();
                }
              },
              child: const Text('Disable'),
            ),
          ],
        );
      },
    );
  }

  void _showChangeMethodDialog(BuildContext context, AppLockState state) {
    showDialog(
      context: context,
      builder: (dialogContext) => LockSetupDialog(
        isBiometricAvailable: state.isBiometricAvailable,
        onComplete: (method, pin) {
          context.read<AppLockBloc>().add(
            AppLockEnable(method: method, pin: pin),
          );
        },
      ),
    );
  }
}

class BackupSettingsSection extends StatelessWidget {
  const BackupSettingsSection({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocConsumer<BackupBloc, BackupState>(
      listener: (context, state) {
        if (state.hasError && state.errorMessage != null) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(state.errorMessage!),
              backgroundColor: Theme.of(context).colorScheme.error,
            ),
          );
        } else if (state.isSuccess && state.successMessage != null) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(state.successMessage!),
              backgroundColor: Theme.of(context).colorScheme.primary,
            ),
          );
        }
      },
      builder: (context, state) {
        return Card(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Database Backup',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: AppSpacing.sm),
                Text(
                  'Create a backup of your database or restore from a backup file.',
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: AppSpacing.md),
                Row(
                  children: [
                    Expanded(
                      child: ElevatedButton.icon(
                        onPressed: state.isLoading
                            ? null
                            : () {
                                context.read<BackupBloc>().add(BackupExport());
                              },
                        icon: state.isLoading
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator.adaptive(
                                  strokeWidth: 2,
                                ),
                              )
                            : const Icon(Icons.backup),
                        label: const Text('Backup'),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: state.isLoading
                            ? null
                            : () => _selectAndImport(context),
                        icon: const Icon(Icons.restore),
                        label: const Text('Restore'),
                      ),
                    ),
                  ],
                ),
                if (state.filePath != null && state.isSuccess) ...[
                  const SizedBox(height: AppSpacing.sm),
                  TextButton.icon(
                    onPressed: () {
                      context.read<BackupBloc>().add(
                        BackupShare(filePath: state.filePath!),
                      );
                    },
                    icon: const Icon(Icons.share),
                    label: const Text('Share Backup'),
                  ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }

  Future<void> _selectAndImport(BuildContext context) async {
    try {
      final result = await FilePicker.platform.pickFiles(type: FileType.any);
      if (result != null && result.files.single.path != null) {
        if (context.mounted) {
          context.read<BackupBloc>().add(
            BackupImport(filePath: result.files.single.path!),
          );
        }
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Failed to select file: ${e.toString()}'),
            backgroundColor: Theme.of(context).colorScheme.error,
          ),
        );
      }
    }
  }
}

class FactoryResetSettingsSection extends StatelessWidget {
  const FactoryResetSettingsSection({super.key});

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Factory Reset',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              'Delete all budgets and reset the app to its initial state. This cannot be undone.',
              style: TextStyle(
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton.icon(
                onPressed: () => _showFactoryResetDialog(context),
                icon: const Icon(Icons.delete_forever),
                label: const Text('Factory Reset'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: Theme.of(context).colorScheme.error,
                  foregroundColor: Theme.of(context).colorScheme.onError,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _showFactoryResetDialog(BuildContext context) {
    showDialog(
      context: context,
      builder: (dialogContext) => ConfirmActionDialog(
        title: 'Factory Reset',
        message:
            'Are you sure you want to delete all budgets and reset the app? This action cannot be undone.',
        confirmLabel: 'Reset',
        isDestructive: true,
        onConfirm: () {
          context.read<BudgetBloc>().add(const FactoryResetEvent());
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Factory reset complete')),
          );
        },
      ),
    );
  }
}
