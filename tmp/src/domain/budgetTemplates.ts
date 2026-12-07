import type {
  Budget,
  BudgetDatabase,
  BudgetMilestone,
  BudgetTemplate,
  BudgetTemplateAllocation,
  BudgetTemplateCategory,
  BudgetTemplateMilestoneBlueprint,
  BudgetTemplatePeriodBlueprint,
  CategoryLimit,
} from './types';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function createSeedMultiPeriodTemplates(): BudgetTemplate[] {
  return [
    {
      id: 'bt_standard',
      name: 'Standard Combined Quarter',
      description:
        '3-month balanced household and solo consultancy cycle with category guardrails and quarterly savings checkpoints.',
      category: 'combined',
      currency: 'USD',
      plannedIncome: 10000,
      periodCount: 3,
      createdAt: '2026-10-01T09:00:00Z',
      isCustom: false,
      allocations: [
        { categoryId: 'cat_housing', plannedAmount: 2350, alertThresholdPct: 95 },
        { categoryId: 'cat_groceries', plannedAmount: 900, alertThresholdPct: 80 },
        { categoryId: 'cat_utilities', plannedAmount: 240, alertThresholdPct: 85 },
        { categoryId: 'cat_software', plannedAmount: 420, alertThresholdPct: 80 },
        { categoryId: 'cat_transport', plannedAmount: 300, alertThresholdPct: 80 },
        { categoryId: 'cat_office', plannedAmount: 500, alertThresholdPct: 85 },
      ],
      periods: [
        {
          periodIndex: 1,
          label: 'Month 1 -- Baseline Cycle',
          plannedIncome: 9800,
          plannedExpense: 5900,
          allocations: [
            { categoryId: 'cat_housing', plannedAmount: 2350, alertThresholdPct: 95 },
            { categoryId: 'cat_groceries', plannedAmount: 900, alertThresholdPct: 80 },
            { categoryId: 'cat_software', plannedAmount: 420, alertThresholdPct: 80 },
            { categoryId: 'cat_office', plannedAmount: 500, alertThresholdPct: 85 },
          ],
          milestones: [
            {
              title: 'Monthly Emergency Reserve Sweep',
              dayOfMonth: 15,
              kind: 'savings_target',
              targetAmount: 1500,
              notes: 'Automated mid-month liquidity transfer',
            },
          ],
        },
        {
          periodIndex: 2,
          label: 'Month 2 -- Operating Midpoint',
          plannedIncome: 10000,
          plannedExpense: 6050,
          allocations: [
            { categoryId: 'cat_housing', plannedAmount: 2350, alertThresholdPct: 95 },
            { categoryId: 'cat_groceries', plannedAmount: 900, alertThresholdPct: 80 },
            { categoryId: 'cat_software', plannedAmount: 450, alertThresholdPct: 80 },
            { categoryId: 'cat_office', plannedAmount: 550, alertThresholdPct: 85 },
          ],
          milestones: [
            {
              title: 'Mid-Quarter Expense Cap Check',
              dayOfMonth: 20,
              kind: 'expense_cap',
              targetAmount: 6050,
              notes: 'Audit discretionary spend before quarter close',
            },
          ],
        },
        {
          periodIndex: 3,
          label: 'Month 3 -- Quarter Close & Tax Provision',
          plannedIncome: 10400,
          plannedExpense: 6200,
          allocations: [
            { categoryId: 'cat_housing', plannedAmount: 2350, alertThresholdPct: 95 },
            { categoryId: 'cat_groceries', plannedAmount: 950, alertThresholdPct: 80 },
            { categoryId: 'cat_software', plannedAmount: 450, alertThresholdPct: 80 },
            { categoryId: 'cat_office', plannedAmount: 600, alertThresholdPct: 85 },
          ],
          milestones: [
            {
              title: 'Quarterly Tax Provision Close',
              dayOfMonth: 25,
              kind: 'key_date',
              notes: 'Reconcile ledger & transfer quarterly estimated tax',
            },
          ],
        },
      ],
    },
    {
      id: 'bt_lean',
      name: 'Lean Savings Sprint',
      description:
        'High-velocity 2-month austerity structure with tighter discretionary ceilings to accelerate runway reserves.',
      category: 'savings',
      currency: 'USD',
      plannedIncome: 9500,
      periodCount: 2,
      createdAt: '2026-10-12T11:30:00Z',
      isCustom: false,
      allocations: [
        { categoryId: 'cat_housing', plannedAmount: 2350, alertThresholdPct: 95 },
        { categoryId: 'cat_groceries', plannedAmount: 650, alertThresholdPct: 75 },
        { categoryId: 'cat_utilities', plannedAmount: 210, alertThresholdPct: 80 },
        { categoryId: 'cat_software', plannedAmount: 300, alertThresholdPct: 75 },
        { categoryId: 'cat_transport', plannedAmount: 180, alertThresholdPct: 75 },
      ],
      periods: [
        {
          periodIndex: 1,
          label: 'Sprint Month 1',
          plannedIncome: 9500,
          plannedExpense: 4650,
          allocations: [
            { categoryId: 'cat_housing', plannedAmount: 2350, alertThresholdPct: 95 },
            { categoryId: 'cat_groceries', plannedAmount: 650, alertThresholdPct: 75 },
            { categoryId: 'cat_software', plannedAmount: 300, alertThresholdPct: 75 },
          ],
          milestones: [
            {
              title: '45% Savings Rate Checkpoint',
              dayOfMonth: 28,
              kind: 'savings_target',
              targetAmount: 4200,
            },
          ],
        },
        {
          periodIndex: 2,
          label: 'Sprint Month 2',
          plannedIncome: 9500,
          plannedExpense: 4550,
          allocations: [
            { categoryId: 'cat_housing', plannedAmount: 2350, alertThresholdPct: 95 },
            { categoryId: 'cat_groceries', plannedAmount: 625, alertThresholdPct: 75 },
            { categoryId: 'cat_software', plannedAmount: 280, alertThresholdPct: 75 },
          ],
          milestones: [
            {
              title: 'Runway Goal Completion Review',
              dayOfMonth: 28,
              kind: 'net_worth_checkpoint',
              targetAmount: 110000,
            },
          ],
        },
      ],
    },
    {
      id: 'bt_business_ops',
      name: 'Consultancy Operating Baseline',
      description:
        'Single-month studio operating framework prioritizing cloud infrastructure, payroll reserve, and tax-deductible caps.',
      category: 'business',
      currency: 'USD',
      plannedIncome: 11500,
      periodCount: 1,
      createdAt: '2026-11-01T14:00:00Z',
      isCustom: false,
      allocations: [
        { categoryId: 'cat_software', plannedAmount: 550, alertThresholdPct: 80 },
        { categoryId: 'cat_office', plannedAmount: 850, alertThresholdPct: 80 },
        { categoryId: 'cat_payroll_exp', plannedAmount: 4800, alertThresholdPct: 90 },
      ],
      periods: [
        {
          periodIndex: 1,
          label: 'Monthly Studio Operations',
          plannedIncome: 11500,
          plannedExpense: 6200,
          allocations: [
            { categoryId: 'cat_software', plannedAmount: 550, alertThresholdPct: 80 },
            { categoryId: 'cat_office', plannedAmount: 850, alertThresholdPct: 80 },
            { categoryId: 'cat_payroll_exp', plannedAmount: 4800, alertThresholdPct: 90 },
          ],
          milestones: [
            {
              title: 'Payroll & Statutory Tax Funding',
              dayOfMonth: 24,
              kind: 'key_date',
              notes: 'Confirm business checking runway covers monthly payroll run',
            },
          ],
        },
      ],
    },
  ];
}

