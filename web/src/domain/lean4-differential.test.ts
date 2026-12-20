// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { splitTransaction } from './enterprise.ts';
import { summarizeStokvel } from './stokvel.ts';
import { calculatePrepaidPurchase, locateTariffBlock } from './utilities.ts';

interface Certificate {
  schema: string;
  license: string;
  lean_version: string;
  mathlib: boolean;
  sorry_count: number;
  admit_count: number;
  custom_axiom_count: number;
  theorem_count: number;
  theorems: string[];
}

interface Vectors {
  schema: string;
  odd_cent_splits: Array<{
    total_cents: number;
    line_count: number;
    splits_cents: number[];
    sum_cents: number;
  }>;
  ibt_prepaid_purchases: Array<{
    amount_cents: number;
    prior_kwh_tenths: number;
    total_kwh_tenths: number;
    allocated_cost_cents: number;
  }>;
  ibt_marginal_rates: Array<{
    cumulative_kwh_tenths: number;
    rate_cents_per_kwh: number;
  }>;
  stokvel_pots: Array<{
    contributions_cents: number[];
    payouts_cents: number[];
    monthly_target_cents: number;
    member_count: number;
    pot_cents: number;
    disbursed_cents: number;
    available_balance_cents: number;
    expected_monthly_pot_cents: number;
  }>;
}

const formalDist = resolve(import.meta.dir, '../../../formal/dist');
const cert = JSON.parse(readFileSync(resolve(formalDist, 'verified_certificate.json'), 'utf8')) as Certificate;
const vectors = JSON.parse(readFileSync(resolve(formalDist, 'test_vectors.json'), 'utf8')) as Vectors;

describe('Lean 4 formal differential verification', () => {
  test('certificate invariants hold with zero sorry and zero custom axioms', () => {
    expect(cert.license).toBe('AGPL-3.0-only');
    expect(cert.lean_version).toBe('4.30.0');
    expect(cert.mathlib).toBe(false);
    expect(cert.sorry_count).toBe(0);
    expect(cert.admit_count).toBe(0);
    expect(cert.custom_axiom_count).toBe(0);
    expect(cert.theorem_count).toBe(cert.theorems.length);
    expect(cert.theorem_count).toBeGreaterThanOrEqual(15);
  });

  test('odd-cent BigInt ZAR splits match Lean 4 conservation vectors', () => {
    for (const v of vectors.odd_cent_splits) {
      const total = BigInt(v.total_cents);
      const splits = v.splits_cents.map((c, idx) => ({
        category: idx % 2 === 0 ? 'Groceries' as const : 'Utilities' as const,
        amountCents: BigInt(c),
        note: `line-${idx + 1}`,
      }));
      const res = splitTransaction(
        {
          id: 'tx-fv',
          date: '2026-12-01',
          description: 'FV Odd-Cent Split',
          category: 'Groceries',
          type: 'expense',
          amountCents: total,
          account: 'Cheque account',
        },
        splits,
      );
      expect(res.ok).toBe(true);
      if (res.ok) {
        const sum = res.transactions.reduce((acc, tx) => acc + tx.amountCents, 0n);
        expect(sum).toBe(total);
        expect(res.transactions.length).toBe(v.line_count);
      }
      expect(BigInt(v.sum_cents)).toBe(total);
    }
  });

  test('SA IBT prepaid marginal rates and purchases match Lean 4 vectors', () => {
    let prevRate = 0n;
    for (const v of vectors.ibt_marginal_rates) {
      const located = locateTariffBlock(BigInt(v.cumulative_kwh_tenths));
      expect(located.block.rateCentsPerKwh).toBe(BigInt(v.rate_cents_per_kwh));
      expect(located.block.rateCentsPerKwh).toBeGreaterThanOrEqual(prevRate);
      prevRate = located.block.rateCentsPerKwh;
    }

    for (const v of vectors.ibt_prepaid_purchases) {
      const est = calculatePrepaidPurchase(BigInt(v.amount_cents), BigInt(v.prior_kwh_tenths));
      expect(est.totalKwhTenths).toBe(BigInt(v.total_kwh_tenths));
      const allocatedCost = est.allocations.reduce((acc, a) => acc + a.costCents, 0n);
      expect(allocatedCost).toBe(BigInt(v.allocated_cost_cents));
      expect(allocatedCost).toBeLessThanOrEqual(BigInt(v.amount_cents));
    }
  });

  test('stokvel payout pot conservation matches Lean 4 vectors', () => {
    for (const v of vectors.stokvel_pots) {
      const members = Array.from({ length: v.member_count }, (_, idx) => ({
        id: `m-${idx + 1}`,
        name: `Member ${idx + 1}`,
        phone: '',
        rotationOrder: idx + 1,
        joinedAt: '2026-01-01T00:00:00.000Z',
      }));
      const contributions = v.contributions_cents.map((c, idx) => ({
        id: `c-${idx + 1}`,
        memberId: members[idx % members.length]?.id ?? 'm-1',
        month: '2026-12',
        amountCents: BigInt(c),
        paidAt: '2026-12-01T00:00:00.000Z',
      }));
      const payouts = v.payouts_cents.map((p, idx) => ({
        id: `p-${idx + 1}`,
        month: `2026-${String(idx + 1).padStart(2, '0')}`,
        memberId: members[idx % members.length]?.id ?? 'm-1',
        amountCents: BigInt(p),
        paidAt: '2026-12-02T00:00:00.000Z',
        reference: `FV-${idx + 1}`,
      }));
      const summary = summarizeStokvel(
        {
          name: 'FV Stokvel',
          monthlyTargetCents: BigInt(v.monthly_target_cents),
          members,
          contributions,
          payouts,
        },
        '2026-12',
      );
      expect(summary.potCents).toBe(BigInt(v.pot_cents));
      expect(summary.disbursedCents).toBe(BigInt(v.disbursed_cents));
      expect(summary.availableBalanceCents).toBe(BigInt(v.available_balance_cents));
      expect(summary.expectedMonthlyPotCents).toBe(BigInt(v.expected_monthly_pot_cents));
      expect(summary.availableBalanceCents + summary.disbursedCents).toBe(summary.potCents);
    }
  });
});
