import { shiftMonth, type Category, type Transaction } from './ledger.ts';
import { centsToDecimalString, tryParseZarCents } from './money.ts';
import {
  defaultAutoTaxSettings,
  normalizeAutoTaxSettings,
  type AutoTaxSettings,
} from './tax-engine.ts';

export type WorkspaceKind = 'household' | 'business' | 'trust';
export type BillFrequency = 'monthly' | 'quarterly' | 'annual';

export interface WorkspaceProfile {
  readonly id: string; readonly name: string; readonly kind: WorkspaceKind; readonly currency: 'ZAR';
  readonly openingBalanceCents: bigint; readonly assetsCents: bigint; readonly liabilitiesCents: bigint;
}

export interface SavingsGoal {
  readonly id: string; readonly name: string; readonly targetCents: bigint;
  readonly currentCents: bigint; readonly targetDate: string; readonly category: string;
}

export interface RecurringBill {
  readonly id: string; readonly name: string; readonly category: Category; readonly amountCents: bigint;
  readonly dayOfMonth: number; readonly account: string; readonly frequency: BillFrequency;
  readonly autopay: boolean; readonly lastPaidMonth: string | null;
}

export interface TransactionSplit {
  readonly category: Category; readonly amountCents: bigint; readonly note: string;
}

export interface PinLockConfig {
  readonly enabled: boolean; readonly pinHash: string | null; readonly idleMinutes: number;
}

export interface WorkspaceExtension {
  readonly profile: WorkspaceProfile; readonly goals: SavingsGoal[];
  readonly bills: RecurringBill[]; readonly onboardingDone: boolean;
  readonly taxSettings?: AutoTaxSettings;
}

export interface MultiWorkspaceStore {
  readonly activeWorkspaceId: string; readonly workspaces: WorkspaceExtension[]; readonly pinLock: PinLockConfig;
}

export type MultiWorkspaceMeta = MultiWorkspaceStore;
export type SplitResult = { readonly ok: true; readonly transactions: Transaction[] } | { readonly ok: false; readonly error: string };
export type OfxImportResult = { readonly ok: true; readonly transactions: Transaction[] } | { readonly ok: false; readonly error: string };

export interface NetWorthSnapshot {
  readonly assetsCents: bigint; readonly liabilitiesCents: bigint;
  readonly cashCents: bigint; readonly netWorthCents: bigint;
}

export interface MonthlyBurnMetrics {
  readonly burnCents: bigint; readonly avgDailyBurnCents: bigint; readonly runwayMonthsTenths: number;
}

export interface ForecastPoint {
  readonly month: string; readonly label: string; readonly projectedIncomeCents: bigint;
  readonly projectedExpenseCents: bigint; readonly recurringBillsCents: bigint;
  readonly netCents: bigint; readonly endingCashCents: bigint;
}

const CATEGORIES: readonly Category[] = ['Housing', 'Groceries', 'Transport', 'Utilities', 'Airtime and data', 'Dining', 'Health', 'Education', 'Savings', 'Stokvel', 'Tax & SARS', 'Income', 'Other'];
const CENT_KEYS = new Set(['openingBalanceCents', 'assetsCents', 'liabilitiesCents', 'targetCents', 'currentCents', 'amountCents']);

function isCategory(value: string): value is Category { return CATEGORIES.includes(value as Category); }

function goal(id: string, name: string, targetCents: bigint, currentCents: bigint,
  targetDate: string, category: string): SavingsGoal {
  return { id, name, targetCents, currentCents, targetDate, category };
}

function bill(id: string, name: string, category: Category, amountCents: bigint,
  dayOfMonth: number, account: string, lastPaidMonth: string | null,
  autopay = true, frequency: BillFrequency = 'monthly'): RecurringBill {
  return { id, name, category, amountCents, dayOfMonth, account, frequency, autopay, lastPaidMonth };
}

export function hashPinOffline(pin: string): string {
  const salted = `pycentric-treasury-pin-v1:${pin.trim()}:za-offline`;
  let first = 0x811c9dc5;
  let second = 0x050c5d1f;
  for (let index = 0; index < salted.length; index += 1) {
    const code = salted.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193);
    second = Math.imul(second ^ code ^ ((index + 1) * 31), 0x01000193);
  }
  return `${(first >>> 0).toString(16).padStart(8, '0')}${(second >>> 0).toString(16).padStart(8, '0')}`;
}

