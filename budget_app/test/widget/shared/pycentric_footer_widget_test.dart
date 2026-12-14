import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:budget_app/shared/widgets/adaptive_workspace_shell.dart';
import 'package:budget_app/shared/widgets/pycentric_footer_widget.dart';
import 'package:budget_app/shared/widgets/branding_footer.dart';

void main() {
  group('PyCentricFooterWidget', () {
    testWidgets('renders Developed by PyCentric text', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(home: Scaffold(body: PyCentricFooterWidget())),
      );

      expect(find.text('Developed by PyCentric'), findsOneWidget);
    });

    testWidgets('adapts to dark mode theme', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData.dark(),
          home: const Scaffold(body: PyCentricFooterWidget()),
        ),
      );

      expect(find.text('Developed by PyCentric'), findsOneWidget);
    });

    testWidgets('opens PyCentricAboutDialog on tap', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(home: Scaffold(body: PyCentricFooterWidget())),
      );

      await tester.tap(find.text('Developed by PyCentric'));
      await tester.pumpAndSettle();

      expect(find.text('PyCentric'), findsOneWidget);
      expect(find.text('Close'), findsOneWidget);
    });
  });

  group('BrandingFooter', () {
    testWidgets(
      'renders Developed by PyCentric text and triggers dialog on tap',
      (tester) async {
        await tester.pumpWidget(
          const MaterialApp(home: Scaffold(body: BrandingFooter())),
        );

        expect(find.text('Developed by PyCentric'), findsOneWidget);

        await tester.tap(find.text('Developed by PyCentric'));
        await tester.pumpAndSettle();

        expect(find.text('PyCentric'), findsOneWidget);
        expect(find.text('Close'), findsOneWidget);
      },
    );
  });

  group('AdaptiveWorkspaceShell', () {
    testWidgets(
      'sub-page always renders BackButton and bottom NavigationBar on compact mobile',
      (tester) async {
        tester.view.physicalSize = const Size(400, 800);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(() => tester.view.resetPhysicalSize());
        addTearDown(() => tester.view.resetDevicePixelRatio());

        await tester.pumpWidget(
          MaterialApp(
            home: AdaptiveWorkspaceShell(
              selectedIndex: 1,
              appBar: AppBar(title: const Text('Category Breakdown')),
              body: const Center(child: Text('Subpage Content')),
            ),
          ),
        );

        expect(find.byType(BackButton), findsOneWidget);
        expect(find.byType(NavigationBar), findsOneWidget);
        expect(find.text('Category Breakdown'), findsOneWidget);
      },
    );

    testWidgets(
      'sub-page renders BackButton and docked sidebar on desktop (>= 1200dp)',
      (tester) async {
        AdaptiveWorkspaceShell.isSidebarCollapsed.value = false;
        tester.view.physicalSize = const Size(1440, 900);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(() => tester.view.resetPhysicalSize());
        addTearDown(() => tester.view.resetDevicePixelRatio());

        await tester.pumpWidget(
          MaterialApp(
            home: AdaptiveWorkspaceShell(
              selectedIndex: 3,
              drawer: const SizedBox(child: Text('Docked Sidebar')),
              appBar: AppBar(title: const Text('Financial Tools')),
              body: const Center(child: Text('Tools Content')),
            ),
          ),
        );

        expect(find.byType(BackButton), findsOneWidget);
        expect(find.text('Docked Sidebar'), findsOneWidget);
        expect(find.text('Financial Tools'), findsOneWidget);
      },
    );

    testWidgets(
      'desktop sidebar collapses to 72px rail and expands back to 296px',
      (tester) async {
        AdaptiveWorkspaceShell.isSidebarCollapsed.value = false;
        tester.view.physicalSize = const Size(1440, 900);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(() => tester.view.resetPhysicalSize());
        addTearDown(() => tester.view.resetDevicePixelRatio());
        addTearDown(
          () => AdaptiveWorkspaceShell.isSidebarCollapsed.value = false,
        );

        await tester.pumpWidget(
          MaterialApp(
            home: AdaptiveWorkspaceShell(
              selectedIndex: 0,
              isHomePage: true,
              drawer: const SizedBox(child: Text('Full Sidebar View')),
              appBar: AppBar(title: const Text('Dashboard')),
              body: const Center(child: Text('Main Dashboard')),
            ),
          ),
        );

        // Initially expanded at 296px
        expect(find.text('Full Sidebar View'), findsOneWidget);
        final sidebarFinder = find.byKey(
          const ValueKey('docked_collapsible_sidebar'),
        );
        expect(tester.getSize(sidebarFinder).width, 296.0);

        // Tap the AppBar sidebar toggle button to collapse
        await tester.tap(find.byKey(const ValueKey('appbar_sidebar_toggle')));
        await tester.pumpAndSettle();

        expect(AdaptiveWorkspaceShell.isSidebarCollapsed.value, isTrue);
        expect(tester.getSize(sidebarFinder).width, 72.0);
        expect(find.text('Full Sidebar View'), findsNothing);
        expect(
          find.byKey(const ValueKey('sidebar_expand_button')),
          findsOneWidget,
        );

        // Tap the expand button inside the collapsed 72px rail
        await tester.tap(find.byKey(const ValueKey('sidebar_expand_button')));
        await tester.pumpAndSettle();

        expect(AdaptiveWorkspaceShell.isSidebarCollapsed.value, isFalse);
        expect(tester.getSize(sidebarFinder).width, 296.0);
        expect(find.text('Full Sidebar View'), findsOneWidget);
      },
    );
  });
}
