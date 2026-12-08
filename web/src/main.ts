import './styles.css';
import { initSplashDismissal } from './splash.ts';
import {
  CATEGORIES,
  createTransaction,
  filterTransactions,
  monthKey,
  monthLabel,
  shiftMonth,
  sortTransactions,
  summarizeMonth,
  validateTransaction,
  type BudgetLimit,
  type Category,
  type Transaction,
  type TransactionType,
} from './domain/ledger.ts';
import {
  addStokvelMember,
  buildMemberContributionLedger,
  buildPayoutSchedule,
  moveMemberRotation,
  recordStokvelPayout,
  summarizeStokvel,
  upsertContribution,
} from './domain/stokvel.ts';
import {
  calculatePrepaidPurchase,
  createPrepaidTopUp,
  formatKwhTenths,
  summarizeUtilitiesMonth,
  type LoadSheddingStage,
} from './domain/utilities.ts';
import {
  exportTransactionsToCsv,
  importTransactionsFromCsv,
  parseVaultFromJson,
  serializeVaultToJson,
  type VaultState,
} from './domain/vault-io.ts';
import { formatZarCents, tryParseZarCents } from './domain/money.ts';
import { createSeedLedger } from './domain/seed.ts';
import { LocalVaultAdvisor, type VaultInsight } from './ports/ai-port.ts';

const STORAGE_KEY = 'pycentric-budget-stokvel-v1';
const THEME_KEY = 'pycentric-budget-theme';
const advisor = new LocalVaultAdvisor();
const root = document.querySelector<HTMLDivElement>('#app')!;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function loadState(): VaultState {
  const seed = createSeedLedger();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const restored = parseVaultFromJson(raw, seed.utilities);
      if (restored.ok) return restored.state;
    }
  } catch {
    /* seed fallback */
  }
  return seed;
}

let state: VaultState = loadState();
let selectedMonth = monthKey();
let ledgerFilter: { query: string; type: 'all' | TransactionType; category: 'all' | Category } = {
  query: '',
  type: 'all',
  category: 'all',
};

function saveState(): void {
  try {
    localStorage.setItem(STORAGE_KEY, serializeVaultToJson(state));
  } catch {
    /* storage may be full */
  }
}

const EXPENSE_CATEGORIES = CATEGORIES.filter((category) => category !== 'Income');

