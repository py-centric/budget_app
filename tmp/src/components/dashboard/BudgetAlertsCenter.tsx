import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  Category,
  CategoryLimit,
} from '../../domain/types';
import {
  buildBudgetPushNotificationPayload,
  clampThresholdPct,
  evaluateBudgetAlerts,
  normalizeBudgetAlertPreferences,
  type PushNotificationPayload,
} from '../../domain/budgetAlerts';
import { convertCurrency, formatMoney } from '../../domain/financeEngine';
import { useBudgetStore } from '../../store/useBudgetStore';
import { Modal } from '../Modal';

interface BudgetAlertsCenterProps {
  activeBudgetId: string;
  activeBudgetName: string;
  categories: Category[];
  categoryLimits: CategoryLimit[];
  categoryTotals: Record<string, number>;
  sourceCurrency: string;
  displayCurrency: string;
  settings: AppSettings;
  configModalOpen: boolean;
  onOpenConfigModal: () => void;
  onCloseConfigModal: () => void;
}

type BrowserPushState = 'unsupported' | 'default' | 'granted' | 'denied';

function readBrowserNotificationState(): BrowserPushState {
  if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
    return 'unsupported';
  }
  const perm = window.Notification.permission;
  if (perm === 'granted' || perm === 'denied' || perm === 'default') {
    return perm;
  }
  return 'unsupported';
}

