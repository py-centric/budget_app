import type {
  CategoryLearningEntry,
  CollaborativeExpenseEntry,
  SharedWorkspaceSnapshot,
  Transaction,
  WorkspaceRole,
  WorkspaceTokenSummary,
} from './types';

export function sanitizeWorkspaceText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

export function isWorkspaceTokenActive(
  token: Pick<WorkspaceTokenSummary, 'revoked' | 'expiresAt'>,
  nowMs: number = Date.now()
): boolean {
  if (token.revoked) return false;
  if (token.expiresAt) {
    const expMs = Date.parse(token.expiresAt);
    if (!Number.isNaN(expMs) && nowMs > expMs) {
      return false;
    }
  }
  return true;
}

export function canRoleMutateWorkspaceEntries(role: WorkspaceRole): boolean {
  return role === 'owner' || role === 'editor';
}

export function canRoleManageTokens(role: WorkspaceRole): boolean {
  return role === 'owner';
}

/**
 * Strictly idempotent create/append handler for collaborative entries.
 * Guards against reconnection races, duplicate broadcasts, and optimistic-to-server echo.
 */
export function applyCollaborativeEntryIdempotent(
  entries: CollaborativeExpenseEntry[],
  incoming: CollaborativeExpenseEntry
): { entries: CollaborativeExpenseEntry[]; inserted: boolean } {
  if (entries.some((e) => e.id === incoming.id)) {
    return { entries, inserted: false };
  }
  const next = [incoming, ...entries].sort((a, b) => {
    const dateCmp = b.date.localeCompare(a.date);
    if (dateCmp !== 0) return dateCmp;
    return b.createdAt.localeCompare(a.createdAt);
  });
  return { entries: next, inserted: true };
}

/**
 * Strictly idempotent delete handler for collaborative entries.
 */
export function removeCollaborativeEntryIdempotent(
  entries: CollaborativeExpenseEntry[],
  entryId: string
): { entries: CollaborativeExpenseEntry[]; removed: boolean } {
  const exists = entries.some((e) => e.id === entryId);
  if (!exists) return { entries, removed: false };
  return {
    entries: entries.filter((e) => e.id !== entryId),
    removed: true,
  };
}

export interface WorkspaceCycleMetrics {
  actualIncome: number;
  actualExpense: number;
  netCashFlow: number;
  remainingExpenseBudget: number;
  expenseUtilizationPct: number;
  collaborativeCount: number;
  byCollaborator: {
    name: string;
    role: WorkspaceRole;
    entryCount: number;
    expenseTotal: number;
    incomeTotal: number;
  }[];
  byCategory: {
    categoryId: string;
    categoryName: string;
    total: number;
    count: number;
  }[];
}

