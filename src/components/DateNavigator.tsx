/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef } from 'react';
import { Calendar, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { getTodayDateString } from '../data/initialData';

interface DateNavigatorProps {
  value: string;
  onChange: (newDate: string) => void;
  accentColor?: 'blue' | 'emerald' | 'amber';
  compact?: boolean;
  rightSlot?: React.ReactNode;
}

/**
 * Shifts a YYYY-MM-DD date string by a number of days (+1 or -1)
 */
export const shiftDateString = (dateStr: string, days: number): string => {
  if (!dateStr) return getTodayDateString();
  const parts = dateStr.split('-');
  if (parts.length !== 3) return getTodayDateString();
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  const dateObj = new Date(y, m, d);
  dateObj.setDate(dateObj.getDate() + days);
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
];

/**
 * Formats YYYY-MM-DD cleanly as "07 Dec 2026" without timezone drift.
 */
function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const y = parts[0];
  const mIdx = parseInt(parts[1], 10) - 1;
  const d = parts[2].padStart(2, '0');
  const monthLabel = SHORT_MONTHS[mIdx] || parts[1];
  return `${d} ${monthLabel} ${y}`;
}

export const DateNavigator: React.FC<DateNavigatorProps> = ({
  value,
  onChange,
  accentColor = 'blue',
  compact = false,
  rightSlot
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const todayStr = getTodayDateString();
  const isToday = value === todayStr;

  const handlePrev = () => {
    onChange(shiftDateString(value, -1));
  };

  const handleNext = () => {
    onChange(shiftDateString(value, 1));
  };

  const handleResetToday = () => {
    onChange(todayStr);
  };

  const handleOpenPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    try {
      if (typeof (el as any).showPicker === 'function') {
        (el as any).showPicker();
      } else {
        el.focus();
      }
    } catch {
      el.focus();
    }
  };

  const focusRing =
    accentColor === 'emerald'
      ? 'focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/20'
      : accentColor === 'amber'
      ? 'focus-within:border-amber-600 focus-within:ring-2 focus-within:ring-amber-500/20'
      : 'focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-500/20';

  const iconAccent =
    accentColor === 'emerald'
      ? 'text-emerald-600'
      : accentColor === 'amber'
      ? 'text-amber-600'
      : 'text-[#2980b9]';

  const todayBtnActive =
    accentColor === 'emerald'
      ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-sm'
      : accentColor === 'amber'
      ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-600 shadow-sm'
      : 'bg-[#2980b9] hover:bg-blue-700 text-white border-[#2980b9] shadow-sm';

  return (
    <div
      className={`flex items-center min-w-0 ${
        compact
          ? 'justify-between sm:justify-end gap-1.5 w-full sm:w-auto'
          : 'justify-center gap-1.5 sm:gap-2 my-1 w-full'
      }`}
    >
      {/* Left Cluster: Previous Arrow + Uniform Cross-Device Date Pill + Next Arrow */}
      <div className={`flex items-center gap-1.5 min-w-0 ${compact ? 'flex-1 sm:flex-none' : ''}`}>
        {/* Previous Day Arrow Button */}
        <button
          type="button"
          onClick={handlePrev}
          title="Pichli Tareekh (Previous Day)"
          aria-label="Previous Day"
          className={`${
            compact ? 'w-8 h-8' : 'w-8 h-8'
          } rounded-full bg-white hover:bg-slate-100 active:scale-95 border border-slate-300 shadow-xs flex items-center justify-center text-slate-700 transition-all cursor-pointer focus:outline-none shrink-0`}
        >
          <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
        </button>

        {/* Cross-Device Bulletproof Date Pill (Identical on iPhone Safari, iPhone Chrome, Android & PC — ZERO arrow overlap) */}
        <div
          onClick={handleOpenPicker}
          className={`relative flex items-center justify-center gap-1.5 bg-white border border-slate-300 rounded-full shadow-xs cursor-pointer transition-all overflow-hidden select-none ${focusRing} ${
            compact
              ? 'h-8 px-2.5 sm:px-3 flex-1 sm:flex-none min-w-0 sm:w-[146px] max-w-[165px]'
              : 'h-8 px-3 w-[144px] sm:w-[158px]'
          }`}
        >
          <Calendar className={`w-3.5 h-3.5 shrink-0 ${iconAccent}`} />
          <span className="text-[11px] sm:text-xs font-extrabold text-slate-800 whitespace-nowrap truncate tracking-tight">
            {formatDisplayDate(value)}
          </span>
          {/* Native date picker overlaid transparently so iPhone/Android open their native OS calendar cleanly without breaking layout width */}
          <input
            ref={inputRef}
            type="date"
            aria-label="Select Date"
            value={value}
            onChange={e => e.target.value && onChange(e.target.value)}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base"
          />
        </div>

        {/* Next Day Arrow Button */}
        <button
          type="button"
          onClick={handleNext}
          title="Agli Tareekh (Next Day)"
          aria-label="Next Day"
          className={`${
            compact ? 'w-8 h-8' : 'w-8 h-8'
          } rounded-full bg-white hover:bg-slate-100 active:scale-95 border border-slate-300 shadow-xs flex items-center justify-center text-slate-700 transition-all cursor-pointer focus:outline-none shrink-0`}
        >
          <ChevronRight className="w-4 h-4 stroke-[2.5]" />
        </button>
      </div>

      {/* Right Cluster: Reset to Today + Optional Right Slot (e.g. Privacy Eye Button) */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleResetToday}
          title={isToday ? 'Already on Today' : 'Aaj Ki Date (Reset to Today)'}
          aria-label="Reset to Today"
          className={`h-8 px-2.5 rounded-full border shadow-xs flex items-center gap-1 text-[11px] font-bold transition-all active:scale-95 cursor-pointer focus:outline-none shrink-0 whitespace-nowrap ${
            isToday
              ? 'bg-slate-100 text-slate-400 border-slate-200 hover:bg-slate-200/70'
              : todayBtnActive
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
          <span className="text-[10px] sm:text-[11px]">Today</span>
        </button>

        {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
      </div>
    </div>
  );
};
