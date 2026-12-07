import { calculateAccountBalance, calculateBudgetSummary, convertCurrency } from './financeEngine';
import type {
  Account,
  Budget,
  BudgetMilestone,
  SavingsGoal,
  Transaction,
  Transfer,
} from './types';

export type MilestoneHealthStatus = 'completed' | 'on_track' | 'at_risk' | 'overdue';

export interface EvaluatedMilestone {
  milestone: BudgetMilestone;
  budgetName: string;
  budgetCurrency: string;
  linkedGoalName?: string;
  currentValue: number;
  targetValue: number;
  progressPct: number;
  daysRemaining: number;
  status: MilestoneHealthStatus;
  progressSummary: string;
}

export interface MilestoneRollupSummary {
  totalCount: number;
  completedCount: number;
  overdueCount: number;
  completionPct: number;
  nextUpcoming: EvaluatedMilestone | null;
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function diffIsoDays(fromDate: string, toDate: string): number {
  const [fy, fm, fd] = fromDate.split('-').map(Number);
  const [ty, tm, td] = toDate.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / (1000 * 60 * 60 * 24));
}

export function evaluateBudgetMilestones(params: {
  milestones: BudgetMilestone[];
  budgets: Budget[];
  transactions: Transaction[];
  accounts: Account[];
  transfers: Transfer[];
  savingsGoals: SavingsGoal[];
  referenceDate?: string;
  displayCurrency?: string;
  fxRatesToUsd?: Record<string, number>;
}): {
  items: EvaluatedMilestone[];
  summary: MilestoneRollupSummary;
} {
  const referenceDate = params.referenceDate ?? '2026-11-20';
  const budgetMap = new Map(params.budgets.map((b) => [b.id, b]));
  const goalMap = new Map(params.savingsGoals.map((g) => [g.id, g]));

  // Cache per-budget summary
  const summaryByBudget = new Map<string, ReturnType<typeof calculateBudgetSummary>>();
  for (const b of params.budgets) {
    const txs = params.transactions.filter((t) => t.budgetId === b.id);
    summaryByBudget.set(b.id, calculateBudgetSummary(txs, referenceDate));
  }

  // Total liquid balance in USD / base
  const liquidUsd = params.accounts.reduce((sum, acc) => {
    const bal = calculateAccountBalance(acc, params.transactions, params.transfers);
    return sum + convertCurrency(bal, acc.currency || 'USD', 'USD', params.fxRatesToUsd);
  }, 0);

  const items: EvaluatedMilestone[] = [...params.milestones]
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate) || a.id.localeCompare(b.id))
    .map((milestone) => {
      const budget = budgetMap.get(milestone.budgetId);
      const budgetName = budget?.name ?? 'Unassigned Period';
      const budgetCurrency = budget?.currency ?? 'USD';
      const outCurrency = params.displayCurrency ?? budgetCurrency;
      const budgetSum = summaryByBudget.get(milestone.budgetId);
      const linkedGoal = milestone.linkedGoalId
        ? goalMap.get(milestone.linkedGoalId)
        : undefined;

      const daysRemaining = diffIsoDays(referenceDate, milestone.targetDate);
      const rawTarget = Math.max(0, Number(milestone.targetAmount) || 0);
      const targetValue =
        milestone.kind === 'savings_target' && linkedGoal && rawTarget <= 0
          ? convertCurrency(linkedGoal.targetAmount, 'USD', outCurrency, params.fxRatesToUsd)
          : convertCurrency(rawTarget, budgetCurrency, outCurrency, params.fxRatesToUsd);

      let currentValue = 0;
      let progressPct = 0;
      let progressSummary = '';

      if (milestone.kind === 'savings_target') {
        if (linkedGoal) {
          currentValue = convertCurrency(
            linkedGoal.currentAmount,
            'USD',
            outCurrency,
            params.fxRatesToUsd
          );
          progressPct =
            targetValue > 0
              ? Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 1000) / 10))
              : milestone.completed
              ? 100
              : 0;
          progressSummary = `Goal "${linkedGoal.name}"`;
        } else {
          const periodSaved = Math.max(0, budgetSum?.actualNet ?? 0);
          currentValue = convertCurrency(
            periodSaved,
            budgetCurrency,
            outCurrency,
            params.fxRatesToUsd
          );
          progressPct =
            targetValue > 0
              ? Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 1000) / 10))
              : milestone.completed
              ? 100
              : 0;
          progressSummary = 'Period net surplus saved';
        }
      } else if (milestone.kind === 'net_worth_checkpoint') {
        currentValue = convertCurrency(liquidUsd, 'USD', outCurrency, params.fxRatesToUsd);
        progressPct =
          targetValue > 0
            ? Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 1000) / 10))
            : milestone.completed
            ? 100
            : 0;
        progressSummary = 'Total liquid cash reserve';
      } else if (milestone.kind === 'expense_cap') {
        const spent = budgetSum?.actualExpense ?? 0;
        currentValue = convertCurrency(spent, budgetCurrency, outCurrency, params.fxRatesToUsd);
        if (targetValue > 0) {
          progressPct = Math.min(100, Math.max(0, Math.round((currentValue / targetValue) * 1000) / 10));
          progressSummary =
            currentValue <= targetValue ? 'Within period spend cap' : 'Spend cap exceeded';
        } else {
          progressPct = milestone.completed ? 100 : 0;
          progressSummary = 'Period spend guardrail';
        }
      } else {
        // key_date
        currentValue = milestone.completed ? 1 : 0;
        progressPct = milestone.completed ? 100 : daysRemaining <= 0 ? 100 : 0;
        progressSummary =
          milestone.completed
            ? 'Checkpoint cleared'
            : daysRemaining > 0
            ? `${daysRemaining} day(s) remaining`
            : daysRemaining === 0
            ? 'Due today'
            : `${Math.abs(daysRemaining)} day(s) past date`;
      }

      let status: MilestoneHealthStatus = 'on_track';
      if (milestone.completed) {
        status = 'completed';
      } else if (milestone.kind === 'expense_cap' && targetValue > 0 && currentValue > targetValue) {
        status = 'overdue';
      } else if (daysRemaining < 0) {
        status = 'overdue';
      } else if (
        daysRemaining <= 5 &&
        milestone.kind !== 'expense_cap' &&
        targetValue > 0 &&
        progressPct < 75
      ) {
        status = 'at_risk';
      }

      return {
        milestone,
        budgetName,
        budgetCurrency,
        linkedGoalName: linkedGoal?.name,
        currentValue: round2(currentValue),
        targetValue: round2(targetValue),
        progressPct: milestone.completed ? 100 : progressPct,
        daysRemaining,
        status,
        progressSummary,
      };
    });

  const totalCount = items.length;
  const completedCount = items.filter((it) => it.status === 'completed').length;
  const overdueCount = items.filter((it) => it.status === 'overdue').length;
  const completionPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 1000) / 10 : 0;
  const nextUpcoming =
    items.find((it) => it.status !== 'completed' && it.daysRemaining >= 0) ??
    items.find((it) => it.status !== 'completed') ??
    null;

  return {
    items,
    summary: {
      totalCount,
      completedCount,
      overdueCount,
      completionPct,
      nextUpcoming,
    },
  };
}

