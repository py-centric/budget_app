import { monthLabel, shiftMonth } from './ledger.ts';

export interface StokvelMember {
  readonly id: string;
  readonly name: string;
  readonly phone: string;
  readonly rotationOrder: number;
  readonly joinedAt: string;
}

export interface StokvelContribution {
  readonly id: string;
  readonly memberId: string;
  readonly month: string;
  readonly amountCents: bigint;
  readonly paidAt: string;
}

export interface StokvelPayout {
  readonly id: string;
  readonly month: string;
  readonly memberId: string;
  readonly amountCents: bigint;
  readonly paidAt: string;
  readonly reference: string;
}

export interface StokvelConfig {
  readonly name: string;
  readonly monthlyTargetCents: bigint;
  readonly members: StokvelMember[];
  readonly contributions: StokvelContribution[];
  readonly payouts?: StokvelPayout[];
}

export type ContributionStatus = 'paid' | 'partial' | 'due';

export interface MemberMonthLedgerRow {
  readonly member: StokvelMember;
  readonly month: string;
  readonly expectedCents: bigint;
  readonly paidCents: bigint;
  readonly shortfallCents: bigint;
  readonly status: ContributionStatus;
}

export interface StokvelSummary {
  readonly potCents: bigint;
  readonly disbursedCents: bigint;
  readonly availableBalanceCents: bigint;
  readonly expectedMonthlyPotCents: bigint;
  readonly memberTotals: ReadonlyArray<{ member: StokvelMember; contributedCents: bigint; monthsPaid: number }>;
  readonly currentMonthCollectedCents: bigint;
  readonly currentMonthExpectedCents: bigint;
  readonly currentMonthProgressBasisPoints: number;
  readonly nextRecipient: StokvelMember | null;
  readonly nextPayoutMonth: string;
  readonly totalMembers: number;
}

export interface PayoutPoint {
  readonly month: string;
  readonly label: string;
  readonly recipient: StokvelMember;
  readonly potCents: bigint;
}

export function nextRotationOrder(members: readonly StokvelMember[]): number {
  return members.reduce((max, member) => Math.max(max, member.rotationOrder), 0) + 1;
}

export function addStokvelMember(
  members: StokvelMember[],
  draft: { name: string; phone: string },
  id: string = `member-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
): StokvelMember[] {
  return [
    ...members,
    {
      id,
      name: draft.name.trim().slice(0, 80) || `Member ${members.length + 1}`,
      phone: draft.phone.trim().slice(0, 30),
      rotationOrder: nextRotationOrder(members),
      joinedAt: new Date().toISOString(),
    },
  ];
}

export function moveMemberRotation(
  members: readonly StokvelMember[],
  memberId: string,
  direction: -1 | 1,
): StokvelMember[] {
  const sorted = members.slice().sort((a, b) => a.rotationOrder - b.rotationOrder);
  const index = sorted.findIndex((member) => member.id === memberId);
  const targetIndex = index + direction;
  if (index < 0 || targetIndex < 0 || targetIndex >= sorted.length) {
    return members.slice();
  }
  const next = sorted.slice();
  const current = next[index]!;
  const swapWith = next[targetIndex]!;
  next[index] = { ...swapWith, rotationOrder: index + 1 };
  next[targetIndex] = { ...current, rotationOrder: targetIndex + 1 };
  return next.map((member, idx) => ({ ...member, rotationOrder: idx + 1 }));
}

export function upsertContribution(
  contributions: StokvelContribution[],
  draft: { memberId: string; month: string; amountCents: bigint },
  id: string = `contrib-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
): StokvelContribution[] {
  const existing = contributions.find(
    (contribution) => contribution.memberId === draft.memberId && contribution.month === draft.month,
  );
  if (existing) {
    return contributions.map((contribution) =>
      contribution.id === existing.id
        ? { ...contribution, amountCents: draft.amountCents < 0n ? -draft.amountCents : draft.amountCents }
        : contribution,
    );
  }
  return [
    ...contributions,
    {
      id,
      memberId: draft.memberId,
      month: draft.month,
      amountCents: draft.amountCents < 0n ? -draft.amountCents : draft.amountCents,
      paidAt: new Date().toISOString(),
    },
  ];
}

