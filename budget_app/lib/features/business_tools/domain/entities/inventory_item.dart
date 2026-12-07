import 'package:equatable/equatable.dart';

enum InventoryItemType { service, product }

class InventoryItem extends Equatable {
  final String id;
  final String? sku;
  final String name;
  final String description;
  final int unitPriceCents;
  final String unit;
  final String? category;
  final InventoryItemType itemType;
  final double? defaultTaxRate;
  final String currency;
  final bool active;

  const InventoryItem({
    required this.id,
    this.sku,
    required this.name,
    required this.description,
    required this.unitPriceCents,
    required this.unit,
    this.category,
    required this.itemType,
    this.defaultTaxRate,
    this.currency = 'USD',
    this.active = true,
  });

  factory InventoryItem.fromMap(Map<String, dynamic> map) {
    return InventoryItem(
      id: map['id'] as String,
      sku: map['sku'] as String?,
      name: map['name'] as String,
      description: map['description'] as String? ?? '',
      unitPriceCents: map['unit_price_cents'] as int,
      unit: map['unit'] as String? ?? 'unit',
      category: map['category'] as String?,
      itemType: map['item_type'] == 'product'
          ? InventoryItemType.product
          : InventoryItemType.service,
      defaultTaxRate: (map['default_tax_rate'] as num?)?.toDouble(),
      currency: map['currency'] as String? ?? 'USD',
      active: (map['active'] as int? ?? 1) == 1,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'sku': sku,
      'name': name,
      'description': description,
      'unit_price_cents': unitPriceCents,
      'unit': unit,
      'category': category,
      'item_type': itemType.name,
      'default_tax_rate': defaultTaxRate,
      'currency': currency,
      'active': active ? 1 : 0,
    };
  }

  InventoryItem copyWith({
    String? sku,
    String? name,
    String? description,
    int? unitPriceCents,
    String? unit,
    String? category,
    InventoryItemType? itemType,
    double? defaultTaxRate,
    String? currency,
    bool? active,
  }) {
    return InventoryItem(
      id: id,
      sku: sku ?? this.sku,
      name: name ?? this.name,
      description: description ?? this.description,
      unitPriceCents: unitPriceCents ?? this.unitPriceCents,
      unit: unit ?? this.unit,
      category: category ?? this.category,
      itemType: itemType ?? this.itemType,
      defaultTaxRate: defaultTaxRate ?? this.defaultTaxRate,
      currency: currency ?? this.currency,
      active: active ?? this.active,
    );
  }

  @override
  List<Object?> get props => [
    id,
    sku,
    name,
    description,
    unitPriceCents,
    unit,
    category,
    itemType,
    defaultTaxRate,
    currency,
    active,
  ];
}
