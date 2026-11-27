import React, { useEffect, useRef, useState } from "react";
import { Check, Layers, X } from "lucide-react";
import type { ReceiptCategory } from "../types";
import { COST_CENTER_OPTIONS } from "./WorkspaceSyncModal";

const CATEGORIES: ReceiptCategory[] = [
  "Meals",
  "Travel",
  "Lodging",
  "Office",
  "Other",
];

interface BulkActionsBarProps {
  visibleCount: number;
  selectedCount: number;
  allVisibleSelected: boolean;
  someVisibleSelected: boolean;
  onToggleSelectAllVisible: () => void;
  onClearSelection: () => void;
  onApplyCategory: (category: ReceiptCategory) => void;
  onApplyCostCenter: (costCenter: string) => void;
  onApplyChecked: (checked: boolean) => void;
  onApplyExcluded: (excluded: boolean) => void;
}

export const BulkActionsBar: React.FC<BulkActionsBarProps> = ({
  visibleCount,
  selectedCount,
  allVisibleSelected,
  someVisibleSelected,
  onToggleSelectAllVisible,
  onClearSelection,
  onApplyCategory,
  onApplyCostCenter,
  onApplyChecked,
  onApplyExcluded,
}) => {
  const [bulkCategory, setBulkCategory] = useState<ReceiptCategory>("Meals");
  const [bulkCostCenter, setBulkCostCenter] = useState<string>(
    COST_CENTER_OPTIONS[1] || COST_CENTER_OPTIONS[0] || "Unassigned"
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const selectAllRef = useRef<HTMLInputElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate =
        someVisibleSelected && !allVisibleSelected;
    }
  }, [someVisibleSelected, allVisibleSelected]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const showFeedback = (message: string) => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setFeedback(message);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
    }, 2400);
  };

  if (visibleCount === 0 && selectedCount === 0) {
    return null;
  }

  return (
    <div className="mt-2 shrink-0" onClick={(e) => e.stopPropagation()}>
      {selectedCount === 0 ? (
        <div className="flex items-center justify-between gap-2 text-[12px] text-white/85 px-1 py-0.5">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              ref={selectAllRef}
              type="checkbox"
              checked={allVisibleSelected && visibleCount > 0}
              onChange={onToggleSelectAllVisible}
              aria-label="Select all visible receipts"
              className="w-3.5 h-3.5 accent-white cursor-pointer"
            />
            <span className="font-mono-badge" style={{ fontSize: "10px" }}>
              SELECT ALL VISIBLE ({visibleCount})
            </span>
          </label>
          {feedback && (
            <span
              className="font-mono-badge text-white"
              style={{ fontSize: "10px" }}
            >
              {feedback}
            </span>
          )}
        </div>
      ) : (
        <div
          role="region"
          aria-label="Bulk actions menu"
          className="bg-white text-[#006EFF] px-2.5 py-2 border border-white flex flex-col gap-2 text-[12px]"
        >
          {/* Top row: selection count + select all / clear */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#006EFF]/20">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                ref={selectAllRef}
                type="checkbox"
                checked={allVisibleSelected && visibleCount > 0}
                onChange={onToggleSelectAllVisible}
                aria-label="Toggle select all visible receipts"
                className="w-3.5 h-3.5 accent-[#006EFF] cursor-pointer"
              />
              <span className="inline-flex items-center gap-1 font-mono-badge text-[#006EFF]">
                <Layers className="w-3 h-3" />
                <span>
                  {selectedCount} {selectedCount === 1 ? "ROW" : "ROWS"} SELECTED
                </span>
              </span>
            </label>

            <button
              type="button"
              onClick={onClearSelection}
              className="inline-flex items-center gap-0.5 font-mono-badge text-[#006EFF]/75 hover:text-[#006EFF] cursor-pointer"
              style={{ fontSize: "10px" }}
            >
              <X className="w-3 h-3" />
              <span>clear</span>
            </button>
          </div>

          {/* Bulk Category & Cost Center assignment controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="flex items-center gap-1 min-w-0">
              <span
                className="font-mono-badge text-[#006EFF]/70 shrink-0"
                style={{ fontSize: "9.5px" }}
              >
                CAT
              </span>
              <select
                aria-label="Bulk category"
                value={bulkCategory}
                onChange={(e) =>
                  setBulkCategory(e.target.value as ReceiptCategory)
                }
                className="flex-1 min-w-0 bg-[#F2F7FF] text-[#006EFF] border border-[#006EFF]/30 px-1.5 py-0.5 text-[11.5px] outline-none focus:border-[#006EFF]"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  onApplyCategory(bulkCategory);
                  showFeedback(
                    `Set ${selectedCount} ${
                      selectedCount === 1 ? "row" : "rows"
                    } -> ${bulkCategory}`
                  );
                }}
                className="px-2 py-0.5 bg-[#006EFF] hover:bg-[#0058CC] text-white font-mono-badge cursor-pointer shrink-0 transition-colors"
                style={{ fontSize: "10px" }}
              >
                apply
              </button>
            </div>

            <div className="flex items-center gap-1 min-w-0">
              <span
                className="font-mono-badge text-[#006EFF]/70 shrink-0"
                style={{ fontSize: "9.5px" }}
              >
                CC
              </span>
              <select
                aria-label="Bulk cost center"
                value={bulkCostCenter}
                onChange={(e) => setBulkCostCenter(e.target.value)}
                className="flex-1 min-w-0 bg-[#F2F7FF] text-[#006EFF] border border-[#006EFF]/30 px-1.5 py-0.5 text-[11.5px] outline-none focus:border-[#006EFF]"
              >
                {COST_CENTER_OPTIONS.map((cc) => (
                  <option key={cc} value={cc}>
                    {cc}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  onApplyCostCenter(bulkCostCenter);
                  showFeedback(
                    `Assigned ${selectedCount} ${
                      selectedCount === 1 ? "row" : "rows"
                    } -> ${bulkCostCenter.split(" ")[0]}`
                  );
                }}
                className="px-2 py-0.5 bg-[#006EFF] hover:bg-[#0058CC] text-white font-mono-badge cursor-pointer shrink-0 transition-colors"
                style={{ fontSize: "10px" }}
              >
                apply
              </button>
            </div>
          </div>

          {/* Quick audit actions + feedback */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#006EFF]/15">
            <div className="flex flex-wrap items-center gap-3 text-[11.5px]">
              <button
                type="button"
                onClick={() => {
                  onApplyChecked(true);
                  showFeedback(`Marked ${selectedCount} checked`);
                }}
                className="shoebox-link text-[#006EFF]"
              >
                mark checked
              </button>
              <button
                type="button"
                onClick={() => {
                  onApplyExcluded(true);
                  showFeedback(`Excluded ${selectedCount} from totals`);
                }}
                className="shoebox-link text-[#006EFF]"
              >
                exclude
              </button>
              <button
                type="button"
                onClick={() => {
                  onApplyExcluded(false);
                  showFeedback(`Included ${selectedCount} in totals`);
                }}
                className="shoebox-link text-[#006EFF]"
              >
                include
              </button>
            </div>

            {feedback && (
              <span
                className="inline-flex items-center gap-1 font-mono-badge text-[#006EFF]"
                style={{ fontSize: "10px" }}
              >
                <Check className="w-3 h-3" />
                <span>{feedback}</span>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
