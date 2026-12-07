import { calculateInvoiceTotals } from './financeEngine';
import type { Client, Invoice, InvoiceStatus } from './types';

export interface ClientPortalSummary {
  totalBilled: number;
  totalPaid: number;
  outstandingBalance: number;
  overdueBalance: number;
  openInvoiceCount: number;
  overdueInvoiceCount: number;
  paidInvoiceCount: number;
}

export interface ConsolidatedPaymentRow {
  id: string;
  receiptNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  date: string;
  dueDate: string;
  amount: number;
  currency: string;
  status: 'completed' | 'pending';
  method: string;
  reference: string;
  notes: string;
  invoiceStatus: InvoiceStatus;
  remainingBalance: number;
}

export function generateClientPortalAccessCode(client: Pick<Client, 'id' | 'name' | 'taxId'>): string {
  const prefix = client.name
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 3)
    .padEnd(3, 'X');
  const suffixSeed = (client.taxId || client.id)
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(-4)
    .padStart(4, '0');
  return `${prefix}-${suffixSeed}`;
}

export function authenticatePortalClient(params: {
  email: string;
  accessCredential: string;
  clients: Client[];
  invoices: Invoice[];
}): { ok: boolean; client?: Client; error?: string } {
  const normalizedEmail = params.email.trim().toLowerCase();
  const normalizedCred = params.accessCredential.trim().toUpperCase();

  if (!normalizedEmail || !normalizedCred) {
    return {
      ok: false,
      error: 'Enter both your billing email address and your Portal Access Code or Invoice #.',
    };
  }

  const client = params.clients.find(
    (c) => c.email.trim().toLowerCase() === normalizedEmail
  );
  if (!client) {
    return {
      ok: false,
      error: 'No customer portal account matched that billing email address.',
    };
  }

  const expectedCode = generateClientPortalAccessCode(client).toUpperCase();
  const clientInvoiceNumbers = params.invoices
    .filter((inv) => inv.clientId === client.id)
    .map((inv) => inv.invoiceNumber.trim().toUpperCase());

  if (normalizedCred === expectedCode || clientInvoiceNumbers.includes(normalizedCred)) {
    return { ok: true, client };
  }

  return {
    ok: false,
    error: 'Invalid Portal Access Code or Invoice number for that account.',
  };
}

export function calculateClientPortalSummary(
  clientInvoices: Invoice[],
  referenceDate = new Date().toISOString().slice(0, 10)
): ClientPortalSummary {
  let totalBilled = 0;
  let totalPaid = 0;
  let outstandingBalance = 0;
  let overdueBalance = 0;
  let openInvoiceCount = 0;
  let overdueInvoiceCount = 0;
  let paidInvoiceCount = 0;

  for (const inv of clientInvoices) {
    if (inv.status === 'draft') continue;
    const totals = calculateInvoiceTotals(inv);
    totalBilled += totals.total;
    totalPaid += totals.paidAmount;

    if (totals.balanceDue > 0.01) {
      outstandingBalance += totals.balanceDue;
      openInvoiceCount++;
      const isOverdue = inv.status === 'overdue' || inv.dueDate < referenceDate;
      if (isOverdue) {
        overdueBalance += totals.balanceDue;
        overdueInvoiceCount++;
      }
    } else {
      paidInvoiceCount++;
    }
  }

  return {
    totalBilled: Math.round(totalBilled * 100) / 100,
    totalPaid: Math.round(totalPaid * 100) / 100,
    outstandingBalance: Math.round(outstandingBalance * 100) / 100,
    overdueBalance: Math.round(overdueBalance * 100) / 100,
    openInvoiceCount,
    overdueInvoiceCount,
    paidInvoiceCount,
  };
}