root.innerHTML = `
  <a class="skip-link" href="#main">Skip to vault</a>
  <div class="shell">
    <header class="site-header">
      <a class="brand" href="#main" aria-label="PyCentric Budget home">
        <span class="brand-mark" aria-hidden="true">PC</span>
        <span>
          <span class="brand-name">PyCentric Budget</span>
          <span class="brand-sub">Budget and stokvel ledger</span>
        </span>
      </a>
      <div class="header-tools">
        <div class="theme-switcher" role="group" aria-label="Colour theme">
          <button type="button" data-theme-choice="light">Light</button>
          <button type="button" data-theme-choice="dark">Dark</button>
          <button type="button" data-theme-choice="contrast">Contrast</button>
        </div>
        <button type="button" class="button" data-open-backup>Backup / Restore</button>
        <button type="button" class="button primary" data-add-tx>Add transaction</button>
      </div>
    </header>

    <main id="main">
      <section class="intro">
        <div>
          <h1>Your money, held <em>quietly</em>.</h1>
          <p>A private ledger for the household and the circle. Integer cents, category limits, prepaid power blocks and a rotating stokvel book that never leaves this browser.</p>
        </div>
        <div class="month-nav" aria-label="Month navigation">
          <button type="button" class="button small" data-month="-1" aria-label="Previous month">&lt;</button>
          <span class="month-label" id="month-label">${monthLabel(selectedMonth)}</span>
          <button type="button" class="button small" data-month="1" aria-label="Next month">&gt;</button>
        </div>
      </section>

      <nav class="tab-row" role="tablist" aria-label="Vault sections">
        <button type="button" role="tab" class="tab-button" id="tab-overview" aria-controls="panel-overview" aria-selected="true" tabindex="0">Overview</button>
        <button type="button" role="tab" class="tab-button" id="tab-ledger" aria-controls="panel-ledger" aria-selected="false" tabindex="-1">Ledger</button>
        <button type="button" role="tab" class="tab-button" id="tab-stokvel" aria-controls="panel-stokvel" aria-selected="false" tabindex="-1">Stokvel circle</button>
        <button type="button" role="tab" class="tab-button" id="tab-utilities" aria-controls="panel-utilities" aria-selected="false" tabindex="-1">Prepaid &amp; power</button>
      </nav>

      <section id="panel-overview" role="tabpanel" aria-labelledby="tab-overview">
        <div id="overview-root"></div>
      </section>

      <section id="panel-ledger" role="tabpanel" aria-labelledby="tab-ledger" hidden>
        <div class="card">
          <div class="card-head">
            <div>
              <h2>Ledger</h2>
              <p>Every rand in and out, kept in minor units</p>
            </div>
            <div class="header-tools">
              <button type="button" class="button" data-open-backup>Vault JSON / CSV</button>
              <button type="button" class="button" data-export-csv>Export CSV</button>
              <button type="button" class="button primary" data-add-tx>Add transaction</button>
            </div>
          </div>
          <div class="filter-bar">
            <input type="search" id="ledger-search" placeholder="Search description, category or account" aria-label="Search transactions" />
            <select id="ledger-type" aria-label="Transaction type">
              <option value="all">All types</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>
            <select id="ledger-category" aria-label="Category">
              <option value="all">All categories</option>
              ${CATEGORIES.map((category) => `<option value="${category}">${category}</option>`).join('')}
            </select>
          </div>
          <div id="ledger-root"></div>
        </div>
      </section>

      <section id="panel-stokvel" role="tabpanel" aria-labelledby="tab-stokvel" hidden>
        <div id="stokvel-root"></div>
      </section>

      <section id="panel-utilities" role="tabpanel" aria-labelledby="tab-utilities" hidden>
        <div id="utilities-root"></div>
      </section>
    </main>

    <footer class="site-footer">
      <p><span class="footer-mark">Built by PyCentric</span> | AGPL-3.0-only | Budget and Stokvel Ledger</p>
      <p>Strict offline vault (connect-src none). Keep a local JSON/CSV backup and reconcile against your bank before making decisions.</p>
    </footer>
  </div>

  <dialog id="tx-dialog" aria-labelledby="tx-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="tx-title">Add transaction</h2>
          <p class="field-hint">Amounts are stored as integer cents.</p>
        </div>
        <button type="button" class="icon-button" data-close-dialog aria-label="Close">X</button>
      </div>
      <form id="tx-form">
        <div class="input-row">
          <div class="field">
            <label for="tx-type">Type</label>
            <select id="tx-type" name="type">
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </div>
          <div class="field">
            <label for="tx-date">Date</label>
            <input id="tx-date" name="date" type="date" required />
          </div>
        </div>
        <div class="field">
          <label for="tx-description">Description</label>
          <input id="tx-description" name="description" required maxlength="120" placeholder="e.g. Groceries - market" />
        </div>
        <div class="input-row">
          <div class="field">
            <label for="tx-amount">Amount</label>
            <input id="tx-amount" name="amount" inputmode="decimal" required placeholder="R 0.00" />
          </div>
          <div class="field">
            <label for="tx-category">Category</label>
            <select id="tx-category" name="category">
              ${CATEGORIES.map((category) => `<option value="${category}">${category}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="field">
          <label for="tx-account">Account</label>
          <input id="tx-account" name="account" maxlength="60" value="Cheque account" />
        </div>
        <div class="form-error" id="tx-errors" role="alert"></div>
        <div class="dialog-actions">
          <button type="button" class="button" data-close-dialog>Cancel</button>
          <button type="submit" class="button primary">Save transaction</button>
        </div>
      </form>
    </div>
  </dialog>

  <dialog id="limits-dialog" aria-labelledby="limits-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="limits-title">Monthly limits</h2>
          <p class="field-hint">A limit of zero hides the category from the overview.</p>
        </div>
        <button type="button" class="icon-button" data-close-dialog aria-label="Close">X</button>
      </div>
      <form id="limits-form">
        <div class="limit-grid" id="limits-fields"></div>
        <div class="dialog-actions">
          <button type="button" class="button" data-close-dialog>Cancel</button>
          <button type="submit" class="button primary">Save limits</button>
        </div>
      </form>
    </div>
  </dialog>

  <dialog id="member-dialog" aria-labelledby="member-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="member-title">Add circle member</h2>
          <p class="field-hint">New members join at the end of the payout rotation.</p>
        </div>
        <button type="button" class="icon-button" data-close-dialog aria-label="Close">X</button>
      </div>
      <form id="member-form">
        <div class="field">
          <label for="member-name">Full name</label>
          <input id="member-name" name="name" required maxlength="80" placeholder="e.g. Thandi Mokoena" />
        </div>
        <div class="field">
          <label for="member-phone">Phone</label>
          <input id="member-phone" name="phone" maxlength="30" placeholder="Optional" />
        </div>
        <div class="dialog-actions">
          <button type="button" class="button" data-close-dialog>Cancel</button>
          <button type="submit" class="button primary">Add member</button>
        </div>
      </form>
    </div>
  </dialog>

  <dialog id="contribution-dialog" aria-labelledby="contribution-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="contribution-title">Record contribution</h2>
          <p class="field-hint">Recording the same member and month updates that entry.</p>
        </div>
        <button type="button" class="icon-button" data-close-dialog aria-label="Close">X</button>
      </div>
      <form id="contribution-form">
        <div class="field">
          <label for="contrib-member">Member</label>
          <select id="contrib-member" name="memberId" required></select>
        </div>
        <div class="input-row">
          <div class="field">
            <label for="contrib-month">Month</label>
            <input id="contrib-month" name="month" type="month" required />
          </div>
          <div class="field">
            <label for="contrib-amount">Amount</label>
            <input id="contrib-amount" name="amount" inputmode="decimal" required />
          </div>
        </div>
        <div class="dialog-actions">
          <button type="button" class="button" data-close-dialog>Cancel</button>
          <button type="submit" class="button primary">Save contribution</button>
        </div>
      </form>
    </div>
  </dialog>

  <dialog id="payout-dialog" aria-labelledby="payout-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="payout-title">Record payout disbursement</h2>
          <p class="field-hint">Logs a rotational payout in integer ZAR cents for this cycle.</p>
        </div>
        <button type="button" class="icon-button" data-close-dialog aria-label="Close">X</button>
      </div>
      <form id="payout-form">
        <div class="field">
          <label for="payout-member">Recipient</label>
          <select id="payout-member" name="memberId" required></select>
        </div>
        <div class="input-row">
          <div class="field">
            <label for="payout-month">Cycle month</label>
            <input id="payout-month" name="month" type="month" required />
          </div>
          <div class="field">
            <label for="payout-amount">Payout amount</label>
            <input id="payout-amount" name="amount" inputmode="decimal" required />
          </div>
        </div>
        <div class="field">
          <label for="payout-ref">Reference / note</label>
          <input id="payout-ref" name="reference" maxlength="80" placeholder="e.g. EFT Ref 2026-12" />
        </div>
        <div class="dialog-actions">
          <button type="button" class="button" data-close-dialog>Cancel</button>
          <button type="submit" class="button primary">Record payout</button>
        </div>
      </form>
    </div>
  </dialog>

  <dialog id="topup-dialog" aria-labelledby="topup-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="topup-title">Log prepaid electricity top-up</h2>
          <p class="field-hint">Units (kWh) are computed automatically from your SA IBT tariff block.</p>
        </div>
        <button type="button" class="icon-button" data-close-dialog aria-label="Close">X</button>
      </div>
      <form id="topup-form">
        <div class="input-row">
          <div class="field">
            <label for="topup-date">Date</label>
            <input id="topup-date" name="date" type="date" required />
          </div>
          <div class="field">
            <label for="topup-amount">Amount (ZAR)</label>
            <input id="topup-amount" name="amount" inputmode="decimal" required placeholder="R 500.00" />
          </div>
        </div>
        <div class="field">
          <label for="topup-token">Token last 4 digits (optional)</label>
          <input id="topup-token" name="tokenLast4" maxlength="4" inputmode="numeric" placeholder="e.g. 4821" />
        </div>
        <div class="field">
          <label><input type="checkbox" id="topup-also-ledger" name="alsoLedger" checked /> Also add as Utilities expense in main ledger</label>
        </div>
        <p class="field-hint" id="topup-preview"></p>
        <div class="dialog-actions">
          <button type="button" class="button" data-close-dialog>Cancel</button>
          <button type="submit" class="button primary">Save top-up</button>
        </div>
      </form>
    </div>
  </dialog>

  <dialog id="backup-dialog" aria-labelledby="backup-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="backup-title">Offline vault backup &amp; restore</h2>
          <p class="field-hint">100% local in this browser. BigInt-safe JSON and CSV with zero network calls.</p>
        </div>
        <button type="button" class="icon-button" data-close-dialog aria-label="Close">X</button>
      </div>
      <div class="stack">
        <div class="header-tools">
          <button type="button" class="button primary" data-export-json>Download JSON vault</button>
          <button type="button" class="button" data-export-csv>Download CSV ledger</button>
        </div>
        <div class="field">
          <label for="backup-file">Load local backup file (.json or .csv)</label>
          <input id="backup-file" type="file" accept=".json,.csv,application/json,text/csv" />
        </div>
        <div class="field">
          <label for="backup-text">Or paste JSON vault / CSV ledger text</label>
          <textarea id="backup-text" rows="6" placeholder="Paste PyCentric JSON vault backup or CSV rows here..."></textarea>
        </div>
        <div class="form-error" id="backup-status" role="status" aria-live="polite"></div>
        <div class="dialog-actions">
          <button type="button" class="button" data-restore-csv>Import CSV into ledger</button>
          <button type="button" class="button primary" data-restore-json>Restore full JSON vault</button>
        </div>
      </div>
    </div>
  </dialog>
