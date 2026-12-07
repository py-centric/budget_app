import '../entities/category_learning_rule.dart';
import 'record_manual_categorization.dart';

/// Offline rule-based transaction category predictor.
class PredictTransactionCategory {
  const PredictTransactionCategory();

  CategoryPrediction? call({
    String? vendor,
    required String description,
    required String type,
    required List<CategoryLearningRule> rules,
  }) {
    final trimmedVendor = vendor?.trim() ?? '';
    final trimmedDesc = description.trim();
    final combined = [
      trimmedVendor,
      trimmedDesc,
    ].where((s) => s.isNotEmpty).join(' ');
    final queryTokens = CategorizerTokenizer.tokenize(combined).toSet();
    final queryCanonical = CategorizerTokenizer.canonicalPattern(
      trimmedVendor.isNotEmpty ? trimmedVendor : trimmedDesc,
    );

    if (queryTokens.isEmpty || rules.isEmpty) return null;

    final scores = <String, double>{};
    final bestPatterns = <String, String>{};

    for (final rule in rules) {
      if (rule.type != type) continue;
      final ruleTokens = rule.tokens.toSet();
      final overlap = queryTokens.intersection(ruleTokens).length;
      final exactPattern =
          queryCanonical.isNotEmpty &&
          (rule.normalizedPattern == queryCanonical ||
              queryCanonical.contains(rule.normalizedPattern) ||
              rule.normalizedPattern.contains(queryCanonical));

      if (overlap == 0 && !exactPattern) continue;

      final jaccard = ruleTokens.isEmpty
          ? 0.0
          : overlap / queryTokens.union(ruleTokens).length;
      final sourceMult = rule.source == LearningSource.correction ? 1.4 : 1.0;
      final exactBonus = exactPattern ? 2.5 : 0.0;
      final score = (exactBonus + jaccard * 3.0) * rule.weight * sourceMult;

      scores[rule.categoryId] = (scores[rule.categoryId] ?? 0) + score;
      bestPatterns.putIfAbsent(rule.categoryId, () => rule.pattern);
    }

    if (scores.isEmpty) return null;

    final sorted = scores.entries.toList()
      ..sort((a, b) => b.value.compareTo(a.value));
    final top = sorted.first;
    final totalScore = scores.values.reduce((a, b) => a + b);
    final dominance = totalScore > 0 ? top.value / totalScore : 0.0;
    final confidence = ((dominance * 75.0) + (top.value.clamp(0, 10) * 2.5))
        .round()
        .clamp(35, 99);

    return CategoryPrediction(
      categoryId: top.key,
      confidencePct: confidence,
      matchedPattern: bestPatterns[top.key] ?? queryCanonical,
    );
  }
}
