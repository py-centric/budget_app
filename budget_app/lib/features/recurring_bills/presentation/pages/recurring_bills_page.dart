import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/utils/money_units.dart';
import '../../domain/entities/recurring_bill.dart';
import '../cubit/recurring_bill_cubit.dart';

class RecurringBillsPage extends StatelessWidget {
  final String currencyCode;

  const RecurringBillsPage({super.key, this.currencyCode = 'USD'});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Recurring Bills & Subscriptions'),
        actions: [
          IconButton(
            tooltip: 'Process due bills',
            icon: const Icon(Icons.play_arrow_outlined),
            onPressed: () async {
              final generated = await context
                  .read<RecurringBillCubit>()
                  .processDueBills();
              if (context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text(
                      'Processed ${generated.length} due recurring bill(s).',
                    ),
                  ),
                );
              }
            },
          ),
        ],
      ),
      body: BlocBuilder<RecurringBillCubit, RecurringBillState>(
        builder: (context, state) {
          if (state.loading) {
            return const Center(child: CircularProgressIndicator());
          }
          return ListView(
            padding: const EdgeInsetsDirectional.all(16),
            children: [
              Card(
                child: Padding(
                  padding: const EdgeInsetsDirectional.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Annualized Burn Rate',
                        style: Theme.of(context).textTheme.labelLarge,
                      ),
                      const SizedBox(height: 4),
                      Text(
                        MoneyUnits.formatCents(
                          state.annualizedBurnCents,
                          currencyCode,
                        ),
                        style: Theme.of(context).textTheme.headlineSmall
                            ?.copyWith(fontFeatures: AppTheme.tabularFigures),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
              if (state.bills.isEmpty)
                const Padding(
                  padding: EdgeInsetsDirectional.all(24),
                  child: Text(
                    'No recurring bills configured yet. Tap Add Bill to track subscriptions, utilities, or insurance.',
                    textAlign: TextAlign.center,
                  ),
                )
              else
                for (final bill in state.bills)
                  Card(
                    child: ListTile(
                      title: Text('${bill.name} (${bill.vendor})'),
                      subtitle: Text(
                        '${bill.frequency.name} | Next due: ${bill.nextDueDate.toIso8601String().substring(0, 10)}',
                      ),
                      trailing: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            MoneyUnits.formatCents(
                              bill.amountCents,
                              bill.currency,
                            ),
                            style: const TextStyle(
                              fontFeatures: AppTheme.tabularFigures,
                            ),
                          ),
                          IconButton(
                            tooltip: 'Delete recurring bill',
                            icon: const Icon(Icons.delete_outline),
                            onPressed: () => context
                                .read<RecurringBillCubit>()
                                .delete(bill.id),
                          ),
                        ],
                      ),
                    ),
                  ),
            ],
          );
        },
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _showAddBillDialog(context),
        icon: const Icon(Icons.add),
        label: const Text('Add Bill'),
      ),
    );
  }

  Future<void> _showAddBillDialog(BuildContext context) async {
    final nameCtrl = TextEditingController();
    final vendorCtrl = TextEditingController();
    final amountCtrl = TextEditingController();
    var freq = RecurringBillFrequency.monthly;

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(
          title: const Text('Add Recurring Bill'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: nameCtrl,
                decoration: const InputDecoration(labelText: 'Bill Name'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: vendorCtrl,
                decoration: const InputDecoration(labelText: 'Vendor'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: amountCtrl,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: const InputDecoration(labelText: 'Amount'),
              ),
              const SizedBox(height: 8),
              DropdownButtonFormField<RecurringBillFrequency>(
                initialValue: freq,
                decoration: const InputDecoration(labelText: 'Frequency'),
                items: RecurringBillFrequency.values
                    .map((f) => DropdownMenuItem(value: f, child: Text(f.name)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setState(() => freq = v);
                },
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

    if (saved == true && nameCtrl.text.trim().isNotEmpty && context.mounted) {
      final parsed = double.tryParse(amountCtrl.text.trim()) ?? 0;
      await context.read<RecurringBillCubit>().save(
        RecurringBill(
          id: 'rb_${DateTime.now().microsecondsSinceEpoch}',
          name: nameCtrl.text.trim(),
          vendor: vendorCtrl.text.trim().isEmpty
              ? nameCtrl.text.trim()
              : vendorCtrl.text.trim(),
          kind: RecurringBillKind.subscription,
          amountCents: MoneyUnits.toCents(parsed),
          currency: currencyCode,
          frequency: freq,
          billingDay: DateTime.now().day,
          nextDueDate: DateTime.now(),
          accountId: 'default',
          categoryId: 'utilities',
        ),
      );
    }
    nameCtrl.dispose();
    vendorCtrl.dispose();
    amountCtrl.dispose();
  }
}
