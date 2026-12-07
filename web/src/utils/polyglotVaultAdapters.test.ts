import { describe, expect, test } from 'bun:test';
import { DEFAULT_SA_PREPAID_BLOCKS } from '../domain/utilities.ts';
import type { StokvelConfig } from '../domain/stokvel.ts';
import {
  DEFAULT_IBT_TARIFF,
  VAULT_SNAPSHOT_FORMAT_VERSION,
  addVatCents,
  auditStokvelLedger,
  calculateIbtElectricityCost,
  calculateIbtPrepaidUnits,
  compareHlc,
  computePopiaBlindIndex,
  divRoundHalfEvenBigInt,
  exportVaultSnapshotV2,
  generateConsentReceipt,
  importVaultSnapshotV2,
  maskPii,
  mergeLwwRegister,
  mergeSyncDocuments,
  normalizeForBlindIndex,
  pennyPerfectSplit,
  splitVatInclusiveCents,
  toIbtTariffFromBlocks,
  verifyConsentReceipt,
  verifyConsentReceiptChain,
  type SyncDocument,
} from './polyglotVaultAdapters.ts';

describe('za_money_rs ZAR, VAT, IBT, and Stokvel adapters', () => {
  test('Banker rounding half-to-even handles positive, negative, and zero errors', () => {
    expect(divRoundHalfEvenBigInt(5n, 2n)).toBe(2n);
    expect(divRoundHalfEvenBigInt(7n, 2n)).toBe(4n);
    expect(divRoundHalfEvenBigInt(-5n, 2n)).toBe(-2n);
    expect(divRoundHalfEvenBigInt(-7n, 2n)).toBe(-4n);
    expect(divRoundHalfEvenBigInt(5n, -2n)).toBe(-2n);
    expect(divRoundHalfEvenBigInt(8n, 3n)).toBe(3n);
    expect(divRoundHalfEvenBigInt(-8n, 3n)).toBe(-3n);
    expect(divRoundHalfEvenBigInt(1n, 3n)).toBe(0n);
    expect(() => divRoundHalfEvenBigInt(10n, 0n)).toThrow(RangeError);
  });

  test('pennyPerfectSplit distributes remainder cents deterministically', () => {
    expect(pennyPerfectSplit(100n, 3)).toEqual([34n, 33n, 33n]);
    expect(pennyPerfectSplit(-100n, 3)).toEqual([-34n, -33n, -33n]);
    expect(() => pennyPerfectSplit(100n, 0)).toThrow(RangeError);
    expect(() => pennyPerfectSplit(100n, 1.5)).toThrow(RangeError);
  });

  test('15% SA VAT add and inclusive split round-trip cleanly', () => {
    const added = addVatCents(10_000n);
    expect(added).toEqual({ exclCents: 10_000n, vatCents: 1_500n, inclCents: 11_500n });

    const split = splitVatInclusiveCents(11_500n);
    expect(split).toEqual({ exclCents: 10_000n, vatCents: 1_500n, inclCents: 11_500n });

    expect(() => addVatCents(100n, -1n)).toThrow(RangeError);
    expect(() => splitVatInclusiveCents(100n, -1n)).toThrow(RangeError);
  });

  test('IBT electricity cost and prepaid unit estimation cross all 3 blocks', () => {
    const fromBlocks = toIbtTariffFromBlocks(DEFAULT_SA_PREPAID_BLOCKS);
    expect(fromBlocks.block1LimitKwhTenths).toBe(3_500n);
    expect(fromBlocks.block2LimitKwhTenths).toBe(6_000n);

    // 300 kWh prior + 400 kWh purchase -> 50 kWh B1, 250 kWh B2, 100 kWh B3
    const cost = calculateIbtElectricityCost(3_000n, 4_000n, DEFAULT_IBT_TARIFF, true);
    expect(cost.block1KwhTenths).toBe(500n);
    expect(cost.block2KwhTenths).toBe(2_500n);
    expect(cost.block3KwhTenths).toBe(1_000n);
    expect(cost.totalKwhTenths).toBe(4_000n);
    expect(cost.totalInclCents).toBe(cost.subtotalExclCents + cost.vatCents);

    const exclOnly = calculateIbtElectricityCost(7_000n, 1_000n, DEFAULT_IBT_TARIFF, false);
    expect(exclOnly.block1KwhTenths).toBe(0n);
    expect(exclOnly.block2KwhTenths).toBe(0n);
    expect(exclOnly.block3KwhTenths).toBe(1_000n);
    expect(exclOnly.vatCents).toBe(0n);

    // Prepaid Rand spend crossing blocks
    const units = calculateIbtPrepaidUnits(3_400n, 100_000n, DEFAULT_IBT_TARIFF, true);
    expect(units.block1KwhTenths).toBe(100n);
    expect(units.block2KwhTenths).toBeGreaterThan(0n);
    expect(units.totalInclCents).toBe(100_000n);

    const unitsExcl = calculateIbtPrepaidUnits(0n, 0n, DEFAULT_IBT_TARIFF, false);
    expect(unitsExcl.totalKwhTenths).toBe(0n);

    // Validation errors
    expect(() => toIbtTariffFromBlocks(DEFAULT_SA_PREPAID_BLOCKS.slice(0, 2))).toThrow(RangeError);
    expect(() =>
      toIbtTariffFromBlocks([
        { label: 'B1', upToKwhTenths: null, rateCentsPerKwh: 200n },
        { label: 'B2', upToKwhTenths: 500n, rateCentsPerKwh: 300n },
        { label: 'B3', upToKwhTenths: null, rateCentsPerKwh: 400n },
      ]),
    ).toThrow(RangeError);
    expect(() =>
      calculateIbtElectricityCost(0n, 100n, { ...DEFAULT_IBT_TARIFF, block2LimitKwhTenths: 100n }),
    ).toThrow(RangeError);
    expect(() =>
      calculateIbtElectricityCost(0n, 100n, { ...DEFAULT_IBT_TARIFF, block1RateCentsPerKwh: 0n }),
    ).toThrow(RangeError);
    expect(() => calculateIbtElectricityCost(-1n, 100n)).toThrow(RangeError);
    expect(() => calculateIbtPrepaidUnits(0n, -50n)).toThrow(RangeError);
  });

  test('auditStokvelLedger detects arrears, credits, unknown members, and balanced ledgers', () => {
    const baseCfg: StokvelConfig = {
      name: 'Ubuntu Savings',
      monthlyTargetCents: 50_000n,
      members: [
        { id: 'm1', name: 'Thabo', phone: '+27820000001', rotationOrder: 1, joinedAt: '2026-01-01' },
        { id: 'm2', name: 'Naledi', phone: '+27820000002', rotationOrder: 2, joinedAt: '2026-01-01' },
      ],
      contributions: [
        { id: 'c1', memberId: 'm1', month: '2026-01', amountCents: 60_000n, paidAt: '2026-01-05' },
        { id: 'c2', memberId: 'm2', month: '2026-01', amountCents: 30_000n, paidAt: '2026-01-06' },
        { id: 'c3', memberId: 'ghost', month: '2026-01', amountCents: 5_000n, paidAt: '2026-01-07' },
      ],
    };

    const report = auditStokvelLedger(baseCfg, 1);
    expect(report.isBalanced).toBe(false);
    expect(report.totalExpectedCents).toBe(100_000n);
    expect(report.totalCollectedCents).toBe(90_000n);
    expect(report.totalArrearsCents).toBe(20_000n);
    expect(report.totalCreditsCents).toBe(10_000n);
    expect(report.unknownMemberIds).toEqual(['ghost']);

    const balanced = auditStokvelLedger(
      {
        ...baseCfg,
        contributions: [
          { id: 'c1', memberId: 'm1', month: '2026-01', amountCents: 50_000n, paidAt: '2026-01-05' },
          { id: 'c2', memberId: 'm2', month: '2026-01', amountCents: 50_000n, paidAt: '2026-01-06' },
        ],
      },
      1,
    );
    expect(balanced.isBalanced).toBe(true);

    expect(() => auditStokvelLedger({ ...baseCfg, members: [] }, 1)).toThrow(RangeError);
    expect(() => auditStokvelLedger({ ...baseCfg, monthlyTargetCents: 0n }, 1)).toThrow(RangeError);
    expect(() => auditStokvelLedger(baseCfg, -1)).toThrow(RangeError);
    expect(() =>
      auditStokvelLedger(
        {
          ...baseCfg,
          contributions: [
            { id: 'bad', memberId: 'm1', month: '2026-01', amountCents: -10n, paidAt: '2026-01-01' },
          ],
        },
        1,
      ),
    ).toThrow(RangeError);
  });
});