`;

const $ = <T extends HTMLElement>(selector: string): T => {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
};

/* Theme */

const themeButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-theme-choice]'));

function initialTheme(): 'light' | 'dark' | 'contrast' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'contrast') return saved;
  } catch {
    /* ignore */
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(theme: 'light' | 'dark' | 'contrast'): void {
  document.documentElement.dataset.theme = theme;
  for (const button of themeButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme));
  }
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* ignore */
  }
}

for (const button of themeButtons) {
  button.addEventListener('click', () => applyTheme(button.dataset.themeChoice as 'light' | 'dark' | 'contrast'));
}
applyTheme(initialTheme());

/* Tabs */

const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"]'));

function selectTab(tab: HTMLButtonElement): void {
  for (const candidate of tabs) {
    const selected = candidate === tab;
    candidate.setAttribute('aria-selected', String(selected));
    candidate.tabIndex = selected ? 0 : -1;
    const panel = root.querySelector<HTMLElement>(`#${candidate.getAttribute('aria-controls')}`);
    if (panel) panel.hidden = !selected;
  }
}

for (const tab of tabs) {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next = tabs[(tabs.indexOf(tab) + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]!;
    selectTab(next);
    next.focus();
  });
}

/* Dialogs */

const dialogs = Array.from(root.querySelectorAll<HTMLDialogElement>('dialog'));

for (const button of root.querySelectorAll<HTMLButtonElement>('[data-close-dialog]')) {
  button.addEventListener('click', () => button.closest('dialog')?.close());
}
for (const dialog of dialogs) {
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
}

const txDialog = $<HTMLDialogElement>('#tx-dialog');
const limitsDialog = $<HTMLDialogElement>('#limits-dialog');
const memberDialog = $<HTMLDialogElement>('#member-dialog');
const contributionDialog = $<HTMLDialogElement>('#contribution-dialog');
const payoutDialog = $<HTMLDialogElement>('#payout-dialog');
const topupDialog = $<HTMLDialogElement>('#topup-dialog');
const backupDialog = $<HTMLDialogElement>('#backup-dialog');

function openTxDialog(): void {
  const dateInput = $<HTMLInputElement>('#tx-date');
  if (!dateInput.value) dateInput.value = new Date().toISOString().slice(0, 10);
  $<HTMLInputElement>('#tx-amount').value = '';
  $<HTMLDivElement>('#tx-errors').textContent = '';
  txDialog.showModal();
}

for (const button of root.querySelectorAll<HTMLButtonElement>('[data-add-tx]')) {
  button.addEventListener('click', openTxDialog);
}

/* Helpers */

function insightFor(): { insight: VaultInsight; summary: ReturnType<typeof summarizeMonth> } {
  const summary = summarizeMonth(state.transactions, selectedMonth, state.limits);
  const stokvel = summarizeStokvel(state.stokvel, selectedMonth);
  const insight = advisor.advise({
    incomeCents: summary.incomeCents,
    expenseCents: summary.expenseCents,
    netCents: summary.netCents,
    savingsRateBasisPoints: summary.savingsRateBasisPoints,
    overBudgetCategories: summary.budgetRows.filter((row) => row.over).map((row) => row.category),
    nearLimitCategories: summary.budgetRows
      .filter((row) => !row.over && row.usedBasisPoints >= 8_500)
      .map((row) => row.category),
    nextStokvelRecipient: stokvel.nextRecipient?.name ?? null,
    stokvelPotCents: stokvel.potCents,
  });
  return { insight, summary };
}

function categoryRows(summary: ReturnType<typeof summarizeMonth>): string {
  const rows = summary.budgetRows.filter((row) => row.limitCents > 0n || row.spentCents > 0n);
  if (rows.length === 0) return '<p class="field-hint">No category activity for this month.</p>';
  return `<div class="budget-list">${rows
    .map((row) => {
      const pct = Math.min(100, row.usedBasisPoints / 100);
      return `<div class="budget-row ${row.over ? 'over' : ''}">
        <span>${row.category}</span>
        <span class="money">${formatZarCents(row.spentCents, { showCents: false })} / ${formatZarCents(row.limitCents, { showCents: false })}</span>
        <div class="track" role="img" aria-label="${row.category}: ${formatZarCents(row.spentCents)} of ${formatZarCents(row.limitCents)}"><div class="fill" style="inline-size:${pct}%"></div></div>
      </div>`;
    })
    .join('')}</div>`;
}

/* Overview */

