import {
  CATEGORIES,
  createTransaction,
  isIsoDate,
  type BudgetLimit,
  type Category,
  type Transaction,
  type TransactionType,
} from './ledger.ts';
import { centsToDecimalString, parseStrictBigIntCents, tryParseZarCents } from './money.ts';
import type { StokvelConfig, StokvelContribution, StokvelMember, StokvelPayout } from './stokvel.ts';
import {
  DEFAULT_SA_PREPAID_BLOCKS,
  type LoadSheddingStage,
  type PrepaidTopUp,
  type TariffBlock,
  type UtilityTrackerConfig,
} from './utilities.ts';

export interface VaultState {
  transactions: Transaction[];
  limits: BudgetLimit[];
  stokvel: StokvelConfig;
  utilities: UtilityTrackerConfig;
}

export interface SerializedVaultEnvelope {
  schemaVersion: 2;
  app: 'pycentric-budget-offline-vault';
  exportedAt: string;
  checksum: string;
  data: {
    transactions: Array<Omit<Transaction, 'amountCents' | 'inputVatCents' | 'preTaxPensionCents'> & {
      amountCents: string;
      inputVatCents?: string;
      preTaxPensionCents?: string;
    }>;
    limits: Array<{ category: Category; limitCents: string }>;
    stokvel: {
      name: string;
      monthlyTargetCents: string;
      members: StokvelMember[];
      contributions: Array<Omit<StokvelContribution, 'amountCents'> & { amountCents: string }>;
      payouts: Array<Omit<StokvelPayout, 'amountCents'> & { amountCents: string }>;
    };
    utilities: {
      meterNumber: string;
      monthlyElectricityBudgetCents: string;
      tariffBlocks: Array<{ label: string; upToKwhTenths: string | null; rateCentsPerKwh: string }>;
      topUps: Array<Omit<PrepaidTopUp, 'amountCents' | 'kwhTenths'> & { amountCents: string; kwhTenths: string }>;
      loadSheddingStage: LoadSheddingStage;
      baseBackupReserveCents: string;
      perStageReserveCents: string;
      fundedReserveCents: string;
    };
  };
}

