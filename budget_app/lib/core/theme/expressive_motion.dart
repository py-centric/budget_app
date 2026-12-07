import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';

/// Material 3 Expressive motion & spring physics tokens.
///
/// Separates spatial motion (position/size/shape changes with subtle overshoot)
/// from effects motion (color/opacity changes without overshoot) and respects
/// system reduce-motion accessibility preferences.
class ExpressiveMotion {
  ExpressiveMotion._();

  // Spatial springs (allow slight expressive bounce)
  static const SpringDescription spatialFast = SpringDescription(
    mass: 1,
    stiffness: 800,
    damping: 36,
  );
  static const SpringDescription spatialDefault = SpringDescription(
    mass: 1,
    stiffness: 380,
    damping: 26,
  );
  static const SpringDescription spatialSlow = SpringDescription(
    mass: 1,
    stiffness: 200,
    damping: 20,
  );

  // Effects springs (critically damped, no overshoot)
  static const SpringDescription effectsFast = SpringDescription(
    mass: 1,
    stiffness: 3800,
    damping: 123,
  );
  static const SpringDescription effectsDefault = SpringDescription(
    mass: 1,
    stiffness: 1600,
    damping: 80,
  );
  static const SpringDescription effectsSlow = SpringDescription(
    mass: 1,
    stiffness: 800,
    damping: 56,
  );

  // Duration & Curve fallbacks for implicit animated widgets
  static const Duration quickDuration = Duration(milliseconds: 150);
  static const Duration standardDuration = Duration(milliseconds: 250);
  static const Duration expressiveDuration = Duration(milliseconds: 350);

  static const Curve spatialCurve = Curves.easeOutBack;
  static const Curve standardCurve = Curves.easeOutCubic;
  static const Curve effectsCurve = Curves.easeInOut;

  /// Returns [Duration.zero] when the user has enabled reduce-motion.
  static Duration effectiveDuration(BuildContext context, Duration duration) {
    if (MediaQuery.maybeDisableAnimationsOf(context) ?? false) {
      return Duration.zero;
    }
    return duration;
  }
}
