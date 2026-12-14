import 'package:material_ui/material_ui.dart';

class DomainColors extends ThemeExtension<DomainColors> {
  final Color incomeColor;
  final Color expenseColor;
  final Color warningColor;
  final Color projectedColor;
  final Color transferColor;

  const DomainColors({
    required this.incomeColor,
    required this.expenseColor,
    this.warningColor = const Color(0xFFF59E0B),
    this.projectedColor = const Color(0xFF702DE2),
    this.transferColor = const Color(0xFF4721FB),
  });

  @override
  DomainColors copyWith({
    Color? incomeColor,
    Color? expenseColor,
    Color? warningColor,
    Color? projectedColor,
    Color? transferColor,
  }) {
    return DomainColors(
      incomeColor: incomeColor ?? this.incomeColor,
      expenseColor: expenseColor ?? this.expenseColor,
      warningColor: warningColor ?? this.warningColor,
      projectedColor: projectedColor ?? this.projectedColor,
      transferColor: transferColor ?? this.transferColor,
    );
  }

  @override
  DomainColors lerp(DomainColors? other, double t) {
    if (other is! DomainColors) return this;
    return DomainColors(
      incomeColor: Color.lerp(incomeColor, other.incomeColor, t)!,
      expenseColor: Color.lerp(expenseColor, other.expenseColor, t)!,
      warningColor: Color.lerp(warningColor, other.warningColor, t)!,
      projectedColor: Color.lerp(projectedColor, other.projectedColor, t)!,
      transferColor: Color.lerp(transferColor, other.transferColor, t)!,
    );
  }

  static const defaultDomainColors = DomainColors(
    incomeColor: Color(0xFF16A34A),
    expenseColor: Color(0xFFDC2626),
    warningColor: Color(0xFFF59E0B),
    projectedColor: Color(0xFF702DE2),
    transferColor: Color(0xFF4721FB),
  );

  /// Convenience accessor that falls back to [defaultDomainColors].
  static DomainColors of(BuildContext context) {
    return Theme.of(context).extension<DomainColors>() ?? defaultDomainColors;
  }

  /// Tonal container background for [color] adapted to [brightness].
  Color containerFor(Color color, Brightness brightness) {
    return color.withValues(alpha: brightness == Brightness.dark ? 0.22 : 0.12);
  }

  Color incomeContainer(Brightness brightness) =>
      containerFor(incomeColor, brightness);

  Color expenseContainer(Brightness brightness) =>
      containerFor(expenseColor, brightness);

  Color warningContainer(Brightness brightness) =>
      containerFor(warningColor, brightness);

  Color projectedContainer(Brightness brightness) =>
      containerFor(projectedColor, brightness);

  Color transferContainer(Brightness brightness) =>
      containerFor(transferColor, brightness);
}
