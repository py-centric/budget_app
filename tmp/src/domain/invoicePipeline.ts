import type { Client, Invoice, InvoiceStatus } from './types';
import { calculateInvoiceTotals, convertCurrency } from './financeEngine';
import { calculateDaysBetween } from './invoiceAnalytics';

export type InvoicePipelineStage = 'draft' | 'sent' | 'viewed' | 'overdue' | 'paid';

export const CORE_PIPELINE_STAGES: readonly Exclude<InvoicePipelineStage, 'draft'>[] = [
  'sent',
  'viewed',
  'overdue',
  'paid',
];

export const ALL_PIPELINE_STAGES: readonly InvoicePipelineStage[] = [
  'draft',
  'sent',
  'viewed',
  'overdue',
  'paid',
];

export const PIPELINE_STAGE_META: Record<
  InvoicePipelineStage,
  {
    id: InvoicePipelineStage;
    label: string;
    shortDescription: string;
  }
> = {
  draft: {
    id: 'draft',
    label: 'Draft',
    shortDescription: 'Unissued drafts in preparation',
  },
  sent: {
    id: 'sent',
    label: 'Sent',
    shortDescription: 'Issued and awaiting client review or settlement',
  },
  viewed: {
    id: 'viewed',
    label: 'Viewed',
    shortDescription: 'Opened by client billing contact, payment pending',
  },
  overdue: {
    id: 'overdue',
    label: 'Overdue',
    shortDescription: 'Past due date with remaining balance unpaid',
  },
  paid: {
    id: 'paid',
    label: 'Paid',
    shortDescription: 'Settled in full',
  },
};

export interface PipelineInvoiceCard {
  invoice: Invoice;
  clientName: string;
  clientEmail: string;
  stage: InvoicePipelineStage;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  convertedTotal: number;
  convertedPaid: number;
  convertedBalanceDue: number;
  targetCurrency: string;
  isPartiallyPaid: boolean;
  daysOverdue: number;
  daysUntilDue: number;
  reminderCount: number;
  lastReminderSentAt?: string;
  canResendReminder: boolean;
}

export interface PipelineStageColumn {
  stage: InvoicePipelineStage;
  label: string;
  shortDescription: string;
  invoiceCount: number;
  totalGrossConverted: number;
  totalOutstandingConverted: number;
  shareOfPipelineValuePct: number;
  cards: PipelineInvoiceCard[];
}

export interface InvoicePipelineSummary {
  targetCurrency: string;
  referenceDate: string;
  totalPipelineGross: number;
  totalOutstanding: number;
  totalCollected: number;
  totalOverdue: number;
  actionableReminderCount: number;
  columns: Record<InvoicePipelineStage, PipelineStageColumn>;
  coreColumns: PipelineStageColumn[];
  allColumns: PipelineStageColumn[];
}

export function resolveInvoicePipelineStage(
  invoice: Invoice,
  referenceDate = '2026-11-23'
): InvoicePipelineStage {
  const totals = calculateInvoiceTotals(invoice);

  if (invoice.status === 'draft') {
    return 'draft';
  }

  if (invoice.status === 'paid' || (totals.total > 0 && totals.balanceDue <= 0.01)) {
    return 'paid';
  }

  const daysPastDue = calculateDaysBetween(invoice.dueDate, referenceDate);
  if (invoice.status === 'overdue' || (totals.balanceDue > 0.01 && daysPastDue > 0)) {
    return 'overdue';
  }

  if (invoice.status === 'viewed') {
    return 'viewed';
  }

  // Includes 'sent' and 'partially_paid' that are not yet past due
  return 'sent';
}

export function canSendReminderForStage(stage: InvoicePipelineStage): boolean {
  return stage === 'sent' || stage === 'viewed' || stage === 'overdue';
}

export function formatInvoiceReminderStatus(
  invoice: Pick<Invoice, 'lastReminderSentAt' | 'reminderCount'>,
  referenceDate = '2026-11-23'
): string | null {
  const count = invoice.reminderCount ?? (invoice.lastReminderSentAt ? 1 : 0);
  if (!invoice.lastReminderSentAt && count <= 0) {
    return null;
  }
  const sentDate = invoice.lastReminderSentAt?.slice(0, 10);
  if (!sentDate) {
    return `Reminded ${count}x`;
  }
  const daysAgo = calculateDaysBetween(sentDate, referenceDate);
  const recency =
    daysAgo <= 0 ? 'today' : daysAgo === 1 ? '1d ago' : `${daysAgo}d ago`;
  return `Reminded ${recency} · ${count}x`;
}

