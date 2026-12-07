import 'dart:math' as math;
import 'package:equatable/equatable.dart';
import '../entities/physical_asset.dart';

class DepreciationScheduleRow extends Equatable {
  final int yearIndex;
  final int fiscalYear;
  final int openingBookValueCents;
  final int annualDepreciationCents;
  final int monthlyDepreciationCents;
  final int accumulatedDepreciationCents;
  final int endingBookValueCents;
  final double depreciatedPct;
  final bool isRecorded;

  const DepreciationScheduleRow({
    required this.yearIndex,
    required this.fiscalYear,
    required this.openingBookValueCents,
    required this.annualDepreciationCents,
    required this.monthlyDepreciationCents,
    required this.accumulatedDepreciationCents,
    required this.endingBookValueCents,
    required this.depreciatedPct,
    required this.isRecorded,
  });

  @override
  List<Object?> get props => [
    yearIndex,
    fiscalYear,
    openingBookValueCents,
    annualDepreciationCents,
    monthlyDepreciationCents,
    accumulatedDepreciationCents,
    endingBookValueCents,
    depreciatedPct,
    isRecorded,
  ];
}

class EvaluatedPhysicalAsset extends Equatable {
  final PhysicalAsset asset;
  final int depreciableBaseCents;
  final int currentYearAnnualDepreciationCents;
  final int currentBookValueCents;
  final int accumulatedDepreciationCents;
  final double depreciatedProgressPct;
  final List<DepreciationScheduleRow> schedule;

  const EvaluatedPhysicalAsset({
    required this.asset,
    required this.depreciableBaseCents,
    required this.currentYearAnnualDepreciationCents,
    required this.currentBookValueCents,
    required this.accumulatedDepreciationCents,
    required this.depreciatedProgressPct,
    required this.schedule,
  });

  @override
  List<Object?> get props => [
    asset,
    depreciableBaseCents,
    currentYearAnnualDepreciationCents,
    currentBookValueCents,
    accumulatedDepreciationCents,
    depreciatedProgressPct,
    schedule,
  ];
}

/// Computes Straight-Line, Double-Declining Balance, and Sum-of-Years-Digits
/// depreciation schedules in exact integer minor units (cents).
class CalculateDepreciationSchedule {
  const CalculateDepreciationSchedule();

  EvaluatedPhysicalAsset call(PhysicalAsset asset, {int? referenceYear}) {
    final refYear = referenceYear ?? DateTime.now().year;
    final cost = math.max(0, asset.purchaseCostCents);
    final salvage = asset.salvageValueCents.clamp(0, cost);
    final depreciableBase = math.max(0, cost - salvage);
    final life = asset.usefulLifeYears.clamp(1, 50);
    final startYear = asset.purchaseDate.year;

    final recordedYears = asset.depreciationRecords
        .map((r) => r.fiscalYear)
        .toSet();
    final sydDenominator = (life * (life + 1)) ~/ 2;

    final schedule = <DepreciationScheduleRow>[];
    var opening = cost;
    var accumulated = 0;

    for (var i = 1; i <= life; i++) {
      final fiscalYear = startYear + i - 1;
      final remainingDepreciable = math.max(0, opening - salvage);
      int annual;

      if (i == life) {
        annual = remainingDepreciable;
      } else {
        switch (asset.depreciationMethod) {
          case DepreciationMethod.straightLine:
            annual = (depreciableBase / life).round();
          case DepreciationMethod.doubleDeclining:
            annual = ((opening * 2.0) / life).round();
          case DepreciationMethod.sumOfYearsDigits:
            final remainingLife = life - i + 1;
            annual = ((depreciableBase * remainingLife) / sydDenominator)
                .round();
        }
        annual = annual.clamp(0, remainingDepreciable);
      }

      accumulated += annual;
      final ending = math.max(salvage, opening - annual);
      final pct = depreciableBase > 0
          ? ((accumulated / depreciableBase) * 100.0).clamp(0.0, 100.0)
          : 100.0;

      schedule.add(
        DepreciationScheduleRow(
          yearIndex: i,
          fiscalYear: fiscalYear,
          openingBookValueCents: opening,
          annualDepreciationCents: annual,
          monthlyDepreciationCents: (annual / 12.0).round(),
          accumulatedDepreciationCents: accumulated,
          endingBookValueCents: ending,
          depreciatedPct: pct,
          isRecorded: recordedYears.contains(fiscalYear),
        ),
      );
      opening = ending;
    }

    DepreciationScheduleRow? currentRow;
    for (final row in schedule) {
      if (row.fiscalYear == refYear) {
        currentRow = row;
        break;
      }
    }

    final int currentBook;
    final int currentAccum;
    if (refYear < startYear) {
      currentBook = cost;
      currentAccum = 0;
    } else if (currentRow != null) {
      currentBook = currentRow.endingBookValueCents;
      currentAccum = currentRow.accumulatedDepreciationCents;
    } else {
      currentBook = schedule.last.endingBookValueCents;
      currentAccum = schedule.last.accumulatedDepreciationCents;
    }

    final progressPct = depreciableBase > 0
        ? ((currentAccum / depreciableBase) * 100.0).clamp(0.0, 100.0)
        : 100.0;

    return EvaluatedPhysicalAsset(
      asset: asset,
      depreciableBaseCents: depreciableBase,
      currentYearAnnualDepreciationCents:
          currentRow?.annualDepreciationCents ?? 0,
      currentBookValueCents: currentBook,
      accumulatedDepreciationCents: currentAccum,
      depreciatedProgressPct: progressPct,
      schedule: schedule,
    );
  }
}
