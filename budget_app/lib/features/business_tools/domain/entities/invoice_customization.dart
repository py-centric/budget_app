import 'dart:convert';
import 'package:equatable/equatable.dart';

enum InvoiceLayoutStyle {
  editorial('editorial'),
  classic('classic'),
  compact('compact'),
  modernSplit('modern_split');

  final String storageKey;
  const InvoiceLayoutStyle(this.storageKey);

  static InvoiceLayoutStyle fromStorage(String value) {
    return InvoiceLayoutStyle.values.firstWhere(
      (s) => s.storageKey == value,
      orElse: () => InvoiceLayoutStyle.editorial,
    );
  }
}

/// Declarative, type-safe invoice styling configuration (zero raw HTML/CSS).
class InvoiceCustomization extends Equatable {
  final InvoiceLayoutStyle layoutStyle;
  final String brandColorHex;
  final String accentColorHex;
  final String headerTitle;
  final bool showLogo;
  final bool showTaxId;
  final bool showRemittance;
  final bool showQuantityColumn;
  final bool showUnitPriceColumn;
  final String footerTagline;

  const InvoiceCustomization({
    this.layoutStyle = InvoiceLayoutStyle.editorial,
    this.brandColorHex = '#2554C7',
    this.accentColorHex = '#0F766E',
    this.headerTitle = 'INVOICE',
    this.showLogo = true,
    this.showTaxId = true,
    this.showRemittance = true,
    this.showQuantityColumn = true,
    this.showUnitPriceColumn = true,
    this.footerTagline = '',
  });

  factory InvoiceCustomization.fromJson(String raw) {
    final map = jsonDecode(raw) as Map<String, dynamic>;
    return InvoiceCustomization(
      layoutStyle: InvoiceLayoutStyle.fromStorage(
        map['layout_style'] as String? ?? 'editorial',
      ),
      brandColorHex: map['brand_color_hex'] as String? ?? '#2554C7',
      accentColorHex: map['accent_color_hex'] as String? ?? '#0F766E',
      headerTitle: map['header_title'] as String? ?? 'INVOICE',
      showLogo: map['show_logo'] as bool? ?? true,
      showTaxId: map['show_tax_id'] as bool? ?? true,
      showRemittance: map['show_remittance'] as bool? ?? true,
      showQuantityColumn: map['show_quantity_column'] as bool? ?? true,
      showUnitPriceColumn: map['show_unit_price_column'] as bool? ?? true,
      footerTagline: map['footer_tagline'] as String? ?? '',
    );
  }

  String toJson() {
    return jsonEncode({
      'layout_style': layoutStyle.storageKey,
      'brand_color_hex': brandColorHex,
      'accent_color_hex': accentColorHex,
      'header_title': headerTitle,
      'show_logo': showLogo,
      'show_tax_id': showTaxId,
      'show_remittance': showRemittance,
      'show_quantity_column': showQuantityColumn,
      'show_unit_price_column': showUnitPriceColumn,
      'footer_tagline': footerTagline,
    });
  }

  @override
  List<Object?> get props => [
    layoutStyle,
    brandColorHex,
    accentColorHex,
    headerTitle,
    showLogo,
    showTaxId,
    showRemittance,
    showQuantityColumn,
    showUnitPriceColumn,
    footerTagline,
  ];
}
