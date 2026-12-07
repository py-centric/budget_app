import type { BudgetDatabase, BudgetMilestone, Transaction } from './types';
import { convertCurrency, expandRecurringRules } from './financeEngine';

// ---------------------------------------------------------------------------
// Bank Statement Import & Matching Engine
// ---------------------------------------------------------------------------

export interface BankStatementLine {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // positive = credit/deposit, negative = debit/withdrawal
  reference?: string;
}

export interface ParsedStatementResult {
  lines: BankStatementLine[];
  errors: string[];
  format: 'csv' | 'ofx' | 'unknown';
}

function parseCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function normalizeDate(raw: string): string | null {
  const cleaned = raw.trim().replace(/^["']|["']$/g, '');
  if (/^\d{4}-\d{2}-\d{2}/.test(cleaned)) {
    return cleaned.slice(0, 10);
  }
  // OFX format: YYYYMMDD...
  if (/^\d{8}/.test(cleaned)) {
    return `${cleaned.slice(0, 4)}-${cleaned.slice(4, 6)}-${cleaned.slice(6, 8)}`;
  }
  // MM/DD/YYYY or M/D/YYYY
  const slashMatch = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const [, m, d, y] = slashMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return null;
}

function parseAmount(raw: string | undefined): number | null {
  if (!raw) return null;
  let cleaned = raw.trim().replace(/^["']|["']$/g, '');
  if (!cleaned) return null;
  const isParenNegative = cleaned.startsWith('(') && cleaned.endsWith(')');
  if (isParenNegative) {
    cleaned = cleaned.slice(1, -1);
  }
  cleaned = cleaned.replace(/[$,€£¥\s]/g, '');
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  const signed = isParenNegative ? -Math.abs(n) : n;
  return Math.round(signed * 100) / 100;
}

export function parseBankStatementFile(
  rawText: string,
  fileName = 'statement.csv'
): ParsedStatementResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { lines: [], errors: ['The uploaded statement file is empty.'], format: 'unknown' };
  }

  // OFX / QFX detection
  if (/<STMTTRN>/i.test(trimmed) || /\.ofx$|\.qfx$/i.test(fileName)) {
    const blocks = trimmed.split(/<STMTTRN>/i).slice(1);
    const lines: BankStatementLine[] = [];
    blocks.forEach((block, idx) => {
      const dateMatch = block.match(/<DTPOSTED>([^<\r\n]+)/i);
      const amtMatch = block.match(/<TRNAMT>([^<\r\n]+)/i);
      const nameMatch = block.match(/<NAME>([^<\r\n]+)/i);
      const memoMatch = block.match(/<MEMO>([^<\r\n]+)/i);
      const fitIdMatch = block.match(/<FITID>([^<\r\n]+)/i);

      const date = dateMatch ? normalizeDate(dateMatch[1]) : null;
      const amount = parseAmount(amtMatch?.[1]);
      const description = (nameMatch?.[1] || memoMatch?.[1] || 'Bank Statement Entry').trim();

      if (date && amount !== null && amount !== 0) {
        lines.push({
          id: `stmt_${idx + 1}_${date}`,
          date,
          description,
          amount,
          reference: fitIdMatch?.[1]?.trim(),
        });
      }
    });

    if (lines.length === 0) {
      return {
        lines: [],
        errors: ['No valid <STMTTRN> transactions found in OFX/QFX file.'],
        format: 'ofx',
      };
    }
    return { lines, errors: [], format: 'ofx' };
  }

  // CSV parsing
  const rawLines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (rawLines.length < 2) {
    return {
      lines: [],
      errors: ['Statement CSV must include a header row and at least one transaction row.'],
      format: 'csv',
    };
  }

  const headers = parseCsvRow(rawLines[0]).map((h) => h.toLowerCase());
  const dateIdx = headers.findIndex((h) => h.includes('date') || h.includes('posted'));
  const descIdx = headers.findIndex(
    (h) =>
      h.includes('description') ||
      h.includes('memo') ||
      h.includes('payee') ||
      h.includes('narration') ||
      h.includes('merchant')
  );
  const amountIdx = headers.findIndex((h) => h === 'amount' || h.includes('amount'));
  const debitIdx = headers.findIndex((h) => h.includes('debit') || h.includes('withdrawal'));
  const creditIdx = headers.findIndex((h) => h.includes('credit') || h.includes('deposit'));
  const refIdx = headers.findIndex((h) => h.includes('ref') || h.includes('check') || h.includes('id'));

  if (dateIdx === -1 || (amountIdx === -1 && debitIdx === -1 && creditIdx === -1)) {
    return {
      lines: [],
      errors: [
        'CSV header must contain a Date column and either an Amount column or Debit/Credit columns.',
      ],
      format: 'csv',
    };
  }

  const lines: BankStatementLine[] = [];
  const errors: string[] = [];

  for (let i = 1; i < rawLines.length; i++) {
    const cols = parseCsvRow(rawLines[i]);
    const date = normalizeDate(cols[dateIdx] ?? '');
    let amount: number | null = null;

    if (amountIdx !== -1 && cols[amountIdx]) {
      amount = parseAmount(cols[amountIdx]);
    } else {
      const credit = creditIdx !== -1 ? parseAmount(cols[creditIdx]) : null;
      const debit = debitIdx !== -1 ? parseAmount(cols[debitIdx]) : null;
      if (credit !== null && credit !== 0) amount = Math.abs(credit);
      else if (debit !== null && debit !== 0) amount = -Math.abs(debit);
    }

    const description =
      (descIdx !== -1 ? cols[descIdx] : '')?.trim() || `Statement Line ${i}`;

    if (!date || amount === null || amount === 0) {
      errors.push(`Row ${i + 1} skipped (invalid date or amount).`);
      continue;
    }

    lines.push({
      id: `stmt_${i}_${date}`,
      date,
      description,
      amount,
      reference: refIdx !== -1 ? cols[refIdx]?.trim() || undefined : undefined,
    });
  }

  return { lines, errors, format: 'csv' };
}

function daysBetween(dateA: string, dateB: string): number {
  const a = new Date(`${dateA}T00:00:00Z`).getTime();
  const b = new Date(`${dateB}T00:00:00Z`).getTime();
  return Math.abs(Math.round((a - b) / 86_400_000));
}

function tokenOverlapScore(a: string, b: string): number {
  const tokA = new Set(
    a
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
  const tokB = new Set(
    b
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
  if (tokA.size === 0 || tokB.size === 0) return 0;
  let hits = 0;
  for (const w of tokA) {
    if (tokB.has(w)) hits++;
  }
  return hits / Math.max(tokA.size, tokB.size);
}

/**
 * Greedily suggests best ledger transaction matches for each imported bank statement line
 * based on exact signed amount, date proximity (<= 7 days), and description similarity.
 */
export function suggestStatementMatches(
  lines: BankStatementLine[],
  ledgerTransactions: Transaction[]
): Record<string, string | null> {
  const usedTxIds = new Set<string>();
  const matches: Record<string, string | null> = {};

  for (const line of lines) {
    let bestTxId: string | null = null;
    let bestScore = -1;

    for (const tx of ledgerTransactions) {
      if (usedTxIds.has(tx.id)) continue;
      if (tx.status !== 'actual') continue;

      const signedTxAmount = tx.type === 'income' ? tx.amount : -tx.amount;
      if (Math.abs(signedTxAmount - line.amount) > 0.01) continue;

      const dayDiff = daysBetween(line.date, tx.date);
      if (dayDiff > 7) continue;

      const dateScore = (7 - dayDiff) * 10;
      const descScore = tokenOverlapScore(line.description, tx.description) * 50;
      const pendingBonus = tx.reconciled ? 0 : 15;
      const score = dateScore + descScore + pendingBonus;

      if (score > bestScore) {
        bestScore = score;
        bestTxId = tx.id;
      }
    }

    matches[line.id] = bestTxId;
    if (bestTxId) {
      usedTxIds.add(bestTxId);
    }
  }

  return matches;
}

export function buildSampleBankStatementCsv(accountTransactions: Transaction[]): string {
  const actuals = accountTransactions
    .filter((t) => t.status === 'actual')
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  const rows: string[] = ['Date,Description,Amount,Reference'];
  actuals.forEach((tx, idx) => {
    const signed = tx.type === 'income' ? tx.amount : -tx.amount;
    const escaped = `"${tx.description.replace(/"/g, '""')}"`;
    rows.push(`${tx.date},${escaped},${signed.toFixed(2)},BNK-${202601 + idx}`);
  });
  // Include one unmatched bank service charge so users can test creating + clearing an unrecorded item
  rows.push('2026-11-19,"Monthly Wire & Statement Fee",-14.50,BNK-FEE-11');
  return rows.join('\n');
}

// ---------------------------------------------------------------------------
// Chronological Due-Date Calendar Builder
// ---------------------------------------------------------------------------

export interface CalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  amount: number;
  type: 'income' | 'expense';
  source: 'one_time' | 'recurring';
  status: 'actual' | 'potential' | 'scheduled' | 'due' | 'paid';
  categoryName: string;
  accountName: string;
  reconciled?: boolean;
}

export interface CalendarDayCell {
  date: string; // YYYY-MM-DD
  dayOfMonth: number;
  inMonth: boolean;
  events: CalendarEvent[];
  milestones: BudgetMilestone[];
  incomeTotal: number;
  expenseTotal: number;
  netDelta: number;
}

export interface MonthlyCalendarData {
  year: number;
  month: number; // 1-12
  monthLabel: string;
  days: CalendarDayCell[];
  chronologicalEvents: CalendarEvent[];
  monthMilestones: BudgetMilestone[];
  monthIncome: number;
  monthExpense: number;
  monthNet: number;
  recurringCount: number;
  oneTimeCount: number;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function buildMonthlyCalendar(
  db: BudgetDatabase,
  year: number,
  month: number,
  filters?: {
    type?: 'all' | 'income' | 'expense';
    source?: 'all' | 'one_time' | 'recurring';
    targetCurrency?: string;
    fxRatesToUsd?: Record<string, number>;
  }
): MonthlyCalendarData {
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const lastDay = new Date(Date.UTC(year, month, 0));
  const startDate = firstDay.toISOString().slice(0, 10);
  const endDate = lastDay.toISOString().slice(0, 10);

  const catMap = new Map(db.categories.map((c) => [c.id, c.name]));
  const accMap = new Map(db.accounts.map((a) => [a.id, a]));
  const budgetMap = new Map(db.budgets.map((b) => [b.id, b]));
  const outCurrency = filters?.targetCurrency;
  const convertAmt = (amt: number, srcCurrency: string) =>
    outCurrency ? convertCurrency(amt, srcCurrency, outCurrency, filters?.fxRatesToUsd) : amt;

  const allEvents: CalendarEvent[] = [];
  const materializedKeys = new Set<string>();

  // 1. Ledger transactions falling in this month
  for (const tx of db.transactions) {
    if (!tx.date.startsWith(monthPrefix)) continue;
    const isRecurring = Boolean(tx.recurringRuleId) || tx.tagIds.includes('tag_recurring');
    if (tx.recurringRuleId) {
      materializedKeys.add(`${tx.recurringRuleId}:${tx.date}`);
    }
    const txAcc = accMap.get(tx.accountId);
    const txBudget = budgetMap.get(tx.budgetId);
    const srcCur = txBudget?.currency ?? txAcc?.currency ?? 'USD';
    allEvents.push({
      id: `cal_tx_${tx.id}`,
      date: tx.date,
      title: tx.description,
      amount: convertAmt(tx.amount, srcCur),
      type: tx.type,
      source: isRecurring ? 'recurring' : 'one_time',
      status: tx.status,
      categoryName: catMap.get(tx.categoryId) ?? 'General',
      accountName: txAcc?.name ?? 'Primary',
      reconciled: tx.reconciled,
    });
  }

  // 2. Expanded recurring rules + overrides for this month (deduplicated against materialized txs)
  const ruleMap = new Map(db.recurringRules.map((r) => [r.id, r]));
  const recurringOccurrences = expandRecurringRules(
    db.recurringRules,
    db.recurringOverrides,
    startDate,
    endDate
  );

  for (const occ of recurringOccurrences) {
    const key = `${occ.ruleId}:${occ.date}`;
    if (materializedKeys.has(key)) continue;
    const sourceRule = ruleMap.get(occ.ruleId);
    const ruleCatName = (sourceRule && catMap.get(sourceRule.categoryId)) ?? 'Recurring';
    const ruleAcc = sourceRule ? accMap.get(sourceRule.accountId) : undefined;
    const convertedOccAmt = convertAmt(occ.amount, ruleAcc?.currency ?? 'USD');

    // Also skip if a ledger entry already exists on the same date & type with matching amount OR same category
    const duplicateInLedger = allEvents.some(
      (ev) =>
        ev.date === occ.date &&
        ev.type === occ.type &&
        (Math.abs(ev.amount - convertedOccAmt) < 0.01 || ev.categoryName === ruleCatName)
    );
    if (duplicateInLedger) continue;

    allEvents.push({
      id: `cal_rec_${occ.ruleId}_${occ.date}`,
      date: occ.date,
      title: occ.description,
      amount: convertedOccAmt,
      type: occ.type,
      source: 'recurring',
      status: 'scheduled',
      categoryName: ruleCatName,
      accountName: ruleAcc?.name ?? 'Primary',
    });
  }

  // 3. Bill reminders falling in this month
  for (const rem of db.billReminders) {
    if (!rem.dueDate.startsWith(monthPrefix)) continue;
    const remCatName = catMap.get(rem.categoryId) ?? 'Bill Reminder';
    const remAcc = accMap.get(rem.accountId);
    const convertedRemAmt = convertAmt(rem.amount, remAcc?.currency ?? 'USD');
    // Avoid duplicating if same amount & category already exists within 3 days (e.g. rent reminder vs recurring rent rule)
    const alreadyPresent = allEvents.some(
      (ev) =>
        Math.abs(ev.amount - convertedRemAmt) < 0.01 &&
        (ev.date === rem.dueDate ||
          (ev.categoryName === remCatName && daysBetween(ev.date, rem.dueDate) <= 3))
    );
    if (alreadyPresent) continue;

    allEvents.push({
      id: `cal_rem_${rem.id}`,
      date: rem.dueDate,
      title: rem.title,
      amount: convertedRemAmt,
      type: 'expense',
      source: rem.recurringMonthly ? 'recurring' : 'one_time',
      status: rem.paid ? 'paid' : 'due',
      categoryName: remCatName,
      accountName: remAcc?.name ?? 'Scheduled Bill',
    });
  }

  // Apply optional filters
  const typeFilter = filters?.type ?? 'all';
  const sourceFilter = filters?.source ?? 'all';
  const filtered = allEvents
    .filter((ev) => {
      if (typeFilter !== 'all' && ev.type !== typeFilter) return false;
      if (sourceFilter !== 'all' && ev.source !== sourceFilter) return false;
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));

  // Build calendar grid (Sun -> Sat)
  const startWeekday = firstDay.getUTCDay(); // 0 = Sun
  const totalDaysInMonth = lastDay.getUTCDate();
  const totalCells = Math.ceil((startWeekday + totalDaysInMonth) / 7) * 7;

  const eventsByDate = new Map<string, CalendarEvent[]>();
  for (const ev of filtered) {
    const list = eventsByDate.get(ev.date) ?? [];
    list.push(ev);
    eventsByDate.set(ev.date, list);
  }

  const monthMilestones = (db.milestones ?? [])
    .filter((m) => m.targetDate.startsWith(monthPrefix))
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate));
  const milestonesByDate = new Map<string, BudgetMilestone[]>();
  for (const ms of monthMilestones) {
    const list = milestonesByDate.get(ms.targetDate) ?? [];
    list.push(ms);
    milestonesByDate.set(ms.targetDate, list);
  }

  const days: CalendarDayCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(Date.UTC(year, month - 1, 1 - startWeekday + i));
    const iso = dt.toISOString().slice(0, 10);
    const inMonth = dt.getUTCMonth() === month - 1 && dt.getUTCFullYear() === year;
    const evs = inMonth ? eventsByDate.get(iso) ?? [] : [];
    const dayMilestones = inMonth ? milestonesByDate.get(iso) ?? [] : [];
    const incomeTotal =
      Math.round(evs.filter((e) => e.type === 'income').reduce((s, e) => s + e.amount, 0) * 100) /
      100;
    const expenseTotal =
      Math.round(evs.filter((e) => e.type === 'expense').reduce((s, e) => s + e.amount, 0) * 100) /
      100;
    days.push({
      date: iso,
      dayOfMonth: dt.getUTCDate(),
      inMonth,
      events: evs,
      milestones: dayMilestones,
      incomeTotal,
      expenseTotal,
      netDelta: Math.round((incomeTotal - expenseTotal) * 100) / 100,
    });
  }

  const monthIncome =
    Math.round(filtered.filter((e) => e.type === 'income').reduce((s, e) => s + e.amount, 0) * 100) /
    100;
  const monthExpense =
    Math.round(
      filtered.filter((e) => e.type === 'expense').reduce((s, e) => s + e.amount, 0) * 100
    ) / 100;

  return {
    year,
    month,
    monthLabel: `${MONTH_NAMES[month - 1]} ${year}`,
    days,
    chronologicalEvents: filtered,
    monthMilestones,
    monthIncome,
    monthExpense,
    monthNet: Math.round((monthIncome - monthExpense) * 100) / 100,
    recurringCount: filtered.filter((e) => e.source === 'recurring').length,
    oneTimeCount: filtered.filter((e) => e.source === 'one_time').length,
  };
}