export function recordStokvelPayout(
  payouts: readonly StokvelPayout[],
  draft: { month: string; memberId: string; amountCents: bigint; reference?: string },
  id: string = `payout-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
): StokvelPayout[] {
  const normalizedAmount = draft.amountCents < 0n ? -draft.amountCents : draft.amountCents;
  const reference = (draft.reference ?? '').trim().slice(0, 80) || `Cycle ${draft.month}`;
  const existing = payouts.find((payout) => payout.month === draft.month);
  if (existing) {
    return payouts.map((payout) =>
      payout.id === existing.id
        ? {
            ...payout,
            memberId: draft.memberId,
            amountCents: normalizedAmount,
            reference,
          }
        : payout,
    );
  }
  return [
    ...payouts,
    {
      id,
      month: draft.month,
      memberId: draft.memberId,
      amountCents: normalizedAmount,
      paidAt: new Date().toISOString(),
      reference,
    },
  ];
}

export function buildMemberContributionLedger(config: StokvelConfig, month: string): MemberMonthLedgerRow[] {
  const sorted = config.members.slice().sort((a, b) => a.rotationOrder - b.rotationOrder);
  return sorted.map((member) => {
    const paidCents = config.contributions
      .filter((contribution) => contribution.memberId === member.id && contribution.month === month)
      .reduce((total, contribution) => total + contribution.amountCents, 0n);
    const expectedCents = config.monthlyTargetCents;
    const shortfallCents = expectedCents > paidCents ? expectedCents - paidCents : 0n;
    const status: ContributionStatus =
      paidCents >= expectedCents && expectedCents > 0n ? 'paid' : paidCents > 0n ? 'partial' : 'due';
    return {
      member,
      month,
      expectedCents,
      paidCents,
      shortfallCents,
      status,
    };
  });
}

export function summarizeStokvel(config: StokvelConfig, currentMonth: string): StokvelSummary {
  const potCents = config.contributions.reduce((total, contribution) => total + contribution.amountCents, 0n);
  const disbursedCents = (config.payouts ?? []).reduce((total, payout) => total + payout.amountCents, 0n);
  const availableBalanceCents = potCents - disbursedCents;
  const expectedMonthlyPotCents = config.monthlyTargetCents * BigInt(config.members.length);
  const currentContributions = config.contributions.filter((contribution) => contribution.month === currentMonth);
  const currentMonthCollectedCents = currentContributions.reduce(
    (total, contribution) => total + contribution.amountCents,
    0n,
  );

  const memberTotals = config.members
    .slice()
    .sort((a, b) => a.rotationOrder - b.rotationOrder)
    .map((member) => {
      const own = config.contributions.filter((contribution) => contribution.memberId === member.id);
      return {
        member,
        contributedCents: own.reduce((total, contribution) => total + contribution.amountCents, 0n),
        monthsPaid: new Set(own.map((contribution) => contribution.month)).size,
      };
    });

  const sorted = config.members.slice().sort((a, b) => a.rotationOrder - b.rotationOrder);
  const completeMonths = countCompleteCycles(config.members, config.contributions);
  const nextRecipient = sorted.length === 0 ? null : sorted[completeMonths % sorted.length] ?? null;

  return {
    potCents,
    disbursedCents,
    availableBalanceCents,
    expectedMonthlyPotCents,
    memberTotals,
    currentMonthCollectedCents,
    currentMonthExpectedCents: expectedMonthlyPotCents,
    currentMonthProgressBasisPoints:
      expectedMonthlyPotCents > 0n
        ? Number((currentMonthCollectedCents * 10_000n) / expectedMonthlyPotCents)
        : 0,
    nextRecipient,
    nextPayoutMonth: currentMonth,
    totalMembers: config.members.length,
  };
}

function countCompleteCycles(members: readonly StokvelMember[], contributions: readonly StokvelContribution[]): number {
  if (members.length === 0) return 0;
  const months = new Set(contributions.map((contribution) => contribution.month));
  let complete = 0;
  for (const month of months) {
    const paidMembers = new Set(
      contributions.filter((contribution) => contribution.month === month).map((contribution) => contribution.memberId),
    );
    if (paidMembers.size >= members.length) complete += 1;
  }
  return complete;
}

export function buildPayoutSchedule(
  config: StokvelConfig,
  startMonth: string,
  months: number = 6,
): PayoutPoint[] {
  const sorted = config.members.slice().sort((a, b) => a.rotationOrder - b.rotationOrder);
  if (sorted.length === 0) return [];
  const offset = countCompleteCycles(config.members, config.contributions) % sorted.length;
  const points: PayoutPoint[] = [];
  for (let index = 0; index < months; index += 1) {
    const month = shiftMonth(startMonth, index);
    const member = sorted[(offset + index) % sorted.length]!;
    points.push({
      month,
      label: monthLabel(month),
      recipient: member,
      potCents: config.monthlyTargetCents * BigInt(sorted.length),
    });
  }
  return points;
}

export function deleteStokvelMember(members: readonly StokvelMember[], id: string): StokvelMember[] {
  return members.filter((member) => member.id !== id);
}
