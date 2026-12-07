import type { Category, Tag, Transaction, TransactionStatus, TransactionType } from './types';
import { filterTransactionsByTags, type TagFilterMode } from './tagAnalytics';

export type LedgerPeriodScope = 'active_period' | 'all_periods';
export type LedgerTypeFilter = 'both' | TransactionType;
export type LedgerStatusFilter = 'all' | TransactionStatus;
export type LedgerSortOption = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';
export type LedgerDatePreset = 'all' | 'last_7d' | 'last_30d' | 'first_half' | 'second_half' | 'this_month';

export interface LedgerFilterCriteria {
  query: string;
  periodScope: LedgerPeriodScope;
  type: LedgerTypeFilter;
  status: LedgerStatusFilter;
  categoryId: string; // 'all' or category ID
  accountId: string; // 'all' or account ID
  dateFrom: string; // YYYY-MM-DD or ''
  dateTo: string; // YYYY-MM-DD or ''
  minAmount: string; // numeric string in display units or ''
  maxAmount: string; // numeric string in display units or ''
  selectedTagIds: string[];
  tagFilterMode: TagFilterMode;
  sortBy: LedgerSortOption;
}

export const DEFAULT_LEDGER_FILTERS: LedgerFilterCriteria = {
  query: '',
  periodScope: 'active_period',
  type: 'both',
  status: 'all',
  categoryId: 'all',
  accountId: 'all',
  dateFrom: '',
  dateTo: '',
  minAmount: '',
  maxAmount: '',
  selectedTagIds: [],
  tagFilterMode: 'any',
  sortBy: 'date_desc',
};

export interface LedgerFilterValidation {
  valid: boolean;
  dateRangeError: string | null;
  amountRangeError: string | null;
}

export function parseBoundAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return NaN;
  return parsed;
}

export function validateLedgerFilters(criteria: LedgerFilterCriteria): LedgerFilterValidation {
  let dateRangeError: string | null = null;
  let amountRangeError: string | null = null;

  if (criteria.dateFrom && criteria.dateTo && criteria.dateFrom > criteria.dateTo) {
    dateRangeError = 'Start date must be on or before end date.';
  }

  const minVal = parseBoundAmount(criteria.minAmount);
  const maxVal = parseBoundAmount(criteria.maxAmount);

  if (Number.isNaN(minVal) || Number.isNaN(maxVal)) {
    amountRangeError = 'Amount bounds must be non-negative numbers.';
  } else if (minVal !== null && maxVal !== null && minVal > maxVal) {
    amountRangeError = 'Minimum amount cannot exceed maximum amount.';
  }

  return {
    valid: !dateRangeError && !amountRangeError,
    dateRangeError,
    amountRangeError,
  };
}

export interface FilterLedgerParams {
  transactions: Transaction[];
  activeBudgetId?: string;
  criteria: LedgerFilterCriteria;
  categories: Category[];
  accounts: { id: string; name: string }[];
  tags: Tag[];
  /** Optional converter to evaluate amount bounds in the user's current display currency. */
  getDisplayAmount?: (tx: Transaction) => number;
}