export function normalizeBudgetTemplates(templates?: BudgetTemplate[]): BudgetTemplate[] {
  if (!templates || templates.length === 0) {
    return createSeedMultiPeriodTemplates();
  }
  return templates.map((tpl) => {
    const periods: BudgetTemplatePeriodBlueprint[] =
      tpl.periods && tpl.periods.length > 0
        ? tpl.periods
        : [
            {
              periodIndex: 1,
              label: 'Month 1',
              plannedIncome: tpl.plannedIncome,
              plannedExpense: round2(
                tpl.allocations.reduce((s, a) => s + a.plannedAmount, 0)
              ),
              allocations: tpl.allocations,
              milestones: [],
            },
          ];
    return {
      ...tpl,
      category: tpl.category ?? 'combined',
      currency: tpl.currency ?? 'USD',
      periodCount: tpl.periodCount ?? periods.length,
      periods,
    };
  });
}

/**
 * Extracts a reusable multi-period BudgetTemplate from the user's current database state
 * (budgets, category limits + alert thresholds, and budget milestones).
 */
export function extractMultiPeriodBudgetTemplate(params: {
  db: Pick<BudgetDatabase, 'budgets' | 'activeBudgetId' | 'categoryLimits' | 'milestones'>;
  name: string;
  description: string;
  category: BudgetTemplateCategory;
  captureMode: 'active_only' | 'all_periods';
  idFactory?: (prefix: string) => string;
}): BudgetTemplate {
  const { db, captureMode } = params;
  const sortedBudgets = [...db.budgets].sort((a, b) => a.year - b.year || a.month - b.month);
  const activeBudget =
    db.budgets.find((b) => b.id === db.activeBudgetId) ?? sortedBudgets[sortedBudgets.length - 1];

  const sourceBudgets =
    captureMode === 'active_only'
      ? activeBudget
        ? [activeBudget]
        : []
      : sortedBudgets.length > 0
      ? sortedBudgets
      : activeBudget
      ? [activeBudget]
      : [];

  const periods: BudgetTemplatePeriodBlueprint[] = sourceBudgets.map((b, idx) => {
    const limitsForBudget = db.categoryLimits
      .filter((cl) => cl.budgetId === b.id)
      .map<BudgetTemplateAllocation>((cl) => ({
        categoryId: cl.categoryId,
        plannedAmount: round2(cl.limitAmount),
        alertThresholdPct: cl.alertThresholdPct ?? 80,
      }));

    const milestonesForBudget = (db.milestones ?? [])
      .filter((ms) => ms.budgetId === b.id)
      .map<BudgetTemplateMilestoneBlueprint>((ms) => {
        const dayNum = Number(ms.targetDate.split('-')[2]) || 15;
        return {
          title: ms.title,
          dayOfMonth: Math.max(1, Math.min(28, dayNum)),
          kind: ms.kind,
          targetAmount: ms.targetAmount,
          notes: ms.notes,
        };
      });

    return {
      periodIndex: idx + 1,
      label: `Period ${idx + 1} (${b.name})`,
      plannedIncome: round2(b.plannedIncome),
      plannedExpense: round2(b.plannedExpense),
      allocations: limitsForBudget,
      milestones: milestonesForBudget,
    };
  });

  // Aggregate representative allocations from the latest captured period (or union fallback)
  const primaryPeriod = periods[periods.length - 1];
  const representativeAllocations: BudgetTemplateAllocation[] =
    primaryPeriod && primaryPeriod.allocations.length > 0
      ? primaryPeriod.allocations
      : Array.from(
          periods
            .flatMap((p) => p.allocations)
            .reduce((map, alloc) => {
              if (!map.has(alloc.categoryId)) map.set(alloc.categoryId, alloc);
              return map;
            }, new Map<string, BudgetTemplateAllocation>())
            .values()
        );

  const avgPlannedIncome =
    periods.length > 0
      ? round2(periods.reduce((s, p) => s + p.plannedIncome, 0) / periods.length)
      : 0;

  const id = params.idFactory ? params.idFactory('bt') : `bt_${Date.now().toString(36)}`;

  return {
    id,
    name: params.name.trim(),
    description: params.description.trim() || 'Saved reusable multi-period budget structure',
    category: params.category,
    currency: activeBudget?.currency ?? 'USD',
    plannedIncome: avgPlannedIncome,
    periodCount: Math.max(1, periods.length),
    allocations: representativeAllocations,
    periods,
    createdAt: new Date().toISOString(),
    isCustom: true,
  };
}

