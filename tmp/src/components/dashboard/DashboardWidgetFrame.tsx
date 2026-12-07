import React, { useRef, useState } from 'react';
import {
  GripVertical,
  ArrowLeft,
  ArrowRight,
  EyeOff,
  Maximize2,
} from 'lucide-react';
import type {
  DashboardWidgetColSpan,
  DashboardWidgetConfig,
  DashboardWidgetHeight,
  DashboardWidgetId,
} from '../../domain/types';
import {
  colSpanToGridClass,
  colSpanToLabel,
  getWidgetMeta,
  heightToMinClass,
  snapDragDeltaToColSpan,
} from '../../domain/dashboardLayout';

interface DashboardWidgetFrameProps {
  config: DashboardWidgetConfig;
  isCustomizing: boolean;
  isDragging: boolean;
  isDropTarget: boolean;
  canMovePrev: boolean;
  canMoveNext: boolean;
  gridRef: React.RefObject<HTMLDivElement | null>;
  framelessChild?: boolean;
  onDragStart: (id: DashboardWidgetId) => void;
  onDragOver: (id: DashboardWidgetId) => void;
  onDrop: (targetId: DashboardWidgetId) => void;
  onDragEnd: () => void;
  onMove: (id: DashboardWidgetId, delta: -1 | 1) => void;
  onResize: (
    id: DashboardWidgetId,
    patch: { colSpan?: DashboardWidgetColSpan; height?: DashboardWidgetHeight }
  ) => void;
  onHide: (id: DashboardWidgetId) => void;
  children: React.ReactNode;
}

const HEIGHT_OPTIONS: { value: DashboardWidgetHeight; label: string }[] = [
  { value: 'compact', label: 'S' },
  { value: 'standard', label: 'M' },
  { value: 'tall', label: 'L' },
];

