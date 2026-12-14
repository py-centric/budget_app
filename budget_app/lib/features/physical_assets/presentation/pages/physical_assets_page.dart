import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/utils/money_units.dart';
import '../../domain/entities/physical_asset.dart';
import '../cubit/physical_asset_cubit.dart';

class PhysicalAssetsPage extends StatelessWidget {
  final String currencyCode;

  const PhysicalAssetsPage({super.key, this.currencyCode = 'USD'});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Physical Assets & Depreciation')),
      body: BlocBuilder<PhysicalAssetCubit, PhysicalAssetState>(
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
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Current Book Value',
                            style: Theme.of(context).textTheme.labelLarge,
                          ),
                          Text(
                            MoneyUnits.formatCents(
                              state.totalBookValueCents,
                              currencyCode,
                            ),
                            style: Theme.of(context).textTheme.titleLarge
                                ?.copyWith(
                                  fontFeatures: AppTheme.tabularFigures,
                                ),
                          ),
                        ],
                      ),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text(
                            'Annual Depreciation',
                            style: Theme.of(context).textTheme.labelLarge,
                          ),
                          Text(
                            MoneyUnits.formatCents(
                              state.totalAnnualDepreciationCents,
                              currencyCode,
                            ),
                            style: Theme.of(context).textTheme.titleMedium
                                ?.copyWith(
                                  fontFeatures: AppTheme.tabularFigures,
                                ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
              if (state.assets.isEmpty)
                const Padding(
                  padding: EdgeInsetsDirectional.all(24),
                  child: Text(
                    'No physical assets recorded. Track vehicles, machinery, equipment, or hardware with SL, DDB, or SYD depreciation.',
                    textAlign: TextAlign.center,
                  ),
                )
              else
                for (final evaluated in state.assets)
                  Card(
                    child: ExpansionTile(
                      title: Text(evaluated.asset.name),
                      subtitle: Text(
                        '${evaluated.asset.depreciationMethod.label} | '
                        'Book: ${MoneyUnits.formatCents(evaluated.currentBookValueCents, currencyCode)}',
                        style: const TextStyle(
                          fontFeatures: AppTheme.tabularFigures,
                        ),
                      ),
                      children: [
                        for (final row in evaluated.schedule)
                          ListTile(
                            dense: true,
                            title: Text('FY ${row.fiscalYear}'),
                            subtitle: Text(
                              'Depreciation: ${MoneyUnits.formatCents(row.annualDepreciationCents, currencyCode)}',
                              style: const TextStyle(
                                fontFeatures: AppTheme.tabularFigures,
                              ),
                            ),
                            trailing: Text(
                              'End Book: ${MoneyUnits.formatCents(row.endingBookValueCents, currencyCode)}',
                              style: const TextStyle(
                                fontFeatures: AppTheme.tabularFigures,
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
            ],
          );
        },
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _showAddAssetDialog(context),
        icon: const Icon(Icons.add),
        label: const Text('Add Asset'),
      ),
    );
  }

  Future<void> _showAddAssetDialog(BuildContext context) async {
    final nameCtrl = TextEditingController();
    final costCtrl = TextEditingController();
    final salvageCtrl = TextEditingController(text: '0');
    final lifeCtrl = TextEditingController(text: '5');
    var method = DepreciationMethod.straightLine;

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(
          title: const Text('Add Physical Asset'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: nameCtrl,
                  decoration: const InputDecoration(labelText: 'Asset Name'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: costCtrl,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  decoration: const InputDecoration(labelText: 'Purchase Cost'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: salvageCtrl,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  decoration: const InputDecoration(labelText: 'Salvage Value'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: lifeCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: 'Useful Life (Years)',
                  ),
                ),
                const SizedBox(height: 8),
                DropdownButtonFormField<DepreciationMethod>(
                  initialValue: method,
                  decoration: const InputDecoration(labelText: 'Method'),
                  items: DepreciationMethod.values
                      .map(
                        (m) => DropdownMenuItem(value: m, child: Text(m.label)),
                      )
                      .toList(),
                  onChanged: (v) {
                    if (v != null) setState(() => method = v);
                  },
                ),
              ],
            ),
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
      await context.read<PhysicalAssetCubit>().saveAsset(
        PhysicalAsset(
          id: 'pa_${DateTime.now().microsecondsSinceEpoch}',
          name: nameCtrl.text.trim(),
          category: PhysicalAssetCategory.equipment,
          purchaseDate: DateTime.now(),
          purchaseCostCents: MoneyUnits.toCents(
            double.tryParse(costCtrl.text.trim()) ?? 0,
          ),
          salvageValueCents: MoneyUnits.toCents(
            double.tryParse(salvageCtrl.text.trim()) ?? 0,
          ),
          usefulLifeYears: int.tryParse(lifeCtrl.text.trim()) ?? 5,
          depreciationMethod: method,
          expenseCategoryId: 'other',
          accountId: 'default',
        ),
      );
    }
    nameCtrl.dispose();
    costCtrl.dispose();
    salvageCtrl.dispose();
    lifeCtrl.dispose();
  }
}