export interface InstantiatedBudgetCycleResult {
  newBudgets: Budget[];
  newCategoryLimits: CategoryLimit[];
  newMilestones: BudgetMilestone[];
  firstBudgetId: string | null;
}

/**
 * Applies a BudgetTemplate to instantiate 1..N consecutive future monthly budget periods,
 * complete with category spending limits and milestone target dates mapped to each new month.
 */
export function instantiateBudgetTemplateCycles(params: {
  template: BudgetTemplate;
  startYear: number;
  startMonth: number; // 1..12
  periodsToCreate?: number;
  currencyOverride?: string;
  existingBudgets: Budget[];
  idFactory: (prefix: string) => string;
}): InstantiatedBudgetCycleResult {
  const normalized = normalizeBudgetTemplates([params.template])[0];
  const blueprintPeriods =
    normalized.periods && normalized.periods.length > 0
      ? normalized.periods
      : [
          {
            periodIndex: 1,
            label: 'Month 1',
            plannedIncome: normalized.plannedIncome,
            plannedExpense: round2(
              normalized.allocations.reduce((s, a) => s + a.plannedAmount, 0)
            ),
            allocations: normalized.allocations,
            milestones: [],
          },
        ];

  const count = Math.max(1, Math.min(12, Math.round(params.periodsToCreate ?? blueprintPeriods.length)));
  const currency = params.currencyOverride || normalized.currency || 'USD';
  const existingNames = new Set(params.existingBudgets.map((b) => b.name.toLowerCase()));

  const newBudgets: Budget[] = [];
  const newCategoryLimits: CategoryLimit[] = [];
  const newMilestones: BudgetMilestone[] = [];

  for (let i = 0; i < count; i++) {
    const dt = new Date(Date.UTC(params.startYear, params.startMonth - 1 + i, 1));
    const year = dt.getUTCFullYear();
    const month = dt.getUTCMonth() + 1;
    const baseName = `${MONTH_NAMES[month - 1]} ${year}`;
    let finalName = baseName;
    if (existingNames.has(finalName.toLowerCase())) {
      finalName = `${baseName} (${normalized.name})`;
    }
    existingNames.add(finalName.toLowerCase());

    const bp = blueprintPeriods[i % blueprintPeriods.length];
    const budgetId = params.idFactory('budget');
    const allocations =
      bp.allocations.length > 0 ? bp.allocations : normalized.allocations;
    const plannedExpense =
      bp.plannedExpense > 0
        ? round2(bp.plannedExpense)
        : round2(allocations.reduce((s, a) => s + a.plannedAmount, 0));

    newBudgets.push({
      id: budgetId,
      name: finalName,
      year,
      month,
      currency,
      plannedIncome: round2(bp.plannedIncome || normalized.plannedIncome),
      plannedExpense,
      createdAt: new Date().toISOString(),
    });

    for (const alloc of allocations) {
      if (alloc.plannedAmount <= 0) continue;
      newCategoryLimits.push({
        id: params.idFactory('cl'),
        budgetId,
        categoryId: alloc.categoryId,
        limitAmount: round2(alloc.plannedAmount),
        alertThresholdPct: alloc.alertThresholdPct ?? 80,
      });
    }

    for (const ms of bp.milestones) {
      const clampedDay = Math.max(1, Math.min(28, Math.round(ms.dayOfMonth || 15)));
      const targetDate = `${year}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
      newMilestones.push({
        id: params.idFactory('ms'),
        budgetId,
        title: ms.title,
        targetDate,
        kind: ms.kind,
        targetAmount: ms.targetAmount,
        completed: false,
        notes: ms.notes,
      });
    }
  }

  return {
    newBudgets,
    newCategoryLimits,
    newMilestones,
    firstBudgetId: newBudgets[0]?.id ?? null,
  };
}

export function getNextSuggestedCycleStart(budgets: Budget[]): { year: number; month: number } {
  if (budgets.length === 0) return { year: 2026, month: 12 };
  const latest = [...budgets].sort((a, b) => b.year - a.year || b.month - a.month)[0];
  const dt = new Date(Date.UTC(latest.year, latest.month, 1)); // month is 1-based, so this adds +1 month
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
  };
}
