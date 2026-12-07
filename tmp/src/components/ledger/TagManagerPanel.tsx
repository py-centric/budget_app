import React, { useMemo, useState } from 'react';
import { Check, Edit3, Plus, Tag as TagIcon, Trash2, X } from 'lucide-react';
import type { Tag, Transaction } from '../../domain/types';
import { TAG_COLOR_SWATCHES, normalizeTagName } from '../../domain/tagAnalytics';

interface TagManagerPanelProps {
  tags: Tag[];
  transactions: Transaction[];
  onAddTag: (name: string, color?: string) => string | null;
  onUpdateTag: (tag: Tag) => void;
  onDeleteTag: (id: string) => void;
  onClose?: () => void;
}

export function TagManagerPanel({
  tags,
  transactions,
  onAddTag,
  onUpdateTag,
  onDeleteTag,
  onClose,
}: TagManagerPanelProps) {
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState<string>(TAG_COLOR_SWATCHES[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<string>(TAG_COLOR_SWATCHES[0]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const usageCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tx of transactions) {
      for (const tid of tx.tagIds ?? []) {
        counts.set(tid, (counts.get(tid) ?? 0) + 1);
      }
    }
    return counts;
  }, [transactions]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeTagName(newTagName);
    if (!normalized) {
      setFeedback('Enter a tag name.');
      return;
    }
    const id = onAddTag(normalized, newTagColor);
    if (id) {
      setFeedback(`Saved tag "#${normalized}".`);
      setNewTagName('');
    }
  };

  const startEdit = (tag: Tag) => {
    setEditingId(tag.id);
    setEditName(tag.name);
    setEditColor(tag.color ?? TAG_COLOR_SWATCHES[0]);
  };

  const saveEdit = (tag: Tag) => {
    const normalized = normalizeTagName(editName);
    if (!normalized) return;
    onUpdateTag({ ...tag, name: normalized, color: editColor });
    setEditingId(null);
    setFeedback(`Updated tag "#${normalized}".`);
  };

  return (
    <section
      aria-label="Custom tag manager"
      className="m3-card p-5 sm:p-6 space-y-4 border border-[var(--md-primary)]/30"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold flex items-center gap-2">
            <TagIcon className="w-4 h-4 text-[var(--md-primary)]" />
            Custom Ledger Tags
          </h2>
          <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
            Create cross-category labels to slice expenses and income across accounts and periods.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tag manager"
            className="p-2 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)]"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <form onSubmit={handleCreate} className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1">
          <label htmlFor="new-tag-name" className="sr-only">
            New tag name
          </label>
          <input
            id="new-tag-name"
            type="text"
            value={newTagName}
            onChange={(e) => setNewTagName(e.target.value)}
            placeholder="e.g. Q4 Conference, Home Office, Client Travel…"
            className="m3-input w-full px-3.5 py-2 text-sm"
          />
        </div>

        <div className="flex items-center gap-1.5" role="group" aria-label="Tag color">
          {TAG_COLOR_SWATCHES.map((swatch) => (
            <button
              key={swatch}
              type="button"
              onClick={() => setNewTagColor(swatch)}
              aria-label={`Select color ${swatch}`}
              aria-pressed={newTagColor === swatch}
              className={`w-6 h-6 rounded-full border-2 transition-transform ${
                newTagColor === swatch
                  ? 'border-[var(--md-on-surface)] scale-110'
                  : 'border-transparent opacity-80 hover:opacity-100'
              }`}
              style={{ backgroundColor: swatch }}
            />
          ))}
        </div>

        <button
          type="submit"
          className="m3-btn-filled px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Tag
        </button>
      </form>

      {feedback && (
        <p role="status" className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          {feedback}
        </p>
      )}

      {tags.length === 0 ? (
        <p className="text-xs text-[var(--md-on-surface-variant)]">No custom tags created yet.</p>
      ) : (
        <div className="divide-y divide-[var(--md-outline-variant)]">
          {tags.map((tag) => {
            const count = usageCounts.get(tag.id) ?? 0;
            const isEditing = editingId === tag.id;
            return (
              <div
                key={tag.id}
                className="py-2.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                {isEditing ? (
                  <div className="flex flex-wrap items-center gap-2 flex-1">
                    <input
                      type="text"
                      aria-label={`Edit tag name ${tag.name}`}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="m3-input px-3 py-1.5 text-xs flex-1 min-w-[160px]"
                    />
                    <div className="flex items-center gap-1">
                      {TAG_COLOR_SWATCHES.map((swatch) => (
                        <button
                          key={swatch}
                          type="button"
                          onClick={() => setEditColor(swatch)}
                          aria-label={`Edit color ${swatch}`}
                          className={`w-5 h-5 rounded-full border-2 ${
                            editColor === swatch ? 'border-[var(--md-on-surface)]' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: swatch }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => saveEdit(tag)}
                      aria-label={`Save tag ${tag.name}`}
                      className="m3-btn-filled px-3 py-1 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" />
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="m3-btn-outlined px-2.5 py-1 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: tag.color ?? TAG_COLOR_SWATCHES[0] }}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-semibold truncate">#{tag.name}</span>
                      <span className="text-xs font-mono tabular-nums text-[var(--md-on-surface-variant)]">
                        {count} {count === 1 ? 'entry' : 'entries'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(tag)}
                        aria-label={`Rename tag ${tag.name}`}
                        className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)] hover:text-[var(--md-on-surface)]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteTag(tag.id);
                          setFeedback(`Deleted tag "#${tag.name}".`);
                        }}
                        aria-label={`Delete tag ${tag.name}`}
                        className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-700 dark:hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