export function BudgetAlertsCenter({
  activeBudgetId,
  activeBudgetName,
  categories,
  categoryLimits,
  categoryTotals,
  sourceCurrency,
  displayCurrency,
  settings,
  configModalOpen,
  onOpenConfigModal,
  onCloseConfigModal,
}: BudgetAlertsCenterProps) {
  const {
    upsertCategoryLimit,
    deleteCategoryLimit,
    updateBudgetAlertPreferences,
    acknowledgeBudgetAlert,
    clearAcknowledgedBudgetAlerts,
  } = useBudgetStore();

  const prefs = useMemo(
    () => normalizeBudgetAlertPreferences(settings.budgetAlerts),
    [settings.budgetAlerts]
  );

  const [browserPushState, setBrowserPushState] = useState<BrowserPushState>(() =>
    readBrowserNotificationState()
  );
  const [pushStatusNotice, setPushStatusNotice] = useState<string | null>(null);
  const [pushToastQueue, setPushToastQueue] = useState<PushNotificationPayload[]>([]);

  // Track alertKeys already seen so initial page load (including startup recurring-bill auto-logging)
  // shows the inline Dashboard warning banner without firing unsolicited arrival popups, while any
  // subsequent user-triggered spend or threshold change dispatches live push alerts immediately.
  const seenAlertKeysRef = useRef<Set<string> | null>(null);
  const mountSettledRef = useRef(false);

  useEffect(() => {
    const settleTimer = window.setTimeout(() => {
      mountSettledRef.current = true;
    }, 600);
    return () => window.clearTimeout(settleTimer);
  }, []);

  const report = useMemo(
    () =>
      evaluateBudgetAlerts({
        budgetId: activeBudgetId,
        budgetName: activeBudgetName,
        categories,
        categoryLimits,
        categoryTotals,
        preferences: prefs,
        sourceCurrency,
        displayCurrency,
        fxRatesToUsd: settings.fxRatesToUsd,
      }),
    [
      activeBudgetId,
      activeBudgetName,
      categories,
      categoryLimits,
      categoryTotals,
      prefs,
      sourceCurrency,
      displayCurrency,
      settings.fxRatesToUsd,
    ]
  );

  const dispatchPushPayload = useCallback(
    (payload: PushNotificationPayload) => {
      if (prefs.pushNotificationsEnabled) {
        if (
          typeof window !== 'undefined' &&
          typeof window.Notification !== 'undefined' &&
          window.Notification.permission === 'granted'
        ) {
          try {
            new window.Notification(payload.title, {
              body: payload.body,
              tag: payload.tag,
            });
          } catch {
            // Sandboxed iframe environments may restrict OS Notification constructor; in-app push queue handles delivery
          }
        }
        setPushToastQueue((prev) => {
          const deduped = prev.filter((item) => item.alertKey !== payload.alertKey);
          return [payload, ...deduped].slice(0, 3);
        });
      }
    },
    [prefs.pushNotificationsEnabled]
  );

  useEffect(() => {
    if (seenAlertKeysRef.current === null || !mountSettledRef.current) {
      seenAlertKeysRef.current = new Set(report.triggeredAlerts.map((a) => a.alertKey));
      return;
    }

    const newlyBreached = report.visibleAlerts.filter(
      (alert) => !seenAlertKeysRef.current?.has(alert.alertKey)
    );

    // Sync seen keys to active triggered alerts so if spending drops below threshold and crosses again later, it re-alerts
    seenAlertKeysRef.current = new Set(report.triggeredAlerts.map((a) => a.alertKey));

    if (newlyBreached.length > 0 && prefs.enabled) {
      for (const alert of newlyBreached) {
        dispatchPushPayload(buildBudgetPushNotificationPayload(alert));
      }
    }
  }, [report.triggeredAlerts, report.visibleAlerts, prefs.enabled, dispatchPushPayload]);

  // Auto-expire in-app push toasts after 9 seconds
  useEffect(() => {
    if (pushToastQueue.length === 0) return;
    const timer = window.setTimeout(() => {
      setPushToastQueue((prev) => prev.slice(0, -1));
    }, 9000);
    return () => window.clearTimeout(timer);
  }, [pushToastQueue]);

  // Draft state inside Configure Thresholds Modal
  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories]
  );

  const [draftDefaultPct, setDraftDefaultPct] = useState<string>(
    String(prefs.defaultThresholdPct)
  );
  const [draftRows, setDraftRows] = useState<
    Record<string, { limitAmount: string; thresholdPct: string; limitId?: string }>
  >({});
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!configModalOpen) return;
    setBrowserPushState(readBrowserNotificationState());
    setDraftDefaultPct(String(prefs.defaultThresholdPct));
    const scoped = new Map(
      categoryLimits
        .filter((l) => l.budgetId === activeBudgetId)
        .map((l) => [l.categoryId, l])
    );
    const nextRows: Record<
      string,
      { limitAmount: string; thresholdPct: string; limitId?: string }
    > = {};
    for (const cat of expenseCategories) {
      const lim = scoped.get(cat.id);
      nextRows[cat.id] = {
        limitId: lim?.id,
        limitAmount: lim ? String(lim.limitAmount) : '',
        thresholdPct: String(lim?.alertThresholdPct ?? prefs.defaultThresholdPct),
      };
    }
    setDraftRows(nextRows);
    setSavedNotice(null);
  }, [
    configModalOpen,
    activeBudgetId,
    categoryLimits,
    expenseCategories,
    prefs.defaultThresholdPct,
  ]);

  const handleRequestBrowserPermission = async () => {
    if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
      setBrowserPushState('unsupported');
      setPushStatusNotice(
        'Browser Notification API is unavailable in this environment; live in-app push alerts remain active.'
      );
      return;
    }
    try {
      const result = await window.Notification.requestPermission();
      setBrowserPushState(result);
      if (result === 'granted') {
        updateBudgetAlertPreferences({ pushNotificationsEnabled: true });
        setPushStatusNotice('Browser push notifications enabled.');
      } else {
        setPushStatusNotice(
          'Browser push permission blocked by browser or iframe policy; live in-app push alerts remain active.'
        );
      }
    } catch {
      setBrowserPushState(readBrowserNotificationState());
      setPushStatusNotice(
        'Browser push permission restricted in embedded frame; live in-app push alerts remain active.'
      );
    }
  };

  const handleSendTestAlert = () => {
    const sample = report.triggeredAlerts[0] ?? report.items[0];
    const payload: PushNotificationPayload = sample
      ? {
          ...buildBudgetPushNotificationPayload({
            ...sample,
            severity:
              sample.severity === 'nominal' ? 'threshold_warning' : sample.severity,
          }),
          alertKey: `test_push_${Date.now()}`,
        }
      : {
          alertKey: `test_push_${Date.now()}`,
          title: `Budget Threshold Alert: Software & Cloud (88.0%)`,
          body: `Test notification · Spending crossed your ${prefs.defaultThresholdPct}% threshold in ${activeBudgetName}.`,
          tag: 'budget-alert-test',
          severity: 'threshold_warning',
          categoryId: 'cat_software',
          categoryName: 'Software & Cloud',
          utilizationPct: 88,
          thresholdPct: prefs.defaultThresholdPct,
        };

    if (!prefs.pushNotificationsEnabled) {
      updateBudgetAlertPreferences({ pushNotificationsEnabled: true });
    }
    if (
      typeof window !== 'undefined' &&
      typeof window.Notification !== 'undefined' &&
      window.Notification.permission === 'granted'
    ) {
      try {
        new window.Notification(payload.title, {
          body: payload.body,
          tag: payload.tag,
        });
      } catch {
        // Fallback to in-app push toast
      }
    }
    setPushToastQueue((prev) => [payload, ...prev].slice(0, 3));
    setPushStatusNotice(`Dispatched push notification: "${payload.title}".`);
  };

  const handleSaveThresholds = (e: React.FormEvent) => {
    e.preventDefault();
    const nextDefault = clampThresholdPct(Number(draftDefaultPct), 80);
    updateBudgetAlertPreferences({
      defaultThresholdPct: nextDefault,
    });

    for (const cat of expenseCategories) {
      const row = draftRows[cat.id];
      if (!row) continue;
      const trimmedLimit = row.limitAmount.trim();
      if (!trimmedLimit) {
        if (row.limitId) {
          deleteCategoryLimit(row.limitId);
        }
        continue;
      }
      const parsedLimit = parseFloat(trimmedLimit);
      if (Number.isFinite(parsedLimit) && parsedLimit > 0) {
        const parsedPct = clampThresholdPct(Number(row.thresholdPct), nextDefault);
        upsertCategoryLimit(activeBudgetId, cat.id, parsedLimit, parsedPct);
      }
    }

    setSavedNotice('Saved category limits and alert thresholds.');
  };

  const acknowledgedCount = report.triggeredAlerts.length - report.visibleAlerts.length;
  const hasCriticalOverBudget = report.visibleAlerts.some(
    (a) => a.severity === 'over_budget'
  );

  return (
    <>
      {/* Live Push Notification Toast Stack (non-modal, bottom-right above modals) */}
      {pushToastQueue.length > 0 && (
        <div
          aria-live="polite"
          aria-label="Budget push notifications"
          className="fixed bottom-5 right-5 z-[70] w-full max-w-sm space-y-2.5 pointer-events-none px-4 sm:px-0"
        >
          {pushToastQueue.map((toast) => (
            <div
              key={toast.alertKey}
              role="status"
              className={`pointer-events-auto rounded-[20px] border p-4 shadow-lg backdrop-blur-md transition-opacity duration-150 ${
                toast.severity === 'over_budget'
                  ? 'border-rose-300 dark:border-rose-800 bg-white/95 dark:bg-slate-900/95'
                  : 'border-amber-300 dark:border-amber-800 bg-white/95 dark:bg-slate-900/95'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <BellRing
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      toast.severity === 'over_budget'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--md-on-surface)]">
                      {toast.title}
                    </p>
                    <p className="text-xs text-[var(--md-on-surface-variant)] mt-1 leading-relaxed">
                      {toast.body}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPushToastQueue((prev) =>
                      prev.filter((item) => item.alertKey !== toast.alertKey)
                    )
                  }
                  aria-label={`Dismiss notification for ${toast.categoryName}`}
                  className="p-1 rounded-lg text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Dashboard Visual Budget Alerts Warning Panel */}
      {prefs.enabled && report.visibleAlerts.length > 0 && (
        <section
          role="region"
          aria-label="Budget category threshold alerts"
          data-testid="budget-alerts-panel"
          className={`rounded-[24px] border p-5 space-y-4 ${
            hasCriticalOverBudget
              ? 'border-rose-300 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/30'
              : 'border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  hasCriticalOverBudget
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              />
              <div>
                <h2 className="text-sm font-bold text-[var(--md-on-surface)]">
                  Budget Threshold Alerts · {report.visibleAlerts.length}{' '}
                  {report.visibleAlerts.length === 1 ? 'Category Needs' : 'Categories Need'} Attention
                </h2>
                <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5 font-mono tabular-nums">
                  {report.overBudgetCount > 0
                    ? `${report.overBudgetCount} over limit · ${report.thresholdWarningCount} past threshold`
                    : `${report.thresholdWarningCount} exceeded alert threshold`}{' '}
                  · Default trigger {prefs.defaultThresholdPct}%
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {acknowledgedCount > 0 && (
                <button
                  type="button"
                  onClick={clearAcknowledgedBudgetAlerts}
                  className="m3-btn-outlined px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore ({acknowledgedCount})
                </button>
              )}
              <button
                type="button"
                onClick={onOpenConfigModal}
                className="m3-btn-filled px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Configure Thresholds
              </button>
            </div>
          </div>

          <div className="divide-y divide-[var(--md-outline-variant)]/70 border-t border-[var(--md-outline-variant)]/70 pt-1">
            {report.visibleAlerts.map((alert) => (
              <div
                key={alert.alertKey}
                className="py-3 first:pt-2.5 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-sm font-bold text-[var(--md-on-surface)]">
                        {alert.categoryName}
                      </span>
                      <span aria-hidden="true" className="text-[var(--md-on-surface-variant)]">
                        ·
                      </span>
                      <span
                        className={`font-semibold ${
                          alert.severity === 'over_budget'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {alert.severity === 'over_budget'
                          ? 'Over Budget'
                          : `Past ${alert.thresholdPct}% Threshold`}
                      </span>
                    </div>

                    <span className="font-mono tabular-nums text-xs font-semibold text-[var(--md-on-surface)]">
                      {formatMoney(alert.displaySpentAmount, alert.displayCurrency)} /{' '}
                      {formatMoney(alert.displayLimitAmount, alert.displayCurrency)} ·{' '}
                      {alert.utilizationPct.toFixed(1)}%
                    </span>
                  </div>

                  {/* Progress Bar with Threshold Marker */}
                  <div className="relative h-2 rounded-full bg-white/80 dark:bg-slate-900/70 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        alert.severity === 'over_budget'
                          ? 'bg-rose-600 dark:bg-rose-500'
                          : 'bg-amber-600 dark:bg-amber-500'
                      }`}
                      style={{ width: `${Math.min(100, alert.utilizationPct)}%` }}
                    />
                    <div
                      aria-hidden="true"
                      title={`Alert threshold: ${alert.thresholdPct}%`}
                      className="absolute top-0 bottom-0 w-0.5 bg-slate-900/60 dark:bg-white/70"
                      style={{ left: `${Math.min(99, alert.thresholdPct)}%` }}
                    />
                  </div>

                  <p className="text-xs text-[var(--md-on-surface-variant)]">{alert.detail}</p>
                </div>

                <div className="flex items-center gap-2 self-end lg:self-center shrink-0">
                  <button
                    type="button"
                    onClick={() => acknowledgeBudgetAlert(alert.alertKey)}
                    aria-label={`Acknowledge ${alert.categoryName} alert`}
                    className="m3-btn-outlined px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Acknowledge
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Compact status bar when all triggered alerts have been acknowledged */}
      {prefs.enabled &&
        report.visibleAlerts.length === 0 &&
        report.triggeredAlerts.length > 0 && (
          <section
            aria-label="Acknowledged budget alerts"
            className="m3-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 text-xs text-[var(--md-on-surface-variant)]">
              <Bell className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
              <span>
                All {report.triggeredAlerts.length} active budget threshold{' '}
                {report.triggeredAlerts.length === 1 ? 'warning is' : 'warnings are'} acknowledged
                for {activeBudgetName}.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={clearAcknowledgedBudgetAlerts}
                className="m3-btn-outlined px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Show Alerts ({report.triggeredAlerts.length})
              </button>
              <button
                type="button"
                onClick={onOpenConfigModal}
                className="m3-btn-tonal px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Configure Thresholds
              </button>
            </div>
          </section>
        )}

      {/* Configure Thresholds & Push Notifications Modal */}
      <Modal
        open={configModalOpen}
        onClose={onCloseConfigModal}
        title="Budget Alert Thresholds & Push Notifications"
        subtitle={`Set spending percentage triggers and push alerts for ${activeBudgetName}`}
        maxWidth="xl"
      >
        <form onSubmit={handleSaveThresholds} className="space-y-5">
          {/* Global Toggle & Push Delivery Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-[var(--md-outline-variant)]">
            <div className="space-y-2">
              <label className="flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.enabled}
                  onChange={(e) =>
                    updateBudgetAlertPreferences({ enabled: e.target.checked })
                  }
                  className="w-4 h-4 rounded accent-[var(--md-primary)]"
                />
                <span>Enable Dashboard Budget Alerts</span>
              </label>
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                Highlights categories on the Dashboard as soon as actual spending reaches their configured percentage threshold.
              </p>

              <div className="pt-2">
                <label
                  htmlFor="default-alert-threshold"
                  className="block text-xs font-semibold mb-1"
                >
                  Default Alert Threshold (%)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    id="default-alert-threshold"
                    type="number"
                    min={10}
                    max={100}
                    value={draftDefaultPct}
                    onChange={(e) => setDraftDefaultPct(e.target.value)}
                    className="m3-input w-24 px-3 py-1.5 text-xs font-mono tabular-nums"
                  />
                  <span className="text-xs text-[var(--md-on-surface-variant)]">
                    Applied when a category has no custom override
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <label className="flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.pushNotificationsEnabled}
                  onChange={(e) =>
                    updateBudgetAlertPreferences({
                      pushNotificationsEnabled: e.target.checked,
                    })
                  }
                  className="w-4 h-4 rounded accent-[var(--md-primary)]"
                />
                <span>Push Notifications on Threshold Breach</span>
              </label>
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                Browser permission:{' '}
                <strong className="font-mono">
                  {browserPushState === 'granted'
                    ? 'Granted (OS + In-App)'
                    : browserPushState === 'default'
                    ? 'Prompt Available'
                    : 'In-App Push Active'}
                </strong>
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {browserPushState !== 'granted' && (
                  <button
                    type="button"
                    onClick={handleRequestBrowserPermission}
                    className="m3-btn-outlined px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    Enable Browser Push
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSendTestAlert}
                  className="m3-btn-tonal px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  Send Test Push Alert
                </button>
              </div>
              {pushStatusNotice && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400">
                  {pushStatusNotice}
                </p>
              )}
            </div>
          </div>

          {/* Per-Category Monthly Limits & Alert Thresholds */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[var(--md-on-surface)]">
                Per-Category Limits & Thresholds ({sourceCurrency})
              </h3>
              <span className="text-xs text-[var(--md-on-surface-variant)]">
                Leave Monthly Limit blank to disable tracking for a category
              </span>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-[var(--md-outline-variant)] border border-[var(--md-outline-variant)] rounded-[16px]">
              {expenseCategories.map((cat) => {
                const row = draftRows[cat.id] ?? {
                  limitAmount: '',
                  thresholdPct: draftDefaultPct,
                };
                const spentSrc = Math.round((categoryTotals[cat.id] ?? 0) * 100) / 100;
                const spentDisp = convertCurrency(
                  spentSrc,
                  sourceCurrency,
                  displayCurrency,
                  settings.fxRatesToUsd
                );
                const parsedLim = parseFloat(row.limitAmount);
                const utilPct =
                  Number.isFinite(parsedLim) && parsedLim > 0
                    ? Math.round((spentSrc / parsedLim) * 1000) / 10
                    : null;

                return (
                  <div
                    key={cat.id}
                    className="px-4 py-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center text-xs"
                  >
                    <div className="sm:col-span-5 min-w-0">
                      <p className="font-semibold text-[var(--md-on-surface)] truncate">
                        {cat.name}
                      </p>
                      <p className="font-mono tabular-nums text-[11px] text-[var(--md-on-surface-variant)] mt-0.5">
                        Spent {formatMoney(spentDisp, displayCurrency)}
                        {utilPct !== null ? ` · ${utilPct.toFixed(1)}% used` : ''}
                      </p>
                    </div>

                    <div className="sm:col-span-3">
                      <label
                        htmlFor={`limit-amt-${cat.id}`}
                        className="block text-[11px] text-[var(--md-on-surface-variant)] mb-0.5"
                      >
                        Limit ({sourceCurrency})
                      </label>
                      <input
                        id={`limit-amt-${cat.id}`}
                        type="number"
                        min={0}
                        step="10"
                        placeholder="No limit"
                        value={row.limitAmount}
                        onChange={(e) =>
                          setDraftRows((prev) => ({
                            ...prev,
                            [cat.id]: { ...row, limitAmount: e.target.value },
                          }))
                        }
                        className="m3-input w-full px-2.5 py-1.5 text-xs font-mono tabular-nums"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label
                        htmlFor={`limit-pct-${cat.id}`}
                        className="block text-[11px] text-[var(--md-on-surface-variant)] mb-0.5"
                      >
                        Alert @ (%)
                      </label>
                      <input
                        id={`limit-pct-${cat.id}`}
                        type="number"
                        min={10}
                        max={100}
                        value={row.thresholdPct}
                        onChange={(e) =>
                          setDraftRows((prev) => ({
                            ...prev,
                            [cat.id]: { ...row, thresholdPct: e.target.value },
                          }))
                        }
                        className="m3-input w-full px-2.5 py-1.5 text-xs font-mono tabular-nums"
                      />
                    </div>

                    <div className="sm:col-span-1 flex justify-end pt-4 sm:pt-3">
                      {row.limitAmount.trim() !== '' && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftRows((prev) => ({
                              ...prev,
                              [cat.id]: { ...row, limitAmount: '' },
                            }))
                          }
                          aria-label={`Clear limit for ${cat.name}`}
                          className="p-1.5 rounded-lg text-[var(--md-on-surface-variant)] hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              {savedNotice && (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{savedNotice}</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCloseConfigModal}
                className="m3-btn-outlined px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Close
              </button>
              <button
                type="submit"
                className="m3-btn-filled px-5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Save Thresholds
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </>
  );
}
