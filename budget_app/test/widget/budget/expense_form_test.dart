import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:mocktail/mocktail.dart';
import 'package:bloc_test/bloc_test.dart';
import 'package:budget_app/features/budget/presentation/widgets/expense_form.dart';
import 'package:budget_app/features/budget/domain/entities/category.dart';
import 'package:budget_app/features/settings/presentation/bloc/settings_bloc.dart';

class MockSettingsBloc extends MockBloc<SettingsEvent, SettingsState>
    implements SettingsBloc {}

void main() {
  late MockSettingsBloc mockSettingsBloc;

  setUp(() {
    mockSettingsBloc = MockSettingsBloc();
    when(() => mockSettingsBloc.state).thenReturn(const SettingsState());
  });

  final testCategories = [
    const Category(
      id: '1',
      name: 'Groceries',
      type: CategoryType.expense,
      icon: 'shopping_cart',
    ),
    const Category(
      id: '2',
      name: 'Transport',
      type: CategoryType.expense,
      icon: 'directions_car',
    ),
  ];

  group('ExpenseForm Widget Tests', () {
    testWidgets('should render correctly', (WidgetTester tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: BlocProvider<SettingsBloc>.value(
            value: mockSettingsBloc,
            child: Scaffold(
              body: ExpenseForm(
                categories: testCategories,
                onSubmit:
                    (
                      id,
                      amount,
                      categoryId,
                      description,
                      date, {
                      endDate,
                      interval,
                      isRecurring = false,
                      unit,
                      isPotential = false,
                      splits,
                      accountId,
                    }) {},
              ),
            ),
          ),
        ),
      );

      expect(find.text('Add Expense'), findsNWidgets(2));
      expect(find.text('Amount'), findsOneWidget);
      expect(find.text('Category'), findsOneWidget);
      expect(find.text('Description (optional)'), findsOneWidget);
    });

    testWidgets('should show validation error for empty amount', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          home: BlocProvider<SettingsBloc>.value(
            value: mockSettingsBloc,
            child: Scaffold(
              body: ExpenseForm(
                categories: testCategories,
                onSubmit:
                    (
                      id,
                      amount,
                      categoryId,
                      description,
                      date, {
                      endDate,
                      interval,
                      isRecurring = false,
                      unit,
                      isPotential = false,
                      splits,
                      accountId,
                    }) {},
              ),
            ),
          ),
        ),
      );

      final button = find.widgetWithText(ElevatedButton, 'Add Expense');
      await tester.ensureVisible(button);
      await tester.tap(button);
      await tester.pumpAndSettle();

      expect(find.text('Please enter an amount'), findsOneWidget);
    });

    testWidgets('should show validation error for zero amount', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          home: BlocProvider<SettingsBloc>.value(
            value: mockSettingsBloc,
            child: Scaffold(
              body: ExpenseForm(
                categories: testCategories,
                onSubmit:
                    (
                      id,
                      amount,
                      categoryId,
                      description,
                      date, {
                      endDate,
                      interval,
                      isRecurring = false,
                      unit,
                      isPotential = false,
                      splits,
                      accountId,
                    }) {},
              ),
            ),
          ),
        ),
      );

      await tester.enterText(find.widgetWithText(TextFormField, 'Amount'), '0');
      final button = find.widgetWithText(ElevatedButton, 'Add Expense');
      await tester.ensureVisible(button);
      await tester.tap(button);
      await tester.pumpAndSettle();

      expect(
        find.text('Please enter a valid positive amount or expression'),
        findsOneWidget,
      );
    });

    testWidgets('should show validation error for no category selected', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(
        MaterialApp(
          home: BlocProvider<SettingsBloc>.value(
            value: mockSettingsBloc,
            child: Scaffold(
              body: ExpenseForm(
                categories: const [],
                onSubmit:
                    (
                      id,
                      amount,
                      categoryId,
                      description,
                      date, {
                      endDate,
                      interval,
                      isRecurring = false,
                      unit,
                      isPotential = false,
                      splits,
                      accountId,
                    }) {},
              ),
            ),
          ),
        ),
      );

      await tester.enterText(
        find.widgetWithText(TextFormField, 'Amount'),
        '50',
      );
      final button = find.widgetWithText(ElevatedButton, 'Add Expense');
      await tester.ensureVisible(button);
      await tester.tap(button);
      await tester.pumpAndSettle();

      expect(find.text('Please select a category'), findsOneWidget);
    });
  });
}
