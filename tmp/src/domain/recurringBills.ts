import { convertCurrency } from './financeEngine';
import { resolveBudgetIdForDate } from './invoiceCustomizations';
import type {
  Budget,
  RecurringBill,
  RecurringBillFrequency,
  RecurringBillKind,
  Transaction,
} from './types';

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/**
 * Advances a recurring bill's YYYY-MM-DD due date by its cadence (monthly, quarterly, annual)
 * while clamping to the target month's maximum day (e.g. billingDay=31 in Feb -> Feb 28/29).
 */
export function advanceRecurringBillDueDate(
  currentDueDate: string,
  frequency: RecurringBillFrequency,
  billingDay?: number
): string {
  const [yStr, mStr, dStr] = currentDueDate.split('-');
  const year = Number(yStr) || 2026;
  const month = Number(mStr) || 1;
  const day = Number(dStr) || 1;
  const desiredDay = Math.max(1, Math.min(31, billingDay ?? day));

  const monthsToAdd =
    frequency === 'monthly' ? 1 : frequency === 'quarterly' ? 3 : 12;

  const targetMonthDate = new Date(Date.UTC(year, month - 1 + monthsToAdd, 1));
  const targetYear = targetMonthDate.getUTCFullYear();
  const targetMonth = targetMonthDate.getUTCMonth() + 1;
  const maxDayInMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const clampedDay = Math.min(desiredDay, maxDayInMonth);

  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export interface EvaluateDueRecurringBillsParams {
  bills: RecurringBill[];
  existingTransactions: Transaction[];
  budgets: Budget[];
  activeBudgetId: string;
  referenceDate: string; // YYYY-MM-DD
  idFactory?: (prefix: string) => string;
}

export interface EvaluateDueRecurringBillsResult {
  updatedBills: RecurringBill[];
  newTransactions: Transaction[];
  loggedBillIds: string[];
}

/**
 * Evaluates all active recurring bills with `autoLogToLedger: true` whose `nextDueDate <= referenceDate`.
 * Guarantees idempotency: if a transaction with `recurringBillId === bill.id && date === dueDate`
 * already exists in the ledger, it will advance `nextDueDate` without creating a duplicate entry.
 */
export function evaluateDueRecurringBills(
  params: EvaluateDueRecurringBillsParams
): EvaluateDueRecurringBillsResult {
  const makeId =
    params.idFactory ??
    ((prefix: string) =>
      `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`);

  const existingOccurrenceKeys = new Set<string>();
  for (const tx of params.existingTransactions) {
    if (tx.recurringBillId) {
      existingOccurrenceKeys.add(`${tx.recurringBillId}|${tx.date}`);
    }
  }

  const newTransactions: Transaction[] = [];
  const loggedBillIds: string[] = [];

  const updatedBills = params.bills.map((bill) => {
    if (!bill.active || !bill.autoLogToLedger || bill.amount <= 0) {
      return bill;
    }

    let cursorDate = bill.nextDueDate;
    let lastLoggedDate = bill.lastLoggedDate;
    let lastLoggedTxId = bill.lastLoggedTransactionId;
    let loggedCount = bill.loggedCount ?? 0;
    let guard = 0;
    let loggedAnyForBill = false;

    while (cursorDate <= params.referenceDate && guard < 12) {
      guard++;
      const occKey = `${bill.id}|${cursorDate}`;

      if (!existingOccurrenceKeys.has(occKey)) {
        existingOccurrenceKeys.add(occKey);
        const txId = makeId('tx');
        const targetBudgetId = resolveBudgetIdForDate(
          params.budgets,
          params.activeBudgetId,
          cursorDate
        );
        const kindLabel =
          bill.kind === 'subscription'
            ? 'Monthly Subscription'
            : bill.kind === 'utility'
            ? 'Utility Auto-Pay'
            : bill.kind === 'insurance'
            ? 'Insurance Auto-Pay'
            : bill.kind === 'housing'
            ? 'Housing Schedule'
            : 'Recurring Bill';

        const createdTx: Transaction = {
          id: txId,
          budgetId: targetBudgetId,
          accountId: bill.accountId || 'acc_checking',
          categoryId: bill.categoryId || 'cat_utilities',
          type: 'expense',
          status: 'actual',
          description: `${bill.vendor} -- ${bill.name}`,
          amount: round2(bill.amount),
          date: cursorDate,
          notes: [
            `Auto-logged ${kindLabel}`,
            bill.notes ? bill.notes : '',
          ]
            .filter(Boolean)
            .join(' · '),
          tagIds: ['tag_recurring', ...(bill.kind === 'utility' || bill.kind === 'housing' ? ['tag_essential'] : [])],
          reconciled: false,
          recurringBillId: bill.id,
        };

        newTransactions.push(createdTx);
        lastLoggedDate = cursorDate;
        lastLoggedTxId = txId;
        loggedCount += 1;
        loggedAnyForBill = true;
      }

      const nextDate = advanceRecurringBillDueDate(
        cursorDate,
        bill.frequency,
        bill.billingDay
      );
      if (nextDate <= cursorDate) break;
      cursorDate = nextDate;
    }

    if (loggedAnyForBill) {
      loggedBillIds.push(bill.id);
    }

    if (cursorDate !== bill.nextDueDate || loggedAnyForBill) {
      return {
        ...bill,
        nextDueDate: cursorDate,
        lastLoggedDate,
        lastLoggedTransactionId: lastLoggedTxId,
        loggedCount,
      };
    }

    return bill;
  });

  return {
    updatedBills,
    newTransactions,
    loggedBillIds,
  };
}

export interface RecurringBillsSummary {
  monthlySubscriptionsTotal: number;
  monthlyUtilitiesAndFixedTotal: number;
  totalMonthlyCommitment: number;
  annualizedCommitment: number;
  activeCount: number;
  autoLogEnabledCount: number;
  dueSoonCount: number;
  overdueUnloggedCount: number;
}

function normalizeMonthlyEquivalent(amount: number, frequency: RecurringBillFrequency): number {
  if (frequency === 'quarterly') return amount / 3;
  if (frequency === 'annual') return amount / 12;
  return amount;
}

function diffDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  return Math.round(
    (Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / (1000 * 60 * 60 * 24)
  );
}

export function calculateRecurringBillsSummary(params: {
  bills: RecurringBill[];
  displayCurrency: string;
  fxRatesToUsd?: Record<string, number>;
  referenceDate?: string;
}): RecurringBillsSummary {
  const refDate = params.referenceDate ?? new Date().toISOString().slice(0, 10);
  let monthlySubscriptionsTotal = 0;
  let monthlyUtilitiesAndFixedTotal = 0;
  let activeCount = 0;
  let autoLogEnabledCount = 0;
  let dueSoonCount = 0;
  let overdueUnloggedCount = 0;

  for (const bill of params.bills) {
    if (!bill.active) continue;
    activeCount += 1;
    if (bill.autoLogToLedger) autoLogEnabledCount += 1;

    const convertedAmt = convertCurrency(
      bill.amount,
      bill.currency || 'USD',
      params.displayCurrency || 'USD',
      params.fxRatesToUsd
    );
    const monthlyEq = normalizeMonthlyEquivalent(convertedAmt, bill.frequency);

    if (bill.kind === 'subscription') {
      monthlySubscriptionsTotal += monthlyEq;
    } else {
      monthlyUtilitiesAndFixedTotal += monthlyEq;
    }

    const daysUntil = diffDays(refDate, bill.nextDueDate);
    if (daysUntil < 0) {
      overdueUnloggedCount += 1;
    } else if (daysUntil <= 7) {
      dueSoonCount += 1;
    }
  }

  const totalMonthlyCommitment = round2(
    monthlySubscriptionsTotal + monthlyUtilitiesAndFixedTotal
  );

  return {
    monthlySubscriptionsTotal: round2(monthlySubscriptionsTotal),
    monthlyUtilitiesAndFixedTotal: round2(monthlyUtilitiesAndFixedTotal),
    totalMonthlyCommitment,
    annualizedCommitment: round2(totalMonthlyCommitment * 12),
    activeCount,
    autoLogEnabledCount,
    dueSoonCount,
    overdueUnloggedCount,
  };
}

export function formatRecurringBillKindLabel(kind: RecurringBillKind): string {
  switch (kind) {
    case 'subscription':
      return 'Subscription';
    case 'utility':
      return 'Utility';
    case 'insurance':
      return 'Insurance';
    case 'housing':
      return 'Housing';
    default:
      return 'Other Fixed';
  }
}

export function createSeedRecurringBills(): RecurringBill[] {
  return [
    {
      id: 'rb_1',
      name: 'GitHub Copilot & Linear Seats',
      vendor: 'GitHub / Linear',
      kind: 'subscription',
      amount: 58,
      currency: 'USD',
      frequency: 'monthly',
      billingDay: 20,
      nextDueDate: '2026-11-20',
      accountId: 'acc_business',
      categoryId: 'cat_software',
      autoLogToLedger: true,
      active: true,
      lastLoggedDate: '2026-10-20',
      loggedCount: 2,
      notes: 'Engineering productivity & issue tracker seats',
    },
    {
      id: 'rb_2',
      name: 'Municipal Electric & Water Utility',
      vendor: 'Seattle City Light & Water',
      kind: 'utility',
      amount: 146.8,
      currency: 'USD',
      frequency: 'monthly',
      billingDay: 22,
      nextDueDate: '2026-11-22',
      accountId: 'acc_checking',
      categoryId: 'cat_utilities',
      autoLogToLedger: true,
      active: true,
      lastLoggedDate: '2026-10-22',
      loggedCount: 2,
      notes: 'Metered household & home studio power/water bill',
    },
    {
      id: 'rb_3',
      name: 'Production Cloud & Figma Org',
      vendor: 'AWS & Figma',
      kind: 'subscription',
      amount: 412.5,
      currency: 'USD',
      frequency: 'monthly',
      billingDay: 9,
      nextDueDate: '2026-12-09',
      accountId: 'acc_business',
      categoryId: 'cat_software',
      autoLogToLedger: true,
      active: true,
      lastLoggedDate: '2026-11-09',
      lastLoggedTransactionId: 'tx_nov_6',
      loggedCount: 3,
      notes: 'Core cloud compute and design workspace',
    },
    {
      id: 'rb_4',
      name: '10G Symmetrical Fiber Internet',
      vendor: 'Sonic Fiber Broadband',
      kind: 'utility',
      amount: 89.99,
      currency: 'USD',
      frequency: 'monthly',
      billingDay: 26,
      nextDueDate: '2026-11-26',
      accountId: 'acc_checking',
      categoryId: 'cat_utilities',
      autoLogToLedger: true,
      active: true,
      lastLoggedDate: '2026-10-26',
      loggedCount: 2,
      notes: 'Dedicated fiber line with static IP',
    },
    {
      id: 'rb_5',
      name: 'Commercial E&O Liability Policy',
      vendor: 'Hiscox Business Insurance',
      kind: 'insurance',
      amount: 185,
      currency: 'USD',
      frequency: 'monthly',
      billingDay: 29,
      nextDueDate: '2026-11-29',
      accountId: 'acc_business',
      categoryId: 'cat_health',
      autoLogToLedger: true,
      active: true,
      lastLoggedDate: '2026-10-29',
      loggedCount: 2,
      notes: 'Professional indemnity & cyber coverage',
    },
  ];
}