/** Deterministic offline FNV-1a 32-bit hex checksum for backup integrity verification. */
export function computeVaultChecksum(payload: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function serializeVaultToJson(state: VaultState, exportedAt: string = new Date().toISOString()): string {
  const data: SerializedVaultEnvelope['data'] = {
    transactions: state.transactions.map(({ inputVatCents, preTaxPensionCents, ...rest }) => ({
      ...rest,
      amountCents: rest.amountCents.toString(),
      ...(inputVatCents && inputVatCents > 0n ? { inputVatCents: inputVatCents.toString() } : {}),
      ...(preTaxPensionCents && preTaxPensionCents > 0n
        ? { preTaxPensionCents: preTaxPensionCents.toString() }
        : {}),
    })),
    limits: state.limits.map((limit) => ({
      category: limit.category,
      limitCents: limit.limitCents.toString(),
    })),
    stokvel: {
      name: state.stokvel.name,
      monthlyTargetCents: state.stokvel.monthlyTargetCents.toString(),
      members: state.stokvel.members,
      contributions: state.stokvel.contributions.map((contrib) => ({
        ...contrib,
        amountCents: contrib.amountCents.toString(),
      })),
      payouts: (state.stokvel.payouts ?? []).map((payout) => ({
        ...payout,
        amountCents: payout.amountCents.toString(),
      })),
    },
    utilities: {
      meterNumber: state.utilities.meterNumber,
      monthlyElectricityBudgetCents: state.utilities.monthlyElectricityBudgetCents.toString(),
      tariffBlocks: state.utilities.tariffBlocks.map((block) => ({
        label: block.label,
        upToKwhTenths: block.upToKwhTenths === null ? null : block.upToKwhTenths.toString(),
        rateCentsPerKwh: block.rateCentsPerKwh.toString(),
      })),
      topUps: state.utilities.topUps.map((topUp) => ({
        ...topUp,
        amountCents: topUp.amountCents.toString(),
        kwhTenths: topUp.kwhTenths.toString(),
      })),
      loadSheddingStage: state.utilities.loadSheddingStage,
      baseBackupReserveCents: state.utilities.baseBackupReserveCents.toString(),
      perStageReserveCents: state.utilities.perStageReserveCents.toString(),
      fundedReserveCents: state.utilities.fundedReserveCents.toString(),
    },
  };

  const checksum = computeVaultChecksum(JSON.stringify(data));
  const envelope: SerializedVaultEnvelope = {
    schemaVersion: 2,
    app: 'pycentric-budget-offline-vault',
    exportedAt,
    checksum,
    data,
  };
  return JSON.stringify(envelope, null, 2);
}

export type VaultRestoreResult =
  | { readonly ok: true; readonly state: VaultState }
  | { readonly ok: false; readonly errors: readonly string[] };

export interface TransactionMergeResult {
  readonly transactions: Transaction[];
  readonly duplicatesSkipped: number;
}

/**
 * Merges imported transactions into the existing ledger, skipping any incoming
 * row whose ID already exists. Keeps the ledger idempotent when the same CSV
 * or OFX file is imported twice. [INV-ZAR-CENTS] amounts are never recomputed.
 */
export function mergeImportedTransactions(
  existing: readonly Transaction[],
  incoming: readonly Transaction[],
): TransactionMergeResult {
  const seenIds = new Set(existing.map((tx) => tx.id));
  const merged = existing.slice();
  let duplicatesSkipped = 0;
  for (const tx of incoming) {
    if (seenIds.has(tx.id)) {
      duplicatesSkipped += 1;
      continue;
    }
    seenIds.add(tx.id);
    merged.push(tx);
  }
  return { transactions: merged, duplicatesSkipped };
}

export function createDefaultUtilitiesConfig(): UtilityTrackerConfig {
  return {
    meterNumber: '0423-8819-410',
    monthlyElectricityBudgetCents: 120_000n,
    tariffBlocks: DEFAULT_SA_PREPAID_BLOCKS.map((block) => ({ ...block })),
    topUps: [],
    loadSheddingStage: 2,
    baseBackupReserveCents: 40_000n,
    perStageReserveCents: 15_000n,
    fundedReserveCents: 50_000n,
  };
}

export function parseVaultFromJson(raw: string, fallbackUtilities?: UtilityTrackerConfig): VaultRestoreResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, errors: ['Invalid JSON format. Check that the full backup file was loaded.'] };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, errors: ['Backup file must be a JSON object.'] };
  }

  const rootObj = parsed as Record<string, unknown>;
  let dataObj: Record<string, unknown>;

  if (rootObj.schemaVersion === 2 && rootObj.data && typeof rootObj.data === 'object') {
    dataObj = rootObj.data as Record<string, unknown>;
    if (typeof rootObj.checksum === 'string' && rootObj.checksum.length > 0) {
      const expected = computeVaultChecksum(JSON.stringify(dataObj));
      if (expected !== rootObj.checksum) {
        return { ok: false, errors: ['Backup integrity checksum mismatch. File may be truncated or modified.'] };
      }
    }
  } else if (Array.isArray(rootObj.transactions) && Array.isArray(rootObj.limits) && rootObj.stokvel) {
    // Support v1 raw localStorage payloads for seamless offline migration.
    dataObj = rootObj;
  } else {
    return { ok: false, errors: ['Unrecognized vault backup schema. Expected PyCentric Budget JSON backup.'] };
  }

  const errors: string[] = [];

  if (!Array.isArray(dataObj.transactions)) errors.push('Missing transactions array.');
  if (!Array.isArray(dataObj.limits)) errors.push('Missing budget limits array.');
  if (!dataObj.stokvel || typeof dataObj.stokvel !== 'object') errors.push('Missing stokvel object.');
  if (errors.length > 0) return { ok: false, errors };

  const transactions: Transaction[] = [];
  const seenTxIds = new Set<string>();
  for (const [idx, item] of (dataObj.transactions as unknown[]).entries()) {
    if (!item || typeof item !== 'object') {
      errors.push(`Transaction #${idx + 1} is not an object.`);
      continue;
    }
    const row = item as Record<string, unknown>;
    const amountCents = parseStrictBigIntCents(row.amountCents);
    const category = String(row.category ?? '') as Category;
    const type = row.type === 'income' || row.type === 'expense' ? row.type : null;
    const date = String(row.date ?? '');
    if (amountCents === null || amountCents < 0n) {
      errors.push(`Transaction #${idx + 1} has invalid integer cents amount.`);
      continue;
    }
    if (!CATEGORIES.includes(category) || !type || !isIsoDate(date)) {
      errors.push(`Transaction #${idx + 1} has invalid category, type, or date.`);
      continue;
    }
    const txId = String(row.id ?? `restored-tx-${idx}`);
    if (seenTxIds.has(txId)) continue;
    seenTxIds.add(txId);
    const inputVatCents = row.inputVatCents !== undefined ? parseStrictBigIntCents(row.inputVatCents) : null;
    const preTaxPensionCents = row.preTaxPensionCents !== undefined ? parseStrictBigIntCents(row.preTaxPensionCents) : null;
    const autoTaxKind =
      row.autoTaxKind === 'output_vat' ||
      row.autoTaxKind === 'provisional_tax' ||
      row.autoTaxKind === 'paye' ||
      row.autoTaxKind === 'uif_sdl'
        ? row.autoTaxKind
        : undefined;
    const vatMode = row.vatMode === 'exclusive' || row.vatMode === 'inclusive' ? row.vatMode : undefined;
    const vatRateBps = typeof row.vatRateBps === 'number' && Number.isFinite(row.vatRateBps)
      ? Math.max(0, Math.min(5000, Math.round(row.vatRateBps)))
      : undefined;
    transactions.push({
      id: txId,
      date,
      description: String(row.description ?? '').trim().slice(0, 120) || 'Restored entry',
      category,
      type,
      amountCents,
      account: String(row.account ?? 'Cheque account').trim().slice(0, 60) || 'Cheque account',
      ...(typeof row.parentTxId === 'string' && row.parentTxId ? { parentTxId: row.parentTxId } : {}),
      ...(autoTaxKind ? { autoTaxKind } : {}),
      ...(row.vatApplicable === true ? { vatApplicable: true } : {}),
      ...(vatMode ? { vatMode } : {}),
      ...(vatRateBps !== undefined ? { vatRateBps } : {}),
      ...(inputVatCents && inputVatCents > 0n ? { inputVatCents } : {}),
      ...(row.isSalaryPayment === true ? { isSalaryPayment: true } : {}),
      ...(preTaxPensionCents && preTaxPensionCents > 0n ? { preTaxPensionCents } : {}),
    });
  }

  const limits: BudgetLimit[] = [];
  const seenLimitCategories = new Set<Category>();
  for (const [idx, item] of (dataObj.limits as unknown[]).entries()) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const category = String(row.category ?? '') as Category;
    const limitCents = parseStrictBigIntCents(row.limitCents);
    if (!CATEGORIES.includes(category) || limitCents === null || limitCents < 0n) {
      errors.push(`Budget limit #${idx + 1} has invalid category or integer cents.`);
      continue;
    }
    if (seenLimitCategories.has(category)) continue;
    seenLimitCategories.add(category);
    limits.push({ category, limitCents });
  }

  const stokvelObj = dataObj.stokvel as Record<string, unknown>;
  const monthlyTargetCents = parseStrictBigIntCents(stokvelObj.monthlyTargetCents);
  if (monthlyTargetCents === null || monthlyTargetCents < 0n) {
    errors.push('Stokvel monthly target must be a non-negative integer cent string.');
  }
  const members: StokvelMember[] = Array.isArray(stokvelObj.members)
    ? (stokvelObj.members as Record<string, unknown>[]).map((m, idx) => ({
        id: String(m.id ?? `member-${idx + 1}`),
        name: String(m.name ?? `Member ${idx + 1}`).slice(0, 80),
        phone: String(m.phone ?? '').slice(0, 30),
        rotationOrder: Number.isInteger(Number(m.rotationOrder)) ? Number(m.rotationOrder) : idx + 1,
        joinedAt: String(m.joinedAt ?? new Date().toISOString()),
      }))
    : [];

  const contributions: StokvelContribution[] = [];
  const seenContributionIds = new Set<string>();
  if (Array.isArray(stokvelObj.contributions)) {
    for (const [idx, item] of (stokvelObj.contributions as unknown[]).entries()) {
      const row = item as Record<string, unknown>;
      const amountCents = parseStrictBigIntCents(row?.amountCents);
      if (amountCents === null || amountCents < 0n) {
        errors.push(`Stokvel contribution #${idx + 1} has invalid integer cents.`);
        continue;
      }
      const contributionId = String(row.id ?? `contrib-${idx + 1}`);
      if (seenContributionIds.has(contributionId)) continue;
      seenContributionIds.add(contributionId);
      contributions.push({
        id: contributionId,
        memberId: String(row.memberId ?? ''),
        month: String(row.month ?? ''),
        amountCents,
        paidAt: String(row.paidAt ?? new Date().toISOString()),
      });
    }
  }

  const payouts: StokvelPayout[] = [];
  const seenPayoutIds = new Set<string>();
  if (Array.isArray(stokvelObj.payouts)) {
    for (const [idx, item] of (stokvelObj.payouts as unknown[]).entries()) {
      const row = item as Record<string, unknown>;
      const amountCents = parseStrictBigIntCents(row?.amountCents);
      if (amountCents === null || amountCents < 0n) {
        errors.push(`Stokvel payout #${idx + 1} has invalid integer cents.`);
        continue;
      }
      const payoutId = String(row.id ?? `payout-${idx + 1}`);
      if (seenPayoutIds.has(payoutId)) continue;
      seenPayoutIds.add(payoutId);
      payouts.push({
        id: payoutId,
        month: String(row.month ?? ''),
        memberId: String(row.memberId ?? ''),
        amountCents,
        paidAt: String(row.paidAt ?? new Date().toISOString()),
        reference: String(row.reference ?? '').slice(0, 80),
      });
    }
  }

  let utilities = fallbackUtilities ?? createDefaultUtilitiesConfig();
  if (dataObj.utilities && typeof dataObj.utilities === 'object') {
    const uObj = dataObj.utilities as Record<string, unknown>;
    const budgetCents = parseStrictBigIntCents(uObj.monthlyElectricityBudgetCents);
    const baseReserveCents = parseStrictBigIntCents(uObj.baseBackupReserveCents);
    const perStageCents = parseStrictBigIntCents(uObj.perStageReserveCents);
    const fundedReserveCents = parseStrictBigIntCents(uObj.fundedReserveCents);
    if (
      budgetCents === null ||
      baseReserveCents === null ||
      perStageCents === null ||
      fundedReserveCents === null
    ) {
      errors.push('Utility tracker amounts must be integer cent strings.');
    } else {
      const parsedBlocks: TariffBlock[] = [];
      if (Array.isArray(uObj.tariffBlocks)) {
        for (const item of uObj.tariffBlocks as Record<string, unknown>[]) {
          const rate = parseStrictBigIntCents(item.rateCentsPerKwh);
          const upTo = item.upToKwhTenths === null ? null : parseStrictBigIntCents(item.upToKwhTenths);
          if (rate !== null && rate > 0n && (item.upToKwhTenths === null || (upTo !== null && upTo > 0n))) {
            parsedBlocks.push({
              label: String(item.label ?? 'Tariff block').slice(0, 60),
              upToKwhTenths: upTo,
              rateCentsPerKwh: rate,
            });
          }
        }
      }
      const parsedTopUps: PrepaidTopUp[] = [];
      if (Array.isArray(uObj.topUps)) {
        for (const [idx, item] of (uObj.topUps as Record<string, unknown>[]).entries()) {
          const amountCents = parseStrictBigIntCents(item.amountCents);
          const kwhTenths = parseStrictBigIntCents(item.kwhTenths);
          if (amountCents === null || kwhTenths === null) {
            errors.push(`Prepaid top-up #${idx + 1} has invalid integer values.`);
            continue;
          }
          parsedTopUps.push({
            id: String(item.id ?? `elec-${idx + 1}`),
            date: String(item.date ?? ''),
            amountCents,
            kwhTenths,
            meterLabel: String(item.meterLabel ?? '').slice(0, 60),
            tokenLast4: String(item.tokenLast4 ?? '').slice(0, 4),
          });
        }
      }
      const stageNum = Number(uObj.loadSheddingStage);
      const stage = (Number.isInteger(stageNum) && stageNum >= 0 && stageNum <= 8 ? stageNum : 2) as LoadSheddingStage;
      utilities = {
        meterNumber: String(uObj.meterNumber ?? '0423-8819-410').slice(0, 40),
        monthlyElectricityBudgetCents: budgetCents,
        tariffBlocks: parsedBlocks.length > 0 ? parsedBlocks : DEFAULT_SA_PREPAID_BLOCKS.map((b) => ({ ...b })),
        topUps: parsedTopUps,
        loadSheddingStage: stage,
        baseBackupReserveCents: baseReserveCents,
        perStageReserveCents: perStageCents,
        fundedReserveCents,
      };
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    state: {
      transactions,
      limits,
      stokvel: {
        name: String(stokvelObj.name ?? 'Stokvel Circle').slice(0, 80),
        monthlyTargetCents: monthlyTargetCents!,
        members,
        contributions,
        payouts,
      },
      utilities,
    },
  };
}

