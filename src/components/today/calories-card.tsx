'use client';

import React from 'react';
import { Flame } from 'lucide-react';
import { tr, uiLocale } from '@/lib/i18n';
import type { BurnedCalories } from '@/hooks/use-burned-calories';

const fmt = (n: number) => Math.round(n).toLocaleString(uiLocale());

/** "Calories: 1,190 kcal / 2,000 · 810 left" with one progress bar, plus calories burned from Apple Health. */
export function CaloriesCard({
  consumed,
  target,
  burned = null,
}: {
  consumed: number;
  target: number;
  burned?: BurnedCalories | null;
}) {
  const remaining = target - consumed;
  const over = remaining < 0;
  const pct = target > 0 ? Math.min(100, (consumed / target) * 100) : 0;
  return (
    <section data-testid="calories-card" aria-label={tr('Calories')} className="bg-card border border-border rounded-3xl px-5 py-5">
      <h2 className="text-[15px] font-medium text-foreground">{tr('Calories')}</h2>
      <div className="mt-1.5 flex items-end justify-between gap-3">
        <p className="min-w-0 whitespace-nowrap">
          <span className="text-[28px] leading-none font-bold tracking-tight text-foreground tabular-nums">{fmt(consumed)}</span>
          <span className="ml-1 text-[22px] font-bold text-foreground">{tr('kcal')}</span>
          <span className="ml-1.5 text-sm text-muted-foreground tabular-nums">/ {fmt(target)}</span>
        </p>
        <p className="text-right shrink-0 flex flex-col items-end leading-tight">
          <span className="text-xl font-bold text-foreground tabular-nums">{fmt(Math.abs(remaining))}</span>
          <span className="text-xs text-muted-foreground">{over ? tr('over') : tr('left')}</span>
        </p>
      </div>
      <div
        className="mt-4 h-2.5 rounded-full bg-surface-sub overflow-hidden"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={Math.round(target)}
        aria-valuenow={Math.round(consumed)}
        aria-label={tr('Daily calorie progress')}
      >
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${pct}%`, background: over ? 'var(--neutral-over)' : 'var(--macro-calories)' }}
        />
      </div>
      {burned && (
        <div data-testid="burned-calories" className="mt-3.5 flex items-center gap-2 text-sm text-muted-foreground">
          <Flame className="w-4 h-4 shrink-0 text-[var(--macro-calories)]" aria-hidden="true" />
          {burned.restingKcal !== null ? (
            <p className="min-w-0">
              {tr('Burned')}{' '}
              <span className="font-semibold text-foreground tabular-nums">
                {fmt(burned.activeKcal + burned.restingKcal)} {tr('kcal')}
              </span>
              <span className="tabular-nums">
                {' · '}
                {tr('active')} {fmt(burned.activeKcal)}
              </span>
            </p>
          ) : (
            <p className="min-w-0">
              {tr('Active calories')}{' '}
              <span className="font-semibold text-foreground tabular-nums">
                {fmt(burned.activeKcal)} {tr('kcal')}
              </span>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
