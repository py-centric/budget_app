import { escapeHtml } from './format.ts';

export interface TreasuryAccount {
  id: string;
  name: string;
  email: string;
  entityType: string;
  consentPopia: boolean;
  createdAt: string;
  updatedAt: string;
}

const ACCOUNT_STORAGE_KEY = 'pycentric_treasury_account_v1';

export function loadTreasuryAccount(): TreasuryAccount | null {
  try {
    const raw = window.localStorage.getItem(ACCOUNT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TreasuryAccount;
    return parsed && parsed.email ? parsed : null;
  } catch {
    return null;
  }
}

export function saveTreasuryAccount(account: TreasuryAccount | null): void {
  try {
    if (account) window.localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(account));
    else window.localStorage.removeItem(ACCOUNT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function renderAccountDialog(account: TreasuryAccount | null): string {
  const isSignedIn = Boolean(account);
  return `
  <dialog id="account-dialog" aria-labelledby="account-dialog-title">
    <div class="dialog-inner">
      <div class="dialog-head">
        <div>
          <h2 id="account-dialog-title">${isSignedIn ? 'Treasury Account Profile' : 'Create Treasury Account'}</h2>
          <p class="field-hint">Offline-first local profile with POPIA Section 24 erasure</p>
        </div>
        <button type="button" class="btn icon-only sm" data-close-dialog aria-label="Close">X</button>
      </div>
      <div id="account-feedback" class="field-hint" role="status" style="margin-bottom:8px;"></div>
      <form id="account-profile-form" class="form-stack">
        <div class="field">
          <label for="acct-name">Full Name</label>
          <input id="acct-name" name="name" type="text" required class="input" value="${escapeHtml(account?.name ?? '')}" placeholder="e.g. Naledi Dlamini" />
        </div>
        <div class="field">
          <label for="acct-email">Email Address</label>
          <input id="acct-email" name="email" type="email" required class="input" value="${escapeHtml(account?.email ?? '')}" placeholder="naledi@example.co.za" />
        </div>
        <div class="field">
          <label for="acct-entity">Primary Ledger Type</label>
          <select id="acct-entity" name="entityType" class="select">
            <option value="Household" ${account?.entityType === 'Household' ? 'selected' : ''}>Household</option>
            <option value="Business" ${account?.entityType === 'Business' ? 'selected' : ''}>Business</option>
            <option value="Stokvel" ${account?.entityType === 'Stokvel' ? 'selected' : ''}>Stokvel</option>
            <option value="Trust" ${account?.entityType === 'Trust' ? 'selected' : ''}>Trust</option>
          </select>
        </div>
        ${
          !isSignedIn
            ? `<label style="display:flex;align-items:flex-start;gap:8px;font-size:12px;">
                <input id="acct-consent" name="consent" type="checkbox" required />
                <span>I consent to local processing of my profile under POPIA Act 4 of 2013.</span>
              </label>`
            : ''
        }
        <div class="dialog-actions">
          <button type="submit" class="btn primary">${isSignedIn ? 'Save Profile' : 'Create Account'}</button>
        </div>
      </form>
      ${
        isSignedIn
          ? `<hr style="margin:14px 0;opacity:0.2;" />
            <form id="account-delete-form" class="form-stack">
              <div class="field">
                <label for="acct-delete-confirm">POPIA Section 24 Erasure: Type DELETE to permanently delete ${escapeHtml(account?.email ?? '')}</label>
                <input id="acct-delete-confirm" name="confirm" type="text" class="input mono" placeholder="DELETE" />
              </div>
              <div class="dialog-actions">
                <button type="submit" class="btn danger">Delete Account</button>
              </div>
            </form>`
          : ''
      }
    </div>
  </dialog>
  `;
}
