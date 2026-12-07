import { describe, expect, test } from 'bun:test';
import {
  CATEGORIES,
  createTransaction,
  filterTransactions,
  monthKey,
  shiftMonth,
  summarizeMonth,
  validateTransaction,
  type BudgetLimit,
  type Transaction,
} from './ledger.ts';
import {
  addStokvelMember,
  buildPayoutSchedule,
  summarizeStokvel,
  upsertContribution,
  type StokvelConfig,
} from './stokvel.ts';
import { applyBasisPoints, formatZarCents, tryParseZarCents } from './money.ts';
import { createSeedLedger } from './seed.ts';
import { LocalVaultAdvisor } from '../ports/ai-port.ts';

const tx = (
  id: string,
  date: string,
  type: 'income' | 'expense',
  rand: string,
  category: Transaction['category'] = type === 'income' ? 'Income' : 'Groceries',
): Transaction => ({
  id,
  date,
  description: `Entry ${id}`,
  category,
  type,
  amountCents: BigInt(rand) * 100n,
  account: 'Cheque account',
});

describe('money', () => {
  test('formats and parses bigint cents exactly', () => {
    expect(formatZarCents(100n)).toBe('R 1.00');
    expect(formatZarCents(1_234_567n)).toBe('R 12 345.67');
    expect(formatZarCents(-500n)).toBe('-R 5.00');
    expect(tryParseZarCents('R 32 500,00')).toBe(3_250_000n);
    expect(tryParseZarCents('12.3')).toBe(1_230n);
    expect(tryParseZarCents('nope')).toBeNull();
    expect(applyBasisPoints(1_000_000n, 1_500n)).toBe(150_000n);
  });
});

describe('ledger', () => {
  test('calculates month income, expenses, net and savings rate', () => {
    const summary = summarizeMonth(
      [tx('1', '2026-12-01', 'income', '30000'), tx('2', '2026-12-02', 'expense', '12000'), tx('3', '2026-11-28', 'expense', '9999')],
      '2026-12',
    );
    expect(summary.incomeCents).toBe(3_000_000n);
    expect(summary.expenseCents).toBe(1_200_000n);
    expect(summary.netCents).toBe(1_800_000n);
    expect(summary.savingsRateBasisPoints).toBe(6_000);
    expect(summary.byCategory).toHaveLength(1);
  });

  test('flags budget overruns and near limits', () => {
    const limits: BudgetLimit[] = [
      { category: 'Groceries', limitCents: 100_000n },
      { category: 'Dining', limitCents: 50_000n },
    ];
    const summary = summarizeMonth(
      [tx('1', '2026-12-02', 'expense', '750', 'Groceries'), tx('2', '2026-12-03', 'expense', '700', 'Dining')],
      '2026-12',
      limits,
    );
    expect(summary.budgetRows[0]?.over).toBe(false);
    expect(summary.budgetRows[1]?.over).toBe(true);
    expect(summary.totalSpentCents).toBe(145_000n);
    expect(summary.budgetRows[1]?.remainingCents).toBe(-20_000n);
  });

  test('filters by type, category and text', () => {
    const list = [
      tx('1', '2026-12-01', 'income', '100'),
      tx('2', '2026-12-02', 'expense', '200', 'Dining'),
      tx('3', '2026-12-03', 'expense', '300', 'Transport'),
    ];
    expect(filterTransactions(list, { query: '', type: 'expense', category: 'all' })).toHaveLength(2);
    expect(filterTransactions(list, { query: 'entry 3', type: 'all', category: 'all' })).toHaveLength(1);
    expect(filterTransactions(list, { query: '', type: 'all', category: 'Dining' })[0]?.id).toBe('2');
  });

  test('validates and normalises a transaction draft', () => {
    expect(validateTransaction({ date: '2026-13-40', description: 'x', amountCents: null }).length).toBe(3);
    expect(validateTransaction({ date: '2026-12-01', description: 'Coffee', amountCents: 100n })).toEqual([]);
    const created = createTransaction(
      { date: '2026-12-01', description: ' Coffee ', category: 'Dining', type: 'expense', amountCents: -2500n, account: '' },
      'tx-test',
    );
    expect(created.amountCents).toBe(2500n);
    expect(created.description).toBe('Coffee');
    expect(created.account).toBe('Cheque account');
  });

  test('shifts months across year boundaries', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(monthKey(new Date(2026, 11, 7))).toBe('2026-12');
    expect(CATEGORIES).toContain('Stokvel');
  });
});

