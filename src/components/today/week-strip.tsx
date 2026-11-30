'use client';

import React from 'react';
import { Flame } from 'lucide-react';
import { getLang, tr, uiLocale } from '@/lib/i18n';
import { addDaysIso } from '@/lib/measurements/measurements';

function weekStart(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay(); // 0 = Sunday
  // Canada and the US start the week on Sunday; Ukraine on Monday.
  const offset = getLang() === 'uk' ? (dow + 6) % 7 : dow;
  return addDaysIso(iso, -offset);
}

/** Consecutive logged days ending today (or yesterday, if today has nothing yet). */
export function loggingStreak(loggedDates: Set<string>, todayIso: string): number {
  let day = loggedDates.has(todayIso) ? todayIso : addDaysIso(todayIso, -1);
  let streak = 0;
  while (loggedDates.has(day)) {
    streak++;
    day = addDaysIso(day, -1);
  }
  return streak;
}

function Ring({ fraction, selected, isToday, future }: { fraction: number; selected: boolean; isToday: boolean; future: boolean }) {
  const r = 13;
  const c = 2 * Math.PI * r;
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true" className={future ? 'opacity-40' : undefined}>
      {selected && <circle cx="17" cy="17" r="16" fill="var(--primary)" opacity="0.12" />}
      <circle
        cx="17"
        cy="17"
        r={r}
        fill="none"
        stroke="var(--muted-foreground)"
        strokeOpacity="0.45"
        strokeWidth="2"
        strokeDasharray={isToday && fraction === 0 ? '3 3' : undefined}
      />
      {fraction > 0 && (
        <circle
          cx="17"
          cy="17"
          r={r}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${Math.min(1, fraction) * c} ${c}`}
          transform="rotate(-90 17 17)"
        />
      )}
    </svg>
  );
}

/** S M T W T F S row: tap a day to open it; rings fill as the day's calories reach the target. */
export function WeekStrip({
  activeDate,
  todayIso,
  caloriesByDate,
  targetForDate,
  streak,
  onSelect,
}: {
  activeDate: string;
  todayIso: string;
  caloriesByDate: Map<string, number>;
  targetForDate: (iso: string) => number;
  streak: number;
  onSelect: (iso: string) => void;
}) {
  const start = weekStart(activeDate);
  const days = Array.from({ length: 7 }, (_, i) => addDaysIso(start, i));
  return (
    <div className="flex items-center gap-1" data-testid="week-strip">
      <div className="flex-1 grid grid-cols-7">
        {days.map((iso) => {
          const [y, m, d] = iso.split('-').map(Number);
          const letter = new Date(y, m - 1, d).toLocaleDateString(uiLocale(), { weekday: 'narrow' });
          const kcal = caloriesByDate.get(iso) ?? 0;
          const target = targetForDate(iso);
          const selected = iso === activeDate;
          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelect(iso)}
              aria-pressed={selected}
              aria-label={new Date(y, m - 1, d).toLocaleDateString(uiLocale(), { weekday: 'long', day: 'numeric', month: 'long' })}
              className="flex flex-col items-center gap-1"
            >
              <span className={`text-xs ${selected ? 'font-bold text-foreground' : 'font-medium text-muted-foreground'}`}>
                {letter}
              </span>
              <Ring fraction={target > 0 ? kcal / target : 0} selected={selected} isToday={iso === todayIso} future={iso > todayIso} />
            </button>
          );
        })}
      </div>
      <div className="w-px self-stretch bg-border mx-1" aria-hidden="true" />
      <div className="flex flex-col items-center w-11" aria-label={`${tr('Streak')}: ${streak}`} data-testid="streak">
        <Flame className={`w-7 h-7 ${streak > 0 ? 'text-[var(--macro-fat)] fill-[var(--macro-fat)]/30' : 'text-muted-foreground/50'}`} aria-hidden="true" />
        <span className="text-xs font-bold text-foreground tabular-nums -mt-0.5">{streak}</span>
      </div>
    </div>
  );
}
