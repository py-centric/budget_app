import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:material_ui/material_ui.dart';
import 'app_spacing.dart';
import 'app_theme_extensions.dart';
import 'domain_colors.dart';
import 'expressive_shapes.dart';
import 'expressive_typography.dart';

class AppTheme {
  AppTheme._();

  /// PyCentric Brand Design Tokens
  static const Color pycentricViolet = Color(0xFF702DE2);
  static const Color pycentricElectricBlue = Color(0xFF4721FB);
  static const Color pycentricVibrantCyan = Color(0xFF00EFFC);
  static const Color pycentricSlateCharcoal = Color(0xFF0F172A);
  static const Color pycentricSoftLavender = Color(0xFFF5F3FF);

  static const List<FontFeature> tabularFigures =
      ExpressiveTypography.tabularFigures;

  static ThemeData lightTheme(Color seedColor, DomainColors domainColors) {
    final scheme = ColorScheme.fromSeed(
      seedColor: seedColor,
      brightness: Brightness.light,
      dynamicSchemeVariant: DynamicSchemeVariant.expressive,
    );
    return AppThemeExtensions.extend(_baseTheme(scheme), domainColors);
  }

  static ThemeData darkTheme(Color seedColor, DomainColors domainColors) {
    final scheme = ColorScheme.fromSeed(
      seedColor: seedColor,
      brightness: Brightness.dark,
      dynamicSchemeVariant: DynamicSchemeVariant.expressive,
    );
    return AppThemeExtensions.extend(_baseTheme(scheme), domainColors);
  }

  static ThemeData oledDarkTheme(Color seedColor, DomainColors domainColors) {
    final colorScheme =
        ColorScheme.fromSeed(
          seedColor: seedColor,
          brightness: Brightness.dark,
          dynamicSchemeVariant: DynamicSchemeVariant.expressive,
        ).copyWith(
          surface: const Color(0xFF000000),
          onSurface: const Color(0xFFE5E7EB),
          surfaceContainerLowest: const Color(0xFF000000),
          surfaceContainerLow: const Color(0xFF0A0A0A),
          surfaceContainer: const Color(0xFF121212),
          surfaceContainerHigh: const Color(0xFF1A1A1A),
          surfaceContainerHighest: const Color(0xFF242424),
          surfaceBright: const Color(0xFF2C2C2C),
          surfaceDim: const Color(0xFF050505),
        );

    return AppThemeExtensions.extend(_baseTheme(colorScheme), domainColors);
  }