describe('stokvel', () => {
  const members = [
    { id: 'm1', name: 'Lindiwe', phone: '', rotationOrder: 1, joinedAt: '2026-01-01' },
    { id: 'm2', name: 'Sibusiso', phone: '', rotationOrder: 2, joinedAt: '2026-01-01' },
  ];
  const base: StokvelConfig = {
    name: 'Test Circle',
    monthlyTargetCents: 100_000n,
    members,
    contributions: [
      { id: 'c1', memberId: 'm1', month: '2026-11', amountCents: 100_000n, paidAt: '2026-11-03' },
      { id: 'c2', memberId: 'm2', month: '2026-11', amountCents: 100_000n, paidAt: '2026-11-03' },
      { id: 'c3', memberId: 'm1', month: '2026-12', amountCents: 100_000n, paidAt: '2026-12-03' },
    ],
  };

  test('summarises the pot and member totals', () => {
    const summary = summarizeStokvel(base, '2026-12');
    expect(summary.potCents).toBe(300_000n);
    expect(summary.expectedMonthlyPotCents).toBe(200_000n);
    expect(summary.currentMonthCollectedCents).toBe(100_000n);
    expect(summary.currentMonthProgressBasisPoints).toBe(5_000);
    expect(summary.memberTotals[0]?.contributedCents).toBe(200_000n);
    expect(summary.nextRecipient?.id).toBe('m2');
  });

  test('rotates payouts after a complete cycle', () => {
    const schedule = buildPayoutSchedule(base, '2026-12', 4);
    expect(schedule[0]?.recipient.id).toBe('m2');
    expect(schedule[1]?.recipient.id).toBe('m1');
    expect(schedule[2]?.recipient.id).toBe('m2');
    expect(schedule[0]?.potCents).toBe(200_000n);
  });

  test('upserts a member month instead of double counting', () => {
    const updated = upsertContribution(base.contributions, { memberId: 'm1', month: '2026-12', amountCents: 150_000n }, 'c-new');
    expect(updated).toHaveLength(3);
    expect(updated.find((item) => item.memberId === 'm1' && item.month === '2026-12')?.amountCents).toBe(150_000n);
    const added = upsertContribution(updated, { memberId: 'm2', month: '2026-12', amountCents: 100_000n }, 'c-new2');
    expect(added).toHaveLength(4);
  });

  test('adds members with sequential rotation order', () => {
    const next = addStokvelMember(members, { name: 'Anele', phone: '' }, 'm3');
    expect(next[2]?.rotationOrder).toBe(3);
    expect(next[2]?.name).toBe('Anele');
  });
});

describe('seed and local advisor', () => {
  test('seeds a coherent current month and stokvel', () => {
    const seed = createSeedLedger(new Date(2026, 11, 7));
    const summary = summarizeMonth(seed.transactions, '2026-12', seed.limits);
    expect(summary.incomeCents).toBe(3_250_000n);
    expect(summary.expenseCents).toBe(2_077_300n);
    expect(summary.netCents).toBe(1_172_700n);
    expect(seed.stokvel.members).toHaveLength(6);
    expect(summarizeStokvel(seed.stokvel, '2026-12').potCents).toBe(1_800_000n);
  });

  test('returns deterministic local guidance', () => {
    const seed = createSeedLedger(new Date(2026, 11, 7));
    const summary = summarizeMonth(seed.transactions, '2026-12', seed.limits);
    const stokvel = summarizeStokvel(seed.stokvel, '2026-12');
    const insight = new LocalVaultAdvisor().advise({
      incomeCents: summary.incomeCents,
      expenseCents: summary.expenseCents,
      netCents: summary.netCents,
      savingsRateBasisPoints: summary.savingsRateBasisPoints,
      overBudgetCategories: summary.budgetRows.filter((row) => row.over).map((row) => row.category),
      nearLimitCategories: summary.budgetRows
        .filter((row) => !row.over && row.usedBasisPoints >= 8_500)
        .map((row) => row.category),
      nextStokvelRecipient: stokvel.nextRecipient?.name ?? null,
      stokvelPotCents: stokvel.potCents,
    });
    expect(insight.tone).toBe('caution');
    expect(insight.title).toContain('Close to the line');
  });
});
