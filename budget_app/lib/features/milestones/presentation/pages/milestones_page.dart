import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/utils/money_units.dart';
import '../../domain/entities/budget_milestone.dart';
import '../cubit/milestone_cubit.dart';

class MilestonesPage extends StatelessWidget {
  final String currencyCode;

  const MilestonesPage({super.key, this.currencyCode = 'USD'});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Budget Milestones')),
      body: BlocBuilder<MilestoneCubit, MilestoneState>(
        builder: (context, state) {
          if (state.loading) {
            return const Center(child: CircularProgressIndicator());
          }
          if (state.milestones.isEmpty) {
            return const Center(
              child: Padding(
                padding: EdgeInsetsDirectional.all(24),
                child: Text(
                  'No budget milestones yet. Add a savings target, net worth checkpoint, or expense cap.',
                  textAlign: TextAlign.center,
                ),
              ),
            );
          }
          return ListView.separated(
            padding: const EdgeInsetsDirectional.all(16),
            itemCount: state.milestones.length,
            separatorBuilder: (_, _) => const SizedBox(height: 8),
            itemBuilder: (context, index) {
              final m = state.milestones[index];
              return Card(
                child: CheckboxListTile(
                  value: m.completed,
                  onChanged: (_) =>
                      context.read<MilestoneCubit>().toggleCompleted(m),
                  title: Text(m.title),
                  subtitle: Text(
                    'Due ${m.targetDate.toIso8601String().substring(0, 10)}'
                    '${m.targetAmountCents != null ? ' | Target: ${MoneyUnits.formatCents(m.targetAmountCents!, currencyCode)}' : ''}',
                    style: const TextStyle(
                      fontFeatures: AppTheme.tabularFigures,
                    ),
                  ),
                  secondary: IconButton(
                    tooltip: 'Delete milestone',
                    icon: const Icon(Icons.delete_outline),
                    onPressed: () =>
                        context.read<MilestoneCubit>().delete(m.id),
                  ),
                ),
              );
            },
          );
        },
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _showAddDialog(context),
        icon: const Icon(Icons.flag_outlined),
        label: const Text('Add Milestone'),
      ),
    );
  }

  Future<void> _showAddDialog(BuildContext context) async {
    final titleCtrl = TextEditingController();
    final amountCtrl = TextEditingController();
    var kind = MilestoneKind.savingsTarget;

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(
          title: const Text('New Budget Milestone'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: titleCtrl,
                decoration: const InputDecoration(labelText: 'Title'),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<MilestoneKind>(
                initialValue: kind,
                decoration: const InputDecoration(labelText: 'Kind'),
                items: MilestoneKind.values
                    .map((k) => DropdownMenuItem(value: k, child: Text(k.name)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setState(() => kind = v);
                },
              ),
              const SizedBox(height: 12),
              TextField(
                controller: amountCtrl,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: const InputDecoration(
                  labelText: 'Target Amount (optional)',
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Save'),
            ),
          ],
        ),
      ),
    );

    if (saved == true && titleCtrl.text.trim().isNotEmpty && context.mounted) {
      final parsed = double.tryParse(amountCtrl.text.trim());
      await context.read<MilestoneCubit>().save(
        BudgetMilestone(
          id: 'ms_${DateTime.now().microsecondsSinceEpoch}',
          budgetId: 'default',
          title: titleCtrl.text.trim(),
          targetDate: DateTime.now().add(const Duration(days: 30)),
          kind: kind,
          targetAmountCents: parsed != null ? MoneyUnits.toCents(parsed) : null,
        ),
      );
    }
    titleCtrl.dispose();
    amountCtrl.dispose();
  }
}
