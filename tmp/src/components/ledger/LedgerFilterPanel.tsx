import React from 'react';
import {
  Camera,
  Filter,
  Plus,
  RotateCcw,
  Search,
  X,
  Zap,
} from 'lucide-react';
import type { Account, Category, Tag } from '../../domain/types';
import type { TagFilterMode } from '../../domain/tagAnalytics';
import {
  buildActiveFilterSummary,
  computeLedgerDatePreset,
  countActiveLedgerFilters,
  DEFAULT_LEDGER_FILTERS,
  validateLedgerFilters,
  type ActiveFilterToken,
  type LedgerDatePreset,
  type LedgerFilterCriteria,
  type LedgerSortOption,
} from '../../domain/ledgerFilters';

interface LedgerFilterPanelProps {
  criteria: LedgerFilterCriteria;
  onChange: (next: LedgerFilterCriteria) => void;
  onReset: () => void;
  categories: Category[];
  accounts: Account[];
  tags: Tag[];
  activeYear: number;
  activeMonth: number;
  displayCurrency: string;
  currencySymbol: string;
  matchedCount: number;
  totalPoolCount: number;
  onOpenReceiptScanner: () => void;
  onOpenQuickAdd: () => void;
  onOpenNewEntry: () => void;
}

const DATE_PRESETS: { id: LedgerDatePreset; label: string }[] = [
  { id: 'all', label: 'Any' },
  { id: 'first_half', label: '1st-15th' },
  { id: 'second_half', label: '16th-End' },
  { id: 'last_7d', label: '7d' },
  { id: 'last_30d', label: '30d' },
];

