import type {
  Client,
  Invoice,
  InvoiceStatus,
  PaymentTermsOption,
  ReceivedInvoice,
  RecurringInvoiceSchedule,
} from './types';
import { calculateInvoiceTotals, convertCurrency } from './financeEngine';

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function paymentTermsToDueDays(terms?: PaymentTermsOption): number {
  switch (terms) {
    case 'Due on Receipt':
      return 0;
    case 'Net 15':
      return 15;
    case 'Net 20':
      return 20;
    case 'Net 30':
      return 30;
    case 'Net 45':
      return 45;
    case 'Net 60':
      return 60;
    default:
      return 20;
  }
}

export function calculateDaysBetween(startIso: string, endIso: string): number {
  const [y1, m1, d1] = startIso.slice(0, 10).split('-').map(Number);
  const [y2, m2, d2] = endIso.slice(0, 10).split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0;
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / (1000 * 60 * 60 * 24));
}

/**
 * Computes continuous linear-interpolated percentile (0 to 100) for a numeric sample.
 */
export function calculatePercentile(values: number[], percentile: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const clampedPct = Math.max(0, Math.min(100, percentile));
  if (sorted.length === 1) return Math.round(sorted[0] * 100) / 100;

  const pos = (clampedPct / 100) * (sorted.length - 1);
  const lowerIdx = Math.floor(pos);
  const upperIdx = Math.ceil(pos);
  const weight = pos - lowerIdx;
  const interpolated = sorted[lowerIdx] * (1 - weight) + sorted[upperIdx] * weight;
  return Math.round(interpolated * 100) / 100;
}

export interface InvoicedVsPaidMonthPoint {
  monthKey: string; // YYYY-MM
  label: string; // e.g. 'Sep 26'
  invoiced: number;
  paid: number;
  outstanding: number;
  collectionRatePct: number;
  invoiceCount: number;
}

export function buildInvoicedVsPaidSeries(
  invoices: Invoice[],
  targetCurrency = 'USD'
): InvoicedVsPaidMonthPoint[] {
  const bucketMap = new Map<
    string,
    { invoiced: number; paid: number; outstanding: number; invoiceCount: number }
  >();

  for (const inv of invoices) {
    const monthKey = (inv.issueDate || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(monthKey)) continue;
    const totals = calculateInvoiceTotals(inv);
    const totalConv = convertCurrency(totals.total, inv.currency || targetCurrency, targetCurrency);
    const paidConv = convertCurrency(
      totals.paidAmount,
      inv.currency || targetCurrency,
      targetCurrency
    );
    const dueConv = convertCurrency(
      totals.balanceDue,
      inv.currency || targetCurrency,
      targetCurrency
    );

    const prev = bucketMap.get(monthKey) ?? {
      invoiced: 0,
      paid: 0,
      outstanding: 0,
      invoiceCount: 0,
    };
    bucketMap.set(monthKey, {
      invoiced: Math.round((prev.invoiced + totalConv) * 100) / 100,
      paid: Math.round((prev.paid + paidConv) * 100) / 100,
      outstanding: Math.round((prev.outstanding + dueConv) * 100) / 100,
      invoiceCount: prev.invoiceCount + 1,
    });
  }

  const sortedKeys = [...bucketMap.keys()].sort((a, b) => a.localeCompare(b));

  return sortedKeys.map((monthKey) => {
    const [yStr, mStr] = monthKey.split('-');
    const monthIdx = Math.max(0, Math.min(11, Number(mStr) - 1));
    const label = `${MONTH_NAMES[monthIdx]} ${yStr.slice(2)}`;
    const bucket = bucketMap.get(monthKey)!;
    const collectionRatePct =
      bucket.invoiced > 0
        ? Math.round((bucket.paid / bucket.invoiced) * 1000) / 10
        : 0;
    return {
      monthKey,
      label,
      invoiced: bucket.invoiced,
      paid: bucket.paid,
      outstanding: bucket.outstanding,
      collectionRatePct,
      invoiceCount: bucket.invoiceCount,
    };
  });
}

