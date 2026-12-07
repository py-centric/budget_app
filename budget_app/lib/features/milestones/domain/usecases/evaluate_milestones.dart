import 'package:equatable/equatable.dart';
import '../entities/budget_milestone.dart';

class EvaluatedMilestone extends Equatable {
  final BudgetMilestone milestone;
  final double progressPct;
  final bool isOnTrack;
  final bool isOverdue;
  final int daysRemaining;

  const EvaluatedMilestone({
    required this.milestone,
    required this.progressPct,
    required this.isOnTrack,
    required this.isOverdue,
    required this.daysRemaining,
  });

  @override
  List<Object?> get props => [
    milestone,
    progressPct,
    isOnTrack,
    isOverdue,
    daysRemaining,
  ];
}

class EvaluateMilestones {
  const EvaluateMilestones();

  List<EvaluatedMilestone> call({
    required List<BudgetMilestone> milestones,
    required int currentSavingsCents,
    required int currentNetWorthCents,
    required int currentExpenseCents,
    required DateTime referenceDate,
  }) {
    final today = DateTime(
      referenceDate.year,
      referenceDate.month,
      referenceDate.day,
    );
    return milestones.map((m) {
      final due = DateTime(
        m.targetDate.year,
        m.targetDate.month,
        m.targetDate.day,
      );
      final daysRemaining = due.difference(today).inDays;
      final isOverdue = !m.completed && daysRemaining < 0;
      final target = m.targetAmountCents ?? 0;

      double progress = m.completed ? 100.0 : 0.0;
      bool onTrack = m.completed || !isOverdue;

      if (!m.completed && target > 0) {
        switch (m.kind) {
          case MilestoneKind.savingsTarget:
            progress = ((currentSavingsCents / target) * 100.0).clamp(0, 100);
            onTrack = currentSavingsCents >= target || !isOverdue;
          case MilestoneKind.netWorthCheckpoint:
            progress = ((currentNetWorthCents / target) * 100.0).clamp(0, 100);
            onTrack = currentNetWorthCents >= target || !isOverdue;
          case MilestoneKind.expenseCap:
            progress = ((currentExpenseCents / target) * 100.0).clamp(0, 150);
            onTrack = currentExpenseCents <= target;
          case MilestoneKind.keyDate:
            progress = isOverdue ? 100.0 : 0.0;
            onTrack = !isOverdue;
        }
      }

      return EvaluatedMilestone(
        milestone: m,
        progressPct: progress,
        isOnTrack: onTrack,
        isOverdue: isOverdue,
        daysRemaining: daysRemaining,
      );
    }).toList();
  }
}
