import 'package:cupertino_ui/cupertino_ui.dart';
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:hydrated_bloc/hydrated_bloc.dart';
import 'package:path_provider/path_provider.dart';

import 'core/di/app_module.dart';
import 'core/localization/app_localizations.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/domain_colors.dart';
import 'core/widgets/adaptive_platform.dart';
import 'features/app_lock/presentation/bloc/app_lock_bloc.dart';
import 'features/app_lock/presentation/bloc/app_lock_event.dart';
import 'features/settings/presentation/bloc/settings_bloc.dart';
import 'features/splash/presentation/pages/splash_page.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  try {
    debugPrint('[Startup] Building HydratedStorage...');
    HydratedBloc.storage = await HydratedStorage.build(
      storageDirectory: kIsWeb
          ? HydratedStorage.webStorageDirectory
          : await getApplicationDocumentsDirectory(),
    );

    debugPrint('[Startup] Initializing AppModule...');
    final appModule = AppModule();
    await appModule.init();

    debugPrint('[Startup] Launching BudgetApp...');
    runApp(
      MultiRepositoryProvider(
        providers: appModule.repositoryProviders,
        child: BudgetApp(appModule: appModule),
      ),
    );
  } catch (e, stack) {
    debugPrint('Startup initialization failed: $e\n$stack');
    runApp(
      MaterialApp(
        debugShowCheckedModeBanner: false,
        home: Scaffold(
          body: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Text('Failed to initialize app: $e'),
            ),
          ),
        ),
      ),
    );
  }
}

class BudgetApp extends StatelessWidget {
  final AppModule appModule;

  const BudgetApp({super.key, required this.appModule});

  @override
  Widget build(BuildContext context) {
    return MultiBlocProvider(
      providers: appModule.blocProviders,
      child: BlocBuilder<SettingsBloc, SettingsState>(
        builder: (context, state) {
          final seedColor = Color(state.settings.seedColor);
          final domainColors = DomainColors(
            incomeColor: Color(state.settings.incomeColor),
            expenseColor: Color(state.settings.expenseColor),
          );

          ThemeMode mode;
          ThemeData? darkTheme;
          switch (state.settings.themeMode) {
            case 'light':
              mode = ThemeMode.light;
              break;
            case 'dark':
              mode = ThemeMode.dark;
              break;
            case 'oled':
              mode = ThemeMode.dark;
              darkTheme = AppTheme.oledDarkTheme(seedColor, domainColors);
              break;
            case 'high_contrast':
              mode = ThemeMode.dark;
              darkTheme = AppTheme.highContrastTheme(seedColor, domainColors);
              break;
            default:
              mode = ThemeMode.system;
          }

          return _AppLifecycleGuard(
            child: MaterialApp(
              title: 'Budget App',
              debugShowCheckedModeBanner: false,
              localizationsDelegates: const [
                AppLocalizations.delegate,
                DefaultCupertinoLocalizations.delegate,
                DefaultMaterialLocalizations.delegate,
              ],
              supportedLocales: const [Locale('en')],
              theme: AppTheme.lightTheme(seedColor, domainColors),
              darkTheme:
                  darkTheme ?? AppTheme.darkTheme(seedColor, domainColors),
              highContrastTheme: AppTheme.highContrastTheme(
                seedColor,
                domainColors,
              ),
              highContrastDarkTheme: AppTheme.highContrastTheme(
                seedColor,
                domainColors,
              ),
              themeMode: mode,
              builder: (ctx, child) {
                if (child == null) return const SizedBox.shrink();
                if (isCupertinoPlatform(ctx)) {
                  return CupertinoTheme(
                    data: AppTheme.cupertinoTheme(Theme.of(ctx)),
                    child: child,
                  );
                }
                return child;
              },
              home: const SplashPage(),
            ),
          );
        },
      ),
    );
  }
}

class _AppLifecycleGuard extends StatefulWidget {
  final Widget child;

  const _AppLifecycleGuard({required this.child});

  @override
  State<_AppLifecycleGuard> createState() => _AppLifecycleGuardState();
}

class _AppLifecycleGuardState extends State<_AppLifecycleGuard>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final bloc = context.read<AppLockBloc>();
    if (state == AppLifecycleState.paused) {
      bloc.add(AppLockAppPaused());
    } else if (state == AppLifecycleState.resumed) {
      bloc.add(AppLockAppResumed());
    }
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