export interface AgingBuckets {
  current: number; // Not yet due (daysPastDue <= 0)
  days1to30: number;
  days31to60: number;
  days61to90: number;
  days90Plus: number;
}

export interface ArApOverview {
  // Accounts Receivable (AR)
  totalInvoicedAr: number;
  collectedAr: number;
  outstandingAr: number;
  overdueAr: number;
  overdueInvoiceCount: number;
  openInvoiceCount: number;
  arCollectionRatePct: number;
  arAging: AgingBuckets;

  // Accounts Payable (AP)
  totalPayablesAp: number;
  paidPayablesAp: number;
  openPayablesAp: number;
  overduePayablesAp: number;
  upcomingDue14DaysAp: number;
  unpaidPayablesCount: number;
  overduePayablesCount: number;
  apAging: AgingBuckets;

  // Combined Commercial Health
  netReceivablePayablePosition: number; // outstandingAr - openPayablesAp
  arToApCoverageRatio: number; // outstandingAr / openPayablesAp
}

export function calculateArApOverview(
  invoices: Invoice[],
  receivedInvoices: ReceivedInvoice[],
  referenceDate = '2026-11-22',
  targetCurrency = 'USD'
): ArApOverview {
  let totalInvoicedAr = 0;
  let collectedAr = 0;
  let outstandingAr = 0;
  let overdueAr = 0;
  let overdueInvoiceCount = 0;
  let openInvoiceCount = 0;

  const arAging: AgingBuckets = {
    current: 0,
    days1to30: 0,
    days31to60: 0,
    days61to90: 0,
    days90Plus: 0,
  };

  for (const inv of invoices) {
    const totals = calculateInvoiceTotals(inv);
    const total = convertCurrency(totals.total, inv.currency || targetCurrency, targetCurrency);
    const paid = convertCurrency(totals.paidAmount, inv.currency || targetCurrency, targetCurrency);
    const due = convertCurrency(totals.balanceDue, inv.currency || targetCurrency, targetCurrency);

    totalInvoicedAr += total;
    collectedAr += paid;
    outstandingAr += due;

    if (due > 0.01) {
      openInvoiceCount++;
      const daysPastDue = calculateDaysBetween(inv.dueDate, referenceDate);
      const isOverdue = inv.status === 'overdue' || daysPastDue > 0;
      if (isOverdue) {
        overdueAr += due;
        overdueInvoiceCount++;
      }

      if (daysPastDue <= 0) {
        arAging.current = Math.round((arAging.current + due) * 100) / 100;
      } else if (daysPastDue <= 30) {
        arAging.days1to30 = Math.round((arAging.days1to30 + due) * 100) / 100;
      } else if (daysPastDue <= 60) {
        arAging.days31to60 = Math.round((arAging.days31to60 + due) * 100) / 100;
      } else if (daysPastDue <= 90) {
        arAging.days61to90 = Math.round((arAging.days61to90 + due) * 100) / 100;
      } else {
        arAging.days90Plus = Math.round((arAging.days90Plus + due) * 100) / 100;
      }
    }
  }

  let totalPayablesAp = 0;
  let paidPayablesAp = 0;
  let openPayablesAp = 0;
  let overduePayablesAp = 0;
  let upcomingDue14DaysAp = 0;
  let unpaidPayablesCount = 0;
  let overduePayablesCount = 0;

  const apAging: AgingBuckets = {
    current: 0,
    days1to30: 0,
    days31to60: 0,
    days61to90: 0,
    days90Plus: 0,
  };

  for (const bill of receivedInvoices) {
    const gross = convertCurrency(
      bill.amount + bill.taxAmount,
      bill.currency || targetCurrency,
      targetCurrency
    );
    totalPayablesAp += gross;
    if (bill.paid) {
      paidPayablesAp += gross;
    } else {
      openPayablesAp += gross;
      unpaidPayablesCount++;
      const daysPastDue = calculateDaysBetween(bill.dueDate, referenceDate);
      const daysUntilDue = calculateDaysBetween(referenceDate, bill.dueDate);
      if (daysPastDue > 0) {
        overduePayablesAp += gross;
        overduePayablesCount++;
      } else if (daysUntilDue >= 0 && daysUntilDue <= 14) {
        upcomingDue14DaysAp += gross;
      }

      if (daysPastDue <= 0) {
        apAging.current = Math.round((apAging.current + gross) * 100) / 100;
      } else if (daysPastDue <= 30) {
        apAging.days1to30 = Math.round((apAging.days1to30 + gross) * 100) / 100;
      } else if (daysPastDue <= 60) {
        apAging.days31to60 = Math.round((apAging.days31to60 + gross) * 100) / 100;
      } else if (daysPastDue <= 90) {
        apAging.days61to90 = Math.round((apAging.days61to90 + gross) * 100) / 100;
      } else {
        apAging.days90Plus = Math.round((apAging.days90Plus + gross) * 100) / 100;
      }
    }
  }

  totalInvoicedAr = Math.round(totalInvoicedAr * 100) / 100;
  collectedAr = Math.round(collectedAr * 100) / 100;
  outstandingAr = Math.round(outstandingAr * 100) / 100;
  overdueAr = Math.round(overdueAr * 100) / 100;

  totalPayablesAp = Math.round(totalPayablesAp * 100) / 100;
  paidPayablesAp = Math.round(paidPayablesAp * 100) / 100;
  openPayablesAp = Math.round(openPayablesAp * 100) / 100;
  overduePayablesAp = Math.round(overduePayablesAp * 100) / 100;
  upcomingDue14DaysAp = Math.round(upcomingDue14DaysAp * 100) / 100;

  const arCollectionRatePct =
    totalInvoicedAr > 0 ? Math.round((collectedAr / totalInvoicedAr) * 1000) / 10 : 0;

  const netReceivablePayablePosition = Math.round((outstandingAr - openPayablesAp) * 100) / 100;
  const arToApCoverageRatio =
    openPayablesAp > 0 ? Math.round((outstandingAr / openPayablesAp) * 100) / 100 : outstandingAr > 0 ? 99.9 : 1;

  return {
    totalInvoicedAr,
    collectedAr,
    outstandingAr,
    overdueAr,
    overdueInvoiceCount,
    openInvoiceCount,
    arCollectionRatePct,
    arAging,
    totalPayablesAp,
    paidPayablesAp,
    openPayablesAp,
    overduePayablesAp,
    upcomingDue14DaysAp,
    unpaidPayablesCount,
    overduePayablesCount,
    apAging,
    netReceivablePayablePosition,
    arToApCoverageRatio,
  };
}