function renderOverview(): void {
  const { insight, summary } = insightFor();
  const monthTx = sortTransactions(state.transactions.filter((transaction) => transaction.date.startsWith(selectedMonth)));
  const topCategories = summary.byCategory.slice(0, 7);
  const maxSpent = topCategories[0]?.spentCents ?? 1n;
  const recent = monthTx.slice(0, 6);
  const savingsRate = (summary.savingsRateBasisPoints / 100).toFixed(1);

  $('#month-label').textContent = monthLabel(selectedMonth);
  $('#overview-root').innerHTML = `
    <div class="stat-grid">
      <div class="stat"><div class="label">Income</div><div class="value pos">${formatZarCents(summary.incomeCents)}</div></div>
      <div class="stat"><div class="label">Expenses</div><div class="value">${formatZarCents(summary.expenseCents)}</div></div>
      <div class="stat"><div class="label">Net retained</div><div class="value ${summary.netCents < 0n ? 'neg' : 'pos'}">${formatZarCents(summary.netCents)}</div></div>
      <div class="stat"><div class="label">Savings rate</div><div class="value">${savingsRate}%</div></div>
    </div>
    <div class="dashboard-grid">
      <div class="stack">
        <section class="vault-hero" aria-label="Monthly vault position">
          <span class="vault-sheen" aria-hidden="true"></span>
          <div class="vault-label">Available after recorded outflows | ${monthLabel(selectedMonth)}</div>
          <div class="vault-amount">${formatZarCents(summary.netCents)}</div>
          <div class="vault-meta">
            <span>Income <strong>${formatZarCents(summary.incomeCents, { showCents: false })}</strong></span>
            <span>Expenses <strong>${formatZarCents(summary.expenseCents, { showCents: false })}</strong></span>
            <span>Budget used <strong>${summary.totalLimitCents > 0n ? Math.round(Number((summary.totalSpentCents * 10_000n) / summary.totalLimitCents) / 100) : 0}%</strong></span>
          </div>
        </section>

        <section class="card" aria-labelledby="split-title">
          <div class="card-head">
            <h2 id="split-title">Where the month went</h2>
            <p>Largest expense categories</p>
          </div>
          ${topCategories.length === 0
            ? '<p class="field-hint">No expenses captured for this month yet.</p>'
            : `<div class="category-list">${topCategories
              .map((row) => {
                const pct = maxSpent > 0n ? Number((row.spentCents * 100n) / maxSpent) : 0;
                const budgetRow = summary.budgetRows.find((item) => item.category === row.category);
                const tone = budgetRow?.over ? 'over' : budgetRow && budgetRow.usedBasisPoints >= 8_500 ? 'near' : '';
                return `<div class="category-row">
                  <span class="category-name">${escapeHtml(row.category)}</span>
                  <div class="bar-track"><div class="bar-fill ${tone}" style="inline-size:${Math.max(2, pct)}%"></div></div>
                  <span class="category-amount">${formatZarCents(row.spentCents, { showCents: false })}</span>
                </div>`;
              })
              .join('')}</div>`}
        </section>

        <section class="card" aria-labelledby="recent-title">
          <div class="card-head">
            <h2 id="recent-title">Recent entries</h2>
            <button type="button" class="button small" data-goto-ledger>Open ledger</button>
          </div>
          ${recent.length === 0
            ? '<p class="field-hint">No entries this month.</p>'
            : `<div class="table-wrap"><table>
              <thead><tr><th scope="col">Date</th><th scope="col">Description</th><th scope="col" class="num">Amount</th></tr></thead>
              <tbody>${recent
                .map((transaction) => `<tr>
                  <td>${transaction.date.slice(8)} ${monthLabel(selectedMonth).slice(0, 3)}</td>
                  <td>${escapeHtml(transaction.description)}<span class="tx-meta">${escapeHtml(transaction.category)}</span></td>
                  <td class="num ${transaction.type === 'income' ? 'amount-in' : 'amount-out'}">${transaction.type === 'income' ? '+' : '-'}${formatZarCents(transaction.amountCents)}</td>
                </tr>`)
                .join('')}</tbody>
            </table></div>`}
        </section>
      </div>

      <div class="stack">
        <section class="insight" data-tone="${insight.tone}" aria-live="polite">
          <h3>${escapeHtml(insight.title)}</h3>
          <p>${escapeHtml(insight.body)}</p>
        </section>

        <section class="card" aria-labelledby="limits-title-overview">
          <div class="card-head">
            <h2 id="limits-title-overview">Category limits</h2>
            <button type="button" class="button small" data-edit-limits>Adjust</button>
          </div>
          ${categoryRows(summary)}
        </section>

        <section class="card" aria-labelledby="circle-summary-title">
          <div class="card-head">
            <h2 id="circle-summary-title">${escapeHtml(state.stokvel.name)}</h2>
            <span class="type-chip">${state.stokvel.members.length} members</span>
          </div>
          <div class="category-list">
            <div class="budget-row"><span>Pot recorded</span><span class="money">${formatZarCents(summarizeStokvel(state.stokvel, selectedMonth).potCents)}</span></div>
            <div class="budget-row"><span>Next payout</span><span class="money">${escapeHtml(summarizeStokvel(state.stokvel, selectedMonth).nextRecipient?.name ?? 'No members')}</span></div>
            <div class="budget-row"><span>Monthly target</span><span class="money">${formatZarCents(state.stokvel.monthlyTargetCents)}</span></div>
          </div>
          <button type="button" class="button" style="inline-size:100%;margin-block-start:0.8rem" data-goto-stokvel>Open the circle</button>
        </section>
      </div>
    </div>`;

  syncFilterInputs();
}

/* Ledger */

function syncFilterInputs(): void {
  const search = root.querySelector<HTMLInputElement>('#ledger-search');
  const type = root.querySelector<HTMLSelectElement>('#ledger-type');
  const category = root.querySelector<HTMLSelectElement>('#ledger-category');
  if (search) search.value = ledgerFilter.query;
  if (type) type.value = ledgerFilter.type;
  if (category) category.value = ledgerFilter.category;
}

function renderLedger(): void {
  const filtered = filterTransactions(state.transactions, ledgerFilter);
  const income = filtered.filter((transaction) => transaction.type === 'income').reduce((total, transaction) => total + transaction.amountCents, 0n);
  const expense = filtered.filter((transaction) => transaction.type === 'expense').reduce((total, transaction) => total + transaction.amountCents, 0n);

  $('#ledger-root').innerHTML = `
    <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-block-end:0.8rem">
      <span class="type-chip">${filtered.length} entries</span>
      <span class="type-chip">Income ${formatZarCents(income)}</span>
      <span class="type-chip">Expenses ${formatZarCents(expense)}</span>
      <span class="type-chip">Net ${formatZarCents(income - expense)}</span>
    </div>
    ${filtered.length === 0
      ? '<p class="field-hint">No entries match those filters.</p>'
      : `<div class="table-wrap"><table>
        <thead><tr><th scope="col">Date</th><th scope="col">Description</th><th scope="col">Category</th><th scope="col" class="num">Amount</th><th scope="col"><span class="skip-link">Actions</span></th></tr></thead>
        <tbody>${filtered
          .map((transaction) => `<tr>
            <td style="white-space:nowrap">${transaction.date}</td>
            <td>${escapeHtml(transaction.description)}<span class="tx-meta">${escapeHtml(transaction.account)}</span></td>
            <td><span class="type-chip">${escapeHtml(transaction.category)}</span></td>
            <td class="num ${transaction.type === 'income' ? 'amount-in' : 'amount-out'}">${transaction.type === 'income' ? '+' : '-'}${formatZarCents(transaction.amountCents)}</td>
            <td><button type="button" class="icon-link" data-delete-tx="${escapeHtml(transaction.id)}" aria-label="Delete ${escapeHtml(transaction.description)}">Delete</button></td>
          </tr>`)
          .join('')}</tbody>
      </table></div>`}`;
}

$('#ledger-search').addEventListener('input', (event) => {
  ledgerFilter = { ...ledgerFilter, query: (event.target as HTMLInputElement).value };
  renderLedger();
});

$('#ledger-type').addEventListener('change', (event) => {
  const value = (event.target as HTMLSelectElement).value;
  ledgerFilter = { ...ledgerFilter, type: value === 'income' || value === 'expense' ? value : 'all' };
  renderLedger();
});

