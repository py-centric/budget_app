import 'package:material_ui/material_ui.dart';

class AccentSeedPreset {
  final String key;
  final String label;
  final Color color;

  const AccentSeedPreset({
    required this.key,
    required this.label,
    required this.color,
  });
}

/// Five Material 3 Expressive accent seed palettes ported from the prototype.
class AccentSeedPresets {
  AccentSeedPresets._();

  static const cobalt = AccentSeedPreset(
    key: 'cobalt',
    label: 'Cobalt',
    color: Color(0xFF2554C7),
  );
  static const emerald = AccentSeedPreset(
    key: 'emerald',
    label: 'Emerald',
    color: Color(0xFF0F766E),
  );
  static const slate = AccentSeedPreset(
    key: 'slate',
    label: 'Slate',
    color: Color(0xFF334155),
  );
  static const amber = AccentSeedPreset(
    key: 'amber',
    label: 'Amber',
    color: Color(0xFFB45309),
  );
  static const burgundy = AccentSeedPreset(
    key: 'burgundy',
    label: 'Burgundy',
    color: Color(0xFF9F1239),
  );

  static const List<AccentSeedPreset> all = [
    cobalt,
    emerald,
    slate,
    amber,
    burgundy,
  ];

  static AccentSeedPreset byKey(String key) {
    return all.firstWhere((p) => p.key == key, orElse: () => cobalt);
  }
}