export function validateOnlinePortalPayment(params: {
  amount: number;
  balanceDue: number;
  methodType: 'card' | 'ach' | 'wire';
  payerName: string;
  accountLast4OrRef: string;
}): { valid: boolean; error?: string; normalizedAmount?: number; methodLabel?: string } {
  const amt = Math.round(Number(params.amount) * 100) / 100;
  if (!Number.isFinite(amt) || amt <= 0) {
    return { valid: false, error: 'Payment amount must be greater than zero.' };
  }
  if (amt > params.balanceDue + 0.01) {
    return {
      valid: false,
      error: `Payment amount exceeds remaining invoice balance (${params.balanceDue.toFixed(2)}).`,
    };
  }
  if (!params.payerName.trim()) {
    return { valid: false, error: 'Enter the cardholder or authorized payer name.' };
  }
  const cleanDigits = params.accountLast4OrRef.replace(/\D/g, '');
  if (params.methodType === 'card' && cleanDigits.length < 12) {
    return { valid: false, error: 'Enter a valid card number (12-19 digits).' };
  }
  if (params.methodType === 'ach' && cleanDigits.length < 4) {
    return { valid: false, error: 'Enter at least the last 4 digits of your bank account.' };
  }
  if (params.methodType === 'wire' && params.accountLast4OrRef.trim().length < 4) {
    return { valid: false, error: 'Enter your wire confirmation or trace number.' };
  }

  const last4 = cleanDigits.slice(-4) || params.accountLast4OrRef.trim().slice(-4).toUpperCase();
  const methodLabel =
    params.methodType === 'card'
      ? `Online Card •••• ${last4}`
      : params.methodType === 'ach'
      ? `ACH Bank Transfer •••• ${last4}`
      : `Instant Wire (${last4})`;

  return {
    valid: true,
    normalizedAmount: amt,
    methodLabel,
  };
}

/**
 * Builds a consolidated payment history table combining:
 * - Completed payments recorded against the client's invoices
 * - Pending payment obligations for open/partially-paid/overdue invoices with remaining balance
 */
export function buildClientConsolidatedPaymentHistory(
  clientInvoices: Invoice[],
  filterStatus: 'all' | 'completed' | 'pending' = 'all'
): ConsolidatedPaymentRow[] {
  const rows: ConsolidatedPaymentRow[] = [];

  for (const inv of clientInvoices) {
    const totals = calculateInvoiceTotals(inv);

    for (let idx = 0; idx < inv.payments.length; idx++) {
      const p = inv.payments[idx];
      rows.push({
        id: `completed_${inv.id}_${p.id}`,
        receiptNumber: `RCPT-${inv.invoiceNumber.replace(/[^A-Z0-9-]/gi, '')}-${String(idx + 1).padStart(2, '0')}`,
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        date: p.date,
        dueDate: inv.dueDate,
        amount: p.amount,
        currency: inv.currency,
        status: 'completed',
        method: p.method || 'Online Settlement',
        reference: p.reference || p.id.toUpperCase(),
        notes: p.notes || `Settled against ${inv.invoiceNumber}`,
        invoiceStatus: inv.status,
        remainingBalance: totals.balanceDue,
      });
    }

    if (inv.status !== 'draft' && totals.balanceDue > 0.01) {
      rows.push({
        id: `pending_${inv.id}`,
        receiptNumber: `PEND-${inv.invoiceNumber.replace(/[^A-Z0-9-]/gi, '')}`,
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        date: inv.issueDate,
        dueDate: inv.dueDate,
        amount: totals.balanceDue,
        currency: inv.currency,
        status: 'pending',
        method: 'Awaiting Settlement',
        reference: inv.poNumber || inv.invoiceNumber,
        notes:
          inv.status === 'overdue'
            ? `Past due since ${inv.dueDate} · Immediate payment requested`
            : `Scheduled balance due by ${inv.dueDate}`,
        invoiceStatus: inv.status,
        remainingBalance: totals.balanceDue,
      });
    }
  }

  const filtered =
    filterStatus === 'all' ? rows : rows.filter((r) => r.status === filterStatus);

  return filtered.sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === 'pending' ? -1 : 1;
    }
    return b.date.localeCompare(a.date);
  });
}
