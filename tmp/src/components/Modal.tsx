import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: 'md' | 'lg' | 'xl' | '2xl';
  children: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'lg',
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const widthCls =
    maxWidth === 'md'
      ? 'max-w-md'
      : maxWidth === '2xl'
      ? 'max-w-4xl'
      : maxWidth === 'xl'
      ? 'max-w-2xl'
      : 'max-w-xl';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className={`w-full ${widthCls} max-h-[90vh] flex flex-col rounded-[28px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-card)] text-[var(--md-on-surface)] shadow-2xl`}
      >
        <div className="px-6 py-5 border-b border-[var(--md-outline-variant)] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="modal-title" className="font-display text-lg font-bold text-[var(--md-on-surface)]">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="p-2 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
