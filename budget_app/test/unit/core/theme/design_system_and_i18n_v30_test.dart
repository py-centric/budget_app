import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/core/localization/app_localizations.dart';
import 'package:budget_app/core/theme/accent_seed_presets.dart';
import 'package:budget_app/core/theme/app_surface_tokens.dart';
import 'package:budget_app/features/dashboard_customization/domain/entities/dashboard_config.dart';
import 'package:budget_app/features/settings/domain/entities/user_settings.dart';

void main() {
  group('AccentSeedPresets & AppSurfaceTokens', () {
    test('provides all 5 M3 Expressive accent seeds', () {
      expect(AccentSeedPresets.all.length, 5);
      expect(AccentSeedPresets.byKey('cobalt').color, const Color(0xFF2554C7));
      expect(AccentSeedPresets.byKey('emerald').color, const Color(0xFF0F766E));
      expect(AccentSeedPresets.byKey('slate').color, const Color(0xFF334155));
      expect(AccentSeedPresets.byKey('amber').color, const Color(0xFFB45309));
      expect(
        AccentSeedPresets.byKey('burgundy').color,
        const Color(0xFF9F1239),
      );
    });

    test('computes concentric border radius clamped at zero', () {
      expect(AppSurfaceTokens.concentricRadius(20, 8), 12);
      expect(AppSurfaceTokens.concentricRadius(8, 12), 0);
    });

    test(
      'resolves adaptive density tokens for compact, balanced, comfortable',
      () {
        final compact = AppSurfaceTokens.forDensity(UiDensityMode.compact);
        final balanced = AppSurfaceTokens.forDensity(UiDensityMode.balanced);
        final comfortable = AppSurfaceTokens.forDensity(
          UiDensityMode.comfortable,
        );

        expect(compact.cardPadding, lessThan(balanced.cardPadding));
        expect(balanced.cardPadding, lessThan(comfortable.cardPadding));
      },
    );
  });

  group('DashboardConfig v30 Layout & Backward Compatibility', () {
    test('deserializes legacy maps safely with default colSpan and height', () {
      final cfg = DashboardConfig.fromMap(const {
        'widget_order': ['net_worth', 'budget_overview'],
        'visibility': {'net_worth': true, 'budget_overview': true},
      });

      expect(cfg.colSpanFor('net_worth'), 6);
      expect(cfg.heightFor('net_worth'), DashboardWidgetHeight.standard);
    });

    test('persists custom colSpan and height values', () {
      final cfg = DashboardConfig.defaultConfig().withWidgetLayout(
        'cash_flow_forecast',
        colSpan: 12,
        height: DashboardWidgetHeight.tall,
      );

      final roundtrip = DashboardConfig.fromMap(cfg.toMap());
      expect(roundtrip.colSpanFor('cash_flow_forecast'), 12);
      expect(
        roundtrip.heightFor('cash_flow_forecast'),
        DashboardWidgetHeight.tall,
      );
    });
  });

  group('UserSettings & AppLocalizations en/es', () {
    test('UserSettings preserves defaults when loading legacy map', () {
      final settings = UserSettings.fromMap(const {'currencyCode': 'ZAR'});
      expect(settings.currencyCode, 'ZAR');
      expect(settings.languageCode, 'en');
      expect(settings.accentSeedKey, 'cobalt');
      expect(settings.reduceMotion, isFalse);
      expect(settings.densityMode, 'balanced');
    });

    test('AppLocalizations resolves English and Spanish translations', () {
      final en = AppLocalizations(const Locale('en'));
      final es = AppLocalizations(const Locale('es'));

      expect(AppLocalizations.delegate.isSupported(const Locale('en')), isTrue);
      expect(AppLocalizations.delegate.isSupported(const Locale('es')), isTrue);
      expect(en.translate('home'), 'Home');
      expect(es.translate('home'), 'Inicio');
      expect(es.translate('settings'), 'Configuracion');
      expect(es.translate('payroll'), 'Nomina');
    });
  });
}
