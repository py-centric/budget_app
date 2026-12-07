import React, { useMemo, useState } from 'react';
import {
  Truck,
  Plus,
  CheckCircle2,
  Calendar,
  ChevronDown,
  ChevronUp,
  Edit3,
  Trash2,
  FileCheck2,
  Calculator,
} from 'lucide-react';
import { useBudgetStore } from '../../store/useBudgetStore';
import type {
  DepreciationMethod,
  PhysicalAsset,
  PhysicalAssetCategory,
} from '../../domain/types';
import {
  DEPRECIATION_METHODS,
  PHYSICAL_ASSET_CATEGORIES,
  calculateDepreciationSchedule,
  evaluatePhysicalAssetsPortfolio,
} from '../../domain/physicalAssetsAndDividends';
import {
  convertDisplayValue,
  formatMoney,
  resolveDisplayCurrency,
} from '../../domain/financeEngine';
import { Modal } from '../Modal';

export function PhysicalAssetsDepreciationTracker() {
  const {
    db,
    settings,
    physicalAssets,
    addPhysicalAsset,
    updatePhysicalAsset,
    deletePhysicalAsset,
    recordAnnualDepreciation,
    recordAllDueAnnualDepreciation,
  } = useBudgetStore();

  const activeBudget =
    db.budgets.find((b) => b.id === db.activeBudgetId) ?? db.budgets[0];
  const baseCurrency = activeBudget?.currency ?? settings.currency;
  const displayCurrency = resolveDisplayCurrency(settings, activeBudget);

  const fmtVal = (amount: number): string => {
    const converted = convertDisplayValue(amount, baseCurrency, settings, displayCurrency);
    return formatMoney(converted, displayCurrency);
  };

  const [selectedFiscalYear, setSelectedFiscalYear] = useState<number>(2026);
  const [expandedAssetId, setExpandedAssetId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Add / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<PhysicalAsset | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [categoryInput, setCategoryInput] = useState<PhysicalAssetCategory>('machinery');
  const [serialInput, setSerialInput] = useState('');
  const [purchaseDateInput, setPurchaseDateInput] = useState('2026-01-15');
  const [purchaseCostInput, setPurchaseCostInput] = useState('24000');
  const [salvageValueInput, setSalvageValueInput] = useState('3000');
  const [usefulLifeInput, setUsefulLifeInput] = useState('7');
  const [methodInput, setMethodInput] = useState<DepreciationMethod>('straight_line');
  const [expenseCategoryIdInput, setExpenseCategoryIdInput] = useState('cat_depreciation');
  const [accountIdInput, setAccountIdInput] = useState(
    db.accounts.find((a) => a.type === 'business')?.id ?? db.accounts[0]?.id ?? 'acc_business'
  );
  const [notesInput, setNotesInput] = useState('');
  const [autoRecordOnSave, setAutoRecordOnSave] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const portfolio = useMemo(
    () => evaluatePhysicalAssetsPortfolio(physicalAssets, selectedFiscalYear),
    [physicalAssets, selectedFiscalYear]
  );

  // Live preview of annual depreciation inside the Add/Edit modal
  const liveModalPreview = useMemo(() => {
    const cost = Math.max(0, Number(purchaseCostInput) || 0);
    const salvage = Math.max(0, Math.min(cost, Number(salvageValueInput) || 0));
    const life = Math.max(1, Math.min(50, Math.round(Number(usefulLifeInput) || 1)));
    const tempAsset: PhysicalAsset = {
      id: 'preview',
      name: nameInput || 'Preview Asset',
      category: categoryInput,
      purchaseDate: purchaseDateInput || '2026-01-15',
      purchaseCost: cost,
      salvageValue: salvage,
      usefulLifeYears: life,
      depreciationMethod: methodInput,
      expenseCategoryId: expenseCategoryIdInput,
      accountId: accountIdInput,
      depreciationRecords: [],
    };
    return calculateDepreciationSchedule(tempAsset, selectedFiscalYear);
  }, [
    nameInput,
    categoryInput,
    purchaseDateInput,
    purchaseCostInput,
    salvageValueInput,
    usefulLifeInput,
    methodInput,
    expenseCategoryIdInput,
    accountIdInput,
    selectedFiscalYear,
  ]);

  const openAddModal = () => {
    setEditingAsset(null);
    setNameInput('');
    setCategoryInput('machinery');
    setSerialInput('');
    setPurchaseDateInput('2026-01-15');
    setPurchaseCostInput('24000');
    setSalvageValueInput('3000');
    setUsefulLifeInput('7');
    setMethodInput('straight_line');
    setExpenseCategoryIdInput(
      db.categories.some((c) => c.id === 'cat_depreciation') ? 'cat_depreciation' : 'cat_office'
    );
    setAccountIdInput(
      db.accounts.find((a) => a.type === 'business')?.id ?? db.accounts[0]?.id ?? 'acc_business'
    );
    setNotesInput('');
    setAutoRecordOnSave(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (asset: PhysicalAsset) => {
    setEditingAsset(asset);
    setNameInput(asset.name);
    setCategoryInput(asset.category);
    setSerialInput(asset.serialOrIdentifier ?? '');
    setPurchaseDateInput(asset.purchaseDate);
    setPurchaseCostInput(String(asset.purchaseCost));
    setSalvageValueInput(String(asset.salvageValue));
    setUsefulLifeInput(String(asset.usefulLifeYears));
    setMethodInput(asset.depreciationMethod);
    setExpenseCategoryIdInput(asset.expenseCategoryId);
    setAccountIdInput(asset.accountId);
    setNotesInput(asset.notes ?? '');
    setAutoRecordOnSave(false);
    setFormError(null);
    setModalOpen(true);
  };

  const handleCategoryChange = (nextCat: PhysicalAssetCategory) => {
    setCategoryInput(nextCat);
    if (!editingAsset) {
      const catMeta = PHYSICAL_ASSET_CATEGORIES.find((c) => c.id === nextCat);
      if (catMeta) {
        setUsefulLifeInput(String(catMeta.defaultUsefulLifeYears));
      }
    }
  };

  const handleSaveAsset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      setFormError('Enter a physical asset name (e.g. CNC Milling Machine, Fleet Delivery Van).');
      return;
    }

    const purchaseCost = Number(purchaseCostInput);
    if (!Number.isFinite(purchaseCost) || purchaseCost <= 0) {
      setFormError('Enter a valid purchase cost greater than zero.');
      return;
    }

    const salvageValue = Number(salvageValueInput);
    if (!Number.isFinite(salvageValue) || salvageValue < 0 || salvageValue > purchaseCost) {
      setFormError('Salvage value must be between 0 and the purchase cost.');
      return;
    }

    const usefulLifeYears = Math.round(Number(usefulLifeInput));
    if (!Number.isFinite(usefulLifeYears) || usefulLifeYears < 1 || usefulLifeYears > 50) {
      setFormError('Useful life must be between 1 and 50 years.');
      return;
    }

    if (editingAsset) {
      updatePhysicalAsset({
        ...editingAsset,
        name: trimmedName,
        category: categoryInput,
        serialOrIdentifier: serialInput.trim() || undefined,
        purchaseDate: purchaseDateInput || '2026-01-15',
        purchaseCost,
        salvageValue,
        usefulLifeYears,
        depreciationMethod: methodInput,
        expenseCategoryId: expenseCategoryIdInput,
        accountId: accountIdInput,
        notes: notesInput.trim() || undefined,
      });
      setStatusBanner(
        `Updated "${trimmedName}" · Annual depreciation recalculated to ${fmtVal(
          liveModalPreview.currentYearAnnualDepreciation
        )}/yr.`
      );
    } else {
      addPhysicalAsset(
        {
          name: trimmedName,
          category: categoryInput,
          serialOrIdentifier: serialInput.trim() || undefined,
          purchaseDate: purchaseDateInput || '2026-01-15',
          purchaseCost,
          salvageValue,
          usefulLifeYears,
          depreciationMethod: methodInput,
          expenseCategoryId: expenseCategoryIdInput,
          accountId: accountIdInput,
          notes: notesInput.trim() || undefined,
        },
        {
          autoRecordCurrentYear: autoRecordOnSave,
          fiscalYear: selectedFiscalYear,
          recordedDate: '2026-11-23',
        }
      );
      setStatusBanner(
        autoRecordOnSave
          ? `Added "${trimmedName}" and recorded FY ${selectedFiscalYear} annual depreciation (${fmtVal(
              liveModalPreview.currentYearAnnualDepreciation
            )}) to the Ledger.`
          : `Added "${trimmedName}" with ${fmtVal(
              liveModalPreview.currentYearAnnualDepreciation
            )}/yr annual depreciation schedule.`
      );
    }

    setModalOpen(false);
  };

  const handleRecordSingleAssetDepreciation = (asset: PhysicalAsset, fiscalYear: number) => {
    const res = recordAnnualDepreciation(asset.id, {
      fiscalYear,
      recordedDate: '2026-11-23',
      syncToLedger: true,
    });
    if (res) {
      setStatusBanner(
        `Recorded FY ${res.fiscalYear} annual depreciation of ${fmtVal(res.amount)} for "${asset.name}" in the Ledger.`
      );
    }
  };

  const handleRecordAllDue = () => {
    const res = recordAllDueAnnualDepreciation(selectedFiscalYear, '2026-11-23');
    if (res.recordedCount > 0) {
      setStatusBanner(
        `Automatically calculated and recorded FY ${selectedFiscalYear} depreciation for ${
          res.recordedCount
        } physical ${res.recordedCount === 1 ? 'asset' : 'assets'} (${fmtVal(
          res.totalAmount
        )} total) to the Ledger.`
      );
    } else {
      setStatusBanner(
        `All physical assets already have FY ${selectedFiscalYear} annual depreciation recorded in the Ledger.`
      );
    }
  };

  return (
    <section
      data-testid="physical-assets-depreciation-tracker"
      className="m3-card p-5 sm:p-6 space-y-5"
      aria-label="Physical Assets and Annual Depreciation Tracker"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[var(--md-outline-variant)] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Truck className="w-5 h-5 text-[var(--md-primary)] shrink-0" />
            <h2 className="font-display text-lg font-bold tracking-tight">
              Physical Assets &amp; Annual Depreciation Schedule
            </h2>
            <span className="text-xs font-mono text-[var(--md-on-surface-variant)]">
              · Machinery, Vehicles &amp; Equipment
            </span>
          </div>
          <p className="text-xs text-[var(--md-on-surface-variant)]">
            Automatically calculates annual depreciation from purchase cost, salvage value, and useful life, and records annual depreciation expenses to the Ledger.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5">
            <label
              htmlFor="depreciation-fiscal-year"
              className="text-xs font-semibold text-[var(--md-on-surface-variant)] whitespace-nowrap"
            >
              Fiscal Year:
            </label>
            <select
              id="depreciation-fiscal-year"
              data-testid="depreciation-fiscal-year-select"
              value={selectedFiscalYear}
              onChange={(e) => setSelectedFiscalYear(Number(e.target.value))}
              className="m3-input px-2.5 py-1.5 text-xs font-mono font-semibold"
            >
              {[2024, 2025, 2026, 2027, 2028, 2029, 2030].map((yr) => (
                <option key={yr} value={yr}>
                  FY {yr}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            data-testid="record-all-depreciation-btn"
            onClick={handleRecordAllDue}
            className="m3-btn-tonal px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            Record All Due (FY {selectedFiscalYear})
          </button>

          <button
            type="button"
            data-testid="add-physical-asset-btn"
            onClick={openAddModal}
            className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Physical Asset
          </button>
        </div>
      </div>

      {statusBanner && (
        <div
          role="status"
          data-testid="depreciation-status-banner"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium text-emerald-950 dark:text-emerald-200"
        >
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span>{statusBanner}</span>
          </span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-[11px] font-semibold underline whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4-Card KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
          <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Carrying Net Book Value
          </span>
          <p
            data-testid="physical-assets-book-value"
            className="font-mono tabular-nums text-xl font-bold tracking-tight"
          >
            {fmtVal(portfolio.totalCurrentBookValue)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
            Cost {fmtVal(portfolio.totalPurchaseCost)} · Salvage {fmtVal(portfolio.totalSalvageValue)}
          </p>
        </div>

        <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
          <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Annual Depreciation (FY {selectedFiscalYear})
          </span>
          <p
            data-testid="physical-assets-annual-depreciation"
            className="font-mono tabular-nums text-xl font-bold tracking-tight text-amber-700 dark:text-amber-400"
          >
            {fmtVal(portfolio.totalAnnualDepreciation)}/yr
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
            {fmtVal(portfolio.totalMonthlyDepreciation)}/mo equivalent expense
          </p>
        </div>

        <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
          <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            Accumulated Depreciation
          </span>
          <p
            data-testid="physical-assets-accumulated-depreciation"
            className="font-mono tabular-nums text-xl font-bold tracking-tight"
          >
            {fmtVal(portfolio.totalAccumulatedDepreciation)}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
            {portfolio.overallDepreciatedPct.toFixed(1)}% of {fmtVal(portfolio.totalDepreciableBase)} depreciable base
          </p>
        </div>

        <div className="rounded-[18px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-1">
          <span className="text-xs font-medium text-[var(--md-on-surface-variant)]">
            FY {selectedFiscalYear} Ledger Posting
          </span>
          <p
            data-testid="physical-assets-posting-status"
            className="font-mono tabular-nums text-xl font-bold tracking-tight"
          >
            {portfolio.recordedCountThisYear} Recorded · {portfolio.pendingRecordCountThisYear} Due
          </p>
          <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
            {portfolio.evaluatedAssets.length} active physical{' '}
            {portfolio.evaluatedAssets.length === 1 ? 'asset' : 'assets'} tracked
          </p>
        </div>
      </div>

      {/* Assets Register Table */}
      {portfolio.evaluatedAssets.length === 0 ? (
        <div className="rounded-[18px] border border-dashed border-[var(--md-outline-variant)] p-8 text-center space-y-3">
          <Truck className="w-7 h-7 mx-auto text-[var(--md-on-surface-variant)]" />
          <div className="space-y-1">
            <p className="text-sm font-semibold">No Physical Assets Registered</p>
            <p className="text-xs text-[var(--md-on-surface-variant)]">
              Add machinery, vehicles, or production equipment to calculate annual depreciation and automatically post annual expenses to the Ledger.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add First Physical Asset
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table
            data-testid="physical-assets-table"
            className="w-full text-left border-collapse"
          >
            <thead>
              <tr className="border-b border-[var(--md-outline-variant)] text-[11px] font-semibold text-[var(--md-on-surface-variant)]">
                <th className="py-2.5 pr-3 min-w-[220px]">Physical Asset &amp; Classification</th>
                <th className="py-2.5 px-2.5 text-right">Cost &amp; Salvage</th>
                <th className="py-2.5 px-2.5 text-right">Useful Life &amp; Method</th>
                <th className="py-2.5 px-2.5 text-right">Annual Expense (FY {selectedFiscalYear})</th>
                <th className="py-2.5 px-2.5 text-right">Net Book Value</th>
                <th className="py-2.5 pl-2.5 text-right">Ledger Posting &amp; Schedule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--md-outline-variant)] text-sm">
              {portfolio.evaluatedAssets.map((item) => {
                const { asset } = item;
                const catMeta =
                  PHYSICAL_ASSET_CATEGORIES.find((c) => c.id === asset.category) ??
                  PHYSICAL_ASSET_CATEGORIES[0];
                const methodMeta =
                  DEPRECIATION_METHODS.find((m) => m.id === asset.depreciationMethod) ??
                  DEPRECIATION_METHODS[0];
                const isExpanded = expandedAssetId === asset.id;

                return (
                  <React.Fragment key={asset.id}>
                    <tr
                      data-testid={`physical-asset-row-${asset.id}`}
                      className="hover:bg-[var(--md-surface-container-low)] transition-colors"
                    >
                      <td className="py-3.5 pr-3 min-w-[220px]">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-[var(--md-on-surface)]">
                            {asset.name}
                          </p>
                          <p className="text-[11px] text-[var(--md-on-surface-variant)] mt-0.5">
                            {catMeta.label}
                            {asset.serialOrIdentifier ? ` · ${asset.serialOrIdentifier}` : ''} ·{' '}
                            <span className="font-mono">{asset.purchaseDate}</span>
                          </p>
                        </div>
                      </td>

                      <td className="py-3.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold">{fmtVal(item.purchaseCost)}</div>
                        <div className="text-[11px] text-[var(--md-on-surface-variant)]">
                          Salvage {fmtVal(item.salvageValue)}
                        </div>
                      </td>

                      <td className="py-3.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold">{item.usefulLifeYears} yrs</div>
                        <div className="text-[11px] font-sans text-[var(--md-on-surface-variant)]">
                          {methodMeta.label} · {item.remainingUsefulLifeYears}yr rem
                        </div>
                      </td>

                      <td className="py-3.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                        <div
                          data-testid={`asset-annual-depreciation-${asset.id}`}
                          className="font-bold text-amber-700 dark:text-amber-400"
                        >
                          {fmtVal(item.currentYearAnnualDepreciation)}/yr
                        </div>
                        <div className="text-[11px] text-[var(--md-on-surface-variant)]">
                          {fmtVal(item.currentYearMonthlyDepreciation)}/mo
                        </div>
                      </td>

                      <td className="py-3.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                        <div
                          data-testid={`asset-book-value-${asset.id}`}
                          className="font-bold text-emerald-700 dark:text-emerald-400"
                        >
                          {fmtVal(item.currentBookValue)}
                        </div>
                        <div className="text-[11px] text-[var(--md-on-surface-variant)]">
                          Accum {fmtVal(item.accumulatedDepreciationToDate)} ({item.depreciatedProgressPct.toFixed(0)}%)
                        </div>
                      </td>

                      <td className="py-3.5 pl-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {item.isCurrentYearRecorded ? (
                            <span
                              data-testid={`asset-recorded-status-${asset.id}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 px-2 py-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              Recorded FY {selectedFiscalYear}
                            </span>
                          ) : item.currentYearAnnualDepreciation > 0 ? (
                            <button
                              type="button"
                              data-testid={`record-depreciation-btn-${asset.id}`}
                              onClick={() =>
                                handleRecordSingleAssetDepreciation(asset, selectedFiscalYear)
                              }
                              className="m3-btn-tonal px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              Record FY {selectedFiscalYear}
                            </button>
                          ) : (
                            <span className="text-xs text-[var(--md-on-surface-variant)] px-2">
                              Fully Depreciated
                            </span>
                          )}

                          <button
                            type="button"
                            data-testid={`toggle-schedule-btn-${asset.id}`}
                            onClick={() =>
                              setExpandedAssetId((prev) => (prev === asset.id ? null : asset.id))
                            }
                            aria-expanded={isExpanded}
                            className="m3-btn-outlined px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            Schedule
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(asset)}
                            aria-label={`Edit ${asset.name}`}
                            className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            data-testid={`delete-physical-asset-${asset.id}`}
                            onClick={() => deletePhysicalAsset(asset.id)}
                            aria-label={`Delete ${asset.name}`}
                            className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-700 dark:hover:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr
                        data-testid={`asset-schedule-drawer-${asset.id}`}
                        className="bg-[var(--md-surface-container-low)]"
                      >
                        <td colSpan={6} className="p-4">
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <h3 className="text-xs font-bold text-[var(--md-on-surface)]">
                                  Multi-Year Depreciation Schedule -- {asset.name}
                                </h3>
                                <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                                  Formula: {methodMeta.formulaSummary} · Depreciable Base{' '}
                                  <span className="font-mono font-semibold">
                                    {fmtVal(item.depreciableBase)}
                                  </span>{' '}
                                  over {item.usefulLifeYears} years to Salvage Value{' '}
                                  <span className="font-mono font-semibold">
                                    {fmtVal(item.salvageValue)}
                                  </span>
                                </p>
                              </div>
                            </div>

                            <div className="overflow-x-auto">
                              <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                  <tr className="border-b border-[var(--md-outline-variant)] text-[11px] font-semibold text-[var(--md-on-surface-variant)]">
                                    <th className="py-2 pr-3">Year</th>
                                    <th className="py-2 px-3">Fiscal Year</th>
                                    <th className="py-2 px-3 text-right">Opening Book Value</th>
                                    <th className="py-2 px-3 text-right">Annual Depreciation</th>
                                    <th className="py-2 px-3 text-right">Monthly Rate</th>
                                    <th className="py-2 px-3 text-right">Accumulated Depreciation</th>
                                    <th className="py-2 px-3 text-right">Ending Book Value</th>
                                    <th className="py-2 pl-3 text-right">Ledger Status</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--md-outline-variant)] font-mono tabular-nums">
                                  {item.schedule.map((row) => (
                                    <tr
                                      key={row.fiscalYear}
                                      className={
                                        row.fiscalYear === selectedFiscalYear
                                          ? 'bg-[var(--md-primary-container)]/25 font-semibold'
                                          : ''
                                      }
                                    >
                                      <td className="py-2 pr-3">Year {row.yearIndex}</td>
                                      <td className="py-2 px-3">FY {row.fiscalYear}</td>
                                      <td className="py-2 px-3 text-right">
                                        {fmtVal(row.openingBookValue)}
                                      </td>
                                      <td className="py-2 px-3 text-right text-amber-700 dark:text-amber-400">
                                        -{fmtVal(row.annualDepreciation)}
                                      </td>
                                      <td className="py-2 px-3 text-right text-[var(--md-on-surface-variant)]">
                                        {fmtVal(row.monthlyDepreciation)}/mo
                                      </td>
                                      <td className="py-2 px-3 text-right">
                                        {fmtVal(row.accumulatedDepreciation)} ({row.depreciatedPct.toFixed(0)}%)
                                      </td>
                                      <td className="py-2 px-3 text-right text-emerald-700 dark:text-emerald-400">
                                        {fmtVal(row.endingBookValue)}
                                      </td>
                                      <td className="py-2 pl-3 text-right font-sans">
                                        {row.isRecorded ? (
                                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                                            <CheckCircle2 className="w-3 h-3" />
                                            Recorded ({row.record?.recordedDate})
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleRecordSingleAssetDepreciation(
                                                asset,
                                                row.fiscalYear
                                              )
                                            }
                                            className="text-[var(--md-primary)] hover:underline font-semibold"
                                          >
                                            Record FY {row.fiscalYear}
                                          </button>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Physical Asset Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingAsset
            ? `Edit Physical Asset -- ${editingAsset.name}`
            : 'Add Physical Asset & Calculate Annual Depreciation'
        }
        subtitle="Enter purchase cost, salvage value, and useful life to generate a multi-year depreciation schedule"
        maxWidth="lg"
      >
        <form onSubmit={handleSaveAsset} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pa-name" className="block text-xs font-medium mb-1">
                Asset Name / Description
              </label>
              <input
                id="pa-name"
                data-testid="pa-name-input"
                type="text"
                required
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g. Industrial 3D Laser Printer or Cargo Van"
                className="m3-input w-full px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="pa-category" className="block text-xs font-medium mb-1">
                Asset Classification
              </label>
              <select
                id="pa-category"
                data-testid="pa-category-select"
                value={categoryInput}
                onChange={(e) => handleCategoryChange(e.target.value as PhysicalAssetCategory)}
                className="m3-input w-full px-3.5 py-2 text-sm"
              >
                {PHYSICAL_ASSET_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pa-serial" className="block text-xs font-medium mb-1">
                Serial Number / VIN / Asset Tag (Optional)
              </label>
              <input
                id="pa-serial"
                data-testid="pa-serial-input"
                type="text"
                value={serialInput}
                onChange={(e) => setSerialInput(e.target.value)}
                placeholder="e.g. SN-442910 or VIN-1FT..."
                className="m3-input w-full px-3.5 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="pa-purchase-date" className="block text-xs font-medium mb-1">
                Acquisition / In-Service Date
              </label>
              <input
                id="pa-purchase-date"
                data-testid="pa-date-input"
                type="date"
                required
                value={purchaseDateInput}
                onChange={(e) => setPurchaseDateInput(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="pa-cost" className="block text-xs font-medium mb-1">
                Purchase Cost ({baseCurrency})
              </label>
              <input
                id="pa-cost"
                data-testid="pa-cost-input"
                type="number"
                step="0.01"
                min="1"
                required
                value={purchaseCostInput}
                onChange={(e) => setPurchaseCostInput(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="pa-salvage" className="block text-xs font-medium mb-1">
                Salvage Value ({baseCurrency})
              </label>
              <input
                id="pa-salvage"
                data-testid="pa-salvage-input"
                type="number"
                step="0.01"
                min="0"
                required
                value={salvageValueInput}
                onChange={(e) => setSalvageValueInput(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="pa-useful-life" className="block text-xs font-medium mb-1">
                Useful Life (Years)
              </label>
              <input
                id="pa-useful-life"
                data-testid="pa-life-input"
                type="number"
                step="1"
                min="1"
                max="50"
                required
                value={usefulLifeInput}
                onChange={(e) => setUsefulLifeInput(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="pa-method" className="block text-xs font-medium mb-1">
                Depreciation Method
              </label>
              <select
                id="pa-method"
                data-testid="pa-method-select"
                value={methodInput}
                onChange={(e) => setMethodInput(e.target.value as DepreciationMethod)}
                className="m3-input w-full px-3.5 py-2 text-sm"
              >
                {DEPRECIATION_METHODS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="pa-expense-cat" className="block text-xs font-medium mb-1">
                Ledger Expense Category
              </label>
              <select
                id="pa-expense-cat"
                value={expenseCategoryIdInput}
                onChange={(e) => setExpenseCategoryIdInput(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm"
              >
                {db.categories
                  .filter((c) => c.type === 'expense')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label htmlFor="pa-account" className="block text-xs font-medium mb-1">
                Ledger Account
              </label>
              <select
                id="pa-account"
                value={accountIdInput}
                onChange={(e) => setAccountIdInput(e.target.value)}
                className="m3-input w-full px-3.5 py-2 text-sm"
              >
                {db.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live Automatic Depreciation Preview Box */}
          <div
            data-testid="pa-modal-live-preview"
            className="rounded-[16px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-4 space-y-2"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--md-on-surface)]">
              <Calculator className="w-3.5 h-3.5 text-[var(--md-primary)]" />
              <span>Automatic Annual Depreciation Calculation Preview</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-[var(--md-on-surface-variant)]">Depreciable Base</span>
                <p
                  data-testid="pa-preview-depreciable-base"
                  className="font-mono tabular-nums font-bold mt-0.5"
                >
                  {fmtVal(liveModalPreview.depreciableBase)}
                </p>
              </div>
              <div>
                <span className="text-[var(--md-on-surface-variant)]">Annual Depreciation</span>
                <p
                  data-testid="pa-preview-annual-depreciation"
                  className="font-mono tabular-nums font-bold text-amber-700 dark:text-amber-400 mt-0.5"
                >
                  {fmtVal(liveModalPreview.currentYearAnnualDepreciation)}/yr
                </p>
              </div>
              <div>
                <span className="text-[var(--md-on-surface-variant)]">Monthly Equivalent</span>
                <p className="font-mono tabular-nums font-bold mt-0.5">
                  {fmtVal(liveModalPreview.currentYearMonthlyDepreciation)}/mo
                </p>
              </div>
              <div>
                <span className="text-[var(--md-on-surface-variant)]">Year-1 End Book Value</span>
                <p className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {fmtVal(
                    liveModalPreview.schedule[0]?.endingBookValue ??
                      liveModalPreview.currentBookValue
                  )}
                </p>
              </div>
            </div>
          </div>

          {!editingAsset && (
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="physical-asset-auto-record-checkbox"
                checked={autoRecordOnSave}
                onChange={(e) => setAutoRecordOnSave(e.target.checked)}
                className="rounded border-[var(--md-outline)]"
              />
              <span>
                Automatically record FY {selectedFiscalYear} annual depreciation expense (
                <strong className="font-mono">
                  {fmtVal(liveModalPreview.currentYearAnnualDepreciation)}
                </strong>
                ) in the Ledger upon saving
              </span>
            </label>
          )}

          {formError && (
            <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--md-outline-variant)]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="m3-btn-outlined px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="pa-modal-save-btn"
              className="m3-btn-filled px-5 py-2 text-xs font-semibold"
            >
              {editingAsset ? 'Save Asset Changes' : 'Add Physical Asset'}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