export function verifyPinOffline(pin: string, expectedHash: string | null): boolean {
  if (!expectedHash) return true;
  const actual = hashPinOffline(pin);
  let difference = actual.length ^ expectedHash.length;
  for (let index = 0; index < Math.max(actual.length, expectedHash.length); index += 1) {
    difference |= (actual.charCodeAt(index) || 0) ^ (expectedHash.charCodeAt(index) || 0);
  }
  return difference === 0;
}

export function createDefaultWorkspaceExtension(now: Date = new Date()): WorkspaceExtension {
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return {
    profile: {
      id: 'ws-household', name: 'Mahlangu Household Treasury', kind: 'household', currency: 'ZAR',
      openingBalanceCents: 14_850_000n, assetsCents: 185_000_000n, liabilitiesCents: 62_400_000n,
    },
    goals: [
      goal('goal-emergency', '6-Month Liquidity Reserve', 18_000_000n, 12_450_000n, `${now.getFullYear() + 1}-06-30`, 'Liquidity'),
      goal('goal-solar', 'Hybrid Solar Inverter Upgrade', 8_500_000n, 5_100_000n, `${now.getFullYear() + 1}-03-15`, 'Resilience'),
      goal('goal-education', 'Tertiary Education Endowment', 12_000_000n, 4_800_000n, `${now.getFullYear() + 2}-01-15`, 'Education'),
    ],
    bills: [
      bill('bill-rent', 'Woodstock Loft Lease', 'Housing', 980_000n, 1, 'Cheque account', month),
      bill('bill-fibre', 'Afrihost 500Mbps Fibre', 'Airtime and data', 99_900n, 6, 'Cheque account', month),
      bill('bill-medical', 'Discovery Health Medical Aid', 'Health', 415_000n, 15, 'Cheque account', shiftMonth(month, -1)),
      bill('bill-insurance', 'Short-Term Asset Insurance', 'Other', 165_000n, 25, 'Credit card', shiftMonth(month, -1), false),
      bill('bill-stokvel', 'Ubuntu Growth Circle Levy', 'Stokvel', 100_000n, 3, 'Savings pocket', month, false),
    ],
    onboardingDone: true,
    taxSettings: defaultAutoTaxSettings('household'),
  };
}

export function createDefaultBusinessWorkspace(now: Date = new Date()): WorkspaceExtension {
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return {
    profile: {
      id: 'ws-business', name: 'Lindiwe Advisory (Pty) Ltd', kind: 'business', currency: 'ZAR',
      openingBalanceCents: 42_000_000n, assetsCents: 96_000_000n, liabilitiesCents: 14_200_000n,
    },
    goals: [
      goal('goal-tax', 'SARS Provisional Tax Vault', 24_000_000n, 16_800_000n, `${now.getFullYear() + 1}-02-28`, 'Tax'),
      goal('goal-capex', 'Workstation & Cloud Capex', 10_000_000n, 6_250_000n, `${now.getFullYear() + 1}-09-30`, 'Operations'),
    ],
    bills: [
      bill('bill-office', 'Cape Town CBD Studio Lease', 'Housing', 1_850_000n, 1, 'Business Cheque', month),
      bill('bill-cloud', 'Dedicated Sovereign Hosting', 'Utilities', 420_000n, 12, 'Business Card', null),
      bill('bill-accounting', 'CIPC & Audit Retainer', 'Other', 550_000n, 28, 'Business Cheque', null, false),
    ],
    onboardingDone: true,
    taxSettings: defaultAutoTaxSettings('business'),
  };
}

export function createDefaultMultiWorkspaceStore(now: Date = new Date()): MultiWorkspaceStore {
  return {
    activeWorkspaceId: 'ws-household',
    workspaces: [createDefaultWorkspaceExtension(now), createDefaultBusinessWorkspace(now)],
    pinLock: { enabled: false, pinHash: null, idleMinutes: 15 },
  };
}

export const createDefaultHouseholdWorkspace = createDefaultWorkspaceExtension;
export const createDefaultMultiWorkspaceMeta = createDefaultMultiWorkspaceStore;

