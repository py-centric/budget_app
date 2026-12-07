import 'dart:math' as math;
import '../entities/cash_flow_forecast.dart';

/// Deterministic multi-month cash flow forecast engine using integer cents.
class BuildCashFlowForecast {
  const BuildCashFlowForecast();

  static const _monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  CashFlowForecastResult call(CashFlowForecastInput input) {
    final horizon = input.horizonMonths.clamp(1, 36);
    final history = input.historicalMonths;
    final incomes = history.map((m) => m.incomeCents.toDouble()).toList();
    final expenses = history.map((m) => m.expenseCents.toDouble()).toList();

    final avgIncome = incomes.isEmpty
        ? input.recurringMonthlyIncomeCents.toDouble()
        : incomes.reduce((a, b) => a + b) / incomes.length;
    final avgExpense = expenses.isEmpty
        ? input.recurringMonthlyExpenseCents.toDouble()
        : expenses.reduce((a, b) => a + b) / expenses.length;

    final incomeSlope = _linearSlope(incomes);
    final expenseSlope = _linearSlope(expenses);
    final netValues = history.map((m) => m.netCents.toDouble()).toList();
    final netStdDev = _stdDev(netValues);

    final (incomeMult, expenseMult) = switch (input.scenario) {
      ForecastScenario.conservative => (0.92, 1.08),
      ForecastScenario.baseline => (1.0, 1.0),
      ForecastScenario.growth => (1.08, 0.96),
    };

    final runningHistorical = input.startingLiquidBalanceCents;
    final historicalPoints = <CashFlowForecastPoint>[];
    for (final m in history) {
      historicalPoints.add(
        CashFlowForecastPoint(
          monthKey: m.monthKey,
          label: _formatMonthKey(m.monthKey),
          isForecast: false,
          incomeCents: m.incomeCents,
          expenseCents: m.expenseCents,
          netCents: m.netCents,
          projectedBalanceCents: runningHistorical,
          lowBalanceCents: runningHistorical,
          highBalanceCents: runningHistorical,
        ),
      );
    }

    final forecastPoints = <CashFlowForecastPoint>[];
    var balance = input.startingLiquidBalanceCents;
    var totalIncome = 0;
    var totalExpense = 0;
    var lowestBalance = balance;
    var lowestLabel = '';
    var deficitMonths = 0;

    for (var i = 0; i < horizon; i++) {
      final dt = DateTime(input.startYear, input.startMonth + i, 1);
      final key = '${dt.year}-${dt.month.toString().padLeft(2, '0')}';
      final label = '${_monthNames[dt.month - 1]} ${dt.year % 100}';

      final rawIncome = math.max(
        input.recurringMonthlyIncomeCents.toDouble(),
        avgIncome + incomeSlope * (i + 1) * 0.5,
      );
      final rawExpense = math.max(
        input.recurringMonthlyExpenseCents.toDouble(),
        avgExpense + expenseSlope * (i + 1) * 0.5,
      );

      final projIncome = (rawIncome * incomeMult).round();
      final projExpense = (rawExpense * expenseMult).round();
      final potentialAdj = i == 0 ? input.scheduledPotentialNetCents : 0;
      final net = projIncome - projExpense + potentialAdj;

      balance += net;
      totalIncome += projIncome;
      totalExpense += projExpense;

      final spread = (netStdDev * math.sqrt(i + 1)).round();
      if (balance < 0) deficitMonths++;
      if (i == 0 || balance < lowestBalance) {
        lowestBalance = balance;
        lowestLabel = label;
      }

      forecastPoints.add(
        CashFlowForecastPoint(
          monthKey: key,
          label: label,
          isForecast: true,
          incomeCents: projIncome,
          expenseCents: projExpense,
          netCents: net,
          projectedBalanceCents: balance,
          lowBalanceCents: balance - spread,
          highBalanceCents: balance + spread,
        ),
      );
    }

    return CashFlowForecastResult(
      currency: input.currency,
      scenario: input.scenario,
      horizonMonths: horizon,
      startingLiquidBalanceCents: input.startingLiquidBalanceCents,
      historicalPoints: historicalPoints,
      forecastPoints: forecastPoints,
      totalProjectedIncomeCents: totalIncome,
      totalProjectedExpenseCents: totalExpense,
      totalProjectedNetCents: totalIncome - totalExpense,
      endingProjectedBalanceCents: balance,
      lowestProjectedBalanceCents: lowestBalance,
      lowestMonthLabel: lowestLabel,
      deficitMonthsCount: deficitMonths,
      incomeSlopeCentsPerMonth: incomeSlope,
      expenseSlopeCentsPerMonth: expenseSlope,
    );
  }

  static String _formatMonthKey(String monthKey) {
    final parts = monthKey.split('-');
    if (parts.length != 2) return monthKey;
    final y = int.tryParse(parts[0]) ?? 2026;
    final m = (int.tryParse(parts[1]) ?? 1).clamp(1, 12);
    return '${_monthNames[m - 1]} ${y % 100}';
  }

  static double _linearSlope(List<double> values) {
    final n = values.length;
    if (n < 2) return 0;
    double sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
    for (var i = 0; i < n; i++) {
      sumX += i;
      sumY += values[i];
      sumXY += i * values[i];
      sumXX += i * i;
    }
    final denom = n * sumXX - sumX * sumX;
    if (denom.abs() < 1e-9) return 0;
    return (n * sumXY - sumX * sumY) / denom;
  }

  static double _stdDev(List<double> values) {
    if (values.length < 2) return 0;
    final mean = values.reduce((a, b) => a + b) / values.length;
    final variance =
        values.map((v) => (v - mean) * (v - mean)).reduce((a, b) => a + b) /
        values.length;
    return math.sqrt(variance);
  }
}
