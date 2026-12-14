import 'package:material_ui/material_ui.dart';

/// Material 3 Expressive shape scale tokens.
///
/// Provides the full M3 Expressive corner radius hierarchy from sharp (`none`)
/// through increased-radius containers (`largeIncreased`, `extraLargeIncreased`)
/// to full pills (`full`).
class ExpressiveShapes {
  ExpressiveShapes._();

  static const double none = 0;
  static const double extraSmall = 4;
  static const double small = 8;
  static const double medium = 12;
  static const double large = 16;
  static const double largeIncreased = 20;
  static const double extraLarge = 28;
  static const double extraLargeIncreased = 32;
  static const double full = 999;

  static final BorderRadius cardRadius = BorderRadius.circular(large);
  static final BorderRadius heroCardRadius = BorderRadius.circular(
    largeIncreased,
  );
  static const BorderRadius sheetRadius = BorderRadius.vertical(
    top: Radius.circular(extraLarge),
  );
  static final BorderRadius dialogRadius = BorderRadius.circular(extraLarge);
  static final BorderRadius pillRadius = BorderRadius.circular(full);
  static final BorderRadius chipRadius = BorderRadius.circular(medium);

  static final RoundedRectangleBorder cardShape = RoundedRectangleBorder(
    borderRadius: cardRadius,
  );
  static final RoundedRectangleBorder heroCardShape = RoundedRectangleBorder(
    borderRadius: heroCardRadius,
  );
  static final RoundedRectangleBorder dialogShape = RoundedRectangleBorder(
    borderRadius: dialogRadius,
  );
  static const RoundedRectangleBorder sheetShape = RoundedRectangleBorder(
    borderRadius: sheetRadius,
  );
  static const StadiumBorder pillShape = StadiumBorder();
}
