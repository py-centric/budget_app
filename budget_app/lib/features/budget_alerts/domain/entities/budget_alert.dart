import 'package:equatable/equatable.dart';

enum BudgetAlertSeverity { warning, critical }

class BudgetAlert extends Equatable {
  final String alertKey;
  final String budgetId;
  final String categoryId;
  final String categoryName;
  final int limitCents;
  final int spentCents;
  final double thresholdPct;
  final double usagePct;
  final BudgetAlertSeverity severity;
  final bool acknowledged;

  const BudgetAlert({
    required this.alertKey,
    required this.budgetId,
    required this.categoryId,
    required this.categoryName,
    required this.limitCents,
    required this.spentCents,
    required this.thresholdPct,
    required this.usagePct,
    required this.severity,
    required this.acknowledged,
  });

  int get overageCents => spentCents > limitCents ? spentCents - limitCents : 0;

  @override
  List<Object?> get props => [
    alertKey,
    budgetId,
    categoryId,
    categoryName,
    limitCents,
    spentCents,
    thresholdPct,
    usagePct,
    severity,
    acknowledged,
  ];
}