describe('sync_core_rs CRDT merge and VaultSnapshot v2 export/import', () => {
  test('HLC comparison and LWW register merge are commutative and deterministic', () => {
    const t1 = { physical_ms: 1000, logical: 0, node_id: 'a' };
    const t2 = { physical_ms: 1000, logical: 1, node_id: 'a' };
    const t3 = { physical_ms: 1000, logical: 1, node_id: 'b' };
    const t4 = { physical_ms: 2000, logical: 0, node_id: 'a' };

    expect(compareHlc(t1, t2)).toBe(-1);
    expect(compareHlc(t2, t1)).toBe(1);
    expect(compareHlc(t2, t3)).toBe(-1);
    expect(compareHlc(t3, t4)).toBe(-1);
    expect(compareHlc(t4, t4)).toBe(0);

    const rA = { value: 'alpha', timestamp: t1 };
    const rZ = { value: 'zebra', timestamp: t1 };
    expect(mergeLwwRegister(rA, rZ).value).toBe('zebra');
    expect(mergeLwwRegister(rZ, rA).value).toBe('zebra');
    expect(mergeLwwRegister({ value: 'old', timestamp: t1 }, { value: 'new', timestamp: t2 }).value).toBe('new');
    expect(mergeLwwRegister({ value: 'new', timestamp: t2 }, { value: 'old', timestamp: t1 }).value).toBe('new');
  });

  test('SyncDocument merge and VaultSnapshot v2 export/import verify dual SHA-256 digests', async () => {
    const docA: SyncDocument = {
      doc_id: 'budget-vault-01',
      map: {
        entries: {
          currency: { value: 'ZAR', timestamp: { physical_ms: 100, logical: 0, node_id: 'dev-a' } },
          theme: { value: 'light', timestamp: { physical_ms: 100, logical: 0, node_id: 'dev-a' } },
        },
      },
      sets: {
        tags: {
          adds: { offline: ['dev-a:100:0'] },
          removes: [],
        },
      },
    };
    const docB: SyncDocument = {
      doc_id: 'budget-vault-01',
      map: {
        entries: {
          theme: { value: 'dark', timestamp: { physical_ms: 105, logical: 0, node_id: 'dev-b' } },
          locale: { value: 'en-ZA', timestamp: { physical_ms: 106, logical: 0, node_id: 'dev-b' } },
        },
      },
      sets: {
        tags: {
          adds: { stokvel: ['dev-b:106:0'] },
          removes: ['dev-a:100:0'],
        },
      },
    };

    const ab = mergeSyncDocuments(docA, docB);
    const ba = mergeSyncDocuments(docB, docA);
    expect(ab).toEqual(ba);
    expect(ab.map.entries.theme?.value).toBe('dark');
    expect(ab.sets.tags?.adds.stokvel).toEqual(['dev-b:106:0']);

    expect(() => mergeSyncDocuments(docA, { ...docB, doc_id: 'other' })).toThrow();

    const json = await exportVaultSnapshotV2(ab, 1_765_000_000_000);
    const imported = await importVaultSnapshotV2(json);
    expect(imported.format_version).toBe(VAULT_SNAPSHOT_FORMAT_VERSION);
    expect(imported.document).toEqual(ab);

    // Tamper & validation checks
    await expect(importVaultSnapshotV2('not-json')).rejects.toThrow();
    const rawObj = JSON.parse(json) as Record<string, unknown>;
    await expect(importVaultSnapshotV2(JSON.stringify({ ...rawObj, format_version: 99 }))).rejects.toThrow();
    await expect(importVaultSnapshotV2(JSON.stringify({ ...rawObj, doc_id: 'wrong' }))).rejects.toThrow();
    await expect(importVaultSnapshotV2(JSON.stringify({ ...rawObj, state_digest: undefined }))).rejects.toThrow();
    await expect(importVaultSnapshotV2(json.replace('en-ZA', 'en-US'))).rejects.toThrow();
    await expect(
      importVaultSnapshotV2(JSON.stringify({ ...rawObj, checksum_sha256: '0000' })),
    ).rejects.toThrow();
  });
});

