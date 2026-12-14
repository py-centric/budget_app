import { describe, expect, test } from 'bun:test';
import {
  buildCashflowForecast,
  computeMonthlyBurn,
  computeNetWorth,
  createDefaultHouseholdWorkspace,
  createDefaultMultiWorkspaceMeta,
  exportTransactionsToOfx,
  hashPinOffline,
  importTransactionsFromOfx,
  parseMultiWorkspaceMeta,
  serializeMultiWorkspaceMeta,
  splitTransaction,
  verifyPinOffline,
} from './enterprise.ts';
import { createSeedLedger } from './seed.ts';
import { monthKey } from './ledger.ts';

describe('enterprise treasury domain', () => {
  test('hashes and verifies offline PIN deterministically', () => {
    const hash = hashPinOffline('2580');
    expect(hash).toHaveLength(16);
    expect(verifyPinOffline('2580', hash)).toBe(true);
    expect(verifyPinOffline('0000', hash)).toBe(false);
  });

  test('splits a transaction with exact BigInt cent conservation', () => {
    const seed = createSeedLedger(new Date(2026, 11, 10));
    const tx = seed.transactions[1]!; // 980_000n
    const bad = splitTransaction(tx, [
      { category: 'Housing', amountCents: 500_000n, note: 'A' },
      { category: 'Utilities', amountCents: 400_000n, note: 'B' },
    ]);
    expect(bad.ok).toBe(false);

    const good = splitTransaction(tx, [
      { category: 'Housing', amountCents: 680_000n, note: 'Base rent' },
      { category: 'Utilities', amountCents: 300_000n, note: 'Water levy' },
    ]);
    expect(good.ok).toBe(true);
    if (!good.ok) return;
    expect(good.transactions).toHaveLength(2);
    expect(good.transactions[0]!.amountCents + good.transactions[1]!.amountCents).toBe(tx.amountCents);
  });

  test('computes net worth, monthly burn, and 6-month cashflow forecast in BigInt cents', () => {
    const now = new Date(2026, 11, 10);
    const ws = createDefaultHouseholdWorkspace(now);
    const seed = createSeedLedger(now);
    const nw = computeNetWorth(ws.profile, seed.transactions);
    expect(nw.netWorthCents).toBe(nw.assetsCents - nw.liabilitiesCents);

    const burn = computeMonthlyBurn(seed.transactions, monthKey(now), nw.cashCents);
    expect(burn.burnCents > 0n).toBe(true);
    expect(burn.runwayMonthsTenths > 0).toBe(true);

    const forecast = buildCashflowForecast(seed.transactions, ws.bills, monthKey(now), nw.cashCents, 6, 500);
    expect(forecast).toHaveLength(6);
    expect(forecast[5]!.endingCashCents).not.toBe(0n);
  });

  test('round-trips OFX 2.2 export and import with exact BigInt ZAR cents', () => {
    const seed = createSeedLedger(new Date(2026, 11, 10));
    const sample = seed.transactions.slice(0, 4);
    const ofx = exportTransactionsToOfx(sample, 'Mahlangu Treasury');
    expect(ofx).toContain('<CURDEF>ZAR</CURDEF>');
    const imported = importTransactionsFromOfx(ofx);
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;
    expect(imported.transactions).toHaveLength(4);
    expect(imported.transactions[0]!.amountCents).toBe(sample[0]!.amountCents);
  });

  test('serializes and restores multi-workspace metadata with BigInt precision', () => {
    const meta = createDefaultMultiWorkspaceMeta(new Date(2026, 11, 10));
    const raw = serializeMultiWorkspaceMeta(meta);
    const restored = parseMultiWorkspaceMeta(raw);
    expect(restored).not.toBeNull();
    expect(restored!.workspaces).toHaveLength(2);
    expect(restored!.workspaces[0]!.profile.openingBalanceCents).toBe(
      meta.workspaces[0]!.profile.openingBalanceCents,
    );
  });
});
