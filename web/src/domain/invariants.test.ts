import { describe, expect, test } from 'bun:test';
import {
  applyBasisPoints,
  basisPointsOf,
  centsToDecimalString,
  formatZarCents,
  parseStrictBigIntCents,
  parseZarCents,
  sumCents,
  tryParseZarCents,
} from './money.ts';
import { createTransaction, summarizeMonth, validateTransaction, type Transaction } from './ledger.ts';
import {
  buildCashflowForecast,
  computeMonthlyBurn,
  computeNetWorth,
  createDefaultMultiWorkspaceStore,
  exportTransactionsToOfx,
  importTransactionsFromOfx,
  parseMultiWorkspaceMeta,
  serializeMultiWorkspaceMeta,
  splitTransaction,
  type WorkspaceProfile,
} from './enterprise.ts';
import {
  createDefaultUtilitiesConfig,
  exportTransactionsToCsv,
  importTransactionsFromCsv,
  mergeImportedTransactions,
  parseVaultFromJson,
  serializeVaultToJson,
  type VaultState,
} from './vault-io.ts';

/** Beyond Number.MAX_SAFE_INTEGER: proves no float round-trip anywhere. */
const HUGE_CENTS = 9_007_199_254_740_993n; // 2^53 + 1

const tx = (id: string, date: string, type: 'income' | 'expense', amountCents: bigint): Transaction => ({
  id,
  date,
  description: `Entry ${id}`,
  category: type === 'income' ? 'Income' : 'Groceries',
  type,
  amountCents,
  account: 'Cheque account',
});

const profile = (openingBalanceCents: bigint, assetsCents = 0n, liabilitiesCents = 0n): WorkspaceProfile => ({
  id: 'ws-test', name: 'Test Treasury', kind: 'household', currency: 'ZAR',
  openingBalanceCents, assetsCents, liabilitiesCents,
});

function minimalVault(transactions: Transaction[]): VaultState {
  return {
    transactions,
    limits: [{ category: 'Groceries', limitCents: 500_000n }],
    stokvel: {
      name: 'Test Circle',
      monthlyTargetCents: 100_000n,
      members: [{ id: 'm1', name: 'Nomsa', phone: '', rotationOrder: 1, joinedAt: '2026-01-01' }],
      contributions: [
        { id: 'c1', memberId: 'm1', month: '2026-12', amountCents: 100_000n, paidAt: '2026-12-03' },
      ],
      payouts: [],
    },
    utilities: createDefaultUtilitiesConfig(),
  };
}

describe('[INV-ZAR-CENTS] money primitives', () => {
  test('zero cents formats and parses exactly', () => {
    expect(formatZarCents(0n)).toBe('R 0.00');
    expect(formatZarCents(0n, { showCents: false })).toBe('R 0');
    expect(tryParseZarCents('0')).toBe(0n);
    expect(tryParseZarCents('R 0,00')).toBe(0n);
    expect(centsToDecimalString(0n)).toBe('0.00');
    expect(sumCents([])).toBe(0n);
  });

  test('negative amounts are handled without float conversion', () => {
    expect(formatZarCents(-1n)).toBe('-R 0.01');
    expect(formatZarCents(-123_456n)).toBe('-R 1 234.56');
    expect(tryParseZarCents('-12.34')).toBe(-1_234n);
    expect(centsToDecimalString(-1n)).toBe('-0.01');
    expect(applyBasisPoints(-100_000n, 1_500n)).toBe(-15_000n);
  });

  test('rejects float strings, excess decimals, and scientific notation', () => {
    expect(tryParseZarCents('12.345')).toBeNull();
    expect(tryParseZarCents('1e5')).toBeNull();
    expect(tryParseZarCents('12.3.4')).toBeNull();
    expect(tryParseZarCents('')).toBeNull();
    expect(tryParseZarCents('NaN')).toBeNull();
    expect(tryParseZarCents('Infinity')).toBeNull();
    expect(parseStrictBigIntCents('12.0')).toBeNull();
    expect(parseStrictBigIntCents(' 100 ')).toBe(100n);
    expect(() => parseZarCents('bogus')).toThrow();
  });

  test('keeps exact precision beyond 2^53 cents (overflow guard)', () => {
    expect(tryParseZarCents(centsToDecimalString(HUGE_CENTS))).toBe(HUGE_CENTS);
    expect(parseStrictBigIntCents(HUGE_CENTS.toString())).toBe(HUGE_CENTS);
    expect(formatZarCents(HUGE_CENTS)).toBe('R 90 071 992 547 409.93');
    expect(sumCents([HUGE_CENTS, HUGE_CENTS])).toBe(HUGE_CENTS * 2n);
    expect(Number.isSafeInteger(Number(HUGE_CENTS))).toBe(false);
  });

  test('basis point helpers guard zero denominators', () => {
    expect(basisPointsOf(50n, 0n)).toBe(0);
    expect(basisPointsOf(50n, 200n)).toBe(2_500);
    expect(applyBasisPoints(1n, 5_000n)).toBe(1n); // half-up rounding keeps 1 cent
    expect(applyBasisPoints(0n, 1_500n)).toBe(0n);
  });
});

