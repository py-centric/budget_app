import 'package:equatable/equatable.dart';

enum ForecastScenario { conservative, baseline, growth }

class MonthlyActualCashFlow extends Equatable {
  final String monthKey;
  final int incomeCents;
  final int expenseCents;

  const MonthlyActualCashFlow({
    required this.monthKey,
    required this.incomeCents,
    required this.expenseCents,
  });

  int get netCents => incomeCents - expenseCents;

  @override
  List<Object?> get props => [monthKey, incomeCents, expenseCents];
}

class CashFlowForecastInput extends Equatable {
  final String currency;
  final int startingLiquidBalanceCents;
  final ForecastScenario scenario;
  final int horizonMonths;
  final int startYear;
  final int startMonth;
  final List<MonthlyActualCashFlow> historicalMonths;
  final int recurringMonthlyIncomeCents;
  final int recurringMonthlyExpenseCents;
  final int scheduledPotentialNetCents;

  const CashFlowForecastInput({
    required this.currency,
    required this.startingLiquidBalanceCents,
    required this.scenario,
    required this.horizonMonths,
    required this.startYear,
    required this.startMonth,
    required this.historicalMonths,
    this.recurringMonthlyIncomeCents = 0,
    this.recurringMonthlyExpenseCents = 0,
    this.scheduledPotentialNetCents = 0,
  });

  @override
  List<Object?> get props => [
    currency,
    startingLiquidBalanceCents,
    scenario,
    horizonMonths,
    startYear,
    startMonth,
    historicalMonths,
    recurringMonthlyIncomeCents,
    recurringMonthlyExpenseCents,
    scheduledPotentialNetCents,
  ];
}

class CashFlowForecastPoint extends Equatable {
  final String monthKey;
  final String label;
  final bool isForecast;
  final int incomeCents;
  final int expenseCents;
  final int netCents;
  final int projectedBalanceCents;
  final int lowBalanceCents;
  final int highBalanceCents;

  const CashFlowForecastPoint({
    required this.monthKey,
    required this.label,
    required this.isForecast,
    required this.incomeCents,
    required this.expenseCents,
    required this.netCents,
    required this.projectedBalanceCents,
    required this.lowBalanceCents,
    required this.highBalanceCents,
  });

  @override
  List<Object?> get props => [
    monthKey,
    label,
    isForecast,
    incomeCents,
    expenseCents,
    netCents,
    projectedBalanceCents,
    lowBalanceCents,
    highBalanceCents,
  ];
}

class CashFlowForecastResult extends Equatable {
  final String currency;
  final ForecastScenario scenario;
  final int horizonMonths;
  final int startingLiquidBalanceCents;
  final List<CashFlowForecastPoint> historicalPoints;
  final List<CashFlowForecastPoint> forecastPoints;
  final int totalProjectedIncomeCents;
  final int totalProjectedExpenseCents;
  final int totalProjectedNetCents;
  final int endingProjectedBalanceCents;
  final int lowestProjectedBalanceCents;
  final String lowestMonthLabel;
  final int deficitMonthsCount;
  final double incomeSlopeCentsPerMonth;
  final double expenseSlopeCentsPerMonth;

  const CashFlowForecastResult({
    required this.currency,
    required this.scenario,
    required this.horizonMonths,
    required this.startingLiquidBalanceCents,
    required this.historicalPoints,
    required this.forecastPoints,
    required this.totalProjectedIncomeCents,
    required this.totalProjectedExpenseCents,
    required this.totalProjectedNetCents,
    required this.endingProjectedBalanceCents,
    required this.lowestProjectedBalanceCents,
    required this.lowestMonthLabel,
    required this.deficitMonthsCount,
    required this.incomeSlopeCentsPerMonth,
    required this.expenseSlopeCentsPerMonth,
  });

  List<CashFlowForecastPoint> get allPoints => [
    ...historicalPoints,
    ...forecastPoints,
  ];

  @override
  List<Object?> get props => [
    currency,
    scenario,
    horizonMonths,
    startingLiquidBalanceCents,
    historicalPoints,
    forecastPoints,
    totalProjectedIncomeCents,
    totalProjectedExpenseCents,
    totalProjectedNetCents,
    endingProjectedBalanceCents,
    lowestProjectedBalanceCents,
    lowestMonthLabel,
    deficitMonthsCount,
    incomeSlopeCentsPerMonth,
    expenseSlopeCentsPerMonth,
  ];
}
