import type { SavingsGoal, SavingsGoalCategory } from './types';

export type SavingsPaceStatus = 'completed' | 'ahead' | 'on_track' | 'behind' | 'no_pace';

export interface SavingsGoalProjection {
  goal: SavingsGoal;
  completionPct: number; // 0..100, 1 decimal place
  remainingAmount: number;
  isCompleted: boolean;
  /** Effective monthly contribution pace used for projection */
  monthlyPace: number;
  paceSource: 'planned' | 'history' | 'none';
  /** Required monthly savings from referenceDate to hit goal.targetDate */
  requiredMonthlyForTarget: number;
  monthsUntilTarget: number;
  /** Estimated months needed from referenceDate at current monthlyPace (null if no pace) */
  projectedMonthsRemaining: number | null;
  /** YYYY-MM-DD projected completion date (null if no pace; referenceDate or last contribution if completed) */
  projectedCompletionDate: string | null;
  /** Human-readable month/year label like "Jun 2027" */
  projectedCompletionLabel: string;
  /** Target date human-readable label like "Jun 2027" */
  targetDateLabel: string;
  scheduleStatus: SavingsPaceStatus;
  /** Positive = months ahead of target, negative = months behind target, 0 = right on target */
  monthsDeltaVsTarget: number | null;
  scheduleSummary: string;
}

export interface SavingsPortfolioSummary {
  goalCount: number;
  completedCount: number;
  onTrackOrAheadCount: number;
  behindCount: number;
  totalSaved: number;
  totalTarget: number;
  totalRemaining: number;
  overallCompletionPct: number;
  totalMonthlyPace: number;
  nextProjectedGoal: { name: string; dateLabel: string } | null;
}

