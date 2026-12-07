import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Lock, Printer } from 'lucide-react';
import type { InventoryItem, Invoice, RecurringInvoiceSchedule } from '../domain/types';
import { FeatureGateService } from '../domain/featureFlags';
import { printInvoiceToPdf } from '../utils/fileExporters';
import { useBudgetStore } from '../store/useBudgetStore';
import { InvoicingSection } from '../components/business/InvoicingSection';
import { InvoicePipelineBoard } from '../components/business/InvoicePipelineBoard';
import { InvoiceBuilder } from '../components/business/InvoiceBuilder';
import { InventoryItemsLibrary } from '../components/business/InventoryItemsLibrary';
import { RecurringInvoiceSchedulesSection } from '../components/business/RecurringInvoiceSchedulesSection';
import { RecurringTemplatesSection } from '../components/business/RecurringTemplatesSection';
import {
  BankReconciliationSection,
  BillSplittingSection,
  TaxEstimationSection,
} from '../components/business/BusinessToolsSection';
import { PhysicalAssetsDepreciationTracker } from '../components/wealth/PhysicalAssetsDepreciationTracker';

type BusinessTab =
  | 'pipeline'
  | 'builder'
  | 'inventory'
  | 'physical_assets'
  | 'recurring_invoices'
  | 'invoicing'
  | 'templates'
  | 'reconciliation'
  | 'tax'
  | 'bill_splitting';

const VALID_BUSINESS_TABS = new Set<BusinessTab>([
  'pipeline',
  'builder',
  'inventory',
  'physical_assets',
  'recurring_invoices',
  'invoicing',
  'templates',
  'reconciliation',
  'tax',
  'bill_splitting',
]);

