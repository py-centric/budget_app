import 'dart:math' as math;
import '../entities/portfolio_rebalance_plan.dart';

/// Computes offline portfolio drift and buy/sell rebalancing actions in integer cents.
class CalculatePortfolioRebalance {
  const CalculatePortfolioRebalance();

  PortfolioRebalancePlan call({
    required Map<String, int> holdingsByClassCents,
    required Map<String, double> targetPctByClass,
    int newContributionCents = 0,
    bool newCashOnly = false,
    double driftThresholdPct = 5.0,
  }) {
    final allClasses = <String>{
      ...holdingsByClassCents.keys,
      ...targetPctByClass.keys,
    }.toList()..sort();

    final currentTotal = holdingsByClassCents.values.fold<int>(
      0,
      (sum, v) => sum + math.max(0, v),
    );
    final contribution = math.max(0, newContributionCents);
    final targetTotal = currentTotal + contribution;

    final rawTargetSum = targetPctByClass.values.fold<double>(
      0,
      (s, v) => s + math.max(0, v),
    );

    final deficits = <String, int>{};
    var totalDeficit = 0;

    final prelim =
        <String, ({int cur, double curPct, double tgtPct, int tgtVal})>{};
    var maxDrift = 0.0;

    for (final cls in allClasses) {
      final cur = math.max(0, holdingsByClassCents[cls] ?? 0);
      final curPct = currentTotal > 0 ? (cur / currentTotal) * 100.0 : 0.0;
      final rawTgt = math.max(0.0, targetPctByClass[cls] ?? 0.0);
      final normalizedTgtPct = rawTargetSum > 0
          ? (rawTgt / rawTargetSum) * 100.0
          : 0.0;
      final tgtVal = ((targetTotal * normalizedTgtPct) / 100.0).round();
      final drift = curPct - normalizedTgtPct;
      if (drift.abs() > maxDrift) {
        maxDrift = drift.abs();
      }
      prelim[cls] = (
        cur: cur,
        curPct: curPct,
        tgtPct: normalizedTgtPct,
        tgtVal: tgtVal,
      );
      if (tgtVal > cur) {
        final deficit = tgtVal - cur;
        deficits[cls] = deficit;
        totalDeficit += deficit;
      }
    }

    final allocations = <AssetClassAllocation>[];
    for (final cls in allClasses) {
      final p = prelim[cls]!;
      int delta;
      if (newCashOnly) {
        if (contribution == 0 ||
            totalDeficit == 0 ||
            !deficits.containsKey(cls)) {
          delta = 0;
        } else {
          delta = ((contribution * deficits[cls]!) / totalDeficit).round();
        }
      } else {
        delta = p.tgtVal - p.cur;
      }

      allocations.add(
        AssetClassAllocation(
          assetClass: cls,
          currentValueCents: p.cur,
          currentPct: p.curPct,
          targetPct: p.tgtPct,
          driftPct: p.curPct - p.tgtPct,
          targetValueCents: p.tgtVal,
          tradeDeltaCents: delta,
        ),
      );
    }

    return PortfolioRebalancePlan(
      totalPortfolioValueCents: currentTotal,
      newContributionCents: contribution,
      newCashOnly: newCashOnly,
      maxAbsDriftPct: maxDrift,
      needsRebalancing: maxDrift >= driftThresholdPct,
      allocations: allocations,
    );
  }
}
