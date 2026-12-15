/**
 * Polyglot Vault Adapters for PyCentric Budget (strict offline connect-src 'none').
 *
 * Aligns budget_app's browser/desktop TypeScript layer with L1 Rust core crates:
 * 1. za_money_rs (Banker's rounding, penny-perfect splits, 15% SA VAT, IBT electricity, Stokvel audit)
 * 2. sync_core_rs (Deterministic HLC/CRDT merge & dual-SHA256 VaultSnapshot v2 export/import)
 * 3. crypto_vault_rs (POPIA normalized HMAC-SHA256 blind index, chained consent receipts, PII masking)
 *
 * Zero network calls: uses only pure BigInt arithmetic and local Web Crypto (`crypto.subtle`).
 */

import type { StokvelConfig } from '../domain/stokvel.ts';
import type { TariffBlock } from '../domain/utilities.ts';

// ---------------------------------------------------------------------------
// 1. za_money_rs alignment: ZAR cents, VAT, IBT Electricity, Stokvel Audit
// ---------------------------------------------------------------------------

export const BPS_SCALE = 10_000n;
export const SA_VAT_RATE_BPS = 1_500n;

export interface VatBreakdown {
  readonly exclCents: bigint;
  readonly vatCents: bigint;
  readonly inclCents: bigint;
}

export interface IbtTariffConfig {
  readonly block1LimitKwhTenths: bigint;
  readonly block2LimitKwhTenths: bigint;
  readonly block1RateCentsPerKwh: bigint;
  readonly block2RateCentsPerKwh: bigint;
  readonly block3RateCentsPerKwh: bigint;
}

export const DEFAULT_IBT_TARIFF: IbtTariffConfig = {
  block1LimitKwhTenths: 3_500n,
  block2LimitKwhTenths: 6_000n,
  block1RateCentsPerKwh: 225n,
  block2RateCentsPerKwh: 285n,
  block3RateCentsPerKwh: 345n,
};

export interface IbtElectricityBreakdown {
  readonly block1KwhTenths: bigint;
  readonly block2KwhTenths: bigint;
  readonly block3KwhTenths: bigint;
  readonly totalKwhTenths: bigint;
  readonly block1CostExclCents: bigint;
  readonly block2CostExclCents: bigint;
  readonly block3CostExclCents: bigint;
  readonly subtotalExclCents: bigint;
  readonly vatCents: bigint;
  readonly totalInclCents: bigint;
}

export interface StokvelMemberAudit {
  readonly memberId: string;
  readonly memberName: string;
  readonly expectedCents: bigint;
  readonly actualCents: bigint;
  readonly arrearsCents: bigint;
  readonly creditCents: bigint;
}

export interface StokvelAuditReport {
  readonly completedCycles: number;
  readonly totalExpectedCents: bigint;
  readonly totalCollectedCents: bigint;
  readonly totalArrearsCents: bigint;
  readonly totalCreditsCents: bigint;
  readonly unknownMemberIds: readonly string[];
  readonly memberStatuses: readonly StokvelMemberAudit[];
  readonly isBalanced: boolean;
}

/** Exact integer division with Banker's rounding (round half to even). */
export function divRoundHalfEvenBigInt(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) {
    throw new RangeError('Division by zero');
  }
  const num = denominator < 0n ? -numerator : numerator;
  const den = denominator < 0n ? -denominator : denominator;

  const q = num / den;
  const r = num % den;
  const absR = r < 0n ? -r : r;
  const twiceR = absR * 2n;

  if (twiceR > den) {
    return num >= 0n ? q + 1n : q - 1n;
  }
  if (twiceR === den) {
    if (q % 2n !== 0n) {
      return num >= 0n ? q + 1n : q - 1n;
    }
    return q;
  }
  return q;
}

/** Penny-perfect split into `parts` equal shares summing to `totalCents`. */
export function pennyPerfectSplit(totalCents: bigint, parts: number): bigint[] {
  if (!Number.isInteger(parts) || parts <= 0) {
    throw new RangeError('parts must be a positive integer');
  }
  const partsBig = BigInt(parts);
  const base = totalCents / partsBig;
  const rem = totalCents % partsBig;
  const step = rem >= 0n ? 1n : -1n;
  const extraCount = Number(rem < 0n ? -rem : rem);

  const out: bigint[] = [];
  for (let i = 0; i < parts; i += 1) {
    out.push(i < extraCount ? base + step : base);
  }
  return out;
}