const SHORT_MONTHS = [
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

function parseIsoDateUtc(isoDate: string): Date {
  const [y, m, d] = (isoDate || '2026-11-23').split('-').map(Number);
  return new Date(Date.UTC(y || 2026, Math.max(0, (m || 1) - 1), d || 1));
}

function toIsoDateUtc(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMonthYearLabel(isoDate: string): string {
  const dt = parseIsoDateUtc(isoDate);
  return `${SHORT_MONTHS[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

export function addMonthsToIsoDate(isoDate: string, monthsToAdd: number): string {
  const dt = parseIsoDateUtc(isoDate);
  const startDay = dt.getUTCDate();
  const targetYear = dt.getUTCFullYear();
  const targetMonth = dt.getUTCMonth() + monthsToAdd;
  const clampedLastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const res = new Date(Date.UTC(targetYear, targetMonth, Math.min(startDay, clampedLastDay)));
  return toIsoDateUtc(res);
}

function diffMonthsApprox(fromIso: string, toIso: string): number {
  const a = parseIsoDateUtc(fromIso);
  const b = parseIsoDateUtc(toIso);
  const yearDiff = b.getUTCFullYear() - a.getUTCFullYear();
  const monthDiff = b.getUTCMonth() - a.getUTCMonth();
  const dayDiff = (b.getUTCDate() - a.getUTCDate()) / 30.4375;
  return yearDiff * 12 + monthDiff + dayDiff;
}

function calendarMonthsBetween(fromIso: string, toIso: string): number {
  const a = parseIsoDateUtc(fromIso);
  const b = parseIsoDateUtc(toIso);
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
}

/**
 * Estimates historical monthly contribution velocity from logged contributions.
 * Uses distinct YYYY-MM months covered from the earliest contribution to the latest (or referenceDate),
 * capped to a sensible span so a single recent deposit still produces a meaningful monthly pace.
 */
export function estimateHistoricalMonthlyPace(
  goal: SavingsGoal,
  referenceDate: string
): number {
  const contribs = goal.contributions.filter(
    (c) => Number.isFinite(c.amount) && c.amount > 0
  );
  if (contribs.length === 0) return 0;

  const totalContributed = contribs.reduce((sum, c) => sum + c.amount, 0);
  if (contribs.length === 1) {
    // Single contribution: treat as 1 month's deposit if within ~45 days, else amortize across months elapsed
    const elapsedMonths = Math.max(1, Math.round(diffMonthsApprox(contribs[0].date, referenceDate)));
    const divisor = elapsedMonths <= 2 ? 1 : elapsedMonths;
    return Math.round((totalContributed / divisor) * 100) / 100;
  }

  const sortedDates = contribs.map((c) => c.date).sort();
  const earliest = sortedDates[0];
  const latest = sortedDates[sortedDates.length - 1];
  const endAnchor = latest > referenceDate ? latest : referenceDate;
  const calendarMonthsInclusive = calendarMonthsBetween(earliest, endAnchor) + 1;
  const distinctMonths = new Set(contribs.map((c) => c.date.slice(0, 7))).size;
  const spanMonths = Math.max(1, distinctMonths, calendarMonthsInclusive);

  return Math.round((totalContributed / spanMonths) * 100) / 100;
}

export function getSavingsGoalCategoryLabel(category?: SavingsGoalCategory): string {
  switch (category) {
    case 'emergency':
      return 'Emergency Fund';
    case 'vacation':
      return 'Vacation & Travel';
    case 'home':
      return 'Home & Property';
    case 'education':
      return 'Education';
    case 'equipment':
      return 'Equipment & Gear';
    case 'retirement':
      return 'Retirement';
    case 'custom':
    default:
      return 'Savings Goal';
  }
}

export function projectSavingsGoal(
  goal: SavingsGoal,
  referenceDate = '2026-11-23'
): SavingsGoalProjection {
  const safeTarget = Math.max(0, goal.targetAmount);
  const safeCurrent = Math.max(0, goal.currentAmount);
  const completionPct =
    safeTarget > 0
      ? Math.min(100, Math.round((safeCurrent / safeTarget) * 1000) / 10)
      : 0;
  const remainingAmount = Math.max(0, Math.round((safeTarget - safeCurrent) * 100) / 100);
  const isCompleted = safeTarget > 0 && safeCurrent >= safeTarget;
  const targetDateLabel = formatMonthYearLabel(goal.targetDate);

  const monthsUntilTarget = Math.max(0, calendarMonthsBetween(referenceDate, goal.targetDate));
  const requiredMonthlyForTarget = isCompleted
    ? 0
    : monthsUntilTarget > 0
    ? Math.round((remainingAmount / monthsUntilTarget) * 100) / 100
    : remainingAmount;

  // Determine effective monthly contribution pace
  const historicalPace = estimateHistoricalMonthlyPace(goal, referenceDate);
  let monthlyPace = 0;
  let paceSource: 'planned' | 'history' | 'none' = 'none';

  if (typeof goal.monthlyContribution === 'number' && goal.monthlyContribution > 0) {
    monthlyPace = Math.round(goal.monthlyContribution * 100) / 100;
    paceSource = 'planned';
  } else if (historicalPace > 0) {
    monthlyPace = historicalPace;
    paceSource = 'history';
  }

  if (isCompleted) {
    const latestContribDate =
      goal.contributions.length > 0
        ? [...goal.contributions].map((c) => c.date).sort().pop()!
        : referenceDate;
    return {
      goal,
      completionPct: 100,
      remainingAmount: 0,
      isCompleted: true,
      monthlyPace,
      paceSource,
      requiredMonthlyForTarget: 0,
      monthsUntilTarget,
      projectedMonthsRemaining: 0,
      projectedCompletionDate: latestContribDate,
      projectedCompletionLabel: 'Goal Reached',
      targetDateLabel,
      scheduleStatus: 'completed',
      monthsDeltaVsTarget: monthsUntilTarget,
      scheduleSummary: 'Target achieved',
    };
  }

  if (monthlyPace <= 0) {
    return {
      goal,
      completionPct,
      remainingAmount,
      isCompleted: false,
      monthlyPace: 0,
      paceSource: 'none',
      requiredMonthlyForTarget,
      monthsUntilTarget,
      projectedMonthsRemaining: null,
      projectedCompletionDate: null,
      projectedCompletionLabel: 'Set monthly pace',
      targetDateLabel,
      scheduleStatus: 'no_pace',
      monthsDeltaVsTarget: null,
      scheduleSummary: 'Add a monthly pace or log a deposit to project completion',
    };
  }

  const projectedMonthsRemaining = Math.max(1, Math.ceil(remainingAmount / monthlyPace));
  const projectedCompletionDate = addMonthsToIsoDate(referenceDate, projectedMonthsRemaining);
  const projectedCompletionLabel = formatMonthYearLabel(projectedCompletionDate);
  const deltaMonths = calendarMonthsBetween(projectedCompletionDate, goal.targetDate);

  let scheduleStatus: SavingsPaceStatus;
  let scheduleSummary: string;
  if (deltaMonths >= 1) {
    scheduleStatus = 'ahead';
    scheduleSummary = `${deltaMonths} ${deltaMonths === 1 ? 'month' : 'months'} ahead of target`;
  } else if (deltaMonths === 0) {
    scheduleStatus = 'on_track';
    scheduleSummary = 'On track for target date';
  } else {
    scheduleStatus = 'behind';
    const behind = Math.abs(deltaMonths);
    scheduleSummary = `${behind} ${behind === 1 ? 'month' : 'months'} behind target`;
  }

  return {
    goal,
    completionPct,
    remainingAmount,
    isCompleted: false,
    monthlyPace,
    paceSource,
    requiredMonthlyForTarget,
    monthsUntilTarget,
    projectedMonthsRemaining,
    projectedCompletionDate,
    projectedCompletionLabel,
    targetDateLabel,
    scheduleStatus,
    monthsDeltaVsTarget: deltaMonths,
    scheduleSummary,
  };
}

export function computeSavingsPortfolioSummary(
  goals: SavingsGoal[],
  referenceDate = '2026-11-23'
): { projections: SavingsGoalProjection[]; summary: SavingsPortfolioSummary } {
  const projections = goals.map((g) => projectSavingsGoal(g, referenceDate));

  const totalSaved = Math.round(goals.reduce((s, g) => s + Math.max(0, g.currentAmount), 0) * 100) / 100;
  const totalTarget = Math.round(goals.reduce((s, g) => s + Math.max(0, g.targetAmount), 0) * 100) / 100;
  const totalRemaining = Math.max(0, Math.round((totalTarget - totalSaved) * 100) / 100);
  const overallCompletionPct =
    totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 1000) / 10) : 0;

  let completedCount = 0;
  let onTrackOrAheadCount = 0;
  let behindCount = 0;
  let totalMonthlyPace = 0;

  const activeProjected: SavingsGoalProjection[] = [];

  for (const p of projections) {
    if (p.isCompleted) {
      completedCount++;
    } else {
      totalMonthlyPace += p.monthlyPace;
      if (p.scheduleStatus === 'ahead' || p.scheduleStatus === 'on_track') {
        onTrackOrAheadCount++;
      } else if (p.scheduleStatus === 'behind') {
        behindCount++;
      }
      if (p.projectedCompletionDate) {
        activeProjected.push(p);
      }
    }
  }

  activeProjected.sort((a, b) =>
    (a.projectedCompletionDate ?? '9999-12-31').localeCompare(
      b.projectedCompletionDate ?? '9999-12-31'
    )
  );

  const nextProjectedGoal =
    activeProjected.length > 0
      ? {
          name: activeProjected[0].goal.name,
          dateLabel: activeProjected[0].projectedCompletionLabel,
        }
      : null;

  return {
    projections,
    summary: {
      goalCount: goals.length,
      completedCount,
      onTrackOrAheadCount,
      behindCount,
      totalSaved,
      totalTarget,
      totalRemaining,
      overallCompletionPct,
      totalMonthlyPace: Math.round(totalMonthlyPace * 100) / 100,
      nextProjectedGoal,
    },
  };
}
