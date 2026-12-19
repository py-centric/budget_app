// SPDX-License-Identifier: AGPL-3.0-only
// Harvested from PyCentric ZarVault into Budget App (offline SA bank statement analyzer).
import {absCents, centsToDecimalString} from './money.ts';
import type {
  BankAccount,
  Transaction,
  VirtualCard,
  VirtualCardKind,
} from './types.ts';

export type SpreadsheetTarget = 'excel' | 'google-sheets';

export type LedgerCsvRowScope =
  | 'all'
  | 'fees-and-subs'
  | 'business-and-tax';

export interface LedgerCsvExportOptions {
  targetApp: SpreadsheetTarget;
  includeInternalTransfers: boolean;
  rowScope: LedgerCsvRowScope;
  delimiter?: ',' | '\t';
}

export interface StandardizedLedgerCsvResult {
  content: string;
  headers: string[];
  rows: string[][];
  previewRows: string[][];
  rowCount: number;
  totalDebitCents: bigint;
  totalCreditCents: bigint;
  netAmountCents: bigint;
}

export const STANDARDIZED_LEDGER_HEADERS: string[] = [
  'Transaction ID',
  'ISO Date',
  'SA Date (DD/MM/YYYY)',
  'Statement Month',
  'Account Profile',
  'Business Entity',
  'Bank',
  'Account Name',
  'Account Number',
  'Account Type',
  'Card Label',
  'Card Last 4',
  'Card Type',
  'Normalized Merchant',
  'Raw Statement Description',
  'Budget Category',
  'Fee / Interest Subtype',
  'Debit (ZAR)',
  'Credit (ZAR)',
  'Net Amount (ZAR)',
  'Balance After (ZAR)',
  'Recurring Fee',
  'Subscription',
  'Transfer Classification',
  'Custom Tags',
  'Notes',
];

function formatCardKindLabel(kind?: VirtualCardKind): string {
  switch (kind) {
    case 'prepaid':
      return 'Prepaid Virtual';
    case 'linked':
      return 'Linked Virtual CVV';
    case 'business-card':
      return 'Business Corporate Card';
    case 'physical':
      return 'Physical Card';
    default:
      return 'Direct Account / EFT';
  }
}

function toSaDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/**
 * Protects against CSV/Spreadsheet formula injection (CWE-1236) on text fields
 * while leaving numeric columns untouched so SUM() and Pivot Tables work natively.
 */
