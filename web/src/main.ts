import './styles.css';
import { initSplashDismissal } from './splash.ts';
import {
  CATEGORIES,
  createTransaction,
  filterTransactions,
  monthKey,
  monthLabel,
  shiftMonth,
  summarizeMonth,
  validateTransaction,
  type BudgetLimit,
  type Category,
  type Transaction,
  type TransactionType,
} from './domain/ledger.ts';
import {
  calculateProvisionalTaxReserve,
  calculateSarsPaye,
  calculateVatBreakdown,
  clampBps,
  defaultAutoTaxSettings,
  deleteTransactionWithLinkedTax,
  formatBpsPct,
  syncLinkedAutoTaxTransactions,
  type VatMode,
} from './domain/tax-engine.ts';
import {
  addStokvelMember,
  moveMemberRotation,
  recordStokvelPayout,
  summarizeStokvel,
  upsertContribution,
} from './domain/stokvel.ts';
import {
  createPrepaidTopUp,
  type LoadSheddingStage,
} from './domain/utilities.ts';
import {
  exportTransactionsToCsv,
  importTransactionsFromCsv,
  mergeImportedTransactions,
  parseVaultFromJson,
  serializeVaultToJson,
  type VaultState,
} from './domain/vault-io.ts';
import { centsToDecimalString, formatZarCents, tryParseZarCents } from './domain/money.ts';
import { createSeedLedger } from './domain/seed.ts';
import {
  createDefaultMultiWorkspaceMeta,
  deleteBillById,
  deleteGoalById,
  deleteWorkspaceById,
  exportTransactionsToOfx,
  hashPinOffline,
  importTransactionsFromOfx,
  parseMultiWorkspaceMeta,
  serializeMultiWorkspaceMeta,
  splitTransaction,
  verifyPinOffline,
  type BillFrequency,
  type MultiWorkspaceMeta,
  type WorkspaceExtension,
  type WorkspaceKind,
  updateBillById,
  updateGoalById,
} from './domain/enterprise.ts';
import { LocalVaultAdvisor } from './ports/ai-port.ts';
import { escapeHtml, formatZar } from './ui/format.ts';
import { renderDashboardView } from './ui/dashboard.ts';
import { renderLedgerView, type LedgerFilterState } from './ui/ledger-view.ts';
import { renderCalendarView } from './ui/calendar-view.ts';
import { renderForecastView } from './ui/forecast-view.ts';
import { renderStokvelView } from './ui/stokvel-view.ts';
import { renderUtilitiesView } from './ui/utilities-view.ts';
import {
  buildExportCsvFromAnalyzer,
  convertStatementTxToLedgerTx,
  createInitialStatementAnalyzerState,
  loadSampleBankIntoState,
  loadStatementFromText,
  renderStatementAnalyzerView,
  type StatementAnalyzerState,
} from './ui/statement-analyzer-view.ts';
import type { SouthAfricanBank } from './saStatementAnalyzer/index.ts';
import { renderSettingsView } from './ui/settings-view.ts';
import { renderDialogsHtml } from './ui/dialogs.ts';
import {
  loadTreasuryAccount,
  renderAccountDialog,
  saveTreasuryAccount,
  type TreasuryAccount,
} from './ui/account-lifecycle.ts';
import { isThemeId, THEME_IDS, THEME_LABELS, type ThemeId } from './ui/theme.ts';

type RouteId =
  | 'dashboard'
  | 'ledger'
  | 'statements'
  | 'calendar'
  | 'forecast'
  | 'stokvel'
  | 'utilities'
  | 'settings';

const META_KEY = 'pycentric-treasury-meta-v2';
const VAULT_PREFIX = 'pycentric-treasury-vault-v2:';
const LEGACY_STORAGE_KEY = 'pycentric-budget-stokvel-v1';
const THEME_KEY = 'pycentric-treasury-theme-v2';

const advisor = new LocalVaultAdvisor();
const root = document.querySelector<HTMLDivElement>('#app')!;
let userAccount: TreasuryAccount | null = loadTreasuryAccount();

const ROUTES: ReadonlyArray<{ id: RouteId; label: string; subtitle: string; icon: string }> = [
  { id: 'dashboard', label: 'Dashboard', subtitle: 'Executive Cashflow & Net Worth', icon: 'DB' },
  { id: 'ledger', label: 'Ledger', subtitle: 'Transactions, Splits & CSV/OFX', icon: 'TX' },
  { id: 'statements', label: 'SA Statements', subtitle: 'Offline Bank Statement & Fee Analyzer', icon: 'SA' },
  { id: 'calendar', label: 'Bills & Calendar', subtitle: 'Recurring Commitments & Autopay', icon: 'BL' },
  { id: 'forecast', label: 'Analytics & Forecast', subtitle: '6-Month Liquidity Projection', icon: 'FC' },
  { id: 'stokvel', label: 'Stokvel Circle', subtitle: 'Rotating Pool & Turn Schedule', icon: 'ST' },
  { id: 'utilities', label: 'Prepaid & Power', subtitle: 'IBT Electricity & Reserve', icon: 'PW' },
  { id: 'settings', label: 'Settings', subtitle: 'Workspaces, PIN Lock & Portability', icon: 'STG' },
];

function loadMeta(): MultiWorkspaceMeta {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (raw) {
      const parsed = parseMultiWorkspaceMeta(raw);
      if (parsed) return parsed;
    }
  } catch {
    /* fallback to default */
  }
  return createDefaultMultiWorkspaceMeta();
}

function loadVaultForWorkspace(workspaceId: string): VaultState {
  const seed = createSeedLedger();
  try {
    const raw =
      localStorage.getItem(`${VAULT_PREFIX}${workspaceId}`) ??
      (workspaceId === 'ws-household' ? localStorage.getItem(LEGACY_STORAGE_KEY) : null);
    if (raw) {
      const restored = parseVaultFromJson(raw, seed.utilities);
      if (restored.ok) return restored.state;
    }
  } catch {
    /* fallback to seed */
  }
  return seed;
}

function loadTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved && isThemeId(saved)) return saved;
  } catch {
    /* ignore */
  }
  return 'dark';
}

let meta: MultiWorkspaceMeta = loadMeta();
let vault: VaultState = loadVaultForWorkspace(meta.activeWorkspaceId);
let activeRoute: RouteId = 'dashboard';
let selectedMonth = monthKey();
let theme: ThemeId = loadTheme();
let calmMode = false;

// Primary content in Calm Mode: active ledger/dashboard table & entry action inside #main-content.
function loadCalmMode(): boolean {
  try {
    const stored = localStorage.getItem('pycentric_calm_mode');
    if (stored === 'on' || stored === 'true') return true;
    if (stored === 'off' || stored === 'false') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  } catch {
    return false;
  }
}

calmMode = loadCalmMode();
document.documentElement.dataset.calm = calmMode ? 'on' : 'off';
let sidebarCollapsed = false;
let isLocked = meta.pinLock.enabled && Boolean(meta.pinLock.pinHash);
let expenseDeltaBps = 0;
let bannerMessage: { tone: 'error' | 'success'; text: string } | null = null;
let filter: LedgerFilterState = { query: '', type: 'all', category: 'all', account: 'all' };
let statementState: StatementAnalyzerState = createInitialStatementAnalyzerState();
let lastActivityAt = Date.now();

function activeWorkspace(): WorkspaceExtension {
  return (
    meta.workspaces.find((w) => w.profile.id === meta.activeWorkspaceId) ?? meta.workspaces[0]!
  );
}

function updateActiveWorkspace(updater: (ws: WorkspaceExtension) => WorkspaceExtension): void {
  const cur = activeWorkspace();
  const next = updater(cur);
  meta = {
    ...meta,
    workspaces: meta.workspaces.map((w) => (w.profile.id === cur.profile.id ? next : w)),
  };
}

function saveMeta(): void {
  try {
    localStorage.setItem(META_KEY, serializeMultiWorkspaceMeta(meta));
  } catch {
    /* storage full */
  }
}

function saveVault(): void {
  try {
    localStorage.setItem(`${VAULT_PREFIX}${meta.activeWorkspaceId}`, serializeVaultToJson(vault));
  } catch {
    /* storage full */
  }
}

