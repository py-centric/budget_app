import React, { useMemo, useState } from 'react';
import { Lock, RotateCcw, Search, Check, RefreshCw, Download, Globe } from 'lucide-react';
import type { AccentSeed, ReleaseEdition, ThemeMode } from '../domain/types';
import { ALL_FEATURE_FLAGS, FeatureGateService } from '../domain/featureFlags';
import { CURRENCIES, getExchangeRate } from '../domain/financeEngine';
import { SUPPORTED_LANGUAGES } from '../domain/i18n';
import { hashPinV2 } from '../domain/securityAndExport';
import { useBudgetStore } from '../store/useBudgetStore';
import { useI18n } from '../hooks/useI18n';

const THEME_OPTIONS: { id: ThemeMode; label: string; desc: string }[] = [
  { id: 'light', label: 'Light', desc: 'Tonal daylight canvas' },
  { id: 'dark', label: 'Dark', desc: 'Deep slate surface' },
  { id: 'oled', label: 'OLED Black', desc: 'Pure #000000 canvas' },
  { id: 'high-contrast', label: 'High Contrast', desc: 'WCAG AAA borders' },
  { id: 'system', label: 'System', desc: 'Follow OS theme' },
];

const ACCENT_OPTIONS: { id: AccentSeed; label: string; swatch: string }[] = [
  { id: 'cobalt', label: 'Cobalt', swatch: '#2554c7' },
  { id: 'emerald', label: 'Emerald', swatch: '#006c4c' },
  { id: 'slate', label: 'Slate', swatch: '#293548' },
  { id: 'amber', label: 'Amber', swatch: '#935300' },
  { id: 'burgundy', label: 'Burgundy', swatch: '#98244b' },
];

