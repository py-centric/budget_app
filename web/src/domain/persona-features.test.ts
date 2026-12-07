import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { centsToDecimalString, parseStrictBigIntCents } from './money.ts';
import {
  buildMemberContributionLedger,
  moveMemberRotation,
  recordStokvelPayout,
  summarizeStokvel,
  type StokvelConfig,
} from './stokvel.ts';
import {
  calculatePrepaidPurchase,
  createPrepaidTopUp,
  DEFAULT_SA_PREPAID_BLOCKS,
  formatKwhTenths,
  recommendedLoadSheddingReserveCents,
  summarizeUtilitiesMonth,
  type UtilityTrackerConfig,
} from './utilities.ts';
import {
  exportTransactionsToCsv,
  importTransactionsFromCsv,
  parseVaultFromJson,
  serializeVaultToJson,
} from './vault-io.ts';
import { createSeedLedger } from './seed.ts';

describe('money bigint serialization helpers', () => {
  test('formats bigint cents to decimal strings without float drift', () => {
    expect(centsToDecimalString(0n)).toBe('0.00');
    expect(centsToDecimalString(5n)).toBe('0.05');
    expect(centsToDecimalString(123_456_789_012_345_678n)).toBe('1234567890123456.78');
    expect(centsToDecimalString(-99n)).toBe('-0.99');
  });

  test('strictly parses integer cent strings and rejects floats', () => {
    expect(parseStrictBigIntCents('100000')).toBe(100_000n);
    expect(parseStrictBigIntCents('-500')).toBe(-500n);
    expect(parseStrictBigIntCents('12.34')).toBeNull();
    expect(parseStrictBigIntCents('1e5')).toBeNull();
    expect(parseStrictBigIntCents(123)).toBeNull();
  });
});

describe('stokvel contribution ledger, rotation order and payouts', () => {
  const base: StokvelConfig = {
    name: 'Mamelodi Grocery Circle',
    monthlyTargetCents: 100_000n,
    members: [
      { id: 'm1', name: 'Nomsa', phone: '082 111 0001', rotationOrder: 1, joinedAt: '2026-01-01' },
      { id: 'm2', name: 'Sipho', phone: '082 111 0002', rotationOrder: 2, joinedAt: '2026-01-01' },
      { id: 'm3', name: 'Zanele', phone: '082 111 0003', rotationOrder: 3, joinedAt: '2026-01-01' },
    ],
    contributions: [
      { id: 'c1', memberId: 'm1', month: '2026-12', amountCents: 100_000n, paidAt: '2026-12-01' },
      { id: 'c2', memberId: 'm2', month: '2026-12', amountCents: 40_000n, paidAt: '2026-12-02' },
    ],
    payouts: [],
  };

  test('classifies paid, partial, and due members with exact bigint shortfalls', () => {
    const ledger = buildMemberContributionLedger(base, '2026-12');
    expect(ledger).toHaveLength(3);
    expect(ledger[0]?.status).toBe('paid');
    expect(ledger[0]?.shortfallCents).toBe(0n);
    expect(ledger[1]?.status).toBe('partial');
    expect(ledger[1]?.shortfallCents).toBe(60_000n);
    expect(ledger[2]?.status).toBe('due');
    expect(ledger[2]?.shortfallCents).toBe(100_000n);
  });

  test('reorders rotation cleanly without losing sequential turns', () => {
    const movedUp = moveMemberRotation(base.members, 'm3', -1);
    expect(movedUp.map((m) => `${m.id}:${m.rotationOrder}`)).toEqual(['m1:1', 'm3:2', 'm2:3']);
    const clamped = moveMemberRotation(base.members, 'm1', -1);
    expect(clamped.map((m) => m.id)).toEqual(['m1', 'm2', 'm3']);
  });

  test('records payouts and computes available balance in bigint cents', () => {
    const withPayout = {
      ...base,
      payouts: recordStokvelPayout(
        base.payouts ?? [],
        { month: '2026-12', memberId: 'm1', amountCents: 100_000n, reference: 'EFT-001' },
        'p1',
      ),
    };
    const summary = summarizeStokvel(withPayout, '2026-12');
    expect(summary.potCents).toBe(140_000n);
    expect(summary.disbursedCents).toBe(100_000n);
    expect(summary.availableBalanceCents).toBe(40_000n);
  });
});

