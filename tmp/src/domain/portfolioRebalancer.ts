import type { Investment } from './types';

export type AssetClass = Investment['assetClass'];

export const ALL_ASSET_CLASSES: AssetClass[] = [
  'ETF',
  'Equity',
  'Bond',
  'Real Estate',
  'Cash Equivalent',
  'Alternative',
];

export type PortfolioTargetAllocation = Partial<Record<AssetClass, number>>;

export type RebalanceAction = 'BUY' | 'SELL' | 'HOLD';

export interface PortfolioModelPreset {
  id: string;
  name: string;
  description: string;
  targets: Record<AssetClass, number>;
}

export const PORTFOLIO_MODEL_PRESETS: PortfolioModelPreset[] = [
  {
    id: 'balanced_60_40',
    name: 'Balanced 60/40',
    description: 'Classic diversified blend of global equities (60%) and fixed income/defensive assets (40%).',
    targets: {
      ETF: 45,
      Equity: 15,
      Bond: 30,
      'Real Estate': 5,
      'Cash Equivalent': 5,
      Alternative: 0,
    },
  },
  {
    id: 'growth_80_20',
    name: 'Growth 80/20',
    description: 'Long-horizon wealth accumulation emphasizing broad index ETFs and direct equities.',
    targets: {
      ETF: 55,
      Equity: 25,
      Bond: 10,
      'Real Estate': 5,
      'Cash Equivalent': 5,
      Alternative: 0,
    },
  },
  {
    id: 'income_preservation',
    name: 'Income & Preservation',
    description: 'Lower-volatility allocation prioritizing treasury bonds, REIT yield, and liquid cash reserves.',
    targets: {
      ETF: 25,
      Equity: 10,
      Bond: 45,
      'Real Estate': 10,
      'Cash Equivalent': 10,
      Alternative: 0,
    },
  },
  {
    id: 'three_fund_core',
    name: 'Three-Fund Core',
    description: 'Streamlined index core anchored in broad ETFs, fixed income, and a cash sleeve.',
    targets: {
      ETF: 70,
      Equity: 0,
      Bond: 25,
      'Real Estate': 0,
      'Cash Equivalent': 5,
      Alternative: 0,
    },
  },
];

export const DEFAULT_PORTFOLIO_TARGETS: Record<AssetClass, number> = {
  ...PORTFOLIO_MODEL_PRESETS[0].targets,
};

export interface TargetValidationResult {
  valid: boolean;
  totalPct: number;
  deltaFrom100: number;
  error: string | null;
}

export interface AssetClassRebalanceRow {
  assetClass: AssetClass;
  holdingCount: number;
  symbols: string[];
  currentValue: number;
  currentPct: number;
  targetPct: number;
  driftPct: number; // currentPct - targetPct (+ = overweight, - = underweight)
  targetValue: number;
  rawDelta: number; // targetValue - currentValue (+ = BUY, - = SELL)
  suggestedDelta: number; // respects tolerance band & buyOnlyMode
  action: RebalanceAction;
  withinTolerance: boolean;
  postTradeValue: number;
  postTradePct: number;
  postTradeDriftPct: number;
}

export interface HoldingTradeOrder {
  holdingId: string | null;
  symbol: string;
  name: string;
  assetClass: AssetClass;
  action: RebalanceAction;
  currentValue: number;
  currentShares: number;
  unitPrice: number;
  suggestedDelta: number;
  estimatedSharesDelta: number;
  postTradeValue: number;
}