$('#ledger-category').addEventListener('change', (event) => {
  const value = (event.target as HTMLSelectElement).value;
  ledgerFilter = {
    ...ledgerFilter,
    category: CATEGORIES.includes(value as Category) ? (value as Category) : 'all',
  };
  renderLedger();
});

$('#ledger-root').addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>('[data-delete-tx]');
  if (!button?.dataset.deleteTx) return;
  state.transactions = state.transactions.filter((transaction) => transaction.id !== button.dataset.deleteTx);
  saveState();
  renderAll();
});

/* Stokvel */

function renderStokvel(): void {
  const summary = summarizeStokvel(state.stokvel, selectedMonth);
  const schedule = buildPayoutSchedule(state.stokvel, shiftMonth(selectedMonth, 1), 6);
  const memberLedger = buildMemberContributionLedger(state.stokvel, selectedMonth);
  const progress = Math.max(0, Math.min(100, Math.round(summary.currentMonthProgressBasisPoints / 100)));
  const recentPayouts = (state.stokvel.payouts ?? [])
    .slice()
    .sort((a, b) => b.month.localeCompare(a.month))
    .slice(0, 6);

  $('#stokvel-root').innerHTML = `
    <section class="stokvel-hero">
      <div>
        <p class="field-hint" style="text-transform:uppercase;letter-spacing:0.12em">Rotating savings circle</p>
        <h2>${escapeHtml(state.stokvel.name)}</h2>
        <div class="pot">${formatZarCents(summary.potCents)}</div>
        <p class="meta">Total recorded | Disbursed ${formatZarCents(summary.disbursedCents)} | Net balance ${formatZarCents(summary.availableBalanceCents)}</p>
        <p class="meta" style="margin-block-start:0.4rem">Next payout: <strong>${escapeHtml(summary.nextRecipient?.name ?? 'Add a member')}</strong>${summary.nextRecipient ? ` (${formatZarCents(state.stokvel.monthlyTargetCents * BigInt(summary.totalMembers))})` : ''}</p>
      </div>
      <div class="ring" style="--progress:${progress}" role="img" aria-label="${monthLabel(selectedMonth)} collection progress ${progress}%">
        <span>${progress}%</span>
      </div>
    </section>

    <div class="dashboard-grid">
      <div class="stack">
        <section class="card" aria-labelledby="members-title">
          <div class="card-head">
            <h2 id="members-title">Members &amp; rotation order</h2>
            <button type="button" class="button small" data-add-member>Add member</button>
          </div>
          <div class="member-grid">
            ${summary.memberTotals
              .map((entry, idx) => `<div class="member-card ${summary.nextRecipient?.id === entry.member.id ? 'next' : ''}">
                <span class="order">Turn ${entry.member.rotationOrder}${summary.nextRecipient?.id === entry.member.id ? ' | next' : ''}</span>
                <span class="name">${escapeHtml(entry.member.name)}</span>
                <span class="total">${formatZarCents(entry.contributedCents, { showCents: false })} | ${entry.monthsPaid} month${entry.monthsPaid === 1 ? '' : 's'}</span>
                <div style="display:flex;gap:0.35rem;margin-block-start:0.35rem">
                  <button type="button" class="button small" data-move-member="${escapeHtml(entry.member.id)}" data-move-dir="-1" ${idx === 0 ? 'disabled' : ''} aria-label="Move ${escapeHtml(entry.member.name)} earlier">Up</button>
                  <button type="button" class="button small" data-move-member="${escapeHtml(entry.member.id)}" data-move-dir="1" ${idx === summary.memberTotals.length - 1 ? 'disabled' : ''} aria-label="Move ${escapeHtml(entry.member.name)} later">Down</button>
                </div>
              </div>`)
              .join('') || '<p class="field-hint">No members yet.</p>'}
          </div>
          <p class="field-hint" style="margin-block-start:0.7rem">${monthLabel(selectedMonth)} collected ${formatZarCents(summary.currentMonthCollectedCents)} of ${formatZarCents(summary.currentMonthExpectedCents)}.</p>
        </section>

        <section class="card" aria-labelledby="schedule-title">
          <div class="card-head">
            <h2 id="schedule-title">Payout rotation schedule</h2>
            <p>Next six months</p>
          </div>
          ${schedule.length === 0
            ? '<p class="field-hint">Add members to build a rotation.</p>'
            : `<div class="table-wrap"><table>
              <thead><tr><th scope="col">Month</th><th scope="col">Recipient</th><th scope="col" class="num">Pot</th></tr></thead>
              <tbody>${schedule
                .map((point) => `<tr class="schedule-row"><td>${point.label}</td><td>${escapeHtml(point.recipient.name)}</td><td class="num">${formatZarCents(point.potCents)}</td></tr>`)
                .join('')}</tbody>
            </table></div>`}
        </section>
      </div>

      <div class="stack">
        <section class="card" aria-labelledby="contribute-title">
          <div class="card-head">
            <h2 id="contribute-title">Contribution ledger (${monthLabel(selectedMonth)})</h2>
            <div class="header-tools">
              <button type="button" class="button small" data-record-payout>Record payout</button>
              <button type="button" class="button primary small" data-add-contribution>Record contribution</button>
            </div>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th scope="col">Member</th><th scope="col">Status</th><th scope="col" class="num">Paid</th><th scope="col" class="num">Shortfall</th></tr></thead>
            <tbody>${memberLedger
              .map((row) => `<tr>
                <td>${escapeHtml(row.member.name)}</td>
                <td><span class="type-chip">${row.status === 'paid' ? 'Paid' : row.status === 'partial' ? 'Partial' : 'Due'}</span></td>
                <td class="num">${formatZarCents(row.paidCents)}</td>
                <td class="num ${row.shortfallCents > 0n ? 'amount-out' : 'amount-in'}">${formatZarCents(row.shortfallCents)}</td>
              </tr>`)
              .join('') || '<tr><td colspan="4" class="field-hint">Add members to track contributions.</td></tr>'}</tbody>
          </table></div>
        </section>

        <section class="card" aria-labelledby="payouts-title">
          <div class="card-head">
            <h2 id="payouts-title">Disbursed payouts</h2>
            <p>${(state.stokvel.payouts ?? []).length} recorded</p>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th scope="col">Month</th><th scope="col">Recipient</th><th scope="col">Ref</th><th scope="col" class="num">Amount</th></tr></thead>
            <tbody>${recentPayouts
              .map((payout) => {
                const member = state.stokvel.members.find((item) => item.id === payout.memberId);
                return `<tr><td>${payout.month}</td><td>${escapeHtml(member?.name ?? 'Former member')}</td><td>${escapeHtml(payout.reference)}</td><td class="num">${formatZarCents(payout.amountCents)}</td></tr>`;
              })
              .join('') || '<tr><td colspan="4" class="field-hint">No payouts disbursed yet.</td></tr>'}</tbody>
          </table></div>
        </section>
      </div>
    </div>`;
}

