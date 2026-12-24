import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CURRENT_LAGOS_DATE } from "../../utils/formatters";

function shiftDate(date: string, days: number) {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function displayDate(date: string) {
  return new Intl.DateTimeFormat("en-NG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00.000Z`));
}

export function DateNavigation({
  date,
  loading,
  onChange,
}: {
  date: string;
  loading: boolean;
  onChange: (date: string) => void;
}) {
  const today = CURRENT_LAGOS_DATE;
  const control =
    "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <nav
      aria-label="Distribution business date"
      aria-busy={loading}
      className="flex flex-col gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-center justify-between gap-3 sm:justify-start">
        <button
          type="button"
          className={control}
          aria-label="Previous day"
          onClick={() => onChange(shiftDate(date, -1))}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Previous Day</span>
          <span className="sm:hidden">Previous</span>
        </button>
        <strong
          aria-live="polite"
          className="text-center text-sm font-bold text-slate-900 sm:min-w-64 sm:text-base"
        >
          {displayDate(date)}
        </strong>
        <button
          type="button"
          className={control}
          aria-label="Next day"
          disabled={date >= today}
          onClick={() => onChange(shiftDate(date, 1))}
        >
          <span className="hidden sm:inline">Next Day</span>
          <span className="sm:hidden">Next</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={control}
          disabled={date === today}
          onClick={() => onChange(today)}
        >
          Today
        </button>
        <label className="flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700">
          <span className="sr-only">Choose business date</span>
          <input
            type="date"
            aria-label="Choose business date"
            max={today}
            value={date}
            onChange={(event) => {
              if (event.target.value) onChange(event.target.value);
            }}
            className="max-w-40 bg-transparent text-sm outline-none"
          />
        </label>
      </div>
    </nav>
  );
}