export function LedgerFilterPanel({
  criteria,
  onChange,
  onReset,
  categories,
  accounts,
  tags,
  activeYear,
  activeMonth,
  displayCurrency,
  currencySymbol,
  matchedCount,
  totalPoolCount,
  onOpenReceiptScanner,
  onOpenQuickAdd,
  onOpenNewEntry,
}: LedgerFilterPanelProps) {
  const validation = validateLedgerFilters(criteria);
  const activeFilterCount = countActiveLedgerFilters(criteria);

  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const activeTokens = buildActiveFilterSummary({
    criteria,
    catMap,
    accMap,
    currencySymbol,
  });

  const expenseCategories = categories.filter((c) => c.type === 'expense');
  const incomeCategories = categories.filter((c) => c.type === 'income');

  const patch = (partial: Partial<LedgerFilterCriteria>) => {
    onChange({ ...criteria, ...partial });
  };

  const handleTypeChange = (nextType: LedgerFilterCriteria['type']) => {
    // If current selected category doesn't belong to the newly chosen type, reset categoryId to 'all'
    let nextCategoryId = criteria.categoryId;
    if (nextType !== 'both' && nextCategoryId !== 'all') {
      const cat = categories.find((c) => c.id === nextCategoryId);
      if (cat && cat.type !== nextType) {
        nextCategoryId = 'all';
      }
    }
    patch({ type: nextType, categoryId: nextCategoryId });
  };

  const handleToggleTag = (tagId: string) => {
    if (tagId === '__untagged__') {
      patch({
        selectedTagIds: criteria.selectedTagIds.includes('__untagged__')
          ? []
          : ['__untagged__'],
      });
      return;
    }
    const cleaned = criteria.selectedTagIds.filter((id) => id !== '__untagged__');
    const nextTags = cleaned.includes(tagId)
      ? cleaned.filter((id) => id !== tagId)
      : [...cleaned, tagId];
    patch({ selectedTagIds: nextTags });
  };

  const handleClearToken = (key: ActiveFilterToken['key']) => {
    switch (key) {
      case 'query':
        patch({ query: '' });
        break;
      case 'periodScope':
        patch({ periodScope: 'active_period' });
        break;
      case 'type':
        patch({ type: 'both' });
        break;
      case 'status':
        patch({ status: 'all' });
        break;
      case 'categoryId':
        patch({ categoryId: 'all' });
        break;
      case 'accountId':
        patch({ accountId: 'all' });
        break;
      case 'dateRange':
        patch({ dateFrom: '', dateTo: '' });
        break;
      case 'amountRange':
        patch({ minAmount: '', maxAmount: '' });
        break;
      case 'tags':
        patch({ selectedTagIds: [] });
        break;
    }
  };

  const applyDatePreset = (preset: LedgerDatePreset) => {
    const range = computeLedgerDatePreset(preset, activeYear, activeMonth, '2026-11-23');
    patch({ dateFrom: range.dateFrom, dateTo: range.dateTo });
  };

  const activePresetId = DATE_PRESETS.find((p) => {
    const expected = computeLedgerDatePreset(p.id, activeYear, activeMonth, '2026-11-23');
    return expected.dateFrom === criteria.dateFrom && expected.dateTo === criteria.dateTo;
  })?.id;

  return (
    <section
      aria-label="Search and filter transactions"
      data-testid="ledger-filter-panel"
      className="m3-card p-4 sm:p-5 space-y-4"
    >
      {/* Row 1: Primary Search, Type/Status/Scope Toggles, and Entry Actions */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[220px] max-w-lg">
            <Search className="w-4 h-4 text-[var(--md-on-surface-variant)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="tx-search" className="sr-only">
              Search transactions
            </label>
            <input
              id="tx-search"
              type="search"
              value={criteria.query}
              onChange={(e) => patch({ query: e.target.value })}
              placeholder="Search vendor, description, category, notes…"
              className="m3-input w-full pl-10 pr-8 py-2 text-sm"
            />
            {criteria.query && (
              <button
                type="button"
                onClick={() => patch({ query: '' })}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="snap-and-scan-btn"
              onClick={onOpenReceiptScanner}
              className="m3-btn-tonal px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              Snap & Scan
            </button>

            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="m3-btn-outlined px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Zap className="w-3.5 h-3.5" />
              Quick Add
            </button>

            <button
              type="button"
              onClick={onOpenNewEntry}
              className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Entry
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Filter by transaction type"
            className="m3-segmented inline-flex shrink-0"
          >
            {(
              [
                { id: 'both', label: 'All Types' },
                { id: 'income', label: 'Income' },
                { id: 'expense', label: 'Expense' },
              ] as const
            ).map((sc) => (
              <button
                key={sc.id}
                type="button"
                aria-pressed={criteria.type === sc.id}
                onClick={() => handleTypeChange(sc.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                  criteria.type === sc.id
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                    : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Filter by entry status"
            className="m3-segmented inline-flex shrink-0"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'actual', label: 'Actual' },
                { id: 'potential', label: 'Potential' },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                aria-pressed={criteria.status === st.id}
                onClick={() => patch({ status: st.id })}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                  criteria.status === st.id
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                    : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Filter period scope"
            className="m3-segmented inline-flex shrink-0"
          >
            {(
              [
                { id: 'active_period', label: 'Current Period' },
                { id: 'all_periods', label: 'All Periods' },
              ] as const
            ).map((scope) => (
              <button
                key={scope.id}
                type="button"
                aria-pressed={criteria.periodScope === scope.id}
                onClick={() => patch({ periodScope: scope.id })}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                  criteria.periodScope === scope.id
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                    : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                {scope.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2: Structured Faceted Filters (Category, Date Range, Amount Bounds, Account, Sort) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-3.5 border-t border-[var(--md-outline-variant)]">
        {/* Category */}
        <div className="lg:col-span-2">
          <label
            htmlFor="ledger-filter-category"
            className="block text-[11px] font-semibold text-[var(--md-on-surface-variant)] mb-1.5 whitespace-nowrap"
          >
            Category
          </label>
          <select
            id="ledger-filter-category"
            value={criteria.categoryId}
            onChange={(e) => patch({ categoryId: e.target.value })}
            className="m3-input w-full px-3 py-1.5 text-xs font-medium"
          >
            <option value="all">All Categories</option>
            {(criteria.type === 'both' || criteria.type === 'expense') && (
              <optgroup label="Expense Categories">
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            )}
            {(criteria.type === 'both' || criteria.type === 'income') && (
              <optgroup label="Income Categories">
                {incomeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        {/* Date Range */}
        <div className="lg:col-span-4">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[11px] font-semibold text-[var(--md-on-surface-variant)] whitespace-nowrap">
              Date Range
            </span>
            <div className="flex items-center gap-1">
              {DATE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyDatePreset(preset.id)}
                  aria-pressed={activePresetId === preset.id}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap transition-colors ${
                    activePresetId === preset.id
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="ledger-filter-date-from" className="sr-only">
                Start date
              </label>
              <input
                id="ledger-filter-date-from"
                type="date"
                aria-label="Start date"
                value={criteria.dateFrom}
                onChange={(e) => patch({ dateFrom: e.target.value })}
                className="m3-input w-full px-2.5 py-1.5 text-xs font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="ledger-filter-date-to" className="sr-only">
                End date
              </label>
              <input
                id="ledger-filter-date-to"
                type="date"
                aria-label="End date"
                value={criteria.dateTo}
                onChange={(e) => patch({ dateTo: e.target.value })}
                className="m3-input w-full px-2.5 py-1.5 text-xs font-mono tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Amount Bounds */}
        <div className="lg:col-span-3">
          <span className="block text-[11px] font-semibold text-[var(--md-on-surface-variant)] mb-1.5 whitespace-nowrap">
            Amount Bounds ({displayCurrency})
          </span>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="ledger-filter-min-amount" className="sr-only">
                Minimum amount
              </label>
              <input
                id="ledger-filter-min-amount"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                aria-label="Minimum amount"
                value={criteria.minAmount}
                onChange={(e) => patch({ minAmount: e.target.value })}
                placeholder={`Min ${currencySymbol}`}
                className="m3-input w-full px-2.5 py-1.5 text-xs font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="ledger-filter-max-amount" className="sr-only">
                Maximum amount
              </label>
              <input
                id="ledger-filter-max-amount"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                aria-label="Maximum amount"
                value={criteria.maxAmount}
                onChange={(e) => patch({ maxAmount: e.target.value })}
                placeholder={`Max ${currencySymbol}`}
                className="m3-input w-full px-2.5 py-1.5 text-xs font-mono tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Account & Sort */}
        <div className="lg:col-span-3">
          <label
            htmlFor="ledger-filter-account"
            className="block text-[11px] font-semibold text-[var(--md-on-surface-variant)] mb-1.5 whitespace-nowrap"
          >
            Account & Sort
          </label>
          <div className="grid grid-cols-2 gap-2">
            <select
              id="ledger-filter-account"
              aria-label="Filter by account"
              value={criteria.accountId}
              onChange={(e) => patch({ accountId: e.target.value })}
              className="m3-input w-full px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="all">All Accounts</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              id="ledger-filter-sort"
              aria-label="Sort transactions"
              value={criteria.sortBy}
              onChange={(e) => patch({ sortBy: e.target.value as LedgerSortOption })}
              className="m3-input w-full px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="date_desc">Newest</option>
              <option value="date_asc">Oldest</option>
              <option value="amount_desc">High-Low</option>
              <option value="amount_asc">Low-High</option>
            </select>
          </div>
        </div>
      </div>

      {/* Inline Validation Warnings for Inverted Bounds */}
      {!validation.valid && (
        <div
          role="alert"
          data-testid="ledger-filter-validation-alert"
          className="rounded-[14px] border border-amber-300 dark:border-amber-800 bg-amber-50/75 dark:bg-amber-950/35 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 flex flex-wrap items-center gap-x-4 gap-y-1"
        >
          {validation.dateRangeError && <span>{validation.dateRangeError}</span>}
          {validation.amountRangeError && <span>{validation.amountRangeError}</span>}
        </div>
      )}

      {/* Row 3: Multi-Tag Controls & Active Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-3 border-t border-[var(--md-outline-variant)]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-[var(--md-on-surface-variant)] mr-1">
            Tags:
          </span>
          {tags.map((tag) => {
            const active = criteria.selectedTagIds.includes(tag.id);
            return (
              <button
                key={tag.id}
                type="button"
                onClick={() => handleToggleTag(tag.id)}
                aria-pressed={active}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] border-transparent'
                    : 'bg-[var(--md-surface)] text-[var(--md-on-surface-variant)] border-[var(--md-outline-variant)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                #{tag.name}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleToggleTag('__untagged__')}
            aria-pressed={criteria.selectedTagIds.includes('__untagged__')}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap ${
              criteria.selectedTagIds.includes('__untagged__')
                ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] border-transparent'
                : 'bg-[var(--md-surface)] text-[var(--md-on-surface-variant)] border-[var(--md-outline-variant)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            Untagged
          </button>

          {criteria.selectedTagIds.length > 1 &&
            !criteria.selectedTagIds.includes('__untagged__') && (
              <div className="m3-segmented inline-flex ml-1">
                {(['any', 'all'] as TagFilterMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => patch({ tagFilterMode: mode })}
                    className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full whitespace-nowrap ${
                      criteria.tagFilterMode === mode
                        ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                        : 'text-[var(--md-on-surface-variant)]'
                    }`}
                  >
                    {mode === 'any' ? 'Match Any' : 'Match All'}
                  </button>
                ))}
              </div>
            )}
        </div>

        {/* Live Match Telemetry & Reset */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <span
            data-testid="ledger-filter-count"
            className="text-xs font-mono tabular-nums text-[var(--md-on-surface-variant)] inline-flex items-center gap-1.5"
          >
            <Filter className="w-3.5 h-3.5 text-[var(--md-primary)]" />
            Showing <strong className="text-[var(--md-on-surface)]">{matchedCount}</strong> of{' '}
            {totalPoolCount}
            {activeFilterCount > 0 && (
              <span>
                {' '}
                · {activeFilterCount} {activeFilterCount === 1 ? 'filter' : 'filters'} active
              </span>
            )}
          </span>

          {(activeFilterCount > 0 || criteria.sortBy !== DEFAULT_LEDGER_FILTERS.sortBy) && (
            <button
              type="button"
              onClick={onReset}
              className="m3-btn-outlined px-3 py-1 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              Reset All Filters
            </button>
          )}
        </div>
      </div>

      {/* Removable Active Filter Controls */}
      {activeTokens.length > 0 && (
        <div
          aria-label="Active filters"
          data-testid="ledger-active-filters"
          className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[var(--md-outline-variant)]"
        >
          {activeTokens.map((tok) => (
            <button
              key={tok.key}
              type="button"
              onClick={() => handleClearToken(tok.key)}
              aria-label={`Remove filter ${tok.label}`}
              className="px-2.5 py-1 rounded-lg bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] text-[11px] font-semibold text-[var(--md-on-surface)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <span>{tok.label}</span>
              <X className="w-3 h-3 text-[var(--md-on-surface-variant)]" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
