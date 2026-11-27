import React from "react";
import { Calendar, X } from "lucide-react";

interface DateRangePickerProps {
  startDate: string;
  endDate: string;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onClear: () => void;
  minDate?: string;
  maxDate?: string;
}

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  onClear,
  minDate,
  maxDate,
}) => {
  const hasRange = Boolean(startDate || endDate);

  return (
    <div
      className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[12px] text-white"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="inline-flex items-center gap-1 font-mono-badge text-white/75 shrink-0 mr-0.5">
        <Calendar className="w-3 h-3 shrink-0" />
        <span style={{ fontSize: "10px" }}>DATES</span>
      </div>

      <label className="inline-flex items-center gap-1 min-w-0 flex-1">
        <span
          className="font-mono-badge text-white/65 shrink-0"
          style={{ fontSize: "9.5px" }}
        >
          FROM
        </span>
        <input
          type="date"
          aria-label="Filter start date"
          value={startDate}
          min={minDate}
          max={endDate || maxDate}
          onChange={(e) => onStartDateChange(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          className="w-full min-w-[112px] select-text bg-white/12 hover:bg-white/18 focus:bg-white text-white focus:text-[#006EFF] px-1.5 py-0.5 text-[11.5px] tabular-nums outline-none border border-white/25 focus:border-white transition-colors"
        />
      </label>

      <label className="inline-flex items-center gap-1 min-w-0 flex-1">
        <span
          className="font-mono-badge text-white/65 shrink-0"
          style={{ fontSize: "9.5px" }}
        >
          TO
        </span>
        <input
          type="date"
          aria-label="Filter end date"
          value={endDate}
          min={startDate || minDate}
          max={maxDate}
          onChange={(e) => onEndDateChange(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          className="w-full min-w-[112px] select-text bg-white/12 hover:bg-white/18 focus:bg-white text-white focus:text-[#006EFF] px-1.5 py-0.5 text-[11.5px] tabular-nums outline-none border border-white/25 focus:border-white transition-colors"
        />
      </label>

      {hasRange && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear date range filter"
          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-white/15 hover:bg-white text-white hover:text-[#006EFF] text-[11px] font-mono-badge cursor-pointer transition-colors shrink-0"
        >
          <X className="w-3 h-3" />
          <span>clear</span>
        </button>
      )}
    </div>
  );
};
