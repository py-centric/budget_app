import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:intl/intl.dart';
import 'package:budget_app/core/theme/app_spacing.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/theme/domain_colors.dart';
import 'package:budget_app/core/utils/money_units.dart';
import 'package:budget_app/features/budget/presentation/bloc/budget_bloc.dart';
import 'package:budget_app/features/budget/presentation/bloc/budget_state.dart';
import 'package:budget_app/features/settings/presentation/bloc/settings_bloc.dart';
import 'package:budget_app/shared/widgets/adaptive_workspace_shell.dart';
import '../../domain/entities/reconciliation_entry.dart';
import '../cubit/reconciliation_cubit.dart';
import '../widgets/shoebox_audit_tab.dart';

class ReconciliationPage extends StatelessWidget {
  const ReconciliationPage({super.key});

  @override
  Widget build(BuildContext context) {
    try {
      context.read<ReconciliationCubit>();
      return const _ReconciliationView();
    } catch (_) {
      return BlocProvider<ReconciliationCubit>(
        create: (_) => ReconciliationCubit(),
        child: const _ReconciliationView(),
      );
    }
  }
}

class _ReconciliationView extends StatefulWidget {
  const _ReconciliationView();

  @override
  State<_ReconciliationView> createState() => _ReconciliationViewState();
}

class _ReconciliationViewState extends State<_ReconciliationView>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;
  Object? _lastSyncedSummary;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final bloc = context.read<BudgetBloc>();
    final currencyCode = context
        .read<SettingsBloc>()
        .state
        .settings
        .currencyCode;
    final summary = bloc.state is SummaryLoaded
        ? (bloc.state as SummaryLoaded).summary
        : bloc.cachedSummary;
    if (!identical(_lastSyncedSummary, summary)) {
      _lastSyncedSummary = summary;
      context.read<ReconciliationCubit>().syncFromBudgetSummary(
        summary,
        currencyCode: currencyCode,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final currencyCode = context
        .watch<SettingsBloc>()
        .state
        .settings
        .currencyCode;
    final budgetBloc = context.watch<BudgetBloc>();
    final latestSummary = budgetBloc.state is SummaryLoaded
        ? (budgetBloc.state as SummaryLoaded).summary
        : budgetBloc.cachedSummary;
    if (!identical(_lastSyncedSummary, latestSummary)) {
      _lastSyncedSummary = latestSummary;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          context.read<ReconciliationCubit>().syncFromBudgetSummary(
            latestSummary,
            currencyCode: currencyCode,
          );
        }
      });
    }

    return AdaptiveWorkspaceShell(
      selectedIndex: 3,
      appBar: AppBar(
        title: const Text('Account Reconciliation & Shoebox'),
        bottom: TabBar(
          controller: _tabController,
          tabs: const [
            Tab(icon: Icon(Icons.fact_check_outlined), text: 'Ledger Matching'),
            Tab(icon: Icon(Icons.receipt_long), text: 'Shoebox & Proof Audit'),
          ],
        ),
      ),
      body: TabBarView(
        controller: _tabController,
        children: [
          _LedgerMatchingTab(currencyCode: currencyCode),
          ShoeboxAuditTab(currencyCode: currencyCode),
        ],
      ),
    );
  }
}

class _LedgerMatchingTab extends StatelessWidget {
  final String currencyCode;

  const _LedgerMatchingTab({required this.currencyCode});

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final domainColors = DomainColors.of(context);

