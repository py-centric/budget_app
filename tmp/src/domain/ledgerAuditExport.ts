import { convertCurrency } from './financeEngine';
import { buildSafeCsv, sanitizeFileName } from './securityAndExport';
import type { BudgetDatabase } from './types';

export interface FullLedgerAuditStats {
  transactionCount: number;
  actualCount: number;
  potentialCount: number;
  budgetCount: number;
  accountCount: number;
  reconciledCount: number;
  dateStart: string | null;
  dateEnd: string | null;
  totalActualIncome: number;
  totalActualExpense: number;
  netActualCashFlow: number;
  baseCurrency: string;
}

export interface FullLedgerAuditExportResult {
  csv: string;
  fileName: string;
  headers: string[];
  rowCount: number;
  stats: FullLedgerAuditStats;
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/**
 * Exports the entire financial ledger across all budget periods, accounts, and statuses
 * in a deterministic, formula-injection-safe CSV format suitable for external audit or backup.
 */
export function buildFullLedgerAuditCsv(params: {
  db: BudgetDatabase;
  targetCurrency?: string;
  includePotential?: boolean;
  exportedAtDate?: string;
  fxRatesToUsd?: Record<string, number>;
}): FullLedgerAuditExportResult {
  const { db } = params;
  const includePotential = params.includePotential ?? true;
  const baseCurrency = params.targetCurrency ?? db.budgets.find((b) => b.id === db.activeBudgetId)?.currency ?? 'USD';
  const dateSlug = params.exportedAtDate ?? new Date().toISOString().slice(0, 10);

  const budgetMap = new Map(db.budgets.map((b) => [b.id, b]));
  const accountMap = new Map(db.accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(db.categories.map((c) => [c.id, c]));
  const tagMap = new Map(db.tags.map((t) => [t.id, t.name]));

  const attachmentCountByTx = new Map<string, number>();
  for (const att of db.attachments) {
    attachmentCountByTx.set(att.transactionId, (attachmentCountByTx.get(att.transactionId) ?? 0) + 1);
  }

  const sortedTxs = [...db.transactions]
    .filter((tx) => includePotential || tx.status === 'actual')
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  const headers = [
    'TransactionID',
    'Date',
    'BudgetPeriod',
    'BudgetMonth',
    'AccountName',
    'Institution',
    'AccountLast4',
    'Category',
    'Type',
    'Status',
    'Description',
    'OriginalCurrency',
    'OriginalSignedAmount',
    'BaseCurrency',
    'BaseSignedAmount',
    'RunningActualBalance',
    'Reconciled',
    'Tags',
    'SplitBreakdown',
    'RecurringRuleID',
    'Attachments',
    'Notes',
  ];

  let runningActualBalance = 0;
  let actualCount = 0;
  let potentialCount = 0;
  let reconciledCount = 0;
  let totalActualIncome = 0;
  let totalActualExpense = 0;

  const budgetIdsCovered = new Set<string>();
  const accountIdsCovered = new Set<string>();

  const rows: (string | number)[][] = sortedTxs.map((tx) => {
    const budget = budgetMap.get(tx.budgetId);
    const account = accountMap.get(tx.accountId);
    const category = categoryMap.get(tx.categoryId);

    budgetIdsCovered.add(tx.budgetId);
    accountIdsCovered.add(tx.accountId);

    const txCurrency = budget?.currency ?? account?.currency ?? baseCurrency;
    const originalSigned = round2(tx.type === 'expense' ? -Math.abs(tx.amount) : Math.abs(tx.amount));
    const baseSigned = round2(
      convertCurrency(originalSigned, txCurrency, baseCurrency, params.fxRatesToUsd)
    );

    if (tx.status === 'actual') {
      actualCount++;
      runningActualBalance = round2(runningActualBalance + baseSigned);
      if (tx.type === 'income') {
        totalActualIncome = round2(totalActualIncome + Math.abs(baseSigned));
      } else {
        totalActualExpense = round2(totalActualExpense + Math.abs(baseSigned));
      }
    } else {
      potentialCount++;
    }

    if (tx.reconciled) {
      reconciledCount++;
    }

    const budgetMonth = budget
      ? `${budget.year}-${String(budget.month).padStart(2, '0')}`
      : tx.date.slice(0, 7);

    const tagLabels = tx.tagIds
      .map((id) => tagMap.get(id))
      .filter(Boolean)
      .join('; ');

    const splitBreakdown =
      tx.splits && tx.splits.length > 0
        ? tx.splits
            .map((sp) => {
              const spCat = categoryMap.get(sp.categoryId)?.name ?? sp.categoryId;
              return `${spCat}: ${sp.amount.toFixed(2)}${sp.note ? ` (${sp.note})` : ''}`;
            })
            .join(' | ')
        : '';

    const attCount = attachmentCountByTx.get(tx.id) ?? 0;

    return [
      tx.id,
      tx.date,
      budget?.name ?? tx.budgetId,
      budgetMonth,
      account?.name ?? tx.accountId,
      account?.institution ?? '',
      account?.accountNumberLast4 ?? '',
      category?.name ?? 'Uncategorized',
      tx.type,
      tx.status,
      tx.description,
      txCurrency,
      Number(originalSigned.toFixed(2)),
      baseCurrency,
      Number(baseSigned.toFixed(2)),
      Number(runningActualBalance.toFixed(2)),
      tx.reconciled ? 'Yes' : 'No',
      tagLabels,
      splitBreakdown,
      tx.recurringRuleId ?? '',
      attCount,
      tx.notes ?? '',
    ];
  });

  const csv = buildSafeCsv(headers, rows);
  const fileName = sanitizeFileName(`full_financial_ledger_audit_${dateSlug}.csv`, 'full_financial_ledger_audit.csv');

  return {
    csv,
    fileName,
    headers,
    rowCount: rows.length,
    stats: {
      transactionCount: sortedTxs.length,
      actualCount,
      potentialCount,
      budgetCount: budgetIdsCovered.size,
      accountCount: accountIdsCovered.size,
      reconciledCount,
      dateStart: sortedTxs.length > 0 ? sortedTxs[0].date : null,
      dateEnd: sortedTxs.length > 0 ? sortedTxs[sortedTxs.length - 1].date : null,
      totalActualIncome,
      totalActualExpense,
      netActualCashFlow: round2(totalActualIncome - totalActualExpense),
      baseCurrency,
    },
  };
}
