import 'package:equatable/equatable.dart';

class AssetClassAllocation extends Equatable {
  final String assetClass;
  final int currentValueCents;
  final double currentPct;
  final double targetPct;
  final double driftPct;
  final int targetValueCents;
  final int tradeDeltaCents;

  const AssetClassAllocation({
    required this.assetClass,
    required this.currentValueCents,
    required this.currentPct,
    required this.targetPct,
    required this.driftPct,
    required this.targetValueCents,
    required this.tradeDeltaCents,
  });

  @override
  List<Object?> get props => [
    assetClass,
    currentValueCents,
    currentPct,
    targetPct,
    driftPct,
    targetValueCents,
    tradeDeltaCents,
  ];
}

class PortfolioRebalancePlan extends Equatable {
  final int totalPortfolioValueCents;
  final int newContributionCents;
  final bool newCashOnly;
  final double maxAbsDriftPct;
  final bool needsRebalancing;
  final List<AssetClassAllocation> allocations;

  const PortfolioRebalancePlan({
    required this.totalPortfolioValueCents,
    required this.newContributionCents,
    required this.newCashOnly,
    required this.maxAbsDriftPct,
    required this.needsRebalancing,
    required this.allocations,
  });

  @override
  List<Object?> get props => [
    totalPortfolioValueCents,
    newContributionCents,
    newCashOnly,
    maxAbsDriftPct,
    needsRebalancing,
    allocations,
  ];
}
