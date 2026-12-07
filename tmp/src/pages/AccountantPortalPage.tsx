import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { formatMoney } from '../domain/financeEngine';
import {
  buildXeroBankStatementCsv,
  buildXeroBillsCsv,
  buildXeroChartOfAccountsCsv,
  buildXeroSalesInvoicesCsv,
  calculateAccountantAuditSummary,
  createDefaultXeroMappings,
  type XeroAccountMapping,
  type XeroExportKind,
} from '../domain/xeroExport';
import {
  analyzeRunRateAndDeficit,
  calculateLedgerVatPosition,
} from '../domain/runRateAndTax';
import { exportCsvTextFile } from '../utils/fileExporters';
import { useBudgetStore } from '../store/useBudgetStore';

interface AccountantSessionProfile {
  name: string;
  email: string;
  firmName: string;
  licenseNumber?: string;
  role: 'accountant';
}

interface PortalStatusResponse {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
  firmName?: string;
  accountantEmail?: string;
}

export function AccountantPortalPage() {
  const { db, settings } = useBudgetStore();
  const currency = settings.currency;

  const [statusInfo, setStatusInfo] = useState<PortalStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  // Token kept strictly in React state memory (never localStorage/sessionStorage)
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [accountant, setAccountant] = useState<AccountantSessionProfile | null>(null);

  // Setup & Login form inputs
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [firmInput, setFirmInput] = useState('');
  const [licenseInput, setLicenseInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Xero mapping & preview workspace state
  const [mappings, setMappings] = useState<XeroAccountMapping[]>(() =>
    createDefaultXeroMappings(db.categories)
  );
  const [revenueAccountCode, setRevenueAccountCode] = useState('205');
  const [exportScope, setExportScope] = useState<'active' | 'all'>('all');
  const [activeBundleTab, setActiveBundleTab] = useState<XeroExportKind>('bank_statement');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/accountant/status');
        const data = (await res.json()) as PortalStatusResponse;
        if (active) {
          setStatusInfo(data);
          if (data.accountantEmail) {
            setEmailInput(data.accountantEmail);
          }
        }
      } catch {
        if (active) {
          setAuthError('Unable to reach Accountant authentication service.');
        }
      } finally {
        if (active) setStatusLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const scopedTransactions = useMemo(
    () =>
      exportScope === 'active'
        ? db.transactions.filter((t) => t.budgetId === db.activeBudgetId)
        : db.transactions,
    [db.transactions, db.activeBudgetId, exportScope]
  );

  const auditSummary = useMemo(() => calculateAccountantAuditSummary(db), [db]);
  const vatPosition = useMemo(() => calculateLedgerVatPosition(db), [db]);
  const activeBudget = db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];
  const activeTransactions = useMemo(
    () => db.transactions.filter((t) => t.budgetId === activeBudget?.id),
    [db.transactions, activeBudget?.id]
  );
  const totalLiquidBalance = useMemo(
    () => db.accounts.reduce((s, a) => s + a.openingBalance, 0),
    [db.accounts]
  );
  const runRate = useMemo(
    () =>
      analyzeRunRateAndDeficit({
        activeBudget,
        activeTransactions,
        allBudgets: db.budgets,
        allTransactions: db.transactions,
        totalLiquidBalance,
        referenceDate: '2026-11-20',
      }),
    [activeBudget, activeTransactions, db.budgets, db.transactions, totalLiquidBalance]
  );

  const xeroBundles = useMemo(() => {
    return {
      bank_statement: buildXeroBankStatementCsv(scopedTransactions, db, mappings),
      sales_invoices: buildXeroSalesInvoicesCsv(db.invoices, db.clients, revenueAccountCode),
      bills: buildXeroBillsCsv(db.receivedInvoices, mappings),
      chart_of_accounts: buildXeroChartOfAccountsCsv(mappings),
    };
  }, [scopedTransactions, db, mappings, revenueAccountCode]);

  const currentBundle = xeroBundles[activeBundleTab];

  const handleFirstRunSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/accountant/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nameInput.trim(),
          email: emailInput.trim(),
          firmName: firmInput.trim(),
          licenseNumber: licenseInput.trim() || undefined,
          password: passwordInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error ?? 'Unable to set up Accountant credentials.');
        return;
      }
      setSessionToken(data.token);
      setAccountant(data.accountant);
      setStatusInfo({
        configured: true,
        mode: 'claimed',
        firmName: data.accountant.firmName,
        accountantEmail: data.accountant.email,
      });
      setPasswordInput('');
    } catch {
      setAuthError('Network error while saving accountant credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/accountant/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailInput.trim(),
          password: passwordInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error ?? 'Invalid accountant credentials.');
        return;
      }
      setSessionToken(data.token);
      setAccountant(data.accountant);
      setPasswordInput('');
    } catch {
      setAuthError('Network error during accountant sign-in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (sessionToken) {
      try {
        await fetch('/api/accountant/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${sessionToken}` },
        });
      } catch {
        // Clear local state regardless
      }
    }
    setSessionToken(null);
    setAccountant(null);
    setExportNotice(null);
  };

  const handleDownloadCurrentBundle = () => {
    exportCsvTextFile(currentBundle.csv, currentBundle.fileName);
    setExportNotice(
      `Downloaded ${currentBundle.fileName} (${currentBundle.rows.length} rows, formula-sanitized for Xero import).`
    );
  };

  const handleDownloadAllXeroCsvs = () => {
    const all = Object.values(xeroBundles);
    all.forEach((b) => exportCsvTextFile(b.csv, b.fileName));
    setExportNotice(`Downloaded all ${all.length} Xero accounting CSV packages.`);
  };

  if (!sessionToken || !accountant) {
    const needsSetup = statusInfo?.configured === false;
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--md-outline-variant)] pb-4">
          <div>
            <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
              CPA Audit Workspace · Xero Integration
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
              Accountant Login Portal
            </h1>
          </div>
          <Link
            to="/reports"
            className="m3-btn-outlined px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Reports
          </Link>
        </div>

        <section className="m3-card p-6 sm:p-8 space-y-5">
          {statusLoading ? (
            <p className="text-xs text-[var(--md-on-surface-variant)]">
              Checking accountant portal status...
            </p>
          ) : needsSetup ? (
            <>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold">
                    First-Run Setup: Claim Accountant Access Key
                  </h2>
                  <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                    Create the external accountant login for this workspace. Passwords are hashed on the server with scrypt and sessions use signed in-memory Bearer tokens.
                  </p>
                </div>
              </div>

              <form onSubmit={handleFirstRunSetup} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="acc-setup-name" className="block text-xs font-semibold mb-1.5">
                      Accountant Full Name
                    </label>
                    <input
                      id="acc-setup-name"
                      type="text"
                      required
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="Claire Bennett, CPA"
                      className="m3-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="acc-setup-firm" className="block text-xs font-semibold mb-1.5">
                      Accounting Firm
                    </label>
                    <input
                      id="acc-setup-firm"
                      type="text"
                      required
                      value={firmInput}
                      onChange={(e) => setFirmInput(e.target.value)}
                      placeholder="Pacific Audit & Advisory LLP"
                      className="m3-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="acc-setup-email" className="block text-xs font-semibold mb-1.5">
                      Work Email
                    </label>
                    <input
                      id="acc-setup-email"
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="cpa@firm.example"
                      className="m3-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="acc-setup-license" className="block text-xs font-semibold mb-1.5">
                      CPA / Practice License (Optional)
                    </label>
                    <input
                      id="acc-setup-license"
                      type="text"
                      value={licenseInput}
                      onChange={(e) => setLicenseInput(e.target.value)}
                      placeholder="CPA-88412"
                      className="m3-input w-full px-3.5 py-2.5 text-sm font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="acc-setup-pw" className="block text-xs font-semibold mb-1.5">
                    Access Password (minimum 8 characters)
                  </label>
                  <input
                    id="acc-setup-pw"
                    type="password"
                    required
                    minLength={8}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    className="m3-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>

                {authError && (
                  <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                    {authError}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="m3-btn-filled px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
                  >
                    {submitting ? 'Creating Credential...' : 'Save & Enter Accountant Portal'}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold">
                    Sign In -- {statusInfo?.firmName ?? 'Accountant Practice'}
                  </h2>
                  <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                    Verify your accountant credentials to inspect trial balances, tax positions, and download Xero CSV ledgers.
                  </p>
                </div>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="acc-login-email" className="block text-xs font-semibold mb-1.5">
                      Accountant Email
                    </label>
                    <input
                      id="acc-login-email"
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      className="m3-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="acc-login-pw" className="block text-xs font-semibold mb-1.5">
                      Access Password
                    </label>
                    <input
                      id="acc-login-pw"
                      type="password"
                      required
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      className="m3-input w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </div>

                {authError && (
                  <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                    {authError}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="m3-btn-filled px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
                  >
                    {submitting ? 'Verifying...' : 'Sign In'}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--md-outline-variant)] pb-5">
        <div>
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            {accountant.firmName} · Signed in as {accountant.name}
            {accountant.licenseNumber ? ` (${accountant.licenseNumber})` : ''}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
            Accountant Audit & Xero Export
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleDownloadAllXeroCsvs}
            className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download All 4 Xero CSVs
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="m3-btn-tonal px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {runRate.isRunningAtLoss && (
        <div
          role="alert"
          className="rounded-[20px] border border-rose-300 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/35 px-5 py-4 flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-bold text-rose-800 dark:text-rose-300">
              Audit Deficit Alert: {runRate.warnings[0]?.title}
            </p>
            <p className="text-[var(--md-on-surface-variant)] mt-0.5">
              {runRate.warnings[0]?.detail}
            </p>
          </div>
        </div>
      )}

      {exportNotice && (
        <div
          role="status"
          className="rounded-[16px] border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/35 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{exportNotice}</span>
        </div>
      )}

      {/* CPA Audit KPIs */}
      <section aria-label="Accountant trial audit summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Actual Revenue</p>
          <p className="font-mono tabular-nums text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-1.5">
            {formatMoney(auditSummary.totalActualIncome, currency)}
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Operating Expenses</p>
          <p className="font-mono tabular-nums text-xl font-bold mt-1.5">
            {formatMoney(auditSummary.totalActualExpense, currency)}
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Reconciled Books</p>
          <p className="font-mono tabular-nums text-xl font-bold mt-1.5">
            {auditSummary.reconciledPct}%
          </p>
          <p className="text-[11px] font-mono text-[var(--md-on-surface-variant)] mt-1">
            {auditSummary.reconciledCount} matched · {auditSummary.unreconciledCount} pending
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Open AR / AP</p>
          <p className="font-mono tabular-nums text-sm font-bold mt-1.5">
            AR {formatMoney(auditSummary.accountsReceivableOpen, currency)}
          </p>
          <p className="font-mono tabular-nums text-xs text-[var(--md-on-surface-variant)] mt-1">
            AP {formatMoney(auditSummary.accountsPayableOpen, currency)}
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Net VAT Position</p>
          <p
            className={`font-mono tabular-nums text-xl font-bold mt-1.5 ${
              vatPosition.netVatPayable > 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatMoney(vatPosition.netVatPayable, currency)}
          </p>
          <p className="text-[11px] font-mono text-[var(--md-on-surface-variant)] mt-1">
            Out {formatMoney(vatPosition.outputVat, currency)} · In {formatMoney(vatPosition.inputVat, currency)}
          </p>
        </div>
      </section>

      {/* Xero Account Code Mappings */}
      <section className="m3-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--md-outline-variant)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold">Xero Chart of Accounts Mapping</h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              Customize Xero Account Codes and Tax Types before exporting CSV import files
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="xero-rev-code" className="font-semibold whitespace-nowrap">
              Sales Invoice Code:
            </label>
            <input
              id="xero-rev-code"
              type="text"
              value={revenueAccountCode}
              onChange={(e) => setRevenueAccountCode(e.target.value)}
              className="m3-input w-24 px-3 py-1.5 text-xs font-mono"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--md-outline-variant)] text-xs font-semibold text-[var(--md-on-surface-variant)] bg-[var(--md-surface-container-low)]">
                <th className="py-3 px-5">Budget Category</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Xero Code</th>
                <th className="py-3 px-4">Xero Account Name</th>
                <th className="py-3 px-5">Xero Tax Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--md-outline-variant)]">
              {mappings.map((m) => (
                <tr key={m.categoryId}>
                  <td className="py-2.5 px-5 font-medium">{m.categoryName}</td>
                  <td className="py-2.5 px-4 text-xs capitalize text-[var(--md-on-surface-variant)]">
                    {m.categoryType}
                  </td>
                  <td className="py-2.5 px-4">
                    <input
                      aria-label={`Xero code for ${m.categoryName}`}
                      type="text"
                      value={m.xeroCode}
                      onChange={(e) =>
                        setMappings((prev) =>
                          prev.map((row) =>
                            row.categoryId === m.categoryId
                              ? { ...row, xeroCode: e.target.value }
                              : row
                          )
                        )
                      }
                      className="m3-input w-24 px-2.5 py-1 text-xs font-mono"
                    />
                  </td>
                  <td className="py-2.5 px-4">
                    <input
                      aria-label={`Xero account name for ${m.categoryName}`}
                      type="text"
                      value={m.xeroAccountName}
                      onChange={(e) =>
                        setMappings((prev) =>
                          prev.map((row) =>
                            row.categoryId === m.categoryId
                              ? { ...row, xeroAccountName: e.target.value }
                              : row
                          )
                        )
                      }
                      className="m3-input w-full min-w-[180px] px-2.5 py-1 text-xs"
                    />
                  </td>
                  <td className="py-2.5 px-5">
                    <select
                      aria-label={`Xero tax type for ${m.categoryName}`}
                      value={m.xeroTaxType}
                      onChange={(e) =>
                        setMappings((prev) =>
                          prev.map((row) =>
                            row.categoryId === m.categoryId
                              ? { ...row, xeroTaxType: e.target.value }
                              : row
                          )
                        )
                      }
                      className="m3-input px-2.5 py-1 text-xs"
                    >
                      <option value="Tax on Sales">Tax on Sales</option>
                      <option value="Tax on Purchases">Tax on Purchases</option>
                      <option value="Tax Exempt">Tax Exempt</option>
                      <option value="Zero Rated">Zero Rated</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Xero CSV Preview & Export */}
      <section className="m3-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--md-outline-variant)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="m3-segmented inline-flex flex-wrap items-center" role="tablist" aria-label="Xero export file type">
              {(
                [
                  { id: 'bank_statement', label: `Bank Statement (${xeroBundles.bank_statement.rows.length})` },
                  { id: 'sales_invoices', label: `Sales Invoices (${xeroBundles.sales_invoices.rows.length})` },
                  { id: 'bills', label: `Bills / AP (${xeroBundles.bills.rows.length})` },
                  { id: 'chart_of_accounts', label: `Chart of Accounts (${xeroBundles.chart_of_accounts.rows.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeBundleTab === tab.id}
                  onClick={() => setActiveBundleTab(tab.id)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                    activeBundleTab === tab.id
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Transaction export scope"
              value={exportScope}
              onChange={(e) => setExportScope(e.target.value as 'active' | 'all')}
              className="m3-input px-3 py-1.5 text-xs font-semibold"
            >
              <option value="all">All Periods ({db.transactions.length} tx)</option>
              <option value="active">Active Period Only</option>
            </select>
            <button
              type="button"
              onClick={handleDownloadCurrentBundle}
              className="m3-btn-tonal px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Download {currentBundle.fileName}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--md-outline-variant)] font-semibold text-[var(--md-on-surface-variant)] bg-[var(--md-surface-container-low)]">
                {currentBundle.headers.map((h) => (
                  <th key={h} className="py-3 px-4 whitespace-nowrap font-mono">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--md-outline-variant)] font-mono tabular-nums">
              {currentBundle.rows.slice(0, 12).map((row, idx) => (
                <tr key={idx} className="hover:bg-[var(--md-surface-container-low)]/60">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="py-2.5 px-4 whitespace-nowrap max-w-[240px] truncate">
                      {String(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
