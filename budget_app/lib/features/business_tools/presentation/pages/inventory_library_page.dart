import 'package:material_ui/material_ui.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/utils/money_units.dart';
import '../../data/repositories/inventory_repository.dart';
import '../../domain/entities/inventory_item.dart';

class InventoryLibraryPage extends StatefulWidget {
  final InventoryRepository repository;
  final String currencyCode;

  const InventoryLibraryPage({
    super.key,
    required this.repository,
    this.currencyCode = 'USD',
  });

  @override
  State<InventoryLibraryPage> createState() => _InventoryLibraryPageState();
}

class _InventoryLibraryPageState extends State<InventoryLibraryPage> {
  List<InventoryItem> _items = const [];
  final Set<String> _selectedIds = {};
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final items = await widget.repository.getAllItems();
    if (!mounted) return;
    setState(() {
      _items = items;
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Inventory & Services Library'),
        actions: [
          if (_selectedIds.isNotEmpty)
            TextButton.icon(
              onPressed: _showBulkTaxDialog,
              icon: const Icon(Icons.percent),
              label: Text('Bulk Tax (${_selectedIds.length})'),
            ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _items.isEmpty
          ? const Center(
              child: Padding(
                padding: EdgeInsetsDirectional.all(24),
                child: Text(
                  'No catalog products or services yet. Add reusable items with SKU, unit price, and default tax rate.',
                  textAlign: TextAlign.center,
                ),
              ),
            )
          : ListView.separated(
              padding: const EdgeInsetsDirectional.all(16),
              itemCount: _items.length,
              separatorBuilder: (_, _) => const SizedBox(height: 8),
              itemBuilder: (context, index) {
                final item = _items[index];
                final selected = _selectedIds.contains(item.id);
                return Card(
                  child: CheckboxListTile(
                    value: selected,
                    onChanged: (v) {
                      setState(() {
                        if (v == true) {
                          _selectedIds.add(item.id);
                        } else {
                          _selectedIds.remove(item.id);
                        }
                      });
                    },
                    title: Text(
                      item.sku != null && item.sku!.isNotEmpty
                          ? '[${item.sku}] ${item.name}'
                          : item.name,
                    ),
                    subtitle: Text(
                      '${MoneyUnits.formatCents(item.unitPriceCents, item.currency)} / ${item.unit}'
                      '${item.defaultTaxRate != null ? ' | Tax ${item.defaultTaxRate!.toStringAsFixed(1)}%' : ''}',
                      style: const TextStyle(
                        fontFeatures: AppTheme.tabularFigures,
                      ),
                    ),
                  ),
                );
              },
            ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _showAddItemDialog,
        icon: const Icon(Icons.add),
        label: const Text('Add Item'),
      ),
    );
  }

  Future<void> _showBulkTaxDialog() async {
    final ctrl = TextEditingController(text: '15.0');
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Bulk Update Tax Rate'),
        content: TextField(
          controller: ctrl,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: const InputDecoration(labelText: 'New Tax Rate (%)'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Apply'),
          ),
        ],
      ),
    );
    if (ok == true) {
      final rate = double.tryParse(ctrl.text.trim()) ?? 0;
      await widget.repository.applyBulkTaxRate(_selectedIds.toList(), rate);
      _selectedIds.clear();
      await _load();
    }
    ctrl.dispose();
  }

  Future<void> _showAddItemDialog() async {
    final nameCtrl = TextEditingController();
    final skuCtrl = TextEditingController();
    final priceCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('New Catalog Item'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: nameCtrl,
              decoration: const InputDecoration(labelText: 'Name'),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: skuCtrl,
              decoration: const InputDecoration(labelText: 'SKU (optional)'),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: priceCtrl,
              keyboardType: const TextInputType.numberWithOptions(
                decimal: true,
              ),
              decoration: const InputDecoration(labelText: 'Unit Price'),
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
    );
    if (ok == true && nameCtrl.text.trim().isNotEmpty) {
      await widget.repository.saveItem(
        InventoryItem(
          id: 'inv_${DateTime.now().microsecondsSinceEpoch}',
          sku: skuCtrl.text.trim().isEmpty ? null : skuCtrl.text.trim(),
          name: nameCtrl.text.trim(),
          description: '',
          unitPriceCents: MoneyUnits.toCents(
            double.tryParse(priceCtrl.text.trim()) ?? 0,
          ),
          unit: 'unit',
          itemType: InventoryItemType.service,
          currency: widget.currencyCode,
        ),
      );
      await _load();
    }
    nameCtrl.dispose();
    skuCtrl.dispose();
    priceCtrl.dispose();
  }
}
