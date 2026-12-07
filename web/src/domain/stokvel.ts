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

export interface StokvelConfig {
  readonly name: string;
  readonly monthlyTargetCents: bigint;
  readonly members: StokvelMember[];
  readonly contributions: StokvelContribution[];
}

export interface StokvelSummary {
  readonly potCents: bigint;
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

export function summarizeStokvel(config: StokvelConfig, currentMonth: string): StokvelSummary {
  const potCents = config.contributions.reduce((total, contribution) => total + contribution.amountCents, 0n);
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
