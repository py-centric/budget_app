import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Flag,
  ListOrdered,
  Repeat,
} from 'lucide-react';
import { formatMoney } from '../domain/financeEngine';
import { buildMonthlyCalendar, type CalendarEvent } from '../domain/reconciliationAndCalendar';
import { useBudgetStore } from '../store/useBudgetStore';

interface CalendarViewProps {
  currency: string;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function statusLabel(status: CalendarEvent['status']): string {
  switch (status) {
    case 'actual':
      return 'Posted';
    case 'potential':
      return 'Potential';
    case 'scheduled':
      return 'Scheduled';
    case 'due':
      return 'Bill Due';
    case 'paid':
      return 'Paid';
  }
}

export function CalendarView({ currency }: CalendarViewProps) {
  const { db, settings } = useBudgetStore();
  const activeBudget = db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];

  const defaultYear = activeBudget?.year ?? 2026;
  const defaultMonth = activeBudget?.month ?? 11;

  const [year, setYear] = useState<number>(defaultYear);
  const [month, setMonth] = useState<number>(defaultMonth);
  const [viewMode, setViewMode] = useState<'grid' | 'agenda'>('grid');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'recurring' | 'one_time'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [selectedDate, setSelectedDate] = useState<string>('');

  const calendar = useMemo(
    () =>
      buildMonthlyCalendar(db, year, month, {
        source: sourceFilter,
        type: typeFilter,
        targetCurrency: currency,
        fxRatesToUsd: settings.fxRatesToUsd,
      }),
    [db, year, month, sourceFilter, typeFilter, currency, settings.fxRatesToUsd]
  );

  // Keep selectedDate within the currently viewed month, defaulting to the nearest upcoming/active day with events
  useEffect(() => {
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
    if (!selectedDate || !selectedDate.startsWith(monthPrefix)) {
      const refDate = `${monthPrefix}-20`;
      const upcoming =
        calendar.chronologicalEvents.find((e) => e.date >= refDate)?.date ??
        calendar.chronologicalEvents[0]?.date;
      setSelectedDate(upcoming ?? `${monthPrefix}-01`);
    }
  }, [year, month, selectedDate, calendar.chronologicalEvents]);

  const selectedDayCell = useMemo(
    () => calendar.days.find((d) => d.inMonth && d.date === selectedDate),
    [calendar.days, selectedDate]
  );

