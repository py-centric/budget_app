import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Copy,
  ArrowLeftRight,
  Trash2,
  Check,
  Edit3,
  Download,
  Zap,
  SlidersHorizontal,
  CheckCircle2,
  Tag as TagIcon,
  Brain,
  X,
  Camera,
} from 'lucide-react';
import type { Transaction, TransactionStatus, TransactionType } from '../domain/types';
import {
  CURRENCIES,
  calculateBudgetSummary,
  convertDisplayValue,
  formatConvertedMoney,
  formatMoney,
  resolveDisplayCurrency,
} from '../domain/financeEngine';
import { evaluateMathExpression } from '../domain/mathExpression';
import { normalizeTagName } from '../domain/tagAnalytics';
import {
  countActiveLedgerFilters,
  DEFAULT_LEDGER_FILTERS,
  filterAndSortLedgerTransactions,
  type LedgerFilterCriteria,
} from '../domain/ledgerFilters';
import { extractKnownVendors } from '../domain/sharedWorkspace';
import { useBudgetStore } from '../store/useBudgetStore';
import { Modal } from '../components/Modal';
import { RecurringTemplatesSection } from '../components/business/RecurringTemplatesSection';
import { TagManagerPanel } from '../components/ledger/TagManagerPanel';
import { CategoryLearningManager } from '../components/ledger/CategoryLearningManager';
import { AiCategoryAssistant } from '../components/ledger/AiCategoryAssistant';
import { LedgerFilterPanel } from '../components/ledger/LedgerFilterPanel';
import {
  ReceiptScannerModal,
  type AppliedReceiptPayload,
} from '../components/ledger/ReceiptScannerModal';
import { RecurringBillsTracker } from '../components/RecurringBillsTracker';
import { BudgetMilestonesPanel } from '../components/BudgetMilestonesPanel';
import { BudgetTemplatesGallery } from '../components/ledger/BudgetTemplatesGallery';
import { useI18n } from '../hooks/useI18n';

interface LedgerPageProps {
  externalOpenNewModal?: boolean;
  onCloseExternalNewModal?: () => void;
}

