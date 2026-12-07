import '../entities/category_learning_rule.dart';

/// Shared offline text normalization and tokenization utilities.
class CategorizerTokenizer {
  CategorizerTokenizer._();

  static const Set<String> _stopWords = {
    'the',
    'and',
    'for',
    'from',
    'with',
    'payment',
    'purchase',
    'pos',
    'debit',
    'credit',
    'card',
    'ach',
    'wire',
    'transfer',
    'bill',
    'fee',
    'monthly',
    'annual',
    'weekly',
    'order',
    'inc',
    'llc',
    'ltd',
    'corp',
    'co',
    'usa',
    'store',
    'shop',
    'online',
    'inv',
    'invoice',
  };

  static String normalize(String text) {
    return text
        .toLowerCase()
        .replaceAll(RegExp(r'\b\d{2,}\b'), ' ')
        .replaceAll(RegExp(r'[^a-z\s]'), ' ')
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();
  }

  static List<String> tokenize(String text) {
    final norm = normalize(text);
    if (norm.isEmpty) return const [];
    final raw = norm.split(' ').where((t) => t.length >= 2).toList();
    final filtered = raw.where((t) => !_stopWords.contains(t)).toList();
    final result = filtered.isNotEmpty ? filtered : raw;
    return result.toSet().take(10).toList();
  }

  static String canonicalPattern(String text) {
    final tokens = tokenize(text);
    if (tokens.isNotEmpty) {
      return tokens.take(4).join(' ');
    }
    final norm = normalize(text);
    return norm.length > 48 ? norm.substring(0, 48) : norm;
  }
}

/// Learns vendor/description-to-category rules completely offline.
class RecordManualCategorization {
  const RecordManualCategorization();

  List<CategoryLearningRule> call({
    required List<CategoryLearningRule> existingRules,
    required String description,
    String? vendor,
    required String categoryId,
    required String type,
    String? previousCategoryId,
    DateTime? now,
  }) {
    final trimmedVendor = vendor?.trim() ?? '';
    final trimmedDesc = description.trim();
    final primaryText = trimmedVendor.isNotEmpty ? trimmedVendor : trimmedDesc;
    final combined = [
      trimmedVendor,
      trimmedDesc,
    ].where((s) => s.isNotEmpty).join(' ');
    final normalized = CategorizerTokenizer.canonicalPattern(primaryText);
    final tokens = CategorizerTokenizer.tokenize(combined);

    if (normalized.isEmpty || tokens.isEmpty || categoryId.isEmpty) {
      return existingRules;
    }

    final timestamp = now ?? DateTime.now();
    final isCorrection =
        previousCategoryId != null &&
        previousCategoryId.isNotEmpty &&
        previousCategoryId != categoryId;

    final updated = <CategoryLearningRule>[];
    var matchedExisting = false;

    for (final rule in existingRules) {
      if (rule.type == type && rule.normalizedPattern == normalized) {
        if (rule.categoryId == categoryId) {
          matchedExisting = true;
          final mergedTokens = {...rule.tokens, ...tokens}.take(12).toList();
          final boost = isCorrection ? 3.5 : 1.5;
          updated.add(
            rule.copyWith(
              weight: (rule.weight + boost).clamp(0.5, 50.0),
              hitCount: rule.hitCount + 1,
              lastUsedAt: timestamp,
              source: isCorrection ? LearningSource.correction : rule.source,
              tokens: mergedTokens,
            ),
          );
          continue;
        }
        if (isCorrection) {
          updated.add(
            rule.copyWith(weight: (rule.weight * 0.4).clamp(0.25, 50.0)),
          );
          continue;
        }
      }
      updated.add(rule);
    }

    if (!matchedExisting) {
      updated.add(
        CategoryLearningRule(
          id: 'lr_${timestamp.microsecondsSinceEpoch}_${updated.length}',
          pattern: primaryText,
          vendor: trimmedVendor.isEmpty ? null : trimmedVendor,
          normalizedPattern: normalized,
          tokens: tokens,
          categoryId: categoryId,
          type: type,
          weight: isCorrection ? 4.5 : 2.0,
          hitCount: 1,
          lastUsedAt: timestamp,
          source: isCorrection
              ? LearningSource.correction
              : LearningSource.manual,
        ),
      );
    }

    return updated;
  }
}
