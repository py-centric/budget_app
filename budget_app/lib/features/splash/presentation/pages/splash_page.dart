import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/theme/app_spacing.dart';
import '../../../app_lock/presentation/bloc/app_lock_bloc.dart';
import '../../../app_lock/presentation/bloc/app_lock_state.dart';
import '../../../app_lock/presentation/pages/lock_screen_page.dart';
import '../../../budget/presentation/pages/home_page.dart';

class SplashPage extends StatefulWidget {
  const SplashPage({super.key});

  @override
  State<SplashPage> createState() => _SplashPageState();
}

class _SplashPageState extends State<SplashPage>
    with SingleTickerProviderStateMixin {
  late AnimationController _controller;
  late Animation<double> _fadeAnimation;

  bool _timerElapsed = false;
  bool _hasNavigated = false;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      duration: const Duration(milliseconds: 800),
      vsync: this,
    );
    _fadeAnimation = CurvedAnimation(parent: _controller, curve: Curves.easeIn);
    _controller.forward();

    Timer(const Duration(milliseconds: 1500), () {
      if (!mounted) return;
      _timerElapsed = true;
      _tryNavigate(context.read<AppLockBloc>().state);
    });

    // Safety fallback: if AppLockBloc stalls (e.g. locked desktop keyring),
    // proceed to HomePage rather than hanging indefinitely.
    Timer(const Duration(milliseconds: 3500), () {
      if (!mounted || _hasNavigated) return;
      _timerElapsed = true;
      _forceNavigateHome();
    });
  }

  void _forceNavigateHome() {
    if (!mounted || _hasNavigated) return;
    _hasNavigated = true;
    Navigator.of(context).pushReplacement(
      PageRouteBuilder(
        pageBuilder: (context, animation, secondaryAnimation) =>
            const HomePage(),
        transitionsBuilder: (context, animation, secondaryAnimation, child) {
          return FadeTransition(opacity: animation, child: child);
        },
      ),
    );
  }

  void _tryNavigate(AppLockState appLockState) {
    if (!mounted || !_timerElapsed || _hasNavigated) return;
    if (appLockState.status == AppLockStatus.initial ||
        appLockState.status == AppLockStatus.loading) {
      return;
    }
    _hasNavigated = true;
    final shouldShowLock =
        appLockState.settings.isEnabled &&
        appLockState.status != AppLockStatus.authenticated &&
        appLockState.status != AppLockStatus.loaded;

    if (shouldShowLock) {
      Navigator.of(context).pushReplacement(
        PageRouteBuilder(
          pageBuilder: (navContext, animation, secondaryAnimation) =>
              LockScreenPage(
                onUnlocked: () {
                  Navigator.of(navContext).pushReplacement(
                    PageRouteBuilder(
                      pageBuilder: (_, _, _) => const HomePage(),
                      transitionsBuilder: (_, anim, _, child) =>
                          FadeTransition(opacity: anim, child: child),
                    ),
                  );
                },
              ),
          transitionsBuilder: (context, animation, secondaryAnimation, child) {
            return FadeTransition(opacity: animation, child: child);
          },
        ),
      );
    } else {
      Navigator.of(context).pushReplacement(
        PageRouteBuilder(
          pageBuilder: (context, animation, secondaryAnimation) =>
              const HomePage(),
          transitionsBuilder: (context, animation, secondaryAnimation, child) {
            return FadeTransition(opacity: animation, child: child);
          },
        ),
      );
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return BlocListener<AppLockBloc, AppLockState>(
      listener: (context, state) => _tryNavigate(state),
      child: Scaffold(
        body: Center(
          child: FadeTransition(
            opacity: _fadeAnimation,
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text(
                  'Budget App',
                  style: Theme.of(context).textTheme.headlineLarge?.copyWith(
                    fontWeight: FontWeight.bold,
                    color: colorScheme.primary,
                  ),
                ),
                const SizedBox(height: AppSpacing.md),
                Text(
                  'Built by PyCentric',
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: AppSpacing.xxl),
                const CircularProgressIndicator.adaptive(),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