describe('[INV-ZAR-CENTS] ledger zero and negative guards', () => {
  test('empty month summarises to exact zero cents', () => {
    const summary = summarizeMonth([], '2026-12', [{ category: 'Groceries', limitCents: 100_000n }]);
    expect(summary.incomeCents).toBe(0n);
    expect(summary.expenseCents).toBe(0n);
    expect(summary.netCents).toBe(0n);
    expect(summary.savingsRateBasisPoints).toBe(0);
    expect(summary.budgetRows[0]?.remainingCents).toBe(100_000n);
    expect(summary.budgetRows[0]?.usedBasisPoints).toBe(0);
  });

  test('zero income never divides by zero and overspend goes negative', () => {
    const summary = summarizeMonth(
      [tx('e1', '2026-12-05', 'expense', 150_000n)],
      '2026-12',
      [{ category: 'Groceries', limitCents: 100_000n }],
    );
    expect(summary.savingsRateBasisPoints).toBe(0);
    expect(summary.budgetRows[0]?.over).toBe(true);
    expect(summary.budgetRows[0]?.remainingCents).toBe(-50_000n);
  });

  test('validation rejects zero and negative drafts; createTransaction normalises sign', () => {
    expect(validateTransaction({ date: '2026-12-01', description: 'Zero', amountCents: 0n }).length).toBe(1);
    expect(validateTransaction({ date: '2026-12-01', description: 'Neg', amountCents: -5n }).length).toBe(1);
    const created = createTransaction({
      date: '2026-12-01', description: 'Refund', category: 'Groceries',
      type: 'expense', amountCents: -250n, account: 'Cash',
    }, 'tx-neg');
    expect(created.amountCents).toBe(250n);
  });
});