export function addVatCents(exclCents: bigint, rateBps: bigint = SA_VAT_RATE_BPS): VatBreakdown {
  if (rateBps < 0n) {
    throw new RangeError('VAT rate basis points cannot be negative');
  }
  const vatCents = divRoundHalfEvenBigInt(exclCents * rateBps, BPS_SCALE);
  return {
    exclCents,
    vatCents,
    inclCents: exclCents + vatCents,
  };
}

export function splitVatInclusiveCents(
  inclCents: bigint,
  rateBps: bigint = SA_VAT_RATE_BPS,
): VatBreakdown {
  if (rateBps < 0n) {
    throw new RangeError('VAT rate basis points cannot be negative');
  }
  const exclCents = divRoundHalfEvenBigInt(inclCents * BPS_SCALE, BPS_SCALE + rateBps);
  const vatCents = inclCents - exclCents;
  return {
    exclCents,
    vatCents,
    inclCents,
  };
}

export function toIbtTariffFromBlocks(blocks: readonly TariffBlock[]): IbtTariffConfig {
  if (blocks.length < 3) {
    throw new RangeError('IBT tariff requires at least 3 blocks');
  }
  const b1 = blocks[0]!;
  const b2 = blocks[1]!;
  const b3 = blocks[2]!;
  if (b1.upToKwhTenths === null || b2.upToKwhTenths === null) {
    throw new RangeError('Blocks 1 and 2 must define finite upToKwhTenths limits');
  }
  return {
    block1LimitKwhTenths: b1.upToKwhTenths,
    block2LimitKwhTenths: b2.upToKwhTenths,
    block1RateCentsPerKwh: b1.rateCentsPerKwh,
    block2RateCentsPerKwh: b2.rateCentsPerKwh,
    block3RateCentsPerKwh: b3.rateCentsPerKwh,
  };
}

function validateIbtTariff(tariff: IbtTariffConfig): void {
  if (tariff.block2LimitKwhTenths < tariff.block1LimitKwhTenths) {
    throw new RangeError('block2LimitKwhTenths must be >= block1LimitKwhTenths');
  }
  if (
    tariff.block1RateCentsPerKwh <= 0n ||
    tariff.block2RateCentsPerKwh <= 0n ||
    tariff.block3RateCentsPerKwh <= 0n
  ) {
    throw new RangeError('all IBT block rates must be strictly positive');
  }
}

function costForKwhTenths(kwhTenths: bigint, rateCentsPerKwh: bigint): bigint {
  return divRoundHalfEvenBigInt(kwhTenths * rateCentsPerKwh, 10n);
}

function maxTenthsForBudget(budgetExclCents: bigint, rateCentsPerKwh: bigint): bigint {
  if (budgetExclCents <= 0n) return 0n;
  return (budgetExclCents * 10n) / rateCentsPerKwh;
}

export function calculateIbtElectricityCost(
  priorKwhTenths: bigint,
  purchaseKwhTenths: bigint,
  tariff: IbtTariffConfig = DEFAULT_IBT_TARIFF,
  includeVat: boolean = true,
): IbtElectricityBreakdown {
  validateIbtTariff(tariff);
  if (priorKwhTenths < 0n || purchaseKwhTenths < 0n) {
    throw new RangeError('kWh tenths cannot be negative');
  }

  let remaining = purchaseKwhTenths;
  let cursor = priorKwhTenths;

  const b1Cap = tariff.block1LimitKwhTenths > cursor ? tariff.block1LimitKwhTenths - cursor : 0n;
  const block1KwhTenths = remaining < b1Cap ? remaining : b1Cap;
  remaining -= block1KwhTenths;
  cursor += block1KwhTenths;

  const b2Cap = tariff.block2LimitKwhTenths > cursor ? tariff.block2LimitKwhTenths - cursor : 0n;
  const block2KwhTenths = remaining < b2Cap ? remaining : b2Cap;
  remaining -= block2KwhTenths;

  const block3KwhTenths = remaining;

  const block1CostExclCents = costForKwhTenths(block1KwhTenths, tariff.block1RateCentsPerKwh);
  const block2CostExclCents = costForKwhTenths(block2KwhTenths, tariff.block2RateCentsPerKwh);
  const block3CostExclCents = costForKwhTenths(block3KwhTenths, tariff.block3RateCentsPerKwh);
  const subtotalExclCents = block1CostExclCents + block2CostExclCents + block3CostExclCents;

  const vatBreakdown = includeVat
    ? addVatCents(subtotalExclCents)
    : { exclCents: subtotalExclCents, vatCents: 0n, inclCents: subtotalExclCents };

  return {
    block1KwhTenths,
    block2KwhTenths,
    block3KwhTenths,
    totalKwhTenths: purchaseKwhTenths,
    block1CostExclCents,
    block2CostExclCents,
    block3CostExclCents,
    subtotalExclCents,
    vatCents: vatBreakdown.vatCents,
    totalInclCents: vatBreakdown.inclCents,
  };
}

