'use client';

import React, { useState } from 'react';
import { ChevronDown, Coffee, Cookie, Plus, Sandwich, Soup, Sparkles } from 'lucide-react';
import { useUiStyle } from '@/components/theme/ui-style';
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

type MealCardProps = {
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
};

/** The foods in a meal (tap one to edit), used by every style. */
function EntryList({ entries, onEdit, onRecheck, slot, compact = false }: Pick<MealCardProps, 'entries' | 'onEdit' | 'onRecheck' | 'slot'> & { compact?: boolean }) {
  return (
    <ul className={compact ? 'pb-1' : 'border-t border-border/70 px-2 py-1'}>
      {entries.map((entry) => (
        <li key={entry.id}>
          <button
            type="button"
            onClick={() => onEdit(entry)}
            className={`w-full flex items-center justify-between gap-3 py-2.5 text-left hover:bg-surface-sub ${compact ? 'px-1 rounded-xl' : 'px-3 rounded-2xl'}`}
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
  );
}

/** One meal in the selected style (Classic card, Paper row, Mono one-liner). */
export function MealCard(props: MealCardProps) {
  const style = useUiStyle();
  if (style === 'paper') return <PaperMealCard {...props} />;
  if (style === 'mono') return <MonoMealCard {...props} />;
  return <ClassicMealCard {...props} />;
}

function CopyYesterday({ slot, yesterdayCount = 0, onCopyYesterday }: Pick<MealCardProps, 'slot' | 'yesterdayCount' | 'onCopyYesterday'>) {
  if (!(yesterdayCount > 0 && onCopyYesterday)) return null;
  return (
    <button type="button" data-testid={`meal-${slot}-copy`} onClick={onCopyYesterday} className="text-xs font-semibold text-primary">
      {tr('Copy yesterday')} ({yesterdayCount})
    </button>
  );
}

/** Paper: a plain row with the name, total and number of foods, a round + and the foods below. */
function PaperMealCard({ slot, label, entries, onLog, onEdit, yesterdayCount, onCopyYesterday, onRecheck }: MealCardProps) {
  const total = entries.reduce((sum, e) => sum + (e.nutritionSnapshot?.calories ?? 0), 0);
  return (
    <section data-testid={`meal-${slot}`} data-style="paper" className="border-t border-border">
      <div className="flex items-center gap-3 px-1 py-3.5">
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px] font-semibold text-foreground truncate">{tr(label)}</h3>
          {entries.length > 0 ? (
            <p className="text-sm text-muted-foreground tabular-nums">
              {fmt(total)} {tr('kcal')} · {tr(`${entries.length} ${entries.length === 1 ? 'food' : 'foods'}`)}
            </p>
          ) : yesterdayCount && onCopyYesterday ? (
            <CopyYesterday slot={slot} yesterdayCount={yesterdayCount} onCopyYesterday={onCopyYesterday} />
          ) : (
            <p className="text-sm text-muted-foreground">{tr('Nothing yet')}</p>
          )}
        </div>
        <button
          type="button"
          data-testid={`meal-${slot}-log`}
          onClick={onLog}
          aria-label={`${tr('Log')}: ${tr(label)}`}
          className="tactile-press w-9 h-9 rounded-full border-[1.5px] border-primary text-primary flex items-center justify-center shrink-0"
        >
          <Plus className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
      {entries.length > 0 && <EntryList entries={entries} onEdit={onEdit} onRecheck={onRecheck} slot={slot} compact />}
    </section>
  );
}

/** Mono: one line per meal (dot, name, total); tap to see the foods. */
function MonoMealCard({ slot, label, entries, onLog, onEdit, yesterdayCount, onCopyYesterday, onRecheck }: MealCardProps) {
  const [open, setOpen] = useState(false);
  const total = entries.reduce((sum, e) => sum + (e.nutritionSnapshot?.calories ?? 0), 0);
  const has = entries.length > 0;
  return (
    <section data-testid={`meal-${slot}`} data-style="mono" className="border-b border-border">
      <div className="flex items-center gap-3.5 py-3.5 px-1">
        <button
          type="button"
          onClick={() => (has ? setOpen((v) => !v) : onLog())}
          aria-expanded={has ? open : undefined}
          data-testid={has ? `meal-${slot}-toggle` : `meal-${slot}-log`}
          className="min-w-0 flex-1 flex items-center gap-3.5 text-left"
        >
          <span className={`w-2 h-2 rounded-full shrink-0 ${has ? 'bg-foreground' : 'border-[1.5px] border-muted-foreground/50'}`} aria-hidden="true" />
          <span className="min-w-0 flex-1 text-[17px] font-medium text-foreground truncate">{tr(label)}</span>
          {has ? (
            <span className="text-[17px] font-semibold text-foreground tabular-nums inline-flex items-center gap-1">
              {fmt(total)}
              <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
            </span>
          ) : (
            <span className="text-[15px] text-muted-foreground">+ {tr('add')}</span>
          )}
        </button>
        {has && (
          <button
            type="button"
            data-testid={`meal-${slot}-log`}
            onClick={onLog}
            aria-label={`${tr('Log')}: ${tr(label)}`}
            className="w-8 h-8 rounded-full bg-surface-sub text-foreground flex items-center justify-center shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
      {!has && yesterdayCount && onCopyYesterday ? (
        <div className="px-6 pb-3 -mt-1">
          <CopyYesterday slot={slot} yesterdayCount={yesterdayCount} onCopyYesterday={onCopyYesterday} />
        </div>
      ) : null}
      {has && open && <EntryList entries={entries} onEdit={onEdit} onRecheck={onRecheck} slot={slot} compact />}
    </section>
  );
}

/** Classic: a card with the name, total, the foods in it, and a Log button. */
function ClassicMealCard({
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