/* Prepaid Electricity & Load-Shedding Utilities */

function renderUtilities(): void {
  const summary = summarizeUtilitiesMonth(state.utilities, selectedMonth);
  const monthTopUps = state.utilities.topUps
    .filter((item) => item.date.startsWith(selectedMonth))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));
  const previewPurchase = calculatePrepaidPurchase(50_000n, summary.totalKwhTenths, state.utilities.tariffBlocks);
  const budgetPct = Math.max(0, Math.min(100, Math.round(summary.budgetUsedBasisPoints / 100)));

  $('#utilities-root').innerHTML = `
    <div class="stat-grid">
      <div class="stat"><div class="label">Prepaid spent (${monthLabel(selectedMonth).slice(0, 3)})</div><div class="value">${formatZarCents(summary.spentCents)}</div></div>
      <div class="stat"><div class="label">Units bought</div><div class="value pos">${formatKwhTenths(summary.totalKwhTenths)}</div></div>
      <div class="stat"><div class="label">Current tariff block</div><div class="value">${escapeHtml(summary.currentBlockLabel.split(' ')[0] + ' ' + (summary.currentBlockLabel.split(' ')[1] ?? ''))}</div></div>
      <div class="stat"><div class="label">Stage ${summary.loadSheddingStage} reserve gap</div><div class="value ${summary.reserveGapCents > 0n ? 'neg' : 'pos'}">${formatZarCents(summary.reserveGapCents)}</div></div>
    </div>

    <div class="dashboard-grid">
      <div class="stack">
        <section class="card" aria-labelledby="prepaid-title">
          <div class="card-head">
            <div>
              <h2 id="prepaid-title">Prepaid electricity &amp; IBT blocks</h2>
              <p>Meter ${escapeHtml(state.utilities.meterNumber)} | Budget ${formatZarCents(summary.budgetCents)} (${budgetPct}% used)</p>
            </div>
            <button type="button" class="button primary small" data-add-topup>Log top-up</button>
          </div>
          <div class="budget-list">
            <div class="budget-row"><span>Active block</span><span class="money">${escapeHtml(summary.currentBlockLabel)}</span></div>
            <div class="budget-row"><span>Remaining before step-up</span><span class="money">${summary.remainingInCurrentBlockKwhTenths === null ? 'Top block (uncapped)' : formatKwhTenths(summary.remainingInCurrentBlockKwhTenths)}</span></div>
            <div class="budget-row"><span>Effective average rate</span><span class="money">${formatZarCents(summary.averageRateCentsPerKwh)}/kWh</span></div>
            <div class="budget-row"><span>Next R 500.00 buys</span><span class="money">${formatKwhTenths(previewPurchase.totalKwhTenths)} (${formatZarCents(previewPurchase.effectiveRateCentsPerKwh)}/kWh)</span></div>
          </div>
          <div class="table-wrap" style="margin-block-start:0.8rem"><table>
            <thead><tr><th scope="col">Tariff block</th><th scope="col" class="num">Rate / kWh</th></tr></thead>
            <tbody>${state.utilities.tariffBlocks
              .map((block) => `<tr><td>${escapeHtml(block.label)}</td><td class="num">${formatZarCents(block.rateCentsPerKwh)}</td></tr>`)
              .join('')}</tbody>
          </table></div>
        </section>

        <section class="card" aria-labelledby="topups-title">
          <div class="card-head">
            <h2 id="topups-title">Prepaid top-ups (${monthLabel(selectedMonth)})</h2>
            <p>${monthTopUps.length} voucher${monthTopUps.length === 1 ? '' : 's'}</p>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th scope="col">Date</th><th scope="col">Token</th><th scope="col" class="num">Units</th><th scope="col" class="num">Amount</th></tr></thead>
            <tbody>${monthTopUps
              .map((item) => `<tr>
                <td>${item.date}</td>
                <td>${item.tokenLast4 ? `...${escapeHtml(item.tokenLast4)}` : 'Prepaid'}</td>
                <td class="num">${formatKwhTenths(item.kwhTenths)}</td>
                <td class="num">${formatZarCents(item.amountCents)}</td>
              </tr>`)
              .join('') || '<tr><td colspan="4" class="field-hint">No prepaid electricity top-ups recorded this month.</td></tr>'}</tbody>
          </table></div>
        </section>
      </div>

      <div class="stack">
        <section class="card" aria-labelledby="loadshedding-title">
          <div class="card-head">
            <div>
              <h2 id="loadshedding-title">Load-shedding stage reserve</h2>
              <p>Inverter charge, LP gas, generator fuel &amp; backup power buffer</p>
            </div>
            <span class="type-chip">Stage ${summary.loadSheddingStage}</span>
          </div>
          <div class="budget-list">
            <div class="budget-row"><span>Base backup reserve</span><span class="money">${formatZarCents(state.utilities.baseBackupReserveCents)}</span></div>
            <div class="budget-row"><span>Per-stage buffer</span><span class="money">${formatZarCents(state.utilities.perStageReserveCents)} / stage</span></div>
            <div class="budget-row"><span>Recommended Stage ${summary.loadSheddingStage} target</span><span class="money">${formatZarCents(summary.recommendedReserveCents)}</span></div>
            <div class="budget-row"><span>Currently funded reserve</span><span class="money">${formatZarCents(summary.fundedReserveCents)}</span></div>
            <div class="budget-row ${summary.reserveGapCents > 0n ? 'over' : ''}"><span>Reserve shortfall</span><span class="money">${formatZarCents(summary.reserveGapCents)}</span></div>
          </div>
          <form id="utility-settings-form" style="margin-block-start:0.9rem">
            <div class="input-row">
              <div class="field">
                <label for="ls-stage">Load-shedding stage</label>
                <select id="ls-stage" name="stage">
                  ${[0, 1, 2, 3, 4, 5, 6, 7, 8]
                    .map((s) => `<option value="${s}" ${state.utilities.loadSheddingStage === s ? 'selected' : ''}>Stage ${s}</option>`)
                    .join('')}
                </select>
              </div>
              <div class="field">
                <label for="ls-funded">Funded reserve (ZAR)</label>
                <input id="ls-funded" name="fundedReserve" inputmode="decimal" value="${formatZarCents(state.utilities.fundedReserveCents)}" />
              </div>
            </div>
            <div class="input-row">
              <div class="field">
                <label for="ls-budget">Monthly prepaid budget</label>
                <input id="ls-budget" name="monthlyBudget" inputmode="decimal" value="${formatZarCents(state.utilities.monthlyElectricityBudgetCents)}" />
              </div>
              <div class="field">
                <label for="ls-meter">Meter number</label>
                <input id="ls-meter" name="meterNumber" maxlength="40" value="${escapeHtml(state.utilities.meterNumber)}" />
              </div>
            </div>
            <button type="submit" class="button primary" style="inline-size:100%">Update power settings</button>
          </form>
        </section>
      </div>
    </div>`;

  const settingsForm = root.querySelector<HTMLFormElement>('#utility-settings-form');
  settingsForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(settingsForm);
    const stageNum = Number(data.get('stage'));
    const funded = tryParseZarCents(String(data.get('fundedReserve') ?? ''));
    const budget = tryParseZarCents(String(data.get('monthlyBudget') ?? ''));
    const meterNumber = String(data.get('meterNumber') ?? '').trim().slice(0, 40);
    state.utilities = {
      ...state.utilities,
      meterNumber: meterNumber || state.utilities.meterNumber,
      loadSheddingStage: (Number.isInteger(stageNum) && stageNum >= 0 && stageNum <= 8 ? stageNum : 2) as LoadSheddingStage,
      fundedReserveCents: funded !== null && funded >= 0n ? funded : state.utilities.fundedReserveCents,
      monthlyElectricityBudgetCents: budget !== null && budget >= 0n ? budget : state.utilities.monthlyElectricityBudgetCents,
    };
    saveState();
    renderAll();
  });
}