export function calculateIbtPrepaidUnits(
  priorKwhTenths: bigint,
  spendInclVatCents: bigint,
  tariff: IbtTariffConfig = DEFAULT_IBT_TARIFF,
  includeVat: boolean = true,
): IbtElectricityBreakdown {
  validateIbtTariff(tariff);
  if (priorKwhTenths < 0n || spendInclVatCents < 0n) {
    throw new RangeError('priorKwhTenths and spendInclVatCents cannot be negative');
  }

  const vatSplit = includeVat
    ? splitVatInclusiveCents(spendInclVatCents)
    : { exclCents: spendInclVatCents, vatCents: 0n, inclCents: spendInclVatCents };

  let budgetExcl = vatSplit.exclCents;
  let cursor = priorKwhTenths;

  const b1Cap = tariff.block1LimitKwhTenths > cursor ? tariff.block1LimitKwhTenths - cursor : 0n;
  const b1Max = maxTenthsForBudget(budgetExcl, tariff.block1RateCentsPerKwh);
  const block1KwhTenths = b1Cap < b1Max ? b1Cap : b1Max;
  const block1CostExclCents = costForKwhTenths(block1KwhTenths, tariff.block1RateCentsPerKwh);
  budgetExcl = budgetExcl > block1CostExclCents ? budgetExcl - block1CostExclCents : 0n;
  cursor += block1KwhTenths;

  const b2Cap = tariff.block2LimitKwhTenths > cursor ? tariff.block2LimitKwhTenths - cursor : 0n;
  const b2Max = maxTenthsForBudget(budgetExcl, tariff.block2RateCentsPerKwh);
  const block2KwhTenths = b2Cap < b2Max ? b2Cap : b2Max;
  const block2CostExclCents = costForKwhTenths(block2KwhTenths, tariff.block2RateCentsPerKwh);
  budgetExcl = budgetExcl > block2CostExclCents ? budgetExcl - block2CostExclCents : 0n;

  const block3KwhTenths = maxTenthsForBudget(budgetExcl, tariff.block3RateCentsPerKwh);
  const block3CostExclCents = costForKwhTenths(block3KwhTenths, tariff.block3RateCentsPerKwh);

  const subtotalExclCents = block1CostExclCents + block2CostExclCents + block3CostExclCents;
  return {
    block1KwhTenths,
    block2KwhTenths,
    block3KwhTenths,
    totalKwhTenths: block1KwhTenths + block2KwhTenths + block3KwhTenths,
    block1CostExclCents,
    block2CostExclCents,
    block3CostExclCents,
    subtotalExclCents,
    vatCents: vatSplit.vatCents,
    totalInclCents: spendInclVatCents,
  };
}