export interface InvoiceAnalyticsReport {
  invoiceCount: number;
  // Invoice Amount Distribution Percentiles
  meanAmount: number;
  minAmount: number;
  maxAmount: number;
  p50Amount: number;
  p75Amount: number;
  p90Amount: number;
  p95Amount: number;
  p99Amount: number;

  // Settlement & Collection Velocity (Days to Pay)
  settledCount: number;
  avgDaysToPay: number; // DSO
  p50DaysToPay: number;
  p90DaysToPay: number;
  p95DaysToPay: number;
  p99DaysToPay: number;
  onTimePaymentRatePct: number;

  // Status distribution
  statusCounts: Record<InvoiceStatus, number>;
}

export function calculateInvoiceAnalytics(
  invoices: Invoice[],
  referenceDate = '2026-11-22',
  targetCurrency = 'USD'
): InvoiceAnalyticsReport {
  const statusCounts: Record<InvoiceStatus, number> = {
    draft: 0,
    sent: 0,
    viewed: 0,
    partially_paid: 0,
    paid: 0,
    overdue: 0,
  };

  if (invoices.length === 0) {
    return {
      invoiceCount: 0,
      meanAmount: 0,
      minAmount: 0,
      maxAmount: 0,
      p50Amount: 0,
      p75Amount: 0,
      p90Amount: 0,
      p95Amount: 0,
      p99Amount: 0,
      settledCount: 0,
      avgDaysToPay: 0,
      p50DaysToPay: 0,
      p90DaysToPay: 0,
      p95DaysToPay: 0,
      p99DaysToPay: 0,
      onTimePaymentRatePct: 0,
      statusCounts,
    };
  }

  const amounts: number[] = [];
  const daysToPaySamples: number[] = [];
  let onTimeCount = 0;

  for (const inv of invoices) {
    statusCounts[inv.status] = (statusCounts[inv.status] ?? 0) + 1;
    const totals = calculateInvoiceTotals(inv);
    const totalConv = convertCurrency(totals.total, inv.currency || targetCurrency, targetCurrency);
    amounts.push(totalConv);

    if (inv.payments && inv.payments.length > 0) {
      // Find latest payment date for this invoice
      const sortedPayDates = inv.payments
        .map((p) => p.date)
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b));
      const latestPayDate = sortedPayDates[sortedPayDates.length - 1] ?? referenceDate;
      const days = Math.max(0, calculateDaysBetween(inv.issueDate, latestPayDate));
      daysToPaySamples.push(days);
      if (latestPayDate <= inv.dueDate) {
        onTimeCount++;
      }
    }
  }

  const sumAmounts = amounts.reduce((s, a) => s + a, 0);
  const meanAmount = Math.round((sumAmounts / amounts.length) * 100) / 100;
  const minAmount = Math.round(Math.min(...amounts) * 100) / 100;
  const maxAmount = Math.round(Math.max(...amounts) * 100) / 100;

  const avgDaysToPay =
    daysToPaySamples.length > 0
      ? Math.round(
          (daysToPaySamples.reduce((s, d) => s + d, 0) / daysToPaySamples.length) * 10
        ) / 10
      : 0;

  const onTimePaymentRatePct =
    daysToPaySamples.length > 0
      ? Math.round((onTimeCount / daysToPaySamples.length) * 1000) / 10
      : 0;

  return {
    invoiceCount: invoices.length,
    meanAmount,
    minAmount,
    maxAmount,
    p50Amount: calculatePercentile(amounts, 50),
    p75Amount: calculatePercentile(amounts, 75),
    p90Amount: calculatePercentile(amounts, 90),
    p95Amount: calculatePercentile(amounts, 95),
    p99Amount: calculatePercentile(amounts, 99),
    settledCount: daysToPaySamples.length,
    avgDaysToPay,
    p50DaysToPay: calculatePercentile(daysToPaySamples, 50),
    p90DaysToPay: calculatePercentile(daysToPaySamples, 90),
    p95DaysToPay: calculatePercentile(daysToPaySamples, 95),
    p99DaysToPay: calculatePercentile(daysToPaySamples, 99),
    onTimePaymentRatePct,
    statusCounts,
  };
}