/* Limits dialog */

function openLimitsDialog(): void {
  const fields = $('#limits-fields');
  fields.innerHTML = EXPENSE_CATEGORIES.map((category, index) => {
    const limit = state.limits.find((item) => item.category === category);
    return `<div class="field">
      <label for="limit-${index}">${category}</label>
      <input id="limit-${index}" data-limit-category="${category}" inputmode="decimal" value="${formatZarCents(limit?.limitCents ?? 0n)}" />
    </div>`;
  }).join('');
  limitsDialog.showModal();
}

$<HTMLFormElement>('#limits-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const limits: BudgetLimit[] = [];
  for (const input of root.querySelectorAll<HTMLInputElement>('[data-limit-category]')) {
    const category = input.dataset.limitCategory as Category;
    const parsed = tryParseZarCents(input.value);
    if (parsed !== null && parsed >= 0n) {
      limits.push({ category, limitCents: parsed });
    }
  }
  state.limits = limits;
  saveState();
  limitsDialog.close();
  renderAll();
});

/* Transaction form */

$<HTMLFormElement>('#tx-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const data = new FormData(form);
  const date = String(data.get('date') ?? '');
  const description = String(data.get('description') ?? '');
  const amount = tryParseZarCents(String(data.get('amount') ?? ''));
  const errors = validateTransaction({ date, description, amountCents: amount });
  if (errors.length > 0) {
    $('#tx-errors').textContent = errors.join(' ');
    return;
  }
  const type = data.get('type') === 'income' ? 'income' : 'expense';
  const categoryValue = data.get('category');
  const category = CATEGORIES.includes(categoryValue as Category)
    ? (categoryValue as Category)
    : 'Other';
  state.transactions = [
    ...state.transactions,
    createTransaction({
      date,
      description,
      category,
      type,
      amountCents: amount!,
      account: String(data.get('account') ?? ''),
    }),
  ];
  selectedMonth = date.slice(0, 7);
  saveState();
  form.reset();
  $<HTMLInputElement>('#tx-date').value = new Date().toISOString().slice(0, 10);
  txDialog.close();
  renderAll();
});

/* Member, contribution, payout, and prepaid top-up forms */

$<HTMLFormElement>('#member-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const data = new FormData(form);
  const name = String(data.get('name') ?? '').trim();
  if (name.length < 2) return;
  state.stokvel = {
    ...state.stokvel,
    members: addStokvelMember(state.stokvel.members, { name, phone: String(data.get('phone') ?? '') }),
  };
  saveState();
  form.reset();
  memberDialog.close();
  renderAll();
});

function openContributionDialog(): void {
  const select = $<HTMLSelectElement>('#contrib-member');
  select.innerHTML = state.stokvel.members
    .slice()
    .sort((a, b) => a.rotationOrder - b.rotationOrder)
    .map((member) => `<option value="${escapeHtml(member.id)}">${escapeHtml(member.name)}</option>`)
    .join('');
  $<HTMLInputElement>('#contrib-month').value = selectedMonth;
  $<HTMLInputElement>('#contrib-amount').value = formatZarCents(state.stokvel.monthlyTargetCents);
  contributionDialog.showModal();
}

$<HTMLFormElement>('#contribution-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const data = new FormData(form);
  const memberId = String(data.get('memberId') ?? '');
  const month = String(data.get('month') ?? '');
  const amount = tryParseZarCents(String(data.get('amount') ?? ''));
  if (!memberId || !/^\d{4}-\d{2}$/.test(month) || amount === null || amount <= 0n) return;
  state.stokvel = {
    ...state.stokvel,
    contributions: upsertContribution(state.stokvel.contributions, { memberId, month, amountCents: amount }),
  };
  saveState();
  contributionDialog.close();
  renderAll();
});

function openPayoutDialog(): void {
  const summary = summarizeStokvel(state.stokvel, selectedMonth);
  const select = $<HTMLSelectElement>('#payout-member');
  select.innerHTML = state.stokvel.members
    .slice()
    .sort((a, b) => a.rotationOrder - b.rotationOrder)
    .map(
      (member) =>
        `<option value="${escapeHtml(member.id)}" ${summary.nextRecipient?.id === member.id ? 'selected' : ''}>${escapeHtml(member.name)}</option>`,
    )
    .join('');
  $<HTMLInputElement>('#payout-month').value = selectedMonth;
  $<HTMLInputElement>('#payout-amount').value = formatZarCents(summary.expectedMonthlyPotCents);
  $<HTMLInputElement>('#payout-ref').value = `Cycle ${selectedMonth} EFT`;
  payoutDialog.showModal();
}

$<HTMLFormElement>('#payout-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const data = new FormData(form);
  const memberId = String(data.get('memberId') ?? '');
  const month = String(data.get('month') ?? '');
  const amount = tryParseZarCents(String(data.get('amount') ?? ''));
  const reference = String(data.get('reference') ?? '');
  if (!memberId || !/^\d{4}-\d{2}$/.test(month) || amount === null || amount <= 0n) return;
  state.stokvel = {
    ...state.stokvel,
    payouts: recordStokvelPayout(state.stokvel.payouts ?? [], { memberId, month, amountCents: amount, reference }),
  };
  saveState();
  payoutDialog.close();
  renderAll();
});

