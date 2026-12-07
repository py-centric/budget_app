import { CATEGORIES, monthKey, shiftMonth, type BudgetLimit, type Category, type Transaction } from './ledger.ts';
import type { StokvelConfig } from './stokvel.ts';
import {
  calculatePrepaidPurchase,
  DEFAULT_SA_PREPAID_BLOCKS,
  type UtilityTrackerConfig,
} from './utilities.ts';

export interface SeedLedger {
  transactions: Transaction[];
  limits: BudgetLimit[];
  stokvel: StokvelConfig;
  utilities: UtilityTrackerConfig;
}

const tx = (
  date: string,
  description: string,
  category: Category,
  type: 'income' | 'expense',
  rand: string,
  account: string,
): Transaction => ({
  id: `seed-${date}-${description.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
  date,
  description,
  category,
  type,
  amountCents: BigInt(rand) * 100n,
  account,
});

export function createSeedLedger(now: Date = new Date()): SeedLedger {
  const thisMonth = monthKey(now);
  const lastMonth = shiftMonth(thisMonth, -1);
  const twoMonthsAgo = shiftMonth(thisMonth, -2);
  const day = (month: string, d: number): string => `${month}-${String(d).padStart(2, '0')}`;

  const transactions: Transaction[] = [
    tx(day(thisMonth, 1), 'Salary - Lindiwe Consulting', 'Income', 'income', '32500', 'Cheque account'),
    tx(day(thisMonth, 1), 'Rent - Woodstock loft', 'Housing', 'expense', '9800', 'Cheque account'),
    tx(day(thisMonth, 2), 'Groceries - Woolworths', 'Groceries', 'expense', '1420', 'Cheque account'),
    tx(day(thisMonth, 3), 'Stokvel contribution', 'Stokvel', 'expense', '1000', 'Savings pocket'),
    tx(day(thisMonth, 4), 'Petrol - Engen', 'Transport', 'expense', '950', 'Cheque account'),
    tx(day(thisMonth, 5), 'Electricity - prepaid', 'Utilities', 'expense', '600', 'Cheque account'),
    tx(day(thisMonth, 6), 'Airtime and fibre', 'Airtime and data', 'expense', '799', 'Cheque account'),
    tx(day(thisMonth, 8), 'Dinner - Kloof Street', 'Dining', 'expense', '685', 'Credit card'),
    tx(day(thisMonth, 9), 'Pharmacy', 'Health', 'expense', '340', 'Cheque account'),
    tx(day(thisMonth, 11), 'Groceries - Checkers', 'Groceries', 'expense', '1180', 'Cheque account'),
    tx(day(thisMonth, 12), 'Savings transfer', 'Savings', 'expense', '2500', 'Savings pocket'),
    tx(day(thisMonth, 14), 'Online course - data analytics', 'Education', 'expense', '1499', 'Credit card'),
    tx(day(lastMonth, 1), 'Salary - Lindiwe Consulting', 'Income', 'income', '32500', 'Cheque account'),
    tx(day(lastMonth, 1), 'Rent - Woodstock loft', 'Housing', 'expense', '9800', 'Cheque account'),
    tx(day(lastMonth, 3), 'Groceries - Woolworths', 'Groceries', 'expense', '2150', 'Cheque account'),
    tx(day(lastMonth, 6), 'Stokvel contribution', 'Stokvel', 'expense', '1000', 'Savings pocket'),
    tx(day(lastMonth, 9), 'Transport and lift club', 'Transport', 'expense', '1280', 'Cheque account'),
    tx(day(lastMonth, 12), 'Savings transfer', 'Savings', 'expense', '3000', 'Savings pocket'),
    tx(day(lastMonth, 18), 'Weekend away - Caledon', 'Other', 'expense', '2800', 'Credit card'),
  ];

  const limits: BudgetLimit[] = [
    { category: 'Housing', limitCents: 1_000_000n },
    { category: 'Groceries', limitCents: 450_000n },
    { category: 'Transport', limitCents: 220_000n },
    { category: 'Utilities', limitCents: 180_000n },
    { category: 'Airtime and data', limitCents: 90_000n },
    { category: 'Dining', limitCents: 180_000n },
    { category: 'Health', limitCents: 120_000n },
    { category: 'Education', limitCents: 150_000n },
    { category: 'Savings', limitCents: 300_000n },
    { category: 'Stokvel', limitCents: 100_000n },
  ];

  const members = [
    { id: 'member-1', name: 'Lindiwe Mahlangu', phone: '082 555 0101', rotationOrder: 1, joinedAt: '2026-01-10T09:00:00.000Z' },
    { id: 'member-2', name: 'Sibusiso Ndlovu', phone: '083 555 0102', rotationOrder: 2, joinedAt: '2026-01-10T09:00:00.000Z' },
    { id: 'member-3', name: 'Anele Jacobs', phone: '084 555 0103', rotationOrder: 3, joinedAt: '2026-01-10T09:00:00.000Z' },
    { id: 'member-4', name: 'Tebogo Motaung', phone: '072 555 0104', rotationOrder: 4, joinedAt: '2026-01-10T09:00:00.000Z' },
    { id: 'member-5', name: 'Chloe Naidoo', phone: '076 555 0105', rotationOrder: 5, joinedAt: '2026-01-10T09:00:00.000Z' },
    { id: 'member-6', name: 'Mandla Zulu', phone: '079 555 0106', rotationOrder: 6, joinedAt: '2026-01-10T09:00:00.000Z' },
  ];

  const contributions = [];
  for (const month of [twoMonthsAgo, lastMonth, thisMonth]) {
    for (const member of members) {
      contributions.push({
        id: `contrib-${member.id}-${month}`,
        memberId: member.id,
        month,
        amountCents: 100_000n,
        paidAt: `${month}-03T08:00:00.000Z`,
      });
    }
  }

  const payouts = [
    {
      id: `payout-${twoMonthsAgo}`,
      month: twoMonthsAgo,
      memberId: 'member-1',
      amountCents: 600_000n,
      paidAt: `${twoMonthsAgo}-05T10:00:00.000Z`,
      reference: `Cycle ${twoMonthsAgo} EFT`,
    },
    {
      id: `payout-${lastMonth}`,
      month: lastMonth,
      memberId: 'member-2',
      amountCents: 600_000n,
      paidAt: `${lastMonth}-05T10:00:00.000Z`,
      reference: `Cycle ${lastMonth} EFT`,
    },
  ];

  const firstTopUpEstimate = calculatePrepaidPurchase(60_000n, 0n, DEFAULT_SA_PREPAID_BLOCKS);
  const lastMonthEstimate = calculatePrepaidPurchase(95_000n, 0n, DEFAULT_SA_PREPAID_BLOCKS);

  const utilities: UtilityTrackerConfig = {
    meterNumber: '0423-8819-410',
    monthlyElectricityBudgetCents: 120_000n,
    tariffBlocks: DEFAULT_SA_PREPAID_BLOCKS.map((block) => ({ ...block })),
    topUps: [
      {
        id: `elec-${thisMonth}-05`,
        date: day(thisMonth, 5),
        amountCents: 60_000n,
        kwhTenths: firstTopUpEstimate.totalKwhTenths,
        meterLabel: '0423-8819-410',
        tokenLast4: '4821',
      },
      {
        id: `elec-${lastMonth}-04`,
        date: day(lastMonth, 4),
        amountCents: 95_000n,
        kwhTenths: lastMonthEstimate.totalKwhTenths,
        meterLabel: '0423-8819-410',
        tokenLast4: '9104',
      },
    ],
    loadSheddingStage: 2,
    baseBackupReserveCents: 40_000n,
    perStageReserveCents: 15_000n,
    fundedReserveCents: 55_000n,
  };

  return {
    transactions,
    limits,
    stokvel: {
      name: 'Ubuntu Growth Circle',
      monthlyTargetCents: 100_000n,
      members,
      contributions,
      payouts,
    },
    utilities,
  };
}

export { CATEGORIES };
