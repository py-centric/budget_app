import 'dart:convert';
import 'package:equatable/equatable.dart';

enum LearningSource { manual, correction }

class CategoryLearningRule extends Equatable {
  final String id;
  final String pattern;
  final String? vendor;
  final String normalizedPattern;
  final List<String> tokens;
  final String categoryId;
  final String type;
  final double weight;
  final int hitCount;
  final DateTime lastUsedAt;
  final LearningSource source;

  const CategoryLearningRule({
    required this.id,
    required this.pattern,
    this.vendor,
    required this.normalizedPattern,
    required this.tokens,
    required this.categoryId,
    required this.type,
    required this.weight,
    required this.hitCount,
    required this.lastUsedAt,
    required this.source,
  });

  factory CategoryLearningRule.fromMap(Map<String, dynamic> map) {
    final decoded = jsonDecode(map['tokens_json'] as String? ?? '[]');
    final tokens = (decoded as List<dynamic>).map((e) => e.toString()).toList();
    return CategoryLearningRule(
      id: map['id'] as String,
      pattern: map['pattern'] as String,
      vendor: map['vendor'] as String?,
      normalizedPattern: map['normalized_pattern'] as String,
      tokens: tokens,
      categoryId: map['category_id'] as String,
      type: map['type'] as String? ?? 'expense',
      weight: (map['weight'] as num? ?? 1.0).toDouble(),
      hitCount: map['hit_count'] as int? ?? 1,
      lastUsedAt: DateTime.parse(map['last_used_at'] as String),
      source: map['source'] == 'correction'
          ? LearningSource.correction
          : LearningSource.manual,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'pattern': pattern,
      'vendor': vendor,
      'normalized_pattern': normalizedPattern,
      'tokens_json': jsonEncode(tokens),
      'category_id': categoryId,
      'type': type,
      'weight': weight,
      'hit_count': hitCount,
      'last_used_at': lastUsedAt.toIso8601String(),
      'source': source.name,
    };
  }

  CategoryLearningRule copyWith({
    double? weight,
    int? hitCount,
    DateTime? lastUsedAt,
    LearningSource? source,
    List<String>? tokens,
  }) {
    return CategoryLearningRule(
      id: id,
      pattern: pattern,
      vendor: vendor,
      normalizedPattern: normalizedPattern,
      tokens: tokens ?? this.tokens,
      categoryId: categoryId,
      type: type,
      weight: weight ?? this.weight,
      hitCount: hitCount ?? this.hitCount,
      lastUsedAt: lastUsedAt ?? this.lastUsedAt,
      source: source ?? this.source,
    );
  }

  @override
  List<Object?> get props => [
    id,
    pattern,
    vendor,
    normalizedPattern,
    tokens,
    categoryId,
    type,
    weight,
    hitCount,
    lastUsedAt,
    source,
  ];
}

class CategoryPrediction extends Equatable {
  final String categoryId;
  final int confidencePct;
  final String matchedPattern;

  const CategoryPrediction({
    required this.categoryId,
    required this.confidencePct,
    required this.matchedPattern,
  });

  @override
  List<Object?> get props => [categoryId, confidencePct, matchedPattern];
}