export function computeWorkspaceCycleTotals(
  workspace: Pick<SharedWorkspaceSnapshot, 'plannedIncome' | 'plannedExpense' | 'entries'>
): WorkspaceCycleMetrics {
  let actualIncome = 0;
  let actualExpense = 0;
  let collaborativeCount = 0;

  const memberMap = new Map<
    string,
    {
      name: string;
      role: WorkspaceRole;
      entryCount: number;
      expenseTotal: number;
      incomeTotal: number;
    }
  >();
  const categoryMap = new Map<
    string,
    { categoryId: string; categoryName: string; total: number; count: number }
  >();

  for (const entry of workspace.entries) {
    const amount = Number.isFinite(entry.amount) ? Math.max(0, entry.amount) : 0;
    if (entry.type === 'income') {
      actualIncome += amount;
    } else {
      actualExpense += amount;
      const catPrev = categoryMap.get(entry.categoryId) ?? {
        categoryId: entry.categoryId,
        categoryName: entry.categoryName,
        total: 0,
        count: 0,
      };
      catPrev.total = Math.round((catPrev.total + amount) * 100) / 100;
      catPrev.count += 1;
      categoryMap.set(entry.categoryId, catPrev);
    }

    if (entry.source === 'collaborative') {
      collaborativeCount += 1;
    }

    const actorKey = entry.loggedBy.trim().toLowerCase() || 'member';
    const prev = memberMap.get(actorKey) ?? {
      name: entry.loggedBy || 'Member',
      role: entry.loggedByRole,
      entryCount: 0,
      expenseTotal: 0,
      incomeTotal: 0,
    };
    prev.entryCount += 1;
    if (entry.type === 'income') {
      prev.incomeTotal = Math.round((prev.incomeTotal + amount) * 100) / 100;
    } else {
      prev.expenseTotal = Math.round((prev.expenseTotal + amount) * 100) / 100;
    }
    memberMap.set(actorKey, prev);
  }

  actualIncome = Math.round(actualIncome * 100) / 100;
  actualExpense = Math.round(actualExpense * 100) / 100;
  const netCashFlow = Math.round((actualIncome - actualExpense) * 100) / 100;
  const remainingExpenseBudget = Math.round((workspace.plannedExpense - actualExpense) * 100) / 100;
  const expenseUtilizationPct =
    workspace.plannedExpense > 0
      ? Math.round((actualExpense / workspace.plannedExpense) * 1000) / 10
      : 0;

  return {
    actualIncome,
    actualExpense,
    netCashFlow,
    remainingExpenseBudget,
    expenseUtilizationPct,
    collaborativeCount,
    byCollaborator: [...memberMap.values()].sort(
      (a, b) => b.expenseTotal + b.incomeTotal - (a.expenseTotal + a.incomeTotal)
    ),
    byCategory: [...categoryMap.values()].sort((a, b) => b.total - a.total),
  };
}

/**
 * Converts collaborative workspace entries that are not yet present in the owner's local ledger
 * into Transaction records ready for idempotent insertion.
 */
export function buildMissingLedgerTransactionsFromWorkspace(params: {
  localTransactions: Transaction[];
  workspace: Pick<SharedWorkspaceSnapshot, 'id' | 'budgetId' | 'entries'>;
  fallbackAccountId: string;
}): Transaction[] {
  const { localTransactions, workspace, fallbackAccountId } = params;
  const existingIds = new Set(localTransactions.map((t) => t.id));
  const missing: Transaction[] = [];

  for (const entry of workspace.entries) {
    if (entry.source !== 'collaborative') continue;
    if (existingIds.has(entry.id)) continue;
    existingIds.add(entry.id);
    missing.push({
      id: entry.id,
      budgetId: workspace.budgetId,
      accountId: entry.accountId || fallbackAccountId,
      categoryId: entry.categoryId,
      type: entry.type,
      status: 'actual',
      vendor: entry.vendor || undefined,
      description: entry.description,
      amount: entry.amount,
      date: entry.date,
      notes: [
        entry.notes?.trim() || '',
        `Logged by ${entry.loggedBy} in Shared Workspace`,
      ]
        .filter(Boolean)
        .join(' · '),
      tagIds: [],
      reconciled: false,
      loggedBy: entry.loggedBy,
      workspaceId: workspace.id,
    });
  }

  return missing;
}

/**
 * Extracts a clean, sorted, deduplicated list of known vendors from historical transactions
 * and learned rules for autocomplete hints when logging new ledger entries.
 */
export function extractKnownVendors(
  transactions: Pick<Transaction, 'vendor' | 'description'>[],
  learningRules: Pick<CategoryLearningEntry, 'vendor' | 'pattern'>[]
): string[] {
  const seen = new Map<string, string>();
  const add = (raw?: string) => {
    const clean = (raw ?? '').trim();
    if (clean.length < 2) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, clean);
    }
  };

  for (const tx of transactions) {
    if (tx.vendor) add(tx.vendor);
  }
  for (const rule of learningRules) {
    if (rule.vendor) add(rule.vendor);
  }
  // Fall back to concise prefix from descriptions when no explicit vendor field exists
  for (const tx of transactions) {
    if (!tx.vendor && tx.description) {
      const cleaned = tx.description.split(/[ -- --]|:/)[0]?.trim();
      if (cleaned && cleaned.length >= 2 && cleaned.length <= 42) {
        add(cleaned);
      }
    }
  }

  return [...seen.values()].sort((a, b) => a.localeCompare(b)).slice(0, 60);
}