function applyTheme(next: ThemeId): void {
  theme = next;
  document.documentElement.setAttribute('data-theme', next);
  document
    .querySelector('meta[name="color-scheme"]')
    ?.setAttribute('content', next === 'dark' ? 'dark' : 'light');
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    /* ignore */
  }
}

/** Persistent polite live region for route, month, and workspace changes. */
function announce(message: string): void {
  let el = document.getElementById('sr-announcer');
  if (!el) {
    el = document.createElement('div');
    el.id = 'sr-announcer';
    el.className = 'sr-only';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = '';
  window.setTimeout(() => {
    el.textContent = message;
  }, 30);
}

function showToast(message: string): void {
  let host = document.querySelector<HTMLDivElement>('.toast-host');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toast-host';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
  }
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  host.appendChild(el);
  window.setTimeout(() => el.remove(), 3200);
}

function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 500);
}

function filteredTransactions(): Transaction[] {
  const base = filterTransactions(vault.transactions, {
    query: filter.query,
    type: filter.type,
    category: filter.category,
  });
  if (filter.account === 'all') return base;
  return base.filter((t) => t.account === filter.account);
}

function renderActiveRouteContent(): string {
  const ws = activeWorkspace();
  if (activeRoute === 'dashboard') {
    const summary = summarizeMonth(vault.transactions, selectedMonth, vault.limits);
    const stokvelSummary = summarizeStokvel(vault.stokvel, selectedMonth);
    const insight = advisor.advise({
      incomeCents: summary.incomeCents,
      expenseCents: summary.expenseCents,
      netCents: summary.netCents,
      savingsRateBasisPoints: summary.savingsRateBasisPoints,
      overBudgetCategories: summary.budgetRows.filter((r) => r.over).map((r) => r.category),
      nearLimitCategories: summary.budgetRows
        .filter((r) => !r.over && r.usedBasisPoints >= 8_500)
        .map((r) => r.category),
      nextStokvelRecipient: stokvelSummary.nextRecipient?.name ?? null,
      stokvelPotCents: stokvelSummary.availableBalanceCents,
    });
    return renderDashboardView({
      transactions: vault.transactions,
      limits: vault.limits,
      workspace: ws,
      selectedMonth,
      insights: [insight],
    });
  }
  if (activeRoute === 'ledger') {
    return renderLedgerView({
      transactions: filteredTransactions(),
      allTransactions: vault.transactions,
      filter,
    });
  }
  if (activeRoute === 'statements') {
    return renderStatementAnalyzerView(statementState);
  }
  if (activeRoute === 'calendar') {
    return renderCalendarView(ws.bills, selectedMonth);
  }
  if (activeRoute === 'forecast') {
    return renderForecastView({
      transactions: vault.transactions,
      limits: vault.limits,
      workspace: ws,
      selectedMonth,
      expenseDeltaBps,
    });
  }
  if (activeRoute === 'stokvel') {
    return renderStokvelView(vault.stokvel, selectedMonth);
  }
  if (activeRoute === 'utilities') {
    return renderUtilitiesView(vault.utilities, selectedMonth);
  }
  return renderSettingsView({ meta, activeWorkspace: ws, theme });
}

function renderApp(): void {
  applyTheme(theme);
  document.documentElement.dataset.calm = calmMode ? 'on' : 'off';
  const ws = activeWorkspace();
  const routeMeta = ROUTES.find((r) => r.id === activeRoute) ?? ROUTES[0]!;

  root.innerHTML = `
    <a class="skip-link" href="#main-content">Skip to treasury workspace</a>
    <div class="app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}">
      <aside class="sidebar" aria-label="Primary navigation">
        <div class="sidebar-top">
          <a class="brand" href="#main-content">
            <span class="brand-mark" aria-hidden="true">KN</span>
            <span class="brand-copy">
              <span class="brand-name">Kintal</span>
              <span class="brand-sub">Private Banking Ledger</span>
            </span>
          </a>
          <button type="button" class="btn icon-only sm subtle" data-toggle-sidebar aria-label="Toggle sidebar" title="Collapse or expand sidebar">
            ${sidebarCollapsed ? '&gt;' : '&lt;'}
          </button>
        </div>

        <div class="workspace-card">
          <div class="workspace-card-head">
            <span class="workspace-pill">${escapeHtml(ws.profile.kind)}</span>
            <span class="field-hint mono">ZAR</span>
          </div>
          <div class="workspace-card-body">
            <label for="workspace-switcher" class="skip-link">Active Workspace</label>
            <select id="workspace-switcher" class="workspace-select" data-workspace-select aria-label="Switch treasury workspace">
              ${meta.workspaces
                .map(
                  (w) =>
                    `<option value="${escapeHtml(w.profile.id)}" ${w.profile.id === ws.profile.id ? 'selected' : ''}>${escapeHtml(w.profile.name)}</option>`,
                )
                .join('')}
            </select>
          </div>
        </div>

        <div class="sidebar-section-label">Treasury Modules</div>
        <nav class="nav-list" aria-label="Workspace views">
          ${ROUTES.map(
            (r) => `
            <button
              type="button"
              class="nav-item"
              data-nav-target="${r.id}"
              aria-current="${activeRoute === r.id ? 'page' : 'false'}"
              title="${escapeHtml(r.label)}"
            >
              <span class="nav-icon mono" aria-hidden="true">${r.icon}</span>
              <span class="nav-label">${escapeHtml(r.label)}</span>
            </button>
          `,
          ).join('')}
        </nav>

        <div class="sidebar-footer">
          <div class="offline-badge">
            <span class="dot-live" aria-hidden="true"></span>
            <span class="sidebar-footer-text">Offline Vault | Zero Telemetry</span>
          </div>
          <button type="button" class="btn sm subtle" data-open-shortcuts>
            <span class="kbd">?</span>
            <span class="sidebar-footer-text">Shortcuts</span>
          </button>
        </div>
      </aside>

      <div class="main-col">
        <header class="topbar">
          <div class="topbar-left">
            <div class="page-title-block">
              <h1 id="page-heading">${escapeHtml(routeMeta.label)}</h1>
              <p>${escapeHtml(routeMeta.subtitle)} | ${escapeHtml(ws.profile.name)}</p>
            </div>
          </div>

          <div class="topbar-right">
            <div class="month-nav" role="group" aria-label="Month navigation">
              <button type="button" class="btn icon-only sm subtle" data-month="-1" aria-label="Previous month">&lt;</button>
              <span class="month-label num" id="month-label">${escapeHtml(monthLabel(selectedMonth))}</span>
              <button type="button" class="btn icon-only sm subtle" data-month="1" aria-label="Next month">&gt;</button>
            </div>

            <div class="theme-toggle" role="group" aria-label="Enterprise colour theme">
              ${THEME_IDS.map(
                (id) => `<button type="button" data-theme-choice="${id}" aria-pressed="${theme === id}">${THEME_LABELS[id]}</button>`,
              ).join('')}
            </div>

            <button type="button" class="btn sm" data-toggle-calm="1" data-testid="calm-mode-toggle" aria-pressed="${calmMode}" title="Calm Mode (reduce motion & saturate)">${calmMode ? 'Exit Calm' : 'Calm'}</button>

            ${
              meta.pinLock.enabled
                ? '<button type="button" class="btn sm" data-lock-now title="Lock vault (L)">Lock</button>'
                : ''
            }
            <button type="button" class="btn sm" data-open-account>${userAccount ? escapeHtml(userAccount.name.split(' ')[0]) : 'Account'}</button>
            <button type="button" class="btn sm primary" data-add-tx>+ New Entry</button>
          </div>
        </header>

        <main id="main-content" class="content">
          ${
            bannerMessage
              ? `<div class="alert-banner ${bannerMessage.tone}" role="alert">
                  <span>${escapeHtml(bannerMessage.text)}</span>
                  <button type="button" class="btn sm subtle" data-dismiss-banner>Dismiss</button>
                </div>`
              : ''
          }
          ${renderActiveRouteContent()}
        </main>

        <footer class="footer-bar">
          <span>Kintal v1.0.0 | AGPL-3.0-only | Integer ZAR Cents [INV-ZAR-CENTS]</span>
          <span>Strict Offline CSP (connect-src none) | Local Vault Storage</span>
        </footer>
      </div>
    </div>

    ${renderDialogsHtml()}
    ${renderAccountDialog(userAccount)}

    ${
      isLocked
        ? `<div class="lock-overlay" role="dialog" aria-modal="true" aria-labelledby="lock-title">
            <form id="pin-unlock-form" class="lock-card">
              <div class="brand-mark" style="margin:0 auto;">KN</div>
              <h2 id="lock-title">Treasury Vault Locked</h2>
              <p class="field-hint">Enter your local PIN to resume session for ${escapeHtml(ws.profile.name)}.</p>
              <input id="unlock-pin" name="pin" type="password" inputmode="numeric" maxlength="6" class="input mono" style="text-align:center;font-size:1.25rem;letter-spacing:0.3em;" placeholder="****" required autofocus />
              <div class="form-error" id="unlock-error" role="alert"></div>
              <button type="submit" class="btn primary">Unlock Vault</button>
            </form>
          </div>`
        : ''
    }
  `;

  bindDynamicHandlers();

  if (isLocked) {
    // Hide the locked ledger from keyboard and assistive technology, then
    // move focus into the PIN card so the session cannot be tabbed around.
    const shell = root.querySelector<HTMLElement>('.app-shell');
    if (shell) shell.inert = true;
    const pinInput = document.getElementById('unlock-pin') as HTMLInputElement | null;
    pinInput?.focus();
  }
}

