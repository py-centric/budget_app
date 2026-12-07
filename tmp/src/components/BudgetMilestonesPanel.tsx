import React, { useMemo, useState } from 'react';
import { CheckCircle2, Circle, Edit3, Flag, Plus, Trash2 } from 'lucide-react';
import type { BudgetMilestone } from '../domain/types';
import { formatMoney, resolveDisplayCurrency } from '../domain/financeEngine';
import { evaluateBudgetMilestones } from '../domain/milestones';
import { useBudgetStore } from '../store/useBudgetStore';
import { Modal } from './Modal';

const KIND_LABELS: Record<BudgetMilestone['kind'], string> = {
  savings_target: 'Savings Goal',
  expense_cap: 'Expense Ceiling',
  net_worth_checkpoint: 'Cash Reserve Checkpoint',
  key_date: 'Target Date',
};

export function BudgetMilestonesPanel() {
  const {
    db,
    settings,
    milestones,
    addMilestone,
    updateMilestone,
    toggleMilestoneCompleted,
    deleteMilestone,
  } = useBudgetStore();

  const activeBudget = db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];
  const displayCurrency = resolveDisplayCurrency(settings, activeBudget);

  const [scope, setScope] = useState<'active' | 'all'>('active');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BudgetMilestone | null>(null);

  const [title, setTitle] = useState('');
  const [budgetId, setBudgetId] = useState(activeBudget?.id ?? '');
  const [targetDate, setTargetDate] = useState('2026-11-28');
  const [kind, setKind] = useState<BudgetMilestone['kind']>('savings_target');
  const [targetAmount, setTargetAmount] = useState('5000');
  const [linkedGoalId, setLinkedGoalId] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const scopedMilestones = useMemo(
    () =>
      scope === 'active' && activeBudget
        ? milestones.filter((m) => m.budgetId === activeBudget.id)
        : milestones,
    [milestones, scope, activeBudget]
  );

  const evaluated = useMemo(
    () =>
      evaluateBudgetMilestones({
        milestones: scopedMilestones,
        budgets: db.budgets,
        transactions: db.transactions,
        accounts: db.accounts,
        transfers: db.transfers,
        savingsGoals: db.savingsGoals,
        referenceDate: new Date().toISOString().slice(0, 10),
        displayCurrency,
        fxRatesToUsd: settings.fxRatesToUsd,
      }),
    [scopedMilestones, db, displayCurrency, settings.fxRatesToUsd]
  );

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setBudgetId(activeBudget?.id ?? db.budgets[0]?.id ?? '');
    setTargetDate(
      activeBudget
        ? `${activeBudget.year}-${String(activeBudget.month).padStart(2, '0')}-28`
        : '2026-11-28'
    );
    setKind('savings_target');
    setTargetAmount('5000');
    setLinkedGoalId('');
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (ms: BudgetMilestone) => {
    setEditing(ms);
    setTitle(ms.title);
    setBudgetId(ms.budgetId);
    setTargetDate(ms.targetDate);
    setKind(ms.kind);
    setTargetAmount(ms.targetAmount !== undefined ? String(ms.targetAmount) : '');
    setLinkedGoalId(ms.linkedGoalId ?? '');
    setNotes(ms.notes ?? '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Enter a milestone title.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      setFormError('Choose a valid target date.');
      return;
    }
    const amt =
      kind === 'key_date' ? undefined : Math.max(0, Math.round((Number(targetAmount) || 0) * 100) / 100);

    if (kind !== 'key_date' && (!amt || amt <= 0) && !linkedGoalId) {
      setFormError('Provide a positive target amount or link a savings goal.');
      return;
    }

    if (editing) {
      updateMilestone({
        ...editing,
        budgetId: budgetId || activeBudget.id,
        title: title.trim(),
        targetDate,
        kind,
        targetAmount: amt,
        linkedGoalId: kind === 'savings_target' && linkedGoalId ? linkedGoalId : undefined,
        notes: notes.trim() || undefined,
      });
    } else {
      addMilestone({
        budgetId: budgetId || activeBudget.id,
        title: title.trim(),
        targetDate,
        kind,
        targetAmount: amt,
        linkedGoalId: kind === 'savings_target' && linkedGoalId ? linkedGoalId : undefined,
        completed: false,
        notes: notes.trim() || undefined,
      });
    }
    setModalOpen(false);
  };

  return (
    <section
      aria-label="Multi-period budget milestones"
      className="m3-card p-6 sm:p-7 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-[var(--md-primary)]" />
            <h2 className="font-display text-lg font-bold">Period Milestones & Checkpoints</h2>
          </div>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
            Mark key dates, savings targets, and expense guardrails within each budget period
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="m3-segmented inline-flex" role="group" aria-label="Milestone period scope">
            <button
              type="button"
              onClick={() => setScope('active')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                scope === 'active'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              {activeBudget?.name ?? 'Active Period'}
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                scope === 'all'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              All Periods ({milestones.length})
            </button>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Milestone
          </button>
        </div>
      </div>

      {/* Rollup Progress Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="text-xs font-mono tabular-nums text-[var(--md-on-surface-variant)]">
          <strong className="text-[var(--md-on-surface)]">
            {evaluated.summary.completedCount} / {evaluated.summary.totalCount}
          </strong>{' '}
          completed ({evaluated.summary.completionPct}%)
          {evaluated.summary.nextUpcoming
            ? ` · Next: ${evaluated.summary.nextUpcoming.milestone.title} (${evaluated.summary.nextUpcoming.milestone.targetDate})`
            : ''}
        </div>
        <div className="w-full sm:w-52 h-2 bg-[var(--md-surface-container)] rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-600 rounded-full"
            style={{ width: `${Math.min(100, evaluated.summary.completionPct)}%` }}
          />
        </div>
      </div>

      {evaluated.items.length === 0 ? (
        <div className="rounded-[20px] border border-[var(--md-outline-variant)] p-8 text-center space-y-3">
          <p className="text-sm text-[var(--md-on-surface-variant)]">
            No milestones defined for this budget period yet.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="m3-btn-tonal px-4 py-2 text-xs font-semibold whitespace-nowrap"
          >
            Create Period Milestone
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {evaluated.items.map((item) => {
            const { milestone } = item;
            const statusText =
              item.status === 'completed'
                ? 'Completed'
                : item.status === 'overdue'
                ? 'Needs Attention'
                : item.status === 'at_risk'
                ? 'Due Soon'
                : 'On Track';
            const statusColor =
              item.status === 'completed'
                ? 'text-emerald-700 dark:text-emerald-400'
                : item.status === 'overdue'
                ? 'text-rose-700 dark:text-rose-400'
                : item.status === 'at_risk'
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-[var(--md-primary)]';

            return (
              <div
                key={milestone.id}
                className="rounded-[20px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleMilestoneCompleted(milestone.id)}
                      aria-label={
                        milestone.completed
                          ? `Mark ${milestone.title} incomplete`
                          : `Mark ${milestone.title} completed`
                      }
                      className="mt-0.5 text-[var(--md-primary)] hover:opacity-80 shrink-0"
                    >
                      {milestone.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Circle className="w-4 h-4 text-[var(--md-on-surface-variant)]" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <h3
                        className={`text-sm font-bold truncate ${
                          milestone.completed ? 'line-through opacity-75' : ''
                        }`}
                      >
                        {milestone.title}
                      </h3>
                      <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                        {item.budgetName} · {KIND_LABELS[milestone.kind]} ·{' '}
                        <span className="font-mono tabular-nums">{milestone.targetDate}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(milestone)}
                      aria-label={`Edit milestone ${milestone.title}`}
                      className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMilestone(milestone.id)}
                      aria-label={`Delete milestone ${milestone.title}`}
                      className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-700 dark:hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className={`font-semibold ${statusColor}`}>
                      {statusText} · {item.progressSummary}
                    </span>
                    {milestone.kind !== 'key_date' && item.targetValue > 0 && (
                      <span className="font-mono tabular-nums text-[var(--md-on-surface-variant)] whitespace-nowrap">
                        {formatMoney(item.currentValue, displayCurrency)} /{' '}
                        {formatMoney(item.targetValue, displayCurrency)} ({item.progressPct}%)
                      </span>
                    )}
                  </div>
                  <div className="h-1.5 bg-[var(--md-surface-container)] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        item.status === 'completed'
                          ? 'bg-emerald-600'
                          : item.status === 'overdue'
                          ? 'bg-rose-600'
                          : 'bg-[var(--md-primary)]'
                      }`}
                      style={{ width: `${Math.min(100, item.progressPct)}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Period Milestone' : 'New Period Milestone'}
        subtitle="Track a target date, savings goal, or spending guardrail within a budget period"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="ms-title" className="block text-xs font-medium mb-1">
              Milestone Title
            </label>
            <input
              id="ms-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Q4 Tax Reserve Checkpoint"
              className="m3-input w-full px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ms-budget" className="block text-xs font-medium mb-1">
                Budget Period
              </label>
              <select
                id="ms-budget"
                value={budgetId}
                onChange={(e) => setBudgetId(e.target.value)}
                className="m3-input w-full px-3 py-2 text-sm"
              >
                {[...db.budgets]
                  .sort((a, b) => b.year - a.year || b.month - a.month)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="ms-date" className="block text-xs font-medium mb-1">
                Target Date
              </label>
              <input
                id="ms-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="m3-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ms-kind" className="block text-xs font-medium mb-1">
                Milestone Type
              </label>
              <select
                id="ms-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as BudgetMilestone['kind'])}
                className="m3-input w-full px-3 py-2 text-sm"
              >
                <option value="savings_target">Savings Goal Target</option>
                <option value="expense_cap">Period Expense Cap</option>
                <option value="net_worth_checkpoint">Liquid Cash Checkpoint</option>
                <option value="key_date">Key Date / Deadline</option>
              </select>
            </div>
            {kind !== 'key_date' && (
              <div>
                <label htmlFor="ms-amount" className="block text-xs font-medium mb-1">
                  Target Amount ({activeBudget?.currency ?? 'USD'})
                </label>
                <input
                  id="ms-amount"
                  type="number"
                  step="0.01"
                  min="0"
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  className="m3-input w-full px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            )}
          </div>

          {kind === 'savings_target' && db.savingsGoals.length > 0 && (
            <div>
              <label htmlFor="ms-goal" className="block text-xs font-medium mb-1">
                Linked Savings Goal (Optional)
              </label>
              <select
                id="ms-goal"
                value={linkedGoalId}
                onChange={(e) => setLinkedGoalId(e.target.value)}
                className="m3-input w-full px-3 py-2 text-sm"
              >
                <option value="">Period Net Surplus (Unlinked)</option>
                {db.savingsGoals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({formatMoney(g.currentAmount, 'USD')} / {formatMoney(g.targetAmount, 'USD')})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="ms-notes" className="block text-xs font-medium mb-1">
              Notes (Optional)
            </label>
            <input
              id="ms-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Context or deliverable note"
              className="m3-input w-full px-3.5 py-2 text-xs"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--md-outline-variant)]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="m3-btn-outlined px-4 py-2 text-xs font-medium whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="m3-btn-filled px-5 py-2 text-xs font-semibold whitespace-nowrap"
            >
              {editing ? 'Save Milestone' : 'Add Milestone'}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
