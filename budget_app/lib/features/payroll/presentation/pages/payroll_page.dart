import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/utils/money_units.dart';
import '../../domain/entities/employee.dart';
import '../cubit/payroll_cubit.dart';

class PayrollPage extends StatelessWidget {
  final String currencyCode;

  const PayrollPage({super.key, this.currencyCode = 'ZAR'});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Payroll & Payslips'),
        actions: [
          IconButton(
            tooltip: 'Execute monthly payroll run',
            icon: const Icon(Icons.payments_outlined),
            onPressed: () async {
              await context.read<PayrollCubit>().executePayrollRun(
                currency: currencyCode,
                disbursementAccountId: 'default',
                expenseCategoryId: 'other',
              );
              if (context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    content: Text('Payroll run finalized and payslips saved.'),
                  ),
                );
              }
            },
          ),
        ],
      ),
      body: BlocBuilder<PayrollCubit, PayrollState>(
        builder: (context, state) {
          if (state.loading) {
            return const Center(child: CircularProgressIndicator());
          }
          return ListView(
            padding: const EdgeInsetsDirectional.all(16),
            children: [
              Card(
                child: Padding(
                  padding: const EdgeInsetsDirectional.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Monthly Total Employer Cost',
                        style: Theme.of(context).textTheme.labelLarge,
                      ),
                      Text(
                        MoneyUnits.formatCents(
                          state.totalMonthlyEmployerCostCents,
                          currencyCode,
                        ),
                        style: Theme.of(context).textTheme.headlineSmall
                            ?.copyWith(fontFeatures: AppTheme.tabularFigures),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
              if (state.employees.isEmpty)
                const Padding(
                  padding: EdgeInsetsDirectional.all(24),
                  child: Text(
                    'No employees registered yet. Add staff with ZA SARS, UK HMRC, or US Federal tax schedules.',
                    textAlign: TextAlign.center,
                  ),
                )
              else
                for (final emp in state.employees)
                  Card(
                    child: ListTile(
                      title: Text('${emp.fullName} (${emp.employeeCode})'),
                      subtitle: Text(
                        '${emp.roleTitle} | ${emp.taxSchedule.label}',
                      ),
                      trailing: Text(
                        MoneyUnits.formatCents(emp.baseRateCents, currencyCode),
                        style: const TextStyle(
                          fontFeatures: AppTheme.tabularFigures,
                        ),
                      ),
                    ),
                  ),
            ],
          );
        },
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _showAddEmployeeDialog(context),
        icon: const Icon(Icons.person_add_outlined),
        label: const Text('Add Employee'),
      ),
    );
  }

  Future<void> _showAddEmployeeDialog(BuildContext context) async {
    final nameCtrl = TextEditingController();
    final roleCtrl = TextEditingController();
    final salaryCtrl = TextEditingController();
    var schedule = PayrollTaxSchedule.zaSars;

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(
          title: const Text('Add Employee'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: nameCtrl,
                  decoration: const InputDecoration(labelText: 'Full Name'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: roleCtrl,
                  decoration: const InputDecoration(labelText: 'Role Title'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: salaryCtrl,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  decoration: const InputDecoration(
                    labelText: 'Monthly Gross Salary',
                  ),
                ),
                const SizedBox(height: 8),
                DropdownButtonFormField<PayrollTaxSchedule>(
                  initialValue: schedule,
                  decoration: const InputDecoration(labelText: 'Tax Schedule'),
                  items: PayrollTaxSchedule.values
                      .map(
                        (s) => DropdownMenuItem(value: s, child: Text(s.label)),
                      )
                      .toList(),
                  onChanged: (v) {
                    if (v != null) setState(() => schedule = v);
                  },
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Save'),
            ),
          ],
        ),
      ),
    );

    if (saved == true && nameCtrl.text.trim().isNotEmpty && context.mounted) {
      final now = DateTime.now();
      await context.read<PayrollCubit>().saveEmployee(
        Employee(
          id: 'emp_${now.microsecondsSinceEpoch}',
          employeeCode: 'EMP-${now.millisecondsSinceEpoch % 10000}',
          fullName: nameCtrl.text.trim(),
          roleTitle: roleCtrl.text.trim().isEmpty
              ? 'Team Member'
              : roleCtrl.text.trim(),
          department: 'Operations',
          email: '',
          employmentType: EmploymentType.fullTime,
          payBasis: PayBasis.salaried,
          baseRateCents: MoneyUnits.toCents(
            double.tryParse(salaryCtrl.text.trim()) ?? 0,
          ),
          taxSchedule: schedule,
          startDate: now,
        ),
      );
    }
    nameCtrl.dispose();
    roleCtrl.dispose();
    salaryCtrl.dispose();
  }
}