function openDialog(id: string): HTMLDialogElement | null {
  const dlg = document.getElementById(id) as HTMLDialogElement | null;
  if (dlg && !dlg.open) dlg.showModal();
  return dlg;
}

function updateTxTaxPreview(): void {
  const tax = activeWorkspace().taxSettings ?? defaultAutoTaxSettings(activeWorkspace().profile.kind);
  const typeEl = document.getElementById('tx-type') as HTMLSelectElement | null;
  const amountEl = document.getElementById('tx-amount') as HTMLInputElement | null;
  const vatEl = document.getElementById('tx-vat-applicable') as HTMLInputElement | null;
  const inputVatEl = document.getElementById('tx-input-vat') as HTMLInputElement | null;
  const salaryEl = document.getElementById('tx-is-salary') as HTMLInputElement | null;
  const pensionEl = document.getElementById('tx-pension') as HTMLInputElement | null;
  const incControls = document.getElementById('tx-income-tax-controls');
  const expControls = document.getElementById('tx-expense-tax-controls');
  const pensionWrap = document.getElementById('tx-pension-wrap');
  const preview = document.getElementById('tx-tax-preview');
  if (!typeEl || !amountEl || !preview) return;

  const isIncome = typeEl.value === 'income';
  if (incControls) incControls.style.display = isIncome ? 'block' : 'none';
  if (expControls) expControls.style.display = isIncome ? 'none' : 'block';
  if (pensionWrap) pensionWrap.style.display = !isIncome && salaryEl?.checked ? 'block' : 'none';

  const amountCents = tryParseZarCents(amountEl.value) ?? 0n;
  if (amountCents <= 0n) {
    preview.textContent = `Workspace VAT rule: ${tax.vatEnabled ? `${formatBpsPct(tax.vatRateBps)} ${tax.vatMode}` : 'Off (enable in Settings)'}.`;
    return;
  }

  if (isIncome) {
    const parts: string[] = [];
    let netCents = amountCents;
    if (vatEl?.checked && tax.vatEnabled) {
      const vat = calculateVatBreakdown(amountCents, tax.vatRateBps, tax.vatMode);
      netCents = vat.netCents;
      parts.push(`Output VAT (${formatBpsPct(tax.vatRateBps)} ${tax.vatMode}): ${formatZarCents(vat.vatCents)} | Net ex-VAT: ${formatZarCents(vat.netCents)}`);
      if (tax.autoCreateVatExpense) {
        parts.push('Linked SARS VAT expense will be created automatically.');
      }
    } else if (vatEl?.checked && !tax.vatEnabled) {
      parts.push('Enable Auto-VAT in Settings to auto-generate linked VAT expenses.');
    }
    if (tax.incomeTaxReserveBps > 0) {
      const reserve = calculateProvisionalTaxReserve(netCents, tax.incomeTaxReserveBps);
      parts.push(`Provisional tax reserve (${formatBpsPct(tax.incomeTaxReserveBps)}): ${formatZarCents(reserve)}`);
    }
    preview.textContent = parts.join(' | ') || 'No auto-tax linked to this income entry.';
    return;
  }

  const lines: string[] = [];
  if (inputVatEl?.checked && tax.vatEnabled) {
    const vat = calculateVatBreakdown(amountCents, tax.vatRateBps, tax.vatMode);
    lines.push(`Claimable Input VAT (${formatBpsPct(tax.vatRateBps)}): ${formatZarCents(vat.vatCents)}`);
  }
  if (salaryEl?.checked) {
    const pensionCents = tryParseZarCents(pensionEl?.value ?? '0') ?? 0n;
    const paye = calculateSarsPaye(amountCents, pensionCents, tax.includeEmployerSdl);
    lines.push(
      `SARS PAYE: ${formatZarCents(paye.monthlyPayeCents)} | Emp UIF: ${formatZarCents(paye.employeeUifCents)} | Employer UIF${tax.includeEmployerSdl ? '+SDL' : ''}: ${formatZarCents(paye.totalEmployerLeviesCents)} | Net Pay: ${formatZarCents(paye.netTakeHomeCents)} | Total Cost: ${formatZarCents(paye.totalEmployerCostCents)}`,
    );
  }
  preview.textContent = lines.join(' | ') || 'Toggle Input VAT or Salary PAYE for live SARS calculations.';
}

function openTransactionDialog(editTxId: string | null = null): void {
  const dlg = openDialog('tx-dialog');
  if (!dlg) return;
  const dateInput = document.getElementById('tx-date') as HTMLInputElement | null;
  if (dateInput) dateInput.value = `${selectedMonth}-15`;
  const errEl = document.getElementById('tx-errors');
  if (errEl) errEl.textContent = '';
  const txForm = document.getElementById('tx-form') as HTMLFormElement | null;
  const titleEl = document.getElementById('tx-dialog-title');
  const submitBtn = txForm?.querySelector<HTMLButtonElement>('button[type="submit"]');
  const vatEl = document.getElementById('tx-vat-applicable') as HTMLInputElement | null;
  const inputVatEl = document.getElementById('tx-input-vat') as HTMLInputElement | null;
  const salaryEl = document.getElementById('tx-is-salary') as HTMLInputElement | null;
  const pensionEl = document.getElementById('tx-pension') as HTMLInputElement | null;
  const tax = activeWorkspace().taxSettings ?? defaultAutoTaxSettings(activeWorkspace().profile.kind);

  if (editTxId) {
    const tx = vault.transactions.find((t) => t.id === editTxId);
    if (!tx) return;
    if (txForm) txForm.setAttribute('data-edit-tx-action', '');
    const idInput = document.getElementById('tx-id') as HTMLInputElement | null;
    if (idInput) idInput.value = tx.id;
    if (titleEl) titleEl.textContent = 'Edit Ledger Transaction';
    if (submitBtn) submitBtn.textContent = 'Save Changes';
    (document.getElementById('tx-type') as HTMLSelectElement).value = tx.type;
    (document.getElementById('tx-description') as HTMLInputElement).value = tx.description;
    (document.getElementById('tx-amount') as HTMLInputElement).value = formatZar(tx.amountCents);
    (document.getElementById('tx-date') as HTMLInputElement).value = tx.date;
    (document.getElementById('tx-category') as HTMLSelectElement).value = tx.category;
    (document.getElementById('tx-account') as HTMLInputElement).value = tx.account;
    if (vatEl) vatEl.checked = Boolean(tx.vatApplicable);
    if (inputVatEl) inputVatEl.checked = Boolean(tx.inputVatCents && tx.inputVatCents > 0n);
    if (salaryEl) salaryEl.checked = Boolean(tx.isSalaryPayment);
    if (pensionEl) pensionEl.value = tx.preTaxPensionCents && tx.preTaxPensionCents > 0n ? centsToDecimalString(tx.preTaxPensionCents) : '';
  } else {
    // Default to expense for new entries
    if (txForm) txForm.removeAttribute('data-edit-tx-action');
    const idInput = document.getElementById('tx-id') as HTMLInputElement | null;
    if (idInput) idInput.value = '';
    if (titleEl) titleEl.textContent = 'Record Ledger Transaction';
    if (submitBtn) submitBtn.textContent = 'Save Transaction';
    (document.getElementById('tx-type') as HTMLSelectElement).value = 'expense';
    if (vatEl) vatEl.checked = tax.vatEnabled;
    if (inputVatEl) inputVatEl.checked = false;
    if (salaryEl) salaryEl.checked = false;
    if (pensionEl) pensionEl.value = '';
  }
  updateTxTaxPreview();
}