describe('prepaid electricity IBT and load-shedding tracker', () => {
  test('calculates single-block and cross-block prepaid purchases in pure BigInt', () => {
    // R 265.00 at 265c/kWh in Block 1 -> exactly 100.0 kWh (1000n tenths)
    const block1 = calculatePrepaidPurchase(26_500n, 0n, DEFAULT_SA_PREPAID_BLOCKS);
    expect(block1.totalKwhTenths).toBe(1_000n);
    expect(formatKwhTenths(block1.totalKwhTenths)).toBe('100.0 kWh');
    expect(block1.endingBlockLabel).toBe('Block 1 (0-350 kWh)');
    expect(block1.remainingInBlockKwhTenths).toBe(2_500n);

    // Starting at 340.0 kWh (3400n), buying R 59.00 (5900n):
    // 10.0 kWh in Block 1 = 2650n cents; remaining 3250n cents in Block 2 @ 325c/kWh = 10.0 kWh
    const split = calculatePrepaidPurchase(5_900n, 3_400n, DEFAULT_SA_PREPAID_BLOCKS);
    expect(split.allocations).toHaveLength(2);
    expect(split.allocations[0]?.kwhTenths).toBe(100n);
    expect(split.allocations[1]?.kwhTenths).toBe(100n);
    expect(split.totalKwhTenths).toBe(200n);
    expect(split.endingBlockLabel).toBe('Block 2 (350-600 kWh)');
  });

  test('computes load-shedding stage reserve target and monthly summary', () => {
    const config: UtilityTrackerConfig = {
      meterNumber: '0423-1111-222',
      monthlyElectricityBudgetCents: 150_000n,
      tariffBlocks: DEFAULT_SA_PREPAID_BLOCKS.map((b) => ({ ...b })),
      topUps: [],
      loadSheddingStage: 4,
      baseBackupReserveCents: 40_000n,
      perStageReserveCents: 15_000n,
      fundedReserveCents: 60_000n,
    };
    expect(recommendedLoadSheddingReserveCents(config)).toBe(100_000n);
    const topUp = createPrepaidTopUp(config, { date: '2026-12-05', amountCents: 53_000n, tokenLast4: '7788' }, 'e1');
    expect(topUp.kwhTenths).toBe(2_000n);
    const summary = summarizeUtilitiesMonth({ ...config, topUps: [topUp] }, '2026-12');
    expect(summary.spentCents).toBe(53_000n);
    expect(summary.remainingBudgetCents).toBe(97_000n);
    expect(summary.totalKwhTenths).toBe(2_000n);
    expect(summary.reserveGapCents).toBe(40_000n);
  });
});

describe('offline JSON and CSV vault backup and restore', () => {
  test('round-trips full vault JSON with BigInt precision and checksum verification', () => {
    const seed = createSeedLedger(new Date(2026, 11, 7));
    const json = serializeVaultToJson(seed, '2026-12-07T12:00:00.000Z');
    const restored = parseVaultFromJson(json);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.state.transactions).toHaveLength(seed.transactions.length);
    expect(restored.state.transactions[0]?.amountCents).toBe(seed.transactions[0]?.amountCents);
    expect(restored.state.stokvel.payouts).toHaveLength(2);
    expect(restored.state.utilities.topUps).toHaveLength(2);

    // Tampering with JSON must fail checksum verification
    const tampered = json.replace('3250000', '9999999');
    const failed = parseVaultFromJson(tampered);
    expect(failed.ok).toBe(false);
  });

  test('exports and re-imports CSV with BigInt cents and quoted fields', () => {
    const seed = createSeedLedger(new Date(2026, 11, 7));
    const csv = exportTransactionsToCsv([
      {
        id: 't1',
        date: '2026-12-07',
        description: 'Spaza, bread & "milk"',
        category: 'Groceries',
        type: 'expense',
        amountCents: 12_345n,
        account: 'Cash',
      },
      ...seed.transactions.slice(0, 2),
    ]);
    expect(csv).toContain('"123.45","12345"');
    const imported = importTransactionsFromCsv(csv);
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;
    expect(imported.transactions).toHaveLength(3);
    expect(imported.transactions[0]?.description).toBe('Spaza, bread & "milk"');
    expect(imported.transactions[0]?.amountCents).toBe(12_345n);
  });
});

describe('strict offline vault security invariants', () => {
  test('enforces connect-src none in index.html and vite.config.ts with zero network API calls in web/src', () => {
    const webRoot = resolve(import.meta.dir, '../..');
    const indexHtml = readFileSync(join(webRoot, 'index.html'), 'utf8');
    const viteConfig = readFileSync(join(webRoot, 'vite.config.ts'), 'utf8');
    expect(indexHtml).toContain("connect-src 'none'");
    expect(viteConfig).toContain("connect-src 'none'");

    const srcFiles: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) walk(full);
        else if (full.endsWith('.ts') && !full.endsWith('.test.ts')) srcFiles.push(full);
      }
    };
    walk(join(webRoot, 'src'));

    const forbidden = /\b(fetch\s*\(|XMLHttpRequest|WebSocket|EventSource|navigator\.sendBeacon)\b/;
    for (const file of srcFiles) {
      const content = readFileSync(file, 'utf8');
      expect(forbidden.test(content)).toBe(false);
    }
  });
});
