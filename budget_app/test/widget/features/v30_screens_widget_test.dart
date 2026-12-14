import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hydrated_bloc/hydrated_bloc.dart';
import 'package:mocktail/mocktail.dart';
import 'package:budget_app/core/feature_flags/models/release_edition.dart';
import 'package:budget_app/core/feature_flags/presentation/bloc/feature_flags_bloc.dart';
import 'package:budget_app/core/widgets/math_amount_field.dart';
import 'package:budget_app/features/budget/presentation/widgets/navigation_drawer_v30_section.dart';
import 'package:budget_app/features/budget_alerts/domain/entities/budget_alert.dart';
import 'package:budget_app/features/budget_alerts/presentation/widgets/budget_alerts_center.dart';
import 'package:budget_app/features/business_tools/domain/usecases/calculate_business_intelligence.dart';
import 'package:budget_app/features/business_tools/presentation/pages/invoice_pipeline_page.dart';
import 'package:budget_app/features/business_tools/presentation/widgets/business_intelligence_deck.dart';
import 'package:budget_app/features/cash_flow_forecast/presentation/pages/cash_flow_forecast_page.dart';
import 'package:budget_app/features/investments/domain/entities/portfolio_rebalance_plan.dart';
import 'package:budget_app/features/investments/presentation/widgets/portfolio_rebalancer_panel.dart';

class _MockStorage extends Mock implements Storage {}