function openSplitDialog(txId: string): void {
  const tx = vault.transactions.find((t) => t.id === txId);
  if (!tx) return;
  openDialog('split-dialog');
  const idEl = document.getElementById('split-tx-id') as HTMLInputElement;
  const subEl = document.getElementById('split-dialog-sub')!;
  const half = tx.amountCents / 2n;
  const rem = tx.amountCents - half;
  idEl.value = tx.id;
  subEl.textContent = `Splitting "${tx.description}" (${formatZar(tx.amountCents)}). Exact cents required.`;
  (document.getElementById('split-cat-1') as HTMLSelectElement).value = tx.category;
  (document.getElementById('split-cat-2') as HTMLSelectElement).value = 'Other';
  (document.getElementById('split-amt-1') as HTMLInputElement).value = centsToDecimalString(half);
  (document.getElementById('split-amt-2') as HTMLInputElement).value = centsToDecimalString(rem);
  document.getElementById('split-errors')!.textContent = '';
}

function openLimitsDialog(): void {
  const container = document.getElementById('limits-fields');
  if (!container) return;
  const map = new Map(vault.limits.map((l) => [l.category, l.limitCents]));
  container.innerHTML = CATEGORIES.filter((c) => c !== 'Income')
    .map(
      (cat) => `
      <div class="field">
        <label for="lim-${escapeHtml(cat)}">${escapeHtml(cat)}</label>
        <input id="lim-${escapeHtml(cat)}" name="${escapeHtml(cat)}" class="input num" value="${centsToDecimalString(map.get(cat) ?? 0n)}" />
      </div>
    `,
    )
    .join('');
  openDialog('limits-dialog');
}

function openBillDialog(editBillId: string | null = null): void {
  const ws = activeWorkspace();
  const dlg = openDialog('bill-dialog');
  if (!dlg) return;
  const billForm = document.getElementById('bill-form') as HTMLFormElement | null;
  const titleEl = document.getElementById('bill-dialog-title');
  const submitBtn = billForm?.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (editBillId) {
    const bill = ws.bills.find((b) => b.id === editBillId);
    if (!bill) return;
    if (billForm) billForm.setAttribute('data-edit-bill-action', '');
    const idInput = document.getElementById('bill-id') as HTMLInputElement | null;
    if (idInput) idInput.value = bill.id;
    if (titleEl) titleEl.textContent = 'Edit Recurring Bill';
    if (submitBtn) submitBtn.textContent = 'Save Changes';
    (document.getElementById('bill-name') as HTMLInputElement).value = bill.name;
    (document.getElementById('bill-amount') as HTMLInputElement).value = formatZar(bill.amountCents);
    (document.getElementById('bill-day') as HTMLInputElement).value = String(bill.dayOfMonth);
    (document.getElementById('bill-category') as HTMLSelectElement).value = bill.category;
    (document.getElementById('bill-frequency') as HTMLSelectElement).value = bill.frequency;
    const autopayInput = document.getElementById('bill-autopay') as HTMLInputElement | null;
    if (autopayInput) {
      autopayInput.checked = bill.autopay;
    }
    (document.getElementById('bill-account') as HTMLInputElement).value = bill.account;
  } else {
    if (billForm) billForm.removeAttribute('data-edit-bill-action');
    const idInput = document.getElementById('bill-id') as HTMLInputElement | null;
    if (idInput) idInput.value = '';
    if (titleEl) titleEl.textContent = 'Add Recurring Bill or Subscription';
    if (submitBtn) submitBtn.textContent = 'Save Bill';
    (document.getElementById('bill-name') as HTMLInputElement).value = 'Recurring Bill';
    (document.getElementById('bill-amount') as HTMLInputElement).value = '';
    (document.getElementById('bill-day') as HTMLInputElement).value = '1';
    (document.getElementById('bill-category') as HTMLSelectElement).value = 'Housing';
    (document.getElementById('bill-frequency') as HTMLSelectElement).value = 'monthly';
    const autopayInput = document.getElementById('bill-autopay') as HTMLInputElement | null;
    if (autopayInput) {
      autopayInput.checked = true;
    }
    (document.getElementById('bill-account') as HTMLInputElement).value = 'Cheque account';
  }
  const errEl = document.getElementById('bill-errors');
  if (errEl) errEl.textContent = '';
}

function openGoalDialog(editGoalId: string | null = null): void {
  const dlg = openDialog('goal-dialog');
  if (!dlg) return;
  const goalForm = document.getElementById('goal-form') as HTMLFormElement | null;
  const titleEl = document.getElementById('goal-dialog-title');
  const submitBtn = goalForm?.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (editGoalId) {
    const ws = activeWorkspace();
    const goal = ws.goals.find((g) => g.id === editGoalId);
    if (!goal) return;
    if (goalForm) goalForm.setAttribute('data-edit-goal-action', '');
    const idInput = document.getElementById('goal-id') as HTMLInputElement | null;
    if (idInput) idInput.value = goal.id;
    if (titleEl) titleEl.textContent = 'Edit Savings / Capital Goal';
    if (submitBtn) submitBtn.textContent = 'Save Changes';
    (document.getElementById('goal-name') as HTMLInputElement).value = goal.name;
    (document.getElementById('goal-target') as HTMLInputElement).value = formatZar(goal.targetCents);
    (document.getElementById('goal-current') as HTMLInputElement).value = formatZar(goal.currentCents);
    (document.getElementById('goal-date') as HTMLInputElement).value = goal.targetDate;
    (document.getElementById('goal-category') as HTMLInputElement).value = goal.category ?? 'Liquidity';
  } else {
    if (goalForm) goalForm.removeAttribute('data-edit-goal-action');
    const idInput = document.getElementById('goal-id') as HTMLInputElement | null;
    if (idInput) idInput.value = '';
    if (titleEl) titleEl.textContent = 'Add Savings / Capital Goal';
    if (submitBtn) submitBtn.textContent = 'Create Goal';
    (document.getElementById('goal-name') as HTMLInputElement).value = '';
    (document.getElementById('goal-target') as HTMLInputElement).value = '';
    (document.getElementById('goal-current') as HTMLInputElement).value = '0.00';
    (document.getElementById('goal-date') as HTMLInputElement).value = '';
    (document.getElementById('goal-category') as HTMLInputElement).value = 'Liquidity';
  }
  const errEl = document.getElementById('goal-errors');
  if (errEl) errEl.textContent = '';
}

function bindDynamicHandlers(): void {
  // PIN lock overlay: trap Tab focus inside the card and never let Escape
  // dismiss the lock. The unlock form is the only way back into the vault.
  const lockOverlay = root.querySelector<HTMLElement>('.lock-overlay');
  lockOverlay?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.key !== 'Tab') return;
    const focusables = Array.from(
      lockOverlay.querySelectorAll<HTMLElement>('input, button, select, textarea, a[href], [tabindex]:not([tabindex="-1"])'),
    ).filter((el) => !el.hasAttribute('disabled'));
    if (focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !lockOverlay.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !lockOverlay.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  });

  // Strict focus trap for native dialogs: wrap Tab at the boundaries so focus
  // never escapes to the document body between cycles (Chromium's native
  // dialog wrap otherwise makes one stop outside the modal).
  root.querySelectorAll<HTMLDialogElement>('dialog').forEach((dlg) => {
    dlg.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab' || !dlg.open) return;
      const focusables = Array.from(
        dlg.querySelectorAll<HTMLElement>('input, button, select, textarea, a[href], [tabindex]:not([tabindex="-1"])'),
      ).filter((el) => !el.hasAttribute('disabled') && el.getClientRects().length > 0);
      if (focusables.length === 0) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement;
      if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    });
});

// Close dialogs on Escape key (not the lock overlay, which traps focus)
root.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const openDialog = root.querySelector<HTMLDialogElement>('dialog[open]');
  if (openDialog && !openDialog.classList.contains('lock-overlay')) {
    openDialog.close();
    e.preventDefault();
  }
});