export interface PortfolioRebalanceResult {
  validation: TargetValidationResult;
  currentTotalValue: number;
  newCashContribution: number;
  projectedTotalValue: number;
  buyOnlyMode: boolean;
  driftTolerancePct: number;
  totalBuyAmount: number;
  totalSellAmount: number;
  netCashFlow: number; // totalBuyAmount - totalSellAmount
  maxAbsDriftPct: number;
  meanAbsDriftPct: number;
  postTradeMaxAbsDriftPct: number;
  actionableClassCount: number;
  classRows: AssetClassRebalanceRow[];
  tradeOrders: HoldingTradeOrder[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function normalizeTargetMap(
  input?: PortfolioTargetAllocation | Record<string, number>
): Record<AssetClass, number> {
  const out: Record<AssetClass, number> = {
    ETF: 0,
    Equity: 0,
    Bond: 0,
    'Real Estate': 0,
    'Cash Equivalent': 0,
    Alternative: 0,
  };
  if (!input) return { ...DEFAULT_PORTFOLIO_TARGETS };
  let hasAny = false;
  for (const cls of ALL_ASSET_CLASSES) {
    const val = Number((input as Record<string, unknown>)[cls]);
    if (Number.isFinite(val) && val >= 0) {
      out[cls] = round1(val);
      if (val > 0) hasAny = true;
    }
  }
  return hasAny ? out : { ...DEFAULT_PORTFOLIO_TARGETS };
}

export function validateTargetAllocations(
  targets: Record<AssetClass, number>
): TargetValidationResult {
  let total = 0;
  for (const cls of ALL_ASSET_CLASSES) {
    const val = targets[cls];
    if (!Number.isFinite(val) || val < 0 || val > 100) {
      return {
        valid: false,
        totalPct: round1(total),
        deltaFrom100: round1(100 - total),
        error: `Target allocation for ${cls} must be between 0% and 100%.`,
      };
    }
    total += val;
  }
  const totalPct = round1(total);
  const deltaFrom100 = round1(100 - totalPct);
  if (Math.abs(deltaFrom100) > 0.05) {
    return {
      valid: false,
      totalPct,
      deltaFrom100,
      error:
        deltaFrom100 > 0
          ? `Target allocations sum to ${totalPct.toFixed(1)}%. Add ${deltaFrom100.toFixed(1)}% to reach 100%.`
          : `Target allocations sum to ${totalPct.toFixed(1)}%. Reduce by ${Math.abs(deltaFrom100).toFixed(1)}% to reach 100%.`,
    };
  }
  return {
    valid: true,
    totalPct: 100,
    deltaFrom100: 0,
    error: null,
  };
}

/**
 * Scales non-zero target weights proportionally so they sum to exactly 100.0%.
 */
export function autoNormalizeTargetsTo100(
  targets: Record<AssetClass, number>
): Record<AssetClass, number> {
  const positiveClasses = ALL_ASSET_CLASSES.filter(
    (cls) => Number.isFinite(targets[cls]) && targets[cls] > 0
  );
  if (positiveClasses.length === 0) {
    return { ...DEFAULT_PORTFOLIO_TARGETS };
  }
  const sum = positiveClasses.reduce((s, cls) => s + targets[cls], 0);
  const normalized: Record<AssetClass, number> = {
    ETF: 0,
    Equity: 0,
    Bond: 0,
    'Real Estate': 0,
    'Cash Equivalent': 0,
    Alternative: 0,
  };
  let running = 0;
  positiveClasses.forEach((cls, idx) => {
    if (idx === positiveClasses.length - 1) {
      normalized[cls] = Math.max(0, round1(100 - running));
    } else {
      const scaled = round1((targets[cls] / sum) * 100);
      normalized[cls] = scaled;
      running = round1(running + scaled);
    }
  });
  return normalized;
}

export function calculatePortfolioRebalance(params: {
  holdings: Investment[];
  targetByClass: Record<AssetClass, number>;
  newCashContribution?: number;
  driftTolerancePct?: number;
  buyOnlyMode?: boolean;
}): PortfolioRebalanceResult {
  const { holdings, targetByClass } = params;
  const newCashContribution = Math.max(0, round2(params.newCashContribution ?? 0));
  const driftTolerancePct = Math.max(0, Math.min(25, params.driftTolerancePct ?? 1));
  const buyOnlyMode = Boolean(params.buyOnlyMode);

  const validation = validateTargetAllocations(targetByClass);

  // Group holdings by asset class
  const byClass = new Map<AssetClass, Investment[]>();
  for (const cls of ALL_ASSET_CLASSES) byClass.set(cls, []);
  for (const h of holdings) {
    if (h.currentValue < 0) continue;
    const list = byClass.get(h.assetClass);
    if (list) list.push(h);
  }

  const currentTotalValue = round2(
    holdings.reduce((sum, h) => sum + Math.max(0, h.currentValue), 0)
  );
  const projectedTotalValue = round2(currentTotalValue + newCashContribution);

  // Build baseline class metrics
  const preliminary = ALL_ASSET_CLASSES.map((assetClass) => {
    const classHoldings = byClass.get(assetClass) ?? [];
    const currentValue = round2(
      classHoldings.reduce((s, h) => s + Math.max(0, h.currentValue), 0)
    );
    const currentPct =
      currentTotalValue > 0 ? round1((currentValue / currentTotalValue) * 100) : 0;
    const targetPct = round1(Math.max(0, targetByClass[assetClass] ?? 0));
    const driftPct = round1(currentPct - targetPct);
    const targetValue = validation.valid
      ? round2((projectedTotalValue * targetPct) / 100)
      : currentValue;
    const rawDelta = round2(targetValue - currentValue);

    return {
      assetClass,
      classHoldings,
      currentValue,
      currentPct,
      targetPct,
      driftPct,
      targetValue,
      rawDelta,
    };
  });

  // Compute suggested deltas respecting buyOnlyMode & driftTolerancePct
  const suggestedDeltas = new Map<AssetClass, number>();
  const withinToleranceMap = new Map<AssetClass, boolean>();

  if (!validation.valid || projectedTotalValue <= 0) {
    for (const row of preliminary) {
      suggestedDeltas.set(row.assetClass, 0);
      withinToleranceMap.set(row.assetClass, true);
    }
  } else if (buyOnlyMode) {
    // Buy-Only (Cash-Flow) Rebalancing: distribute newCashContribution strictly to underweighted classes
    const deficits = preliminary
      .map((row) => ({
        assetClass: row.assetClass,
        deficit: Math.max(0, row.rawDelta),
      }))
      .filter((d) => d.deficit > 0.01);

    const totalDeficit = deficits.reduce((s, d) => s + d.deficit, 0);
    let allocated = 0;

    for (const row of preliminary) {
      suggestedDeltas.set(row.assetClass, 0);
      withinToleranceMap.set(row.assetClass, Math.abs(row.driftPct) <= driftTolerancePct);
    }

    if (newCashContribution > 0 && totalDeficit > 0) {
      deficits.forEach((d, idx) => {
        const share =
          idx === deficits.length - 1
            ? round2(newCashContribution - allocated)
            : round2((d.deficit / totalDeficit) * newCashContribution);
        const clamped = Math.max(0, share);
        suggestedDeltas.set(d.assetClass, clamped);
        allocated = round2(allocated + clamped);
        if (clamped >= 1) {
          withinToleranceMap.set(d.assetClass, false);
        }
      });
    } else if (newCashContribution > 0 && totalDeficit === 0) {
      // All classes at or above target: deploy new cash proportional to targetPct
      const positiveTargets = preliminary.filter((r) => r.targetPct > 0);
      positiveTargets.forEach((r, idx) => {
        const share =
          idx === positiveTargets.length - 1
            ? round2(newCashContribution - allocated)
            : round2((r.targetPct / 100) * newCashContribution);
        suggestedDeltas.set(r.assetClass, Math.max(0, share));
        allocated = round2(allocated + share);
        withinToleranceMap.set(r.assetClass, false);
      });
    }
  } else {
    // Standard Full Buy / Sell Rebalancing
    // If all classes are within drift tolerance AND no new cash is being invested, hold all.
    const anyOutsideTolerance =
      newCashContribution > 0 ||
      preliminary.some((row) => Math.abs(row.driftPct) > driftTolerancePct);

    for (const row of preliminary) {
      const isWithin = !anyOutsideTolerance || Math.abs(row.rawDelta) < 1;
      withinToleranceMap.set(row.assetClass, isWithin);
      suggestedDeltas.set(row.assetClass, isWithin ? 0 : row.rawDelta);
    }
  }

  const classRows: AssetClassRebalanceRow[] = preliminary
    .filter(
      (row) => row.currentValue > 0 || row.targetPct > 0 || row.classHoldings.length > 0
    )
    .map((row) => {
      const suggestedDelta = round2(suggestedDeltas.get(row.assetClass) ?? 0);
      const action: RebalanceAction =
        suggestedDelta >= 1 ? 'BUY' : suggestedDelta <= -1 ? 'SELL' : 'HOLD';
      const postTradeValue = Math.max(0, round2(row.currentValue + suggestedDelta));
      const postTradePct =
        projectedTotalValue > 0 ? round1((postTradeValue / projectedTotalValue) * 100) : 0;
      const postTradeDriftPct = round1(postTradePct - row.targetPct);

      return {
        assetClass: row.assetClass,
        holdingCount: row.classHoldings.length,
        symbols: row.classHoldings.map((h) => h.symbol),
        currentValue: row.currentValue,
        currentPct: row.currentPct,
        targetPct: row.targetPct,
        driftPct: row.driftPct,
        targetValue: row.targetValue,
        rawDelta: row.rawDelta,
        suggestedDelta: action === 'HOLD' ? 0 : suggestedDelta,
        action,
        withinTolerance: Boolean(withinToleranceMap.get(row.assetClass)),
        postTradeValue,
        postTradePct,
        postTradeDriftPct,
      };
    });

  // Translate asset-class deltas into concrete holding-level trade orders
  const tradeOrders: HoldingTradeOrder[] = [];
  for (const row of classRows) {
    const classHoldings = byClass.get(row.assetClass) ?? [];
    if (classHoldings.length === 0) {
      if (row.action !== 'HOLD') {
        tradeOrders.push({
          holdingId: null,
          symbol: `${row.assetClass.slice(0, 4).toUpperCase()} (New)`,
          name: `New ${row.assetClass} Position`,
          assetClass: row.assetClass,
          action: row.action,
          currentValue: 0,
          currentShares: 0,
          unitPrice: 100,
          suggestedDelta: row.suggestedDelta,
          estimatedSharesDelta: round2(row.suggestedDelta / 100),
          postTradeValue: Math.max(0, row.suggestedDelta),
        });
      }
      continue;
    }

    const classTotal = classHoldings.reduce((s, h) => s + Math.max(0, h.currentValue), 0);
    let distributed = 0;

    classHoldings.forEach((h, idx) => {
      const weight =
        classTotal > 0 ? h.currentValue / classTotal : 1 / classHoldings.length;
      const delta =
        row.action === 'HOLD'
          ? 0
          : idx === classHoldings.length - 1
          ? round2(row.suggestedDelta - distributed)
          : round2(row.suggestedDelta * weight);
      distributed = round2(distributed + delta);

      const unitPrice =
        h.shares > 0 && h.currentValue > 0 ? round2(h.currentValue / h.shares) : 100;
      const estimatedSharesDelta =
        unitPrice > 0 ? Math.round((delta / unitPrice) * 1000) / 1000 : 0;
      const orderAction: RebalanceAction =
        delta >= 1 ? 'BUY' : delta <= -1 ? 'SELL' : 'HOLD';

      tradeOrders.push({
        holdingId: h.id,
        symbol: h.symbol,
        name: h.name,
        assetClass: h.assetClass,
        action: orderAction,
        currentValue: round2(h.currentValue),
        currentShares: h.shares,
        unitPrice,
        suggestedDelta: orderAction === 'HOLD' ? 0 : delta,
        estimatedSharesDelta: orderAction === 'HOLD' ? 0 : estimatedSharesDelta,
        postTradeValue: Math.max(0, round2(h.currentValue + (orderAction === 'HOLD' ? 0 : delta))),
      });
    });
  }

  const totalBuyAmount = round2(
    classRows
      .filter((r) => r.suggestedDelta > 0)
      .reduce((s, r) => s + r.suggestedDelta, 0)
  );
  const totalSellAmount = round2(
    classRows
      .filter((r) => r.suggestedDelta < 0)
      .reduce((s, r) => s + Math.abs(r.suggestedDelta), 0)
  );
  const maxAbsDriftPct = round1(
    classRows.reduce((m, r) => Math.max(m, Math.abs(r.driftPct)), 0)
  );
  const meanAbsDriftPct =
    classRows.length > 0
      ? round1(
          classRows.reduce((s, r) => s + Math.abs(r.driftPct), 0) / classRows.length
        )
      : 0;
  const postTradeMaxAbsDriftPct = round1(
    classRows.reduce((m, r) => Math.max(m, Math.abs(r.postTradeDriftPct)), 0)
  );
  const actionableClassCount = classRows.filter((r) => r.action !== 'HOLD').length;

  return {
    validation,
    currentTotalValue,
    newCashContribution,
    projectedTotalValue,
    buyOnlyMode,
    driftTolerancePct,
    totalBuyAmount,
    totalSellAmount,
    netCashFlow: round2(totalBuyAmount - totalSellAmount),
    maxAbsDriftPct,
    meanAbsDriftPct,
    postTradeMaxAbsDriftPct,
    actionableClassCount,
    classRows,
    tradeOrders,
  };
}

/**
 * Applies suggested BUY/SELL trade orders to a list of Investment holdings.
 * Updates currentValue, shares, and costBasis cleanly (creates a synthetic sleeve
 * holding if buying into an asset class with no existing position).
 */
export function applyRebalanceOrdersToHoldings(
  holdings: Investment[],
  orders: HoldingTradeOrder[]
): Investment[] {
  const byId = new Map<string, HoldingTradeOrder>();
  const newPositions: HoldingTradeOrder[] = [];

  for (const order of orders) {
    if (order.action === 'HOLD' || Math.abs(order.suggestedDelta) < 1) continue;
    if (order.holdingId) {
      byId.set(order.holdingId, order);
    } else if (order.action === 'BUY') {
      newPositions.push(order);
    }
  }

  const updated: Investment[] = holdings.map((h) => {
    const order = byId.get(h.id);
    if (!order) return h;

    const unitPrice =
      h.shares > 0 && h.currentValue > 0 ? h.currentValue / h.shares : 100;
    const nextValue = Math.max(0, round2(h.currentValue + order.suggestedDelta));
    const nextShares =
      unitPrice > 0 ? Math.max(0, Math.round((nextValue / unitPrice) * 1000) / 1000) : h.shares;
    const nextCostBasis =
      order.suggestedDelta > 0
        ? round2(h.costBasis + order.suggestedDelta)
        : h.currentValue > 0
        ? Math.max(0, round2(h.costBasis * (nextValue / h.currentValue)))
        : 0;

    return {
      ...h,
      currentValue: nextValue,
      shares: nextShares,
      costBasis: nextCostBasis,
    };
  });

  newPositions.forEach((np, idx) => {
    updated.push({
      id: `inv_rebal_${Date.now().toString(36)}_${idx}`,
      portfolioName: 'Rebalanced Sleeve',
      symbol: np.assetClass.slice(0, 4).toUpperCase(),
      name: `${np.assetClass} Target Index Fund`,
      assetClass: np.assetClass,
      shares: Math.max(0, round2(np.suggestedDelta / 100)),
      costBasis: round2(np.suggestedDelta),
      currentValue: round2(np.suggestedDelta),
    });
  });

  return updated;
}
