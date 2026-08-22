import React, { useMemo, useState, useEffect } from 'react';
import {
  startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  addDays, addMonths, subMonths, isSameMonth, isSameDay, format
} from 'date-fns';
import { es } from "date-fns/locale/es";
import { enUS as en } from "date-fns/locale/en-US";

/** Props: value: Date, onChange(date), locale?: date-fns locale (default es) */
export default function MiniMonthCalendar({ value, onChange, className = '', locale: localeProp } = {}) {
  const locale = localeProp ?? es;
  const [cursor, setCursor] = useState(value || new Date());

  // Update cursor when value changes
  useEffect(() => {
    if (value) {
      setCursor(value);
    }
  }, [value]);

  const weeks = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 });
    const end   = endOfWeek(endOfMonth(cursor),   { weekStartsOn: 1 });
    const days = [];
    for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
    const rows = [];
    for (let i = 0; i < days.length; i += 7) rows.push(days.slice(i, i + 7));
    return rows;
  }, [cursor]);

  const headerLabel = format(cursor, 'LLLL yyyy', { locale });

  return (
    <div className={`rounded-2xl bg-white/95 p-4 shadow-xl border ${className}`} style={{ borderColor: '#E5E7EB', minWidth: '280px' }}>
      <div className="mb-3 flex items-center justify-between">
        <button 
          className="flex items-center justify-center rounded-lg bg-white px-3 py-1.5 shadow-sm transition-shadow hover:shadow-md"
          style={{ color: "#1C1C1E" }}
          onClick={() => setCursor((c) => subMonths(c, 1))}
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="text-sm font-semibold capitalize" style={{ color: "#1C1C1E" }}>{headerLabel}</div>
        <button 
          className="flex items-center justify-center rounded-lg bg-white px-3 py-1.5 shadow-sm transition-shadow hover:shadow-md"
          style={{ color: "#1C1C1E" }}
          onClick={() => setCursor((c) => addMonths(c, 1))}
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      <div className="mb-2 grid grid-cols-7 gap-1 text-center">
        {(locale === en ? ['S','M','T','W','T','F','S'] : ['L','M','X','J','V','S','D']).map((d) => (
          <div key={d} className="py-2 text-xs font-semibold" style={{ color: "#555" }}>
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {weeks.flat().map((day, i) => {
          const inMonth = isSameMonth(day, cursor);
          const selected = value && isSameDay(day, value);
          const today = isSameDay(day, new Date());
          return (
            <button 
              key={i} 
              onClick={() => onChange?.(day)}
              className={`py-2 text-sm rounded-lg transition-all ${
                selected 
                  ? 'shadow-md font-semibold' 
                  : today 
                    ? 'shadow-sm font-medium hover:shadow-md'
                    : 'hover:shadow-sm'
              }`}
              style={{
                backgroundColor: selected 
                  ? "#70C1E3" 
                  : today 
                    ? "rgba(112, 193, 227, 0.1)"
                    : inMonth 
                      ? "transparent" 
                      : "rgba(0, 0, 0, 0.02)",
                color: selected 
                  ? "#FFFFFF" 
                  : today 
                    ? "#70C1E3"
                    : inMonth 
                      ? "#1C1C1E" 
                      : "#9ca3af",
                border: today && !selected ? "1px solid #70C1E3" : "1px solid transparent",
              }}
            >
              {format(day, 'd')}
            </button>
          );
        })}
      </div>
    </div>
  );
}
