import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../bloc/projection_bloc.dart';
import '../bloc/projection_event.dart';
import '../bloc/projection_state.dart';
import '../widgets/projection_table.dart';
import '../widgets/projection_chart.dart';
import '../widgets/recurring_instance_edit_dialog.dart';
import 'package:budget_app/shared/widgets/adaptive_workspace_shell.dart';
import 'package:budget_app/shared/widgets/branding_footer.dart';

class ProjectionPage extends StatelessWidget {
  const ProjectionPage({super.key});

  @override
  Widget build(BuildContext context) {
    return AdaptiveWorkspaceShell(
      selectedIndex: 1,
      appBar: AppBar(
        title: const Text('Projections'),
        actions: [
          BlocBuilder<ProjectionBloc, ProjectionState>(
            builder: (context, state) {
              return IconButton(
                icon: const Icon(Icons.refresh),
                onPressed: () {
                  context.read<ProjectionBloc>().add(const LoadProjection());
                },
              );
            },
          ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: BlocBuilder<ProjectionBloc, ProjectionState>(
              builder: (context, state) {
                if (state is ProjectionLoading || state is ProjectionInitial) {
                  return const Center(
                    child: CircularProgressIndicator.adaptive(),
                  );
                }

                if (state is ProjectionError) {
                  return Center(child: Text('Error: ${state.message}'));
                }

                if (state is ProjectionLoaded) {
                  return Column(
                    children: [
                      Card(
                        margin: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 16,
                            vertical: 8,
                          ),
                          child: Wrap(
                            spacing: 24,
                            runSpacing: 8,
                            alignment: WrapAlignment.spaceBetween,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [
                              Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Text('Granularity:'),
                                  const SizedBox(width: 8),
                                  Switch.adaptive(
                                    value: state.isWeekly,
                                    onChanged: (_) {
                                      context.read<ProjectionBloc>().add(
                                        const ToggleProjectionGranularity(),
                                      );
                                    },
                                  ),
                                  const SizedBox(width: 4),
                                  Text(state.isWeekly ? 'Weekly' : 'Daily'),
                                ],
                              ),
                              Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Text('Horizon:'),
                                  const SizedBox(width: 8),
                                  DropdownButton<String>(
                                    value:
                                        state.settings.defaultProjectionHorizon,
                                    items: const [
                                      DropdownMenuItem(
                                        value: 'MONTH',
                                        child: Text('Current Month'),
                                      ),
                                      DropdownMenuItem(
                                        value: '30_DAYS',
                                        child: Text('30 Days'),
                                      ),
                                      DropdownMenuItem(
                                        value: '90_DAYS',
                                        child: Text('90 Days'),
                                      ),
                                    ],
                                    onChanged: (val) {
                                      if (val != null) {
                                        context.read<ProjectionBloc>().add(
                                          ChangeProjectionHorizon(val),
                                        );
                                      }
                                    },
                                  ),
                                ],
                              ),
                              Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Text('Show Actuals:'),
                                  Switch.adaptive(
                                    value: state.showActuals,
                                    onChanged: (_) {
                                      context.read<ProjectionBloc>().add(
                                        const ToggleShowActuals(),
                                      );
                                    },
                                  ),
                                  const SizedBox(width: 8),
                                  const Text('Show Potential:'),
                                  Switch.adaptive(
                                    value: state.showPotential,
                                    onChanged: (_) {
                                      context.read<ProjectionBloc>().add(
                                        const ToggleShowPotential(),
                                      );
                                    },
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                      Expanded(
                        flex: 2,
                        child: ProjectionChart(
                          points: state.points,
                          isWeekly: state.isWeekly,
                          showPotential: state.showPotential,
                        ),
                      ),
                      const Divider(),
                      Expanded(
                        flex: 3,
                        child: ProjectionTable(
                          points: state.points,
                          isWeekly: state.isWeekly,
                          onEditInstance: (instance, originalDate) {
                            showDialog(
                              context: context,
                              builder: (context) => RecurringInstanceEditDialog(
                                instance: instance,
                                originalDate: originalDate,
                                onSave: (override) {
                                  context.read<ProjectionBloc>().add(
                                    SaveOverride(override),
                                  );
                                },
                              ),
                            );
                          },
                        ),
                      ),
                    ],
                  );
                }

                return const SizedBox.shrink();
              },
            ),
          ),
          const BrandingFooter(),
        ],
      ),
    );
  }
}
