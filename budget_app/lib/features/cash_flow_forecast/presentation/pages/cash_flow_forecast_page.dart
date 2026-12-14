import 'package:fl_chart/fl_chart.dart';
import 'package:material_ui/material_ui.dart';
import 'package:budget_app/core/theme/app_theme.dart';
import 'package:budget_app/core/utils/money_units.dart';
import '../../domain/entities/cash_flow_forecast.dart';
import '../../domain/usecases/build_cash_flow_forecast.dart';

/// Offline multi-month Cash Flow Forecast screen with scenario switching.
class CashFlowForecastPage extends StatefulWidget {
  final List<MonthlyActualCashFlow> historicalMonths;
  final int startingLiquidBalanceCents;
  final int recurringMonthlyIncomeCents;
  final int recurringMonthlyExpenseCents;
  final String currencyCode;

  const CashFlowForecastPage({
    super.key,
    this.historicalMonths = const [],
    this.startingLiquidBalanceCents = 0,
    this.recurringMonthlyIncomeCents = 0,
    this.recurringMonthlyExpenseCents = 0,
    this.currencyCode = 'USD',
  });

  @override
  State<CashFlowForecastPage> createState() => _CashFlowForecastPageState();
}

class _CashFlowForecastPageState extends State<CashFlowForecastPage> {
  static const _builder = BuildCashFlowForecast();
  ForecastScenario _scenario = ForecastScenario.baseline;
  int _horizonMonths = 6;

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final result = _builder.call(
      CashFlowForecastInput(
        currency: widget.currencyCode,
        startingLiquidBalanceCents: widget.startingLiquidBalanceCents,
        scenario: _scenario,
        horizonMonths: _horizonMonths,
        startYear: now.year,
        startMonth: now.month,
        historicalMonths: widget.historicalMonths,
        recurringMonthlyIncomeCents: widget.recurringMonthlyIncomeCents,
        recurringMonthlyExpenseCents: widget.recurringMonthlyExpenseCents,
      ),
    );

    final theme = Theme.of(context);
    final points = result.forecastPoints;

    return Scaffold(
      appBar: AppBar(title: const Text('Cash Flow Forecast')),
      body: ListView(
        padding: const EdgeInsetsDirectional.all(16),
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              SegmentedButton<ForecastScenario>(
                segments: const [
                  ButtonSegment(
                    value: ForecastScenario.conservative,
                    label: Text('Conservative'),
                  ),
                  ButtonSegment(
                    value: ForecastScenario.baseline,
                    label: Text('Baseline'),
                  ),
                  ButtonSegment(
                    value: ForecastScenario.growth,
                    label: Text('Growth'),
                  ),
                ],
                selected: {_scenario},
                onSelectionChanged: (set) =>
                    setState(() => _scenario = set.first),
              ),
              DropdownButton<int>(
                value: _horizonMonths,
                items: const [
                  DropdownMenuItem(value: 3, child: Text('3 Months')),
                  DropdownMenuItem(value: 6, child: Text('6 Months')),
                  DropdownMenuItem(value: 12, child: Text('12 Months')),
                ],
                onChanged: (v) {
                  if (v != null) setState(() => _horizonMonths = v);
                },
              ),
            ],
          ),
          const SizedBox(height: 16),
          if (result.deficitMonthsCount > 0)
            Card(
              color: theme.colorScheme.errorContainer,
              child: Padding(
                padding: const EdgeInsetsDirectional.all(12),
                child: Text(
                  'Projected deficit in ${result.deficitMonthsCount} month(s). '
                  'Lowest balance: ${MoneyUnits.formatCents(result.lowestProjectedBalanceCents, widget.currencyCode)} (${result.lowestMonthLabel}).',
                  style: TextStyle(color: theme.colorScheme.onErrorContainer),
                ),
              ),
            ),
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsetsDirectional.all(16),
              child: SizedBox(
                height: 220,
                child: LineChart(
                  LineChartData(
                    gridData: const FlGridData(show: true),
                    borderData: FlBorderData(show: false),
                    titlesData: const FlTitlesData(show: false),
                    lineBarsData: [
                      LineChartBarData(
                        isCurved: true,
                        color: theme.colorScheme.primary,
                        barWidth: 3,
                        spots: [
                          for (var i = 0; i < points.length; i++)
                            FlSpot(
                              i.toDouble(),
                              MoneyUnits.fromCents(
                                points[i].projectedBalanceCents,
                              ),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 12),
          for (final point in points)
            ListTile(
              title: Text(point.label),
              subtitle: Text(
                'In ${MoneyUnits.formatCents(point.incomeCents, widget.currencyCode)} | '
                'Out ${MoneyUnits.formatCents(point.expenseCents, widget.currencyCode)}',
                style: const TextStyle(fontFeatures: AppTheme.tabularFigures),
              ),
              trailing: Text(
                MoneyUnits.formatCents(
                  point.projectedBalanceCents,
                  widget.currencyCode,
                ),
                style: theme.textTheme.titleSmall?.copyWith(
                  fontFeatures: AppTheme.tabularFigures,
                  color: point.projectedBalanceCents < 0
                      ? theme.colorScheme.error
                      : theme.colorScheme.primary,
                ),
              ),
            ),
        ],
      ),
    );
  }
}