// Close dialog on backdrop click
root.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  if (target instanceof HTMLDialogElement && target.open && !target.classList.contains('lock-overlay')) {
    target.close();
  }
});

  // Ledger filter bindings
  const searchEl = document.getElementById('ledger-search') as HTMLInputElement | null;
  searchEl?.addEventListener('input', () => {
    filter.query = searchEl.value;
    const pos = searchEl.selectionStart ?? searchEl.value.length;
    renderApp();
    const nextSearch = document.getElementById('ledger-search') as HTMLInputElement | null;
    nextSearch?.focus();
    nextSearch?.setSelectionRange(pos, pos);
  });
  document.getElementById('ledger-type')?.addEventListener('change', (e) => {
    filter.type = (e.target as HTMLSelectElement).value as LedgerFilterState['type'];
    renderApp();
  });
  document.getElementById('ledger-category')?.addEventListener('change', (e) => {
    filter.category = (e.target as HTMLSelectElement).value as LedgerFilterState['category'];
    renderApp();
  });
  document.getElementById('ledger-account')?.addEventListener('change', (e) => {
    filter.account = (e.target as HTMLSelectElement).value;
    renderApp();
  });

  // Inline category re-assignment
  document.querySelectorAll<HTMLSelectElement>('[data-inline-category]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const id = sel.dataset.inlineCategory!;
      const nextCat = sel.value as Category;
      vault.transactions = vault.transactions.map((t) =>
        t.id === id ? { ...t, category: nextCat } : t,
      );
      saveVault();
      showToast(`Category updated to ${nextCat}`);
      renderApp();
    });
  });

  // Workspace dropdown
  document.querySelector<HTMLSelectElement>('[data-workspace-select]')?.addEventListener('change', (e) => {
    const nextId = (e.target as HTMLSelectElement).value;
    switchWorkspace(nextId);
  });

  // Load-shedding stage
  document.querySelector<HTMLSelectElement>('[data-ls-stage]')?.addEventListener('change', (e) => {
    const stage = Number((e.target as HTMLSelectElement).value) as LoadSheddingStage;
    vault.utilities = { ...vault.utilities, loadSheddingStage: stage };
    saveVault();
    renderApp();
  });

  // Forecast stress slider
  document.querySelector<HTMLInputElement>('[data-forecast-stress]')?.addEventListener('input', (e) => {
    expenseDeltaBps = Number((e.target as HTMLInputElement).value) || 0;
    renderApp();
  });

  // File reader for import modal
  document.getElementById('import-file')?.addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ta = document.getElementById('import-payload') as HTMLTextAreaElement | null;
      if (ta) ta.value = String(reader.result ?? '');
    };
    reader.readAsText(file);
  });

  // Forms
  ['tx-type', 'tx-amount', 'tx-vat-applicable', 'tx-input-vat', 'tx-is-salary', 'tx-pension'].forEach((elId) => {
    const el = document.getElementById(elId);
    el?.addEventListener('input', updateTxTaxPreview);
    el?.addEventListener('change', updateTxTaxPreview);
  });

  document.getElementById('tx-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    const fd = new FormData(form);
    const amountCents = tryParseZarCents(String(fd.get('amount') ?? ''));
    const date = String(fd.get('date') ?? '');
    const description = String(fd.get('description') ?? '');
    const errors = validateTransaction({ date, description, amountCents });
    if (errors.length > 0) {
      document.getElementById('tx-errors')!.textContent = errors.join(' ');
      return;
    }
    const txType = String(fd.get('type')) as TransactionType;
    const taxSettings = activeWorkspace().taxSettings ?? defaultAutoTaxSettings(activeWorkspace().profile.kind);
    const vatApplicable = txType === 'income' && fd.get('vatApplicable') === 'on';
    const claimInputVat = txType === 'expense' && fd.get('claimInputVat') === 'on' && taxSettings.vatEnabled && taxSettings.trackInputVat;
    const inputVatCents = claimInputVat
      ? calculateVatBreakdown(amountCents!, taxSettings.vatRateBps, taxSettings.vatMode).vatCents
      : undefined;
    const isSalaryPayment = txType === 'expense' && fd.get('isSalaryPayment') === 'on';
    const preTaxPensionCents = isSalaryPayment
      ? (tryParseZarCents(String(fd.get('preTaxPension') ?? '0')) ?? 0n)
      : undefined;

    const draft = {
      date,
      description,
      category: String(fd.get('category')) as Category,
      type: txType,
      amountCents: amountCents!,
      account: String(fd.get('account') ?? 'Cheque account'),
      vatApplicable,
      vatMode: vatApplicable ? taxSettings.vatMode : undefined,
      vatRateBps: vatApplicable ? taxSettings.vatRateBps : undefined,
      inputVatCents,
      isSalaryPayment,
      preTaxPensionCents,
    };

    if (form.hasAttribute('data-edit-tx-action')) {
      const id = String(fd.get('id') ?? '');
      const updated = createTransaction(draft, id);
      vault.transactions = syncLinkedAutoTaxTransactions(vault.transactions, updated, taxSettings);
      saveVault();
      showToast(`Updated ${updated.description} (${formatZarCents(updated.amountCents)}) & synced linked tax rows.`);
    } else {
      const created = createTransaction(draft);
      vault.transactions = syncLinkedAutoTaxTransactions(vault.transactions, created, taxSettings);
      saveVault();
      const linkedCount = vault.transactions.filter((t) => t.parentTxId === created.id).length;
      showToast(
        linkedCount > 0
          ? `Saved ${created.description} (${formatZarCents(created.amountCents)}) + ${linkedCount} linked SARS tax row(s).`
          : `Saved ${created.description} (${formatZarCents(created.amountCents)})`,
      );
    }
    renderApp();
  });

  document.getElementById('split-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    const txId = String(fd.get('txId') ?? '');
    const orig = vault.transactions.find((t) => t.id === txId);
    if (!orig) return;
    const amt1 = tryParseZarCents(String(fd.get('amt1') ?? ''));
    const amt2 = tryParseZarCents(String(fd.get('amt2') ?? ''));
    if (amt1 === null || amt2 === null) {
      document.getElementById('split-errors')!.textContent = 'Enter valid ZAR amounts for both split lines.';
      return;
    }
    const res = splitTransaction(orig, [
      { category: String(fd.get('cat1')) as Category, amountCents: amt1, note: String(fd.get('note1') ?? '') },
      { category: String(fd.get('cat2')) as Category, amountCents: amt2, note: String(fd.get('note2') ?? '') },
    ]);
    if (!res.ok) {
      document.getElementById('split-errors')!.textContent = res.error;
      return;
    }
    vault.transactions = vault.transactions.flatMap((t) => (t.id === txId ? res.transactions : [t]));
    saveVault();
    showToast('Transaction split applied with exact cent conservation.');
    renderApp();
  });

  document.getElementById('limits-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    const nextLimits: BudgetLimit[] = [];
    for (const cat of CATEGORIES.filter((c) => c !== 'Income')) {
      const cents = tryParseZarCents(String(fd.get(cat) ?? '0')) ?? 0n;
      if (cents > 0n) nextLimits.push({ category: cat, limitCents: cents });
    }
    vault.limits = nextLimits;
    saveVault();
    showToast('Monthly category limits updated.');
    renderApp();
  });

  document.getElementById('goal-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    const fd = new FormData(form);
    const targetCents = tryParseZarCents(String(fd.get('target') ?? ''));
    const currentCents = tryParseZarCents(String(fd.get('current') ?? '0')) ?? 0n;
    if (!targetCents || targetCents <= 0n) {
      document.getElementById('goal-errors')!.textContent = 'Target must be greater than R 0.00.';
      return;
    }
    if (form.hasAttribute('data-edit-goal-action')) {
      const id = String(fd.get('id') ?? '');
      updateActiveWorkspace((ws) => ({
        ...ws,
        goals: updateGoalById(ws.goals, id, {
          name: String(fd.get('name')).trim(),
          targetCents,
          currentCents,
          targetDate: String(fd.get('targetDate')),
          category: String(fd.get('category')).trim(),
        }),
      }));
      saveMeta();
      showToast(`Updated goal ${String(fd.get('name')).trim()}`);
    } else {
      updateActiveWorkspace((ws) => ({
        ...ws,
        goals: [
          ...ws.goals,
          {
            id: `goal-${Date.now().toString(36)}`,
            name: String(fd.get('name') ?? 'Capital Goal').trim(),
            targetCents,
            currentCents,
            targetDate: String(fd.get('targetDate') ?? ''),
            category: String(fd.get('category') ?? 'Liquidity').trim(),
          },
        ],
      }));
      saveMeta();
      showToast('Capital goal created.');
    }
    renderApp();
  });

  document.getElementById('bill-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    const fd = new FormData(form);
    const amountCents = tryParseZarCents(String(fd.get('amount') ?? ''));
    if (!amountCents || amountCents <= 0n) {
      document.getElementById('bill-errors')!.textContent = 'Amount must be greater than R 0.00.';
      return;
    }
    if (form.hasAttribute('data-edit-bill-action')) {
      const id = String(fd.get('id') ?? '');
      updateActiveWorkspace((ws) => ({
        ...ws,
        bills: updateBillById(ws.bills, id, {
          name: String(fd.get('name') ?? 'Recurring Bill').trim(),
          category: String(fd.get('category')) as Category,
          amountCents,
          dayOfMonth: Math.max(1, Math.min(28, Number(fd.get('dayOfMonth')) || 1)),
          account: String(fd.get('account') ?? 'Cheque account').trim(),
          frequency: String(fd.get('frequency') ?? 'monthly') as BillFrequency,
          autopay: fd.get('autopay') !== null,
          lastPaidMonth: ws.bills.find((b) => b.id === id)?.lastPaidMonth ?? null,
        }),
      }));
      showToast(`Updated bill ${String(fd.get('name')).trim()}`);
    } else {
      updateActiveWorkspace((ws) => ({
        ...ws,
        bills: [
          ...ws.bills,
          {
            id: `bill-${Date.now().toString(36)}`,
            name: String(fd.get('name') ?? 'Recurring Bill').trim(),
            category: String(fd.get('category')) as Category,
            amountCents,
            dayOfMonth: Math.max(1, Math.min(28, Number(fd.get('dayOfMonth')) || 1)),
            account: String(fd.get('account') ?? 'Cheque account').trim(),
            frequency: String(fd.get('frequency') ?? 'monthly') as BillFrequency,
            autopay: fd.get('autopay') !== null,
            lastPaidMonth: null,
          },
        ],
      }));
      showToast('Recurring obligation added.');
    }
    saveMeta();
    renderApp();
  });

  document.getElementById('workspace-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    const id = `ws-${Date.now().toString(36)}`;
    const nextWs: WorkspaceExtension = {
      profile: {
        id,
        name: String(fd.get('name') ?? 'New Workspace').trim(),
        kind: String(fd.get('kind') ?? 'household') as WorkspaceKind,
        currency: 'ZAR',
        openingBalanceCents: tryParseZarCents(String(fd.get('opening') ?? '0')) ?? 0n,
        assetsCents: tryParseZarCents(String(fd.get('assets') ?? '0')) ?? 0n,
        liabilitiesCents: tryParseZarCents(String(fd.get('liabilities') ?? '0')) ?? 0n,
      },
      goals: [],
      bills: [],
      onboardingDone: true,
      taxSettings: defaultAutoTaxSettings(String(fd.get('kind') ?? 'household') as WorkspaceKind),
    };
    meta = {
      ...meta,
      activeWorkspaceId: id,
      workspaces: [...meta.workspaces, nextWs],
    };
    vault = createSeedLedger();
    saveMeta();
    saveVault();
    showToast(`Switched to new workspace: ${nextWs.profile.name}`);
    renderApp();
  });

  document.getElementById('import-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    const format = String(fd.get('format') ?? 'csv');
    const payload = String(fd.get('payload') ?? '').trim();
    const errEl = document.getElementById('import-errors')!;
    if (!payload) {
      errEl.textContent = 'Paste a payload or choose a file first.';
      return;
    }
    if (format === 'json') {
      const res = parseVaultFromJson(payload, vault.utilities);
      if (!res.ok) {
        errEl.textContent = res.errors.join(' ');
        return;
      }
      vault = res.state;
      saveVault();
      (document.getElementById('import-dialog') as HTMLDialogElement | null)?.close();
      showToast('Vault restored from checksum-verified JSON.');
      announce('Vault restored from checksum-verified JSON backup.');
      renderApp();
      return;
    }
    if (format === 'ofx') {
      const res = importTransactionsFromOfx(payload);
      if (!res.ok) {
        errEl.textContent = res.error;
        return;
      }
      const merged = mergeImportedTransactions(vault.transactions, res.transactions);
      vault.transactions = merged.transactions;
      saveVault();
      (document.getElementById('import-dialog') as HTMLDialogElement | null)?.close();
      const added = res.transactions.length - merged.duplicatesSkipped;
      showToast(`Imported ${added} OFX transactions.${merged.duplicatesSkipped > 0 ? ` Skipped ${merged.duplicatesSkipped} duplicate IDs.` : ''}`);
      renderApp();
      return;
    }
    const res = importTransactionsFromCsv(payload);
    if (!res.ok) {
      errEl.textContent = res.errors.join(' ');
      return;
    }
    const merged = mergeImportedTransactions(vault.transactions, res.transactions);
    vault.transactions = merged.transactions;
    saveVault();
    (document.getElementById('import-dialog') as HTMLDialogElement | null)?.close();
    const added = res.transactions.length - merged.duplicatesSkipped;
    showToast(`Imported ${added} CSV transactions.${merged.duplicatesSkipped > 0 ? ` Skipped ${merged.duplicatesSkipped} duplicate IDs.` : ''}`);
    renderApp();
  });

  document.getElementById('stokvel-member-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    vault.stokvel = {
      ...vault.stokvel,
      members: addStokvelMember(vault.stokvel.members, {
        name: String(fd.get('name') ?? ''),
        phone: String(fd.get('phone') ?? ''),
      }),
    };
    saveVault();
    showToast('Stokvel member added to rotation.');
    renderApp();
  });

  document.getElementById('topup-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    const amountCents = tryParseZarCents(String(fd.get('amount') ?? ''));
    if (!amountCents || amountCents <= 0n) return;
    const created = createPrepaidTopUp(vault.utilities, {
      date: String(fd.get('date') ?? `${selectedMonth}-15`),
      amountCents,
      tokenLast4: String(fd.get('tokenLast4') ?? '0000'),
    });
    vault.utilities = {
      ...vault.utilities,
      topUps: [created, ...vault.utilities.topUps],
    };
    saveVault();
    showToast('Prepaid electricity top-up recorded.');
    renderApp();
  });

  document.getElementById('tax-settings-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    const vatRatePct = Number(fd.get('vatRatePct') ?? 15);
    const incomeTaxReservePct = Number(fd.get('incomeTaxReservePct') ?? 0);
    const vatMode: VatMode = String(fd.get('vatMode')) === 'exclusive' ? 'exclusive' : 'inclusive';
    const nextTaxSettings = {
      vatEnabled: fd.get('vatEnabled') === 'on',
      vatRateBps: clampBps(vatRatePct * 100, 5000),
      vatMode,
      autoCreateVatExpense: fd.get('autoCreateVatExpense') === 'on',
      trackInputVat: fd.get('trackInputVat') === 'on',
      incomeTaxReserveBps: clampBps(incomeTaxReservePct * 100, 5000),
      payeCalculatorEnabled: fd.get('payeCalculatorEnabled') === 'on',
      includeEmployerSdl: fd.get('includeEmployerSdl') === 'on',
    };
    updateActiveWorkspace((ws) => ({ ...ws, taxSettings: nextTaxSettings }));
    saveMeta();
    bannerMessage = {
      tone: 'success',
      text: `Auto-Tax rules saved (${nextTaxSettings.vatEnabled ? `VAT ${formatBpsPct(nextTaxSettings.vatRateBps)} ${vatMode}` : 'VAT off'}, reserve ${formatBpsPct(nextTaxSettings.incomeTaxReserveBps)}).`,
    };
    renderApp();
  });

  document.getElementById('pin-settings-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    const pin = String(fd.get('pin') ?? '').trim();
    const idleMinutes = Math.max(1, Number(fd.get('idleMinutes')) || 15);
    if (pin.length > 0 && !/^\d{4,6}$/.test(pin)) {
      bannerMessage = { tone: 'error', text: 'PIN must be 4 to 6 numeric digits.' };
      renderApp();
      return;
    }
    meta = {
      ...meta,
      pinLock: {
        enabled: pin.length > 0 ? true : meta.pinLock.enabled,
        pinHash: pin.length > 0 ? hashPinOffline(pin) : meta.pinLock.pinHash,
        idleMinutes,
      },
    };
    saveMeta();
    bannerMessage = { tone: 'success', text: 'Session PIN lock policy updated.' };
    renderApp();
  });

  document.getElementById('account-profile-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    const name = String(fd.get('name') ?? '').trim();
    const email = String(fd.get('email') ?? '').trim().toLowerCase();
    const entityType = String(fd.get('entityType') ?? 'Household');
    if (!name || !email.includes('@')) {
      const fb = document.getElementById('account-feedback');
      if (fb) fb.textContent = 'Enter a valid name and email address.';
      return;
    }
    const now = new Date().toISOString();
    userAccount = userAccount
      ? { ...userAccount, name, email, entityType, updatedAt: now }
      : { id: `tr-${Date.now()}`, name, email, entityType, consentPopia: true, createdAt: now, updatedAt: now };
    saveTreasuryAccount(userAccount);
    (document.getElementById('account-dialog') as HTMLDialogElement | null)?.close();
    showToast('Treasury account saved locally.');
    renderApp();
  });

  document.getElementById('account-delete-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    const confirm = String(fd.get('confirm') ?? '').trim();
    if (confirm !== 'DELETE') {
      const fb = document.getElementById('account-feedback');
      if (fb) fb.textContent = 'Type DELETE in uppercase to confirm account erasure.';
      return;
    }
    userAccount = null;
    saveTreasuryAccount(null);
    (document.getElementById('account-dialog') as HTMLDialogElement | null)?.close();
    showToast('Account permanently deleted under POPIA Section 24.');
    renderApp();
  });

  document.getElementById('pin-unlock-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget as HTMLFormElement);
    const pin = String(fd.get('pin') ?? '');
    if (verifyPinOffline(pin, meta.pinLock.pinHash)) {
      isLocked = false;
      lastActivityAt = Date.now();
      showToast('Treasury vault unlocked.');
      renderApp();
    } else {
      document.getElementById('unlock-error')!.textContent = 'Incorrect PIN. Try again.';
    }
  });
}

