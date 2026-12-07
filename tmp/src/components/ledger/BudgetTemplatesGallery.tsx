import React, { useMemo, useState } from 'react';
import { Layers, Plus, Play, Trash2, ChevronDown, ChevronUp, CheckCircle2 } from 'lucide-react';
import type { BudgetTemplate, BudgetTemplateCategory } from '../../domain/types';
import {
  getNextSuggestedCycleStart,
  normalizeBudgetTemplates,
} from '../../domain/budgetTemplates';
import { formatMoney } from '../../domain/financeEngine';
import { useBudgetStore } from '../../store/useBudgetStore';
import { useI18n } from '../../hooks/useI18n';
import { Modal } from '../Modal';

interface BudgetTemplatesGalleryProps {
  currency: string;
}

export function BudgetTemplatesGallery({ currency }: BudgetTemplatesGalleryProps) {
  const {
    db,
    budgetTemplates,
    saveBudgetTemplateFromCurrent,
    applyBudgetTemplateToFutureCycles,
    deleteBudgetTemplate,
  } = useBudgetStore();
  const { t, monthName } = useI18n();

  const [categoryFilter, setCategoryFilter] = useState<'all' | BudgetTemplateCategory>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Save Template Modal state
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplDesc, setTplDesc] = useState('');
  const [tplCategory, setTplCategory] = useState<BudgetTemplateCategory>('combined');
  const [captureMode, setCaptureMode] = useState<'all_periods' | 'active_only'>('all_periods');
  const [saveError, setSaveError] = useState<string | null>(null);

  // Apply Template Modal state
  const [applyingTemplate, setApplyingTemplate] = useState<BudgetTemplate | null>(null);
  const [startYear, setStartYear] = useState(2026);
  const [startMonth, setStartMonth] = useState(12);
  const [periodsToCreate, setPeriodsToCreate] = useState(3);
  const [activateFirst, setActivateFirst] = useState(true);

  const normalizedTemplates = useMemo(
    () => normalizeBudgetTemplates(budgetTemplates),
    [budgetTemplates]
  );

  const catNameMap = useMemo(
    () => new Map(db.categories.map((c) => [c.id, c.name])),
    [db.categories]
  );

  const visibleTemplates = useMemo(
    () =>
      categoryFilter === 'all'
        ? normalizedTemplates
        : normalizedTemplates.filter((tpl) => (tpl.category ?? 'combined') === categoryFilter),
    [normalizedTemplates, categoryFilter]
  );

  const openSaveModal = () => {
    setTplName(`My ${db.budgets.length}-Period Blueprint`);
    setTplDesc('Saved multi-period budget plan with category ceilings and milestones.');
    setTplCategory('combined');
    setCaptureMode(db.budgets.length > 1 ? 'all_periods' : 'active_only');
    setSaveError(null);
    setSaveModalOpen(true);
  };

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim()) {
      setSaveError('Enter a template name.');
      return;
    }
    const created = saveBudgetTemplateFromCurrent({
      name: tplName.trim(),
      description: tplDesc.trim(),
      category: tplCategory,
      captureMode,
    });
    const limitsCount = (created.periods ?? []).reduce((s, p) => s + p.allocations.length, 0);
    setFeedback(
      t('templates.savedFeedback', {
        name: created.name,
        periods: created.periodCount ?? 1,
        limits: limitsCount,
      })
    );
    setSaveModalOpen(false);
  };

  const openApplyModal = (template: BudgetTemplate) => {
    const nextStart = getNextSuggestedCycleStart(db.budgets);
    setApplyingTemplate(template);
    setStartYear(nextStart.year);
    setStartMonth(nextStart.month);
    setPeriodsToCreate(Math.max(1, template.periodCount ?? template.periods?.length ?? 1));
    setActivateFirst(true);
  };

  const handleApplyTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyingTemplate) return;
    const res = applyBudgetTemplateToFutureCycles({
      templateId: applyingTemplate.id,
      startYear: Math.max(2020, Math.min(2100, startYear)),
      startMonth: Math.max(1, Math.min(12, startMonth)),
      periodsToCreate: Math.max(1, Math.min(12, periodsToCreate)),
      activateFirst,
    });
    setFeedback(
      t('templates.appliedFeedback', {
        name: applyingTemplate.name,
        count: res.createdBudgetIds.length,
        startLabel: `${monthName(startMonth)} ${startYear}`,
      })
    );
    setApplyingTemplate(null);
  };

  const filterButtons: { id: 'all' | BudgetTemplateCategory; label: string }[] = [
    { id: 'all', label: t('templates.filterAll') },
    { id: 'combined', label: t('templates.filterCombined') },
    { id: 'personal', label: t('templates.filterPersonal') },
    { id: 'business', label: t('templates.filterBusiness') },
    { id: 'savings', label: t('templates.filterSavings') },
  ];

  return (
    <section
      aria-label={t('templates.title')}
      data-testid="budget-templates-gallery"
      className="m3-card p-6 sm:p-7 space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[var(--md-outline-variant)] pb-5">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
            <h2 className="font-display text-lg font-extrabold tracking-tight">
              {t('templates.title')}
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
            {t('templates.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={openSaveModal}
          className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start"
        >
          <Plus className="w-3.5 h-3.5" />
          {t('templates.saveCurrentBtn')}
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="m3-segmented inline-flex flex-wrap">
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setCategoryFilter(btn.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                categoryFilter === btn.id
                  ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                  : 'text-[var(--md-on-surface-variant)]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        {feedback && (
          <p
            role="status"
            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {feedback}
          </p>
        )}
      </div>

      {/* Gallery Grid */}
      {visibleTemplates.length === 0 ? (
        <div className="rounded-[18px] bg-[var(--md-surface-container-low)] p-8 text-center text-sm text-[var(--md-on-surface-variant)]">
          {t('templates.emptyFilter')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleTemplates.map((tpl) => {
            const periods = tpl.periods ?? [];
            const periodCount = tpl.periodCount ?? Math.max(1, periods.length);
            const totalAllocations = tpl.allocations.length;
            const totalMilestones = periods.reduce((s, p) => s + p.milestones.length, 0);
            const avgPlannedExpense =
              periods.length > 0
                ? periods.reduce((s, p) => s + p.plannedExpense, 0) / periods.length
                : tpl.allocations.reduce((s, a) => s + a.plannedAmount, 0);
            const isExpanded = expandedId === tpl.id;
            const unitLabel =
              periodCount === 1 ? t('templates.periodSingular') : t('templates.periodPlural');

            return (
              <article
                key={tpl.id}
                data-testid={`budget-template-card-${tpl.id}`}
                className="rounded-[20px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)]/60 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[var(--md-on-surface-variant)] capitalize">
                        {tpl.category ?? 'combined'} · {t('templates.periodsBadge', { count: periodCount, unit: unitLabel })}
                        {tpl.isCustom ? ' · Saved' : ''}
                      </p>
                      <h3 className="font-display text-base font-bold mt-0.5 truncate">
                        {tpl.name}
                      </h3>
                    </div>
                    {tpl.isCustom && (
                      <button
                        type="button"
                        onClick={() => {
                          deleteBudgetTemplate(tpl.id);
                          setFeedback(t('templates.deletedFeedback', { name: tpl.name }));
                        }}
                        aria-label={`${t('templates.deleteBtn')} ${tpl.name}`}
                        className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-700 dark:hover:text-rose-400 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-[var(--md-on-surface-variant)] leading-relaxed">
                    {tpl.description}
                  </p>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--md-outline-variant)]">
                    <div>
                      <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                        {t('templates.plannedIncome')}
                      </p>
                      <p className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                        {formatMoney(tpl.plannedIncome, currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                        {t('templates.plannedExpense')}
                      </p>
                      <p className="font-mono tabular-nums text-sm font-bold mt-0.5">
                        {formatMoney(avgPlannedExpense, currency)}
                      </p>
                    </div>
                  </div>

                  <p className="text-[11px] font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                    {t('templates.allocationsCount', { count: totalAllocations })} ·{' '}
                    {t('templates.milestonesCount', { count: totalMilestones })}
                  </p>

                  {isExpanded && (
                    <div className="pt-3 border-t border-[var(--md-outline-variant)] space-y-2.5 text-xs">
                      {periods.map((p) => (
                        <div key={`${tpl.id}-p-${p.periodIndex}`} className="space-y-1">
                          <div className="flex items-center justify-between font-semibold">
                            <span className="truncate">{p.label}</span>
                            <span className="font-mono tabular-nums text-[11px] text-[var(--md-on-surface-variant)] whitespace-nowrap">
                              {formatMoney(p.plannedIncome, currency)} / {formatMoney(p.plannedExpense, currency)}
                            </span>
                          </div>
                          {p.allocations.length > 0 && (
                            <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                              {p.allocations
                                .slice(0, 4)
                                .map(
                                  (a) =>
                                    `${catNameMap.get(a.categoryId) ?? a.categoryId}: ${formatMoney(
                                      a.plannedAmount,
                                      currency
                                    )}`
                                )
                                .join(' · ')}
                            </p>
                          )}
                          {p.milestones.length > 0 && (
                            <p className="text-[11px] text-[var(--md-primary)]">
                              {p.milestones.map((m) => m.title).join(' · ')}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--md-outline-variant)]">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : tpl.id)}
                    aria-expanded={isExpanded}
                    className="text-xs font-semibold text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    {isExpanded ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" />
                        {t('templates.hidePreviewBtn')}
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" />
                        {t('templates.previewBtn')}
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openApplyModal(tpl)}
                    className="m3-btn-tonal px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Play className="w-3 h-3" />
                    {t('templates.applyBtn')}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Save Current Budget Structure Modal */}
      <Modal
        open={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        title={t('templates.saveModalTitle')}
        subtitle={t('templates.saveModalSubtitle')}
        maxWidth="lg"
      >
        <form onSubmit={handleSaveTemplate} className="space-y-4">
          <div>
            <label htmlFor="tpl-name-input" className="block text-xs font-medium mb-1">
              {t('templates.nameLabel')}
            </label>
            <input
              id="tpl-name-input"
              type="text"
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              placeholder="e.g. Q1 Growth Blueprint"
              className="m3-input w-full px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="tpl-desc-input" className="block text-xs font-medium mb-1">
              {t('templates.descLabel')}
            </label>
            <input
              id="tpl-desc-input"
              type="text"
              value={tplDesc}
              onChange={(e) => setTplDesc(e.target.value)}
              className="m3-input w-full px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[0.85fr_1.4fr] gap-3">
            <div>
              <label htmlFor="tpl-category-select" className="block text-xs font-medium mb-1">
                {t('templates.categoryLabel')}
              </label>
              <select
                id="tpl-category-select"
                value={tplCategory}
                onChange={(e) => setTplCategory(e.target.value as BudgetTemplateCategory)}
                className="m3-input w-full px-3 py-2 text-sm"
              >
                <option value="combined">{t('templates.filterCombined')}</option>
                <option value="personal">{t('templates.filterPersonal')}</option>
                <option value="business">{t('templates.filterBusiness')}</option>
                <option value="savings">{t('templates.filterSavings')}</option>
              </select>
            </div>

            <div>
              <label htmlFor="tpl-capture-select" className="block text-xs font-medium mb-1">
                {t('templates.periodDepthLabel')}
              </label>
              <select
                id="tpl-capture-select"
                value={captureMode}
                onChange={(e) =>
                  setCaptureMode(e.target.value as 'all_periods' | 'active_only')
                }
                className="m3-input w-full px-3 py-2 text-sm"
              >
                <option value="all_periods">
                  {t('templates.captureAllPeriods', { count: db.budgets.length })}
                </option>
                <option value="active_only">{t('templates.captureActiveOnly')}</option>
              </select>
            </div>
          </div>

          {saveError && (
            <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              {saveError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSaveModalOpen(false)}
              className="m3-btn-outlined px-4 py-2 text-xs font-medium"
            >
              {t('templates.cancelBtn')}
            </button>
            <button type="submit" className="m3-btn-filled px-5 py-2 text-xs font-semibold">
              {t('templates.saveSubmitBtn')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Apply Template Modal */}
      <Modal
        open={Boolean(applyingTemplate)}
        onClose={() => setApplyingTemplate(null)}
        title={`${t('templates.applyModalTitle')} -- ${applyingTemplate?.name ?? ''}`}
        subtitle={t('templates.applyModalSubtitle')}
        maxWidth="md"
      >
        <form onSubmit={handleApplyTemplate} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="apply-start-year" className="block text-xs font-medium mb-1">
                {t('templates.startYearLabel')}
              </label>
              <input
                id="apply-start-year"
                type="number"
                min={2024}
                max={2035}
                value={startYear}
                onChange={(e) => setStartYear(Number(e.target.value) || 2026)}
                className="m3-input w-full px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="apply-start-month" className="block text-xs font-medium mb-1">
                {t('templates.startMonthLabel')}
              </label>
              <select
                id="apply-start-month"
                value={startMonth}
                onChange={(e) => setStartMonth(Number(e.target.value) || 1)}
                className="m3-input w-full px-3 py-2 text-sm"
              >
                {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                  <option key={m} value={m}>
                    {monthName(m)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="apply-periods-count" className="block text-xs font-medium mb-1">
                {t('templates.cyclesToCreateLabel')}
              </label>
              <input
                id="apply-periods-count"
                type="number"
                min={1}
                max={12}
                value={periodsToCreate}
                onChange={(e) => setPeriodsToCreate(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
                className="m3-input w-full px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={activateFirst}
              onChange={(e) => setActivateFirst(e.target.checked)}
              className="w-4 h-4 accent-[var(--md-primary)]"
            />
            <span>{t('templates.activateFirstLabel')}</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setApplyingTemplate(null)}
              className="m3-btn-outlined px-4 py-2 text-xs font-medium"
            >
              {t('templates.cancelBtn')}
            </button>
            <button type="submit" className="m3-btn-filled px-5 py-2 text-xs font-semibold">
              {t('templates.applySubmitBtn')}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