export function BusinessPage() {
  const {
    db,
    settings,
    setEdition,
    inventoryItems,
    recurringInvoiceSchedules,
    processDueRecurringInvoices,
  } = useBudgetStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab') as BusinessTab | null;
  const [activeTab, setActiveTab] = useState<BusinessTab>(
    requestedTab && VALID_BUSINESS_TABS.has(requestedTab) ? requestedTab : 'pipeline'
  );
  const [loadedInvoice, setLoadedInvoice] = useState<Invoice | null>(null);
  const [loadedSchedule, setLoadedSchedule] = useState<RecurringInvoiceSchedule | null>(null);
  const [queuedInventoryItem, setQueuedInventoryItem] = useState<{
    item: InventoryItem;
    nonce: number;
  } | null>(null);
  const [activeInvoiceNumber, setActiveInvoiceNumber] = useState<string>('');
  const [autoGenNotice, setAutoGenNotice] = useState<string | null>(null);

  const canInvoicing = FeatureGateService.isEnabled(settings.edition, 'invoicingPayables');
  const canRecon = FeatureGateService.isEnabled(settings.edition, 'bankReconciliation');
  const canTax = FeatureGateService.isEnabled(settings.edition, 'taxEstimation');
  const canSplit = FeatureGateService.isEnabled(settings.edition, 'billSplitting');

  const anyBusinessEnabled = canInvoicing || canRecon || canTax || canSplit;

  // Automatically check and generate any due recurring invoices when BusinessPage is opened
  useEffect(() => {
    const res = processDueRecurringInvoices();
    if (res.generatedInvoiceIds.length > 0) {
      setAutoGenNotice(
        `Automatically generated ${res.generatedInvoiceIds.length} due recurring invoice(s) and logged ${res.generatedTransactionIds.length} income transaction(s) in the Ledger.`
      );
    }
  }, [processDueRecurringInvoices]);

  useEffect(() => {
    if (requestedTab && VALID_BUSINESS_TABS.has(requestedTab) && requestedTab !== activeTab) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab, activeTab]);

  const handleSelectTab = (tab: BusinessTab) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const handlePrintCurrentInvoice = useCallback(
    (invoiceLabel?: string) => {
      printInvoiceToPdf(invoiceLabel || activeInvoiceNumber || 'Invoice');
    },
    [activeInvoiceNumber]
  );

  const handlePrintSavedInvoice = useCallback((invoice: Invoice) => {
    setLoadedSchedule(null);
    setLoadedInvoice(invoice);
    setActiveInvoiceNumber(invoice.invoiceNumber);
    setActiveTab('builder');
    // Allow React to mount #printable-invoice-sheet with the selected invoice before triggering window.print()
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        printInvoiceToPdf(invoice.invoiceNumber);
      }, 60);
    });
  }, []);

  const handleLoadScheduleIntoBuilder = useCallback((schedule: RecurringInvoiceSchedule) => {
    setLoadedInvoice(null);
    setLoadedSchedule(schedule);
    setActiveTab('builder');
  }, []);

  const handleUseInventoryItemInInvoice = useCallback((item: InventoryItem) => {
    setQueuedInventoryItem({ item, nonce: Date.now() });
    setActiveTab('builder');
  }, []);

  if (!anyBusinessEnabled) {
    return (
      <section className="m3-card p-8 sm:p-10 max-w-xl mx-auto text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] mx-auto flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight">
          Business Features Gated
        </h1>
        <p className="text-sm text-[var(--md-on-surface-variant)]">
          You are currently running the <strong className="capitalize">{settings.edition}</strong> edition.
          Switch to Business or Combined edition to unlock Invoice Builder, Recurring Invoices,
          Invoicing & Payables, Recurring Templates, Bank Reconciliation, Tax Estimation, and Bill Splitting.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setEdition('combined')}
            className="m3-btn-filled px-5 py-2.5 text-xs font-semibold"
          >
            Switch to Combined Edition
          </button>
          <Link to="/settings" className="m3-btn-outlined px-5 py-2.5 text-xs font-semibold">
            Open Edition Settings
          </Link>
        </div>
      </section>
    );
  }

  const activeScheduleCount = recurringInvoiceSchedules.filter((s) => s.active).length;

  const tabs: { id: BusinessTab; label: string; enabled: boolean }[] = [
    {
      id: 'pipeline',
      label: `Invoice Pipeline (${db.invoices.filter((i) => i.status !== 'draft').length})`,
      enabled: canInvoicing,
    },
    { id: 'builder', label: 'Invoice Builder', enabled: canInvoicing },
    {
      id: 'inventory',
      label: `Inventory Items (${inventoryItems.length})`,
      enabled: canInvoicing,
    },
    {
      id: 'physical_assets',
      label: `Physical Assets & Depreciation (${(db.physicalAssets ?? []).length})`,
      enabled: true,
    },
    {
      id: 'recurring_invoices',
      label: `Recurring Invoices (${activeScheduleCount})`,
      enabled: canInvoicing,
    },
    { id: 'invoicing', label: 'Invoicing & Payables', enabled: canInvoicing },
    { id: 'templates', label: 'Recurring Templates', enabled: true },
    { id: 'reconciliation', label: 'Bank Reconciliation', enabled: canRecon },
    { id: 'tax', label: 'Tax Estimation', enabled: canTax },
    { id: 'bill_splitting', label: 'Bill Splitting', enabled: canSplit },
  ];

  const enabledTabs = tabs.filter((t) => t.enabled);
  const currentTab = enabledTabs.some((t) => t.id === activeTab)
    ? activeTab
    : enabledTabs[0].id;

  return (
    <div className="space-y-7">
      <div className="no-print flex flex-col gap-4 border-b border-[var(--md-outline-variant)] pb-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
              Commercial Suite · {settings.edition} edition · {settings.currency}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
              Business Operations
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {canInvoicing && (
              <Link
                to="/portal"
                className="m3-btn-outlined px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                Client Portal
              </Link>
            )}
            {canInvoicing && currentTab === 'builder' && (
              <button
                type="button"
                onClick={() => handlePrintCurrentInvoice()}
                className="m3-btn-tonal px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Invoice (PDF)
              </button>
            )}
          </div>
        </div>

        {autoGenNotice && (
          <div
            role="status"
            className="rounded-[16px] bg-[var(--md-surface-container-low)] px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-2 border border-[var(--md-outline-variant)]"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{autoGenNotice}</span>
          </div>
        )}

        <div
          className="m3-segmented inline-flex flex-wrap items-center self-start"
          role="tablist"
          aria-label="Business modules"
        >
          {enabledTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={currentTab === tab.id}
              onClick={() => handleSelectTab(tab.id)}
              className={`px-4 py-2 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                currentTab === tab.id
                  ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)]'
                  : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {currentTab === 'pipeline' && (
        <InvoicePipelineBoard
          mode="full"
          defaultView="kanban"
          referenceDate="2026-11-23"
          displayCurrency={settings.currency}
          onSelectInvoice={(inv) => {
            setLoadedSchedule(null);
            setLoadedInvoice(inv);
            setActiveInvoiceNumber(inv.invoiceNumber);
            handleSelectTab('builder');
          }}
          onCreateInvoice={() => {
            setLoadedInvoice(null);
            setLoadedSchedule(null);
            handleSelectTab('builder');
          }}
        />
      )}
      {currentTab === 'builder' && (
        <InvoiceBuilder
          initialInvoice={loadedInvoice}
          initialSchedule={loadedSchedule}
          queuedInventoryItem={queuedInventoryItem}
          onActiveInvoiceNumberChange={setActiveInvoiceNumber}
          onPrintInvoice={handlePrintCurrentInvoice}
        />
      )}
      {currentTab === 'inventory' && (
        <InventoryItemsLibrary onUseInInvoice={handleUseInventoryItemInInvoice} />
      )}
      {currentTab === 'physical_assets' && <PhysicalAssetsDepreciationTracker />}
      {currentTab === 'recurring_invoices' && (
        <RecurringInvoiceSchedulesSection
          onLoadScheduleIntoBuilder={handleLoadScheduleIntoBuilder}
          onOpenBuilderForNewSchedule={() => {
            setLoadedInvoice(null);
            setLoadedSchedule(null);
            setActiveTab('builder');
          }}
        />
      )}
      {currentTab === 'invoicing' && (
        <InvoicingSection
          onOpenBuilder={() => {
            setLoadedInvoice(null);
            setLoadedSchedule(null);
            setActiveTab('builder');
          }}
          onPrintInvoice={handlePrintSavedInvoice}
        />
      )}
      {currentTab === 'templates' && <RecurringTemplatesSection />}
      {currentTab === 'reconciliation' && <BankReconciliationSection />}
      {currentTab === 'tax' && <TaxEstimationSection />}
      {currentTab === 'bill_splitting' && <BillSplittingSection />}
    </div>
  );
}
