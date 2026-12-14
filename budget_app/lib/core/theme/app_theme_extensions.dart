import 'package:material_ui/material_ui.dart';
import 'app_surface_tokens.dart';
import 'domain_colors.dart';
import 'expressive_shapes.dart';

class AppThemeExtensions {
  static ThemeData extend(
    ThemeData theme,
    DomainColors domainColors, {
    UiDensityMode density = UiDensityMode.balanced,
  }) {
    return theme.copyWith(
      extensions: [domainColors, AppSurfaceTokens.forDensity(density)],
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        shape: ExpressiveShapes.cardShape,
      ),
      dialogTheme: theme.dialogTheme.copyWith(
        shape: theme.dialogTheme.shape ?? ExpressiveShapes.dialogShape,
      ),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return theme.colorScheme.onPrimary;
          }
          return null;
        }),
        trackColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return theme.colorScheme.primary;
          }
          return null;
        }),
      ),
    );
  }
}