export function filterAndSortLedgerTransactions(params: FilterLedgerParams): Transaction[] {
  const {
    transactions,
    activeBudgetId,
    criteria,
    categories,
    accounts,
    tags,
    getDisplayAmount,
  } = params;

  const catMap = new Map(categories.map((c) => [c.id, c.name.toLowerCase()]));
  const accMap = new Map(accounts.map((a) => [a.id, a.name.toLowerCase()]));
  const tagMap = new Map(tags.map((t) => [t.id, t.name.toLowerCase()]));

  const query = criteria.query.trim().toLowerCase();
  const minVal = parseBoundAmount(criteria.minAmount);
  const maxVal = parseBoundAmount(criteria.maxAmount);
  const hasValidMin = minVal !== null && !Number.isNaN(minVal);
  const hasValidMax = maxVal !== null && !Number.isNaN(maxVal);
  const hasInvertedDates = Boolean(
    criteria.dateFrom && criteria.dateTo && criteria.dateFrom > criteria.dateTo
  );
  const hasInvertedAmounts = hasValidMin && hasValidMax && minVal! > maxVal!;

  const base = transactions.filter((tx) => {
    // 1. Period scope
    if (
      criteria.periodScope === 'active_period' &&
      activeBudgetId &&
      tx.budgetId !== activeBudgetId
    ) {
      return false;
    }

    // 2. Transaction type
    if (criteria.type !== 'both' && tx.type !== criteria.type) {
      return false;
    }

    // 3. Status
    if (criteria.status !== 'all' && tx.status !== criteria.status) {
      return false;
    }

    // 4. Category
    if (criteria.categoryId !== 'all' && tx.categoryId !== criteria.categoryId) {
      return false;
    }

    // 5. Account
    if (criteria.accountId !== 'all' && tx.accountId !== criteria.accountId) {
      return false;
    }

    // 6. Date range (inclusive YYYY-MM-DD lexical comparison)
    if (!hasInvertedDates) {
      if (criteria.dateFrom && tx.date < criteria.dateFrom) return false;
      if (criteria.dateTo && tx.date > criteria.dateTo) return false;
    }

    // 7. Amount bounds (inclusive, evaluated against display amount when provided)
    if (!hasInvertedAmounts) {
      const amt = getDisplayAmount ? getDisplayAmount(tx) : tx.amount;
      if (hasValidMin && amt + 1e-9 < minVal!) return false;
      if (hasValidMax && amt - 1e-9 > maxVal!) return false;
    }

    // 8. Full-text search across vendor, description, category, notes, account, tags, collaborator
    if (query) {
      const catName = catMap.get(tx.categoryId) ?? '';
      const accName = accMap.get(tx.accountId) ?? '';
      const tagText = (tx.tagIds ?? []).map((id) => tagMap.get(id) ?? '').join(' ');
      const haystack = [
        tx.description,
        tx.vendor ?? '',
        tx.notes ?? '',
        tx.loggedBy ?? '',
        catName,
        accName,
        tagText,
        tx.date,
      ]
        .join(' ')
        .toLowerCase();

      // Multi-term AND search so typing "whole groceries" matches both tokens
      const terms = query.split(/\s+/).filter(Boolean);
      if (!terms.every((term) => haystack.includes(term))) {
        return false;
      }
    }

    return true;
  });

  const tagFiltered = filterTransactionsByTags(
    base,
    criteria.selectedTagIds,
    criteria.tagFilterMode
  );

  return [...tagFiltered].sort((a, b) => {
    const amtA = getDisplayAmount ? getDisplayAmount(a) : a.amount;
    const amtB = getDisplayAmount ? getDisplayAmount(b) : b.amount;
    switch (criteria.sortBy) {
      case 'date_asc':
        return a.date.localeCompare(b.date) || amtB - amtA;
      case 'amount_desc':
        return amtB - amtA || b.date.localeCompare(a.date);
      case 'amount_asc':
        return amtA - amtB || b.date.localeCompare(a.date);
      case 'date_desc':
      default:
        return b.date.localeCompare(a.date) || amtB - amtA;
    }
  });
}

export function countActiveLedgerFilters(criteria: LedgerFilterCriteria): number {
  let count = 0;
  if (criteria.query.trim()) count++;
  if (criteria.periodScope !== 'active_period') count++;
  if (criteria.type !== 'both') count++;
  if (criteria.status !== 'all') count++;
  if (criteria.categoryId !== 'all') count++;
  if (criteria.accountId !== 'all') count++;
  if (criteria.dateFrom || criteria.dateTo) count++;
  if (criteria.minAmount.trim() || criteria.maxAmount.trim()) count++;
  if (criteria.selectedTagIds.length > 0) count++;
  return count;
}