export function buildInvoicePipeline(params: {
  invoices: Invoice[];
  clients: Client[];
  referenceDate?: string;
  targetCurrency?: string;
  fxRatesToUsd?: Record<string, number>;
}): InvoicePipelineSummary {
  const referenceDate = params.referenceDate ?? '2026-11-23';
  const targetCurrency = params.targetCurrency ?? 'USD';
  const clientMap = new Map(params.clients.map((c) => [c.id, c]));

  const bucketCards: Record<InvoicePipelineStage, PipelineInvoiceCard[]> = {
    draft: [],
    sent: [],
    viewed: [],
    overdue: [],
    paid: [],
  };

  let totalPipelineGross = 0;
  let totalOutstanding = 0;
  let totalCollected = 0;
  let totalOverdue = 0;
  let actionableReminderCount = 0;

  for (const inv of params.invoices) {
    const totals = calculateInvoiceTotals(inv);
    const stage = resolveInvoicePipelineStage(inv, referenceDate);
    const client = clientMap.get(inv.clientId);
    const srcCurrency = inv.currency || targetCurrency;

    const convertedTotal = convertCurrency(
      totals.total,
      srcCurrency,
      targetCurrency,
      params.fxRatesToUsd
    );
    const convertedPaid = convertCurrency(
      totals.paidAmount,
      srcCurrency,
      targetCurrency,
      params.fxRatesToUsd
    );
    const convertedBalanceDue = convertCurrency(
      totals.balanceDue,
      srcCurrency,
      targetCurrency,
      params.fxRatesToUsd
    );

    const daysPastDue = Math.max(0, calculateDaysBetween(inv.dueDate, referenceDate));
    const daysUntilDue = Math.max(0, calculateDaysBetween(referenceDate, inv.dueDate));
    const reminderCount = inv.reminderCount ?? (inv.lastReminderSentAt ? 1 : 0);
    const canResendReminder = canSendReminderForStage(stage) && totals.balanceDue > 0.01;

    if (stage !== 'draft') {
      totalPipelineGross += convertedTotal;
      totalOutstanding += convertedBalanceDue;
      totalCollected += convertedPaid;
      if (stage === 'overdue') {
        totalOverdue += convertedBalanceDue;
      }
      if (canResendReminder) {
        actionableReminderCount++;
      }
    }

    bucketCards[stage].push({
      invoice: inv,
      clientName: client?.name ?? 'Unknown Client',
      clientEmail: client?.email ?? 'billing@client.example',
      stage,
      totalAmount: totals.total,
      paidAmount: totals.paidAmount,
      balanceDue: totals.balanceDue,
      convertedTotal,
      convertedPaid,
      convertedBalanceDue,
      targetCurrency,
      isPartiallyPaid: totals.paidAmount > 0 && totals.balanceDue > 0.01,
      daysOverdue: stage === 'overdue' ? daysPastDue : 0,
      daysUntilDue: stage !== 'overdue' && stage !== 'paid' ? daysUntilDue : 0,
      reminderCount,
      lastReminderSentAt: inv.lastReminderSentAt,
      canResendReminder,
    });
  }

  // Sort cards within each stage purposefully:
  // - Overdue: most overdue / highest balance first
  // - Sent / Viewed: soonest dueDate first
  // - Paid / Draft: newest issueDate first
  bucketCards.overdue.sort(
    (a, b) => b.daysOverdue - a.daysOverdue || b.convertedBalanceDue - a.convertedBalanceDue
  );
  bucketCards.sent.sort((a, b) => a.invoice.dueDate.localeCompare(b.invoice.dueDate));
  bucketCards.viewed.sort((a, b) => a.invoice.dueDate.localeCompare(b.invoice.dueDate));
  bucketCards.paid.sort((a, b) => b.invoice.issueDate.localeCompare(a.invoice.issueDate));
  bucketCards.draft.sort((a, b) => b.invoice.issueDate.localeCompare(a.invoice.issueDate));

  totalPipelineGross = Math.round(totalPipelineGross * 100) / 100;
  totalOutstanding = Math.round(totalOutstanding * 100) / 100;
  totalCollected = Math.round(totalCollected * 100) / 100;
  totalOverdue = Math.round(totalOverdue * 100) / 100;

  const buildCol = (stage: InvoicePipelineStage): PipelineStageColumn => {
    const cards = bucketCards[stage];
    const meta = PIPELINE_STAGE_META[stage];
    const totalGrossConverted =
      Math.round(cards.reduce((sum, c) => sum + c.convertedTotal, 0) * 100) / 100;
    const totalOutstandingConverted =
      Math.round(cards.reduce((sum, c) => sum + c.convertedBalanceDue, 0) * 100) / 100;
    const denom = stage === 'draft' ? totalGrossConverted || 1 : totalPipelineGross || 1;
    const shareOfPipelineValuePct =
      stage === 'draft'
        ? 0
        : totalPipelineGross > 0
        ? Math.round((totalGrossConverted / denom) * 1000) / 10
        : 0;

    return {
      stage,
      label: meta.label,
      shortDescription: meta.shortDescription,
      invoiceCount: cards.length,
      totalGrossConverted,
      totalOutstandingConverted,
      shareOfPipelineValuePct,
      cards,
    };
  };

  const columns: Record<InvoicePipelineStage, PipelineStageColumn> = {
    draft: buildCol('draft'),
    sent: buildCol('sent'),
    viewed: buildCol('viewed'),
    overdue: buildCol('overdue'),
    paid: buildCol('paid'),
  };

  return {
    targetCurrency,
    referenceDate,
    totalPipelineGross,
    totalOutstanding,
    totalCollected,
    totalOverdue,
    actionableReminderCount,
    columns,
    coreColumns: CORE_PIPELINE_STAGES.map((st) => columns[st]),
    allColumns: ALL_PIPELINE_STAGES.map((st) => columns[st]),
  };
}

