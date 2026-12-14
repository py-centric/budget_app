import 'dart:math' as math;
import 'dart:ui' show lerpDouble;
import 'package:material_ui/material_ui.dart';

enum UiDensityMode { compact, balanced, comfortable }

/// Adaptive density and concentric border-radius theme extension.
class AppSurfaceTokens extends ThemeExtension<AppSurfaceTokens> {
  final double cardPadding;
  final double gridGap;
  final double cardOuterRadius;
  final double minTouchTarget;

  const AppSurfaceTokens({
    required this.cardPadding,
    required this.gridGap,
    required this.cardOuterRadius,
    this.minTouchTarget = 48.0,
  });

  double get cardInnerRadius =>
      concentricRadius(cardOuterRadius, cardPadding / 2);

  static double concentricRadius(double outerRadius, double padding) {
    return math.max(0.0, outerRadius - padding);
  }

  static AppSurfaceTokens forDensity(UiDensityMode mode) {
    return switch (mode) {
      UiDensityMode.compact => const AppSurfaceTokens(
        cardPadding: 12.0,
        gridGap: 8.0,
        cardOuterRadius: 14.0,
      ),
      UiDensityMode.balanced => const AppSurfaceTokens(
        cardPadding: 16.0,
        gridGap: 12.0,
        cardOuterRadius: 18.0,
      ),
      UiDensityMode.comfortable => const AppSurfaceTokens(
        cardPadding: 20.0,
        gridGap: 16.0,
        cardOuterRadius: 22.0,
      ),
    };
  }

  static UiDensityMode parseDensity(String? value) {
    return UiDensityMode.values.firstWhere(
      (m) => m.name == value,
      orElse: () => UiDensityMode.balanced,
    );
  }

  @override
  AppSurfaceTokens copyWith({
    double? cardPadding,
    double? gridGap,
    double? cardOuterRadius,
    double? minTouchTarget,
  }) {
    return AppSurfaceTokens(
      cardPadding: cardPadding ?? this.cardPadding,
      gridGap: gridGap ?? this.gridGap,
      cardOuterRadius: cardOuterRadius ?? this.cardOuterRadius,
      minTouchTarget: minTouchTarget ?? this.minTouchTarget,
    );
  }

  @override
  AppSurfaceTokens lerp(ThemeExtension<AppSurfaceTokens>? other, double t) {
    if (other is! AppSurfaceTokens) return this;
    return AppSurfaceTokens(
      cardPadding: lerpDouble(cardPadding, other.cardPadding, t) ?? cardPadding,
      gridGap: lerpDouble(gridGap, other.gridGap, t) ?? gridGap,
      cardOuterRadius:
          lerpDouble(cardOuterRadius, other.cardOuterRadius, t) ??
          cardOuterRadius,
      minTouchTarget:
          lerpDouble(minTouchTarget, other.minTouchTarget, t) ?? minTouchTarget,
    );
  }
}
