'use client';

import React from 'react';
import { Coffee, Cookie, Sandwich, Soup, Sparkles } from 'lucide-react';
import { tr, uiLocale } from '@/lib/i18n';
import type { MealSlotId } from '@/lib/meals/meals';
import type { FoodLogEntry } from '@/types/nutrition';

const ICONS: Record<MealSlotId, React.ComponentType<{ className?: string }>> = {
  breakfast: Coffee,
  lunch: Sandwich,
  dinner: Soup,
  snacks: Cookie,
};

const fmt = (n: number) => Math.round(n).toLocaleString(uiLocale());

/** One meal: name, total, the foods in it, and a Log button. */
export function MealCard({
  slot,
  label,
  entries,
  onLog,
  onEdit,
  yesterdayCount = 0,
  onCopyYesterday,
  onRecheck,
}: {
  slot: MealSlotId;
  label: string;
  entries: FoodLogEntry[];
  onLog: () => void;
  onEdit: (entry: FoodLogEntry) => void;
  /** Foods in this meal the day before; enables "Copy yesterday" on an empty meal. */
  yesterdayCount?: number;
  onCopyYesterday?: () => void;
  /** Update this meal's foods with the AI (for example from a label photo taken later). */
  onRecheck?: () => void;
}) {
  const Icon = ICONS[slot];
  const total = entries.reduce((sum, e) => sum + (e.nutritionSnapshot?.calories ?? 0), 0);
  return (
    <section data-testid={`meal-${slot}`} className="bg-card border border-border rounded-3xl">
      <div className="flex items-center gap-3.5 px-5 py-4">
        <Icon className="w-6 h-6 text-primary shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px] font-medium text-foreground truncate">{tr(label)}</h3>
          {entries.length > 0 ? (
            <p className="text-xs text-muted-foreground tabular-nums">
              {fmt(total)} {tr('kcal')}
            </p>
          ) : yesterdayCount > 0 && onCopyYesterday ? (
            <button
              type="button"
              data-testid={`meal-${slot}-copy`}
              onClick={onCopyYesterday}
              className="text-xs font-semibold text-primary"
            >
              {tr('Copy yesterday')} ({yesterdayCount})
            </button>
          ) : null}
        </div>
        <button
          type="button"
          data-testid={`meal-${slot}-log`}
          onClick={onLog}
          aria-label={`${tr('Log')}: ${tr(label)}`}
          className="tactile-press px-5 py-2 rounded-full bg-primary/12 text-primary text-[15px] font-semibold shrink-0"
        >
          {tr('Log')}
        </button>
      </div>
      {entries.length > 0 && (
        <ul className="border-t border-border/70 px-2 py-1">
          {entries.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                onClick={() => onEdit(entry)}
                className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl text-left hover:bg-surface-sub"
              >
                <span className="min-w-0">
                  <span data-no-translate className="block text-sm font-medium text-foreground truncate">
                    {entry.name}
                  </span>
                  <span className="block text-xs text-muted-foreground truncate">
                    {Math.round(entry.amount * 10) / 10} {entry.unit}
                    {entry.note ? <span data-no-translate> · {entry.note}</span> : null}
                  </span>
                </span>
                <span className="text-sm font-semibold text-foreground tabular-nums shrink-0">
                  {fmt(entry.nutritionSnapshot?.calories ?? 0)}
                </span>
              </button>
            </li>
          ))}
          {onRecheck && (
            <li className="flex justify-end px-1 pb-1">
              <button
                type="button"
                data-testid={`meal-${slot}-recheck`}
                onClick={onRecheck}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold text-primary hover:bg-primary/10"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                {tr('Recalculate with AI')}
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
