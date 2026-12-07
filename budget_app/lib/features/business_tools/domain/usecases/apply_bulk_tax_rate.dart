import '../entities/inventory_item.dart';

/// Applies a bulk tax rate update to selected inventory items.
class ApplyBulkTaxRate {
  const ApplyBulkTaxRate();

  List<InventoryItem> call({
    required List<InventoryItem> items,
    required Set<String> targetItemIds,
    required double newTaxRatePct,
  }) {
    final safeRate = newTaxRatePct.clamp(0.0, 100.0);
    return items.map((item) {
      if (!targetItemIds.contains(item.id)) return item;
      return item.copyWith(defaultTaxRate: safeRate);
    }).toList();
  }
}