  static ThemeData highContrastTheme(
    Color seedColor,
    DomainColors domainColors,
  ) {
    const highContrastColorScheme = ColorScheme(
      brightness: Brightness.dark,
      primary: Color(0xFF00FFFF),
      onPrimary: Color(0xFF000000),
      primaryContainer: Color(0xFF004D4D),
      onPrimaryContainer: Color(0xFFFFFFFF),
      secondary: Color(0xFFFFFF00),
      onSecondary: Color(0xFF000000),
      secondaryContainer: Color(0xFF4D4D00),
      onSecondaryContainer: Color(0xFFFFFFFF),
      surface: Color(0xFF000000),
      onSurface: Color(0xFFFFFFFF),
      onSurfaceVariant: Color(0xFFF0F0F0),
      surfaceContainerLowest: Color(0xFF000000),
      surfaceContainerLow: Color(0xFF000000),
      surfaceContainer: Color(0xFF0A0A0A),
      surfaceContainerHigh: Color(0xFF141414),
      surfaceContainerHighest: Color(0xFF1E1E1E),
      surfaceBright: Color(0xFF282828),
      surfaceDim: Color(0xFF000000),
      error: Color(0xFFFF3333),
      onError: Color(0xFF000000),
      errorContainer: Color(0xFF5C0000),
      onErrorContainer: Color(0xFFFFFFFF),
      outline: Color(0xFFFFFFFF),
      outlineVariant: Color(0xFFE0E0E0),
    );

    const highContrastDomainColors = DomainColors(
      incomeColor: Color(0xFF00FF66),
      expenseColor: Color(0xFFFF3333),
      warningColor: Color(0xFFFFFF00),
      projectedColor: Color(0xFF00FFFF),
      transferColor: Color(0xFF00FFFF),
    );

    final base = _baseTheme(highContrastColorScheme);
    const hcBorder = BorderSide(color: Color(0xFFFFFFFF), width: 1.5);

    return AppThemeExtensions.extend(
      base.copyWith(
        appBarTheme: base.appBarTheme.copyWith(
          shape: const Border(
            bottom: BorderSide(color: Color(0xFFFFFFFF), width: 1.5),
          ),
        ),
        cardTheme: base.cardTheme.copyWith(
          shape: RoundedRectangleBorder(
            borderRadius: ExpressiveShapes.cardRadius,
            side: hcBorder,
          ),
        ),
        dividerTheme: const DividerThemeData(
          color: Color(0xFFFFFFFF),
          thickness: 1.5,
        ),
        inputDecorationTheme: base.inputDecorationTheme.copyWith(
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(ExpressiveShapes.medium),
            borderSide: const BorderSide(color: Color(0xFFFFFFFF), width: 2.0),
          ),
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(ExpressiveShapes.medium),
            borderSide: hcBorder,
          ),
          focusedBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(ExpressiveShapes.medium),
            borderSide: const BorderSide(color: Color(0xFF00FFFF), width: 2.5),
          ),
        ),
        dialogTheme: base.dialogTheme.copyWith(
          shape: RoundedRectangleBorder(
            borderRadius: ExpressiveShapes.dialogRadius,
            side: const BorderSide(color: Color(0xFFFFFFFF), width: 2.0),
          ),
        ),
        outlinedButtonTheme: OutlinedButtonThemeData(
          style: OutlinedButton.styleFrom(
            foregroundColor: const Color(0xFF00FFFF),
            side: hcBorder,
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.lg,
              vertical: 14,
            ),
            shape: ExpressiveShapes.pillShape,
          ),
        ),
        listTileTheme: base.listTileTheme.copyWith(
          textColor: const Color(0xFFFFFFFF),
          iconColor: const Color(0xFF00FFFF),
        ),
      ),
      highContrastDomainColors,
    );
  }

  /// Derives a [CupertinoThemeData] from the active Material [ThemeData]
  /// so iOS/macOS Cupertino widgets honor Light, Dark, OLED, and High Contrast
  /// modes plus the user's seed color.
  static CupertinoThemeData cupertinoTheme(ThemeData theme) {
    final scheme = theme.colorScheme;
    return CupertinoThemeData(
      brightness: scheme.brightness,
      primaryColor: scheme.primary,
      primaryContrastingColor: scheme.onPrimary,
      scaffoldBackgroundColor: scheme.surface,
      barBackgroundColor: scheme.surfaceContainerLow.withValues(alpha: 0.94),
      textTheme: CupertinoTextThemeData(
        primaryColor: scheme.primary,
        textStyle: theme.textTheme.bodyMedium?.copyWith(
          color: scheme.onSurface,
        ),
        navTitleTextStyle: theme.textTheme.titleMedium?.copyWith(
          fontWeight: FontWeight.w600,
          color: scheme.onSurface,
        ),
        navLargeTitleTextStyle: theme.textTheme.headlineMedium?.copyWith(
          fontWeight: FontWeight.w700,
          color: scheme.onSurface,
        ),
      ),
    );
  }

  static ThemeData _baseTheme(ColorScheme colorScheme) {
    final textTheme = ExpressiveTypography.textTheme(colorScheme);
    final outlineSubtle = colorScheme.outlineVariant.withValues(alpha: 0.55);
    final rMd = BorderRadius.circular(ExpressiveShapes.medium);

    return ThemeData(
      useMaterial3: true,
      colorScheme: colorScheme,
      brightness: colorScheme.brightness,
      textTheme: textTheme,
      scaffoldBackgroundColor: colorScheme.surface,
      pageTransitionsTheme: const PageTransitionsTheme(
        builders: {
          TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
          TargetPlatform.macOS: CupertinoPageTransitionsBuilder(),
          TargetPlatform.android: PredictiveBackPageTransitionsBuilder(),
          TargetPlatform.linux: FadeForwardsPageTransitionsBuilder(),
          TargetPlatform.windows: FadeForwardsPageTransitionsBuilder(),
          TargetPlatform.fuchsia: FadeForwardsPageTransitionsBuilder(),
        },
      ),
      appBarTheme: AppBarTheme(
        centerTitle: false,
        elevation: 0,
        scrolledUnderElevation: 0,
        backgroundColor: colorScheme.surface,
        foregroundColor: colorScheme.onSurface,
        surfaceTintColor: Colors.transparent,
        shape: Border(bottom: BorderSide(color: outlineSubtle)),
        titleTextStyle: textTheme.titleLarge?.copyWith(
          fontSize: 20,
          fontWeight: FontWeight.w700,
          letterSpacing: -0.2,
          color: colorScheme.onSurface,
        ),
      ),
      cardTheme: CardThemeData(
        elevation: 0,
        color: colorScheme.surfaceContainerLow,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: ExpressiveShapes.cardRadius,
          side: BorderSide(color: outlineSubtle),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        border: OutlineInputBorder(
          borderRadius: rMd,
          borderSide: BorderSide(color: colorScheme.outlineVariant),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: rMd,
          borderSide: BorderSide(color: outlineSubtle),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: rMd,
          borderSide: BorderSide(color: colorScheme.primary, width: 2),
        ),
        filled: true,
        fillColor: colorScheme.surfaceContainerLow,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: 14,
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.lg,
            vertical: 14,
          ),
          textStyle: textTheme.labelLarge,
          shape: ExpressiveShapes.pillShape,
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          elevation: 0,
          backgroundColor: colorScheme.primaryContainer,
          foregroundColor: colorScheme.onPrimaryContainer,
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.lg,
            vertical: AppSpacing.sm + AppSpacing.xs,
          ),
          textStyle: textTheme.labelLarge,
          shape: ExpressiveShapes.pillShape,
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.lg,
            vertical: 14,
          ),
          side: BorderSide(color: colorScheme.outlineVariant),
          textStyle: textTheme.labelLarge,
          shape: ExpressiveShapes.pillShape,
        ),
      ),
      floatingActionButtonTheme: FloatingActionButtonThemeData(
        elevation: 2,
        highlightElevation: 4,
        backgroundColor: colorScheme.primaryContainer,
        foregroundColor: colorScheme.onPrimaryContainer,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(ExpressiveShapes.largeIncreased),
        ),
      ),
      segmentedButtonTheme: SegmentedButtonThemeData(
        style: ButtonStyle(
          shape: const WidgetStatePropertyAll(ExpressiveShapes.pillShape),
          side: WidgetStatePropertyAll(BorderSide(color: outlineSubtle)),
        ),
      ),
      chipTheme: ChipThemeData(
        shape: RoundedRectangleBorder(
          borderRadius: ExpressiveShapes.chipRadius,
        ),
        side: BorderSide(color: outlineSubtle),
      ),
      dividerTheme: DividerThemeData(color: outlineSubtle, thickness: 1),
      drawerTheme: DrawerThemeData(
        backgroundColor: colorScheme.surfaceContainerLow,
        surfaceTintColor: Colors.transparent,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.only(
            topRight: Radius.circular(ExpressiveShapes.extraLarge),
            bottomRight: Radius.circular(ExpressiveShapes.extraLarge),
          ),
        ),
      ),
      listTileTheme: ListTileThemeData(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(ExpressiveShapes.medium),
        ),
        selectedTileColor: colorScheme.primaryContainer.withValues(alpha: 0.45),
        selectedColor: colorScheme.primary,
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: colorScheme.surfaceContainerHigh,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: ExpressiveShapes.dialogRadius,
          side: BorderSide(color: outlineSubtle),
        ),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: colorScheme.surfaceContainerLow,
        surfaceTintColor: Colors.transparent,
        showDragHandle: true,
        shape: ExpressiveShapes.sheetShape,
      ),
      navigationBarTheme: NavigationBarThemeData(
        elevation: 0,
        height: 72,
        backgroundColor: colorScheme.surfaceContainer,
        indicatorColor: colorScheme.primaryContainer,
        surfaceTintColor: Colors.transparent,
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        iconTheme: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return IconThemeData(color: colorScheme.onPrimaryContainer);
          }
          return IconThemeData(color: colorScheme.onSurfaceVariant);
        }),
      ),
      navigationRailTheme: NavigationRailThemeData(
        elevation: 0,
        backgroundColor: colorScheme.surfaceContainerLow,
        indicatorColor: colorScheme.primaryContainer,
        selectedIconTheme: IconThemeData(color: colorScheme.onPrimaryContainer),
        unselectedIconTheme: IconThemeData(color: colorScheme.onSurfaceVariant),
        labelType: NavigationRailLabelType.all,
      ),
      navigationDrawerTheme: NavigationDrawerThemeData(
        backgroundColor: colorScheme.surfaceContainerLow,
        surfaceTintColor: Colors.transparent,
        indicatorColor: colorScheme.primaryContainer,
      ),
    );
  }
}