describe('[INV-ZAR-CENTS] enterprise splits, net worth, burn, forecast', () => {
  test('split rejects zero, negative, single-line, and mismatched cent lines', () => {
    const original = tx('orig', '2026-12-01', 'expense', 980_000n);
    expect(splitTransaction(original, [{ category: 'Housing', amountCents: 980_000n, note: '' }]).ok).toBe(false);
    expect(splitTransaction(original, [
      { category: 'Housing', amountCents: 0n, note: '' },
      { category: 'Utilities', amountCents: 980_000n, note: '' },
    ]).ok).toBe(false);
    expect(splitTransaction(original, [
      { category: 'Housing', amountCents: -100n, note: '' },
      { category: 'Utilities', amountCents: 980_100n, note: '' },
    ]).ok).toBe(false);
    expect(splitTransaction(original, [
      { category: 'Housing', amountCents: 500_000n, note: '' },
      { category: 'Utilities', amountCents: 400_000n, note: '' },
    ]).ok).toBe(false);
  });

  test('odd-cent split conserves every cent', () => {
    const original = tx('odd', '2026-12-01', 'expense', 101n);
    const res = splitTransaction(original, [
      { category: 'Housing', amountCents: 50n, note: 'a' },
      { category: 'Utilities', amountCents: 51n, note: 'b' },
    ]);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(sumCents(res.transactions.map((t) => t.amountCents))).toBe(101n);
    expect(res.transactions[0]!.id).toBe('odd-split-1');
  });

  test('net worth handles zero activity and negative cash as liability', () => {
    const zero = computeNetWorth(profile(0n), []);
    expect(zero.cashCents).toBe(0n);
    expect(zero.netWorthCents).toBe(0n);
    const overdraft = computeNetWorth(profile(1_000n, 50_000n, 20_000n), [
      tx('e1', '2026-12-01', 'expense', 5_000n),
    ]);
    expect(overdraft.cashCents).toBe(-4_000n);
    expect(overdraft.assetsCents).toBe(50_000n);
    expect(overdraft.liabilitiesCents).toBe(24_000n);
    expect(overdraft.netWorthCents).toBe(26_000n);
  });

  test('burn and runway guard zero burn and zero cash', () => {
    const noBurn = computeMonthlyBurn([], '2026-12', 100_000n);
    expect(noBurn.burnCents).toBe(0n);
    expect(noBurn.avgDailyBurnCents).toBe(0n);
    expect(noBurn.runwayMonthsTenths).toBe(999);
    const noCash = computeMonthlyBurn([tx('e1', '2026-12-01', 'expense', 100n)], '2026-12', 0n);
    expect(noCash.runwayMonthsTenths).toBe(0);
    const exact = computeMonthlyBurn([tx('e1', '2026-12-01', 'expense', 30_000n)], '2026-12', 90_000n);
    expect(exact.runwayMonthsTenths).toBe(30); // 3.0 months in tenths
  });

  test('forecast guards zero/negative/NaN month counts and stays in BigInt cents', () => {
    const bills = [{
      id: 'b1', name: 'Quarterly levy', category: 'Other' as const, amountCents: 90_000n,
      dayOfMonth: 1, account: 'Cheque account', frequency: 'quarterly' as const,
      autopay: false, lastPaidMonth: null,
    }];
    const rows = [
      tx('i1', '2026-11-01', 'income', 300_000n),
      tx('i2', '2026-12-01', 'income', 300_000n),
      tx('e1', '2026-11-05', 'expense', 100_000n),
      tx('e2', '2026-12-05', 'expense', 100_000n),
    ];
    expect(buildCashflowForecast(rows, bills, '2026-12', 0n, 0)).toHaveLength(0);
    expect(buildCashflowForecast(rows, bills, '2026-12', 0n, -3)).toHaveLength(0);
    expect(buildCashflowForecast(rows, bills, '2026-12', 0n, Number.NaN)).toHaveLength(0);
    const points = buildCashflowForecast(rows, bills, '2026-12', 1_000_000n, 3, 1_000);
    expect(points).toHaveLength(3);
    expect(points[0]!.projectedIncomeCents).toBe(300_000n);
    // recurring 90_000n quarterly -> 30_000n/month; baseline expense 100_000n dominates.
    expect(points[0]!.recurringBillsCents).toBe(30_000n);
    // +10% stress on 100_000n = 110_000n exactly.
    expect(points[0]!.projectedExpenseCents).toBe(110_000n);
    expect(points[0]!.netCents).toBe(190_000n);
    expect(points[2]!.endingCashCents).toBe(1_000_000n + 190_000n * 3n);
    for (const p of points) {
      expect(typeof p.endingCashCents).toBe('bigint');
      expect(typeof p.netCents).toBe('bigint');
    }
  });

  test('forecast survives starting cash beyond 2^53 cents', () => {
    const points = buildCashflowForecast([], [], '2026-12', HUGE_CENTS, 2);
    expect(points[1]!.endingCashCents).toBe(HUGE_CENTS);
  });
});

