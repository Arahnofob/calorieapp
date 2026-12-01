'use client';

import React, { useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { tr, uiLocale } from '@/lib/i18n';
import { useUiStyle } from '@/components/theme/ui-style';

interface Macro {
  key: string;
  label: string;
  consumed: number;
  target: number;
  color: string;
}

const fmt = (n: number) => Math.round(n).toLocaleString(uiLocale());

/** Carbs / Fat / Protein with bars; the swap button flips between eaten and left. */
export function MacrosCard({ carbs, fat, protein }: Record<'carbs' | 'fat' | 'protein', { consumed: number; target: number }>) {
  const [showLeft, setShowLeft] = useState(false);
  const style = useUiStyle();
  const macros: Macro[] = [
    { key: 'carbs', label: 'Carbs', ...carbs, color: 'var(--macro-carbs)' },
    { key: 'fat', label: 'Fat', ...fat, color: 'var(--macro-fat)' },
    { key: 'protein', label: 'Protein', ...protein, color: 'var(--macro-protein)' },
  ];

  if (style === 'paper') {
    // Three plain columns, no bars.
    return (
      <section data-testid="macros-card" data-style="paper" aria-label={tr('Macros')} className="grid grid-cols-3 gap-3 px-1 py-2">
        {macros.map((m) => (
          <div key={m.key} className="min-w-0">
            <h3 className="text-[13px] text-muted-foreground">{tr(m.label)}</h3>
            <p className="mt-0.5 text-[17px] font-semibold text-foreground tabular-nums whitespace-nowrap">
              {fmt(m.consumed)} / {fmt(m.target)} {tr('g')}
            </p>
          </div>
        ))}
      </section>
    );
  }

  if (style === 'mono') {
    // One quiet line: "C 135/298  F 38/68  P 82/164".
    return (
      <section data-testid="macros-card" data-style="mono" aria-label={tr('Macros')} className="flex flex-wrap gap-x-5 gap-y-1 px-1 text-[13px] text-muted-foreground tabular-nums">
        {macros.map((m) => (
          <span key={m.key} title={tr(m.label)}>
            {tr(m.label).charAt(0)} <b className="font-semibold text-foreground">{fmt(m.consumed)}</b>/{fmt(m.target)}
          </span>
        ))}
      </section>
    );
  }

  return (
    <section data-testid="macros-card" aria-label={tr('Macros')} className="relative bg-card border border-border rounded-3xl px-5 pt-5 pb-5">
      <button
        type="button"
        data-testid="macros-toggle"
        onClick={() => setShowLeft((v) => !v)}
        aria-label={showLeft ? tr('Show eaten') : tr('Show left')}
        aria-pressed={showLeft}
        className="absolute top-3 right-3 w-8 h-8 rounded-full bg-surface-sub text-foreground flex items-center justify-center"
      >
        <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
      </button>
      <div className="grid grid-cols-3 gap-4">
        {macros.map((m) => {
          const left = m.target - m.consumed;
          const pct = m.target > 0 ? Math.min(100, (m.consumed / m.target) * 100) : 0;
          return (
            <div key={m.key} className="min-w-0">
              <h3 className="text-[15px] font-medium text-foreground">{tr(m.label)}</h3>
              <p className="mt-1 whitespace-nowrap">
                {showLeft ? (
                  <>
                    <span className="text-lg font-bold text-foreground tabular-nums">{fmt(Math.max(0, left))}</span>
                    <span className="ml-0.5 text-lg font-bold text-foreground">{tr('g')}</span>
                    <span className="ml-1 text-xs text-muted-foreground">{left < 0 ? tr('over') : tr('left')}</span>
                  </>
                ) : (
                  <>
                    <span className="text-lg font-bold text-foreground tabular-nums">{fmt(m.consumed)}</span>
                    <span className="ml-0.5 text-lg font-bold text-foreground">{tr('g')}</span>
                    <span className="ml-1 text-xs text-muted-foreground tabular-nums">/ {fmt(m.target)}</span>
                  </>
                )}
              </p>
              <div className="mt-2.5 h-2 rounded-full bg-surface-sub overflow-hidden">
                <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: m.color }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
