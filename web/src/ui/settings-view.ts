import type { MultiWorkspaceMeta, WorkspaceExtension } from '../domain/enterprise.ts';
import { defaultAutoTaxSettings, formatBpsPct } from '../domain/tax-engine.ts';
import { escapeHtml, formatZar } from './format.ts';
import { THEME_IDS, THEME_SETTINGS_LABELS, type ThemeId } from './theme.ts';

export function renderSettingsView(params: {
  meta: MultiWorkspaceMeta;
  activeWorkspace: WorkspaceExtension;
  theme: ThemeId;
}): string {
  const { meta, activeWorkspace, theme } = params;
  const tax = activeWorkspace.taxSettings ?? defaultAutoTaxSettings(activeWorkspace.profile.kind);
  const vatRatePct = (tax.vatRateBps / 100).toFixed(tax.vatRateBps % 100 === 0 ? 0 : 2);
  const taxReservePct = (tax.incomeTaxReserveBps / 100).toFixed(tax.incomeTaxReserveBps % 100 === 0 ? 0 : 2);

  return `
    <div class="grid-2">
      <section class="card">
        <div class="card-head">
          <div>
            <h2>Workspace &amp; Entity Profiles</h2>
            <p>Maintain segregated Household, Business, and Trust ledgers offline</p>
          </div>
          <div class="card-actions">
            <button type="button" class="btn sm primary" data-open-workspace>+ New Workspace</button>
          </div>
        </div>
        <div class="goal-list">
          ${meta.workspaces
            .map((ws) => {
              const isActive = ws.profile.id === activeWorkspace.profile.id;
              return `
                <div class="goal-item">
                  <div class="bar-head">
                    <strong>${escapeHtml(ws.profile.name)}</strong>
                    <span class="badge ${isActive ? 'brand' : 'neutral'}">${isActive ? 'ACTIVE' : escapeHtml(ws.profile.kind.toUpperCase())}</span>
                  </div>
                  <div class="kpi-meta">
                    <span class="num">Opening Cash: ${escapeHtml(formatZar(ws.profile.openingBalanceCents))}</span>
                    ${
                      isActive
                        ? '<span class="field-hint">Current workspace</span>'
                        : `<div style="display:flex;gap:6px;"><button type="button" class="btn sm" data-switch-workspace="${escapeHtml(ws.profile.id)}">Switch</button>${meta.workspaces.length > 1 ? `<button type="button" class="btn sm danger" data-delete-workspace="${escapeHtml(ws.profile.id)}">Delete</button>` : ''}</div>`
                    }
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h2>Session Security &amp; PIN Lock</h2>
            <p>Offline deterministic vault lock with configurable idle timeout</p>
          </div>
          <span class="badge ${meta.pinLock.enabled ? 'positive' : 'neutral'}">${meta.pinLock.enabled ? 'PIN ENABLED' : 'UNLOCKED'}</span>
        </div>
        <form id="pin-settings-form" class="form-stack">
          <div class="form-grid-2">
            <div class="field">
              <label for="pin-input">Set or Update 4-6 Digit PIN</label>
              <input id="pin-input" name="pin" type="password" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" class="input mono" placeholder="e.g. 2580" />
            </div>
            <div class="field">
              <label for="pin-idle">Auto-Lock Timeout (Minutes)</label>
              <input id="pin-idle" name="idleMinutes" type="number" min="1" max="120" value="${meta.pinLock.idleMinutes}" class="input num" />
            </div>
          </div>
          <div class="card-actions">
            <button type="submit" class="btn primary sm">Save PIN Policy</button>
            ${
              meta.pinLock.enabled
                ? '<button type="button" class="btn sm" data-lock-now>Lock Vault Now</button><button type="button" class="btn sm danger" data-disable-pin>Disable PIN</button>'
                : ''
            }
          </div>
        </form>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h2>Appearance &amp; Vault Portability</h2>
            <p>Enterprise visual mode, checksum-verified JSON backup, CSV/OFX export</p>
          </div>
        </div>
        <div class="form-stack">
          <div class="bar-head">
            <span>Enterprise Theme</span>
            <div class="theme-toggle" role="group" aria-label="Enterprise theme">
              ${THEME_IDS.map(
                (id) => `<button type="button" data-theme-choice="${id}" aria-pressed="${theme === id}">${THEME_SETTINGS_LABELS[id]}</button>`,
              ).join('')}
            </div>
          </div>
          <div class="card-actions">
            <button type="button" class="btn sm" data-export-json>Download Vault JSON</button>
            <button type="button" class="btn sm" data-open-import>Import JSON / CSV / OFX</button>
            <button type="button" class="btn sm" data-open-account>Account Profile</button>
            <button type="button" class="btn sm subtle" data-open-onboarding>Launch Guided Setup</button>
            <button type="button" class="btn sm danger" data-reset-demo>Reset Demo Ledger</button>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h2>Auto-Tax, VAT &amp; Business PAYE Rules</h2>
            <p>Active workspace: ${escapeHtml(activeWorkspace.profile.name)} (${escapeHtml(activeWorkspace.profile.kind.toUpperCase())})</p>
          </div>
          <span class="badge ${tax.vatEnabled ? 'positive' : 'neutral'}">${tax.vatEnabled ? `VAT ${escapeHtml(formatBpsPct(tax.vatRateBps))} ${tax.vatMode.toUpperCase()}` : 'VAT OFF'}</span>
        </div>
        <form id="tax-settings-form" class="form-stack">
          <div class="form-grid-2">
            <div class="field">
              <label for="tax-vat-rate">VAT Rate (%)</label>
              <input id="tax-vat-rate" name="vatRatePct" type="number" min="0" max="50" step="0.25" value="${vatRatePct}" class="input num" />
            </div>
            <div class="field">
              <label for="tax-vat-mode">Default VAT Basis</label>
              <select id="tax-vat-mode" name="vatMode" class="select">
                <option value="inclusive" ${tax.vatMode === 'inclusive' ? 'selected' : ''}>VAT Inclusive (extract from gross)</option>
                <option value="exclusive" ${tax.vatMode === 'exclusive' ? 'selected' : ''}>VAT Exclusive (add on top of net)</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label for="tax-income-reserve">Optional Income / Provisional Tax Reserve (%)</label>
            <input id="tax-income-reserve" name="incomeTaxReservePct" type="number" min="0" max="50" step="0.5" value="${taxReservePct}" class="input num" />
            <span class="field-hint">Set above 0% (e.g. 27%) to auto-reserve tax on net ex-VAT income.</span>
          </div>
          <label style="display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;">
            <input type="checkbox" name="vatEnabled" ${tax.vatEnabled ? 'checked' : ''} />
            <span>VAT Registered / Enable Auto-VAT calculations</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;">
            <input type="checkbox" name="autoCreateVatExpense" ${tax.autoCreateVatExpense ? 'checked' : ''} />
            <span>Auto-create linked VAT expense on VAT-applicable income</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;">
            <input type="checkbox" name="trackInputVat" ${tax.trackInputVat ? 'checked' : ''} />
            <span>Track Input VAT credits on VAT-claimable expenses</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;">
            <input type="checkbox" name="payeCalculatorEnabled" ${tax.payeCalculatorEnabled ? 'checked' : ''} />
            <span>Enable Business Salary PAYE &amp; UIF/SDL Calculator</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;">
            <input type="checkbox" name="includeEmployerSdl" ${tax.includeEmployerSdl ? 'checked' : ''} />
            <span>Include 1% Employer Skills Development Levy (SDL)</span>
          </label>
          <div class="card-actions">
            <button type="submit" class="btn primary sm">Save Auto-Tax Rules</button>
          </div>
        </form>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h2>Keyboard Shortcuts</h2>
            <p>Zero-mouse navigation for high-velocity treasury operations</p>
          </div>
        </div>
        <div class="shortcut-grid">
          <div class="shortcut-row"><span>New Transaction</span><span class="kbd">N</span></div>
          <div class="shortcut-row"><span>Focus Ledger Search</span><span class="kbd">/</span></div>
          <div class="shortcut-row"><span>Switch to Dashboard</span><span class="kbd">1</span></div>
          <div class="shortcut-row"><span>Switch to Ledger</span><span class="kbd">2</span></div>
          <div class="shortcut-row"><span>Switch to Bills Calendar</span><span class="kbd">3</span></div>
          <div class="shortcut-row"><span>Switch to Forecast</span><span class="kbd">4</span></div>
          <div class="shortcut-row"><span>Lock Vault (if PIN set)</span><span class="kbd">L</span></div>
          <div class="shortcut-row"><span>Shortcuts Help Modal</span><span class="kbd">?</span></div>
        </div>
      </section>
    </div>
  `;
}