  const handlePrevMonth = () => {
    if (month === 1) {
      setYear((y) => y - 1);
      setMonth(12);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const handleResetMonth = () => {
    setYear(defaultYear);
    setMonth(defaultMonth);
    setSelectedDate('');
  };

  return (
    <section aria-label="Transaction due-date calendar" className="m3-card p-6 sm:p-7 space-y-5">
      {/* Header Row */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[var(--md-primary)]" />
            <h2 className="font-display text-base font-bold">Transaction Calendar</h2>
          </div>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
            Chronological schedule of recurring rules, bill reminders, and one-time entries by due date
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Month Switcher */}
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] px-1.5 py-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)] hover:text-[var(--md-on-surface)]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 text-xs font-display font-bold min-w-[116px] text-center whitespace-nowrap">
              {calendar.monthLabel}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)] hover:text-[var(--md-on-surface)]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {(year !== defaultYear || month !== defaultMonth) && (
            <button
              type="button"
              onClick={handleResetMonth}
              className="m3-btn-outlined px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
            >
              Current Period
            </button>
          )}

          {/* Grid vs Chronological Agenda Toggle */}
          <div className="m3-segmented inline-flex items-center" role="group" aria-label="Calendar layout">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Month Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('agenda')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                viewMode === 'agenda'
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              <ListOrdered className="w-3.5 h-3.5" />
              Chronological Agenda
            </button>
          </div>
        </div>
      </div>

      {/* Filters + Monthly Summary Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-[var(--md-outline-variant)]">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="m3-segmented inline-flex items-center" role="group" aria-label="Schedule filter">
            {(
              [
                { id: 'all', label: 'All Items' },
                { id: 'recurring', label: 'Recurring' },
                { id: 'one_time', label: 'One-Time' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSourceFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                  sourceFilter === opt.id
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                    : 'text-[var(--md-on-surface-variant)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="m3-segmented inline-flex items-center" role="group" aria-label="Cash flow type filter">
            {(
              [
                { id: 'all', label: 'All Types' },
                { id: 'income', label: 'Income' },
                { id: 'expense', label: 'Expenses' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                  typeFilter === opt.id
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                    : 'text-[var(--md-on-surface-variant)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-[var(--md-on-surface-variant)]">
          <span>
            In{' '}
            <strong className="text-emerald-700 dark:text-emerald-400">
              +{formatMoney(calendar.monthIncome, currency)}
            </strong>
          </span>
          <span>
            Out{' '}
            <strong className="text-[var(--md-on-surface)]">
              -{formatMoney(calendar.monthExpense, currency)}
            </strong>
          </span>
          <span>
            {calendar.recurringCount} recurring · {calendar.oneTimeCount} one-time
          </span>
        </div>
      </div>

      {/* Main Calendar Body */}
      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* 7-Column Month Grid */}
          <div className="lg:col-span-8">
            <div className="grid grid-cols-7 gap-1.5 mb-2">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="text-center text-[11px] font-semibold uppercase tracking-wide text-[var(--md-on-surface-variant)] py-1"
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {calendar.days.map((cell) => {
                const isSelected = cell.inMonth && cell.date === selectedDate;
                const hasEvents = cell.events.length > 0;
                const hasRecurring = cell.events.some((e) => e.source === 'recurring');

                return (
                  <button
                    key={cell.date}
                    type="button"
                    disabled={!cell.inMonth}
                    onClick={() => cell.inMonth && setSelectedDate(cell.date)}
                    aria-label={`${cell.date}, ${cell.events.length} scheduled items`}
                    aria-pressed={isSelected}
                    className={`min-h-[84px] sm:min-h-[96px] p-2 rounded-[16px] border text-left flex flex-col justify-between transition-colors ${
                      !cell.inMonth
                        ? 'border-transparent bg-transparent opacity-30 cursor-default'
                        : isSelected
                        ? 'border-[var(--md-primary)] bg-[var(--md-primary-container)]/40 ring-1 ring-[var(--md-primary)]'
                        : hasEvents
                        ? 'border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] hover:bg-[var(--md-surface-container)]'
                        : 'border-[var(--md-outline-variant)]/50 bg-[var(--md-surface)] hover:bg-[var(--md-surface-container-low)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-xs font-mono tabular-nums font-bold ${
                          isSelected
                            ? 'text-[var(--md-primary)]'
                            : 'text-[var(--md-on-surface)]'
                        }`}
                      >
                        {cell.dayOfMonth}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {cell.milestones.length > 0 && (
                          <Flag
                            className="w-3 h-3 text-amber-600 dark:text-amber-400"
                            aria-hidden="true"
                          />
                        )}
                        {hasRecurring && (
                          <Repeat
                            className="w-3 h-3 text-[var(--md-primary)]"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    </div>

                    {(hasEvents || cell.milestones.length > 0) && (
                      <div className="space-y-1 mt-1 min-w-0">
                        {cell.milestones.slice(0, 1).map((ms) => (
                          <div
                            key={ms.id}
                            className="text-[10px] leading-tight truncate font-semibold text-amber-700 dark:text-amber-400"
                          >
                            ★ {ms.title}
                          </div>
                        ))}
                        {cell.events.slice(0, 2).map((ev) => (
                          <div
                            key={ev.id}
                            className={`text-[10px] leading-tight truncate font-medium ${
                              ev.type === 'income'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-[var(--md-on-surface-variant)]'
                            }`}
                          >
                            {ev.type === 'income' ? '+' : '-'}
                            {ev.title}
                          </div>
                        ))}
                        {cell.events.length > 2 && (
                          <div className="text-[10px] font-mono font-semibold text-[var(--md-primary)]">
                            +{cell.events.length - 2} more
                          </div>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Details Panel */}
          <div className="lg:col-span-4 rounded-[20px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-5 space-y-4">
            <div className="flex items-baseline justify-between gap-2 border-b border-[var(--md-outline-variant)] pb-3">
              <div>
                <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Selected Due Date</p>
                <h3 className="font-mono tabular-nums text-base font-bold mt-0.5">
                  {selectedDate}
                </h3>
              </div>
              {selectedDayCell && selectedDayCell.events.length > 0 && (
                <span className="text-xs font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                  {selectedDayCell.events.length}{' '}
                  {selectedDayCell.events.length === 1 ? 'item' : 'items'}
                </span>
              )}
            </div>

            {selectedDayCell && selectedDayCell.milestones.length > 0 && (
              <div className="space-y-2 pb-3 border-b border-[var(--md-outline-variant)]">
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                  Period Milestones
                </p>
                {selectedDayCell.milestones.map((ms) => (
                  <div key={ms.id} className="text-xs">
                    <span className="font-semibold text-[var(--md-on-surface)]">{ms.title}</span>
                    {ms.targetAmount ? (
                      <span className="font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                        {' '}
                        · Target {formatMoney(ms.targetAmount, currency)}
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            )}

            {!selectedDayCell || selectedDayCell.events.length === 0 ? (
              <div className="py-4 space-y-3">
                <p className="text-xs text-[var(--md-on-surface-variant)]">
                  No recurring or one-time transactions scheduled on {selectedDate}.
                </p>
                {calendar.chronologicalEvents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextEv =
                        calendar.chronologicalEvents.find((e) => e.date > selectedDate) ??
                        calendar.chronologicalEvents[0];
                      if (nextEv) setSelectedDate(nextEv.date);
                    }}
                    className="m3-btn-tonal px-3.5 py-1.5 text-xs font-semibold"
                  >
                    Jump to Next Scheduled Date
                  </button>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-[var(--md-outline-variant)]">
                {selectedDayCell.events.map((ev) => (
                  <li key={ev.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[var(--md-on-surface)] leading-snug">
                        {ev.title}
                      </p>
                      <span
                        className={`text-sm font-mono tabular-nums font-bold whitespace-nowrap ${
                          ev.type === 'income'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[var(--md-on-surface)]'
                        }`}
                      >
                        {ev.type === 'income' ? '+' : '-'}
                        {formatMoney(ev.amount, currency)}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--md-on-surface-variant)]">
                      {ev.source === 'recurring' ? 'Recurring' : 'One-Time'} · {statusLabel(ev.status)} ·{' '}
                      {ev.categoryName} · {ev.accountName}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        /* Chronological Agenda Mode */
        <div>
          {calendar.chronologicalEvents.length === 0 ? (
            <p className="text-xs text-[var(--md-on-surface-variant)] py-8 text-center">
              No transactions or scheduled recurring entries match the selected filters for{' '}
              {calendar.monthLabel}.
            </p>
          ) : (
            <div className="overflow-x-auto -mx-2 px-2">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--md-outline-variant)] text-xs font-semibold text-[var(--md-on-surface-variant)]">
                    <th className="py-2.5 pr-3 whitespace-nowrap">Due Date</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Schedule</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                    <th className="py-2.5 pl-3 text-right whitespace-nowrap">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--md-outline-variant)]">
                  {calendar.chronologicalEvents.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-3 pr-3 font-mono tabular-nums text-xs text-[var(--md-on-surface-variant)] whitespace-nowrap">
                        {ev.date}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[var(--md-on-surface)]">{ev.title}</div>
                        <div className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                          {ev.categoryName} · {ev.accountName}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs font-medium text-[var(--md-on-surface-variant)] whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          {ev.source === 'recurring' && (
                            <Repeat className="w-3.5 h-3.5 text-[var(--md-primary)]" />
                          )}
                          {ev.source === 'recurring' ? 'Recurring' : 'One-Time'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs font-medium text-[var(--md-on-surface-variant)] whitespace-nowrap">
                        {statusLabel(ev.status)}
                      </td>
                      <td
                        className={`py-3 pl-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                          ev.type === 'income'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[var(--md-on-surface)]'
                        }`}
                      >
                        {ev.type === 'income' ? '+' : '-'}
                        {formatMoney(ev.amount, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
