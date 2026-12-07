import 'package:equatable/equatable.dart';

class TaggedAmountItem extends Equatable {
  final int amountCents;
  final List<String> tagIds;

  const TaggedAmountItem({required this.amountCents, required this.tagIds});

  @override
  List<Object?> get props => [amountCents, tagIds];
}

class TagSpendSummary extends Equatable {
  final String tagId;
  final String tagName;
  final int totalCents;
  final int transactionCount;
  final double sharePct;

  const TagSpendSummary({
    required this.tagId,
    required this.tagName,
    required this.totalCents,
    required this.transactionCount,
    required this.sharePct,
  });

  @override
  List<Object?> get props => [
    tagId,
    tagName,
    totalCents,
    transactionCount,
    sharePct,
  ];
}

class TagAnalyticsReport extends Equatable {
  final int totalTaggedVolumeCents;
  final List<TagSpendSummary> items;

  const TagAnalyticsReport({
    required this.totalTaggedVolumeCents,
    required this.items,
  });

  @override
  List<Object?> get props => [totalTaggedVolumeCents, items];
}

class CalculateTagAnalytics {
  const CalculateTagAnalytics();

  TagAnalyticsReport call({
    required Map<String, String> tagNames,
    required List<TaggedAmountItem> entries,
  }) {
    final totals = <String, int>{};
    final counts = <String, int>{};
    var totalVolume = 0;

    for (final entry in entries) {
      if (entry.tagIds.isEmpty) continue;
      totalVolume += entry.amountCents;
      for (final tagId in entry.tagIds.toSet()) {
        totals[tagId] = (totals[tagId] ?? 0) + entry.amountCents;
        counts[tagId] = (counts[tagId] ?? 0) + 1;
      }
    }

    final summaries = totals.entries.map((e) {
      final share = totalVolume > 0 ? (e.value / totalVolume) * 100.0 : 0.0;
      return TagSpendSummary(
        tagId: e.key,
        tagName: tagNames[e.key] ?? e.key,
        totalCents: e.value,
        transactionCount: counts[e.key] ?? 0,
        sharePct: share,
      );
    }).toList()..sort((a, b) => b.totalCents.compareTo(a.totalCents));

    return TagAnalyticsReport(
      totalTaggedVolumeCents: totalVolume,
      items: summaries,
    );
  }
}
