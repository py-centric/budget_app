import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/utils/money_units.dart';
import '../../domain/entities/dividend_payment.dart';
import '../cubit/dividend_cubit.dart';

class DividendTrackerPage extends StatelessWidget {
  final String currencyCode;

  const DividendTrackerPage({super.key, this.currencyCode = 'USD'});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Dividend Yield & Schedules'),
        actions: [
          IconButton(
            tooltip: 'Process due dividend schedules',
            icon: const Icon(Icons.sync),
            onPressed: () async {
              final count = await context
                  .read<DividendCubit>()
                  .processDueSchedules();
              if (context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text('Logged $count scheduled dividend(s).'),
                  ),
                );
              }
            },
          ),
        ],
      ),
      body: BlocBuilder<DividendCubit, DividendState>(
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
                  child: Wrap(
                    spacing: 24,
                    runSpacing: 12,
                    children: [
                      _Metric(
                        label: 'Trailing 12M Net',
                        value: MoneyUnits.formatCents(
                          state.summary.trailing12MonthNetCents,
                          currencyCode,
                        ),
                      ),
                      _Metric(
                        label: 'DRIP Reinvested',
                        value: MoneyUnits.formatCents(
                          state.summary.reinvestedCents,
                          currencyCode,
                        ),
                      ),
                      _Metric(
                        label: 'Projected Annual',
                        value: MoneyUnits.formatCents(
                          state.summary.projectedAnnualFromSchedulesCents,
                          currencyCode,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
              if (state.payments.isEmpty)
                const Padding(
                  padding: EdgeInsetsDirectional.all(24),
                  child: Text(
                    'No dividend distributions recorded yet. Log manual payouts or schedules offline.',
                    textAlign: TextAlign.center,
                  ),
                )
              else
                for (final p in state.payments)
                  Card(
                    child: ListTile(
                      title: Text('${p.symbol} - ${p.assetName}'),
                      subtitle: Text(
                        '${p.paymentDate.toIso8601String().substring(0, 10)} | '
                        '${p.reinvested ? 'DRIP' : 'Cash'}',
                      ),
                      trailing: Text(
                        MoneyUnits.formatCents(p.netAmountCents, currencyCode),
                        style: const TextStyle(
                          fontFeatures: AppTheme.tabularFigures,
                        ),
                      ),
                    ),
                  ),
            ],
          );
        },
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _showAddDividendDialog(context),
        icon: const Icon(Icons.add),
        label: const Text('Log Dividend'),
      ),
    );
  }

  Future<void> _showAddDividendDialog(BuildContext context) async {
    final symbolCtrl = TextEditingController();
    final nameCtrl = TextEditingController();
    final amountCtrl = TextEditingController();
    var reinvested = false;

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(
          title: const Text('Log Dividend Payment'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: symbolCtrl,
                decoration: const InputDecoration(labelText: 'Ticker / Symbol'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: nameCtrl,
                decoration: const InputDecoration(labelText: 'Asset Name'),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: amountCtrl,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: const InputDecoration(labelText: 'Net Amount'),
              ),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: reinvested,
                onChanged: (v) => setState(() => reinvested = v ?? false),
                title: const Text('DRIP Reinvested'),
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

    if (saved == true && symbolCtrl.text.trim().isNotEmpty && context.mounted) {
      final cents = MoneyUnits.toCents(
        double.tryParse(amountCtrl.text.trim()) ?? 0,
      );
      await context.read<DividendCubit>().savePayment(
        DividendPayment(
          id: 'div_${DateTime.now().microsecondsSinceEpoch}',
          symbol: symbolCtrl.text.trim().toUpperCase(),
          assetName: nameCtrl.text.trim().isEmpty
              ? symbolCtrl.text.trim().toUpperCase()
              : nameCtrl.text.trim(),
          amountCents: cents,
          netAmountCents: cents,
          paymentDate: DateTime.now(),
          frequency: DividendFrequency.quarterly,
          reinvested: reinvested,
          accountId: 'default',
        ),
      );
    }
    symbolCtrl.dispose();
    nameCtrl.dispose();
    amountCtrl.dispose();
  }
}

class _Metric extends StatelessWidget {
  final String label;
  final String value;

  const _Metric({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: Theme.of(context).textTheme.labelMedium),
        Text(
          value,
          style: Theme.of(context).textTheme.titleMedium?.copyWith(
            fontFeatures: AppTheme.tabularFigures,
          ),
        ),
      ],
    );
  }
}