describe('crypto_vault_rs POPIA blind index, consent receipt chain, and PII masking', () => {
  test('POPIA blind index normalizes whitespace/case and rejects empty inputs', async () => {
    expect(normalizeForBlindIndex('  Thabo   MBEKI\t ')).toBe('thabo mbeki');
    const idx1 = await computePopiaBlindIndex('  Alice@Example.CO.ZA ', 'local-pepper-v1');
    const idx2 = await computePopiaBlindIndex('alice@example.co.za', 'local-pepper-v1');
    const idx3 = await computePopiaBlindIndex('bob@example.co.za', 'local-pepper-v1');
    expect(idx1.length).toBe(64);
    expect(idx1).toBe(idx2);
    expect(idx1).not.toBe(idx3);

    await expect(computePopiaBlindIndex('alice@example.com', '')).rejects.toThrow(RangeError);
    await expect(computePopiaBlindIndex('   ', 'pepper')).rejects.toThrow(RangeError);
  });

  test('POPIA consent receipts generate, verify, chain, and detect tampering', async () => {
    const signingKey = 'offline-vault-audit-key';
    const subjectIdx = await computePopiaBlindIndex('member@stokvel.co.za', 'pepper');

    const r1 = await generateConsentReceipt(
      {
        receipt_id: 'rcpt-001',
        tenant_id: 'budget-local-vault',
        subject_blind_index: subjectIdx,
        purpose: 'stokvel_ledger_offline_storage',
        legal_basis: 'POPIA Section 11(1)(a)',
        action: 'grant',
        timestamp_utc: '2026-12-07T23:50:00Z',
        previous_hash: null,
        metadata_canonical: '{"mode":"offline"}',
      },
      signingKey,
    );
    expect(await verifyConsentReceipt(r1, signingKey)).toBe(true);
    expect(await verifyConsentReceipt(r1, 'wrong-key')).toBe(false);
    expect(await verifyConsentReceipt(r1, null)).toBe(true);

    const r2 = await generateConsentReceipt(
      {
        receipt_id: 'rcpt-002',
        tenant_id: 'budget-local-vault',
        subject_blind_index: subjectIdx,
        purpose: 'stokvel_ledger_offline_storage',
        legal_basis: 'POPIA Section 11(2)(b)',
        action: 'withdraw',
        timestamp_utc: '2026-12-07T23:55:00Z',
        previous_hash: r1.sha256_hash,
      },
      signingKey,
    );
    expect(await verifyConsentReceiptChain([r1, r2], signingKey)).toBe(true);
    expect(await verifyConsentReceiptChain([r1, { ...r2, previous_hash: 'bad' }], signingKey)).toBe(false);
    expect(await verifyConsentReceiptChain([r1, { ...r2, purpose: 'tampered' }], signingKey)).toBe(false);
    expect(await verifyConsentReceipt({ ...r1, schema_version: 2 }, signingKey)).toBe(false);

    // Unsigned receipt rejected if signingKey required
    const unsigned = await generateConsentReceipt({
      receipt_id: 'rcpt-003',
      tenant_id: 'budget-local-vault',
      subject_blind_index: subjectIdx,
      purpose: 'export',
      legal_basis: 'POPIA Section 23',
      action: 'access_request',
      timestamp_utc: '2026-12-07T23:59:00Z',
    });
    expect(await verifyConsentReceipt(unsigned)).toBe(true);
    expect(await verifyConsentReceipt(unsigned, signingKey)).toBe(false);

    // Validation errors
    await expect(
      generateConsentReceipt({
        receipt_id: '  ',
        tenant_id: 't',
        subject_blind_index: 's',
        purpose: 'p',
        legal_basis: 'l',
        action: 'grant',
        timestamp_utc: '2026-12-07T00:00:00Z',
      }),
    ).rejects.toThrow(RangeError);
    await expect(
      generateConsentReceipt(
        {
          receipt_id: 'r',
          tenant_id: 't',
          subject_blind_index: 's',
          purpose: 'p',
          legal_basis: 'l',
          action: 'grant',
          timestamp_utc: '2026-12-07T00:00:00Z',
        },
        '',
      ),
    ).rejects.toThrow(RangeError);
    await expect(verifyConsentReceipt(r1, '')).rejects.toThrow(RangeError);
  });

  test('maskPii covers all PII kinds and short/empty edge cases', () => {
    expect(maskPii('', 'generic')).toBe('');
    expect(maskPii('alice@example.com', 'email')).toBe('a***e@example.com');
    expect(maskPii('a@x.com', 'email')).toBe('*@x.com');
    expect(maskPii('ab@x.com', 'email')).toBe('a*@x.com');
    expect(maskPii('@x.com', 'email')).toBe('@x.com');
    expect(maskPii('plain', 'email')).toBe('p***n');
    expect(maskPii('+27821234567', 'phone')).toBe('********4567');
    expect(maskPii('1234', 'phone')).toBe('****');
    expect(maskPii('9001015009087', 'national_id')).toBe('90********087');
    expect(maskPii('12345', 'national_id')).toBe('*****');
    expect(maskPii('4111 1111 1111 4242', 'card_number')).toBe('****-****-****-4242');
    expect(maskPii('42', 'card_number')).toBe('****');
    expect(maskPii('Thabo', 'generic')).toBe('T***o');
  });
});
