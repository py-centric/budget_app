import type {
  DashboardWidgetColSpan,
  DashboardWidgetConfig,
  DashboardWidgetHeight,
  DashboardWidgetId,
  FeatureFlag,
} from './types';

export interface DashboardWidgetMeta {
  id: DashboardWidgetId;
  title: string;
  description: string;
  defaultColSpan: DashboardWidgetColSpan;
  defaultHeight: DashboardWidgetHeight;
  allowedColSpans: DashboardWidgetColSpan[];
  featureFlag?: FeatureFlag;
}

export const DASHBOARD_WIDGET_CATALOG: DashboardWidgetMeta[] = [
  {
    id: 'net_worth',
    title: 'Net Worth',
    description: 'Live assets, liabilities, net worth balance, and snapshot trajectory.',
    defaultColSpan: 4,
    defaultHeight: 'standard',
    allowedColSpans: [4, 6, 8, 12],
  },
  {
    id: 'monthly_budget',
    title: 'Monthly Budget',
    description: 'Planned vs. actual income, expenses, net balance, and savings rate.',
    defaultColSpan: 4,
    defaultHeight: 'standard',
    allowedColSpans: [4, 6, 8, 12],
  },
  {
    id: 'recent_transactions',
    title: 'Recent Transactions',
    description: 'Latest ledger activity with quick potential confirmation and category tags.',
    defaultColSpan: 4,
    defaultHeight: 'standard',
    allowedColSpans: [4, 6, 8, 12],
  },
  {
    id: 'savings_goals',
    title: 'Savings Goals',
    description: 'Target savings trackers with completion-percentage progress bars, monthly pace, and projected completion dates.',
    defaultColSpan: 12,
    defaultHeight: 'standard',
    allowedColSpans: [6, 8, 12],
    featureFlag: 'savingsGoals',
  },
  {
    id: 'run_rate',
    title: 'Run Rate & Deficit Monitor',
    description: 'Daily burn rate, annualized net trajectory, cash runway, and operating loss alerts.',
    defaultColSpan: 4,
    defaultHeight: 'standard',
    allowedColSpans: [4, 6, 8, 12],
  },
  {
    id: 'currency_converter',
    title: 'Currency Converter',
    description: 'Real-time exchange rates and quick pair conversion powered by multi-currency tables.',
    defaultColSpan: 4,
    defaultHeight: 'standard',
    allowedColSpans: [4, 6, 8, 12],
  },
  {
    id: 'cash_flow',
    title: 'Cash-Flow Projection',
    description: 'Forward 3M/6M/12M liquid balance model combining recurring and potential items.',
    defaultColSpan: 8,
    defaultHeight: 'standard',
    allowedColSpans: [6, 8, 12],
  },
  {
    id: 'financial_health',
    title: 'Financial Health',
    description: 'Composite score across savings rate, emergency runway, DTI, and utilization.',
    defaultColSpan: 4,
    defaultHeight: 'standard',
    allowedColSpans: [4, 6, 8, 12],
  },
  {
    id: 'category_limits',
    title: 'Category Limits',
    description: 'Monthly spend ceilings and utilization bars for active expense categories.',
    defaultColSpan: 4,
    defaultHeight: 'standard',
    allowedColSpans: [4, 6, 8, 12],
  },
  {
    id: 'upcoming_bills',
    title: 'Upcoming Bills',
    description: 'Chronological bill reminders with one-click payment settlement.',
    defaultColSpan: 4,
    defaultHeight: 'standard',
    allowedColSpans: [4, 6, 8, 12],
  },
  {
    id: 'milestones',
    title: 'Milestones',
    description: 'Surplus streaks and financial consistency achievement milestones.',
    defaultColSpan: 4,
    defaultHeight: 'standard',
    allowedColSpans: [4, 6, 8, 12],
    featureFlag: 'gamification',
  },
  {
    id: 'calendar_view',
    title: 'Transaction Calendar',
    description: 'Monthly calendar mapping recurring rules and one-time due dates.',
    defaultColSpan: 12,
    defaultHeight: 'standard',
    allowedColSpans: [6, 8, 12],
  },
];

export const VALID_COL_SPANS: DashboardWidgetColSpan[] = [4, 6, 8, 12];
export const VALID_HEIGHTS: DashboardWidgetHeight[] = ['compact', 'standard', 'tall'];

export function getWidgetMeta(id: DashboardWidgetId): DashboardWidgetMeta {
  return (
    DASHBOARD_WIDGET_CATALOG.find((w) => w.id === id) ?? DASHBOARD_WIDGET_CATALOG[0]
  );
}

export function createDefaultDashboardLayout(): DashboardWidgetConfig[] {
  return DASHBOARD_WIDGET_CATALOG.map((meta) => ({
    id: meta.id,
    visible: true,
    colSpan: meta.defaultColSpan,
    height: meta.defaultHeight,
  }));
}

/**
 * Ensures any saved layout preserves user order & sizing while appending any newly added catalog widgets
 * and sanitizing invalid colSpan/height values.
 */