function switchWorkspace(nextId: string): void {
  if (!meta.workspaces.some((w) => w.profile.id === nextId)) return;
  meta = { ...meta, activeWorkspaceId: nextId };
  vault = loadVaultForWorkspace(nextId);
  saveMeta();
  showToast(`Active workspace: ${activeWorkspace().profile.name}`);
  announce(`Active workspace: ${activeWorkspace().profile.name}`);
  renderApp();
}

// Delegated Click Handler
root.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>(
    'button, [data-nav-target], [data-theme-choice]',
  );
  if (!target) return;

  if (target.dataset.navTarget) {
    activeRoute = target.dataset.navTarget as RouteId;
    renderApp();
    announce(`${ROUTES.find((r) => r.id === activeRoute)?.label ?? activeRoute} view`);
    return;
  }
  if (target.dataset.themeChoice) {
    const choice = target.dataset.themeChoice;
    if (choice && isThemeId(choice)) {
      applyTheme(choice);
      renderApp();
      announce(`${THEME_LABELS[choice]} theme applied`);
    }
    return;
  }
  if (target.hasAttribute('data-toggle-sidebar')) {
    sidebarCollapsed = !sidebarCollapsed;
    renderApp();
    return;
  }
  if (target.dataset.month) {
    selectedMonth = shiftMonth(selectedMonth, Number(target.dataset.month));
    renderApp();
    announce(`Showing ${monthLabel(selectedMonth)}`);
    return;
  }
  if (target.hasAttribute('data-add-tx')) {
    openTransactionDialog();
    return;
  }
  if (target.dataset.splitTx) {
    openSplitDialog(target.dataset.splitTx);
    return;
  }
  if (target.dataset.deleteTx) {
    const id = target.dataset.deleteTx;
    const res = deleteTransactionWithLinkedTax(vault.transactions, id);
    vault.transactions = res.transactions;
    saveVault();
    showToast(
      res.removedLinkedCount > 0
        ? `Transaction and ${res.removedLinkedCount} linked tax row(s) removed.`
        : 'Transaction removed.',
    );
    renderApp();
    return;
  }
  if (target.dataset.editTx) {
    const id = target.dataset.editTx;
    openTransactionDialog(id);
    return;
  }
  if (target.dataset.deleteGoal) {
    const id = target.dataset.deleteGoal;
    updateActiveWorkspace((ws) => ({ ...ws, goals: deleteGoalById(ws.goals, id) }));
    saveMeta();
    showToast('Goal deleted.');
    renderApp();
    return;
  }
  if (target.dataset.editGoal) {
    const id = target.dataset.editGoal;
    openGoalDialog(id);
    return;
  }
  if (target.hasAttribute('data-open-limits')) {
    openLimitsDialog();
    return;
  }
  if (target.hasAttribute('data-open-goal')) {
    openDialog('goal-dialog');
    return;
  }
  if (target.dataset.goalTopup) {
    const ws = activeWorkspace();
    const goal = ws.goals.find((g) => g.id === target.dataset.goalTopup);
    if (goal) {
      const idx = ws.goals.indexOf(goal);
      ws.goals[idx] = { ...goal, currentCents: goal.currentCents + 100_000n };
      saveMeta();
      showToast(`Allocated R 1 000.00 to ${goal.name}`);
      renderApp();
    }
    return;
  }
  if (target.hasAttribute('data-open-bill')) {
    openDialog('bill-dialog');
    return;
  }
  if (target.dataset.payBill) {
    const ws = activeWorkspace();
    const idx = ws.bills.findIndex((b) => b.id === target.dataset.payBill);
    if (idx >= 0) {
      const bill = ws.bills[idx]!;
      ws.bills[idx] = { ...bill, lastPaidMonth: selectedMonth };
      const tx = createTransaction({
        date: `${selectedMonth}-${String(Math.min(28, bill.dayOfMonth)).padStart(2, '0')}`,
        description: `Bill Paid: ${bill.name}`,
        category: bill.category,
        type: 'expense',
        amountCents: bill.amountCents,
        account: bill.account,
      });
      vault.transactions = [tx, ...vault.transactions];
      saveMeta();
      saveVault();
      showToast(`Marked "${bill.name}" paid and posted to ledger.`);
      renderApp();
    }
    return;
  }
  if (target.dataset.deleteBill) {
    const ws = activeWorkspace();
    const idx = ws.bills.findIndex((b) => b.id === target.dataset.deleteBill);
    if (idx >= 0) {
      ws.bills.splice(idx, 1);
      saveMeta();
      showToast('Recurring bill removed.');
      renderApp();
    }
    return;
  }
  if (target.dataset.editBill) {
    const id = target.dataset.editBill;
    openBillDialog(id);
    return;
  }
  if (target.hasAttribute('data-open-workspace')) {
    openDialog('workspace-dialog');
    return;
  }
  if (target.dataset.switchWorkspace) {
    switchWorkspace(target.dataset.switchWorkspace);
    return;
  }
  if (target.hasAttribute('data-open-import')) {
    openDialog('import-dialog');
    return;
  }
  if (target.hasAttribute('data-export-csv')) {
    downloadFile(
      `pycentric-ledger-${activeWorkspace().profile.id}.csv`,
      exportTransactionsToCsv(vault.transactions),
      'text/csv;charset=utf-8',
    );
    showToast('Exported CSV ledger.');
    return;
  }
  if (target.hasAttribute('data-export-ofx')) {
    downloadFile(
      `pycentric-statement-${activeWorkspace().profile.id}.ofx`,
      exportTransactionsToOfx(vault.transactions, activeWorkspace().profile.name),
      'application/x-ofx',
    );
    showToast('Exported OFX bank statement.');
    return;
  }
  if (target.hasAttribute('data-export-json')) {
    downloadFile(
      `pycentric-vault-${activeWorkspace().profile.id}.json`,
      serializeVaultToJson(vault),
      'application/json',
    );
    showToast('Downloaded checksum-verified Vault JSON.');
    return;
  }
  if (target.hasAttribute('data-open-stokvel-member')) {
    openDialog('stokvel-member-dialog');
    return;
  }
  if (target.dataset.stokvelMarkPaid) {
    vault.stokvel = {
      ...vault.stokvel,
      contributions: upsertContribution(vault.stokvel.contributions, {
        memberId: target.dataset.stokvelMarkPaid,
        month: selectedMonth,
        amountCents: vault.stokvel.monthlyTargetCents,
      }),
    };
    saveVault();
    showToast('Stokvel contribution recorded.');
    renderApp();
    return;
  }
  if (target.dataset.stokvelMoveUp) {
    vault.stokvel = {
      ...vault.stokvel,
      members: moveMemberRotation(vault.stokvel.members, target.dataset.stokvelMoveUp, -1),
    };
    saveVault();
    renderApp();
    return;
  }
  if (target.dataset.deleteStokvelMember) {
    const id = target.dataset.deleteStokvelMember;
    vault.stokvel = { ...vault.stokvel, members: vault.stokvel.members.filter((m) => m.id !== id) };
    saveVault();
    showToast('Stokvel member removed.');
    renderApp();
    return;
  }
  if (target.dataset.deleteTopUp || target.dataset.deleteTopup) {
    const id = target.dataset.deleteTopUp || target.dataset.deleteTopup;
    vault.utilities = { ...vault.utilities, topUps: vault.utilities.topUps.filter((t) => t.id !== id) };
    saveVault();
    showToast('Prepaid top-up removed.');
    renderApp();
    return;
  }
  if (target.dataset.toggleCalm) {
    calmMode = !calmMode;
    const val = calmMode ? 'on' : 'off';
    document.documentElement.dataset.calm = val;
    localStorage.setItem('pycentric_calm_mode', val);
    renderApp();
    return;
  }
  if (target.hasAttribute('data-record-stokvel-payout')) {
    const summary = summarizeStokvel(vault.stokvel, selectedMonth);
    if (summary.nextRecipient) {
      vault.stokvel = {
        ...vault.stokvel,
        payouts: recordStokvelPayout(vault.stokvel.payouts ?? [], {
          month: selectedMonth,
          memberId: summary.nextRecipient.id,
          amountCents: summary.expectedMonthlyPotCents,
          reference: `Cycle ${selectedMonth} EFT`,
        }),
      };
      saveVault();
      showToast(`Recorded payout to ${summary.nextRecipient.name}.`);
      renderApp();
    }
    return;
  }
  if (target.hasAttribute('data-open-topup')) {
    const dlg = openDialog('topup-dialog');
    if (dlg) {
      const dateEl = document.getElementById('tu-date') as HTMLInputElement | null;
      if (dateEl) dateEl.value = `${selectedMonth}-15`;
    }
    return;
  }
  if (target.hasAttribute('data-open-shortcuts')) {
    openDialog('shortcuts-dialog');
    return;
  }
  if (target.hasAttribute('data-open-account')) {
    openDialog('account-dialog');
    return;
  }
  if (target.hasAttribute('data-open-onboarding')) {
    openDialog('onboarding-dialog');
    return;
  }
  if (target.hasAttribute('data-complete-onboarding')) {
    const dlg = document.getElementById('onboarding-dialog') as HTMLDialogElement | null;
    dlg?.close();
    showToast('Treasury workspace ready.');
    return;
  }
  if (target.hasAttribute('data-lock-now')) {
    if (meta.pinLock.enabled && meta.pinLock.pinHash) {
      isLocked = true;
      renderApp();
    }
    return;
  }
  if (target.hasAttribute('data-disable-pin')) {
    meta = { ...meta, pinLock: { ...meta.pinLock, enabled: false, pinHash: null } };
    isLocked = false;
    saveMeta();
    showToast('PIN lock disabled.');
    renderApp();
    return;
  }
  if (target.hasAttribute('data-reset-demo')) {
    vault = createSeedLedger();
    saveVault();
    showToast('Demo ledger reset for current workspace.');
    renderApp();
    return;
  }
  if (target.hasAttribute('data-dismiss-banner')) {
    bannerMessage = null;
    renderApp();
    return;
  }
  if (target.hasAttribute('data-sa-load-sample')) {
    const sel = document.getElementById('sa-stmt-bank') as HTMLSelectElement | null;
    const bank = (sel?.value ?? statementState.sampleBank) as SouthAfricanBank;
    statementState = loadSampleBankIntoState(statementState, bank);
    renderApp();
    showToast(`Loaded ${bank} sample CSV offline.`);
    return;
  }
  if (target.hasAttribute('data-sa-analyze')) {
    const input = document.getElementById('sa-stmt-input') as HTMLTextAreaElement | null;
    const raw = input?.value ?? '';
    if (!raw.trim()) {
      statementState = { ...statementState, lastNotice: 'Paste or upload a CSV/OFX bank statement first.' };
      renderApp();
      return;
    }
    statementState = loadStatementFromText(statementState, raw, statementState.filename || 'pasted-statement.csv');
    renderApp();
    showToast('Analyzed statement 100% locally.');
    return;
  }
  if (target.hasAttribute('data-sa-import-budget')) {
    const incoming = convertStatementTxToLedgerTx(statementState.transactions, statementState.accounts);
    const merged = mergeImportedTransactions(vault.transactions, incoming);
    const addedCount = incoming.length - merged.duplicatesSkipped;
    vault.transactions = merged.transactions;
    saveVault();
    statementState = {
      ...statementState,
      lastNotice: `Imported ${addedCount} new transaction(s) into local workspace budget (${merged.duplicatesSkipped} duplicate(s) skipped).`,
    };
    renderApp();
    showToast(`Imported ${addedCount} transaction(s) to budget.`);
    return;
  }
  if (target.hasAttribute('data-sa-export-csv')) {
    const csv = buildExportCsvFromAnalyzer(statementState);
    downloadFile('budget-app-sa-statement-ledger.csv', csv, 'text/csv;charset=utf-8');
    showToast('Exported formula-safe SA statement CSV.');
    return;
  }
  if (target.hasAttribute('data-close-dialog')) {
    target.closest('dialog')?.close();
  }
});

