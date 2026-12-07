import 'package:flutter/material.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/core/theme/domain_colors.dart';
import 'package:budget_app/shared/widgets/adaptive_workspace_shell.dart';
import 'package:budget_app/shared/widgets/branding_footer.dart';
import 'net_worth_calculator_page.dart';
import 'loan_calculator_page.dart';
import 'savings_calculator_page.dart';
import 'saved_calculations_page.dart';
import 'rate_converter_page.dart';
import '../../../../features/emergency_fund/presentation/pages/emergency_calculator_screen.dart';
import '../../../../features/financial_health/presentation/pages/financial_health_page.dart';
import '../../../../features/net_worth/presentation/pages/net_worth_page.dart';
import '../../../../features/spending_trends/presentation/pages/spending_trends_page.dart';
import '../../../../features/debt_payoff/presentation/pages/debt_payoff_page.dart';
import '../../../../features/tax_estimation/presentation/pages/tax_estimation_page.dart';
import '../../../../features/business_tools/presentation/pages/vat_calculator_page.dart';
import '../../../../features/bill_splitting/presentation/pages/bill_split_page.dart';
import '../../../../features/reconciliation/presentation/pages/reconciliation_page.dart';
import '../../../../features/gamification/presentation/pages/achievements_page.dart';

class ToolsHubPage extends StatelessWidget {
  const ToolsHubPage({super.key});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final screenWidth = MediaQuery.sizeOf(context).width;
    final crossAxisCount = screenWidth >= 1100
        ? 4
        : (screenWidth >= 720 ? 3 : 2);

    return AdaptiveWorkspaceShell(
      selectedIndex: 3,
      appBar: AppBar(title: const Text('Financial Tools')),
      body: Column(
        children: [
          Expanded(
            child: GridView.count(
              padding: const EdgeInsets.all(AppSpacing.md),
              crossAxisCount: crossAxisCount,
              mainAxisSpacing: 16,
              crossAxisSpacing: 16,
              childAspectRatio: 1.2,
              children: [
                _ToolCard(
                  title: 'Net Worth Calculator',
                  subtitle: 'Assets vs. liabilities',
                  icon: Icons.account_balance,
                  color: scheme.secondary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const NetWorthCalculatorPage(),
                    ),
                  ),
                ),
                _ToolCard(
                  title: 'Loan Amortization',
                  subtitle: 'Payoff & interest schedule',
                  icon: Icons.real_estate_agent,
                  color: scheme.tertiary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const LoanCalculatorPage(),
                    ),
                  ),
                ),
                _ToolCard(
                  title: 'Savings Goals',
                  subtitle: 'Compound growth planner',
                  icon: Icons.savings,
                  color: scheme.primary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const SavingsCalculatorPage(),
                    ),
                  ),
                ),
                _ToolCard(
                  title: 'Rate Converter',
                  subtitle: 'APR to APY & effective rates',
                  icon: Icons.percent,
                  color: scheme.secondary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const RateConverterPage(),
                    ),
                  ),
                ),
                _ToolCard(
                  title: 'Emergency Fund',
                  subtitle: 'Runway & reserve coverage',
                  icon: Icons.health_and_safety,
                  color: scheme.error,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const EmergencyCalculatorScreen(),
                    ),
                  ),
                ),
                _ToolCard(
                  title: 'Saved Calculations',
                  subtitle: 'Pinned scenarios & models',
                  icon: Icons.bookmark,
                  color: scheme.tertiary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const SavedCalculationsPage(),
                    ),
                  ),
                ),
                _ToolCard(
                  title: 'Financial Health Score',
                  subtitle: 'Holistic wellness index',
                  icon: Icons.monitor_heart_outlined,
                  color: scheme.primary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const FinancialHealthPage(),
                    ),
                  ),
                ),
                _ToolCard(
                  title: 'Net Worth History',
                  subtitle: 'Historical wealth trajectory',
                  icon: Icons.show_chart,
                  color: scheme.secondary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(builder: (_) => const NetWorthPage()),
                  ),
                ),
                _ToolCard(
                  title: 'Spending Trends',
                  subtitle: 'Multi-month velocity & patterns',
                  icon: Icons.insights,
                  color: scheme.tertiary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const SpendingTrendsPage(),
                    ),
                  ),
                ),
                _ToolCard(
                  title: 'Debt Payoff Planner',
                  subtitle: 'Snowball vs. avalanche',
                  icon: Icons.trending_down,
                  color: scheme.error,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(builder: (_) => const DebtPayoffPage()),
                  ),
                ),
                _ToolCard(
                  title: 'Tax Estimator',
                  subtitle: 'Progressive bracket projection',
                  icon: Icons.request_quote_outlined,
                  color: scheme.primary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const TaxEstimationPage(),
                    ),
                  ),
                ),
                _ToolCard(
                  title: 'VAT / GST Calculator',
                  subtitle: 'Inclusive & exclusive tax',
                  icon: Icons.receipt_outlined,
                  color: scheme.secondary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const VatCalculatorPage(),
                    ),
                  ),
                ),
                _ToolCard(
                  title: 'Bill Splitter',
                  subtitle: 'Equal, custom & percentage split',
                  icon: Icons.call_split,
                  color: scheme.tertiary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(builder: (_) => const BillSplitPage()),
                  ),
                ),
                _ToolCard(
                  title: 'Bank Reconciliation',
                  subtitle: 'Match statement balances',
                  icon: Icons.fact_check_outlined,
                  color: scheme.primary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const ReconciliationPage(),
                    ),
                  ),
                ),
                _ToolCard(
                  title: 'Achievements',
                  subtitle: 'Milestones & financial streaks',
                  icon: Icons.emoji_events_outlined,
                  color: DomainColors.of(context).warningColor,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => const AchievementsPage(),
                    ),
                  ),
                ),
              ],
            ),
          ),
          const BrandingFooter(),
        ],
      ),
    );
  }
}

class _ToolCard extends StatelessWidget {
  final String title;
  final String subtitle;
  final IconData icon;
  final Color color;
  final VoidCallback onTap;

  const _ToolCard({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      elevation: 0,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: color.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(AppRadius.md),
                  border: Border.all(color: color.withValues(alpha: 0.22)),
                ),
                child: Icon(icon, size: 28, color: color),
              ),
              const SizedBox(height: AppSpacing.sm),
              Text(
                title,
                style: theme.textTheme.titleSmall?.copyWith(
                  fontWeight: FontWeight.w700,
                ),
                textAlign: TextAlign.center,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
              const SizedBox(height: 2),
              Text(
                subtitle,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                  fontSize: 11,
                ),
                textAlign: TextAlign.center,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