export function auditStokvelLedger(
  config: StokvelConfig,
  completedCycles: number,
): StokvelAuditReport {
  if (config.members.length === 0) {
    throw new RangeError('stokvel must have at least one member');
  }
  if (config.monthlyTargetCents <= 0n) {
    throw new RangeError('monthlyTargetCents must be strictly positive');
  }
  if (!Number.isInteger(completedCycles) || completedCycles < 0) {
    throw new RangeError('completedCycles must be a non-negative integer');
  }

  const expectedPerMember = config.monthlyTargetCents * BigInt(completedCycles);
  const totalExpectedCents = expectedPerMember * BigInt(config.members.length);

  const totals = new Map<string, bigint>();
  for (const m of config.members) {
    totals.set(m.id, 0n);
  }
  const unknownSet = new Set<string>();

  for (const entry of config.contributions) {
    if (entry.amountCents < 0n) {
      throw new RangeError('contribution amountCents cannot be negative');
    }
    if (totals.has(entry.memberId)) {
      totals.set(entry.memberId, (totals.get(entry.memberId) ?? 0n) + entry.amountCents);
    } else {
      unknownSet.add(entry.memberId);
    }
  }

  let totalCollectedCents = 0n;
  let totalArrearsCents = 0n;
  let totalCreditsCents = 0n;
  const memberStatuses: StokvelMemberAudit[] = [];

  for (const member of config.members) {
    const actualCents = totals.get(member.id) ?? 0n;
    totalCollectedCents += actualCents;
    const arrearsCents = actualCents < expectedPerMember ? expectedPerMember - actualCents : 0n;
    const creditCents = actualCents > expectedPerMember ? actualCents - expectedPerMember : 0n;
    totalArrearsCents += arrearsCents;
    totalCreditsCents += creditCents;
    memberStatuses.push({
      memberId: member.id,
      memberName: member.name,
      expectedCents: expectedPerMember,
      actualCents,
      arrearsCents,
      creditCents,
    });
  }

  const unknownMemberIds = Array.from(unknownSet).sort();
  const isBalanced =
    unknownMemberIds.length === 0 &&
    totalArrearsCents === 0n &&
    totalCreditsCents === 0n &&
    totalCollectedCents === totalExpectedCents;

  return {
    completedCycles,
    totalExpectedCents,
    totalCollectedCents,
    totalArrearsCents,
    totalCreditsCents,
    unknownMemberIds,
    memberStatuses,
    isBalanced,
  };
}

// ---------------------------------------------------------------------------
// 2. sync_core_rs alignment: Deterministic CRDT & VaultSnapshot v2
// ---------------------------------------------------------------------------

export const VAULT_SNAPSHOT_FORMAT_VERSION = 2;

export interface HlcTimestamp {
  readonly physical_ms: number;
  readonly logical: number;
  readonly node_id: string;
}

export interface LwwRegister<T = unknown> {
  readonly value: T;
  readonly timestamp: HlcTimestamp;
}

export interface LwwMapState {
  readonly entries: Record<string, LwwRegister<unknown | null>>;
}

export interface OrSetState {
  readonly adds: Record<string, string[]>;
  readonly removes: string[];
}

export interface SyncDocument {
  readonly doc_id: string;
  readonly map: LwwMapState;
  readonly sets: Record<string, OrSetState>;
}

export interface VaultSnapshotV2 {
  readonly format_version: number;
  readonly exported_at_ms: number;
  readonly doc_id: string;
  readonly document: SyncDocument;
  readonly state_digest: string;
  readonly checksum_sha256: string;
}

export function compareHlc(a: HlcTimestamp, b: HlcTimestamp): number {
  if (a.physical_ms !== b.physical_ms) return a.physical_ms < b.physical_ms ? -1 : 1;
  if (a.logical !== b.logical) return a.logical < b.logical ? -1 : 1;
  if (a.node_id !== b.node_id) return a.node_id < b.node_id ? -1 : 1;
  return 0;
}

