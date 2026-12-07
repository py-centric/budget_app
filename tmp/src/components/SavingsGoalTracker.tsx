import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  PiggyBank,
  Plus,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { SavingsGoal, SavingsGoalCategory } from '../domain/types';
import { formatConvertedMoney, formatMoney } from '../domain/financeEngine';
import {
  computeSavingsPortfolioSummary,
  getSavingsGoalCategoryLabel,
  projectSavingsGoal,
} from '../domain/savingsGoals';
import { useBudgetStore } from '../store/useBudgetStore';
import { Modal } from './Modal';

interface SavingsGoalTrackerProps {
  currency?: string;
  baseCurrency?: string;
  referenceDate?: string;
}

const GOAL_PRESETS: {
  label: string;
  name: string;
  category: SavingsGoalCategory;
  target: string;
  monthly: string;
}[] = [
  {
    label: 'Emergency Fund',
    name: 'Emergency Reserve Fund',
    category: 'emergency',
    target: '15000',
    monthly: '600',
  },
  {
    label: 'Vacation',
    name: 'Summer Vacation Fund',
    category: 'vacation',
    target: '5000',
    monthly: '400',
  },
  {
    label: 'Home Down Payment',
    name: 'Home Down Payment',
    category: 'home',
    target: '40000',
    monthly: '1500',
  },
  {
    label: 'Education',
    name: 'Executive Course & Tuition',
    category: 'education',
    target: '8000',
    monthly: '500',
  },
];

const CATEGORY_OPTIONS: { value: SavingsGoalCategory; label: string }[] = [
  { value: 'emergency', label: 'Emergency Fund' },
  { value: 'vacation', label: 'Vacation & Travel' },
  { value: 'home', label: 'Home & Property' },
  { value: 'education', label: 'Education' },
  { value: 'equipment', label: 'Equipment & Gear' },
  { value: 'retirement', label: 'Retirement' },
  { value: 'custom', label: 'Custom Goal' },
];