export function splitTransaction(original: Transaction, splits: readonly TransactionSplit[]): SplitResult {
  if (splits.length < 2) return { ok: false, error: 'A transaction split requires at least two lines.' };
  let totalCents = 0n;
  for (const part of splits) {
    if (part.amountCents <= 0n) return { ok: false, error: 'Every split line must be greater than R 0.00.' };
    totalCents += part.amountCents;
  }
  if (totalCents !== original.amountCents) {
    return { ok: false, error: 'Split lines must sum exactly to the original transaction cents.' };
  }
  const transactions = splits.map((part, index) => ({
    id: `${original.id}-split-${index + 1}`,
    date: original.date,
    description: (part.note.trim()
      ? `${original.description} (${part.note.trim()})`
      : `${original.description} [Split ${index + 1}/${splits.length}]`).slice(0, 120),
    category: part.category,
    type: original.type,
    amountCents: part.amountCents,
    account: original.account,
  }));
  return { ok: true, transactions };
}

export function computeNetWorth(profile: WorkspaceProfile, transactions: readonly Transaction[]): NetWorthSnapshot {
  const netFlowCents = transactions.reduce(
    (total, tx) => total + (tx.type === 'income' ? tx.amountCents : -tx.amountCents), 0n,
  );
  const cashCents = profile.openingBalanceCents + netFlowCents;
  const assetsCents = profile.assetsCents + (cashCents > 0n ? cashCents : 0n);
  const liabilitiesCents = profile.liabilitiesCents + (cashCents < 0n ? -cashCents : 0n);
  return { assetsCents, liabilitiesCents, cashCents, netWorthCents: assetsCents - liabilitiesCents };
}

export function computeMonthlyBurn(transactions: readonly Transaction[], month: string,
  cashCents: bigint): MonthlyBurnMetrics {
  const burnCents = transactions.reduce(
    (total, tx) => total + (tx.type === 'expense' && tx.date.startsWith(month) ? tx.amountCents : 0n), 0n,
  );
  const runwayMonthsTenths = burnCents > 0n && cashCents > 0n
    ? Number((cashCents * 10n) / burnCents)
    : cashCents > 0n ? 999 : 0;
  return { burnCents, avgDailyBurnCents: burnCents / 30n, runwayMonthsTenths };
}

function monthLabel(month: string): string {
  const [year = 0, monthNumber = 1] = month.split('-').map(Number);
  return new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString('en-ZA', {
    month: 'long', year: 'numeric', timeZone: 'UTC',
  });
}

export function buildCashflowForecast(transactions: readonly Transaction[], bills: readonly RecurringBill[],
  startMonth: string, startingCashCents: bigint, months = 6, expenseDeltaBps = 0): ForecastPoint[] {
  const baselineMonths = [shiftMonth(startMonth, -1), startMonth];
  let incomeCents = 0n;
  let expenseCents = 0n;
  let activeMonths = 0;
  for (const month of baselineMonths) {
    const rows = transactions.filter((tx) => tx.date.startsWith(month));
    if (rows.length > 0) activeMonths += 1;
    for (const tx of rows) {
      if (tx.type === 'income') incomeCents += tx.amountCents;
      else expenseCents += tx.amountCents;
    }
  }
  const divisor = BigInt(Math.max(1, activeMonths));
  const projectedIncomeCents = incomeCents / divisor;
  const averageExpenseCents = expenseCents / divisor;
  const recurringBillsCents = bills.reduce((total, item) => total + (
    item.frequency === 'monthly' ? item.amountCents
      : item.frequency === 'quarterly' ? item.amountCents / 3n : item.amountCents / 12n
  ), 0n);
  const baseExpenseCents = averageExpenseCents > recurringBillsCents ? averageExpenseCents : recurringBillsCents;
  const delta = Number.isFinite(expenseDeltaBps) ? Math.trunc(expenseDeltaBps) : 0;
  const factorCents = BigInt(Math.max(0, 10_000 + delta));
  const projectedExpenseCents = (baseExpenseCents * factorCents + 5_000n) / 10_000n;
  const netCents = projectedIncomeCents - projectedExpenseCents;
  const count = Number.isFinite(months) ? Math.max(0, Math.floor(months)) : 0;
  let endingCashCents = startingCashCents;
  return Array.from({ length: count }, (_, index) => {
    const month = shiftMonth(startMonth, index + 1);
    endingCashCents += netCents;
    return { month, label: monthLabel(month), projectedIncomeCents, projectedExpenseCents,
      recurringBillsCents, netCents, endingCashCents };
  });
}

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function unescapeXml(value: string): string {
  return value.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, '&');
}