export function canonicalJsonStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJsonStringify(item)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const pairs = keys
    .filter((k) => record[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonicalJsonStringify(record[k])}`);
  return `{${pairs.join(',')}}`;
}

export function mergeLwwRegister<T>(current: LwwRegister<T>, candidate: LwwRegister<T>): LwwRegister<T> {
  const cmp = compareHlc(candidate.timestamp, current.timestamp);
  if (cmp > 0) return candidate;
  if (cmp < 0) return current;
  const curJson = canonicalJsonStringify(current.value);
  const candJson = canonicalJsonStringify(candidate.value);
  return candJson > curJson ? candidate : current;
}

export function mergeSyncDocuments(a: SyncDocument, b: SyncDocument): SyncDocument {
  if (a.doc_id !== b.doc_id) {
    throw new Error(`Document ID mismatch: expected '${a.doc_id}', got '${b.doc_id}'`);
  }

  const mergedEntries: Record<string, LwwRegister<unknown | null>> = {};
  const allKeys = Array.from(new Set([...Object.keys(a.map.entries), ...Object.keys(b.map.entries)])).sort();
  for (const key of allKeys) {
    const regA = a.map.entries[key];
    const regB = b.map.entries[key];
    if (regA && regB) {
      mergedEntries[key] = mergeLwwRegister(regA, regB);
    } else if (regA) {
      mergedEntries[key] = regA;
    } else if (regB) {
      mergedEntries[key] = regB;
    }
  }

  const mergedSets: Record<string, OrSetState> = {};
  const allSetNames = Array.from(new Set([...Object.keys(a.sets), ...Object.keys(b.sets)])).sort();
  for (const setName of allSetNames) {
    const sA = a.sets[setName];
    const sB = b.sets[setName];
    const adds: Record<string, string[]> = {};
    const elemNames = Array.from(
      new Set([...(sA ? Object.keys(sA.adds) : []), ...(sB ? Object.keys(sB.adds) : [])]),
    ).sort();
    for (const elem of elemNames) {
      const tagSet = new Set<string>([...(sA?.adds[elem] ?? []), ...(sB?.adds[elem] ?? [])]);
      adds[elem] = Array.from(tagSet).sort();
    }
    const removes = Array.from(new Set<string>([...(sA?.removes ?? []), ...(sB?.removes ?? [])])).sort();
    mergedSets[setName] = { adds, removes };
  }

  return {
    doc_id: a.doc_id,
    map: { entries: mergedEntries },
    sets: mergedSets,
  };
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return bytesToHex(new Uint8Array(digest));
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const utf8Encoder = new TextEncoder();

export async function computeDocumentStateDigest(doc: SyncDocument): Promise<string> {
  return sha256Hex(utf8Encoder.encode(canonicalJsonStringify(doc)));
}

export async function exportVaultSnapshotV2(
  doc: SyncDocument,
  exportedAtMs: number = Date.now(),
): Promise<string> {
  const state_digest = await computeDocumentStateDigest(doc);
  const payload = {
    format_version: VAULT_SNAPSHOT_FORMAT_VERSION,
    exported_at_ms: exportedAtMs,
    doc_id: doc.doc_id,
    document: doc,
    state_digest,
  };
  const checksum_sha256 = await sha256Hex(utf8Encoder.encode(canonicalJsonStringify(payload)));
  const snapshot: VaultSnapshotV2 = {
    ...payload,
    checksum_sha256,
  };
  return JSON.stringify(snapshot);
}

export async function importVaultSnapshotV2(snapshotJson: string): Promise<VaultSnapshotV2> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(snapshotJson);
  } catch (err) {
    throw new Error(`Invalid snapshot JSON: ${err instanceof Error ? err.message : String(err)}`, {
      cause: err,
    });
  }

  const snap = parsed as Partial<VaultSnapshotV2>;
  if (snap.format_version !== VAULT_SNAPSHOT_FORMAT_VERSION) {
    throw new Error(`Unsupported vault snapshot format version: ${String(snap.format_version)}`);
  }
  if (!snap.document || typeof snap.doc_id !== 'string' || snap.doc_id !== snap.document.doc_id) {
    throw new Error('Vault snapshot document ID mismatch');
  }
  if (typeof snap.state_digest !== 'string' || typeof snap.checksum_sha256 !== 'string') {
    throw new Error('Vault snapshot missing integrity digests');
  }

  const expectedStateDigest = await computeDocumentStateDigest(snap.document);
  if (expectedStateDigest !== snap.state_digest) {
    throw new Error('Vault snapshot state_digest mismatch (tampered CRDT state)');
  }

  const payload = {
    format_version: snap.format_version,
    exported_at_ms: snap.exported_at_ms,
    doc_id: snap.doc_id,
    document: snap.document,
    state_digest: snap.state_digest,
  };
  const expectedChecksum = await sha256Hex(utf8Encoder.encode(canonicalJsonStringify(payload)));
  if (expectedChecksum !== snap.checksum_sha256) {
    throw new Error('Vault snapshot checksum_sha256 mismatch (tampered envelope)');
  }

  return snap as VaultSnapshotV2;
}

// ---------------------------------------------------------------------------
// 3. crypto_vault_rs alignment: POPIA Blind Index, Consent Receipt, PII Mask
// ---------------------------------------------------------------------------

export const RECEIPT_SCHEMA_VERSION = 1;
const RECEIPT_DOMAIN_SEPARATOR = 'crypto-vault-rs:consent-receipt:v1';

export type ConsentAction =
  | 'grant'
  | 'withdraw'
  | 'update'
  | 'access_request'
  | 'erasure_request';

export type PiiKind = 'email' | 'phone' | 'national_id' | 'card_number' | 'generic';

export interface ConsentReceiptInput {
  readonly receipt_id: string;
  readonly tenant_id: string;
  readonly subject_blind_index: string;
  readonly purpose: string;
  readonly legal_basis: string;
  readonly action: ConsentAction;
  readonly timestamp_utc: string;
  readonly previous_hash?: string | null;
  readonly metadata_canonical?: string | null;
}

export interface ConsentReceipt {
  readonly schema_version: number;
  readonly receipt_id: string;
  readonly tenant_id: string;
  readonly subject_blind_index: string;
  readonly purpose: string;
  readonly legal_basis: string;
  readonly action: ConsentAction;
  readonly timestamp_utc: string;
  readonly previous_hash: string | null;
  readonly metadata_canonical: string | null;
  readonly sha256_hash: string;
  readonly hmac_signature: string | null;
}

export function normalizeForBlindIndex(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

async function hmacSha256Hex(keyBytes: Uint8Array, messageBytes: Uint8Array): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, messageBytes as BufferSource);
  return bytesToHex(new Uint8Array(sig));
}

export async function computePopiaBlindIndex(
  value: string,
  pepper: string | Uint8Array,
): Promise<string> {
  const keyBytes = typeof pepper === 'string' ? utf8Encoder.encode(pepper) : pepper;
  if (keyBytes.length === 0) {
    throw new RangeError('blind index pepper must not be empty');
  }
  const normalized = normalizeForBlindIndex(value);
  if (normalized.length === 0) {
    throw new RangeError('blind index value must not be empty after normalization');
  }
  return hmacSha256Hex(keyBytes, utf8Encoder.encode(normalized));
}

function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function u64BeBytes(len: number): Uint8Array {
  const buf = new ArrayBuffer(8);
  const view = new DataView(buf);
  view.setBigUint64(0, BigInt(len), false);
  return new Uint8Array(buf);
}

function lenPrefixed(value: string): Uint8Array[] {
  const bytes = utf8Encoder.encode(value);
  return [u64BeBytes(bytes.length), bytes];
}

function optionalLenPrefixed(value: string | null | undefined): Uint8Array[] {
  if (value === null || value === undefined) {
    return [new Uint8Array([0])];
  }
  return [new Uint8Array([1]), ...lenPrefixed(value)];
}

async function computeReceiptHash(
  schemaVersion: number,
  input: ConsentReceiptInput,
): Promise<string> {
  const chunks: Uint8Array[] = [
    utf8Encoder.encode(RECEIPT_DOMAIN_SEPARATOR),
    new Uint8Array([schemaVersion]),
    ...lenPrefixed(input.receipt_id),
    ...lenPrefixed(input.tenant_id),
    ...lenPrefixed(input.subject_blind_index),
    ...lenPrefixed(input.purpose),
    ...lenPrefixed(input.legal_basis),
    ...lenPrefixed(input.action),
    ...lenPrefixed(input.timestamp_utc),
    ...optionalLenPrefixed(input.previous_hash),
    ...optionalLenPrefixed(input.metadata_canonical),
  ];
  return sha256Hex(concatBytes(chunks));
}

function constantTimeEqualStrings(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function validateRequiredField(name: string, value: string): void {
  if (value.trim().length === 0) {
    throw new RangeError(`receipt field '${name}' must not be empty`);
  }
}

export async function generateConsentReceipt(
  input: ConsentReceiptInput,
  signingKey?: string | Uint8Array | null,
): Promise<ConsentReceipt> {
  validateRequiredField('receipt_id', input.receipt_id);
  validateRequiredField('tenant_id', input.tenant_id);
  validateRequiredField('subject_blind_index', input.subject_blind_index);
  validateRequiredField('purpose', input.purpose);
  validateRequiredField('legal_basis', input.legal_basis);
  validateRequiredField('timestamp_utc', input.timestamp_utc);

  const sha256_hash = await computeReceiptHash(RECEIPT_SCHEMA_VERSION, input);

  let hmac_signature: string | null = null;
  if (signingKey !== undefined && signingKey !== null) {
    const keyBytes = typeof signingKey === 'string' ? utf8Encoder.encode(signingKey) : signingKey;
    if (keyBytes.length === 0) {
      throw new RangeError('signing key must not be empty');
    }
    const msg = concatBytes([
      utf8Encoder.encode(RECEIPT_DOMAIN_SEPARATOR),
      utf8Encoder.encode(sha256_hash),
    ]);
    hmac_signature = await hmacSha256Hex(keyBytes, msg);
  }

  return {
    schema_version: RECEIPT_SCHEMA_VERSION,
    receipt_id: input.receipt_id,
    tenant_id: input.tenant_id,
    subject_blind_index: input.subject_blind_index,
    purpose: input.purpose,
    legal_basis: input.legal_basis,
    action: input.action,
    timestamp_utc: input.timestamp_utc,
    previous_hash: input.previous_hash ?? null,
    metadata_canonical: input.metadata_canonical ?? null,
    sha256_hash,
    hmac_signature,
  };
}

export async function verifyConsentReceipt(
  receipt: ConsentReceipt,
  signingKey?: string | Uint8Array | null,
): Promise<boolean> {
  if (receipt.schema_version !== RECEIPT_SCHEMA_VERSION) {
    return false;
  }
  const expectedHash = await computeReceiptHash(receipt.schema_version, receipt);
  if (!constantTimeEqualStrings(expectedHash, receipt.sha256_hash)) {
    return false;
  }

  if (signingKey !== undefined && signingKey !== null) {
    if (receipt.hmac_signature === null) {
      return false;
    }
    const keyBytes = typeof signingKey === 'string' ? utf8Encoder.encode(signingKey) : signingKey;
    if (keyBytes.length === 0) {
      throw new RangeError('signing key must not be empty');
    }
    const msg = concatBytes([
      utf8Encoder.encode(RECEIPT_DOMAIN_SEPARATOR),
      utf8Encoder.encode(receipt.sha256_hash),
    ]);
    const expectedSig = await hmacSha256Hex(keyBytes, msg);
    return constantTimeEqualStrings(expectedSig, receipt.hmac_signature);
  }

  return true;
}

export async function verifyConsentReceiptChain(
  receipts: readonly ConsentReceipt[],
  signingKey?: string | Uint8Array | null,
): Promise<boolean> {
  for (let i = 0; i < receipts.length; i += 1) {
    const current = receipts[i]!;
    if (!(await verifyConsentReceipt(current, signingKey))) {
      return false;
    }
    if (i > 0) {
      const prevHash = receipts[i - 1]!.sha256_hash;
      if (current.previous_hash === null || !constantTimeEqualStrings(current.previous_hash, prevHash)) {
        return false;
      }
    }
  }
  return true;
}

export function maskPii(value: string, kind: PiiKind): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) return '';

  const maskEdges = (text: string, keepHead: number, keepTail: number): string => {
    const chars = Array.from(text);
    if (chars.length <= keepHead + keepTail) return '*'.repeat(chars.length);
    return (
      chars.slice(0, keepHead).join('') +
      '*'.repeat(chars.length - keepHead - keepTail) +
      chars.slice(chars.length - keepTail).join('')
    );
  };

  switch (kind) {
    case 'email': {
      const atIdx = trimmed.indexOf('@');
      if (atIdx < 0) return maskEdges(trimmed, 1, 1);
      const local = Array.from(trimmed.slice(0, atIdx));
      const domain = trimmed.slice(atIdx + 1);
      if (local.length === 0) return `@${domain}`;
      if (local.length === 1) return `*@${domain}`;
      if (local.length === 2) return `${local[0]}*@${domain}`;
      return `${local[0]}${'*'.repeat(local.length - 2)}${local[local.length - 1]}@${domain}`;
    }
    case 'phone': {
      const chars = Array.from(trimmed);
      if (chars.length <= 4) return '*'.repeat(chars.length);
      return '*'.repeat(chars.length - 4) + chars.slice(chars.length - 4).join('');
    }
    case 'national_id':
      return maskEdges(trimmed, 2, 3);
    case 'card_number': {
      const digits = trimmed.replace(/\D/g, '');
      if (digits.length <= 4) return '*'.repeat(Math.max(digits.length, 4));
      return `****-****-****-${digits.slice(-4)}`;
    }
    case 'generic':
      return maskEdges(trimmed, 1, 1);
  }
}
