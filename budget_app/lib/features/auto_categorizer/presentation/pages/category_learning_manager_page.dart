import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import '../cubit/auto_categorizer_cubit.dart';

/// Displays and manages offline learned vendor/description categorization rules.
class CategoryLearningManagerPage extends StatelessWidget {
  const CategoryLearningManagerPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Category Learning Manager')),
      body: BlocBuilder<AutoCategorizerCubit, AutoCategorizerState>(
        builder: (context, state) {
          if (state.loading) {
            return const Center(child: CircularProgressIndicator());
          }
          if (state.rules.isEmpty) {
            return const Center(
              child: Padding(
                padding: EdgeInsetsDirectional.all(24),
                child: Text(
                  'No offline categorization rules learned yet. Categorizing transactions automatically teaches the local rule engine.',
                  textAlign: TextAlign.center,
                ),
              ),
            );
          }
          return ListView.separated(
            padding: const EdgeInsetsDirectional.all(16),
            itemCount: state.rules.length,
            separatorBuilder: (_, _) => const SizedBox(height: 8),
            itemBuilder: (context, index) {
              final rule = state.rules[index];
              return Card(
                child: ListTile(
                  title: Text(rule.pattern),
                  subtitle: Text(
                    'Category: ${rule.categoryId} | Hits: ${rule.hitCount} | '
                    'Weight: ${rule.weight.toStringAsFixed(1)} (${rule.source.name})',
                    style: const TextStyle(
                      fontFeatures: AppTheme.tabularFigures,
                    ),
                  ),
                  trailing: ConstrainedBox(
                    constraints: const BoxConstraints(
                      minWidth: 48,
                      minHeight: 48,
                    ),
                    child: IconButton(
                      tooltip: 'Delete learning rule',
                      icon: const Icon(Icons.delete_outline),
                      onPressed: () => context
                          .read<AutoCategorizerCubit>()
                          .deleteRule(rule.id),
                    ),
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}
