import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileText,
  Lock,
  LogOut,
  Receipt,
  ShieldCheck,
} from 'lucide-react';
import type { Invoice } from '../domain/types';
import { calculateInvoiceTotals, formatMoney } from '../domain/financeEngine';
import {
  authenticatePortalClient,
  buildClientConsolidatedPaymentHistory,
  calculateClientPortalSummary,
  generateClientPortalAccessCode,
  validateOnlinePortalPayment,
  type ConsolidatedPaymentRow,
} from '../domain/clientPortal';
import { exportInvoicePdf, exportPaymentReceiptPdf } from '../utils/fileExporters';
import { useBudgetStore } from '../store/useBudgetStore';
import { Modal } from '../components/Modal';

export function ClientPortalPage() {
  const { db, addInvoicePayment } = useBudgetStore();

  const [emailInput, setEmailInput] = useState('');
  const [credentialInput, setCredentialInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signedInClientId, setSignedInClientId] = useState<string | null>(null);

  const [paymentHistoryFilter, setPaymentHistoryFilter] = useState<'all' | 'completed' | 'pending'>(
    'all'
  );
  const [portalStatusNotice, setPortalStatusNotice] = useState<string | null>(null);

  // Online Checkout Modal state (card/account fields cleared immediately after submission)
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethodType, setPayMethodType] = useState<'card' | 'ach' | 'wire'>('card');
  const [payerName, setPayerName] = useState('');
  const [accountOrCardNumber, setAccountOrCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const activeClient = useMemo(
    () => db.clients.find((c) => c.id === signedInClientId) ?? null,
    [db.clients, signedInClientId]
  );

  const clientInvoices = useMemo(
    () =>
      activeClient
        ? db.invoices
            .filter((inv) => inv.clientId === activeClient.id && inv.status !== 'draft')
            .sort((a, b) => b.issueDate.localeCompare(a.issueDate))
        : [],
    [db.invoices, activeClient]
  );

  const portalSummary = useMemo(
    () => calculateClientPortalSummary(clientInvoices, '2026-11-22'),
    [clientInvoices]
  );

  const allConsolidatedPayments = useMemo(
    () => buildClientConsolidatedPaymentHistory(clientInvoices, 'all'),
    [clientInvoices]
  );

  const filteredConsolidatedPayments = useMemo(
    () => buildClientConsolidatedPaymentHistory(clientInvoices, paymentHistoryFilter),
    [clientInvoices, paymentHistoryFilter]
  );

  const completedCount = useMemo(
    () => allConsolidatedPayments.filter((r) => r.status === 'completed').length,
    [allConsolidatedPayments]
  );
  const pendingCount = useMemo(
    () => allConsolidatedPayments.filter((r) => r.status === 'pending').length,
    [allConsolidatedPayments]
  );

  const clientCurrency = activeClient?.currency ?? 'USD';

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const res = authenticatePortalClient({
      email: emailInput,
      accessCredential: credentialInput,
      clients: db.clients,
      invoices: db.invoices,
    });
    if (!res.ok || !res.client) {
      setAuthError(res.error ?? 'Authentication failed.');
      return;
    }
    setAuthError(null);
    setSignedInClientId(res.client.id);
    setPortalStatusNotice(null);
  };

  const handleOpenPayModal = (inv: Invoice) => {
    const totals = calculateInvoiceTotals(inv);
    setPayingInvoice(inv);
    setPayAmount(totals.balanceDue.toFixed(2));
    setPayMethodType('card');
    setPayerName(activeClient?.contactName ?? activeClient?.name ?? '');
    setAccountOrCardNumber('');
    setCardExpiry('');
    setCardCvc('');
    setPaymentError(null);
  };

  const handleClosePayModal = () => {
    setPayingInvoice(null);
    setAccountOrCardNumber('');
    setCardExpiry('');
    setCardCvc('');
    setPaymentError(null);
  };

  const handleSubmitOnlinePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice || !activeClient) return;

    const totals = calculateInvoiceTotals(payingInvoice);
    const validation = validateOnlinePortalPayment({
      amount: parseFloat(payAmount),
      balanceDue: totals.balanceDue,
      methodType: payMethodType,
      payerName,
      accountLast4OrRef: accountOrCardNumber,
    });

    if (!validation.valid || !validation.normalizedAmount || !validation.methodLabel) {
      setPaymentError(validation.error ?? 'Invalid payment details.');
      return;
    }

    if (payMethodType === 'card') {
      if (!/^\d{2}\/\d{2,4}$/.test(cardExpiry.trim())) {
        setPaymentError('Enter card expiry in MM/YY format.');
        return;
      }
      if (!/^\d{3,4}$/.test(cardCvc.trim())) {
        setPaymentError('Enter a 3 or 4 digit security code.');
        return;
      }
    }

    const confirmationRef = `PORTAL-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const todayIso = '2026-11-22';

    addInvoicePayment(
      payingInvoice.id,
      {
        date: todayIso,
        amount: validation.normalizedAmount,
        method: validation.methodLabel,
        reference: confirmationRef,
        notes: `Client Portal online checkout by ${payerName.trim()}`,
      },
      { syncToLedger: true }
    );

    const paidAmountFormatted = formatMoney(validation.normalizedAmount, payingInvoice.currency);
    const invNum = payingInvoice.invoiceNumber;

    // Clear sensitive payment inputs immediately
    setAccountOrCardNumber('');
    setCardExpiry('');
    setCardCvc('');
    setPayingInvoice(null);
    setPaymentError(null);

    setPortalStatusNotice(
      `Payment of ${paidAmountFormatted} received for ${invNum} (Ref ${confirmationRef}) and recorded in the Ledger.`
    );
  };

  const handleDownloadReceipt = (row: ConsolidatedPaymentRow) => {
    if (!activeClient) return;
    exportPaymentReceiptPdf({
      receiptNumber: row.receiptNumber,
      status: row.status,
      date: row.date,
      dueDate: row.dueDate,
      amount: row.amount,
      currency: row.currency,
      method: row.method,
      reference: row.reference,
      notes: row.notes,
      invoiceNumber: row.invoiceNumber,
      client: activeClient,
      company: db.companyProfile,
      remainingBalance: row.remainingBalance,
    });
    setPortalStatusNotice(`Downloaded receipt PDF (${row.receiptNumber}.pdf).`);
  };

  if (!activeClient) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--md-outline-variant)] pb-4">
          <div>
            <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
              {db.companyProfile.companyName} · Customer Billing & Checkout
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
              Client Portal Sign In
            </h1>
          </div>
          <Link
            to="/business"
            className="m3-btn-outlined px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Business Hub
          </Link>
        </div>

        <section className="m3-card p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold">Access Your Invoices & Payment History</h2>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                Sign in with your billing email address and either your Portal Access Code or any of your Invoice numbers.
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="portal-email" className="block text-xs font-semibold mb-1.5">
                  Billing Email Address
                </label>
                <input
                  id="portal-email"
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="finance@heliosbiotech.example"
                  className="m3-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="portal-code" className="block text-xs font-semibold mb-1.5">
                  Portal Access Code or Invoice #
                </label>
                <input
                  id="portal-code"
                  type="text"
                  required
                  value={credentialInput}
                  onChange={(e) => setCredentialInput(e.target.value)}
                  placeholder="e.g. HEL-2810 or INV-2026-042"
                  className="m3-input w-full px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
            </div>

            {authError && (
              <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                {authError}
              </p>
            )}

            <div className="flex justify-end">
              <button type="submit" className="m3-btn-filled px-5 py-2.5 text-xs font-semibold">
                Sign In to Client Portal
              </button>
            </div>
          </form>

          <div className="pt-4 border-t border-[var(--md-outline-variant)] space-y-2.5">
            <p className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
              Quick Fill Customer Credentials
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {db.clients.slice(0, 4).map((c) => {
                const code = generateClientPortalAccessCode(c);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setEmailInput(c.email);
                      setCredentialInput(code);
                      setAuthError(null);
                    }}
                    className="text-left rounded-[16px] border border-[var(--md-outline-variant)] px-3.5 py-2.5 hover:bg-[var(--md-surface-container-low)] transition-colors"
                  >
                    <p className="text-xs font-bold">{c.name}</p>
                    <p className="text-[11px] font-mono text-[var(--md-on-surface-variant)] truncate mt-0.5">
                      {c.email} · {code}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--md-outline-variant)] pb-5">
        <div>
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            {db.companyProfile.companyName} · Portal Code{' '}
            <span className="font-mono font-semibold">
              {generateClientPortalAccessCode(activeClient)}
            </span>
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
            {activeClient.name}
          </h1>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
            {activeClient.contactName} · {activeClient.email}
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <Link
            to="/business"
            className="m3-btn-outlined px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Business Hub
          </Link>
          <button
            type="button"
            onClick={() => {
              setSignedInClientId(null);
              setPortalStatusNotice(null);
            }}
            className="m3-btn-tonal px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {portalStatusNotice && (
        <div
          role="status"
          className="rounded-[16px] border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/35 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{portalStatusNotice}</span>
        </div>
      )}

      {/* Account Summary KPIs */}
      <section aria-label="Client billing summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Total Billed</p>
          <p className="font-mono tabular-nums text-2xl font-bold mt-2">
            {formatMoney(portalSummary.totalBilled, clientCurrency)}
          </p>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-1.5 font-mono">
            {clientInvoices.length} issued invoice{clientInvoices.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Paid to Date</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-2">
            {formatMoney(portalSummary.totalPaid, clientCurrency)}
          </p>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-1.5 font-mono">
            {portalSummary.paidInvoiceCount} settled
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Outstanding Balance</p>
          <p className="font-mono tabular-nums text-2xl font-bold mt-2">
            {formatMoney(portalSummary.outstandingBalance, clientCurrency)}
          </p>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-1.5 font-mono">
            {portalSummary.openInvoiceCount} open invoice{portalSummary.openInvoiceCount === 1 ? '' : 's'}
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Overdue Balance</p>
          <p
            className={`font-mono tabular-nums text-2xl font-bold mt-2 ${
              portalSummary.overdueBalance > 0
                ? 'text-rose-700 dark:text-rose-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatMoney(portalSummary.overdueBalance, clientCurrency)}
          </p>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-1.5 font-mono">
            {portalSummary.overdueInvoiceCount} past due
          </p>
        </div>
      </section>

      {/* Invoice History */}
      <section className="m3-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--md-outline-variant)] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold">Invoice History</h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              Inspect statements, download official PDFs, or settle open balances online
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--md-outline-variant)] text-xs font-semibold text-[var(--md-on-surface-variant)] bg-[var(--md-surface-container-low)]">
                <th className="py-3.5 px-5">Invoice #</th>
                <th className="py-3.5 px-4">Issue Date</th>
                <th className="py-3.5 px-4">Due Date</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Total</th>
                <th className="py-3.5 px-4 text-right">Balance Due</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--md-outline-variant)]">
              {clientInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-5 text-center text-xs text-[var(--md-on-surface-variant)]">
                    No invoices have been issued to this account yet.
                  </td>
                </tr>
              ) : (
                clientInvoices.map((inv) => {
                  const totals = calculateInvoiceTotals(inv);
                  return (
                    <tr key={inv.id} className="hover:bg-[var(--md-surface-container-low)]/60">
                      <td className="py-3.5 px-5 font-mono font-bold">{inv.invoiceNumber}</td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[var(--md-on-surface-variant)]">
                        {inv.issueDate}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[var(--md-on-surface-variant)]">
                        {inv.dueDate}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold capitalize">
                        <span
                          className={
                            inv.status === 'paid'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : inv.status === 'overdue'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }
                        >
                          {inv.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        {formatMoney(totals.total, inv.currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold">
                        {formatMoney(totals.balanceDue, inv.currency)}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => exportInvoicePdf(inv, activeClient, db.companyProfile)}
                            className="m3-btn-outlined px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            PDF
                          </button>
                          {totals.balanceDue > 0.01 && (
                            <button
                              type="button"
                              onClick={() => handleOpenPayModal(inv)}
                              className="m3-btn-filled px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              Pay Now
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Consolidated Payment History (Completed + Pending + Download Receipt) */}
      <section aria-label="Consolidated payment history" className="m3-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--md-outline-variant)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[var(--md-primary)]" />
              <h2 className="font-display text-base font-bold">Consolidated Payment History</h2>
            </div>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              Unified ledger of settled receipts ({completedCount} completed) and open balances ({pendingCount} pending)
            </p>
          </div>

          <div className="m3-segmented inline-flex items-center self-start sm:self-auto" role="tablist" aria-label="Filter payment history status">
            {(
              [
                { id: 'all', label: `All (${allConsolidatedPayments.length})` },
                { id: 'completed', label: `Completed (${completedCount})` },
                { id: 'pending', label: `Pending (${pendingCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={paymentHistoryFilter === tab.id}
                onClick={() => setPaymentHistoryFilter(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                  paymentHistoryFilter === tab.id
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                    : 'text-[var(--md-on-surface-variant)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--md-outline-variant)] text-xs font-semibold text-[var(--md-on-surface-variant)] bg-[var(--md-surface-container-low)]">
                <th className="py-3.5 px-5">Receipt / Ref #</th>
                <th className="py-3.5 px-4">Invoice</th>
                <th className="py-3.5 px-4">Date / Due</th>
                <th className="py-3.5 px-4">Method</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Amount</th>
                <th className="py-3.5 px-5 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--md-outline-variant)]">
              {filteredConsolidatedPayments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-5 text-center text-xs text-[var(--md-on-surface-variant)]">
                    No {paymentHistoryFilter === 'all' ? '' : paymentHistoryFilter} payment records match this filter.
                  </td>
                </tr>
              ) : (
                filteredConsolidatedPayments.map((row) => (
                  <tr key={row.id} className="hover:bg-[var(--md-surface-container-low)]/60">
                    <td className="py-3.5 px-5">
                      <p className="font-mono text-xs font-bold">{row.receiptNumber}</p>
                      <p className="text-[11px] text-[var(--md-on-surface-variant)] truncate max-w-[200px]">
                        Ref: {row.reference}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold">{row.invoiceNumber}</td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-[var(--md-on-surface-variant)]">
                      {row.status === 'completed' ? row.date : `Due ${row.dueDate}`}
                    </td>
                    <td className="py-3.5 px-4 text-xs">{row.method}</td>
                    <td className="py-3.5 px-4 text-xs font-semibold">
                      {row.status === 'completed' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Completed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                          <Clock className="w-3.5 h-3.5" />
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold">
                      {formatMoney(row.amount, row.currency)}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleDownloadReceipt(row)}
                        aria-label={`Download Receipt for ${row.receiptNumber}`}
                        className="m3-btn-tonal px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download Receipt
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Online Direct Payment Checkout Modal */}
      <Modal
        open={Boolean(payingInvoice)}
        onClose={handleClosePayModal}
        title={
          payingInvoice
            ? `Pay Invoice ${payingInvoice.invoiceNumber}`
            : 'Online Payment Checkout'
        }
      >
        {payingInvoice && (
          <form onSubmit={handleSubmitOnlinePayment} className="space-y-4">
            <div className="rounded-[16px] bg-[var(--md-surface-container-low)] p-3.5 flex items-center justify-between text-xs">
              <span className="text-[var(--md-on-surface-variant)]">Remaining Balance</span>
              <span className="font-mono tabular-nums text-base font-bold">
                {formatMoney(calculateInvoiceTotals(payingInvoice).balanceDue, payingInvoice.currency)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="cp-amount" className="block text-xs font-semibold mb-1.5">
                  Payment Amount ({payingInvoice.currency})
                </label>
                <input
                  id="cp-amount"
                  type="number"
                  step="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="m3-input w-full px-3.5 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="cp-method" className="block text-xs font-semibold mb-1.5">
                  Payment Rail
                </label>
                <select
                  id="cp-method"
                  value={payMethodType}
                  onChange={(e) => {
                    setPayMethodType(e.target.value as 'card' | 'ach' | 'wire');
                    setAccountOrCardNumber('');
                    setPaymentError(null);
                  }}
                  className="m3-input w-full px-3.5 py-2 text-sm"
                >
                  <option value="card">Credit / Debit Card</option>
                  <option value="ach">ACH Bank Transfer</option>
                  <option value="wire">Instant Wire Transfer</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="cp-payer" className="block text-xs font-semibold mb-1.5">
                Authorized Payer / Cardholder Name
              </label>
              <input
                id="cp-payer"
                type="text"
                required
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm"
              />
            </div>

            {payMethodType === 'card' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label htmlFor="cp-account" className="block text-xs font-semibold mb-1.5">
                    Card Number
                  </label>
                  <input
                    id="cp-account"
                    type="text"
                    inputMode="numeric"
                    autoComplete="cc-number"
                    placeholder="4242 4242 4242 4242"
                    value={accountOrCardNumber}
                    onChange={(e) => setAccountOrCardNumber(e.target.value)}
                    className="m3-input w-full px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="cp-exp" className="block text-xs font-semibold mb-1.5">
                    Expiry (MM/YY)
                  </label>
                  <input
                    id="cp-exp"
                    type="text"
                    autoComplete="cc-exp"
                    placeholder="08/29"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(e.target.value)}
                    className="m3-input w-full px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="cp-cvc" className="block text-xs font-semibold mb-1.5">
                    CVC
                  </label>
                  <input
                    id="cp-cvc"
                    type="password"
                    inputMode="numeric"
                    autoComplete="cc-csc"
                    placeholder="424"
                    value={cardCvc}
                    onChange={(e) => setCardCvc(e.target.value)}
                    className="m3-input w-full px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label htmlFor="cp-account" className="block text-xs font-semibold mb-1.5">
                  {payMethodType === 'ach' ? 'Bank Account Number (min 4 digits)' : 'Wire Trace / Reference ID'}
                </label>
                <input
                  id="cp-account"
                  type="text"
                  value={accountOrCardNumber}
                  onChange={(e) => setAccountOrCardNumber(e.target.value)}
                  placeholder={payMethodType === 'ach' ? '000994821' : 'WIRE-884210'}
                  className="m3-input w-full px-3.5 py-2 text-sm font-mono"
                />
              </div>
            )}

            <p className="text-[11px] text-[var(--md-on-surface-variant)] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              Card and bank details are validated in memory and masked on receipts (raw numbers are never stored).
            </p>

            {paymentError && (
              <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                {paymentError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleClosePayModal}
                className="m3-btn-outlined px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button type="submit" className="m3-btn-filled px-5 py-2 text-xs font-semibold">
                Submit Online Payment
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
