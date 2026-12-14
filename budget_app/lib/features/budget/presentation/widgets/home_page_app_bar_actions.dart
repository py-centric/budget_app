import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/widgets/adaptive_platform.dart';
import 'package:budget_app/features/export/presentation/bloc/export_bloc.dart';
import 'package:budget_app/features/export/presentation/widgets/export_dialog.dart';
import '../bloc/budget_bloc.dart';
import '../bloc/budget_event.dart';
import '../bloc/navigation_bloc.dart';
import 'currency_conversion_dialog.dart';
import 'duplication_dialog.dart';
import 'home_page_dialogs.dart';

enum _HomeAction { duplicate, export, refresh, convertCurrency, delete }

/// Builds the streamlined [AppBar] actions list for [HomePage].
List<Widget> buildHomePageAppBarActions(BuildContext context) {
  final scheme = Theme.of(context).colorScheme;
  return [
    const HomeThemeMenuButton(),
    BlocBuilder<NavigationBloc, NavigationState>(
      builder: (context, state) {
        final activeBudget = state.activeBudget;
        return PopupMenuButton<_HomeAction>(
          icon: const Icon(Icons.more_vert_rounded),
          tooltip: 'Budget Actions',
          onSelected: (action) async {
            switch (action) {
              case _HomeAction.duplicate:
                if (activeBudget != null) {
                  showDialog(
                    context: context,
                    builder: (_) =>
                        DuplicationDialog(sourceBudget: activeBudget),
                  );
                } else {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text('No active budget to duplicate.'),
                    ),
                  );
                }
              case _HomeAction.export:
                ExportBloc? exportBloc;
                try {
                  exportBloc = context.read<ExportBloc>();
                } catch (_) {
                  exportBloc = null;
                }
                if (exportBloc != null) {
                  showDialog(
                    context: context,
                    builder: (_) => BlocProvider.value(
                      value: exportBloc!,
                      child: const ExportDialog(),
                    ),
                  );
                }
              case _HomeAction.refresh:
                context.read<BudgetBloc>().add(
                  LoadSummaryEvent(period: state.currentPeriod),
                );
              case _HomeAction.convertCurrency:
                if (activeBudget != null) {
                  showDialog(
                    context: context,
                    builder: (_) => BlocProvider.value(
                      value: context.read<BudgetBloc>(),
                      child: CurrencyConversionDialog(budget: activeBudget),
                    ),
                  );
                }
              case _HomeAction.delete:
                if (activeBudget != null) {
                  final confirmed = await showAdaptiveConfirmDialog(
                    context: context,
                    title: 'Delete Budget',
                    message:
                        'Are you sure you want to delete "${activeBudget.name}"? This action cannot be undone.',
                    confirmLabel: 'Delete',
                    isDestructive: true,
                  );
                  if (confirmed && context.mounted) {
                    context.read<BudgetBloc>().add(
                      DeleteBudgetEvent(activeBudget.id),
                    );
                  }
                }
            }
          },
          itemBuilder: (ctx) => [
            const PopupMenuItem(
              value: _HomeAction.refresh,
              child: ListTile(
                leading: Icon(Icons.refresh_rounded),
                title: Text('Refresh'),
                contentPadding: EdgeInsets.zero,
                dense: true,
              ),
            ),
            const PopupMenuItem(
              value: _HomeAction.duplicate,
              child: ListTile(
                leading: Icon(Icons.copy_rounded),
                title: Text('Duplicate Budget'),
                contentPadding: EdgeInsets.zero,
                dense: true,
              ),
            ),
            const PopupMenuItem(
              value: _HomeAction.export,
              child: ListTile(
                leading: Icon(Icons.file_download_outlined),
                title: Text('Export Budget'),
                contentPadding: EdgeInsets.zero,
                dense: true,
              ),
            ),
            PopupMenuItem(
              value: _HomeAction.convertCurrency,
              enabled: activeBudget != null,
              child: const ListTile(
                leading: Icon(Icons.currency_exchange_rounded),
                title: Text('Convert Currency'),
                contentPadding: EdgeInsets.zero,
                dense: true,
              ),
            ),
            const PopupMenuDivider(),
            PopupMenuItem(
              value: _HomeAction.delete,
              enabled: activeBudget != null,
              child: ListTile(
                leading: Icon(
                  Icons.delete_outline_rounded,
                  color: activeBudget != null ? scheme.error : scheme.outline,
                ),
                title: Text(
                  'Delete Budget',
                  style: TextStyle(
                    color: activeBudget != null ? scheme.error : scheme.outline,
                  ),
                ),
                contentPadding: EdgeInsets.zero,
                dense: true,
              ),
            ),
          ],
        );
      },
    ),
  ];
}
