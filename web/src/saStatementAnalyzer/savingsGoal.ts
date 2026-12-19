// SPDX-License-Identifier: AGPL-3.0-only
// Harvested from PyCentric ZarVault into Budget App (offline SA bank statement analyzer).
import {
  divRoundCents,
  maxCents,
  mulBpsCents,
  percentOfCents,
  ratioOfCents,
  roundCentsToStep,
} from './money.ts';
import type {
  PortfolioAnalysis,
  SavingsGoalConfig,
  SavingsGoalProgress,
} from './types.ts';

export interface SavingsGoalPreset {
  id: string;
  label: string;
  targetAmountCents: bigint;
  description: string;
}

export const DEFAULT_SAVINGS_GOAL: SavingsGoalConfig = {
  goalName: 'Annual Banking Fee & Subscription Recovery',
  targetAmountCents: 3_000_000n,
  realizedSavedCents: 425_000n,
  horizonMonths: 12,
};

export function computeSavingsGoalPresets(
  analysis: PortfolioAnalysis,
): SavingsGoalPreset[] {
  const uniqueMonths = BigInt(Math.max(1, analysis.monthlySeries.length));
  const annualizedBankingCostCents = maxCents(
    100_000n,
    roundCentsToStep(
      divRoundCents(analysis.feeAudit.totalCostOfBankingCents * 12n, uniqueMonths),
      10_000n,
    ),
  );
  const fullSavingsPotentialCents = maxCents(
    100_000n,
    roundCentsToStep(analysis.totals.annualizedSavingsPotentialCents, 10_000n),
  );
  const sixMonthStretchCents = maxCents(
    100_000n,
    roundCentsToStep(
      mulBpsCents(analysis.totals.annualizedSavingsPotentialCents, 5000) +
        divRoundCents(analysis.totals.totalMonthlySubscriptionLoadCents * 3n, 2n),
      10_000n,
    ),
  );

  return [
    {
      id: 'preset-full-potential',
      label: '100% Annual Savings Potential',
      targetAmountCents: fullSavingsPotentialCents,
      description: 'Capture all identified fee, interest, and duplicate subscription savings over 12 months',
    },
    {
      id: 'preset-fee-recovery',
      label: 'Zero Out Annual Banking Costs',
      targetAmountCents: annualizedBankingCostCents,
      description: 'Offset 12 months of admin bundles, forex commissions, and overdraft interest',
    },
    {
      id: 'preset-6m-trim',
      label: '6-Month Fast Cost Trim',
      targetAmountCents: sixMonthStretchCents,
      description: 'Half-year fee consolidation plus 25% recurring subscription trim',
    },
  ];
}

export function computeSavingsGoalProgress(
  config: SavingsGoalConfig,
  activeMonthlyActionSavingCents: bigint,
  radius = 62,
): SavingsGoalProgress {
  const safeTargetCents = maxCents(10_000n, config.targetAmountCents);
  const realizedSavedCents = maxCents(0n, config.realizedSavedCents);
  const monthlyActionCents = maxCents(0n, activeMonthlyActionSavingCents);

  const projectedActionSavingsCents = monthlyActionCents * BigInt(config.horizonMonths);
  const totalProgressCents = realizedSavedCents + projectedActionSavingsCents;

  const uncappedProgressPct = Number(
    percentOfCents(totalProgressCents, safeTargetCents).toFixed(1),
  );
  const progressPct = Math.min(100, Math.max(0, uncappedProgressPct));
  const realizedOnlyPct = Math.min(
    100,
    Math.max(0, Number(percentOfCents(realizedSavedCents, safeTargetCents).toFixed(1))),
  );

  const remainingGapCents = maxCents(0n, safeTargetCents - totalProgressCents);
  const unbankedTargetFromRealizedCents = maxCents(0n, safeTargetCents - realizedSavedCents);
  const estimatedMonthsToGoal =
    unbankedTargetFromRealizedCents <= 0n
      ? 0
      : monthlyActionCents > 0n
        ? Number(ratioOfCents(unbankedTargetFromRealizedCents, monthlyActionCents).toFixed(1))
        : null;

  const circumference = Number((2 * Math.PI * radius).toFixed(2));
  const totalStrokeDashoffset = Number(
    (circumference * (1 - progressPct / 100)).toFixed(2),
  );
  const realizedStrokeDashoffset = Number(
    (circumference * (1 - realizedOnlyPct / 100)).toFixed(2),
  );

  return {
    goalName: config.goalName.trim() || DEFAULT_SAVINGS_GOAL.goalName,
    targetAmountCents: safeTargetCents,
    realizedSavedCents,
    projectedActionSavingsCents,
    totalProgressCents,
    progressPct,
    uncappedProgressPct,
    realizedOnlyPct,
    remainingGapCents,
    estimatedMonthsToGoal,
    isGoalMet: totalProgressCents >= safeTargetCents,
    ringGeometry: {
      radius,
      circumference,
      totalStrokeDashoffset,
      realizedStrokeDashoffset,
    },
  };
}