export function SettingsPage() {
  const {
    settings,
    setThemeMode,
    setAccentSeed,
    setCurrency,
    setConvertDisplayToGlobalCurrency,
    refreshExchangeRates,
    exportFullLedgerAuditCsv,
    setEdition,
    setReduceMotion,
    updateDashboardPreferences,
    updateSettings,
    setIsLocked,
    factoryReset,
  } = useBudgetStore();
  const { language, setLanguage, languageOption, t } = useI18n();

  const [currencyQuery, setCurrencyQuery] = useState('');
  const [fxSyncing, setFxSyncing] = useState(false);
  const [fxFeedback, setFxFeedback] = useState<string | null>(null);
  const [auditExportFeedback, setAuditExportFeedback] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinMsg, setPinMsg] = useState<string | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const filteredCurrencies = useMemo(() => {
    const q = currencyQuery.trim().toLowerCase();
    if (!q) return CURRENCIES;
    return CURRENCIES.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q)
    );
  }, [currencyQuery]);

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    if (!/^\d{4,8}$/.test(cleaned)) {
      setPinMsg('PIN must be 4 to 8 digits.');
      return;
    }
    const hashed = await hashPinV2(cleaned);
    updateSettings((prev) => ({
      ...prev,
      appLock: {
        ...prev.appLock,
        enabled: true,
        pinHash: hashed,
        failedAttempts: 0,
        lockedUntilTimestamp: null,
      },
    }));
    setPinInput('');
    setPinMsg('PIN hashed with PBKDF2-HMAC-SHA256 (10,000 rounds) and enabled.');
  };

  return (
    <div className="space-y-7">
      <div className="border-b border-[var(--md-outline-variant)] pb-5">
        <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
          {t('settings.kicker')}
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
          {t('settings.title')}
        </h1>
      </div>

      {/* Application Language & Localization */}
      <section
        aria-label={t('settings.languageTitle')}
        data-testid="language-settings-card"
        className="m3-card p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
            <h2 className="font-display text-base font-bold">{t('settings.languageTitle')}</h2>
          </div>
          <p className="text-xs text-[var(--md-on-surface-variant)]">
            {t('settings.languageDesc')} · {t('settings.languageActive')}:{' '}
            <strong className="text-[var(--md-on-surface)]">{languageOption.nativeLabel}</strong> (
            <span className="font-mono">{languageOption.locale}</span>)
          </p>
        </div>

        <div className="m3-segmented inline-flex self-start shrink-0">
          {SUPPORTED_LANGUAGES.map((opt) => {
            const active = language === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLanguage(opt.code)}
                aria-pressed={active}
                data-testid={`lang-btn-${opt.code}`}
                className={`px-4 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                    : 'text-[var(--md-on-surface-variant)]'
                }`}
              >
                {opt.nativeLabel} ({opt.shortCode})
              </button>
            );
          })}
        </div>
      </section>

      {/* Theme & Accent */}
      <section className="m3-card p-6 sm:p-7 space-y-6">
        <div>
          <h2 className="font-display text-base font-bold">{t('settings.themeTitle')}</h2>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
            {t('settings.themeDesc')}
          </p>
        </div>

        <div>
          <p className="text-xs font-semibold text-[var(--md-on-surface-variant)] mb-2.5">
            {t('settings.themeMode')}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {THEME_OPTIONS.map((opt) => {
              const active = settings.themeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setThemeMode(opt.id)}
                  aria-pressed={active}
                  className={`p-3.5 rounded-[20px] border text-left transition-colors ${
                    active
                      ? 'border-[var(--md-primary)] bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'border-[var(--md-outline-variant)] hover:bg-[var(--md-surface-container-low)]'
                  }`}
                >
                  <div className="text-sm font-bold">{opt.label}</div>
                  <div className={`text-[11px] mt-0.5 ${active ? 'opacity-85' : 'text-[var(--md-on-surface-variant)]'}`}>
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-[var(--md-outline-variant)]">
          <div>
            <p className="text-xs font-semibold text-[var(--md-on-surface-variant)] mb-2.5">
              {t('settings.accentSeed')}
            </p>
            <div className="flex flex-wrap gap-2">
              {ACCENT_OPTIONS.map((acc) => {
                const active = settings.accentSeed === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setAccentSeed(acc.id)}
                    aria-pressed={active}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-full border inline-flex items-center gap-2 transition-colors ${
                      active
                        ? 'border-[var(--md-primary)] bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                        : 'border-[var(--md-outline-variant)] hover:bg-[var(--md-surface-container-low)]'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 ring-1 ring-slate-400/50 dark:ring-slate-500/60"
                      style={{ backgroundColor: acc.swatch }}
                      aria-hidden="true"
                    />
                    {acc.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold">{t('settings.reduceMotion')}</p>
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                {t('settings.reduceMotionDesc')}
              </p>
            </div>
            <input
              type="checkbox"
              aria-label={t('settings.reduceMotion')}
              checked={settings.reduceMotion}
              onChange={(e) => setReduceMotion(e.target.checked)}
              className="w-4 h-4 accent-[var(--md-primary)]"
            />
          </div>
        </div>
      </section>

      {/* Release Edition & Feature Flags */}
      <section className="m3-card p-6 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold">{t('settings.editionTitle')}</h2>
            <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
              {t('settings.editionDesc')}
            </p>
          </div>
          <div className="m3-segmented inline-flex self-start">
            {(['personal', 'business', 'combined'] as ReleaseEdition[]).map((ed) => (
              <button
                key={ed}
                type="button"
                onClick={() => setEdition(ed)}
                className={`px-4 py-1.5 text-xs font-semibold rounded-full capitalize whitespace-nowrap transition-colors ${
                  settings.edition === ed
                    ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                    : 'text-[var(--md-on-surface-variant)]'
                }`}
              >
                {ed}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {ALL_FEATURE_FLAGS.map((item) => {
            const enabled = FeatureGateService.isEnabled(settings.edition, item.flag);
            return (
              <div
                key={item.flag}
                className="border border-[var(--md-outline-variant)] rounded-[18px] px-4 py-3 flex items-center justify-between gap-2 bg-[var(--md-surface-container-low)]/50"
              >
                <div className="min-w-0">
                  <p className="font-semibold truncate">{item.label}</p>
                  <p className="text-[11px] text-[var(--md-on-surface-variant)]">{item.domain}</p>
                </div>
                <span
                  className={`font-mono font-bold whitespace-nowrap ${
                    enabled
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-[var(--md-outline)]'
                  }`}
                >
                  {enabled ? t('settings.enabled') : t('settings.gated')}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Currency & Dashboard Customization */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="m3-card p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold">
                {t('settings.currencyTitle', { currency: settings.currency })}
              </h2>
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5 font-mono tabular-nums">
                {settings.fxRatesSource === 'live' ? 'Live Public FX API' : 'Reference FX Table'} ·
                Updated {settings.fxRatesUpdatedAt ?? '2026-11-23'}
              </p>
            </div>
            <button
              type="button"
              disabled={fxSyncing}
              onClick={async () => {
                setFxSyncing(true);
                const res = await refreshExchangeRates();
                setFxSyncing(false);
                setFxFeedback(
                  res.source === 'live'
                    ? `Synced live exchange rates (${res.updatedAt}).`
                    : `Using verified reference FX table (${res.updatedAt}).`
                );
              }}
              className="m3-btn-tonal px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${fxSyncing ? 'animate-spin' : ''}`} />
              {t('settings.syncRates')}
            </button>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-[16px] bg-[var(--md-surface-container-low)] px-3.5 py-2.5 text-xs cursor-pointer">
            <span className="font-medium">
              {t('settings.convertUnitsLabel', { currency: settings.currency })}
            </span>
            <input
              type="checkbox"
              checked={settings.convertDisplayToGlobalCurrency !== false}
              onChange={(e) => setConvertDisplayToGlobalCurrency(e.target.checked)}
              className="w-4 h-4 accent-[var(--md-primary)] shrink-0"
            />
          </label>

          {fxFeedback && (
            <p role="status" className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {fxFeedback}
            </p>
          )}

          <div className="relative">
            <Search className="w-4 h-4 text-[var(--md-on-surface-variant)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="currency-search" className="sr-only">
              Search currencies
            </label>
            <input
              id="currency-search"
              type="search"
              value={currencyQuery}
              onChange={(e) => setCurrencyQuery(e.target.value)}
              placeholder="Search USD, EUR, ZAR, GBP, JPY…"
              className="m3-input w-full pl-10 pr-3.5 py-2 text-sm"
            />
          </div>
          <div className="max-h-52 overflow-y-auto divide-y divide-[var(--md-outline-variant)] border border-[var(--md-outline-variant)] rounded-[20px]">
            {filteredCurrencies.map((c) => {
              const selected = settings.currency === c.code;
              const rateFromUsd = getExchangeRate('USD', c.code, settings.fxRatesToUsd);
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => setCurrency(c.code)}
                  className="w-full px-4 py-2.5 text-left text-sm flex items-center justify-between hover:bg-[var(--md-surface-container-low)]"
                >
                  <span>
                    <span className="font-mono font-bold mr-2">{c.code}</span>
                    <span className="text-[var(--md-on-surface-variant)]">{c.name}</span>
                  </span>
                  <span className="inline-flex items-center gap-2 font-mono tabular-nums text-xs text-[var(--md-on-surface-variant)]">
                    <span>1 USD = {rateFromUsd.toFixed(c.code === 'JPY' ? 1 : 3)} {c.code}</span>
                    {selected && <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="m3-card p-6 space-y-4">
          <h2 className="font-display text-base font-bold">Dashboard Widgets</h2>
          <div className="divide-y divide-[var(--md-outline-variant)]">
            {(
              [
                ['showCashFlowChart', 'Cash-Flow Projection Chart'],
                ['showHealthScore', 'Financial Health Score'],
                ['showCategoryLimits', 'Category Spending Limits'],
                ['showBillReminders', 'Upcoming Bill Reminders'],
                ['showGamification', 'Savings Streak & Milestones'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="py-3 flex items-center justify-between text-sm cursor-pointer">
                <span className="font-medium">{label}</span>
                <input
                  type="checkbox"
                  checked={settings.dashboard[key]}
                  onChange={(e) => updateDashboardPreferences({ [key]: e.target.checked })}
                  className="w-4 h-4 accent-[var(--md-primary)]"
                />
              </label>
            ))}
          </div>
        </section>
      </div>

      {/* App Lock & Factory Reset */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="m3-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[var(--md-primary)]" />
              <h2 className="font-display text-base font-bold">PIN App Lock (PBKDF2-SHA256)</h2>
            </div>
            <span className="text-xs font-mono font-semibold text-[var(--md-on-surface-variant)]">
              {settings.appLock.enabled ? 'Active' : 'Disabled'}
            </span>
          </div>
          <form onSubmit={handleSavePin} className="flex flex-wrap gap-2">
            <label htmlFor="new-pin" className="sr-only">
              Set 4 to 8 digit PIN
            </label>
            <input
              id="new-pin"
              type="password"
              inputMode="numeric"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Enter 4-8 digit PIN"
              className="m3-input flex-1 min-w-[160px] px-3.5 py-2 text-sm font-mono"
            />
            <button type="submit" className="m3-btn-filled px-5 py-2 text-xs font-semibold whitespace-nowrap">
              {settings.appLock.enabled ? 'Update PIN' : 'Enable Lock'}
            </button>
          </form>
          {settings.appLock.enabled && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsLocked(true)}
                className="m3-btn-tonal px-4 py-1.5 text-xs font-semibold"
              >
                Lock Now
              </button>
              <button
                type="button"
                onClick={() =>
                  updateSettings((prev) => ({
                    ...prev,
                    appLock: { ...prev.appLock, enabled: false, pinHash: null },
                  }))
                }
                className="m3-btn-outlined px-4 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400"
              >
                Disable PIN Lock
              </button>
            </div>
          )}
          {pinMsg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{pinMsg}</p>}
        </section>

        <section className="m3-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-rose-600" />
            <h2 className="font-display text-base font-bold">Factory Data Reset</h2>
          </div>
          <p className="text-xs text-[var(--md-on-surface-variant)]">
            Restore deterministic demo seed data or wipe all user ledger tables for a clean start.
          </p>
          {!resetConfirmOpen ? (
            <button
              type="button"
              onClick={() => setResetConfirmOpen(true)}
              className="m3-btn-outlined px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-400"
            >
              Reset Local Database…
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  factoryReset(true);
                  setResetConfirmOpen(false);
                }}
                className="m3-btn-filled px-4 py-2 text-xs font-semibold"
              >
                Restore Demo Seed
              </button>
              <button
                type="button"
                onClick={() => {
                  factoryReset(false);
                  setResetConfirmOpen(false);
                }}
                className="px-4 py-2 text-xs font-semibold rounded-full bg-rose-700 text-white hover:bg-rose-800"
              >
                Clear All Tables
              </button>
              <button
                type="button"
                onClick={() => setResetConfirmOpen(false)}
                className="m3-btn-outlined px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          )}
          <div className="pt-3 border-t border-[var(--md-outline-variant)] space-y-2">
            <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
              Download a complete CSV audit archive of every ledger transaction and account transfer before resetting.
            </p>
            <button
              type="button"
              onClick={() => {
                const audit = exportFullLedgerAuditCsv({
                  targetCurrency: settings.currency,
                  includePotential: true,
                });
                setAuditExportFeedback(
                  `Downloaded ${audit.fileName} (${audit.rowCount} ledger rows).`
                );
              }}
              className="m3-btn-tonal px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export Entire Ledger (Audit CSV)
            </button>
            {auditExportFeedback && (
              <p role="status" className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {auditExportFeedback}
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
