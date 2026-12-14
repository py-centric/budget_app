import 'package:material_ui/material_ui.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/shared/widgets/adaptive_workspace_shell.dart';
import 'package:budget_app/shared/widgets/branding_footer.dart';
import 'vat_calculator_page.dart';
import 'invoice_builder_page.dart';
import 'invoices_page.dart';
import 'profile_settings_page.dart';

class BusinessToolsPage extends StatelessWidget {
  const BusinessToolsPage({super.key});

  @override
  Widget build(BuildContext context) {
    return AdaptiveWorkspaceShell(
      selectedIndex: 3,
      appBar: AppBar(title: const Text('Business Tools')),
      body: Column(
        children: [
          Expanded(
            child: GridView.count(
              padding: const EdgeInsets.all(AppSpacing.md),
              crossAxisCount: 2,
              mainAxisSpacing: 16,
              crossAxisSpacing: 16,
              children: [
                _BusinessToolCard(
                  title: 'VAT Calculator',
                  icon: Icons.calculate,
                  color: Theme.of(context).colorScheme.secondary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (context) => const VatCalculatorPage(),
                    ),
                  ),
                ),
                _BusinessToolCard(
                  title: 'New Invoice',
                  icon: Icons.add_chart,
                  color: Theme.of(context).colorScheme.primary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (context) => const InvoiceBuilderPage(),
                    ),
                  ),
                ),
                _BusinessToolCard(
                  title: 'Invoices',
                  icon: Icons.history,
                  color: Theme.of(context).colorScheme.tertiary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (context) => const InvoicesPage(),
                    ),
                  ),
                ),
                _BusinessToolCard(
                  title: 'Business Profiles',
                  icon: Icons.business,
                  color: Theme.of(context).colorScheme.secondary,
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (context) => const ProfileSettingsPage(),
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

class _BusinessToolCard extends StatelessWidget {
  final String title;
  final IconData icon;
  final Color color;
  final VoidCallback onTap;

  const _BusinessToolCard({
    required this.title,
    required this.icon,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 2,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppRadius.md),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 48, color: color),
            const SizedBox(height: AppSpacing.sm + AppSpacing.xs),
            Text(
              title,
              style: Theme.of(context).textTheme.titleMedium,
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }
}