export function exportTransactionsToOfx(transactions: readonly Transaction[],
  accountName = 'Kintal ZAR'): string {
  const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  const entries = transactions.map((tx) => {
    const signedCents = tx.type === 'income' ? tx.amountCents : -tx.amountCents;
    return [
      '          <STMTTRN>',
      `            <TRNTYPE>${tx.type === 'income' ? 'CREDIT' : 'DEBIT'}</TRNTYPE>`,
      `            <DTPOSTED>${tx.date.replace(/-/g, '')}000000</DTPOSTED>`,
      `            <TRNAMT>${centsToDecimalString(signedCents)}</TRNAMT>`,
      `            <FITID>${escapeXml(tx.id)}</FITID>`,
      `            <NAME>${escapeXml(tx.description)}</NAME>`,
      `            <MEMO>${escapeXml(`${tx.category} | ${tx.account}`)}</MEMO>`,
      '          </STMTTRN>',
    ].join('\n');
  }).join('\n');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<?OFX OFXHEADER="200" VERSION="220" SECURITY="NONE" OLDFILEUID="NONE" NEWFILEUID="NONE"?>',
    '<OFX>', '  <BANKMSGSRSV1>', '    <STMTTRNRS>', '      <STMTRS>',
    '        <CURDEF>ZAR</CURDEF>', '        <BANKACCTFROM>',
    `          <ACCTID>${escapeXml(accountName)}</ACCTID>`,
    '          <ACCTTYPE>CHECKING</ACCTTYPE>', '        </BANKACCTFROM>',
    '        <BANKTRANLIST>', `          <DTSTART>${stamp}</DTSTART>`, `          <DTEND>${stamp}</DTEND>`,
    entries, '        </BANKTRANLIST>', '      </STMTRS>', '    </STMTTRNRS>', '  </BANKMSGSRSV1>', '</OFX>',
  ].join('\n');
}

function validIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function importTransactionsFromOfx(ofxText: string): OfxImportResult {
  const blocks = ofxText.match(/<STMTTRN>[\s\S]*?(?:<\/STMTTRN>|(?=<STMTTRN>|<\/BANKTRANLIST>))/gi);
  if (!blocks?.length) return { ok: false, error: 'No <STMTTRN> entries found in OFX payload.' };
  const tag = (block: string, name: string): string => {
    const match = new RegExp(`<${name}>([^<\\r\\n]+)`, 'i').exec(block);
    return match?.[1] ? unescapeXml(match[1].trim()) : '';
  };
  const transactions: Transaction[] = [];
  const seenFitIds = new Set<string>();
  for (const [index, block] of blocks.entries()) {
    const rawDate = tag(block, 'DTPOSTED').slice(0, 8);
    const date = /^\d{8}$/.test(rawDate)
      ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}` : '';
    const signedCents = tryParseZarCents(tag(block, 'TRNAMT'));
    if (!validIsoDate(date) || signedCents === null || signedCents === 0n) continue;
    const fitId = tag(block, 'FITID') || `ofx-${date}-${index}`;
    if (seenFitIds.has(fitId)) continue;
    seenFitIds.add(fitId);
    const type = tag(block, 'TRNTYPE').toUpperCase() === 'DEBIT' || signedCents < 0n ? 'expense' : 'income';
    const memo = tag(block, 'MEMO').split('|').map((part) => part.trim());
    const category = isCategory(memo[0] ?? '') ? memo[0] as Category : type === 'income' ? 'Income' : 'Other';
    transactions.push({
      id: fitId,
      date,
      description: (tag(block, 'NAME') || tag(block, 'MEMO') || 'OFX Entry').slice(0, 120),
      category,
      type,
      amountCents: signedCents < 0n ? -signedCents : signedCents,
      account: memo[1] || 'OFX Imported Account',
    });
  }
  return transactions.length > 0 ? { ok: true, transactions }
    : { ok: false, error: 'OFX entries contained no valid dates or ZAR amounts.' };
}

export function serializeMultiWorkspaceMeta(store: MultiWorkspaceStore): string {
  return JSON.stringify(store, (_key, value: unknown) => typeof value === 'bigint' ? value.toString() : value);
}

function restoreCents(value: unknown, key = ''): unknown {
  if (Array.isArray(value)) return value.map((item) => restoreCents(item));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, restoreCents(item, name)]));
  }
  if (CENT_KEYS.has(key)) {
    if (typeof value === 'string' && /^-?\d+$/.test(value)) return BigInt(value);
    return null;
  }
  return value;
}

function restorePinLock(value: unknown): PinLockConfig {
  const fallback: PinLockConfig = { enabled: false, pinHash: null, idleMinutes: 15 };
  if (!value || typeof value !== 'object') return fallback;
  const raw = value as Record<string, unknown>;
  const enabled = raw.enabled === true;
  const pinHash = typeof raw.pinHash === 'string' && /^[0-9a-f]{16}$/.test(raw.pinHash) ? raw.pinHash : null;
  const idleMinutes = typeof raw.idleMinutes === 'number' && Number.isInteger(raw.idleMinutes)
    ? Math.max(1, Math.min(120, raw.idleMinutes)) : 15;
  return { enabled: enabled && pinHash !== null, pinHash, idleMinutes };
}

export function parseMultiWorkspaceMeta(raw: string): MultiWorkspaceStore | null {
  try {
    const store = restoreCents(JSON.parse(raw)) as MultiWorkspaceStore;
    if (!store || !Array.isArray(store.workspaces) || store.workspaces.length === 0) return null;
    for (const workspace of store.workspaces) {
      const profile = workspace?.profile;
      if (!profile || typeof profile.id !== 'string' || profile.id.length === 0 ||
        typeof profile.openingBalanceCents !== 'bigint' ||
        typeof profile.assetsCents !== 'bigint' || typeof profile.liabilitiesCents !== 'bigint' ||
        !Array.isArray(workspace.goals) || !Array.isArray(workspace.bills)) return null;
      if (workspace.goals.some((item) => typeof item.targetCents !== 'bigint' || typeof item.currentCents !== 'bigint') ||
        workspace.bills.some((item) => typeof item.amountCents !== 'bigint')) return null;
    }
    const activeWorkspaceId = typeof store.activeWorkspaceId === 'string' &&
      store.workspaces.some((item) => item.profile.id === store.activeWorkspaceId)
      ? store.activeWorkspaceId : store.workspaces[0]!.profile.id;
    const normalizedWorkspaces = store.workspaces.map((ws) => ({
      ...ws,
      taxSettings: normalizeAutoTaxSettings(ws.taxSettings, ws.profile.kind),
    }));
    return {
      activeWorkspaceId,
      workspaces: normalizedWorkspaces,
      pinLock: restorePinLock(store.pinLock),
    };
  } catch {
    return null;
  }
}

export function updateGoalById(
  goals: readonly SavingsGoal[],
  id: string,
  patch: Partial<Omit<SavingsGoal, 'id'>>,
): SavingsGoal[] {
  return goals.map((goal) => (goal.id === id ? { ...goal, ...patch } : goal));
}

export function deleteGoalById(goals: readonly SavingsGoal[], id: string): SavingsGoal[] {
  return goals.filter((goal) => goal.id !== id);
}

export function updateBillById(
  bills: readonly RecurringBill[],
  id: string,
  patch: Partial<Omit<RecurringBill, 'id'>>,
): RecurringBill[] {
  return bills.map((bill) => (bill.id === id ? { ...bill, ...patch } : bill));
}

export function deleteBillById(bills: readonly RecurringBill[], id: string): RecurringBill[] {
  return bills.filter((bill) => bill.id !== id);
}

export function deleteWorkspaceById(
  workspaces: readonly WorkspaceExtension[],
  id: string,
  activeWorkspaceId: string,
): { workspaces: WorkspaceExtension[]; activeWorkspaceId: string } | null {
  if (workspaces.length <= 1) return null;
  const target = workspaces.find((workspace) => workspace.profile.id === id);
  if (!target || id === activeWorkspaceId) return null;
  const next = workspaces.filter((workspace) => workspace.profile.id !== id);
  return { workspaces: next, activeWorkspaceId: next[0]!.profile.id };
}
