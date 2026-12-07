import type { Category, Tag, Transaction } from './types';

export const TAG_COLOR_SWATCHES = [
  '#2554c7', // Cobalt
  '#047857', // Emerald
  '#b45309', // Amber
  '#be123c', // Crimson
  '#6d28d9', // Indigo
  '#0e7490', // Teal
  '#475569', // Slate
] as const;

export function normalizeTagName(raw: string): string {
  return (raw || '')
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 36);
}

export type TagFilterMode = 'any' | 'all';

/**
 * Filters transactions by one or more selected tags across all categories.
 * - 'any' (OR): transaction has at least one of the selected tags
 * - 'all' (AND): transaction contains every selected tag
 */
export function filterTransactionsByTags(
  transactions: Transaction[],
  selectedTagIds: string[],
  mode: TagFilterMode = 'any'
): Transaction[] {
  if (!selectedTagIds || selectedTagIds.length === 0) return transactions;

  if (selectedTagIds.includes('__untagged__')) {
    return transactions.filter((tx) => !tx.tagIds || tx.tagIds.length === 0);
  }

  return transactions.filter((tx) => {
    const txTags = tx.tagIds ?? [];
    if (txTags.length === 0) return false;
    if (mode === 'all') {
      return selectedTagIds.every((id) => txTags.includes(id));
    }
    return selectedTagIds.some((id) => txTags.includes(id));
  });
}

export interface TagBreakdownRow {
  tagId: string;
  tagName: string;
  color: string;
  transactionCount: number;
  incomeTotal: number;
  expenseTotal: number;
  netTotal: number;
  categoryCount: number;
  categoryNames: string[];
  shareOfExpensePct: number;
}

export interface TagAnalyticsReport {
  rows: TagBreakdownRow[];
  taggedTransactionCount: number;
  untaggedTransactionCount: number;
  untaggedExpenseTotal: number;
  totalTaggedExpense: number;
  totalTaggedIncome: number;
}

/**
 * Aggregates transaction income, expenses, and cross-category reach for every custom tag.
 */
export function calculateTagReport(
  transactions: Transaction[],
  tags: Tag[],
  categories: Category[],
  includePotential = false
): TagAnalyticsReport {
  const scoped = includePotential
    ? transactions
    : transactions.filter((tx) => tx.status === 'actual');

  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  interface Accumulator {
    tag: Tag;
    txCount: number;
    income: number;
    expense: number;
    categoryIds: Set<string>;
  }

  const accMap = new Map<string, Accumulator>();
  tags.forEach((tag) => {
    accMap.set(tag.id, {
      tag,
      txCount: 0,
      income: 0,
      expense: 0,
      categoryIds: new Set<string>(),
    });
  });

  let taggedTransactionCount = 0;
  let untaggedTransactionCount = 0;
  let untaggedExpenseTotal = 0;
  let totalTaggedExpense = 0;
  let totalTaggedIncome = 0;

  for (const tx of scoped) {
    const validTags = (tx.tagIds ?? []).filter((id) => accMap.has(id));
    if (validTags.length === 0) {
      untaggedTransactionCount++;
      if (tx.type === 'expense') {
        untaggedExpenseTotal += tx.amount;
      }
      continue;
    }

    taggedTransactionCount++;
    if (tx.type === 'expense') {
      totalTaggedExpense += tx.amount;
    } else {
      totalTaggedIncome += tx.amount;
    }

    for (const tagId of validTags) {
      const acc = accMap.get(tagId)!;
      acc.txCount++;
      if (tx.type === 'income') acc.income += tx.amount;
      else acc.expense += tx.amount;
      acc.categoryIds.add(tx.categoryId);
    }
  }

  const totalExpenseDenominator =
    scoped.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0) || 1;

  const rows: TagBreakdownRow[] = [...accMap.values()]
    .map((acc, idx) => {
      const incomeTotal = Math.round(acc.income * 100) / 100;
      const expenseTotal = Math.round(acc.expense * 100) / 100;
      const netTotal = Math.round((incomeTotal - expenseTotal) * 100) / 100;
      const categoryNames = [...acc.categoryIds]
        .map((cid) => catMap.get(cid) ?? 'Other')
        .sort((a, b) => a.localeCompare(b));
      return {
        tagId: acc.tag.id,
        tagName: acc.tag.name,
        color: acc.tag.color ?? TAG_COLOR_SWATCHES[idx % TAG_COLOR_SWATCHES.length],
        transactionCount: acc.txCount,
        incomeTotal,
        expenseTotal,
        netTotal,
        categoryCount: categoryNames.length,
        categoryNames,
        shareOfExpensePct: Math.round((expenseTotal / totalExpenseDenominator) * 1000) / 10,
      };
    })
    .sort((a, b) => b.expenseTotal + b.incomeTotal - (a.expenseTotal + a.incomeTotal));

  return {
    rows,
    taggedTransactionCount,
    untaggedTransactionCount,
    untaggedExpenseTotal: Math.round(untaggedExpenseTotal * 100) / 100,
    totalTaggedExpense: Math.round(totalTaggedExpense * 100) / 100,
    totalTaggedIncome: Math.round(totalTaggedIncome * 100) / 100,
  };
}