    return BlocBuilder<ReconciliationCubit, ReconciliationState>(
      builder: (context, state) {
        final cubit = context.read<ReconciliationCubit>();
        final entries = state.entries;
        if (entries.isEmpty) {
          return const Center(
            child: Text(
              'No actual transactions in current period to reconcile.',
            ),
          );
        }

        final reconciledCount = entries
            .where((e) => e.status == ReconciliationStatus.reconciled)
            .length;
        final totalDiscrepancyCents = entries.fold<int>(
          0,
          (sum, e) => sum + e.discrepancyCents.abs(),
        );

        return Column(
          children: [
            Card(
              margin: const EdgeInsets.all(AppSpacing.md),
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Reconciled: $reconciledCount / ${entries.length}',
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        Text(
                          'Variance: ${MoneyUnits.formatCents(totalDiscrepancyCents, currencyCode)}',
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(
                                color: totalDiscrepancyCents == 0
                                    ? domainColors.incomeColor
                                    : cs.error,
                                fontFeatures: AppTheme.tabularFigures,
                              ),
                        ),
                      ],
                    ),
                    TextButton.icon(
                      icon: const Icon(Icons.done_all),
                      label: const Text('Mark All Reconciled'),
                      onPressed: cubit.markAllReconciled,
                    ),
                  ],
                ),
              ),
            ),
            Expanded(
              child: ListView.builder(
                itemCount: entries.length,
                itemBuilder: (context, index) {
                  final item = entries[index];
                  final isReconciled =
                      item.status == ReconciliationStatus.reconciled;
                  final isDiscrepancy =
                      item.status == ReconciliationStatus.discrepancy;

                  return ListTile(
                    leading: Icon(
                      isReconciled
                          ? Icons.check_circle
                          : (isDiscrepancy
                                ? Icons.warning_amber_rounded
                                : Icons.radio_button_unchecked),
                      color: isReconciled
                          ? cs.primary
                          : (isDiscrepancy ? cs.error : cs.outline),
                    ),
                    title: Text(item.note ?? item.transactionType),
                    subtitle: Text(
                      '${DateFormat.yMMMd().format(item.date)} | '
                      'Bank: ${item.bankAmountCents != null ? MoneyUnits.formatCents(item.bankAmountCents!, currencyCode) : 'Unmatched'}',
                    ),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          MoneyUnits.formatCents(
                            item.appAmountCents,
                            currencyCode,
                          ),
                          style: const TextStyle(
                            fontWeight: FontWeight.bold,
                            fontFeatures: AppTheme.tabularFigures,
                          ),
                        ),
                        IconButton(
                          tooltip: 'Edit bank statement cents',
                          icon: const Icon(Icons.edit_outlined),
                          onPressed: () => _editBankAmount(
                            context,
                            cubit,
                            item,
                            currencyCode,
                          ),
                        ),
                        PopupMenuButton<ReconciliationStatus>(
                          onSelected: (status) =>
                              cubit.setEntryStatus(item.transactionId, status),
                          itemBuilder: (_) => const [
                            PopupMenuItem(
                              value: ReconciliationStatus.reconciled,
                              child: Text('Mark Reconciled'),
                            ),
                            PopupMenuItem(
                              value: ReconciliationStatus.discrepancy,
                              child: Text('Flag Discrepancy'),
                            ),
                            PopupMenuItem(
                              value: ReconciliationStatus.pending,
                              child: Text('Reset to Pending'),
                            ),
                          ],
                        ),
                      ],
                    ),
                  );
                },
              ),
            ),
          ],
        );
      },
    );
  }

  Future<void> _editBankAmount(
    BuildContext context,
    ReconciliationCubit cubit,
    ReconciliationEntry entry,
    String currencyCode,
  ) async {
    final submitted = await showDialog<String>(
      context: context,
      builder: (_) => _StatementAmountDialog(
        initialText: MoneyUnits.formatCentsPlain(
          entry.bankAmountCents ?? entry.appAmountCents,
        ),
        currencyCode: currencyCode,
      ),
    );
    if (submitted != null) {
      final parsedCents = MoneyUnits.parseDecimalToCents(submitted);
      if (parsedCents != null) {
        cubit.updateBankAmountCents(entry.transactionId, parsedCents);
      }
    }
  }
}

class _StatementAmountDialog extends StatefulWidget {
  final String initialText;
  final String currencyCode;

  const _StatementAmountDialog({
    required this.initialText,
    required this.currencyCode,
  });

  @override
  State<_StatementAmountDialog> createState() => _StatementAmountDialogState();
}

class _StatementAmountDialogState extends State<_StatementAmountDialog> {
  late final TextEditingController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = TextEditingController(text: widget.initialText);
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Statement Amount'),
      content: TextField(
        controller: _ctrl,
        keyboardType: const TextInputType.numberWithOptions(decimal: true),
        decoration: InputDecoration(
          labelText: 'Bank Amount (${widget.currencyCode})',
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(context, _ctrl.text),
          child: const Text('Apply'),
        ),
      ],
    );
  }
}
