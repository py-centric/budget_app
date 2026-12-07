import React, { useMemo, useState } from 'react';
import { Brain, RotateCcw, Search, Trash2, X } from 'lucide-react';
import type { Category, CategoryLearningEntry, Transaction } from '../../domain/types';
import { suggestCategoryFromHistory } from '../../domain/expenseCategorizer';

interface CategoryLearningManagerProps {
  rules: CategoryLearningEntry[];
  categories: Category[];
  transactions: Transaction[];
  onDeleteRule: (id: string) => void;
  onResetRules: () => void;
  onClose?: () => void;
}

export function CategoryLearningManager({
  rules,
  categories,
  transactions,
  onDeleteRule,
  onResetRules,
  onClose,
}: CategoryLearningManagerProps) {
  const [testDescription, setTestDescription] = useState('');
  const [testType, setTestType] = useState<'expense' | 'income'>('expense');

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const previewSuggestion = useMemo(
    () =>
      testDescription.trim().length >= 2
        ? suggestCategoryFromHistory({
            description: testDescription,
            type: testType,
            categories,
            transactions,
            learningRules: rules,
          })
        : null,
    [testDescription, testType, categories, transactions, rules]
  );

  return (
    <section
      aria-label="Learned expense categorization patterns"
      className="m3-card p-5 sm:p-6 space-y-4 border border-[var(--md-primary)]/30"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold flex items-center gap-2">
            <Brain className="w-4 h-4 text-[var(--md-primary)]" />
            AI & History Categorization Rules ({rules.length})
          </h2>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
            Automatically learns from every transaction you categorize or correct manually.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start">
          <button
            type="button"
            onClick={onResetRules}
            className="m3-btn-outlined px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Seeded Rules
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close categorization manager"
              className="p-2 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Live Pattern Tester */}
      <div className="rounded-2xl bg-[var(--md-surface-container-low)] p-3.5 space-y-2 border border-[var(--md-outline-variant)]">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="pattern-test-input" className="sr-only">
              Test description against learned rules
            </label>
            <input
              id="pattern-test-input"
              type="text"
              value={testDescription}
              onChange={(e) => setTestDescription(e.target.value)}
              placeholder="Test a description (e.g. Figma Pro Seat, Whole Foods)…"
              className="m3-input w-full pl-9 pr-3 py-1.5 text-xs"
            />
          </div>
          <select
            aria-label="Test transaction type"
            value={testType}
            onChange={(e) => setTestType(e.target.value as 'expense' | 'income')}
            className="m3-input px-3 py-1.5 text-xs"
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
        </div>

        {testDescription.trim().length >= 2 && (
          <p className="text-xs text-[var(--md-on-surface-variant)]">
            {previewSuggestion ? (
              <>
                Matches <strong className="text-[var(--md-on-surface)]">{previewSuggestion.categoryName}</strong>{' '}
                (<span className="font-mono">{previewSuggestion.confidence}%</span>) -- {previewSuggestion.reason}
              </>
            ) : (
              'No learned rule matched yet for that description.'
            )}
          </p>
        )}
      </div>

      {rules.length === 0 ? (
        <p className="text-xs text-[var(--md-on-surface-variant)]">
          No learned categorization rules stored yet. Save a transaction to start training.
        </p>
      ) : (
        <div className="overflow-x-auto max-h-60 overflow-y-auto border border-[var(--md-outline-variant)] rounded-2xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[var(--md-surface-container-low)] border-b border-[var(--md-outline-variant)] text-[var(--md-on-surface-variant)] sticky top-0">
                <th className="py-2.5 px-4">Learned Pattern</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Source</th>
                <th className="py-2.5 px-3 text-right">Hits / Weight</th>
                <th className="py-2.5 px-4 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--md-outline-variant)]">
              {rules.map((rule) => (
                <tr key={rule.id} className="hover:bg-[var(--md-surface-container-low)]/50">
                  <td className="py-2.5 px-4 font-medium">{rule.pattern}</td>
                  <td className="py-2.5 px-3">{catMap.get(rule.categoryId) ?? rule.categoryId}</td>
                  <td className="py-2.5 px-3 capitalize text-[var(--md-on-surface-variant)]">
                    {rule.source}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {rule.hitCount}× · {rule.weight.toFixed(1)}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteRule(rule.id)}
                      aria-label={`Delete learned rule ${rule.pattern}`}
                      className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-700 dark:hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
