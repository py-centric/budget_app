import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  BarChart3,
  Briefcase,
  Settings,
  Menu,
  X,
  Lock,
  Plus,
  TrendingDown,
  FileCheck2,
  CreditCard,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { CURRENCIES } from '../domain/financeEngine';
import { FeatureGateService } from '../domain/featureFlags';
import { SUPPORTED_LANGUAGES, type TranslationKey } from '../domain/i18n';
import type { AppLanguage } from '../domain/types';
import { useBudgetStore } from '../store/useBudgetStore';
import { useI18n } from '../hooks/useI18n';

interface RouteNavItem {
  to: string;
  labelKey: TranslationKey;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  businessOnly?: boolean;
  debtOnly?: boolean;
  reconOnly?: boolean;
}

const ROUTE_NAV_ITEMS: RouteNavItem[] = [
  { to: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard, end: true },
  { to: '/ledger', labelKey: 'nav.ledger', icon: BookOpen },
  { to: '/workspace', labelKey: 'nav.workspace', icon: Users },
  { to: '/reports', labelKey: 'nav.reports', icon: BarChart3 },
  { to: '/debt', labelKey: 'nav.debt', icon: TrendingDown, debtOnly: true },
  { to: '/reconciliation', labelKey: 'nav.reconciliation', icon: FileCheck2, reconOnly: true },
  { to: '/business', labelKey: 'nav.business', icon: Briefcase, businessOnly: true },
  { to: '/portal', labelKey: 'nav.portal', icon: CreditCard, businessOnly: true },
  { to: '/accountant', labelKey: 'nav.accountant', icon: ShieldCheck },
  { to: '/settings', labelKey: 'nav.settings', icon: Settings },
];

interface AppShellProps {
  primaryAction?: {
    label: string;
    onClick: () => void;
  };
  children: React.ReactNode;
}