/**
 * Pure Kanban stage transition helper.
 * Ensures moving an invoice between Sent, Viewed, Overdue, Paid, and Draft updates status,
 * due dates (if moved out of overdue), or viewedAt timestamps coherently.
 */
export function applyKanbanStageTransition(
  invoice: Invoice,
  targetStage: InvoicePipelineStage,
  referenceDate = '2026-11-23',
  paymentIdFactory: () => string = () => `ip_${Date.now()}`
): Invoice {
  const totals = calculateInvoiceTotals(invoice);

  if (targetStage === 'draft') {
    return {
      ...invoice,
      status: 'draft',
    };
  }

  if (targetStage === 'paid') {
    if (totals.balanceDue > 0.01) {
      return {
        ...invoice,
        status: 'paid',
        payments: [
          ...invoice.payments,
          {
            id: paymentIdFactory(),
            date: referenceDate,
            amount: totals.balanceDue,
            method: 'Kanban Quick Settlement',
            notes: 'Marked Paid from Invoice Pipeline',
          },
        ],
      };
    }
    return {
      ...invoice,
      status: 'paid',
    };
  }

  // Moving from 'paid' back to an unpaid stage ('sent', 'viewed', 'overdue')
  // removes only synthetic 'Kanban Quick Settlement' payments if present, or updates status if unpaid
  const retainedPayments =
    invoice.status === 'paid'
      ? invoice.payments.filter((p) => p.method !== 'Kanban Quick Settlement')
      : invoice.payments;

  // If moving from Overdue to Sent or Viewed and dueDate was in the past, keep dueDate unless status was manually overdue,
  // wait: resolveInvoicePipelineStage checks `dueDate < referenceDate`!
  // Let's handle that cleanly: if an invoice had `dueDate < referenceDate` and the user explicitly drags it to `Sent` or `Viewed`,
  // extend `dueDate` to `referenceDate` + 7 days so it actually stays in `Sent` or `Viewed` instead of snapping back to `Overdue`!
  const needsDueExtension =
    (targetStage === 'sent' || targetStage === 'viewed') && invoice.dueDate < referenceDate;

  const extendedDueDate = (() => {
    if (!needsDueExtension) return invoice.dueDate;
    const [y, m, d] = referenceDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 7));
    return dt.toISOString().slice(0, 10);
  })();

  const nextStatus: InvoiceStatus =
    targetStage === 'viewed'
      ? 'viewed'
      : targetStage === 'overdue'
      ? 'overdue'
      : retainedPayments.length > 0 &&
        retainedPayments.reduce((s, p) => s + p.amount, 0) > 0
      ? 'partially_paid'
      : 'sent';

  return {
    ...invoice,
    payments: retainedPayments,
    dueDate: extendedDueDate,
    status: nextStatus,
    viewedAt: targetStage === 'viewed' ? invoice.viewedAt ?? referenceDate : invoice.viewedAt,
  };
}
