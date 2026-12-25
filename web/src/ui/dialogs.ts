import { CATEGORIES } from '../domain/ledger.ts';
import { escapeHtml } from './format.ts';

const CAT_OPTIONS = CATEGORIES.map(
  (c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`,
).join('');

export function renderDialogsHtml(): string {
  return `
  <dialog id="tx-dialog" aria-labelledby="tx-dialog-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="tx-dialog-title">Record Ledger Transaction</h2>
          <p class="field-hint">All values are stored in exact integer ZAR cents.</p>
        </div>
        <button type="button" class="btn icon-only sm" data-close-dialog aria-label="Close">X</button>
      </div>
      <form id="tx-form" class="form-stack">
        <input type="hidden" id="tx-id" name="id" />
        <div class="form-grid-2">
          <div class="field">
            <label for="tx-type">Type</label>
            <select id="tx-type" name="type" class="select">
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>
          </div>
          <div class="field">
            <label for="tx-date">Date</label>
            <input id="tx-date" name="date" type="date" class="input num" required />
          </div>
        </div>
        <div class="field">
          <label for="tx-description">Description</label>
          <input id="tx-description" name="description" class="input" required maxlength="120" placeholder="e.g. Woolworths Treasury Provisions" />
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label for="tx-amount">Amount (ZAR)</label>
            <input id="tx-amount" name="amount" class="input num" inputmode="decimal" required placeholder="1250.00" />
          </div>
          <div class="field">
            <label for="tx-category">Category</label>
            <select id="tx-category" name="category" class="select">${CAT_OPTIONS}</select>
          </div>
        </div>
        <div class="field">
          <label for="tx-account">Account</label>
          <input id="tx-account" name="account" class="input" maxlength="60" value="Cheque account" />
        </div>
        <div id="tx-tax-section" class="form-stack" style="padding:12px;border:1px solid var(--border);border-radius:10px;background:var(--surface-2, transparent);">
          <div id="tx-income-tax-controls">
            <label style="display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;">
              <input type="checkbox" id="tx-vat-applicable" name="vatApplicable" />
              <span>VAT Applicable (auto-create linked SARS VAT expense)</span>
            </label>
          </div>
          <div id="tx-expense-tax-controls">
            <label style="display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;">
              <input type="checkbox" id="tx-input-vat" name="claimInputVat" />
              <span>Claim Input VAT credit (reduces Net VAT Payable)</span>
            </label>
            <label style="display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;">
              <input type="checkbox" id="tx-is-salary" name="isSalaryPayment" />
              <span>Business Salary Payment (SARS PAYE / UIF / SDL Calculator)</span>
            </label>
            <div class="field" id="tx-pension-wrap" style="display:none;margin-top:6px;">
              <label for="tx-pension">Pre-Tax Pension / RA Deduction (ZAR, optional)</label>
              <input id="tx-pension" name="preTaxPension" class="input num" inputmode="decimal" placeholder="0.00" />
            </div>
          </div>
          <div id="tx-tax-preview" aria-live="polite" style="font-size:0.82rem;color:var(--text-secondary);"></div>
        </div>
        <div class="form-error" id="tx-errors" role="alert"></div>
        <div class="dialog-actions">
          <button type="button" class="btn" data-close-dialog>Cancel</button>
          <button type="submit" class="btn primary" data-edit-tx-action>Save Transaction</button>
        </div>
      </form>
    </div>
  </dialog>

  <dialog id="split-dialog" aria-labelledby="split-dialog-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="split-dialog-title">Split Transaction</h2>
          <p class="field-hint" id="split-dialog-sub">Exact integer cent conservation enforced.</p>
        </div>
        <button type="button" class="btn icon-only sm" data-close-dialog aria-label="Close">X</button>
      </div>
      <form id="split-form" class="form-stack">
        <input type="hidden" id="split-tx-id" name="txId" />
        <div class="form-grid-2">
          <div class="field">
            <label for="split-cat-1">Split 1 Category</label>
            <select id="split-cat-1" name="cat1" class="select">${CAT_OPTIONS}</select>
          </div>
          <div class="field">
            <label for="split-amt-1">Split 1 Amount (ZAR)</label>
            <input id="split-amt-1" name="amt1" class="input num" inputmode="decimal" required />
          </div>
        </div>
        <div class="field">
          <label for="split-note-1">Split 1 Note</label>
          <input id="split-note-1" name="note1" class="input" placeholder="e.g. Core allocation" />
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label for="split-cat-2">Split 2 Category</label>
            <select id="split-cat-2" name="cat2" class="select">${CAT_OPTIONS}</select>
          </div>
          <div class="field">
            <label for="split-amt-2">Split 2 Amount (ZAR)</label>
            <input id="split-amt-2" name="amt2" class="input num" inputmode="decimal" required />
          </div>
        </div>
        <div class="field">
          <label for="split-note-2">Split 2 Note</label>
          <input id="split-note-2" name="note2" class="input" placeholder="e.g. Secondary line" />
        </div>
        <div class="form-error" id="split-errors" role="alert"></div>
        <div class="dialog-actions">
          <button type="button" class="btn" data-close-dialog>Cancel</button>
          <button type="submit" class="btn primary">Apply Split</button>
        </div>
      </form>
    </div>
  </dialog>

  <dialog id="limits-dialog" aria-labelledby="limits-dialog-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="limits-dialog-title">Monthly Category Limits</h2>
          <p class="field-hint">Set monthly ZAR caps per expense envelope.</p>
        </div>
        <button type="button" class="btn icon-only sm" data-close-dialog aria-label="Close">X</button>
      </div>
      <form id="limits-form" class="form-stack">
        <div id="limits-fields" class="form-grid-2"></div>
        <div class="dialog-actions">
          <button type="button" class="btn" data-close-dialog>Cancel</button>
          <button type="submit" class="btn primary">Save Limits</button>
        </div>
      </form>
    </div>
  </dialog>

  <dialog id="goal-dialog" aria-labelledby="goal-dialog-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="goal-dialog-title">Add Savings / Capital Goal</h2>
          <p class="field-hint">Track dedicated treasury reserves in ZAR cents.</p>
        </div>
        <button type="button" class="btn icon-only sm" data-close-dialog aria-label="Close">X</button>
      </div>
      <form id="goal-form" class="form-stack">
        <input type="hidden" id="goal-id" name="id" />
        <div class="field">
          <label for="goal-name">Goal Name</label>
          <input id="goal-name" name="name" class="input" required placeholder="e.g. Tax Reserve Vault" />
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label for="goal-target">Target Amount (ZAR)</label>
            <input id="goal-target" name="target" class="input num" inputmode="decimal" required placeholder="50000.00" />
          </div>
          <div class="field">
            <label for="goal-current">Current Funded (ZAR)</label>
            <input id="goal-current" name="current" class="input num" inputmode="decimal" value="0.00" />
          </div>
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label for="goal-date">Target Date</label>
            <input id="goal-date" name="targetDate" type="date" class="input num" required />
          </div>
          <div class="field">
            <label for="goal-category">Sleeve</label>
            <input id="goal-category" name="category" class="input" value="Liquidity" />
          </div>
        </div>
        <div class="form-error" id="goal-errors" role="alert"></div>
        <div class="dialog-actions">
          <button type="button" class="btn" data-close-dialog>Cancel</button>
          <button type="submit" class="btn primary" data-edit-goal-action>Create Goal</button>
        </div>
      </form>
    </div>
  </dialog>

  <dialog id="bill-dialog" aria-labelledby="bill-dialog-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="bill-dialog-title">Add Recurring Bill or Subscription</h2>
          <p class="field-hint">Automatically feeds the calendar and 6-month forecast.</p>
        </div>
        <button type="button" class="btn icon-only sm" data-close-dialog aria-label="Close">X</button>
      </div>
      <form id="bill-form" class="form-stack">
        <input type="hidden" id="bill-id" name="id" />
        <div class="field">
          <label for="bill-name">Obligation Name</label>
          <input id="bill-name" name="name" class="input" required placeholder="e.g. Fibre Connectivity" />
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label for="bill-amount">Amount (ZAR)</label>
            <input id="bill-amount" name="amount" class="input num" inputmode="decimal" required placeholder="999.00" />
          </div>
          <div class="field">
            <label for="bill-day">Due Day (1-28)</label>
            <input id="bill-day" name="dayOfMonth" type="number" min="1" max="28" value="1" class="input num" required />
          </div>
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label for="bill-category">Category</label>
            <select id="bill-category" name="category" class="select">${CAT_OPTIONS}</select>
          </div>
          <div class="field">
            <label for="bill-frequency">Frequency</label>
            <select id="bill-frequency" name="frequency" class="select">
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="annual">Annual</option>
            </select>
          </div>
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label for="bill-account">Account</label>
            <input id="bill-account" name="account" class="input" value="Cheque account" />
          </div>
          <div class="field" style="justify-content:flex-end;">
            <label><input type="checkbox" name="autopay" checked /> Autopay / Debit Order</label>
          </div>
        </div>
        <div class="form-error" id="bill-errors" role="alert"></div>
        <div class="dialog-actions">
          <button type="button" class="btn" data-close-dialog>Cancel</button>
          <button type="submit" class="btn primary">Save Bill</button>
        </div>
      </form>
    </div>
  </dialog>

  <dialog id="workspace-dialog" aria-labelledby="workspace-dialog-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="workspace-dialog-title">Create Treasury Workspace</h2>
          <p class="field-hint">Segregate Household, Business, or Trust books locally.</p>
        </div>
        <button type="button" class="btn icon-only sm" data-close-dialog aria-label="Close">X</button>
      </div>
      <form id="workspace-form" class="form-stack">
        <div class="form-grid-2">
          <div class="field">
            <label for="ws-name">Workspace Name</label>
            <input id="ws-name" name="name" class="input" required placeholder="e.g. Family Trust" />
          </div>
          <div class="field">
            <label for="ws-kind">Entity Kind</label>
            <select id="ws-kind" name="kind" class="select">
              <option value="household">Household</option>
              <option value="business">Business</option>
              <option value="trust">Trust</option>
            </select>
          </div>
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label for="ws-opening">Opening Liquid Cash (ZAR)</label>
            <input id="ws-opening" name="opening" class="input num" value="50000.00" />
          </div>
          <div class="field">
            <label for="ws-assets">Total Fixed Assets (ZAR)</label>
            <input id="ws-assets" name="assets" class="input num" value="250000.00" />
          </div>
        </div>
        <div class="field">
          <label for="ws-liabilities">Total Liabilities (ZAR)</label>
          <input id="ws-liabilities" name="liabilities" class="input num" value="0.00" />
        </div>
        <div class="dialog-actions">
          <button type="button" class="btn" data-close-dialog>Cancel</button>
          <button type="submit" class="btn primary">Create Workspace</button>
        </div>
      </form>
    </div>
  </dialog>

  <dialog id="import-dialog" aria-labelledby="import-dialog-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="import-dialog-title">Import Vault JSON / CSV / OFX</h2>
          <p class="field-hint">Paste or upload a local file. Strictly offline parsing.</p>
        </div>
        <button type="button" class="btn icon-only sm" data-close-dialog aria-label="Close">X</button>
      </div>
      <form id="import-form" class="form-stack">
        <div class="field">
          <label for="import-format">Format</label>
          <select id="import-format" name="format" class="select">
            <option value="csv">CSV Transactions</option>
            <option value="ofx">OFX Bank Statement</option>
            <option value="json">PyCentric Vault JSON (Full Restore)</option>
          </select>
        </div>
        <div class="field">
          <label for="import-file">Load Local File (Optional)</label>
          <input id="import-file" type="file" accept=".csv,.ofx,.qfx,.json,.txt" class="input" />
        </div>
        <div class="field">
          <label for="import-payload">Payload</label>
          <textarea id="import-payload" name="payload" rows="6" class="textarea mono" placeholder="Paste CSV, OFX, or Vault JSON here..."></textarea>
        </div>
        <div class="form-error" id="import-errors" role="alert"></div>
        <div class="dialog-actions">
          <button type="button" class="btn" data-close-dialog>Cancel</button>
          <button type="submit" class="btn primary">Import Payload</button>
        </div>
      </form>
    </div>
  </dialog>

  <dialog id="stokvel-member-dialog" aria-labelledby="stokvel-member-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="stokvel-member-title">Add Stokvel Member</h2>
          <p class="field-hint">Appended to the next sequential payout rotation turn.</p>
        </div>
        <button type="button" class="btn icon-only sm" data-close-dialog aria-label="Close">X</button>
      </div>
      <form id="stokvel-member-form" class="form-stack">
        <div class="field">
          <label for="sm-name">Full Name</label>
          <input id="sm-name" name="name" class="input" required placeholder="e.g. Nomsa Dlamini" />
        </div>
        <div class="field">
          <label for="sm-phone">Phone Number</label>
          <input id="sm-phone" name="phone" class="input" placeholder="082 555 0199" />
        </div>
        <div class="dialog-actions">
          <button type="button" class="btn" data-close-dialog>Cancel</button>
          <button type="submit" class="btn primary">Add Member</button>
        </div>
      </form>
    </div>
  </dialog>

  <dialog id="topup-dialog" aria-labelledby="topup-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="topup-title">Log Prepaid Electricity Top-Up</h2>
          <p class="field-hint">Calculates SA Inclining Block Tariff units in integer tenths of a kWh.</p>
        </div>
        <button type="button" class="btn icon-only sm" data-close-dialog aria-label="Close">X</button>
      </div>
      <form id="topup-form" class="form-stack">
        <div class="form-grid-2">
          <div class="field">
            <label for="tu-date">Purchase Date</label>
            <input id="tu-date" name="date" type="date" class="input num" required />
          </div>
          <div class="field">
            <label for="tu-amount">Amount (ZAR)</label>
            <input id="tu-amount" name="amount" class="input num" required placeholder="500.00" />
          </div>
        </div>
        <div class="field">
          <label for="tu-token">Token Last 4 Digits</label>
          <input id="tu-token" name="tokenLast4" class="input mono" maxlength="4" placeholder="4821" />
        </div>
        <div class="dialog-actions">
          <button type="button" class="btn" data-close-dialog>Cancel</button>
          <button type="submit" class="btn primary">Record Top-Up</button>
        </div>
      </form>
    </div>
  </dialog>

  <dialog id="shortcuts-dialog" aria-labelledby="shortcuts-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="shortcuts-title">Keyboard Shortcuts</h2>
          <p class="field-hint">Press Esc to close any dialog.</p>
        </div>
        <button type="button" class="btn icon-only sm" data-close-dialog aria-label="Close">X</button>
      </div>
      <div class="shortcut-grid">
        <div class="shortcut-row"><span>New Transaction</span><span class="kbd">N</span></div>
        <div class="shortcut-row"><span>Search Ledger</span><span class="kbd">/</span></div>
        <div class="shortcut-row"><span>Dashboard</span><span class="kbd">1</span></div>
        <div class="shortcut-row"><span>Transactions Ledger</span><span class="kbd">2</span></div>
        <div class="shortcut-row"><span>Bills Calendar</span><span class="kbd">3</span></div>
        <div class="shortcut-row"><span>Analytics &amp; Forecast</span><span class="kbd">4</span></div>
        <div class="shortcut-row"><span>Stokvel Circle</span><span class="kbd">5</span></div>
        <div class="shortcut-row"><span>Settings</span><span class="kbd">7</span></div>
        <div class="shortcut-row"><span>Lock Vault</span><span class="kbd">L</span></div>
        <div class="shortcut-row"><span>This Help Overlay</span><span class="kbd">?</span></div>
      </div>
    </div>
  </dialog>

  <dialog id="onboarding-dialog" aria-labelledby="onboarding-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="onboarding-title">Welcome to Kintal</h2>
          <p class="field-hint">Private Banking &amp; Offline ZAR Vault Setup</p>
        </div>
        <button type="button" class="btn icon-only sm" data-close-dialog aria-label="Close">X</button>
      </div>
      <div class="form-stack">
        <div class="goal-item">
          <strong>1. Strict Zero-Network Privacy</strong>
          <p class="field-hint">All calculations execute locally in integer ZAR cents (BigInt). Zero telemetry, zero cloud sync.</p>
        </div>
        <div class="goal-item">
          <strong>2. Multi-Workspace Segregation</strong>
          <p class="field-hint">Switch between Household Treasury and Business Operating books in the sidebar at any time.</p>
        </div>
        <div class="goal-item">
          <strong>3. Full Portability &amp; PIN Lock</strong>
          <p class="field-hint">Import or export CSV, OFX, and checksum-verified Vault JSON, and protect sessions with an offline PIN.</p>
        </div>
      </div>
      <div class="dialog-actions">
        <button type="button" class="btn primary" data-complete-onboarding>Enter Treasury Vault</button>
      </div>
    </div>
  </dialog>
  `;
}