export function normalizeDashboardLayout(
  saved?: DashboardWidgetConfig[]
): DashboardWidgetConfig[] {
  const defaults = createDefaultDashboardLayout();
  if (!Array.isArray(saved) || saved.length === 0) {
    return defaults;
  }

  const catalogIds = new Set<DashboardWidgetId>(DASHBOARD_WIDGET_CATALOG.map((w) => w.id));
  const seen = new Set<DashboardWidgetId>();
  const normalized: DashboardWidgetConfig[] = [];

  for (const item of saved) {
    if (!item || !catalogIds.has(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    const meta = getWidgetMeta(item.id);
    const colSpan: DashboardWidgetColSpan = VALID_COL_SPANS.includes(item.colSpan)
      ? item.colSpan
      : meta.defaultColSpan;
    const height: DashboardWidgetHeight = VALID_HEIGHTS.includes(item.height)
      ? item.height
      : meta.defaultHeight;
    normalized.push({
      id: item.id,
      visible: typeof item.visible === 'boolean' ? item.visible : true,
      colSpan,
      height,
    });
  }

  for (const def of defaults) {
    if (!seen.has(def.id)) {
      normalized.push(def);
    }
  }

  return normalized;
}

/**
 * Moves `sourceId` into the index position of `targetId` (drag-and-drop rearrange).
 */
export function reorderDashboardWidgets(
  widgets: DashboardWidgetConfig[],
  sourceId: DashboardWidgetId,
  targetId: DashboardWidgetId
): DashboardWidgetConfig[] {
  if (sourceId === targetId) return widgets;
  const fromIdx = widgets.findIndex((w) => w.id === sourceId);
  const toIdx = widgets.findIndex((w) => w.id === targetId);
  if (fromIdx < 0 || toIdx < 0) return widgets;

  const next = [...widgets];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

/**
 * Moves a visible widget earlier (-1) or later (+1) among visible widgets for accessible keyboard/button sorting.
 */
export function moveWidgetByDelta(
  widgets: DashboardWidgetConfig[],
  id: DashboardWidgetId,
  delta: -1 | 1
): DashboardWidgetConfig[] {
  const visibleIndices = widgets
    .map((w, idx) => (w.visible ? idx : -1))
    .filter((idx) => idx >= 0);

  const currentPosInVisible = visibleIndices.findIndex((idx) => widgets[idx].id === id);
  if (currentPosInVisible < 0) return widgets;

  const swapPosInVisible = currentPosInVisible + delta;
  if (swapPosInVisible < 0 || swapPosInVisible >= visibleIndices.length) {
    return widgets;
  }

  const fromIdx = visibleIndices[currentPosInVisible];
  const toIdx = visibleIndices[swapPosInVisible];

  const next = [...widgets];
  const temp = next[fromIdx];
  next[fromIdx] = next[toIdx];
  next[toIdx] = temp;
  return next;
}

export function resizeDashboardWidget(
  widgets: DashboardWidgetConfig[],
  id: DashboardWidgetId,
  patch: { colSpan?: DashboardWidgetColSpan; height?: DashboardWidgetHeight }
): DashboardWidgetConfig[] {
  const meta = getWidgetMeta(id);
  return widgets.map((w) => {
    if (w.id !== id) return w;
    const nextColSpan =
      patch.colSpan && meta.allowedColSpans.includes(patch.colSpan)
        ? patch.colSpan
        : patch.colSpan && VALID_COL_SPANS.includes(patch.colSpan)
        ? patch.colSpan
        : w.colSpan;
    const nextHeight =
      patch.height && VALID_HEIGHTS.includes(patch.height) ? patch.height : w.height;
    return {
      ...w,
      colSpan: nextColSpan,
      height: nextHeight,
    };
  });
}

export function toggleDashboardWidgetVisibility(
  widgets: DashboardWidgetConfig[],
  id: DashboardWidgetId
): DashboardWidgetConfig[] {
  return widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w));
}

/**
 * Maps a horizontal pointer drag distance (deltaPx) relative to the 12-column grid container
 * into the nearest allowed column span (4, 6, 8, or 12).
 */
export function snapDragDeltaToColSpan(
  startColSpan: DashboardWidgetColSpan,
  deltaPx: number,
  containerWidthPx: number,
  allowedSpans: DashboardWidgetColSpan[] = VALID_COL_SPANS
): DashboardWidgetColSpan {
  const safeContainerWidth = Math.max(360, containerWidthPx);
  const colWidth = safeContainerWidth / 12;
  const targetFloatCols = startColSpan + deltaPx / colWidth;

  let best = allowedSpans[0] ?? 4;
  let bestDist = Infinity;
  for (const span of allowedSpans) {
    const dist = Math.abs(span - targetFloatCols);
    if (dist < bestDist) {
      bestDist = dist;
      best = span;
    }
  }
  return best;
}

export function colSpanToLabel(colSpan: DashboardWidgetColSpan): string {
  switch (colSpan) {
    case 4:
      return '1/3';
    case 6:
      return '1/2';
    case 8:
      return '2/3';
    case 12:
      return 'Full';
  }
}

export function colSpanToGridClass(colSpan: DashboardWidgetColSpan): string {
  switch (colSpan) {
    case 4:
      return 'lg:col-span-4';
    case 6:
      return 'lg:col-span-6';
    case 8:
      return 'lg:col-span-8';
    case 12:
      return 'lg:col-span-12';
  }
}

export function heightToMinClass(height: DashboardWidgetHeight): string {
  switch (height) {
    case 'compact':
      return 'min-h-[210px]';
    case 'standard':
      return 'min-h-[280px]';
    case 'tall':
      return 'min-h-[380px]';
  }
}
