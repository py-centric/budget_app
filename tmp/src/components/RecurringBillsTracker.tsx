import React, { useMemo, useState } from 'react';
import {
  CalendarSync,
  CheckCircle2,
  Edit3,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {
  RecurringBill,
  RecurringBillFrequency,
  RecurringBillKind,
} from '../domain/types';
import {
  CURRENCIES,
  convertDisplayValue,
  formatMoney,
  resolveDisplayCurrency,
} from '../domain/financeEngine';
import {
  calculateRecurringBillsSummary,
  formatRecurringBillKindLabel,
} from '../domain/recurringBills';
import { useBudgetStore } from '../store/useBudgetStore';
import { Modal } from './Modal';

type BillScopeFilter = 'all' | 'subscription' | 'utility_fixed' | 'auto_only';

export function RecurringBillsTracker() {
  const {
    db,
    settings,
    recurringBills,
    addRecurringBill,
    updateRecurringBill,
    toggleRecurringBillActive,
    toggleRecurringBillAutoLog,
    deleteRecurringBill,
    processDueRecurringBills,
    logRecurringBillNow,
  } = useBudgetStore();

  const activeBudget = db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];
  const displayCurrency = resolveDisplayCurrency(settings, activeBudget);
  const expenseCategories = useMemo(
    () => db.categories.filter((c) => c.type === 'expense'),
    [db.categories]
  );
  const catMap = useMemo(
    () => new Map(db.categories.map((c) => [c.id, c.name])),
    [db.categories]
  );
  const accMap = useMemo(
    () => new Map(db.accounts.map((a) => [a.id, a.name])),
    [db.accounts]
  );

  const [scopeFilter, setScopeFilter] = useState<BillScopeFilter>('all');
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<RecurringBill | null>(null);
  const [name, setName] = useState('');
  const [vendor, setVendor] = useState('');
  const [kind, setKind] = useState<RecurringBillKind>('subscription');
  const [amountInput, setAmountInput] = useState('');
  const [billCurrency, setBillCurrency] = useState(activeBudget?.currency ?? settings.currency);
  const [frequency, setFrequency] = useState<RecurringBillFrequency>('monthly');
  const [billingDay, setBillingDay] = useState('15');
  const [nextDueDate, setNextDueDate] = useState('2026-11-25');
  const [accountId, setAccountId] = useState(db.accounts[0]?.id ?? 'acc_checking');
  const [categoryId, setCategoryId] = useState(
    expenseCategories.find((c) => c.id === 'cat_software')?.id ??
      expenseCategories[0]?.id ??
      'cat_utilities'
  );
  const [autoLogToLedger, setAutoLogToLedger] = useState(true);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const summary = useMemo(
    () =>
      calculateRecurringBillsSummary({
        bills: recurringBills,
        displayCurrency,
        fxRatesToUsd: settings.fxRatesToUsd,
      }),
    [recurringBills, displayCurrency, settings.fxRatesToUsd]
  );

  const filteredBills = useMemo(() => {
    return [...recurringBills]
      .filter((b) => {
        if (scopeFilter === 'subscription') return b.kind === 'subscription';
        if (scopeFilter === 'utility_fixed') return b.kind !== 'subscription';
        if (scopeFilter === 'auto_only') return b.autoLogToLedger && b.active;
        return true;
      })
      .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate) || a.name.localeCompare(b.name));
  }, [recurringBills, scopeFilter]);

  const openCreateModal = () => {
    setEditingBill(null);
    setName('');
    setVendor('');
    setKind('subscription');
    setAmountInput('');
    setBillCurrency(activeBudget?.currency ?? settings.currency);
    setFrequency('monthly');
    setBillingDay('23');
    setNextDueDate(new Date().toISOString().slice(0, 10));
    setAccountId(db.accounts[0]?.id ?? 'acc_checking');
    setCategoryId(
      expenseCategories.find((c) => c.id === 'cat_software')?.id ??
        expenseCategories[0]?.id ??
        'cat_utilities'
    );
    setAutoLogToLedger(true);
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (bill: RecurringBill) => {
    setEditingBill(bill);
    setName(bill.name);
    setVendor(bill.vendor);
    setKind(bill.kind);
    setAmountInput(String(bill.amount));
    setBillCurrency(bill.currency || 'USD');
    setFrequency(bill.frequency);
    setBillingDay(String(bill.billingDay));
    setNextDueDate(bill.nextDueDate);
    setAccountId(bill.accountId);
    setCategoryId(bill.categoryId);
    setAutoLogToLedger(bill.autoLogToLedger);
    setNotes(bill.notes ?? '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleRunAutoLogCheck = () => {
    const res = processDueRecurringBills();
    if (res.generatedTransactionIds.length > 0) {
      setStatusFeedback(
        `Auto-logged ${res.generatedTransactionIds.length} due recurring ${
          res.generatedTransactionIds.length === 1 ? 'bill' : 'bills'
        } directly to the ledger.`
      );
    } else {
      setStatusFeedback('All due recurring subscriptions and utility bills are already logged.');
    }
  };

  const handleLogNow = (bill: RecurringBill) => {
    const txId = logRecurringBillNow(bill.id);
    if (txId) {
      setStatusFeedback(
        `Logged "${bill.vendor} -- ${bill.name}" (${formatMoney(
          bill.amount,
          bill.currency
        )}) to ledger and advanced next due date.`
      );
    } else {
      setStatusFeedback(
        `"${bill.vendor} -- ${bill.name}" is already logged for ${bill.nextDueDate}.`
      );
    }
  };

  const handleSaveBill = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanVendor = vendor.trim();
    const parsedAmount = Number(amountInput);
    const parsedDay = Math.max(1, Math.min(31, Math.round(Number(billingDay) || 1)));

    if (!cleanName || !cleanVendor) {
      setFormError('Enter both a bill title and vendor name.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Enter a valid recurring amount greater than zero.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDueDate)) {
      setFormError('Select a valid next due date (YYYY-MM-DD).');
      return;
    }

    if (editingBill) {
      updateRecurringBill({
        ...editingBill,
        name: cleanName,
        vendor: cleanVendor,
        kind,
        amount: Math.round(parsedAmount * 100) / 100,
        currency: billCurrency,
        frequency,
        billingDay: parsedDay,
        nextDueDate,
        accountId,
        categoryId,
        autoLogToLedger,
        notes: notes.trim() || undefined,
      });
      setStatusFeedback(`Updated schedule for "${cleanVendor} -- ${cleanName}".`);
    } else {
      addRecurringBill({
        name: cleanName,
        vendor: cleanVendor,
        kind,
        amount: Math.round(parsedAmount * 100) / 100,
        currency: billCurrency,
        frequency,
        billingDay: parsedDay,
        nextDueDate,
        accountId,
        categoryId,
        autoLogToLedger,
        active: true,
        notes: notes.trim() || undefined,
      });
      // Immediately evaluate if the newly added bill is due today or earlier and auto-log is enabled
      const autoRes = processDueRecurringBills();
      if (autoRes.generatedTransactionIds.length > 0) {
        setStatusFeedback(
          `Added "${cleanVendor} -- ${cleanName}" and auto-logged its due occurrence to the ledger.`
        );
      } else {
        setStatusFeedback(`Scheduled "${cleanVendor} -- ${cleanName}" for ${nextDueDate}.`);
      }
    }
    setModalOpen(false);
  };

  return (
    <section
      aria-label="Recurring bills and subscriptions tracker"
      className="m3-card p-6 sm:p-7 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <CalendarSync className="w-4 h-4 text-[var(--md-primary)]" />
            <h2 className="font-display text-lg font-bold">
              Recurring Bills & Subscriptions Tracker
            </h2>
          </div>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
            Automatically logs scheduled monthly subscriptions and utility payments into the ledger on their due dates
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleRunAutoLogCheck}
            className="m3-btn-tonal px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Run Auto-Log Check
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Recurring Bill
          </button>
        </div>
      </div>

      {statusFeedback && (
        <p
          role="status"
          className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5"
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{statusFeedback}</span>
        </p>
      )}

      {/* 4-Column Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
        <div className="rounded-[20px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Monthly Subscriptions
          </p>
          <p className="font-mono tabular-nums text-lg font-bold mt-1">
            {formatMoney(summary.monthlySubscriptionsTotal, displayCurrency)}
            <span className="text-xs font-normal text-[var(--md-on-surface-variant)]">/mo</span>
          </p>
        </div>
        <div className="rounded-[20px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Utilities & Fixed Bills
          </p>
          <p className="font-mono tabular-nums text-lg font-bold mt-1">
            {formatMoney(summary.monthlyUtilitiesAndFixedTotal, displayCurrency)}
            <span className="text-xs font-normal text-[var(--md-on-surface-variant)]">/mo</span>
          </p>
        </div>
        <div className="rounded-[20px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Total Monthly Commitment
          </p>
          <p className="font-mono tabular-nums text-lg font-bold text-[var(--md-primary)] mt-1">
            {formatMoney(summary.totalMonthlyCommitment, displayCurrency)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)] mt-0.5">
            {formatMoney(summary.annualizedCommitment, displayCurrency)}/yr annualized
          </p>
        </div>
        <div className="rounded-[20px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Auto-Log Coverage
          </p>
          <p className="font-mono tabular-nums text-lg font-bold mt-1">
            {summary.autoLogEnabledCount} / {summary.activeCount} active
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)] mt-0.5">
            {summary.dueSoonCount} due within 7d
          </p>
        </div>
      </div>

      {/* Filter Segmented Control */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="m3-segmented inline-flex" role="group" aria-label="Filter recurring bills">
          {(
            [
              { id: 'all', label: 'All Schedules' },
              { id: 'subscription', label: 'Subscriptions' },
              { id: 'utility_fixed', label: 'Utilities & Fixed' },
              { id: 'auto_only', label: 'Auto-Log Enabled' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setScopeFilter(opt.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                scopeFilter === opt.id
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <span className="text-xs font-mono tabular-nums text-[var(--md-on-surface-variant)]">
          {filteredBills.length} {filteredBills.length === 1 ? 'schedule' : 'schedules'}
        </span>
      </div>

      {/* Schedules Table */}
      {filteredBills.length === 0 ? (
        <div className="rounded-[20px] border border-[var(--md-outline-variant)] p-8 text-center space-y-3">
          <p className="text-sm text-[var(--md-on-surface-variant)]">
            No recurring subscriptions or utility bills match this filter.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="m3-btn-filled px-4 py-2 text-xs font-semibold whitespace-nowrap"
          >
            Add First Recurring Bill
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto border border-[var(--md-outline-variant)] rounded-[20px]">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--md-outline-variant)] text-xs font-semibold text-[var(--md-on-surface-variant)] bg-[var(--md-surface-container-low)]">
                <th className="py-3 pl-4 pr-3">Subscription / Utility</th>
                <th className="py-3 px-3 whitespace-nowrap">Schedule</th>
                <th className="py-3 px-3">Account & Category</th>
                <th className="py-3 px-3 whitespace-nowrap">Next Due & Last Logged</th>
                <th className="py-3 px-3 whitespace-nowrap">Auto-Log</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Amount</th>
                <th className="py-3 pl-3 pr-4 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--md-outline-variant)]">
              {filteredBills.map((bill) => {
                const displayAmt = convertDisplayValue(
                  bill.amount,
                  bill.currency || 'USD',
                  settings,
                  displayCurrency
                );
                return (
                  <tr
                    key={bill.id}
                    className={`hover:bg-[var(--md-surface-container-low)]/60 ${
                      !bill.active ? 'opacity-60' : ''
                    }`}
                  >
                    <td className="py-3.5 pl-4 pr-3">
                      <div className="font-semibold text-[var(--md-on-surface)]">{bill.name}</div>
                      <div className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                        {bill.vendor}
                        {!bill.active ? ' · Paused' : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[var(--md-on-surface-variant)] whitespace-nowrap">
                      {formatRecurringBillKindLabel(bill.kind)} ·{' '}
                      <span className="capitalize">{bill.frequency}</span> · Day{' '}
                      <span className="font-mono tabular-nums">{bill.billingDay}</span>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[var(--md-on-surface-variant)]">
                      <div className="text-[var(--md-on-surface)] font-medium">
                        {accMap.get(bill.accountId) ?? 'Primary'}
                      </div>
                      <div className="mt-0.5">{catMap.get(bill.categoryId) ?? 'Utilities'}</div>
                    </td>
                    <td className="py-3.5 px-3 text-xs font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-[var(--md-on-surface)]">
                        Due {bill.nextDueDate}
                      </div>
                      <div className="text-[11px] text-[var(--md-on-surface-variant)] mt-0.5">
                        {bill.lastLoggedDate
                          ? `Logged ${bill.lastLoggedDate} (${bill.loggedCount}x)`
                          : 'Not logged yet'}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleRecurringBillAutoLog(bill.id)}
                        aria-pressed={bill.autoLogToLedger}
                        aria-label={`Toggle auto-log for ${bill.name}`}
                        className={`text-xs font-semibold whitespace-nowrap hover:underline ${
                          bill.autoLogToLedger
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[var(--md-on-surface-variant)]'
                        }`}
                      >
                        {bill.autoLogToLedger ? 'Auto-Log On' : 'Manual Only'}
                      </button>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                      {formatMoney(displayAmt, displayCurrency)}
                    </td>
                    <td className="py-3.5 pl-3 pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleLogNow(bill)}
                          aria-label={`Log ${bill.name} to ledger now`}
                          className="m3-btn-tonal px-2.5 py-1 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <Play className="w-3 h-3" />
                          Log Now
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleRecurringBillActive(bill.id)}
                          aria-label={bill.active ? `Pause ${bill.name}` : `Resume ${bill.name}`}
                          className="m3-btn-outlined px-2.5 py-1 text-xs font-semibold whitespace-nowrap"
                        >
                          {bill.active ? 'Pause' : 'Resume'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(bill)}
                          aria-label={`Edit ${bill.name}`}
                          className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteRecurringBill(bill.id)}
                          aria-label={`Delete ${bill.name}`}
                          className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-700 dark:hover:text-rose-400"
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

      {/* Add / Edit Recurring Bill Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingBill ? 'Edit Recurring Bill' : 'New Recurring Bill / Subscription'}
        subtitle="Define a recurring billing schedule to automatically log entries into the ledger"
      >
        <form onSubmit={handleSaveBill} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rb-name" className="block text-xs font-medium mb-1">
                Bill / Subscription Name
              </label>
              <input
                id="rb-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Municipal Fiber & Power"
                className="m3-input w-full px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="rb-vendor" className="block text-xs font-medium mb-1">
                Vendor / Provider
              </label>
              <input
                id="rb-vendor"
                type="text"
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                placeholder="e.g. Sonic Fiber or Vercel"
                className="m3-input w-full px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="rb-kind" className="block text-xs font-medium mb-1">
                Classification
              </label>
              <select
                id="rb-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as RecurringBillKind)}
                className="m3-input w-full px-3 py-2 text-sm"
              >
                <option value="subscription">Subscription</option>
                <option value="utility">Utility</option>
                <option value="insurance">Insurance</option>
                <option value="housing">Housing</option>
                <option value="other">Other Fixed</option>
              </select>
            </div>
            <div>
              <label htmlFor="rb-amount" className="block text-xs font-medium mb-1">
                Amount
              </label>
              <input
                id="rb-amount"
                type="number"
                step="0.01"
                min="0.01"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="49.00"
                className="m3-input w-full px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="rb-currency" className="block text-xs font-medium mb-1">
                Currency
              </label>
              <select
                id="rb-currency"
                value={billCurrency}
                onChange={(e) => setBillCurrency(e.target.value)}
                className="m3-input w-full px-3 py-2 text-sm font-mono"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="rb-freq" className="block text-xs font-medium mb-1">
                Cadence
              </label>
              <select
                id="rb-freq"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as RecurringBillFrequency)}
                className="m3-input w-full px-3 py-2 text-sm"
              >
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="annual">Annual</option>
              </select>
            </div>
            <div>
              <label htmlFor="rb-day" className="block text-xs font-medium mb-1">
                Billing Day (1-31)
              </label>
              <input
                id="rb-day"
                type="number"
                min={1}
                max={31}
                value={billingDay}
                onChange={(e) => setBillingDay(e.target.value)}
                className="m3-input w-full px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="rb-due" className="block text-xs font-medium mb-1">
                Next Due Date
              </label>
              <input
                id="rb-due"
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="m3-input w-full px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="rb-acc" className="block text-xs font-medium mb-1">
                Payment Account
              </label>
              <select
                id="rb-acc"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="m3-input w-full px-3 py-2 text-sm"
              >
                {db.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rb-cat" className="block text-xs font-medium mb-1">
                Expense Category
              </label>
              <select
                id="rb-cat"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="m3-input w-full px-3 py-2 text-sm"
              >
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="rb-notes" className="block text-xs font-medium mb-1">
              Notes (Optional)
            </label>
            <input
              id="rb-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contract or meter account notes"
              className="m3-input w-full px-3.5 py-2 text-xs"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoLogToLedger}
              onChange={(e) => setAutoLogToLedger(e.target.checked)}
              className="w-4 h-4 accent-[var(--md-primary)]"
            />
            <span>Automatically log expense entry to ledger when due date arrives</span>
          </label>

          {formError && (
            <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--md-outline-variant)]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="m3-btn-outlined px-4 py-2 text-xs font-medium whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="m3-btn-filled px-5 py-2 text-xs font-semibold whitespace-nowrap"
            >
              {editingBill ? 'Save Schedule' : 'Create Recurring Bill'}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
