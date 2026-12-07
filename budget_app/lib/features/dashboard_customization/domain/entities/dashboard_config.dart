import 'package:equatable/equatable.dart';

enum DashboardWidgetHeight { compact, standard, tall }

class DashboardConfig extends Equatable {
  final List<String> widgetOrder;
  final Map<String, bool> visibility;
  final Map<String, int> colSpans;
  final Map<String, DashboardWidgetHeight> heights;

  const DashboardConfig({
    required this.widgetOrder,
    required this.visibility,
    this.colSpans = const {},
    this.heights = const {},
  });

  factory DashboardConfig.defaultConfig() {
    return const DashboardConfig(
      widgetOrder: [
        'net_worth',
        'recent_transactions',
        'budget_overview',
        'upcoming_bills',
        'spending_chart',
        'savings_goals',
        'cash_flow_forecast',
        'budget_alerts',
        'milestones',
        'recurring_bills',
      ],
      visibility: {
        'net_worth': true,
        'recent_transactions': true,
        'budget_overview': true,
        'upcoming_bills': true,
        'spending_chart': true,
        'savings_goals': true,
        'cash_flow_forecast': true,
        'budget_alerts': true,
        'milestones': true,
        'recurring_bills': true,
      },
      colSpans: {
        'net_worth': 6,
        'recent_transactions': 6,
        'budget_overview': 6,
        'upcoming_bills': 6,
        'spending_chart': 6,
        'savings_goals': 6,
        'cash_flow_forecast': 12,
        'budget_alerts': 6,
        'milestones': 6,
        'recurring_bills': 6,
      },
    );
  }

  int colSpanFor(String widgetId) {
    final span = colSpans[widgetId] ?? 6;
    if (span == 4 || span == 6 || span == 8 || span == 12) return span;
    return 6;
  }

  DashboardWidgetHeight heightFor(String widgetId) {
    return heights[widgetId] ?? DashboardWidgetHeight.standard;
  }

  DashboardConfig withWidgetLayout(
    String widgetId, {
    int? colSpan,
    DashboardWidgetHeight? height,
  }) {
    final nextSpans = Map<String, int>.from(colSpans);
    final nextHeights = Map<String, DashboardWidgetHeight>.from(heights);
    if (colSpan != null) {
      nextSpans[widgetId] = colSpan;
    }
    if (height != null) {
      nextHeights[widgetId] = height;
    }
    return copyWith(colSpans: nextSpans, heights: nextHeights);
  }

  factory DashboardConfig.fromMap(Map<String, dynamic> map) {
    final rawSpans = map['col_spans'] as Map<dynamic, dynamic>? ?? const {};
    final parsedSpans = <String, int>{
      for (final e in rawSpans.entries)
        e.key.toString(): (e.value as num).toInt(),
    };

    final rawHeights = map['heights'] as Map<dynamic, dynamic>? ?? const {};
    final parsedHeights = <String, DashboardWidgetHeight>{
      for (final e in rawHeights.entries)
        e.key.toString(): DashboardWidgetHeight.values.firstWhere(
          (h) => h.name == e.value.toString(),
          orElse: () => DashboardWidgetHeight.standard,
        ),
    };

    return DashboardConfig(
      widgetOrder: List<String>.from(
        map['widget_order'] as List<dynamic>? ?? [],
      ),
      visibility: Map<String, bool>.from(
        map['visibility'] as Map<dynamic, dynamic>? ?? {},
      ),
      colSpans: parsedSpans,
      heights: parsedHeights,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'widget_order': widgetOrder,
      'visibility': visibility,
      'col_spans': colSpans,
      'heights': {for (final e in heights.entries) e.key: e.value.name},
    };
  }

  DashboardConfig copyWith({
    List<String>? widgetOrder,
    Map<String, bool>? visibility,
    Map<String, int>? colSpans,
    Map<String, DashboardWidgetHeight>? heights,
  }) {
    return DashboardConfig(
      widgetOrder: widgetOrder ?? this.widgetOrder,
      visibility: visibility ?? this.visibility,
      colSpans: colSpans ?? this.colSpans,
      heights: heights ?? this.heights,
    );
  }

  @override
  List<Object?> get props => [widgetOrder, visibility, colSpans, heights];
}
