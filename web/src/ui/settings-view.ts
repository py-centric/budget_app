import type { MultiWorkspaceMeta, WorkspaceExtension } from '../domain/enterprise.ts';
import { escapeHtml, formatZar } from './format.ts';
import { THEME_IDS, THEME_SETTINGS_LABELS, type ThemeId } from './theme.ts';

export function renderSettingsView(params: {
  meta: MultiWorkspaceMeta;
  activeWorkspace: WorkspaceExtension;
  theme: ThemeId;
}): string {
  const { meta, activeWorkspace, theme } = params;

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