/** Pure BigInt CSV export with RFC 4180 escaping and exact integer cent column. */
export function exportTransactionsToCsv(transactions: readonly Transaction[]): string {
  const header = ['Date', 'Description', 'Category', 'Type', 'AmountZar', 'AmountCents', 'Account'];
  const rows = transactions.map((tx) => [
    tx.date,
    tx.description,
    tx.category,
    tx.type,
    centsToDecimalString(tx.amountCents),
    tx.amountCents.toString(),
    tx.account,
  ]);
  return [header, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (csvText[i + 1] === '\n') i += 1;
      row.push(cell);
      if (row.some((value) => value.trim().length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      if (row.some((value) => value.trim().length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((value) => value.trim().length > 0)) rows.push(row);
  return rows;
}

export type CsvImportResult =
  | { readonly ok: true; readonly transactions: Transaction[]; readonly skipped: number }
  | { readonly ok: false; readonly errors: readonly string[] };

export function importTransactionsFromCsv(csvText: string): CsvImportResult {
  const rows = parseCsvRows(csvText.trim());
  if (rows.length < 2) {
    return { ok: false, errors: ['CSV must include a header row and at least one transaction row.'] };
  }

  const headers = rows[0]!.map((h) => h.trim().toLowerCase());
  const dateIdx = headers.indexOf('date');
  const descIdx = headers.indexOf('description');
  const catIdx = headers.indexOf('category');
  const typeIdx = headers.indexOf('type');
  const centsIdx = headers.indexOf('amountcents');
  const amountIdx = headers.indexOf('amountzar') >= 0 ? headers.indexOf('amountzar') : headers.indexOf('amount');
  const accountIdx = headers.indexOf('account');

  if (dateIdx < 0 || descIdx < 0 || (centsIdx < 0 && amountIdx < 0)) {
    return {
      ok: false,
      errors: ['CSV header must include Date, Description, and Amount or AmountCents columns.'],
    };
  }

  const transactions: Transaction[] = [];
  let skipped = 0;

  for (let i = 1; i < rows.length; i += 1) {
    const cols = rows[i]!;
    const date = (cols[dateIdx] ?? '').trim();
    const description = (cols[descIdx] ?? '').trim();
    if (!isIsoDate(date) || description.length < 2) {
      skipped += 1;
      continue;
    }

    let amountCents: bigint | null = null;
    if (centsIdx >= 0 && (cols[centsIdx] ?? '').trim().length > 0) {
      amountCents = parseStrictBigIntCents(cols[centsIdx]);
    }
    if (amountCents === null && amountIdx >= 0) {
      amountCents = tryParseZarCents(cols[amountIdx] ?? '');
    }
    if (amountCents === null || amountCents === 0n) {
      skipped += 1;
      continue;
    }

    const rawType = (typeIdx >= 0 ? cols[typeIdx] ?? '' : '').trim().toLowerCase();
    const type: TransactionType =
      rawType === 'income' ? 'income' : rawType === 'expense' ? 'expense' : amountCents < 0n ? 'expense' : 'income';
    const rawCat = (catIdx >= 0 ? cols[catIdx] ?? '' : '').trim();
    const category = CATEGORIES.includes(rawCat as Category)
      ? (rawCat as Category)
      : type === 'income'
        ? 'Income'
        : 'Other';
    const account = (accountIdx >= 0 ? cols[accountIdx] ?? '' : '').trim() || 'Cheque account';

    transactions.push(
      createTransaction(
        {
          date,
          description,
          category,
          type,
          amountCents: amountCents < 0n ? -amountCents : amountCents,
          account,
        },
        `csv-${date}-${i}-${Math.abs(description.length)}`,
      ),
    );
  }

  if (transactions.length === 0) {
    return { ok: false, errors: ['No valid transaction rows could be parsed from the CSV.'] };
  }
  return { ok: true, transactions, skipped };
}
