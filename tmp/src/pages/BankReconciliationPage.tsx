import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CheckCircle2,
  Circle,
  FileSpreadsheet,
  Lock,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { calculateAccountBalance, formatMoney } from '../domain/financeEngine';
import { FeatureGateService } from '../domain/featureFlags';
import {
  type BankStatementLine,
  buildSampleBankStatementCsv,
  parseBankStatementFile,
  suggestStatementMatches,
} from '../domain/reconciliationAndCalendar';
import { useBudgetStore } from '../store/useBudgetStore';

type LedgerFilter = 'all' | 'pending' | 'cleared';

export function BankReconciliationPage() {
  const {
    db,
    settings,
    setEdition,
    toggleReconciled,
    setTransactionsReconciled,
    addTransaction,
  } = useBudgetStore();

  const canReconcile = FeatureGateService.isEnabled(settings.edition, 'bankReconciliation');

  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    db.accounts[0]?.id ?? ''
  );
  const [statementEndingInput, setStatementEndingInput] = useState<string>('');
  const [importedFileName, setImportedFileName] = useState<string | null>(null);
  const [importedFormat, setImportedFormat] = useState<string | null>(null);
  const [statementLines, setStatementLines] = useState<BankStatementLine[]>([]);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);
  const [lineMatches, setLineMatches] = useState<Record<string, string | null>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('all');
  const [ledgerSearch, setLedgerSearch] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedAccount =
    db.accounts.find((a) => a.id === selectedAccountId) ?? db.accounts[0];
  const activeBudget =
    db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];
  const currency = selectedAccount?.currency ?? settings.currency;

  const catMap = useMemo(
    () => new Map(db.categories.map((c) => [c.id, c.name])),
    [db.categories]
  );

  const accountActualTxs = useMemo(() => {
    if (!selectedAccount) return [];
    return db.transactions
      .filter((t) => t.accountId === selectedAccount.id && t.status === 'actual')
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [db.transactions, selectedAccount]);

  const txById = useMemo(
    () => new Map(accountActualTxs.map((t) => [t.id, t])),
    [accountActualTxs]
  );

  const bookBalance = useMemo(() => {
    if (!selectedAccount) return 0;
    return calculateAccountBalance(selectedAccount, db.transactions, db.transfers);
  }, [selectedAccount, db.transactions, db.transfers]);

  const reconciledBalance = useMemo(() => {
    if (!selectedAccount) return 0;
    const clearedTxs = db.transactions.filter(
      (t) => t.accountId === selectedAccount.id && t.status === 'actual' && t.reconciled
    );
    return calculateAccountBalance(selectedAccount, clearedTxs, db.transfers);
  }, [selectedAccount, db.transactions, db.transfers]);

  const targetStatementBalance = useMemo(() => {
    const parsed = Number(statementEndingInput);
    if (statementEndingInput.trim() !== '' && Number.isFinite(parsed)) {
      return Math.round(parsed * 100) / 100;
    }
    return bookBalance;
  }, [statementEndingInput, bookBalance]);

  const variance = Math.round((targetStatementBalance - reconciledBalance) * 100) / 100;
  const isBalanced = Math.abs(variance) < 0.01;

  const clearedCount = useMemo(
    () => accountActualTxs.filter((t) => t.reconciled).length,
    [accountActualTxs]
  );
  const pendingCount = accountActualTxs.length - clearedCount;

  const matchedUnreconciledTxIds = useMemo(() => {
    const ids = new Set<string>();
    for (const line of statementLines) {
      const txId = lineMatches[line.id];
      if (!txId) continue;
      const tx = txById.get(txId);
      if (tx && !tx.reconciled) {
        ids.add(tx.id);
      }
    }
    return Array.from(ids);
  }, [statementLines, lineMatches, txById]);

  const matchedLinesCount = useMemo(
    () => statementLines.filter((line) => Boolean(lineMatches[line.id])).length,
    [statementLines, lineMatches]
  );

  const filteredLedgerTxs = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return accountActualTxs.filter((tx) => {
      if (ledgerFilter === 'cleared' && !tx.reconciled) return false;
      if (ledgerFilter === 'pending' && tx.reconciled) return false;
      if (q) {
        const cat = (catMap.get(tx.categoryId) ?? '').toLowerCase();
        if (!tx.description.toLowerCase().includes(q) && !cat.includes(q) && !tx.date.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [accountActualTxs, ledgerFilter, ledgerSearch, catMap]);

  if (!canReconcile) {
    return (
      <section className="m3-card p-8 sm:p-10 max-w-xl mx-auto text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] mx-auto flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight">
          Bank Reconciliation Gated
        </h1>
        <p className="text-sm text-[var(--md-on-surface-variant)]">
          Bank statement import and reconciliation is included in the Business and Combined editions.
          You are currently using the <strong className="capitalize">{settings.edition}</strong> edition.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setEdition('combined')}
            className="m3-btn-filled px-5 py-2.5 text-xs font-semibold"
          >
            Switch to Combined Edition
          </button>
          <Link to="/settings" className="m3-btn-outlined px-5 py-2.5 text-xs font-semibold">
            Open Edition Settings
          </Link>
        </div>
      </section>
    );
  }

  const ingestRawStatement = (rawText: string, fileName: string) => {
    const parsed = parseBankStatementFile(rawText, fileName);
    setImportedFileName(fileName);
    setImportedFormat(parsed.format.toUpperCase());
    setStatementLines(parsed.lines);
    setParseWarnings(parsed.errors);

    const suggested = suggestStatementMatches(parsed.lines, accountActualTxs);
    setLineMatches(suggested);

    const autoMatchedCount = Object.values(suggested).filter(Boolean).length;
    setStatusMessage(
      parsed.lines.length > 0
        ? `Imported ${parsed.lines.length} statement lines (${autoMatchedCount} auto-matched to ledger).`
        : 'No valid transactions found in the uploaded statement.'
    );
  };

  const handleAccountChange = (nextAccountId: string) => {
    setSelectedAccountId(nextAccountId);
    setStatementEndingInput('');
    setStatementLines([]);
    setLineMatches({});
    setImportedFileName(null);
    setImportedFormat(null);
    setParseWarnings([]);
    setStatusMessage(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      ingestRawStatement(content, file.name);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleLoadSampleStatement = () => {
    const csv = buildSampleBankStatementCsv(accountActualTxs);
    const safeName = `${(selectedAccount?.name ?? 'account')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')}_statement_nov2026.csv`;
    ingestRawStatement(csv, safeName);
  };

  const handleClearStatement = () => {
    setStatementLines([]);
    setLineMatches({});
    setImportedFileName(null);
    setImportedFormat(null);
    setParseWarnings([]);
    setStatusMessage(null);
  };

  const handleReconcileAllMatched = () => {
    if (matchedUnreconciledTxIds.length === 0) return;
    setTransactionsReconciled(matchedUnreconciledTxIds, true);
    setStatusMessage(
      `Cleared ${matchedUnreconciledTxIds.length} matched ledger ${
        matchedUnreconciledTxIds.length === 1 ? 'transaction' : 'transactions'
      }.`
    );
  };

  const handleCreateAndClearLine = (line: BankStatementLine) => {
    if (!selectedAccount || !activeBudget) return;
    const isIncome = line.amount >= 0;
    const fallbackCategory =
      db.categories.find((c) => c.type === (isIncome ? 'income' : 'expense')) ??
      db.categories[0];

    const newTxId = addTransaction({
      budgetId: activeBudget.id,
      type: isIncome ? 'income' : 'expense',
      status: 'actual',
      amount: Math.abs(line.amount),
      date: line.date,
      categoryId: fallbackCategory?.id ?? 'cat_software',
      accountId: selectedAccount.id,
      description: line.description,
      notes: line.reference ? `Imported from bank statement (${line.reference})` : 'Imported from bank statement',
      tagIds: [],
      reconciled: true,
    });

    setLineMatches((prev) => ({
      ...prev,
      [line.id]: newTxId,
    }));
    setStatusMessage(`Created and cleared "${line.description}" (${formatMoney(line.amount, currency)}).`);
  };

  return (
    <div className="space-y-7">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--md-outline-variant)] pb-5">
        <div>
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Statement Matching · {settings.edition} edition · {currency}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
            Bank Reconciliation
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <Link
            to="/ledger"
            className="font-bold text-[var(--md-primary)] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            Open Ledger
            <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Account & Ending Balance Controls + KPI Strip */}
      <section aria-label="Account reconciliation summary" className="space-y-4">
        <div className="m3-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                Account to Reconcile
              </span>
              <select
                aria-label="Account to reconcile"
                value={selectedAccount?.id ?? ''}
                onChange={(e) => handleAccountChange(e.target.value)}
                className="m3-input w-full px-3.5 py-2.5 text-sm font-medium"
              >
                {db.accounts.map((acc) => {
                  const bal = calculateAccountBalance(acc, db.transactions, db.transfers);
                  return (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({formatMoney(bal, acc.currency)})
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                Bank Statement Ending Balance ({currency})
              </span>
              <input
                type="number"
                step="0.01"
                aria-label="Bank statement ending balance"
                placeholder={bookBalance.toFixed(2)}
                value={statementEndingInput}
                onChange={(e) => setStatementEndingInput(e.target.value)}
                className="m3-input w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.ofx,.qfx,.txt"
              onChange={handleFileChange}
              aria-label="Upload bank statement file"
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="m3-btn-filled px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              Import Statement (.CSV / .OFX)
            </button>
            <button
              type="button"
              onClick={handleLoadSampleStatement}
              className="m3-btn-tonal px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Load Sample Statement
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="m3-card p-5">
            <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Ledger Book Balance</p>
            <p className="font-mono tabular-nums text-2xl font-bold mt-2">
              {formatMoney(bookBalance, currency)}
            </p>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-2 font-mono tabular-nums">
              {accountActualTxs.length} posted entries
            </p>
          </div>

          <div className="m3-card p-5">
            <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Reconciled Balance</p>
            <p className="font-mono tabular-nums text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-2">
              {formatMoney(reconciledBalance, currency)}
            </p>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-2 font-mono tabular-nums">
              {clearedCount} cleared · {pendingCount} pending
            </p>
          </div>

          <div className="m3-card p-5">
            <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Statement Target</p>
            <p className="font-mono tabular-nums text-2xl font-bold mt-2">
              {formatMoney(targetStatementBalance, currency)}
            </p>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-2">
              {statementEndingInput.trim() ? 'Manual statement ending balance' : 'Using ledger book balance'}
            </p>
          </div>

          <div className="m3-card p-5">
            <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Reconciliation Variance</p>
            <p
              className={`font-mono tabular-nums text-2xl font-bold mt-2 ${
                isBalanced
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {isBalanced ? formatMoney(0, currency) : formatMoney(variance, currency)}
            </p>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-2">
              {isBalanced ? 'Balanced with statement' : 'Pending items remain uncleared'}
            </p>
          </div>
        </div>
      </section>

      {statusMessage && (
        <div
          role="status"
          className="rounded-[20px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] px-4 py-3 text-xs font-medium text-[var(--md-on-surface)] flex items-center justify-between gap-3"
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] font-semibold whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Statement Import & Mapping Workspace */}
      <section aria-label="Imported statement mapping" className="m3-card p-6 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold">Statement-to-Ledger Mapping</h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              {importedFileName
                ? `${importedFileName} · ${importedFormat} · ${statementLines.length} lines · ${matchedLinesCount} matched`
                : 'Upload a CSV or OFX/QFX bank export (or load a sample statement) to auto-map entries against your ledger.'}
            </p>
          </div>

          {statementLines.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={matchedUnreconciledTxIds.length === 0}
                onClick={handleReconcileAllMatched}
                className="m3-btn-filled px-4 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Reconcile All Matched ({matchedUnreconciledTxIds.length})
              </button>
              <button
                type="button"
                onClick={handleClearStatement}
                className="m3-btn-outlined px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Import
              </button>
            </div>
          )}
        </div>

        {parseWarnings.length > 0 && (
          <div className="rounded-[18px] border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/35 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 space-y-1">
            {parseWarnings.slice(0, 3).map((warn, i) => (
              <p key={i}>{warn}</p>
            ))}
          </div>
        )}

        {statementLines.length === 0 ? (
          <div className="rounded-[20px] border border-dashed border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)]/60 p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-[var(--md-on-surface)]">
              No bank statement loaded for {selectedAccount?.name ?? 'this account'}
            </p>
            <p className="text-xs text-[var(--md-on-surface-variant)] max-w-lg mx-auto">
              Supports standard bank CSV headers (Date, Description, Amount or Debit/Credit) and OFX/QFX statement files. Matched lines can be cleared in one click, and unrecorded fees can be created directly into your ledger.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="m3-btn-outlined px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                Choose File
              </button>
              <button
                type="button"
                onClick={handleLoadSampleStatement}
                className="m3-btn-tonal px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Load Sample Statement
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--md-outline-variant)] text-xs font-semibold text-[var(--md-on-surface-variant)]">
                  <th className="py-2.5 pr-3 whitespace-nowrap">Date</th>
                  <th className="py-2.5 px-3">Statement Entry</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Amount</th>
                  <th className="py-2.5 px-3 min-w-[260px]">Mapped Ledger Transaction</th>
                  <th className="py-2.5 pl-3 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--md-outline-variant)]">
                {statementLines.map((line) => {
                  const mappedTxId = lineMatches[line.id] ?? '';
                  const mappedTx = mappedTxId ? txById.get(mappedTxId) : undefined;
                  const isCleared = Boolean(mappedTx?.reconciled);

                  return (
                    <tr key={line.id} className="align-middle">
                      <td className="py-3 pr-3 font-mono tabular-nums text-xs text-[var(--md-on-surface-variant)] whitespace-nowrap">
                        {line.date}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[var(--md-on-surface)]">{line.description}</div>
                        {line.reference && (
                          <div className="text-xs font-mono text-[var(--md-on-surface-variant)] mt-0.5">
                            Ref {line.reference}
                          </div>
                        )}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                          line.amount >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[var(--md-on-surface)]'
                        }`}
                      >
                        {line.amount >= 0 ? '+' : ''}
                        {formatMoney(line.amount, currency)}
                      </td>
                      <td className="py-3 px-3">
                        <select
                          aria-label={`Map statement entry ${line.description}`}
                          value={mappedTxId}
                          onChange={(e) =>
                            setLineMatches((prev) => ({
                              ...prev,
                              [line.id]: e.target.value || null,
                            }))
                          }
                          className="m3-input w-full px-3 py-2 text-xs font-medium"
                        >
                          <option value=""> --  Unmatched (select or create entry)  -- </option>
                          {accountActualTxs.map((tx) => {
                            const signed = tx.type === 'income' ? tx.amount : -tx.amount;
                            return (
                              <option key={tx.id} value={tx.id}>
                                {tx.date} · {tx.description} ({signed >= 0 ? '+' : ''}
                                {formatMoney(signed, currency)}){tx.reconciled ? ' · Cleared' : ''}
                              </option>
                            );
                          })}
                        </select>
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {mappedTx ? (
                          isCleared ? (
                            <div className="inline-flex items-center gap-2.5">
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-4 h-4" />
                                Cleared
                              </span>
                              <button
                                type="button"
                                onClick={() => setTransactionsReconciled([mappedTx.id], false)}
                                className="text-xs font-semibold text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] underline"
                              >
                                Unclear
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setTransactionsReconciled([mappedTx.id], true);
                                setStatusMessage(`Cleared "${mappedTx.description}".`);
                              }}
                              className="m3-btn-tonal px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap"
                            >
                              Confirm & Clear
                            </button>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleCreateAndClearLine(line)}
                            className="m3-btn-outlined px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Create & Clear
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Account Ledger Cleared Status Table */}
      <section aria-label="Account ledger cleared status" className="m3-card p-6 sm:p-7 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold">
              {selectedAccount?.name ?? 'Account'} Cleared Register
            </h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              Audit individual cleared status or manually check off settled items
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Filter entries..."
                aria-label="Filter account ledger entries"
                className="m3-input pl-8 pr-3 py-1.5 text-xs w-44 sm:w-52"
              />
            </div>

            <div className="m3-segmented inline-flex items-center" role="group" aria-label="Cleared status filter">
              {(
                [
                  { id: 'all', label: `All (${accountActualTxs.length})` },
                  { id: 'pending', label: `Pending (${pendingCount})` },
                  { id: 'cleared', label: `Cleared (${clearedCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLedgerFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                    ledgerFilter === tab.id
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredLedgerTxs.length === 0 ? (
          <p className="text-xs text-[var(--md-on-surface-variant)] py-6 text-center">
            No transactions match the current filter.
          </p>
        ) : (
          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--md-outline-variant)] text-xs font-semibold text-[var(--md-on-surface-variant)]">
                  <th className="py-2.5 pr-3 whitespace-nowrap">Date</th>
                  <th className="py-2.5 px-3">Description</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Category</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Amount</th>
                  <th className="py-2.5 pl-3 text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--md-outline-variant)]">
                {filteredLedgerTxs.map((tx) => {
                  const signed = tx.type === 'income' ? tx.amount : -tx.amount;
                  return (
                    <tr key={tx.id}>
                      <td className="py-3 pr-3 font-mono tabular-nums text-xs text-[var(--md-on-surface-variant)] whitespace-nowrap">
                        {tx.date}
                      </td>
                      <td className="py-3 px-3 font-semibold text-[var(--md-on-surface)]">
                        {tx.description}
                      </td>
                      <td className="py-3 px-3 text-xs text-[var(--md-on-surface-variant)] whitespace-nowrap">
                        {catMap.get(tx.categoryId) ?? 'General'}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                          signed >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[var(--md-on-surface)]'
                        }`}
                      >
                        {signed >= 0 ? '+' : ''}
                        {formatMoney(signed, currency)}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleReconciled(tx.id)}
                          aria-label={
                            tx.reconciled
                              ? `Mark ${tx.description} pending`
                              : `Mark ${tx.description} cleared`
                          }
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full transition-colors whitespace-nowrap ${
                            tx.reconciled
                              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 hover:opacity-85'
                              : 'border border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)]'
                          }`}
                        >
                          {tx.reconciled ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Cleared
                            </>
                          ) : (
                            <>
                              <Circle className="w-3.5 h-3.5" />
                              Mark Cleared
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