root.addEventListener('change', (event) => {
  const target = event.target as HTMLInputElement | null;
  if (!target || target.id !== 'sa-stmt-file') return;
  const file = target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const text = typeof reader.result === 'string' ? reader.result : '';
    statementState = loadStatementFromText(statementState, text, file.name);
    renderApp();
    showToast(`Loaded ${file.name} offline.`);
  };
  reader.readAsText(file);
});

// Global Keyboard Shortcuts
window.addEventListener('keydown', (e) => {
  if (isLocked) return;
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  if (e.key === 'n' || e.key === 'N') {
    e.preventDefault();
    openTransactionDialog();
  } else if (e.key === '/') {
    e.preventDefault();
    activeRoute = 'ledger';
    renderApp();
    document.getElementById('ledger-search')?.focus();
  } else if (e.key === '?') {
    e.preventDefault();
    openDialog('shortcuts-dialog');
  } else if ((e.key === 'l' || e.key === 'L') && meta.pinLock.enabled) {
    e.preventDefault();
    isLocked = true;
    renderApp();
  } else if (e.key >= '1' && e.key <= '7') {
    const idx = Number(e.key) - 1;
    if (ROUTES[idx]) {
      activeRoute = ROUTES[idx]!.id;
      renderApp();
      announce(`${ROUTES[idx]!.label} view`);
    }
  }
});

// Idle auto-lock: honour the configured PIN policy timeout entirely offline.
function noteActivity(): void {
  lastActivityAt = Date.now();
}
window.addEventListener('pointerdown', noteActivity, { passive: true });
window.addEventListener('touchstart', noteActivity, { passive: true });
window.addEventListener('keydown', noteActivity);
window.setInterval(() => {
  if (isLocked || !meta.pinLock.enabled || !meta.pinLock.pinHash) return;
  if (Date.now() - lastActivityAt >= meta.pinLock.idleMinutes * 60_000) {
    isLocked = true;
    renderApp();
    announce('Treasury vault auto-locked after idle timeout.');
  }
}, 15_000);

renderApp();
initSplashDismissal();
