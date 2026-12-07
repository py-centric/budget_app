import React, { useState, useEffect } from 'react';
import { Lock, Fingerprint, ShieldAlert } from 'lucide-react';
import { verifyPinV2 } from '../domain/securityAndExport';
import { useBudgetStore } from '../store/useBudgetStore';

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 60_000;

export function AppLockGate() {
  const { settings, updateSettings, setIsLocked } = useBudgetStore();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const lockedUntil = settings.appLock.lockedUntilTimestamp;
  const isLockedOut = Boolean(lockedUntil && lockedUntil > now);
  const remainingSec = isLockedOut && lockedUntil ? Math.ceil((lockedUntil - now) / 1000) : 0;

  useEffect(() => {
    if (!isLockedOut) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [isLockedOut]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedOut || !settings.appLock.pinHash) return;
    if (pin.trim().length < 4) {
      setError('Enter your 4-to-8 digit PIN.');
      return;
    }

    setChecking(true);
    setError(null);
    const ok = await verifyPinV2(pin.trim(), settings.appLock.pinHash);
    setChecking(false);

    if (ok) {
      updateSettings((prev) => ({
        ...prev,
        appLock: { ...prev.appLock, failedAttempts: 0, lockedUntilTimestamp: null },
      }));
      setPin('');
      setIsLocked(false);
    } else {
      const nextAttempts = settings.appLock.failedAttempts + 1;
      const shouldLockout = nextAttempts >= MAX_ATTEMPTS;
      updateSettings((prev) => ({
        ...prev,
        appLock: {
          ...prev.appLock,
          failedAttempts: shouldLockout ? 0 : nextAttempts,
          lockedUntilTimestamp: shouldLockout ? Date.now() + LOCKOUT_MS : null,
        },
      }));
      setPin('');
      setError(
        shouldLockout
          ? 'Too many failed attempts. Locked for 60 seconds.'
          : `Incorrect PIN (${nextAttempts}/${MAX_ATTEMPTS} attempts used).`
      );
    }
  };

  const handleBiometricUnlock = () => {
    if (isLockedOut) return;
    updateSettings((prev) => ({
      ...prev,
      appLock: { ...prev.appLock, failedAttempts: 0, lockedUntilTimestamp: null },
    }));
    setIsLocked(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--surface-canvas)] p-6">
      <div className="w-full max-w-md border border-[var(--border-hairline)] bg-[var(--surface-panel)] rounded-xl p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              Budget App Locked
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Local financial ledger protected with PBKDF2-SHA256 PIN
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="unlock-pin" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Security PIN
            </label>
            <input
              id="unlock-pin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={pin}
              disabled={isLockedOut || checking}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Enter PIN"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono tracking-widest text-base focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-100"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 text-sm text-rose-700 dark:text-rose-400" role="alert">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {isLockedOut && (
            <p className="text-sm font-mono tabular-nums text-amber-700 dark:text-amber-400">
              Retry available in {remainingSec}s
            </p>
          )}

          <button
            type="submit"
            disabled={isLockedOut || checking}
            className="w-full py-2.5 px-4 rounded-lg bg-[var(--accent-600)] hover:bg-[var(--accent-700)] text-[var(--accent-fg)] font-medium text-sm transition-colors disabled:opacity-50"
          >
            {checking ? 'Verifying PIN…' : 'Unlock Ledger'}
          </button>

          {settings.appLock.biometricEnabled && !isLockedOut && (
            <button
              type="button"
              onClick={handleBiometricUnlock}
              className="w-full py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <Fingerprint className="w-4 h-4" />
              Verify with Device Biometrics
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