export interface ActiveFilterToken {
  key:
    | 'query'
    | 'periodScope'
    | 'type'
    | 'status'
    | 'categoryId'
    | 'accountId'
    | 'dateRange'
    | 'amountRange'
    | 'tags';
  label: string;
}

export function buildActiveFilterSummary(params: {
  criteria: LedgerFilterCriteria;
  catMap: Map<string, string>;
  accMap: Map<string, string>;
  currencySymbol?: string;
}): ActiveFilterToken[] {
  const { criteria, catMap, accMap, currencySymbol = '$' } = params;
  const tokens: ActiveFilterToken[] = [];

  if (criteria.query.trim()) {
    tokens.push({ key: 'query', label: `Search: "${criteria.query.trim()}"` });
  }
  if (criteria.periodScope === 'all_periods') {
    tokens.push({ key: 'periodScope', label: 'Scope: All Periods' });
  }
  if (criteria.type !== 'both') {
    tokens.push({
      key: 'type',
      label: `Type: ${criteria.type === 'income' ? 'Income' : 'Expense'}`,
    });
  }
  if (criteria.status !== 'all') {
    tokens.push({
      key: 'status',
      label: `Status: ${criteria.status === 'actual' ? 'Actual' : 'Potential'}`,
    });
  }
  if (criteria.categoryId !== 'all') {
    tokens.push({
      key: 'categoryId',
      label: `Category: ${catMap.get(criteria.categoryId) ?? criteria.categoryId}`,
    });
  }
  if (criteria.accountId !== 'all') {
    tokens.push({
      key: 'accountId',
      label: `Account: ${accMap.get(criteria.accountId) ?? criteria.accountId}`,
    });
  }
  if (criteria.dateFrom || criteria.dateTo) {
    const range =
      criteria.dateFrom && criteria.dateTo
        ? `${criteria.dateFrom} to ${criteria.dateTo}`
        : criteria.dateFrom
        ? `From ${criteria.dateFrom}`
        : `Through ${criteria.dateTo}`;
    tokens.push({ key: 'dateRange', label: `Dates: ${range}` });
  }
  if (criteria.minAmount.trim() || criteria.maxAmount.trim()) {
    const minTxt = criteria.minAmount.trim() ? `${currencySymbol}${criteria.minAmount.trim()}` : '';
    const maxTxt = criteria.maxAmount.trim() ? `${currencySymbol}${criteria.maxAmount.trim()}` : '';
    const range =
      minTxt && maxTxt ? `${minTxt}-${maxTxt}` : minTxt ? `>= ${minTxt}` : `<= ${maxTxt}`;
    tokens.push({ key: 'amountRange', label: `Amount: ${range}` });
  }
  if (criteria.selectedTagIds.length > 0) {
    tokens.push({
      key: 'tags',
      label:
        criteria.selectedTagIds.includes('__untagged__')
          ? 'Tags: Untagged'
          : `Tags: ${criteria.selectedTagIds.length} selected`,
    });
  }

  return tokens;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function shiftDays(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function computeLedgerDatePreset(
  preset: LedgerDatePreset,
  activeYear: number,
  activeMonth: number,
  referenceDate = '2026-11-23'
): { dateFrom: string; dateTo: string } {
  const ym = `${activeYear}-${pad2(activeMonth)}`;
  const lastDay = new Date(Date.UTC(activeYear, activeMonth, 0)).getUTCDate();

  switch (preset) {
    case 'all':
      return { dateFrom: '', dateTo: '' };
    case 'first_half':
      return { dateFrom: `${ym}-01`, dateTo: `${ym}-15` };
    case 'second_half':
      return { dateFrom: `${ym}-16`, dateTo: `${ym}-${pad2(lastDay)}` };
    case 'this_month':
      return { dateFrom: `${ym}-01`, dateTo: `${ym}-${pad2(lastDay)}` };
    case 'last_7d':
      return { dateFrom: shiftDays(referenceDate, -6), dateTo: referenceDate };
    case 'last_30d':
      return { dateFrom: shiftDays(referenceDate, -29), dateTo: referenceDate };
  }
}