describe('[INV-ZAR-CENTS] OFX import guards', () => {
  test('skips zero amounts, invalid dates, and duplicate FITIDs', () => {
    const ofx = [
      '<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>',
      '<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20261201000000</DTPOSTED><TRNAMT>-100.00</TRNAMT><FITID>dup-1</FITID><NAME>First</NAME></STMTTRN>',
      '<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20261201000000</DTPOSTED><TRNAMT>-100.00</TRNAMT><FITID>dup-1</FITID><NAME>Duplicate</NAME></STMTTRN>',
      '<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20261201000000</DTPOSTED><TRNAMT>0.00</TRNAMT><FITID>zero-1</FITID><NAME>Zero</NAME></STMTTRN>',
      '<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>notadate</DTPOSTED><TRNAMT>-5.00</TRNAMT><FITID>bad-date</FITID><NAME>Bad date</NAME></STMTTRN>',
      '<STMTTRN><TRNTYPE>CREDIT</TRNTYPE><DTPOSTED>20261202000000</DTPOSTED><TRNAMT>25.50</TRNAMT><FITID>ok-2</FITID><NAME>Second</NAME></STMTTRN>',
      '</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>',
    ].join('\n');
    const res = importTransactionsFromOfx(ofx);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.transactions).toHaveLength(2);
    expect(res.transactions[0]!.id).toBe('dup-1');
    expect(res.transactions[0]!.amountCents).toBe(10_000n);
    expect(res.transactions[0]!.type).toBe('expense');
    expect(res.transactions[1]!.amountCents).toBe(2_550n);
  });

  test('round-trips amounts beyond 2^53 cents without float drift', () => {
    const source = [tx('huge', '2026-12-01', 'income', HUGE_CENTS)];
    const ofx = exportTransactionsToOfx(source);
    expect(ofx).toContain(`<TRNAMT>${centsToDecimalString(HUGE_CENTS)}</TRNAMT>`);
    const res = importTransactionsFromOfx(ofx);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.transactions[0]!.amountCents).toBe(HUGE_CENTS);
  });

  test('rejects payloads with no valid entries', () => {
    expect(importTransactionsFromOfx('<OFX></OFX>').ok).toBe(false);
    const allBad = importTransactionsFromOfx(
      '<STMTTRN><DTPOSTED>20261201</DTPOSTED><TRNAMT>abc</TRNAMT><FITID>x</FITID></STMTTRN>',
    );
    expect(allBad.ok).toBe(false);
  });
});