export type InvoiceStatusFilter = 'all' | 'unpaid' | InvoiceStatus;

export interface InvoiceFilterCriteria {
  query?: string;
  clientId?: string; // 'all' or specific client ID
  status?: InvoiceStatusFilter;
  dateField?: 'issueDate' | 'dueDate';
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string; // YYYY-MM-DD
}

export function filterInvoices(
  invoices: Invoice[],
  clients: Client[],
  criteria: InvoiceFilterCriteria
): Invoice[] {
  const clientMap = new Map(clients.map((c) => [c.id, c]));
  const q = (criteria.query ?? '').trim().toLowerCase();
  const clientIdFilter = criteria.clientId && criteria.clientId !== 'all' ? criteria.clientId : null;
  const statusFilter = criteria.status && criteria.status !== 'all' ? criteria.status : null;
  const dateField = criteria.dateField ?? 'issueDate';
  const dateFrom = (criteria.dateFrom ?? '').trim();
  const dateTo = (criteria.dateTo ?? '').trim();

  return invoices.filter((inv) => {
    if (clientIdFilter && inv.clientId !== clientIdFilter) {
      return false;
    }

    if (statusFilter) {
      if (statusFilter === 'unpaid') {
        if (inv.status === 'paid' || inv.status === 'draft') return false;
      } else if (inv.status !== statusFilter) {
        return false;
      }
    }

    const targetDate = dateField === 'dueDate' ? inv.dueDate : inv.issueDate;
    if (dateFrom && targetDate < dateFrom) return false;
    if (dateTo && targetDate > dateTo) return false;

    if (q) {
      const client = clientMap.get(inv.clientId);
      const haystacks = [
        inv.invoiceNumber,
        inv.poNumber ?? '',
        inv.notes ?? '',
        client?.name ?? '',
        client?.contactName ?? '',
        client?.email ?? '',
        ...inv.items.map((it) => it.description),
      ];
      const matches = haystacks.some((h) => h.toLowerCase().includes(q));
      if (!matches) return false;
    }

    return true;
  });
}