function updateTopUpPreview(): void {
  const raw = $<HTMLInputElement>('#topup-amount').value;
  const parsed = tryParseZarCents(raw);
  const preview = $<HTMLParagraphElement>('#topup-preview');
  if (parsed === null || parsed <= 0n) {
    preview.textContent = '';
    return;
  }
  const month = ($<HTMLInputElement>('#topup-date').value || new Date().toISOString().slice(0, 10)).slice(0, 7);
  const priorKwh = state.utilities.topUps
    .filter((item) => item.date.startsWith(month))
    .reduce((total, item) => total + item.kwhTenths, 0n);
  const estimate = calculatePrepaidPurchase(parsed, priorKwh, state.utilities.tariffBlocks);
  preview.textContent = `Estimated units: ${formatKwhTenths(estimate.totalKwhTenths)} (${formatZarCents(estimate.effectiveRateCentsPerKwh)}/kWh, ending in ${estimate.endingBlockLabel}).`;
}

function openTopUpDialog(): void {
  const dateInput = $<HTMLInputElement>('#topup-date');
  if (!dateInput.value) dateInput.value = new Date().toISOString().slice(0, 10);
  $<HTMLInputElement>('#topup-amount').value = '500.00';
  $<HTMLInputElement>('#topup-token').value = '';
  updateTopUpPreview();
  topupDialog.showModal();
}

$<HTMLInputElement>('#topup-amount').addEventListener('input', updateTopUpPreview);
$<HTMLInputElement>('#topup-date').addEventListener('change', updateTopUpPreview);

$<HTMLFormElement>('#topup-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const data = new FormData(form);
  const date = String(data.get('date') ?? '');
  const amount = tryParseZarCents(String(data.get('amount') ?? ''));
  const tokenLast4 = String(data.get('tokenLast4') ?? '');
  const alsoLedger = data.get('alsoLedger') === 'on';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || amount === null || amount <= 0n) return;
  const topUp = createPrepaidTopUp(state.utilities, { date, amountCents: amount, tokenLast4 });
  state.utilities = {
    ...state.utilities,
    topUps: [...state.utilities.topUps, topUp],
  };
  if (alsoLedger) {
    state.transactions = [
      ...state.transactions,
      createTransaction({
        date,
        description: `Prepaid electricity (${formatKwhTenths(topUp.kwhTenths)})`,
        category: 'Utilities',
        type: 'expense',
        amountCents: amount,
        account: 'Cheque account',
      }),
    ];
  }
  selectedMonth = date.slice(0, 7);
  saveState();
  topupDialog.close();
  renderAll();
});

/* Offline Backup & Restore */

function downloadLocalFile(content: string, mimeType: string, filename: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

$<HTMLInputElement>('#backup-file').addEventListener('change', (event) => {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    $<HTMLTextAreaElement>('#backup-text').value = typeof reader.result === 'string' ? reader.result : '';
    $('#backup-status').textContent = `Loaded ${file.name} (${file.size} bytes) locally. Choose JSON restore or CSV import below.`;
  };
  reader.onerror = () => {
    $('#backup-status').textContent = 'Could not read the selected file locally.';
  };
  reader.readAsText(file);
});

/* Delegated actions */

root.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>(
    '[data-edit-limits],[data-add-member],[data-add-contribution],[data-record-payout],[data-move-member],[data-add-topup],[data-open-backup],[data-export-json],[data-restore-json],[data-restore-csv],[data-goto-ledger],[data-goto-stokvel],[data-month],[data-export-csv]',
  );
  if (!target) return;

  if (target.dataset.editLimits !== undefined) {
    openLimitsDialog();
    return;
  }
  if (target.dataset.addMember !== undefined) {
    memberDialog.showModal();
    return;
  }
  if (target.dataset.addContribution !== undefined) {
    openContributionDialog();
    return;
  }
  if (target.dataset.recordPayout !== undefined) {
    openPayoutDialog();
    return;
  }
  if (target.dataset.moveMember) {
    const dir = Number(target.dataset.moveDir) === -1 ? -1 : 1;
    state.stokvel = {
      ...state.stokvel,
      members: moveMemberRotation(state.stokvel.members, target.dataset.moveMember, dir),
    };
    saveState();
    renderAll();
    return;
  }
  if (target.dataset.addTopup !== undefined) {
    openTopUpDialog();
    return;
  }
  if (target.dataset.openBackup !== undefined) {
    $('#backup-status').textContent = '';
    backupDialog.showModal();
    return;
  }
  if (target.dataset.exportJson !== undefined) {
    const json = serializeVaultToJson(state);
    downloadLocalFile(json, 'application/json;charset=utf-8', `pycentric-budget-vault-${selectedMonth}.json`);
    $('#backup-status').textContent = 'Downloaded offline JSON vault backup.';
    return;
  }
  if (target.dataset.restoreJson !== undefined) {
    const raw = $<HTMLTextAreaElement>('#backup-text').value.trim();
    const restored = parseVaultFromJson(raw, state.utilities);
    if (!restored.ok) {
      $('#backup-status').textContent = restored.errors.join(' ');
      return;
    }
    state = restored.state;
    saveState();
    renderAll();
    $('#backup-status').textContent = `Restored full JSON vault (${state.transactions.length} transactions, ${state.stokvel.members.length} stokvel members).`;
    return;
  }
  if (target.dataset.restoreCsv !== undefined) {
    const raw = $<HTMLTextAreaElement>('#backup-text').value.trim();
    const imported = importTransactionsFromCsv(raw);
    if (!imported.ok) {
      $('#backup-status').textContent = imported.errors.join(' ');
      return;
    }
    state.transactions = [...state.transactions, ...imported.transactions];
    saveState();
    renderAll();
    $('#backup-status').textContent = `Imported ${imported.transactions.length} CSV transactions (${imported.skipped} skipped).`;
    return;
  }
  if (target.dataset.gotoLedger !== undefined) {
    selectTab($<HTMLButtonElement>('#tab-ledger'));
    return;
  }
  if (target.dataset.gotoStokvel !== undefined) {
    selectTab($<HTMLButtonElement>('#tab-stokvel'));
    return;
  }
  if (target.dataset.month) {
    selectedMonth = shiftMonth(selectedMonth, Number(target.dataset.month));
    renderAll();
    return;
  }
  if (target.dataset.exportCsv !== undefined) {
    const filtered = filterTransactions(state.transactions, ledgerFilter);
    const csv = exportTransactionsToCsv(filtered);
    downloadLocalFile(csv, 'text/csv;charset=utf-8', `pycentric-ledger-${selectedMonth}.csv`);
  }
});

/* Render all */

function renderAll(): void {
  renderOverview();
  renderLedger();
  renderStokvel();
  renderUtilities();
}

renderAll();
initSplashDismissal();
