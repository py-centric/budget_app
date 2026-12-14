import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/feature_flags/models/feature_flag.dart';
import 'package:budget_app/core/feature_flags/presentation/widgets/feature_gate.dart';
import 'package:budget_app/features/auto_categorizer/presentation/pages/category_learning_manager_page.dart';
import 'package:budget_app/features/business_tools/data/repositories/inventory_repository.dart';
import 'package:budget_app/features/business_tools/presentation/pages/inventory_library_page.dart';
import 'package:budget_app/features/business_tools/presentation/pages/invoice_pipeline_page.dart';
import 'package:budget_app/features/cash_flow_forecast/presentation/pages/cash_flow_forecast_page.dart';
import 'package:budget_app/features/dividends/presentation/pages/dividend_tracker_page.dart';
import 'package:budget_app/features/milestones/presentation/pages/milestones_page.dart';
import 'package:budget_app/features/payroll/presentation/pages/payroll_page.dart';
import 'package:budget_app/features/physical_assets/presentation/pages/physical_assets_page.dart';
import 'package:budget_app/features/recurring_bills/presentation/pages/recurring_bills_page.dart';
import 'navigation_drawer_sections.dart';

/// Feature-gated drawer section exposing all v30 offline-first tools.
class NavigationDrawerV30Section extends StatelessWidget {
  const NavigationDrawerV30Section({super.key});

  void _open(BuildContext context, Widget page) {
    closeDrawerIfOpen(context);
    Navigator.push(context, MaterialPageRoute(builder: (_) => page));
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsetsDirectional.fromSTEB(16, 12, 16, 4),
          child: Text(
            'Planning, Wealth & Operations',
            style: Theme.of(context).textTheme.labelLarge?.copyWith(
              color: Theme.of(context).colorScheme.primary,
            ),
          ),
        ),
        FeatureGate(
          flag: FeatureFlag.cashFlowForecast,
          child: ListTile(
            dense: true,
            leading: const Icon(Icons.timeline_outlined, size: 20),
            title: const Text('Cash Flow Forecast'),
            onTap: () => _open(context, const CashFlowForecastPage()),
          ),
        ),
        FeatureGate(
          flag: FeatureFlag.budgetMilestones,
          child: ListTile(
            dense: true,
            leading: const Icon(Icons.flag_outlined, size: 20),
            title: const Text('Budget Milestones'),
            onTap: () => _open(context, const MilestonesPage()),
          ),
        ),
        FeatureGate(
          flag: FeatureFlag.recurringBills,
          child: ListTile(
            dense: true,
            leading: const Icon(Icons.repeat_outlined, size: 20),
            title: const Text('Recurring Bills'),
            onTap: () => _open(context, const RecurringBillsPage()),
          ),
        ),
        FeatureGate(
          flag: FeatureFlag.localAutoCategorizer,
          child: ListTile(
            dense: true,
            leading: const Icon(Icons.auto_awesome_outlined, size: 20),
            title: const Text('Category Learning'),
            onTap: () => _open(context, const CategoryLearningManagerPage()),
          ),
        ),
        FeatureGate(
          flag: FeatureFlag.physicalAssets,
          child: ListTile(
            dense: true,
            leading: const Icon(
              Icons.precision_manufacturing_outlined,
              size: 20,
            ),
            title: const Text('Physical Assets'),
            onTap: () => _open(context, const PhysicalAssetsPage()),
          ),
        ),
        FeatureGate(
          flag: FeatureFlag.dividendTracking,
          child: ListTile(
            dense: true,
            leading: const Icon(Icons.paid_outlined, size: 20),
            title: const Text('Dividends & Yield'),
            onTap: () => _open(context, const DividendTrackerPage()),
          ),
        ),
        FeatureGate(
          flag: FeatureFlag.payrollManagement,
          child: ListTile(
            dense: true,
            leading: const Icon(Icons.badge_outlined, size: 20),
            title: const Text('Payroll & Payslips'),
            onTap: () => _open(context, const PayrollPage()),
          ),
        ),
        FeatureGate(
          flag: FeatureFlag.inventoryCatalog,
          child: ListTile(
            dense: true,
            leading: const Icon(Icons.inventory_2_outlined, size: 20),
            title: const Text('Inventory Library'),
            onTap: () {
              final repo = context.read<InventoryRepository>();
              _open(context, InventoryLibraryPage(repository: repo));
            },
          ),
        ),
        FeatureGate(
          flag: FeatureFlag.invoicePipelineAndSchedules,
          child: ListTile(
            dense: true,
            leading: const Icon(Icons.view_kanban_outlined, size: 20),
            title: const Text('Invoice Pipeline'),
            onTap: () => _open(context, const InvoicePipelinePage()),
          ),
        ),
      ],
    );
  }
}