export interface CustomerSummary {
  client: Client;
  invoiceCount: number;
  totalInvoiced: number;
  totalPaid: number;
  outstandingBalance: number;
  overdueBalance: number;
  activeRecurringCount: number;
  avgDaysToPay: number;
  creditLimit: number;
  creditUtilizationPct: number;
  lastInvoiceDate: string | null;
  linkedInvoices: Invoice[];
}

export function calculateCustomerSummaries(
  clients: Client[],
  invoices: Invoice[],
  schedules: RecurringInvoiceSchedule[] = [],
  referenceDate = '2026-11-22',
  targetCurrency = 'USD'
): CustomerSummary[] {
  return clients.map((client) => {
    const linkedInvoices = invoices
      .filter((inv) => inv.clientId === client.id)
      .sort((a, b) => b.issueDate.localeCompare(a.issueDate));

    let totalInvoiced = 0;
    let totalPaid = 0;
    let outstandingBalance = 0;
    let overdueBalance = 0;
    const daysSamples: number[] = [];

    for (const inv of linkedInvoices) {
      const totals = calculateInvoiceTotals(inv);
      const total = convertCurrency(totals.total, inv.currency || targetCurrency, targetCurrency);
      const paid = convertCurrency(
        totals.paidAmount,
        inv.currency || targetCurrency,
        targetCurrency
      );
      const due = convertCurrency(
        totals.balanceDue,
        inv.currency || targetCurrency,
        targetCurrency
      );

      totalInvoiced += total;
      totalPaid += paid;
      outstandingBalance += due;

      if (due > 0.01 && (inv.status === 'overdue' || calculateDaysBetween(inv.dueDate, referenceDate) > 0)) {
        overdueBalance += due;
      }

      if (inv.payments && inv.payments.length > 0) {
        const latest = [...inv.payments]
          .map((p) => p.date)
          .sort((a, b) => a.localeCompare(b))
          .pop();
        if (latest) {
          daysSamples.push(Math.max(0, calculateDaysBetween(inv.issueDate, latest)));
        }
      }
    }

    const activeRecurringCount = schedules.filter(
      (s) => s.clientId === client.id && s.active
    ).length;

    const avgDaysToPay =
      daysSamples.length > 0
        ? Math.round((daysSamples.reduce((s, d) => s + d, 0) / daysSamples.length) * 10) / 10
        : 0;

    const creditLimit = client.creditLimit ?? 15000;
    const creditUtilizationPct =
      creditLimit > 0
        ? Math.round((outstandingBalance / creditLimit) * 1000) / 10
        : 0;

    return {
      client,
      invoiceCount: linkedInvoices.length,
      totalInvoiced: Math.round(totalInvoiced * 100) / 100,
      totalPaid: Math.round(totalPaid * 100) / 100,
      outstandingBalance: Math.round(outstandingBalance * 100) / 100,
      overdueBalance: Math.round(overdueBalance * 100) / 100,
      activeRecurringCount,
      avgDaysToPay,
      creditLimit,
      creditUtilizationPct,
      lastInvoiceDate: linkedInvoices[0]?.issueDate ?? null,
      linkedInvoices,
    };
  });
}