export function sanitizeSpreadsheetTextCell(raw: string): string {
  const trimmed = String(raw ?? '').replace(/[\r\n]+/g, ' ').trim();
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

function encodeDelimitedCell(
  value: string,
  isNumericColumn: boolean,
  delimiter: ',' | '\t',
): string {
  const safe = isNumericColumn ? value : sanitizeSpreadsheetTextCell(value);
  if (delimiter === '\t') {
    return safe.replace(/\t/g, ' ');
  }
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

const NUMERIC_COLUMN_INDICES = new Set<number>([17, 18, 19, 20]);

export function filterTransactionsForCsvExport(
  transactions: Transaction[],
  accountMap: Map<string, BankAccount>,
  options: Pick<LedgerCsvExportOptions, 'includeInternalTransfers' | 'rowScope'>,
): Transaction[] {
  return transactions.filter((tx) => {
    const isInternal =
      Boolean(tx.correlatedTransferId) ||
      tx.category === 'Inter-Account Transfer';
    if (!options.includeInternalTransfers && isInternal) {
      return false;
    }

    if (options.rowScope === 'fees-and-subs') {
      return (
        tx.category === 'Bank Fees' ||
        tx.category === 'Interest & Finance' ||
        tx.isSubscription ||
        tx.category === 'Subscriptions & Media'
      );
    }

    if (options.rowScope === 'business-and-tax') {
      const acc = accountMap.get(tx.accountId);
      return (
        acc?.ownership === 'business' || tx.category === 'Taxes & Municipal'
      );
    }

    return true;
  });
}

function buildRowColumns(
  tx: Transaction,
  accountMap: Map<string, BankAccount>,
  cardMap: Map<string, VirtualCard>,
): {columns: string[]; debitCents: bigint; creditCents: bigint} {
  const acc = accountMap.get(tx.accountId);
  const card = tx.virtualCardId ? cardMap.get(tx.virtualCardId) : undefined;
  const ownership = acc?.ownership === 'business' ? 'Business' : 'Personal';

  const debitCents = tx.amountCents < 0n ? absCents(tx.amountCents) : 0n;
  const creditCents = tx.amountCents > 0n ? tx.amountCents : 0n;

  return {
    debitCents,
    creditCents,
    columns: [
      tx.id,
      tx.date,
      toSaDate(tx.date),
      tx.date.slice(0, 7),
      ownership,
      acc?.businessName ?? '',
      acc?.bank ?? 'Unknown',
      acc?.accountName ?? tx.accountId,
      acc?.accountNumberMasked ?? '',
      acc?.accountType ?? '',
      card?.label ?? '',
      card?.last4 ?? '',
      formatCardKindLabel(card?.kind),
      tx.normalizedMerchant,
      tx.description,
      tx.category,
      tx.feeSubType ?? '',
      debitCents > 0n ? centsToDecimalString(debitCents) : '0.00',
      creditCents > 0n ? centsToDecimalString(creditCents) : '0.00',
      centsToDecimalString(tx.amountCents),
      typeof tx.balanceAfterCents === 'bigint'
        ? centsToDecimalString(tx.balanceAfterCents)
        : '',
      tx.isRecurringFee ? 'TRUE' : 'FALSE',
      tx.isSubscription ? 'TRUE' : 'FALSE',
      tx.correlatedTransferId || tx.category === 'Inter-Account Transfer'
        ? 'Internal Own-Account Transfer'
        : 'External Ledger Entry',
      (tx.tags ?? []).join(' '),
      tx.note ?? '',
    ],
  };
}

function finalizeCsvOutput(
  rows: string[][],
  totalDebitCents: bigint,
  totalCreditCents: bigint,
  options: LedgerCsvExportOptions,
): StandardizedLedgerCsvResult {
  const delimiter = options.delimiter ?? ',';
  const lineEnding = options.targetApp === 'excel' ? '\r\n' : '\n';
  const bom = options.targetApp === 'excel' && delimiter === ',' ? '\uFEFF' : '';

  const headerLine = STANDARDIZED_LEDGER_HEADERS.map((h) =>
    encodeDelimitedCell(h, false, delimiter),
  ).join(delimiter);

  const dataLines = rows.map((cols) =>
    cols
      .map((val, idx) =>
        encodeDelimitedCell(val, NUMERIC_COLUMN_INDICES.has(idx), delimiter),
      )
      .join(delimiter),
  );

  const content = `${bom}${[headerLine, ...dataLines].join(lineEnding)}`;

  return {
    content,
    headers: STANDARDIZED_LEDGER_HEADERS,
    rows,
    previewRows: rows.slice(0, 4),
    rowCount: rows.length,
    totalDebitCents,
    totalCreditCents,
    netAmountCents: totalCreditCents - totalDebitCents,
  };
}

export function buildStandardizedLedgerCsv(
  accounts: BankAccount[],
  virtualCards: VirtualCard[],
  transactions: Transaction[],
  options: LedgerCsvExportOptions,
): StandardizedLedgerCsvResult {
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const cardMap = new Map(virtualCards.map((c) => [c.id, c]));

  const matching = filterTransactionsForCsvExport(
    transactions,
    accountMap,
    options,
  ).sort((a, b) => b.date.localeCompare(a.date));

  let totalDebitCents = 0n;
  let totalCreditCents = 0n;

  const rows: string[][] = matching.map((tx) => {
    const built = buildRowColumns(tx, accountMap, cardMap);
    totalDebitCents += built.debitCents;
    totalCreditCents += built.creditCents;
    return built.columns;
  });

  return finalizeCsvOutput(rows, totalDebitCents, totalCreditCents, options);
}

export interface CsvChunkProgressInfo {
  processedRows: number;
  totalRows: number;
  progressPct: number;
}

export async function buildStandardizedLedgerCsvAsync(
  accounts: BankAccount[],
  virtualCards: VirtualCard[],
  transactions: Transaction[],
  options: LedgerCsvExportOptions,
  onChunkProgress?: (info: CsvChunkProgressInfo) => void,
  yieldStep: () => Promise<void> = () => Promise.resolve(),
  chunkSize?: number,
): Promise<StandardizedLedgerCsvResult> {
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const cardMap = new Map(virtualCards.map((c) => [c.id, c]));

  const matching = filterTransactionsForCsvExport(
    transactions,
    accountMap,
    options,
  ).sort((a, b) => b.date.localeCompare(a.date));

  const totalRows = matching.length;
  const effectiveChunkSize =
    chunkSize && chunkSize > 0
      ? chunkSize
      : Math.max(25, Math.min(200, Math.ceil(totalRows / 4) || 25));

  const rows: string[][] = [];
  let totalDebitCents = 0n;
  let totalCreditCents = 0n;

  onChunkProgress?.({
    processedRows: 0,
    totalRows,
    progressPct: 15,
  });
  await yieldStep();

  for (let i = 0; i < totalRows; i += effectiveChunkSize) {
    const slice = matching.slice(i, i + effectiveChunkSize);
    for (const tx of slice) {
      const built = buildRowColumns(tx, accountMap, cardMap);
      totalDebitCents += built.debitCents;
      totalCreditCents += built.creditCents;
      rows.push(built.columns);
    }
    const processedRows = Math.min(totalRows, i + slice.length);
    const ratio = totalRows > 0 ? processedRows / totalRows : 1;
    onChunkProgress?.({
      processedRows,
      totalRows,
      progressPct: Math.min(90, Math.round(20 + ratio * 70)),
    });
    await yieldStep();
  }

  const finalized = finalizeCsvOutput(
    rows,
    totalDebitCents,
    totalCreditCents,
    options,
  );

  onChunkProgress?.({
    processedRows: totalRows,
    totalRows,
    progressPct: 100,
  });

  return finalized;
}