export function SavingsGoalTracker({
  currency,
  baseCurrency,
  referenceDate = '2026-11-23',
}: SavingsGoalTrackerProps) {
  const {
    savingsGoals,
    settings,
    addSavingsGoal,
    updateSavingsGoal,
    deleteSavingsGoal,
    logSavingsContribution,
    deleteSavingsContribution,
  } = useBudgetStore();

  const sourceCurrency = baseCurrency ?? settings.currency;
  const displayCurrency = currency ?? settings.currency;
  const fmtVal = (amt: number) =>
    formatConvertedMoney(amt, sourceCurrency, settings, displayCurrency);

  const goals = savingsGoals;

  // Goal create/edit modal state
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [goalName, setGoalName] = useState('');
  const [goalCategory, setGoalCategory] = useState<SavingsGoalCategory>('emergency');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('0');
  const [goalMonthly, setGoalMonthly] = useState('400');
  const [goalDate, setGoalDate] = useState('2027-06-30');
  const [goalError, setGoalError] = useState<string | null>(null);

  // Contribution modal state
  const [contribGoal, setContribGoal] = useState<SavingsGoal | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribDate, setContribDate] = useState(referenceDate);
  const [contribNote, setContribNote] = useState('');
  const [contribError, setContribError] = useState<string | null>(null);

  // Expanded contribution history by goal id
  const [expandedGoalIds, setExpandedGoalIds] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const { projections, summary } = useMemo(
    () => computeSavingsPortfolioSummary(goals, referenceDate),
    [goals, referenceDate]
  );

  // Live projection preview inside Create/Edit modal
  const draftProjection = useMemo(() => {
    const target = parseFloat(goalTarget);
    const current = parseFloat(goalCurrent) || 0;
    const monthly = parseFloat(goalMonthly) || 0;
    if (!Number.isFinite(target) || target <= 0) return null;
    return projectSavingsGoal(
      {
        id: editingGoal?.id ?? 'draft',
        name: goalName.trim() || 'Draft Goal',
        category: goalCategory,
        targetAmount: target,
        currentAmount: Math.max(0, current),
        targetDate: goalDate || '2027-06-30',
        monthlyContribution: monthly > 0 ? monthly : undefined,
        contributions: editingGoal?.contributions ?? [],
      },
      referenceDate
    );
  }, [editingGoal, goalName, goalCategory, goalTarget, goalCurrent, goalMonthly, goalDate, referenceDate]);

  const openNewGoal = () => {
    setEditingGoal(null);
    setGoalName('');
    setGoalCategory('emergency');
    setGoalTarget('');
    setGoalCurrent('0');
    setGoalMonthly('400');
    setGoalDate('2027-06-30');
    setGoalError(null);
    setGoalModalOpen(true);
  };

  const openEditGoal = (goal: SavingsGoal) => {
    setEditingGoal(goal);
    setGoalName(goal.name);
    setGoalCategory(goal.category ?? 'custom');
    setGoalTarget(String(goal.targetAmount));
    setGoalCurrent(String(goal.currentAmount));
    setGoalMonthly(goal.monthlyContribution ? String(goal.monthlyContribution) : '');
    setGoalDate(goal.targetDate);
    setGoalError(null);
    setGoalModalOpen(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(goalTarget);
    const current = parseFloat(goalCurrent) || 0;
    const monthly = goalMonthly.trim() ? parseFloat(goalMonthly) : undefined;

    if (!goalName.trim()) {
      setGoalError('Goal name is required.');
      return;
    }
    if (!Number.isFinite(target) || target <= 0) {
      setGoalError('Target amount must be greater than zero.');
      return;
    }
    if (current < 0) {
      setGoalError('Current saved amount cannot be negative.');
      return;
    }
    if (monthly !== undefined && (!Number.isFinite(monthly) || monthly < 0)) {
      setGoalError('Monthly contribution pace must be zero or greater.');
      return;
    }

    const cleanMonthly =
      monthly !== undefined && monthly > 0 ? Math.round(monthly * 100) / 100 : undefined;

    if (editingGoal) {
      updateSavingsGoal({
        ...editingGoal,
        name: goalName.trim(),
        category: goalCategory,
        targetAmount: Math.round(target * 100) / 100,
        currentAmount: Math.round(current * 100) / 100,
        monthlyContribution: cleanMonthly,
        targetDate: goalDate,
      });
      setFeedback(`Updated savings goal "${goalName.trim()}".`);
    } else {
      addSavingsGoal({
        name: goalName.trim(),
        category: goalCategory,
        targetAmount: Math.round(target * 100) / 100,
        currentAmount: Math.round(current * 100) / 100,
        monthlyContribution: cleanMonthly,
        targetDate: goalDate,
      });
      setFeedback(`Created savings goal "${goalName.trim()}".`);
    }
    setGoalModalOpen(false);
  };

  const openContribModal = (goal: SavingsGoal) => {
    setContribGoal(goal);
    setContribAmount(goal.monthlyContribution ? String(goal.monthlyContribution) : '');
    setContribDate(referenceDate);
    setContribNote('');
    setContribError(null);
  };

  const handleLogContribution = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribGoal) return;
    const amt = parseFloat(contribAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setContribError('Enter a positive contribution amount.');
      return;
    }
    const id = logSavingsContribution(contribGoal.id, {
      amount: amt,
      date: contribDate,
      note: contribNote.trim() || undefined,
    });
    if (id) {
      setExpandedGoalIds((prev) => ({ ...prev, [contribGoal.id]: true }));
      setFeedback(
        `Logged ${formatMoney(amt, sourceCurrency)} contribution toward "${contribGoal.name}".`
      );
    }
    setContribGoal(null);
  };

  const handleQuickDeposit = (goal: SavingsGoal, amount: number) => {
    const id = logSavingsContribution(goal.id, {
      amount,
      date: referenceDate,
      note: 'Quick deposit',
    });
    if (id) {
      setFeedback(`Added quick deposit of ${fmtVal(amount)} to "${goal.name}".`);
    }
  };

  const toggleHistory = (goalId: string) => {
    setExpandedGoalIds((prev) => ({ ...prev, [goalId]: !prev[goalId] }));
  };

  return (
    <section
      aria-label="Savings Goal Tracker"
      data-testid="savings-goals-tracker"
      className="m3-card p-6 sm:p-7 flex flex-col h-full space-y-5"
    >
      {/* Header & Aggregate Progress */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
              <h2 className="font-display text-lg font-bold tracking-tight">
                Savings Goals Tracker
              </h2>
            </div>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-1 font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                {summary.goalCount} {summary.goalCount === 1 ? 'goal' : 'goals'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Saved{' '}
                <strong className="text-[var(--md-on-surface)]">
                  {fmtVal(summary.totalSaved)}
                </strong>{' '}
                of {fmtVal(summary.totalTarget)} ({summary.overallCompletionPct.toFixed(1)}%)
              </span>
              {summary.totalMonthlyPace > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{fmtVal(summary.totalMonthlyPace)}/mo combined pace</span>
                </>
              )}
              {summary.nextProjectedGoal && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Next milestone: {summary.nextProjectedGoal.name} (
                    {summary.nextProjectedGoal.dateLabel})
                  </span>
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={openNewGoal}
            className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 self-start md:self-auto whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New Goal
          </button>
        </div>

        {goals.length > 0 && (
          <div className="space-y-1">
            <div
              role="progressbar"
              aria-label="Overall savings goals progress"
              aria-valuenow={Math.round(summary.overallCompletionPct)}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 w-full rounded-full bg-[var(--md-surface-container-high)] overflow-hidden"
            >
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${summary.overallCompletionPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {feedback && (
        <p
          role="status"
          className="rounded-[16px] border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/35 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {feedback}
        </p>
      )}

      {/* Goals Grid */}
      {projections.length === 0 ? (
        <div className="rounded-[20px] bg-[var(--md-surface-container-low)] p-8 text-center space-y-3">
          <p className="text-sm text-[var(--md-on-surface-variant)]">
            No savings goals defined yet. Set a target like Emergency Fund or Vacation to track
            progress and projected completion dates.
          </p>
          <button
            type="button"
            onClick={openNewGoal}
            className="m3-btn-tonal px-4 py-2 text-xs font-semibold"
          >
            Create First Goal
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {projections.map((proj) => {
            const { goal } = proj;
            const isExpanded = Boolean(expandedGoalIds[goal.id]);

            const statusTextClass =
              proj.scheduleStatus === 'completed' || proj.scheduleStatus === 'ahead'
                ? 'text-emerald-700 dark:text-emerald-400'
                : proj.scheduleStatus === 'on_track'
                ? 'text-[var(--md-primary)]'
                : proj.scheduleStatus === 'behind'
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-[var(--md-on-surface-variant)]';

            const statusLabel =
              proj.scheduleStatus === 'completed'
                ? 'Completed'
                : proj.scheduleStatus === 'ahead'
                ? 'Ahead'
                : proj.scheduleStatus === 'on_track'
                ? 'On Track'
                : proj.scheduleStatus === 'behind'
                ? 'Behind'
                : 'Pace Needed';

            return (
              <article
                key={goal.id}
                data-testid={`savings-goal-${goal.id}`}
                className="rounded-[20px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  {/* Top row: quiet category kicker + goal title + actions */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[var(--md-on-surface-variant)] truncate">
                        {getSavingsGoalCategoryLabel(goal.category)} · Target {proj.targetDateLabel}
                      </p>
                      <h3 className="font-display text-base font-bold truncate mt-0.5">
                        {goal.name}
                      </h3>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditGoal(goal)}
                        aria-label={`Edit goal ${goal.name}`}
                        className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSavingsGoal(goal.id)}
                        aria-label={`Delete goal ${goal.name}`}
                        className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-700 dark:hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Numeric amounts & completion percentage */}
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                      <div className="min-w-0">
                        <span className="text-lg font-extrabold">
                          {fmtVal(goal.currentAmount)}
                        </span>
                        <span className="text-xs text-[var(--md-on-surface-variant)] ml-1.5">
                          / {fmtVal(goal.targetAmount)}
                        </span>
                      </div>
                      <span
                        data-testid={`savings-goal-pct-${goal.id}`}
                        className={`text-sm font-extrabold ${
                          proj.isCompleted
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[var(--md-primary)]'
                        }`}
                      >
                        {proj.completionPct.toFixed(1)}%
                      </span>
                    </div>

                    {/* Visual Progress Bar Indicator with subtle quarter markers */}
                    <div
                      role="progressbar"
                      aria-label={`${goal.name} savings progress`}
                      aria-valuenow={Math.round(proj.completionPct)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="relative h-2.5 w-full rounded-full bg-[var(--md-surface-container-high)] overflow-hidden"
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          proj.isCompleted
                            ? 'bg-emerald-600'
                            : proj.scheduleStatus === 'behind'
                            ? 'bg-amber-600'
                            : 'bg-[var(--md-primary)]'
                        }`}
                        style={{ width: `${proj.completionPct}%` }}
                      />
                    </div>

                    <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                      {proj.isCompleted
                        ? 'Target funded in full'
                        : `${fmtVal(proj.remainingAmount)} left to target`}
                    </p>
                  </div>

                  {/* Projected Completion Date & Monthly Pace */}
                  <div className="pt-3 border-t border-[var(--md-outline-variant)] grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-[11px] text-[var(--md-on-surface-variant)] inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 shrink-0" />
                        Projected Completion
                      </p>
                      <p
                        data-testid={`savings-goal-projected-${goal.id}`}
                        className="font-mono tabular-nums font-bold text-[var(--md-on-surface)] mt-0.5"
                      >
                        {proj.projectedCompletionLabel}
                      </p>
                      <p className={`text-[11px] font-semibold mt-0.5 ${statusTextClass}`}>
                        {proj.scheduleStatus === 'completed'
                          ? statusLabel
                          : proj.scheduleStatus === 'no_pace'
                          ? statusLabel
                          : proj.scheduleSummary}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[var(--md-on-surface-variant)] inline-flex items-center gap-1">
                        <TrendingUp className="w-3 h-3 shrink-0" />
                        Monthly Pace
                      </p>
                      <p className="font-mono tabular-nums font-bold text-[var(--md-on-surface)] mt-0.5">
                        {proj.monthlyPace > 0 ? `${fmtVal(proj.monthlyPace)}/mo` : ' -- '}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)] mt-0.5">
                        {proj.isCompleted
                          ? 'Complete'
                          : `Need ${fmtVal(proj.requiredMonthlyForTarget)}/mo`}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Actions & Contribution Log */}
                <div className="space-y-3 pt-3 border-t border-[var(--md-outline-variant)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openContribModal(goal)}
                        aria-label={`Log contribution to ${goal.name}`}
                        className="m3-btn-tonal px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <PiggyBank className="w-3.5 h-3.5" />
                        Log Deposit
                      </button>
                      {!proj.isCompleted && (
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickDeposit(
                              goal,
                              proj.monthlyPace > 0 ? Math.min(250, proj.monthlyPace) : 250
                            )
                          }
                          aria-label={`Quick deposit to ${goal.name}`}
                          className="m3-btn-outlined px-2.5 py-1.5 text-xs font-mono font-semibold whitespace-nowrap"
                        >
                          +{fmtVal(proj.monthlyPace > 0 ? Math.min(250, proj.monthlyPace) : 250)}
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleHistory(goal.id)}
                      aria-expanded={isExpanded}
                      className="text-xs font-semibold text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <span>
                        {goal.contributions.length}{' '}
                        {goal.contributions.length === 1 ? 'deposit' : 'deposits'}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="pt-2.5 border-t border-[var(--md-outline-variant)] space-y-2">
                      {goal.contributions.length === 0 ? (
                        <p className="text-xs text-[var(--md-on-surface-variant)]">
                          No individual contributions logged yet.
                        </p>
                      ) : (
                        <ul className="divide-y divide-[var(--md-outline-variant)]">
                          {goal.contributions.map((c) => (
                            <li
                              key={c.id}
                              className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0 truncate">
                                <span className="font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                                  {c.date}
                                </span>
                                {c.note && (
                                  <span className="ml-1.5 text-[var(--md-on-surface)]">
                                    · {c.note}
                                  </span>
                                )}
                              </div>
                              <div className="inline-flex items-center gap-1.5 shrink-0">
                                <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                                  +{fmtVal(c.amount)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => deleteSavingsContribution(goal.id, c.id)}
                                  aria-label={`Remove ${fmtVal(c.amount)} contribution from ${goal.name}`}
                                  className="p-1 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-700 dark:hover:text-rose-400"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Savings Goal Modal */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title={editingGoal ? 'Edit Savings Goal' : 'New Savings Goal'}
        subtitle="Set a savings target, monthly pace, and deadline to project completion automatically"
        maxWidth="md"
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          {!editingGoal && (
            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold text-[var(--md-on-surface-variant)]">
                Quick Templates
              </span>
              <div className="flex flex-wrap gap-1.5">
                {GOAL_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setGoalName(preset.name);
                      setGoalCategory(preset.category);
                      setGoalTarget(preset.target);
                      setGoalMonthly(preset.monthly);
                    }}
                    className="m3-btn-outlined px-2.5 py-1 text-xs font-semibold whitespace-nowrap"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sg-name" className="block text-xs font-medium mb-1">
                Goal Name
              </label>
              <input
                id="sg-name"
                type="text"
                value={goalName}
                onChange={(e) => setGoalName(e.target.value)}
                placeholder="e.g. Summer Vacation Fund"
                className="m3-input w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="sg-category" className="block text-xs font-medium mb-1">
                Goal Type
              </label>
              <select
                id="sg-category"
                value={goalCategory}
                onChange={(e) => setGoalCategory(e.target.value as SavingsGoalCategory)}
                className="m3-input w-full px-3.5 py-2 text-sm"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sg-target" className="block text-xs font-medium mb-1">
                Target Amount ({sourceCurrency})
              </label>
              <input
                id="sg-target"
                type="number"
                step="0.01"
                min="1"
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                placeholder="10000"
                className="m3-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="sg-current" className="block text-xs font-medium mb-1">
                Saved So Far ({sourceCurrency})
              </label>
              <input
                id="sg-current"
                type="number"
                step="0.01"
                min="0"
                value={goalCurrent}
                onChange={(e) => setGoalCurrent(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sg-monthly" className="block text-xs font-medium mb-1">
                Planned Monthly Deposit ({sourceCurrency})
              </label>
              <input
                id="sg-monthly"
                type="number"
                step="0.01"
                min="0"
                value={goalMonthly}
                onChange={(e) => setGoalMonthly(e.target.value)}
                placeholder="450"
                className="m3-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="sg-date" className="block text-xs font-medium mb-1">
                Target Date
              </label>
              <input
                id="sg-date"
                type="date"
                value={goalDate}
                onChange={(e) => setGoalDate(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          {/* Live Projected Completion Preview */}
          {draftProjection && (
            <div className="rounded-[16px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)] p-3.5 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--md-on-surface-variant)] inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[var(--md-primary)]" />
                  Live Completion Projection
                </span>
                <span className="font-mono tabular-nums font-bold text-[var(--md-primary)]">
                  {draftProjection.completionPct.toFixed(1)}% funded
                </span>
              </div>
              <p className="font-mono tabular-nums text-[var(--md-on-surface)]">
                Projected completion: <strong>{draftProjection.projectedCompletionLabel}</strong> ·{' '}
                {draftProjection.scheduleSummary}
              </p>
            </div>
          )}

          {goalError && (
            <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              {goalError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setGoalModalOpen(false)}
              className="m3-btn-outlined px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button type="submit" className="m3-btn-filled px-5 py-2 text-xs font-semibold">
              {editingGoal ? 'Save Goal' : 'Create Goal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Log Contribution Modal */}
      <Modal
        open={contribGoal !== null}
        onClose={() => setContribGoal(null)}
        title={contribGoal ? `Log Contribution -- ${contribGoal.name}` : 'Log Contribution'}
        subtitle="Adds a deposit to this goal and immediately updates its completion percentage and projected completion date"
        maxWidth="md"
      >
        <form onSubmit={handleLogContribution} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sc-amount" className="block text-xs font-medium mb-1">
                Contribution Amount ({sourceCurrency})
              </label>
              <input
                id="sc-amount"
                type="number"
                step="0.01"
                min="0.01"
                value={contribAmount}
                onChange={(e) => setContribAmount(e.target.value)}
                placeholder="500.00"
                className="m3-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="sc-date" className="block text-xs font-medium mb-1">
                Contribution Date
              </label>
              <input
                id="sc-date"
                type="date"
                value={contribDate}
                onChange={(e) => setContribDate(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sc-note" className="block text-xs font-medium mb-1">
              Note (optional)
            </label>
            <input
              id="sc-note"
              type="text"
              value={contribNote}
              onChange={(e) => setContribNote(e.target.value)}
              placeholder="e.g. Monthly payroll sweep"
              className="m3-input w-full px-3.5 py-2 text-sm"
            />
          </div>

          {contribError && (
            <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              {contribError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setContribGoal(null)}
              className="m3-btn-outlined px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button type="submit" className="m3-btn-filled px-5 py-2 text-xs font-semibold">
              Add Contribution
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