void main() {
  setUpAll(() {
    final storage = _MockStorage();
    when(() => storage.write(any(), any<dynamic>())).thenAnswer((_) async {});
    when(() => storage.read(any())).thenReturn(null);
    when(() => storage.delete(any())).thenAnswer((_) async {});
    when(storage.clear).thenAnswer((_) async {});
    HydratedBloc.storage = storage;
  });

  group('v30 UI Widgets & Feature Gating', () {
    testWidgets('MathAmountField previews and applies arithmetic expression', (
      tester,
    ) async {
      final ctrl = TextEditingController();
      int? resolved;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: MathAmountField(
              controller: ctrl,
              labelText: 'Amount',
              currencyCode: 'ZAR',
              onResolvedCents: (c) => resolved = c,
            ),
          ),
        ),
      );

      await tester.enterText(find.byType(TextFormField), '100 + 25 * 2');
      await tester.pump();
      expect(find.textContaining('ZAR 150.00'), findsOneWidget);

      await tester.tap(find.byIcon(Icons.calculate_outlined));
      await tester.pump();
      expect(resolved, 15000);
      expect(ctrl.text, '150.00');
      ctrl.dispose();
    });

    testWidgets(
      'CashFlowForecastPage renders scenario selector and forecast rows',
      (tester) async {
        await tester.pumpWidget(
          const MaterialApp(
            home: CashFlowForecastPage(
              startingLiquidBalanceCents: 500000,
              recurringMonthlyIncomeCents: 300000,
              recurringMonthlyExpenseCents: 200000,
              currencyCode: 'ZAR',
            ),
          ),
        );

        expect(find.text('Cash Flow Forecast'), findsOneWidget);
        expect(find.text('Conservative'), findsOneWidget);
        expect(find.text('Baseline'), findsOneWidget);
        expect(find.text('Growth'), findsOneWidget);
      },
    );

    testWidgets('BudgetAlertsCenter displays active alert and dismiss button', (
      tester,
    ) async {
      String? dismissedKey;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: BudgetAlertsCenter(
              currencyCode: 'ZAR',
              onAcknowledge: (k) => dismissedKey = k,
              alerts: const [
                BudgetAlert(
                  alertKey: 'b1:food:critical',
                  budgetId: 'b1',
                  categoryId: 'food',
                  categoryName: 'Food',
                  limitCents: 100000,
                  spentCents: 120000,
                  thresholdPct: 80,
                  usagePct: 120,
                  severity: BudgetAlertSeverity.critical,
                  acknowledged: false,
                ),
              ],
            ),
          ),
        ),
      );

      expect(find.textContaining('Food: 120% used'), findsOneWidget);
      await tester.tap(find.byIcon(Icons.close));
      expect(dismissedKey, 'b1:food:critical');
    });

    testWidgets(
      'PortfolioRebalancerPanel & BusinessIntelligenceDeck render KPIs',
      (tester) async {
        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: ListView(
                children: const [
                  PortfolioRebalancerPanel(
                    currencyCode: 'USD',
                    plan: PortfolioRebalancePlan(
                      totalPortfolioValueCents: 1000000,
                      newContributionCents: 0,
                      newCashOnly: false,
                      maxAbsDriftPct: 10.0,
                      needsRebalancing: true,
                      allocations: [
                        AssetClassAllocation(
                          assetClass: 'Equity',
                          currentValueCents: 700000,
                          currentPct: 70,
                          targetPct: 60,
                          driftPct: 10,
                          targetValueCents: 600000,
                          tradeDeltaCents: -100000,
                        ),
                      ],
                    ),
                  ),
                  BusinessIntelligenceDeck(
                    currencyCode: 'ZAR',
                    report: BusinessIntelligenceReport(
                      totalBilledCents: 2000000,
                      totalCollectedCents: 1500000,
                      totalOutstandingCents: 500000,
                      collectionRatePct: 75.0,
                      agingCurrentCents: 500000,
                      aging1To30Cents: 0,
                      aging31To60Cents: 0,
                      aging61To90Cents: 0,
                      aging90PlusCents: 0,
                      estimatedDsoDays: 91,
                    ),
                  ),
                ],
              ),
            ),
          ),
        );

        expect(find.text('Portfolio Rebalancer'), findsOneWidget);
        expect(find.text('Business Intelligence Deck'), findsOneWidget);
      },
    );

    testWidgets('InvoicePipelinePage renders Kanban stage headers', (
      tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: InvoicePipelinePage(
            invoices: [
              PipelineInvoiceCard(
                id: '1',
                invoiceNumber: 'INV-001',
                clientName: 'Acme Corp',
                status: 'sent',
                totalCents: 250000,
                currencyCode: 'ZAR',
              ),
            ],
          ),
        ),
      );

      expect(find.text('Invoice Pipeline Board'), findsOneWidget);
      expect(find.text('Sent (1)'), findsOneWidget);
      expect(find.text('INV-001'), findsOneWidget);
    });

    testWidgets(
      'NavigationDrawerV30Section hides Payroll in Personal edition',
      (tester) async {
        await tester.pumpWidget(
          MaterialApp(
            home: BlocProvider<FeatureFlagsBloc>(
              create: (_) => FeatureFlagsBloc(
                initialDefaultEdition: ReleaseEdition.personal,
              ),
              child: const Scaffold(
                body: SingleChildScrollView(
                  child: NavigationDrawerV30Section(),
                ),
              ),
            ),
          ),
        );

        expect(find.text('Cash Flow Forecast'), findsOneWidget);
        expect(find.text('Dividends & Yield'), findsOneWidget);
        expect(find.text('Payroll & Payslips'), findsNothing);
        expect(find.text('Inventory Library'), findsNothing);
      },
    );

    testWidgets(
      'NavigationDrawerV30Section shows Payroll and hides Dividends in Business edition',
      (tester) async {
        await tester.pumpWidget(
          MaterialApp(
            home: BlocProvider<FeatureFlagsBloc>(
              create: (_) => FeatureFlagsBloc(
                initialDefaultEdition: ReleaseEdition.business,
              ),
              child: const Scaffold(
                body: SingleChildScrollView(
                  child: NavigationDrawerV30Section(),
                ),
              ),
            ),
          ),
        );

        expect(find.text('Payroll & Payslips'), findsOneWidget);
        expect(find.text('Inventory Library'), findsOneWidget);
        expect(find.text('Dividends & Yield'), findsNothing);
      },
    );
  });
}
