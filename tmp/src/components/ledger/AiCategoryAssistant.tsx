import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Cpu, History, Sparkles, Wand2 } from 'lucide-react';
import type {
  Category,
  CategoryLearningEntry,
  Transaction,
  TransactionType,
} from '../../domain/types';
import { formatMoney } from '../../domain/financeEngine';
import {
  buildCombinedVendorSearchText,
  buildFewShotExamplesForAi,
  suggestCategoryFromHistory,
} from '../../domain/expenseCategorizer';

interface AiCategoryAssistantProps {
  vendor?: string;
  description: string;
  amount: number | null;
  currency?: string;
  type: TransactionType;
  selectedCategoryId: string;
  hasManualOverride?: boolean;
  categories: Category[];
  transactions: Transaction[];
  learningRules: CategoryLearningEntry[];
  onApplyCategory: (categoryId: string, source: 'auto' | 'manual') => void;
}

interface CloudSuggestionResult {
  categoryId: string;
  categoryName: string;
  confidence: number;
  reasoning: string;
  matchedPattern?: string;
  alternatives: { categoryId: string; categoryName: string }[];
  model?: string;
}

export function AiCategoryAssistant({
  vendor = '',
  description,
  amount,
  currency = 'USD',
  type,
  selectedCategoryId,
  hasManualOverride = false,
  categories,
  transactions,
  learningRules,
  onApplyCategory,
}: AiCategoryAssistantProps) {
  const [autoApplyEnabled, setAutoApplyEnabled] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [cloudResult, setCloudResult] = useState<CloudSuggestionResult | null>(null);
  const [lastAutoAppliedKey, setLastAutoAppliedKey] = useState<string | null>(null);
  const lastQueryKeyRef = useRef<string>('');

  const combinedInput = useMemo(
    () => buildCombinedVendorSearchText(vendor, description),
    [vendor, description]
  );

  const localSuggestion = useMemo(
    () =>
      suggestCategoryFromHistory({
        vendor,
        description,
        amount,
        type,
        categories,
        transactions,
        learningRules,
      }),
    [vendor, description, amount, type, categories, transactions, learningRules]
  );

  // Reset stale cloud result when vendor/description/type changes meaningfully
  useEffect(() => {
    const nextKey = `${type}|${vendor.trim().toLowerCase()}|${description.trim().toLowerCase()}`;
    if (nextKey !== lastQueryKeyRef.current) {
      lastQueryKeyRef.current = nextKey;
      setCloudResult(null);
      setAiError(null);
    }
  }, [vendor, description, type]);

  // Auto-apply high-confidence vendor/history matches when user hasn't manually overridden category
  useEffect(() => {
    if (!autoApplyEnabled || hasManualOverride || !localSuggestion) return;
    if (localSuggestion.confidence < 80) return;
    const matchKey = `${type}|${localSuggestion.categoryId}|${combinedInput.toLowerCase()}`;
    if (lastAutoAppliedKey === matchKey) return;
    if (selectedCategoryId !== localSuggestion.categoryId) {
      onApplyCategory(localSuggestion.categoryId, 'auto');
    }
    setLastAutoAppliedKey(matchKey);
  }, [
    autoApplyEnabled,
    hasManualOverride,
    localSuggestion,
    selectedCategoryId,
    combinedInput,
    type,
    lastAutoAppliedKey,
    onApplyCategory,
  ]);

  const handleAskGemini = async () => {
    if (combinedInput.length < 2) {
      setAiError('Enter at least 2 characters in Vendor or Description first.');
      return;
    }

    setAiLoading(true);
    setAiError(null);

    try {
      const relevantCategories = categories
        .filter((c) => c.type === type)
        .map((c) => ({ id: c.id, name: c.name, type: c.type }));

      const learnedExamples = buildFewShotExamplesForAi({
        vendor: vendor.trim() || undefined,
        description: description.trim() || vendor.trim(),
        type,
        categories,
        transactions,
        learningRules,
        limit: 25,
      });

      const res = await fetch('/api/ai/categorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vendor: vendor.trim() || undefined,
          description: description.trim() || vendor.trim(),
          amount: amount ?? undefined,
          type,
          categories: relevantCategories,
          learnedExamples,
        }),
      });

      const payload = (await res.json()) as Partial<CloudSuggestionResult> & { error?: string };
      if (!res.ok || !payload.categoryId || !payload.categoryName) {
        setCloudResult(null);
        setAiError(payload.error ?? `AI categorization unavailable (HTTP ${res.status}).`);
        return;
      }

      const nextCloud: CloudSuggestionResult = {
        categoryId: payload.categoryId,
        categoryName: payload.categoryName,
        confidence: payload.confidence ?? 82,
        reasoning: payload.reasoning ?? 'Matched via vendor & transaction history analysis.',
        matchedPattern: payload.matchedPattern,
        alternatives: Array.isArray(payload.alternatives) ? payload.alternatives : [],
        model: payload.model,
      };
      setCloudResult(nextCloud);

      // Automatically apply AI choice if auto-apply is enabled and user hasn't manually pinned another category
      if (autoApplyEnabled && !hasManualOverride && nextCloud.confidence >= 70) {
        onApplyCategory(nextCloud.categoryId, 'auto');
      }
    } catch {
      setCloudResult(null);
      setAiError('Unable to reach server AI categorization endpoint.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div
      aria-label="AI Auto-Categorization Assistant"
      data-testid="ai-category-assistant"
      className="rounded-2xl border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] p-3.5 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--md-on-surface)]">
          <Cpu className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0" />
          <span>AI Auto-Categorizer</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--md-on-surface-variant)] cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={autoApplyEnabled}
              onChange={(e) => setAutoApplyEnabled(e.target.checked)}
              className="w-3.5 h-3.5 accent-[var(--md-primary)]"
            />
            Auto-apply
          </label>

          <button
            type="button"
            onClick={handleAskGemini}
            disabled={aiLoading || combinedInput.length < 2}
            className="m3-btn-tonal px-3 py-1 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <Sparkles className="w-3 h-3" />
            {aiLoading ? 'Analyzing…' : 'Ask Gemini AI'}
          </button>
        </div>
      </div>

      {combinedInput.length < 2 ? (
        <p className="text-[11px] text-[var(--md-on-surface-variant)]">
          Enter a vendor name or description to auto-suggest categories from historical patterns and Gemini AI.
        </p>
      ) : localSuggestion ? (
        <div className="space-y-2 pt-2 border-t border-[var(--md-outline-variant)] text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold text-[var(--md-on-surface)] flex flex-wrap items-center gap-1.5">
                {localSuggestion.source === 'vendor_history' ? (
                  <History className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <Wand2 className="w-3.5 h-3.5 text-[var(--md-primary)] shrink-0" />
                )}
                <span>
                  {localSuggestion.source === 'vendor_history'
                    ? 'Vendor Pattern:'
                    : 'Historical Match:'}{' '}
                  {localSuggestion.categoryName}
                </span>
                <span className="font-mono tabular-nums text-[var(--md-primary)]">
                  {localSuggestion.confidence}%
                </span>
              </p>
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                {localSuggestion.reason}
                {localSuggestion.vendorStats && (
                  <span className="font-mono tabular-nums">
                    {' '}
                    · avg {formatMoney(localSuggestion.vendorStats.averageAmount, currency)}
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onApplyCategory(localSuggestion.categoryId, 'manual')}
              disabled={selectedCategoryId === localSuggestion.categoryId}
              className={`px-3 py-1 text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                selectedCategoryId === localSuggestion.categoryId
                  ? 'm3-btn-outlined text-emerald-700 dark:text-emerald-400'
                  : 'm3-btn-filled'
              }`}
            >
              {selectedCategoryId === localSuggestion.categoryId ? (
                <>
                  <Check className="w-3 h-3" />
                  Applied
                </>
              ) : (
                'Apply Match'
              )}
            </button>
          </div>

          {localSuggestion.alternatives.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-[var(--md-on-surface-variant)]">
                Other matches:
              </span>
              {localSuggestion.alternatives.map((alt) => (
                <button
                  key={alt.categoryId}
                  type="button"
                  onClick={() => onApplyCategory(alt.categoryId, 'manual')}
                  className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full border transition-colors whitespace-nowrap ${
                    selectedCategoryId === alt.categoryId
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] border-transparent'
                      : 'border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                  }`}
                >
                  {alt.categoryName} · {alt.confidence}%
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <p className="text-[11px] text-[var(--md-on-surface-variant)] pt-1 border-t border-[var(--md-outline-variant)]">
          New vendor or pattern detected -- click <strong>Ask Gemini AI</strong> for a suggestion, or save to teach future entries automatically.
        </p>
      )}

      {cloudResult && (
        <div className="space-y-2 pt-2 border-t border-[var(--md-outline-variant)] text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold text-[var(--md-on-surface)]">
                Gemini AI Suggestion: {cloudResult.categoryName}{' '}
                <span className="font-mono tabular-nums text-[var(--md-primary)]">
                  {cloudResult.confidence}%
                </span>
              </p>
              <p className="text-[11px] text-[var(--md-on-surface-variant)]">
                {cloudResult.reasoning}
                {cloudResult.matchedPattern ? ` · Pattern: "${cloudResult.matchedPattern}"` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onApplyCategory(cloudResult.categoryId, 'manual')}
              disabled={selectedCategoryId === cloudResult.categoryId}
              className={`px-3 py-1 text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                selectedCategoryId === cloudResult.categoryId
                  ? 'm3-btn-outlined text-emerald-700 dark:text-emerald-400'
                  : 'm3-btn-filled'
              }`}
            >
              {selectedCategoryId === cloudResult.categoryId ? (
                <>
                  <Check className="w-3 h-3" />
                  Applied
                </>
              ) : (
                'Apply AI Choice'
              )}
            </button>
          </div>

          {cloudResult.alternatives.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--md-on-surface-variant)]">
                AI alternatives:
              </span>
              {cloudResult.alternatives.map((alt) => (
                <button
                  key={alt.categoryId}
                  type="button"
                  onClick={() => onApplyCategory(alt.categoryId, 'manual')}
                  className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full border border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] whitespace-nowrap"
                >
                  {alt.categoryName}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {aiError && (
        <p role="alert" className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
          {aiError}
        </p>
      )}
    </div>
  );
}