describe('[INV-ZAR-CENTS] vault JSON restore hardening', () => {
  test('round-trips huge cents exactly through serialize and restore', () => {
    const vault = minimalVault([tx('huge', '2026-12-01', 'expense', HUGE_CENTS)]);
    const json = serializeVaultToJson(vault, '2026-12-13T12:00:00.000Z');
    expect(json).toContain(HUGE_CENTS.toString());
    const restored = parseVaultFromJson(json);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.state.transactions[0]!.amountCents).toBe(HUGE_CENTS);
  });

  test('rejects corrupt, truncated, and non-object JSON', () => {
    expect(parseVaultFromJson('{"transactions": ').ok).toBe(false);
    expect(parseVaultFromJson('null').ok).toBe(false);
    expect(parseVaultFromJson('[]').ok).toBe(false);
    expect(parseVaultFromJson('{"random": true}').ok).toBe(false);
    const truncated = serializeVaultToJson(minimalVault([tx('t1', '2026-12-01', 'expense', 100n)]));
    const cut = parseVaultFromJson(truncated.slice(0, Math.floor(truncated.length / 2)));
    expect(cut.ok).toBe(false);
  });

  test('detects checksum tampering of money fields', () => {
    const json = serializeVaultToJson(minimalVault([tx('t1', '2026-12-01', 'expense', 3_250_000n)]));
    const tampered = json.replace('"3250000"', '"9999999"');
    const res = parseVaultFromJson(tampered);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.errors.join(' ')).toContain('checksum');
  });

  test('rejects negative and float cent strings in every money column', () => {
    const base = minimalVault([tx('t1', '2026-12-01', 'expense', 100n)]);
    const negative = serializeVaultToJson(base).replace('"100"', '"-100"');
    expect(parseVaultFromJson(negative).ok).toBe(false);
    const floaty = serializeVaultToJson(base).replace('"100"', '"12.5"');
    expect(parseVaultFromJson(floaty).ok).toBe(false);
    const exponent = serializeVaultToJson(base).replace('"100"', '"1e2"');
    expect(parseVaultFromJson(exponent).ok).toBe(false);
  });

  test('deduplicates restored transaction IDs, limit categories, contribution and payout IDs', () => {
    const vault = minimalVault([
      tx('dup', '2026-12-01', 'expense', 100n),
      tx('dup', '2026-12-02', 'expense', 200n),
      tx('unique', '2026-12-03', 'expense', 300n),
    ]);
    vault.limits = [
      { category: 'Groceries', limitCents: 500_000n },
      { category: 'Groceries', limitCents: 900_000n },
    ];
    vault.stokvel.contributions = [
      { id: 'c1', memberId: 'm1', month: '2026-12', amountCents: 100_000n, paidAt: '2026-12-03' },
      { id: 'c1', memberId: 'm1', month: '2026-12', amountCents: 100_000n, paidAt: '2026-12-03' },
    ];
    vault.stokvel.payouts = [
      { id: 'p1', month: '2026-12', memberId: 'm1', amountCents: 100_000n, paidAt: '2026-12-05', reference: 'EFT' },
      { id: 'p1', month: '2026-12', memberId: 'm1', amountCents: 100_000n, paidAt: '2026-12-05', reference: 'EFT' },
    ];
    const restored = parseVaultFromJson(serializeVaultToJson(vault));
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.state.transactions.map((t) => t.id)).toEqual(['dup', 'unique']);
    expect(restored.state.transactions[0]!.amountCents).toBe(100n); // first wins
    expect(restored.state.limits).toHaveLength(1);
    expect(restored.state.stokvel.contributions).toHaveLength(1);
    expect(restored.state.stokvel.payouts).toHaveLength(1);
  });

  test('accepts legacy v1 raw payloads and rejects invalid v1 cents', () => {
    const vault = minimalVault([tx('t1', '2026-12-01', 'expense', 100n)]);
    const envelope = JSON.parse(serializeVaultToJson(vault)) as { data: unknown };
    const legacy = JSON.stringify(envelope.data);
    expect(parseVaultFromJson(legacy).ok).toBe(true);
    const badLegacy = legacy.replace('"100"', '"1.5"');
    expect(parseVaultFromJson(badLegacy).ok).toBe(false);
  });
});

