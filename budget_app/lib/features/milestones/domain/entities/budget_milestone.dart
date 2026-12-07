import 'package:equatable/equatable.dart';

enum MilestoneKind {
  savingsTarget('savings_target'),
  netWorthCheckpoint('net_worth_checkpoint'),
  expenseCap('expense_cap'),
  keyDate('key_date');

  final String storageKey;
  const MilestoneKind(this.storageKey);

  static MilestoneKind fromStorage(String value) {
    return MilestoneKind.values.firstWhere(
      (k) => k.storageKey == value,
      orElse: () => MilestoneKind.keyDate,
    );
  }
}

class BudgetMilestone extends Equatable {
  final String id;
  final String budgetId;
  final String title;
  final DateTime targetDate;
  final MilestoneKind kind;
  final int? targetAmountCents;
  final String? linkedGoalId;
  final bool completed;
  final DateTime? completedAt;
  final String? notes;

  const BudgetMilestone({
    required this.id,
    required this.budgetId,
    required this.title,
    required this.targetDate,
    required this.kind,
    this.targetAmountCents,
    this.linkedGoalId,
    this.completed = false,
    this.completedAt,
    this.notes,
  });

  factory BudgetMilestone.fromMap(Map<String, dynamic> map) {
    return BudgetMilestone(
      id: map['id'] as String,
      budgetId: map['budget_id'] as String,
      title: map['title'] as String,
      targetDate: DateTime.parse(map['target_date'] as String),
      kind: MilestoneKind.fromStorage(map['kind'] as String),
      targetAmountCents: map['target_amount_cents'] as int?,
      linkedGoalId: map['linked_goal_id'] as String?,
      completed: (map['completed'] as int? ?? 0) == 1,
      completedAt: map['completed_at'] != null
          ? DateTime.parse(map['completed_at'] as String)
          : null,
      notes: map['notes'] as String?,
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'budget_id': budgetId,
      'title': title,
      'target_date': targetDate.toIso8601String().substring(0, 10),
      'kind': kind.storageKey,
      'target_amount_cents': targetAmountCents,
      'linked_goal_id': linkedGoalId,
      'completed': completed ? 1 : 0,
      'completed_at': completedAt?.toIso8601String(),
      'notes': notes,
    };
  }

  BudgetMilestone copyWith({
    String? title,
    DateTime? targetDate,
    MilestoneKind? kind,
    int? targetAmountCents,
    bool? completed,
    DateTime? completedAt,
    String? notes,
  }) {
    return BudgetMilestone(
      id: id,
      budgetId: budgetId,
      title: title ?? this.title,
      targetDate: targetDate ?? this.targetDate,
      kind: kind ?? this.kind,
      targetAmountCents: targetAmountCents ?? this.targetAmountCents,
      linkedGoalId: linkedGoalId,
      completed: completed ?? this.completed,
      completedAt: completedAt ?? this.completedAt,
      notes: notes ?? this.notes,
    );
  }

  @override
  List<Object?> get props => [
    id,
    budgetId,
    title,
    targetDate,
    kind,
    targetAmountCents,
    linkedGoalId,
    completed,
    completedAt,
    notes,
  ];
}