export function AppShell({ primaryAction, children }: AppShellProps) {
  const { db, settings, setCurrency, setConvertDisplayToGlobalCurrency, setIsLocked } =
    useBudgetStore();
  const { language, setLanguage, t } = useI18n();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  const handleGlobalCurrencyChange = (nextCode: string) => {
    setCurrency(nextCode);
    if (settings.convertDisplayToGlobalCurrency === false) {
      setConvertDisplayToGlobalCurrency(true);
    }
  };

  const hasBusinessTools =
    FeatureGateService.isEnabled(settings.edition, 'invoicingPayables') ||
    FeatureGateService.isEnabled(settings.edition, 'bankReconciliation') ||
    FeatureGateService.isEnabled(settings.edition, 'taxEstimation') ||
    FeatureGateService.isEnabled(settings.edition, 'billSplitting');

  const hasDebtPayoff = FeatureGateService.isEnabled(settings.edition, 'debtPayoff');
  const hasReconciliation = FeatureGateService.isEnabled(settings.edition, 'bankReconciliation');

  const visibleNavItems = ROUTE_NAV_ITEMS.filter(
    (item) =>
      (!item.businessOnly || hasBusinessTools) &&
      (!item.debtOnly || hasDebtPayoff) &&
      (!item.reconOnly || hasReconciliation)
  );

  const activeBudget = db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];
  const activeRoute =
    ROUTE_NAV_ITEMS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
    ) ?? ROUTE_NAV_ITEMS[0];

  const editionInfo = FeatureGateService.getEditionSummary(settings.edition);

  const renderLinks = () => (
    <ul className="space-y-1.5 px-3 py-4 flex-1">
      {visibleNavItems.map((item) => {
        const Icon = item.icon;
        return (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `w-full flex items-center gap-3.5 px-4 py-3 text-sm rounded-full transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
                  isActive
                    ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] font-bold'
                    : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)] hover:text-[var(--md-on-surface)] font-medium'
                }`
              }
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              <span>{t(item.labelKey)}</span>
            </NavLink>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="min-h-screen flex bg-[var(--md-surface)] text-[var(--md-on-surface)]">
      {/* Material 3 Expressive Navigation Drawer */}
      <aside className="hidden lg:flex lg:flex-col w-68 shrink-0 border-r border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center">
          <NavLink
            to="/"
            className="font-display text-lg font-extrabold tracking-tight text-[var(--md-on-surface)] whitespace-nowrap shrink-0"
          >
            Budget App
          </NavLink>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 flex flex-col min-h-0">
          {renderLinks()}
        </nav>

        <div className="m-3 p-4 rounded-[24px] bg-[var(--md-surface-container)] text-xs text-[var(--md-on-surface-variant)] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-semibold text-[var(--md-on-surface)] truncate">
                {editionInfo.label}
              </div>
              <div className="font-mono tabular-nums truncate mt-0.5">
                {t('nav.capabilities', {
                  enabled: editionInfo.enabledCount,
                  total: editionInfo.totalCount,
                })}
              </div>
            </div>
            {settings.appLock.enabled && settings.appLock.pinHash && (
              <button
                type="button"
                onClick={() => setIsLocked(true)}
                aria-label={t('nav.lockApp')}
                title={t('nav.lockApp')}
                className="p-2 rounded-full text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)]"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--md-outline-variant)]">
            <label htmlFor="sidebar-currency-select" className="text-[11px] font-medium whitespace-nowrap">
              {t('nav.displayUnit')}
            </label>
            <select
              id="sidebar-currency-select"
              aria-label="Global display currency"
              value={settings.currency}
              onChange={(e) => handleGlobalCurrencyChange(e.target.value)}
              className="m3-input px-2.5 py-1 text-xs font-mono font-semibold"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--md-outline-variant)]">
            <label htmlFor="sidebar-language-select" className="text-[11px] font-medium whitespace-nowrap">
              {t('nav.language')}
            </label>
            <select
              id="sidebar-language-select"
              aria-label={t('nav.language')}
              value={language}
              onChange={(e) => setLanguage(e.target.value as AppLanguage)}
              className="m3-input px-2.5 py-1 text-xs font-semibold"
            >
              {SUPPORTED_LANGUAGES.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.nativeLabel}
                </option>
              ))}
            </select>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Sheet */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-76 max-w-[85vw] bg-[var(--md-surface-container-low)] rounded-r-[28px] border-r border-[var(--md-outline-variant)] flex flex-col h-full z-10">
            <div className="h-16 px-6 flex items-center justify-between">
              <span className="font-display text-lg font-extrabold tracking-tight">Budget App</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="flex-1 flex flex-col overflow-y-auto">
              {renderLinks()}
            </nav>
            <div className="m-3 p-3.5 rounded-[20px] bg-[var(--md-surface-container)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="mobile-currency-select" className="text-xs font-medium">
                  {t('nav.displayUnit')}
                </label>
                <select
                  id="mobile-currency-select"
                  aria-label="Mobile global display currency"
                  value={settings.currency}
                  onChange={(e) => handleGlobalCurrencyChange(e.target.value)}
                  className="m3-input px-2.5 py-1 text-xs font-mono font-semibold"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--md-outline-variant)]">
                <label htmlFor="mobile-language-select" className="text-xs font-medium">
                  {t('nav.language')}
                </label>
                <select
                  id="mobile-language-select"
                  aria-label="Mobile application language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as AppLanguage)}
                  className="m3-input px-2.5 py-1 text-xs font-semibold"
                >
                  {SUPPORTED_LANGUAGES.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.nativeLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 border-b border-[var(--md-outline-variant)] bg-[var(--md-surface)]/95 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t('nav.openMenu')}
              className="lg:hidden p-2.5 -ml-2 rounded-full text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)] shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="hidden sm:inline text-[var(--md-on-surface-variant)] whitespace-nowrap">
                {t('app.name')}
              </span>
              <span className="hidden sm:inline text-[var(--md-outline)]" aria-hidden="true">
                /
              </span>
              <span className="font-display font-bold text-[var(--md-on-surface)] truncate">
                {t(activeRoute.labelKey)}
              </span>
              {activeBudget && (
                <>
                  <span className="hidden md:inline text-[var(--md-outline)]" aria-hidden="true">
                    /
                  </span>
                  <span className="hidden md:inline text-[var(--md-on-surface-variant)] truncate">
                    {activeBudget.name}
                  </span>
                </>
              )}
            </div>
          </div>

          {primaryAction && (
            <button
              type="button"
              onClick={primaryAction.onClick}
              className="m3-fab px-4 py-2.5 text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--md-primary)]"
            >
              <Plus className="w-4 h-4" />
              {primaryAction.label}
            </button>
          )}
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-7">
          {children}
        </main>
      </div>
    </div>
  );
}