describe('[INV-ZAR-CENTS] CSV import guards and idempotent merge', () => {
  test('skips zero amounts and infers expense from negative cents', () => {
    const csv = [
      'Date,Description,Category,Type,AmountZar,AmountCents,Account',
      '"2026-12-01","Zero row","Groceries","expense","0.00","0","Cash"',
      '"2026-12-02","Negative row","Groceries","","-12.34","-1234","Cash"',
      '"2026-12-03","Valid row","Groceries","expense","10.00","1000","Cash"',
    ].join('\r\n');
    const res = importTransactionsFromCsv(csv);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.transactions).toHaveLength(2);
    expect(res.skipped).toBe(1);
    expect(res.transactions[0]!.type).toBe('expense');
    expect(res.transactions[0]!.amountCents).toBe(1_234n);
  });

  test('re-importing the same CSV is idempotent via ID merge', () => {
    const csv = exportTransactionsToCsv([
      tx('a', '2026-12-01', 'expense', 100n),
      tx('b', '2026-12-02', 'income', 200n),
    ]);
    const first = importTransactionsFromCsv(csv);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = importTransactionsFromCsv(csv);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    const merged = mergeImportedTransactions(first.transactions, second.transactions);
    expect(merged.transactions).toHaveLength(2);
    expect(merged.duplicatesSkipped).toBe(2);
    expect(sumCents(merged.transactions.map((t) => t.amountCents))).toBe(300n);
  });

  test('merge keeps existing rows authoritative and counts only true duplicates', () => {
    const existing = [tx('keep', '2026-12-01', 'expense', 100n)];
    const incoming = [tx('keep', '2026-12-01', 'expense', 999n), tx('new', '2026-12-02', 'expense', 200n)];
    const merged = mergeImportedTransactions(existing, incoming);
    expect(merged.transactions).toHaveLength(2);
    expect(merged.duplicatesSkipped).toBe(1);
    expect(merged.transactions[0]!.amountCents).toBe(100n);
  });

  test('CSV handles RFC 4180 embedded commas, quotes, and newlines with exact cents', () => {
    const tricky: Transaction = {
      id: 'tricky', date: '2026-12-01', description: 'Spaza, bread & "milk"\nsecond line',
      category: 'Groceries', type: 'expense', amountCents: HUGE_CENTS, account: 'Cash',
    };
    const res = importTransactionsFromCsv(exportTransactionsToCsv([tricky]));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.transactions[0]!.description).toBe('Spaza, bread & "milk"\nsecond line');
    expect(res.transactions[0]!.amountCents).toBe(HUGE_CENTS);
  });
});

describe('[INV-PII-FERNET] workspace meta restore hardening', () => {
  test('corrupt JSON and float cents restore to null instead of crashing', () => {
    expect(parseMultiWorkspaceMeta('not json')).toBeNull();
    const raw = serializeMultiWorkspaceMeta(createDefaultMultiWorkspaceStore(new Date(2026, 11, 13)));
    expect(parseMultiWorkspaceMeta(raw.replace('"14850000"', '"14850000.5"'))).toBeNull();
    expect(parseMultiWorkspaceMeta(raw.replace('"14850000"', '"-14850000"'))).not.toBeNull(); // negatives are valid signed cents
    expect(parseMultiWorkspaceMeta('{"workspaces": []}')).toBeNull();
  });

  test('sanitises garbage PIN lock policy and unknown active workspace', () => {
    const store = createDefaultMultiWorkspaceStore(new Date(2026, 11, 13));
    const raw = JSON.parse(serializeMultiWorkspaceMeta(store)) as Record<string, unknown>;
    raw.pinLock = { enabled: true, pinHash: 'zzzz', idleMinutes: -5 };
    raw.activeWorkspaceId = 'does-not-exist';
    const restored = parseMultiWorkspaceMeta(JSON.stringify(raw));
    expect(restored).not.toBeNull();
    expect(restored!.pinLock.enabled).toBe(false);
    expect(restored!.pinLock.pinHash).toBeNull();
    expect(restored!.pinLock.idleMinutes).toBe(1); // out-of-range integers clamp to the 1-120 policy band
    expect(restored!.activeWorkspaceId).toBe('ws-household');

    raw.pinLock = { enabled: true, pinHash: null, idleMinutes: 'abc' };
    const nonNumeric = parseMultiWorkspaceMeta(JSON.stringify(raw));
    expect(nonNumeric!.pinLock.enabled).toBe(false);
    expect(nonNumeric!.pinLock.idleMinutes).toBe(15); // non-numeric values fall back to the default policy
  });

  test('round-trips workspace balances beyond 2^53 cents', () => {
    const store = createDefaultMultiWorkspaceStore(new Date(2026, 11, 13));
    const mutated = {
      ...store,
      workspaces: store.workspaces.map((w, i) => i === 0
        ? { ...w, profile: { ...w.profile, openingBalanceCents: HUGE_CENTS } }
        : w),
    };
    const restored = parseMultiWorkspaceMeta(serializeMultiWorkspaceMeta(mutated));
    expect(restored!.workspaces[0]!.profile.openingBalanceCents).toBe(HUGE_CENTS);
  });
});