export function LedgerPage({
  externalOpenNewModal,
  onCloseExternalNewModal,
}: LedgerPageProps) {
  const {
    db,
    settings,
    setActiveBudgetId,
    addBudget,
    duplicateBudget,
    convertBudgetCurrency,
    addTransaction,
    addAttachment,
    updateTransaction,
    deleteTransaction,
    confirmPotentialTransaction,
    toggleReconciled,
    exportTransactionsToCsv,
    exportFullLedgerAuditCsv,
    recurringTemplates,
    applyRecurringTemplate,
    tags,
    categoryLearningRules,
    addTag,
    updateTag,
    deleteTag,
    toggleTransactionTag,
    deleteCategoryLearningRule,
    resetCategoryLearningRules,
  } = useBudgetStore();
  const { t } = useI18n();

  const [filters, setFilters] = useState<LedgerFilterCriteria>(DEFAULT_LEDGER_FILTERS);
  const [showTemplatesManager, setShowTemplatesManager] = useState(false);
  const [showTagManager, setShowTagManager] = useState(false);
  const [showLearningManager, setShowLearningManager] = useState(false);
  const [quickTagTxId, setQuickTagTxId] = useState<string | null>(null);
  const [quickAddFeedback, setQuickAddFeedback] = useState<string | null>(null);
  const [quickAddModalOpen, setQuickAddModalOpen] = useState(false);
  const [quickAddDate, setQuickAddDate] = useState('2026-11-20');
  const [quickAddStatus, setQuickAddStatus] = useState<TransactionStatus>('actual');
  const [quickAddAlsoSchedule, setQuickAddAlsoSchedule] = useState(false);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [receiptScannerOpen, setReceiptScannerOpen] = useState(false);
  const [pendingReceiptAttachment, setPendingReceiptAttachment] =
    useState<AppliedReceiptPayload['attachment'] | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [budgetModal, setBudgetModal] = useState<'create' | 'clone' | 'convert' | null>(null);

  // Transaction form state
  const [txVendor, setTxVendor] = useState('');
  const [txDesc, setTxDesc] = useState('');
  const [txAmountExpr, setTxAmountExpr] = useState('');
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [txStatus, setTxStatus] = useState<TransactionStatus>('actual');
  const [txCategoryId, setTxCategoryId] = useState(db.categories.find((c) => c.type === 'expense')?.id ?? '');
  const [txCategoryManuallySet, setTxCategoryManuallySet] = useState(false);
  const [txAccountId, setTxAccountId] = useState(db.accounts[0]?.id ?? '');
  const [txDate, setTxDate] = useState('2026-11-23');
  const [txNotes, setTxNotes] = useState('');
  const [txTagIds, setTxTagIds] = useState<string[]>([]);
  const [inlineTagDraft, setInlineTagDraft] = useState('');
  const [txError, setTxError] = useState<string | null>(null);

  // Budget modal state
  const [newBudgetName, setNewBudgetName] = useState('December 2026');
  const [newBudgetYear, setNewBudgetYear] = useState(2026);
  const [newBudgetMonth, setNewBudgetMonth] = useState(12);
  const [newPlannedIncome, setNewPlannedIncome] = useState('10500');
  const [newPlannedExpense, setNewPlannedExpense] = useState('6200');
  const [targetCurrency, setTargetCurrency] = useState('EUR');

  const activeBudget = db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];
  const currency = activeBudget?.currency ?? settings.currency;
  const displayCurrency = resolveDisplayCurrency(settings, activeBudget);
  const fmtDisplay = (amount: number) =>
    formatConvertedMoney(amount, currency, settings, displayCurrency);
  const isModalVisible = txModalOpen || Boolean(externalOpenNewModal);

  const catMap = useMemo(() => new Map(db.categories.map((c) => [c.id, c.name])), [db.categories]);
  const accMap = useMemo(() => new Map(db.accounts.map((a) => [a.id, a.name])), [db.accounts]);
  const budgetMap = useMemo(() => new Map(db.budgets.map((b) => [b.id, b])), [db.budgets]);
  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);
  const attachmentTxIds = useMemo(
    () => new Set((db.attachments ?? []).map((a) => a.transactionId)),
    [db.attachments]
  );

  const activeTransactions = useMemo(
    () => db.transactions.filter((t) => t.budgetId === activeBudget?.id),
    [db.transactions, activeBudget?.id]
  );

  const filtered = useMemo(
    () =>
      filterAndSortLedgerTransactions({
        transactions: db.transactions,
        activeBudgetId: activeBudget?.id,
        criteria: filters,
        categories: db.categories,
        accounts: db.accounts,
        tags,
        getDisplayAmount: (tx) => {
          const txCurrency = budgetMap.get(tx.budgetId)?.currency ?? currency;
          return convertDisplayValue(tx.amount, txCurrency, settings, displayCurrency);
        },
      }),
    [
      db.transactions,
      activeBudget?.id,
      filters,
      db.categories,
      db.accounts,
      tags,
      budgetMap,
      currency,
      settings,
      displayCurrency,
    ]
  );

  const activeFilterCount = useMemo(() => countActiveLedgerFilters(filters), [filters]);
  const totalPoolCount =
    filters.periodScope === 'all_periods' ? db.transactions.length : activeTransactions.length;
  const displayCurrencySymbol =
    CURRENCIES.find((c) => c.code === displayCurrency)?.symbol ?? displayCurrency;

  const summary = useMemo(() => calculateBudgetSummary(filtered, '2026-11-23'), [filtered]);
  const mathEval = useMemo(() => evaluateMathExpression(txAmountExpr), [txAmountExpr]);
  const knownVendors = useMemo(
    () => extractKnownVendors(db.transactions, categoryLearningRules),
    [db.transactions, categoryLearningRules]
  );

  const openNewTx = () => {
    setEditingTx(null);
    setPendingReceiptAttachment(null);
    setTxVendor('');
    setTxDesc('');
    setTxAmountExpr('');
    setTxType('expense');
    setTxStatus('actual');
    setTxCategoryId(db.categories.find((c) => c.type === 'expense')?.id ?? db.categories[0]?.id ?? '');
    setTxCategoryManuallySet(false);
    setTxAccountId(db.accounts[0]?.id ?? '');
    setTxDate(
      activeBudget
        ? `${activeBudget.year}-${String(activeBudget.month).padStart(2, '0')}-23`
        : '2026-11-23'
    );
    setTxNotes('');
    setTxTagIds([]);
    setInlineTagDraft('');
    setTxError(null);
    setTxModalOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setPendingReceiptAttachment(null);
    setTxVendor(tx.vendor ?? '');
    setTxDesc(tx.description);
    setTxAmountExpr(String(tx.amount));
    setTxType(tx.type);
    setTxStatus(tx.status);
    setTxCategoryId(tx.categoryId);
    setTxCategoryManuallySet(true);
    setTxAccountId(tx.accountId);
    setTxDate(tx.date);
    setTxNotes(tx.notes ?? '');
    setTxTagIds(tx.tagIds ?? []);
    setInlineTagDraft('');
    setTxError(null);
    setTxModalOpen(true);
  };

  const closeTxModal = () => {
    setTxModalOpen(false);
    setEditingTx(null);
    setPendingReceiptAttachment(null);
    setTxCategoryManuallySet(false);
    setInlineTagDraft('');
    onCloseExternalNewModal?.();
  };

  const handleApplyScannedReceipt = (receipt: AppliedReceiptPayload) => {
    setEditingTx(null);
    setTxType('expense');
    setTxStatus('actual');
    setTxVendor(receipt.vendor);
    setTxDesc(receipt.vendor);
    setTxAmountExpr(String(receipt.amount));
    setTxDate(receipt.date);
    setTxCategoryId(
      receipt.categoryId ||
        db.categories.find((c) => c.type === 'expense')?.id ||
        db.categories[0]?.id ||
        ''
    );
    setTxCategoryManuallySet(false);
    setTxAccountId(db.accounts[0]?.id ?? '');
    setTxNotes(receipt.notes);
    setTxTagIds([]);
    setPendingReceiptAttachment(receipt.attachment ?? null);
    setTxError(null);
    setReceiptScannerOpen(false);
    setTxModalOpen(true);
  };

  const handleQuickCreateScannedReceipt = (receipt: AppliedReceiptPayload) => {
    if (!activeBudget) return;
    const resolvedCatId =
      receipt.categoryId ||
      db.categories.find((c) => c.type === 'expense')?.id ||
      db.categories[0]?.id ||
      'cat_office';
    const resolvedAccountId = db.accounts[0]?.id ?? 'acc_checking';
    const createdTxId = addTransaction({
      budgetId: activeBudget.id,
      accountId: resolvedAccountId,
      categoryId: resolvedCatId,
      type: 'expense',
      status: 'actual',
      vendor: receipt.vendor,
      description: receipt.vendor,
      amount: receipt.amount,
      date: receipt.date,
      notes: receipt.notes,
      tagIds: [],
      reconciled: false,
    });
    if (receipt.attachment) {
      addAttachment({
        transactionId: createdTxId,
        fileName: receipt.attachment.fileName,
        mimeType: receipt.attachment.mimeType,
        sizeBytes: receipt.attachment.sizeBytes,
        dataUrl: receipt.attachment.dataUrl,
      });
    }
    setReceiptScannerOpen(false);
    setQuickAddFeedback(
      `Snap & Scan created "${receipt.vendor}" (-${formatMoney(
        receipt.amount,
        currency
      )}) on ${receipt.date} with receipt photo attached.`
    );
  };

  const handleToggleModalTag = (tagId: string) => {
    setTxTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const handleInlineCreateTag = () => {
    const name = normalizeTagName(inlineTagDraft);
    if (!name) return;
    const id = addTag(name);
    if (id && !txTagIds.includes(id)) {
      setTxTagIds((prev) => [...prev, id]);
    }
    setInlineTagDraft('');
  };

  const resetAllFilters = () => {
    setFilters(DEFAULT_LEDGER_FILTERS);
  };

  const handleSaveTx = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedDesc = txDesc.trim() || txVendor.trim();
    if (!cleanedDesc) {
      setTxError('Vendor or description is required.');
      return;
    }
    const evaluated = evaluateMathExpression(txAmountExpr);
    if (!evaluated.valid || evaluated.value === null || evaluated.value <= 0) {
      setTxError(evaluated.error ?? 'Enter a valid positive number or math expression.');
      return;
    }
    const payload: Omit<Transaction, 'id'> = {
      budgetId: activeBudget.id,
      accountId: txAccountId || db.accounts[0].id,
      categoryId: txCategoryId || db.categories[0].id,
      type: txType,
      status: txStatus,
      vendor: txVendor.trim() || undefined,
      description: cleanedDesc,
      amount: evaluated.value,
      date: txDate,
      notes: txNotes.trim() || undefined,
      tagIds: txTagIds,
      reconciled: editingTx?.reconciled ?? false,
      loggedBy: editingTx?.loggedBy,
      workspaceId: editingTx?.workspaceId,
    };
    if (editingTx) {
      updateTransaction({ ...payload, id: editingTx.id });
    } else {
      const createdId = addTransaction(payload);
      if (pendingReceiptAttachment) {
        addAttachment({
          ...pendingReceiptAttachment,
          transactionId: createdId,
        });
        setPendingReceiptAttachment(null);
      }
      setQuickAddFeedback(
        `Saved "${payload.description}" (${fmtDisplay(payload.amount)}) to ${
          activeBudget?.name ?? 'Ledger'
        }.`
      );
    }
    closeTxModal();
  };

  const handleExportCsv = () => {
    const slug = (activeBudget?.name ?? 'ledger').toLowerCase().replace(/\s+/g, '_');
    exportTransactionsToCsv({
      transactions: filtered,
      fileName: `ledger_${slug}.csv`,
    });
  };

  const handleExportFullAuditCsv = () => {
    const res = exportFullLedgerAuditCsv({
      targetCurrency: displayCurrency,
      includePotential: true,
    });
    setQuickAddFeedback(
      `Exported full financial ledger (${res.rowCount} audit rows) to ${res.fileName}.`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[var(--md-outline-variant)] pb-5">
        <div>
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            {activeBudget?.name ?? 'Current Period'} · {filtered.length} entries
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
            {t('ledger.title')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="period-select" className="sr-only">
            Active budget period
          </label>
          <select
            id="period-select"
            value={activeBudget?.id ?? ''}
            onChange={(e) => setActiveBudgetId(e.target.value)}
            className="m3-input px-3.5 py-2 text-xs font-semibold"
          >
            {[...db.budgets]
              .sort((a, b) => b.year - a.year || b.month - a.month)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.currency})
                </option>
              ))}
          </select>

          <button
            type="button"
            onClick={() => setBudgetModal('create')}
            className="m3-btn-outlined px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Period
          </button>
          <button
            type="button"
            onClick={() => setBudgetModal('clone')}
            className="m3-btn-outlined px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5" />
            Clone
          </button>
          <button
            type="button"
            onClick={() => setBudgetModal('convert')}
            className="m3-btn-outlined px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Convert {currency}
          </button>
          <button
            type="button"
            onClick={() => setShowTagManager((prev) => !prev)}
            aria-expanded={showTagManager}
            className={`${
              showTagManager ? 'm3-btn-filled' : 'm3-btn-outlined'
            } px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap`}
          >
            <TagIcon className="w-3.5 h-3.5" />
            Manage Tags
          </button>
          <button
            type="button"
            onClick={() => setShowLearningManager((prev) => !prev)}
            aria-expanded={showLearningManager}
            className={`${
              showLearningManager ? 'm3-btn-filled' : 'm3-btn-outlined'
            } px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap`}
          >
            <Brain className="w-3.5 h-3.5" />
            AI Categorizer
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="m3-btn-outlined px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Period
          </button>
          <button
            type="button"
            onClick={handleExportFullAuditCsv}
            className="m3-btn-tonal px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Audit CSV (All)
          </button>
        </div>
      </div>

      {/* Period Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Actual Income</p>
          <p className="font-mono tabular-nums text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-1.5">
            {fmtDisplay(summary.actualIncome)}
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Actual Expenses</p>
          <p className="font-mono tabular-nums text-xl font-bold mt-1.5">
            {fmtDisplay(summary.actualExpense)}
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Actual Net</p>
          <p className="font-mono tabular-nums text-xl font-bold mt-1.5">
            {fmtDisplay(summary.actualNet)}
          </p>
        </div>
        <div className="m3-card p-5">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Projected Net</p>
          <p className="font-mono tabular-nums text-xl font-bold mt-1.5">
            {fmtDisplay(summary.projectedNet)}
          </p>
        </div>
      </div>

      {/* Quick Add from Recurring Templates */}
      <section aria-label="Quick add recurring templates" className="m3-card p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--md-primary)] mr-1 whitespace-nowrap">
              <Zap className="w-3.5 h-3.5" />
              Quick Add
            </span>
            {recurringTemplates.length === 0 ? (
              <span className="text-xs text-[var(--md-on-surface-variant)]">
                No templates saved yet.
              </span>
            ) : (
              recurringTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    const txId = applyRecurringTemplate(tpl.id);
                    if (txId) {
                      setQuickAddFeedback(
                        `Added "${tpl.description}" (${tpl.type === 'income' ? '+' : '-'}${formatMoney(
                          tpl.amount,
                          currency
                        )}) to ${activeBudget?.name ?? 'Ledger'}.`
                      );
                    }
                  }}
                  aria-label={`Quick Add ${tpl.label}`}
                  className="m3-btn-tonal px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>{tpl.label}</span>
                  <span
                    className={`font-mono tabular-nums ${
                      tpl.type === 'income' ? 'text-emerald-700 dark:text-emerald-400' : 'opacity-80'
                    }`}
                  >
                    {tpl.type === 'income' ? '+' : '-'}
                    {formatMoney(tpl.amount, currency)}
                  </span>
                </button>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowTemplatesManager((prev) => !prev)}
            aria-expanded={showTemplatesManager}
            className="m3-btn-outlined px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 self-start lg:self-auto whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {showTemplatesManager ? 'Hide Templates' : 'Manage Templates'}
          </button>
        </div>

        {quickAddFeedback && (
          <p
            role="status"
            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {quickAddFeedback}
          </p>
        )}
      </section>

      {showTemplatesManager && <RecurringTemplatesSection embedded />}

      {showTagManager && (
        <TagManagerPanel
          tags={tags}
          transactions={db.transactions}
          onAddTag={addTag}
          onUpdateTag={updateTag}
          onDeleteTag={deleteTag}
          onClose={() => setShowTagManager(false)}
        />
      )}

      {showLearningManager && (
        <CategoryLearningManager
          rules={categoryLearningRules}
          categories={db.categories}
          transactions={db.transactions}
          onDeleteRule={deleteCategoryLearningRule}
          onResetRules={resetCategoryLearningRules}
          onClose={() => setShowLearningManager(false)}
        />
      )}

      {/* Robust Search & Multi-Faceted Filter Bar */}
      <LedgerFilterPanel
        criteria={filters}
        onChange={setFilters}
        onReset={resetAllFilters}
        categories={db.categories}
        accounts={db.accounts}
        tags={tags}
        activeYear={activeBudget?.year ?? 2026}
        activeMonth={activeBudget?.month ?? 11}
        displayCurrency={displayCurrency}
        currencySymbol={displayCurrencySymbol}
        matchedCount={filtered.length}
        totalPoolCount={totalPoolCount}
        onOpenReceiptScanner={() => setReceiptScannerOpen(true)}
        onOpenQuickAdd={() => {
          setQuickAddDate(
            activeBudget
              ? `${activeBudget.year}-${String(activeBudget.month).padStart(2, '0')}-23`
              : '2026-11-23'
          );
          setQuickAddStatus('actual');
          setQuickAddAlsoSchedule(false);
          setQuickAddModalOpen(true);
        }}
        onOpenNewEntry={openNewTx}
      />

      {/* Transactions Table */}
      <div className="m3-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-3" data-testid="ledger-empty-state">
            <p className="text-sm text-[var(--md-on-surface-variant)]">
              {activeFilterCount > 0
                ? 'No transactions match your current search and filter criteria.'
                : 'No transactions logged for this budget period yet.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="m3-btn-tonal px-5 py-2.5 text-xs font-semibold"
                >
                  Reset All Filters
                </button>
              )}
              <button
                type="button"
                onClick={openNewTx}
                className="m3-btn-filled px-5 py-2.5 text-xs font-semibold"
              >
                {activeFilterCount > 0 ? 'Add Entry' : 'Log First Entry'}
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--md-outline-variant)] text-xs font-semibold text-[var(--md-on-surface-variant)] bg-[var(--md-surface-container-low)]">
                  <th className="py-3.5 pl-5 pr-3 whitespace-nowrap">Date</th>
                  <th className="py-3.5 px-3">Description</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Category</th>
                  <th className="py-3.5 px-3">Tags</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Account</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Amount</th>
                  <th className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--md-outline-variant)] text-sm">
                {filtered.map((tx) => {
                  const txTags = (tx.tagIds ?? [])
                    .map((tid) => tagMap.get(tid))
                    .filter((t): t is NonNullable<typeof t> => Boolean(t));
                  const isTagPickerOpen = quickTagTxId === tx.id;
                  return (
                  <tr key={tx.id} className="hover:bg-[var(--md-surface-container-low)]/70">
                    <td className="py-3.5 pl-5 pr-3 font-mono tabular-nums text-xs text-[var(--md-on-surface-variant)] whitespace-nowrap">
                      {tx.date}
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="font-medium text-[var(--md-on-surface)]">{tx.description}</div>
                      {(tx.vendor ||
                        attachmentTxIds.has(tx.id) ||
                        tx.recurringBillId ||
                        tx.loggedBy ||
                        filters.periodScope === 'all_periods') && (
                        <div className="text-[11px] text-[var(--md-on-surface-variant)] mt-0.5">
                          {[
                            filters.periodScope === 'all_periods'
                              ? budgetMap.get(tx.budgetId)?.name ?? ''
                              : '',
                            tx.vendor && tx.vendor !== tx.description ? tx.vendor : '',
                            tx.loggedBy ? `Shared by ${tx.loggedBy}` : '',
                            attachmentTxIds.has(tx.id) ? 'Receipt attached' : '',
                            tx.recurringBillId ? 'Auto-logged schedule' : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[var(--md-on-surface-variant)] whitespace-nowrap">
                      {catMap.get(tx.categoryId) ?? 'Uncategorized'}
                    </td>
                    <td className="py-3.5 px-3 text-xs relative">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {txTags.length > 0 ? (
                          txTags.map((tag, idx) => (
                            <span key={tag.id} className="text-[var(--md-primary)] font-medium">
                              #{tag.name}
                              {idx < txTags.length - 1 ? ' ·' : ''}
                            </span>
                          ))
                        ) : (
                          <span className="text-[var(--md-on-surface-variant)]"> -- </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setQuickTagTxId(isTagPickerOpen ? null : tx.id)}
                          aria-label={`Tag ${tx.description}`}
                          className="text-[11px] font-semibold text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] whitespace-nowrap"
                        >
                          + Tag
                        </button>
                      </div>
                      {isTagPickerOpen && (
                        <div className="mt-1.5 p-2 rounded-xl border border-[var(--md-outline-variant)] bg-[var(--md-surface)] shadow-sm flex flex-wrap gap-1 z-20">
                          {tags.map((tag) => {
                            const active = tx.tagIds.includes(tag.id);
                            return (
                              <button
                                key={tag.id}
                                type="button"
                                onClick={() => toggleTransactionTag(tx.id, tag.id)}
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                  active
                                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] border-transparent'
                                    : 'border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)]'
                                }`}
                              >
                                #{tag.name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[var(--md-on-surface-variant)]">
                      {accMap.get(tx.accountId) ?? 'Primary'}
                    </td>
                    <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                      {tx.status === 'actual' ? (
                        <button
                          type="button"
                          onClick={() => toggleReconciled(tx.id)}
                          className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                          title="Click to toggle bank reconciliation"
                        >
                          Actual{tx.reconciled ? ' · Reconciled' : ''}
                        </button>
                      ) : (
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          Potential
                        </span>
                      )}
                    </td>
                    <td
                      className={`py-3.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        tx.type === 'income' ? 'text-emerald-700 dark:text-emerald-400' : ''
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {fmtDisplay(tx.amount)}
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {tx.status === 'potential' && (
                          <button
                            type="button"
                            onClick={() => confirmPotentialTransaction(tx.id)}
                            aria-label={`Confirm ${tx.description} as actual`}
                            className="m3-btn-tonal px-2.5 py-1 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Check className="w-3 h-3" />
                            Confirm
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditTx(tx)}
                          aria-label={`Edit ${tx.description}`}
                          className="p-2 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTransaction(tx.id)}
                          aria-label={`Delete ${tx.description}`}
                          className="p-2 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-700 dark:hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recurring Bills & Subscriptions Tracker */}
      <RecurringBillsTracker />

      {/* Multi-Period Budget Milestones & Checkpoints */}
      <BudgetMilestonesPanel />

      {/* Multi-Period Budget Templates Gallery */}
      <BudgetTemplatesGallery currency={displayCurrency} />

      {/* Receipt Camera & OCR Scanner Modal */}
      <ReceiptScannerModal
        open={receiptScannerOpen}
        onClose={() => setReceiptScannerOpen(false)}
        defaultCurrency={currency}
        defaultDate={
          activeBudget
            ? `${activeBudget.year}-${String(activeBudget.month).padStart(2, '0')}-23`
            : '2026-11-23'
        }
        fxRatesToUsd={settings.fxRatesToUsd}
        categories={db.categories}
        transactions={db.transactions}
        learningRules={categoryLearningRules}
        onApplyReceipt={handleApplyScannedReceipt}
        onQuickCreateReceipt={handleQuickCreateScannedReceipt}
      />

      {/* Transaction Modal */}
      <Modal
        open={isModalVisible}
        onClose={closeTxModal}
        title={editingTx ? 'Edit Transaction' : 'New Transaction'}
        subtitle="Supports inline math expressions like 250 + 49.50 or camera receipt OCR"
      >
        {!editingTx && (
          <div className="mb-4 pb-4 border-b border-[var(--md-outline-variant)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--md-on-surface-variant)]">
                Pre-Fill Entry from Receipt or Saved Template
              </span>
              <button
                type="button"
                onClick={() => {
                  closeTxModal();
                  setReceiptScannerOpen(true);
                }}
                className="m3-btn-tonal px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5" />
                Scan Receipt (Camera / OCR)
              </button>
            </div>
            {pendingReceiptAttachment && (
              <p className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                Receipt attached: {pendingReceiptAttachment.fileName} (
                {Math.max(1, Math.round(pendingReceiptAttachment.sizeBytes / 1024))} KB)
              </p>
            )}
            {recurringTemplates.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {recurringTemplates.slice(0, 6).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      applyRecurringTemplate(tpl.id, { date: txDate });
                      closeTxModal();
                    }}
                    className="m3-btn-outlined px-3 py-1 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>{tpl.label}</span>
                    <span className="font-mono tabular-nums opacity-80">
                      {tpl.type === 'income' ? '+' : '-'}
                      {formatMoney(tpl.amount, currency)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <form onSubmit={handleSaveTx} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tx-type" className="block text-xs font-medium mb-1">Type</label>
              <select
                id="tx-type"
                value={txType}
                onChange={(e) => {
                  const next = e.target.value as TransactionType;
                  setTxType(next);
                  setTxCategoryManuallySet(false);
                  const first = db.categories.find((c) => c.type === next);
                  if (first) setTxCategoryId(first.id);
                }}
                className="m3-input w-full px-3.5 py-2 text-sm"
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
            </div>
            <div>
              <label htmlFor="tx-status" className="block text-xs font-medium mb-1">Status</label>
              <select
                id="tx-status"
                value={txStatus}
                onChange={(e) => setTxStatus(e.target.value as TransactionStatus)}
                className="m3-input w-full px-3.5 py-2 text-sm"
              >
                <option value="actual">Actual</option>
                <option value="potential">Potential (What-If)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="tx-vendor" className="block text-xs font-medium mb-1">
                Vendor / Merchant
              </label>
              <input
                id="tx-vendor"
                type="text"
                list="ledger-known-vendors"
                value={txVendor}
                onChange={(e) => setTxVendor(e.target.value)}
                placeholder="e.g. Whole Foods Market, Figma"
                className="m3-input w-full px-3.5 py-2 text-sm"
              />
              <datalist id="ledger-known-vendors">
                {knownVendors.map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </div>
            <div>
              <label htmlFor="tx-desc" className="block text-xs font-medium mb-1">Description</label>
              <input
                id="tx-desc"
                type="text"
                value={txDesc}
                onChange={(e) => setTxDesc(e.target.value)}
                placeholder="e.g. Weekly groceries restock"
                className="m3-input w-full px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <AiCategoryAssistant
            vendor={txVendor}
            description={txDesc}
            amount={mathEval.valid ? mathEval.value : null}
            currency={currency}
            type={txType}
            selectedCategoryId={txCategoryId}
            hasManualOverride={txCategoryManuallySet}
            categories={db.categories}
            transactions={db.transactions}
            learningRules={categoryLearningRules}
            onApplyCategory={(catId, source) => {
              setTxCategoryId(catId);
              if (source === 'manual') {
                setTxCategoryManuallySet(true);
              }
            }}
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tx-amount" className="block text-xs font-medium mb-1">
                Amount or Expression ({currency})
              </label>
              <input
                id="tx-amount"
                type="text"
                value={txAmountExpr}
                onChange={(e) => setTxAmountExpr(e.target.value)}
                placeholder="e.g. 250 + 49.50"
                className="m3-input w-full px-3.5 py-2 text-sm font-mono"
              />
              {txAmountExpr.trim() && (
                <p
                  className={`text-xs font-mono mt-1 ${
                    mathEval.valid
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {mathEval.valid && mathEval.value !== null
                    ? `= ${formatMoney(mathEval.value, currency)}`
                    : mathEval.error}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="tx-date" className="block text-xs font-medium mb-1">Date</label>
              <input
                id="tx-date"
                type="date"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tx-cat" className="block text-xs font-medium mb-1">Category</label>
              <select
                id="tx-cat"
                value={txCategoryId}
                onChange={(e) => {
                  setTxCategoryId(e.target.value);
                  setTxCategoryManuallySet(true);
                }}
                className="m3-input w-full px-3.5 py-2 text-sm"
              >
                {db.categories
                  .filter((c) => c.type === txType)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="tx-acc" className="block text-xs font-medium mb-1">Account</label>
              <select
                id="tx-acc"
                value={txAccountId}
                onChange={(e) => setTxAccountId(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm"
              >
                {db.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="tx-notes" className="block text-xs font-medium mb-1">
              Notes / Receipt Line Items
            </label>
            <input
              id="tx-notes"
              type="text"
              value={txNotes}
              onChange={(e) => setTxNotes(e.target.value)}
              placeholder="Optional memo or OCR line-item summary"
              className="m3-input w-full px-3.5 py-2 text-xs"
            />
          </div>

          <div>
            <span className="block text-xs font-medium mb-1.5">Custom Tags</span>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {tags.map((tag) => {
                const selected = txTagIds.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => handleToggleModalTag(tag.id)}
                    aria-pressed={selected}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                      selected
                        ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] border-transparent'
                        : 'bg-[var(--md-surface)] text-[var(--md-on-surface-variant)] border-[var(--md-outline-variant)]'
                    }`}
                  >
                    #{tag.name}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Create new tag inline"
                value={inlineTagDraft}
                onChange={(e) => setInlineTagDraft(e.target.value)}
                placeholder="New custom tag name…"
                className="m3-input flex-1 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleInlineCreateTag}
                className="m3-btn-tonal px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
              >
                + Create Tag
              </button>
            </div>
          </div>

          {txError && (
            <p className="text-xs font-semibold text-rose-700 dark:text-rose-400" role="alert">
              {txError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={closeTxModal} className="m3-btn-outlined px-4 py-2 text-xs font-medium">
              Cancel
            </button>
            <button type="submit" className="m3-btn-filled px-5 py-2 text-xs font-semibold">
              {editingTx ? 'Save Changes' : 'Save Transaction'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Budget Create / Clone / Convert Modal */}
      <Modal
        open={budgetModal !== null}
        onClose={() => setBudgetModal(null)}
        title={
          budgetModal === 'create'
            ? 'New Budget Period'
            : budgetModal === 'clone'
            ? `Clone ${activeBudget.name}`
            : `Convert ${activeBudget.currency} Currency`
        }
        maxWidth="md"
      >
        {budgetModal === 'convert' ? (
          <div className="space-y-4">
            <select
              aria-label="Target currency"
              value={targetCurrency}
              onChange={(e) => setTargetCurrency(e.target.value)}
              className="m3-input w-full px-3.5 py-2.5 text-sm"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} -- {c.name} ({c.symbol})
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setBudgetModal(null)} className="m3-btn-outlined px-4 py-2 text-xs">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  convertBudgetCurrency(activeBudget.id, targetCurrency);
                  setBudgetModal(null);
                }}
                className="m3-btn-filled px-5 py-2 text-xs font-semibold"
              >
                Convert Amounts
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newBudgetName.trim()) return;
              if (budgetModal === 'create') {
                addBudget({
                  name: newBudgetName.trim(),
                  year: newBudgetYear,
                  month: newBudgetMonth,
                  currency: settings.currency,
                  plannedIncome: parseFloat(newPlannedIncome) || 0,
                  plannedExpense: parseFloat(newPlannedExpense) || 0,
                });
              } else {
                duplicateBudget(activeBudget.id, newBudgetYear, newBudgetMonth, newBudgetName.trim(), true);
              }
              setBudgetModal(null);
            }}
            className="space-y-4"
          >
            <div>
              <label htmlFor="b-name" className="block text-xs font-medium mb-1">Period Name</label>
              <input
                id="b-name"
                type="text"
                value={newBudgetName}
                onChange={(e) => setNewBudgetName(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="b-year" className="block text-xs font-medium mb-1">Year</label>
                <input
                  id="b-year"
                  type="number"
                  value={newBudgetYear}
                  onChange={(e) => setNewBudgetYear(Number(e.target.value))}
                  className="m3-input w-full px-3.5 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="b-month" className="block text-xs font-medium mb-1">Month (1-12)</label>
                <input
                  id="b-month"
                  type="number"
                  min={1}
                  max={12}
                  value={newBudgetMonth}
                  onChange={(e) => setNewBudgetMonth(Number(e.target.value))}
                  className="m3-input w-full px-3.5 py-2 text-sm font-mono"
                />
              </div>
            </div>
            {budgetModal === 'create' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="b-inc" className="block text-xs font-medium mb-1">Planned Income</label>
                  <input
                    id="b-inc"
                    type="number"
                    value={newPlannedIncome}
                    onChange={(e) => setNewPlannedIncome(e.target.value)}
                    className="m3-input w-full px-3.5 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="b-exp" className="block text-xs font-medium mb-1">Planned Expense</label>
                  <input
                    id="b-exp"
                    type="number"
                    value={newPlannedExpense}
                    onChange={(e) => setNewPlannedExpense(e.target.value)}
                    className="m3-input w-full px-3.5 py-2 text-sm font-mono"
                  />
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setBudgetModal(null)} className="m3-btn-outlined px-4 py-2 text-xs">Cancel</button>
              <button type="submit" className="m3-btn-filled px-5 py-2 text-xs font-semibold">
                {budgetModal === 'create' ? 'Create Period' : 'Clone Period'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Quick Add from Recurring Templates Modal */}
      <Modal
        open={quickAddModalOpen}
        onClose={() => setQuickAddModalOpen(false)}
        title="Quick Add from Recurring Templates"
        subtitle={`Generate a new ledger entry in ${activeBudget?.name ?? 'Current Period'} from any saved template`}
        maxWidth="lg"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="qa-date" className="block text-xs font-medium mb-1">
                Entry Date
              </label>
              <input
                id="qa-date"
                type="date"
                value={quickAddDate}
                onChange={(e) => setQuickAddDate(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="qa-status" className="block text-xs font-medium mb-1">
                Entry Status
              </label>
              <select
                id="qa-status"
                value={quickAddStatus}
                onChange={(e) => setQuickAddStatus(e.target.value as TransactionStatus)}
                className="m3-input w-full px-3.5 py-2 text-sm"
              >
                <option value="actual">Actual (Posted)</option>
                <option value="potential">Potential (What-If)</option>
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--md-on-surface-variant)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={quickAddAlsoSchedule}
              onChange={(e) => setQuickAddAlsoSchedule(e.target.checked)}
              className="rounded border-[var(--md-outline-variant)]"
            />
            Also create an active recurring schedule rule using the template interval
          </label>

          {recurringTemplates.length === 0 ? (
            <div className="rounded-[18px] bg-[var(--md-surface-container-low)] p-6 text-center space-y-3">
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                No recurring templates defined yet. Create templates to speed up frequent entries.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuickAddModalOpen(false);
                  setShowTemplatesManager(true);
                }}
                className="m3-btn-filled px-4 py-2 text-xs font-semibold"
              >
                Open Template Manager
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--md-outline-variant)] max-h-[340px] overflow-y-auto pr-1">
              {recurringTemplates.map((tpl) => (
                <li
                  key={tpl.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{tpl.label}</p>
                    <p className="text-xs text-[var(--md-on-surface-variant)] truncate mt-0.5">
                      {tpl.description} · Every {tpl.interval ?? 1}{' '}
                      {(tpl.interval ?? 1) === 1 ? tpl.unit ?? 'month' : `${tpl.unit ?? 'month'}s`} ·{' '}
                      {catMap.get(tpl.categoryId) ?? 'General'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`font-mono tabular-nums text-sm font-bold whitespace-nowrap ${
                        tpl.type === 'income' ? 'text-emerald-700 dark:text-emerald-400' : ''
                      }`}
                    >
                      {tpl.type === 'income' ? '+' : '-'}
                      {formatMoney(tpl.amount, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const txId = applyRecurringTemplate(tpl.id, {
                          date: quickAddDate,
                          status: quickAddStatus,
                          alsoCreateRule: quickAddAlsoSchedule,
                        });
                        if (txId) {
                          setQuickAddFeedback(
                            `Added "${tpl.description}" (${tpl.type === 'income' ? '+' : '-'}${formatMoney(
                              tpl.amount,
                              currency
                            )}) on ${quickAddDate} to ${activeBudget?.name ?? 'Ledger'}.`
                          );
                          setQuickAddModalOpen(false);
                        }
                      }}
                      aria-label={`Generate entry from ${tpl.label}`}
                      className="m3-btn-filled px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      Generate
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--md-outline-variant)]">
            <button
              type="button"
              onClick={() => {
                setQuickAddModalOpen(false);
                setShowTemplatesManager(true);
              }}
              className="m3-btn-outlined px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Manage Templates
            </button>
            <button
              type="button"
              onClick={() => setQuickAddModalOpen(false)}
              className="m3-btn-outlined px-4 py-2 text-xs font-medium"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