export function DashboardWidgetFrame({
  config,
  isCustomizing,
  isDragging,
  isDropTarget,
  canMovePrev,
  canMoveNext,
  gridRef,
  framelessChild = false,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onMove,
  onResize,
  onHide,
  children,
}: DashboardWidgetFrameProps) {
  const meta = getWidgetMeta(config.id);
  const [resizingLive, setResizingLive] = useState(false);
  const dragStartRef = useRef<{
    startX: number;
    startY: number;
    startColSpan: DashboardWidgetColSpan;
    startHeight: DashboardWidgetHeight;
  } | null>(null);

  const handleResizePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget;
    target.setPointerCapture?.(e.pointerId);
    setResizingLive(true);
    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startColSpan: config.colSpan,
      startHeight: config.height,
    };

    const handleMove = (ev: PointerEvent) => {
      const start = dragStartRef.current;
      if (!start) return;
      const containerWidth = gridRef.current?.getBoundingClientRect().width ?? 1200;
      const deltaX = ev.clientX - start.startX;
      const deltaY = ev.clientY - start.startY;
      const snappedSpan = snapDragDeltaToColSpan(
        start.startColSpan,
        deltaX,
        containerWidth,
        meta.allowedColSpans
      );

      let nextHeight: DashboardWidgetHeight = start.startHeight;
      if (deltaY > 56) {
        nextHeight = start.startHeight === 'compact' ? 'standard' : 'tall';
      } else if (deltaY < -56) {
        nextHeight = start.startHeight === 'tall' ? 'standard' : 'compact';
      }

      if (snappedSpan !== config.colSpan || nextHeight !== config.height) {
        onResize(config.id, { colSpan: snappedSpan, height: nextHeight });
      }
    };

    const handleUp = () => {
      setResizingLive(false);
      dragStartRef.current = null;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  return (
    <div
      data-testid={`dashboard-widget-${config.id}`}
      data-widget-id={config.id}
      data-col-span={config.colSpan}
      data-height={config.height}
      draggable={isCustomizing && !resizingLive}
      onDragStart={(e) => {
        if (!isCustomizing || resizingLive) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', config.id);
        onDragStart(config.id);
      }}
      onDragOver={(e) => {
        if (!isCustomizing) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        onDragOver(config.id);
      }}
      onDrop={(e) => {
        if (!isCustomizing) return;
        e.preventDefault();
        onDrop(config.id);
      }}
      onDragEnd={onDragEnd}
      className={`col-span-12 ${colSpanToGridClass(config.colSpan)} relative flex flex-col transition-all duration-150 ${
        isDragging ? 'opacity-50 scale-[0.99]' : ''
      } ${
        isDropTarget
          ? 'ring-2 ring-[var(--md-primary)] ring-offset-2 ring-offset-[var(--md-surface)] rounded-[24px]'
          : ''
      }`}
    >
      {isCustomizing && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-[var(--md-outline-variant)] bg-[var(--md-surface-container-low)] px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--md-on-surface)] cursor-grab active:cursor-grabbing select-none"
              title="Drag widget to rearrange"
            >
              <GripVertical className="w-4 h-4 text-[var(--md-primary)] shrink-0" />
              <span className="truncate">{meta.title}</span>
            </span>
            <span className="text-[11px] font-mono text-[var(--md-on-surface-variant)] whitespace-nowrap">
              {colSpanToLabel(config.colSpan)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div
              className="inline-flex items-center rounded-full border border-[var(--md-outline-variant)] bg-[var(--md-surface)] p-0.5"
              role="group"
              aria-label={`Resize ${meta.title} width`}
            >
              {meta.allowedColSpans.map((span) => (
                <button
                  key={span}
                  type="button"
                  onClick={() => onResize(config.id, { colSpan: span })}
                  aria-label={`Set ${meta.title} width to ${colSpanToLabel(span)}`}
                  aria-pressed={config.colSpan === span}
                  className={`px-2 py-0.5 text-[11px] font-mono font-semibold rounded-full whitespace-nowrap transition-colors ${
                    config.colSpan === span
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                  }`}
                >
                  {colSpanToLabel(span)}
                </button>
              ))}
            </div>

            <div
              className="inline-flex items-center rounded-full border border-[var(--md-outline-variant)] bg-[var(--md-surface)] p-0.5"
              role="group"
              aria-label={`Resize ${meta.title} height`}
            >
              {HEIGHT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onResize(config.id, { height: opt.value })}
                  aria-label={`Set ${meta.title} height to ${opt.value}`}
                  aria-pressed={config.height === opt.value}
                  className={`px-1.5 py-0.5 text-[11px] font-mono font-semibold rounded-full whitespace-nowrap transition-colors ${
                    config.height === opt.value
                      ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]'
                      : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-0.5">
              <button
                type="button"
                disabled={!canMovePrev}
                onClick={() => onMove(config.id, -1)}
                aria-label={`Move ${meta.title} earlier`}
                className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)] hover:text-[var(--md-on-surface)] disabled:opacity-35"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canMoveNext}
                onClick={() => onMove(config.id, 1)}
                aria-label={`Move ${meta.title} later`}
                className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)] hover:text-[var(--md-on-surface)] disabled:opacity-35"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onHide(config.id)}
                aria-label={`Hide ${meta.title}`}
                className="p-1.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-rose-700 dark:hover:text-rose-400 hover:bg-[var(--md-surface-container)]"
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        className={`flex-1 flex flex-col ${
          framelessChild
            ? isCustomizing
              ? 'ring-1 ring-dashed ring-[var(--md-outline)] rounded-[24px]'
              : ''
            : `m3-card p-6 ${heightToMinClass(config.height)} ${
                isCustomizing ? 'ring-1 ring-dashed ring-[var(--md-outline)]' : ''
              }`
        }`}
      >
        {children}
      </div>

      {isCustomizing && (
        <button
          type="button"
          onPointerDown={handleResizePointerDown}
          aria-label={`Drag corner to resize ${meta.title}`}
          title="Drag horizontally or vertically to resize widget"
          className={`absolute bottom-2.5 right-2.5 p-1.5 rounded-lg border border-[var(--md-outline-variant)] bg-[var(--md-surface)]/95 text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] hover:border-[var(--md-primary)] cursor-nwse-resize shadow-sm transition-colors ${
            resizingLive ? 'text-[var(--md-primary)] border-[var(--md-primary)]' : ''
          }`}
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
