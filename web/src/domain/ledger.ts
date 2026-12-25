import type { AutoTaxKind, VatMode } from './tax-engine.ts';

export const CATEGORIES = [
  'Housing',
  'Groceries',
  'Transport',
  'Utilities',
  'Airtime and data',
  'Dining',
  'Health',
  'Education',
  'Savings',
  'Stokvel',
  'Tax & SARS',
  'Income',
  'Other',
] as const;

export type Category = (typeof CATEGORIES)[number];
export type TransactionType = 'income' | 'expense';

export interface Transaction {
  readonly id: string;
  readonly date: string;
  readonly description: string;
  readonly category: Category;
  readonly type: TransactionType;
  readonly amountCents: bigint;
  readonly account: string;
  readonly parentTxId?: string;
  readonly autoTaxKind?: AutoTaxKind;
  readonly vatApplicable?: boolean;
  readonly vatMode?: VatMode;
  readonly vatRateBps?: number;
  readonly inputVatCents?: bigint;
  readonly isSalaryPayment?: boolean;
  readonly preTaxPensionCents?: bigint;
}

export interface BudgetLimit {
  readonly category: Category;
  readonly limitCents: bigint;
}

export interface MonthSummary {
  readonly month: string;
  readonly incomeCents: bigint;
  readonly expenseCents: bigint;
  readonly netCents: bigint;
  readonly savingsRateBasisPoints: number;
  readonly byCategory: ReadonlyArray<{ category: Category; spentCents: bigint }>;
  readonly budgetRows: ReadonlyArray<{
    category: Category;
    limitCents: bigint;
    spentCents: bigint;
    remainingCents: bigint;
    usedBasisPoints: number;
    over: boolean;
  }>;
  readonly totalLimitCents: bigint;
  readonly totalSpentCents: bigint;
}

export function monthKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  const date = new Date(year!, (monthNumber ?? 1) - 1, 1);
  return date.toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' });
}

export function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split('-').map(Number);
  const date = new Date(year!, (monthNumber ?? 1) - 1 + delta, 1);
  return monthKey(date);
}

export function summarizeMonth(
  transactions: readonly Transaction[],
  month: string,
  limits: readonly BudgetLimit[] = [],
): MonthSummary {
  const inMonth = transactions.filter((transaction) => transaction.date.startsWith(month));
  let incomeCents = 0n;
  let expenseCents = 0n;
  const spent = new Map<Category, bigint>();

  for (const transaction of inMonth) {
    if (transaction.type === 'income') {
      incomeCents += transaction.amountCents;
    } else {
      expenseCents += transaction.amountCents;
      spent.set(transaction.category, (spent.get(transaction.category) ?? 0n) + transaction.amountCents);
    }
  }

  const netCents = incomeCents - expenseCents;
  const savingsRateBasisPoints =
    incomeCents > 0n ? Number(((incomeCents - expenseCents) * 10_000n) / incomeCents) : 0;

  const byCategory = Array.from(spent.entries())
    .map(([category, spentCents]) => ({ category, spentCents }))
    .sort((a, b) => (b.spentCents > a.spentCents ? 1 : b.spentCents < a.spentCents ? -1 : 0));

  const budgetRows = limits.map((limit) => {
    const spentCents = spent.get(limit.category) ?? 0n;
    const remainingCents = limit.limitCents - spentCents;
    return {
      category: limit.category,
      limitCents: limit.limitCents,
      spentCents,
      remainingCents,
      usedBasisPoints: limit.limitCents > 0n ? Number((spentCents * 10_000n) / limit.limitCents) : 0,
      over: remainingCents < 0n,
    };
  });

  return {
    month,
    incomeCents,
    expenseCents,
    netCents,
    savingsRateBasisPoints,
    byCategory,
    budgetRows,
    totalLimitCents: budgetRows.reduce((total, row) => total + row.limitCents, 0n),
    totalSpentCents: budgetRows.reduce((total, row) => total + row.spentCents, 0n),
  };
}

export function createTransaction(
  draft: {
    date: string;
    description: string;
    category: Category;
    type: TransactionType;
    amountCents: bigint;
    account: string;
    parentTxId?: string;
    autoTaxKind?: AutoTaxKind;
    vatApplicable?: boolean;
    vatMode?: VatMode;
    vatRateBps?: number;
    inputVatCents?: bigint;
    isSalaryPayment?: boolean;
    preTaxPensionCents?: bigint;
  },
  id: string = `tx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
): Transaction {
  return {
    id,
    date: draft.date,
    description: draft.description.trim().slice(0, 120),
    category: draft.category,
    type: draft.type,
    amountCents: draft.amountCents < 0n ? -draft.amountCents : draft.amountCents,
    account: draft.account.trim().slice(0, 60) || 'Cheque account',
    ...(draft.parentTxId ? { parentTxId: draft.parentTxId } : {}),
    ...(draft.autoTaxKind ? { autoTaxKind: draft.autoTaxKind } : {}),
    ...(draft.vatApplicable ? { vatApplicable: true } : {}),
    ...(draft.vatMode ? { vatMode: draft.vatMode } : {}),
    ...(typeof draft.vatRateBps === 'number' ? { vatRateBps: draft.vatRateBps } : {}),
    ...(draft.inputVatCents && draft.inputVatCents > 0n ? { inputVatCents: draft.inputVatCents } : {}),
    ...(draft.isSalaryPayment ? { isSalaryPayment: true } : {}),
    ...(draft.preTaxPensionCents && draft.preTaxPensionCents > 0n
      ? { preTaxPensionCents: draft.preTaxPensionCents }
      : {}),
  };
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function validateTransaction(draft: {
  date: string;
  description: string;
  amountCents: bigint | null;
}): string[] {
  const errors: string[] = [];
  if (!isIsoDate(draft.date)) errors.push('Choose a valid date.');
  if (draft.description.trim().length < 2) errors.push('Add a short description.');
  if (draft.amountCents === null || draft.amountCents <= 0n) errors.push('Enter an amount greater than zero.');
  return errors;
}

export function sortTransactions(transactions: readonly Transaction[]): Transaction[] {
  return transactions
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

export function filterTransactions(
  transactions: readonly Transaction[],
  filter: { query: string; type: 'all' | TransactionType; category: 'all' | Category },
): Transaction[] {
  const query = filter.query.trim().toLowerCase();
  return sortTransactions(
    transactions.filter((transaction) => {
      if (filter.type !== 'all' && transaction.type !== filter.type) return false;
      if (filter.category !== 'all' && transaction.category !== filter.category) return false;
      if (query && !`${transaction.description} ${transaction.category} ${transaction.account}`.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    }),
  );
}

export function updateTransactionById(
  transactions: readonly Transaction[],
  id: string,
  patch: Partial<Omit<Transaction, 'id'>>,
): Transaction[] {
  return transactions.map((transaction) =>
    transaction.id === id ? { ...transaction, ...patch } : transaction,
  );
}

export function deleteTransactionById(transactions: readonly Transaction[], id: string): Transaction[] {
  return transactions.filter((transaction) => transaction.id !== id);
}