export function createSeedMilestones(): BudgetMilestone[] {
  return [
    {
      id: 'ms_sep_tax',
      budgetId: 'budget_2026_09',
      title: 'Q3 Tax & Operating Reserve Checkpoint',
      targetDate: '2026-09-25',
      kind: 'savings_target',
      targetAmount: 5000,
      completed: true,
      completedAt: '2026-09-24',
      notes: 'Set aside Q3 estimated corporate & self-employment tax reserve.',
    },
    {
      id: 'ms_oct_buffer',
      budgetId: 'budget_2026_10',
      title: 'October Expense Ceiling Check',
      targetDate: '2026-10-31',
      kind: 'expense_cap',
      targetAmount: 4500,
      completed: true,
      completedAt: '2026-10-31',
      notes: 'Keep monthly actual operating spend under $4,500.',
    },
    {
      id: 'ms_nov_emergency',
      budgetId: 'budget_2026_11',
      title: 'Emergency Runway Target ($22k)',
      targetDate: '2026-11-28',
      kind: 'savings_target',
      targetAmount: 22000,
      linkedGoalId: 'sg_1',
      completed: false,
      notes: 'Linked to Emergency Reserve goal prior to December close.',
    },
    {
      id: 'ms_nov_audit',
      budgetId: 'budget_2026_11',
      title: 'Pre-Year-End Ledger Reconciliation Cut-Off',
      targetDate: '2026-11-29',
      kind: 'key_date',
      completed: false,
      notes: 'Confirm all November statements and export audit CSV for accountant.',
    },
  ];
}
