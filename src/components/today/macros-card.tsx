'use client';

import React, { useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { tr, uiLocale } from '@/lib/i18n';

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
  const macros: Macro[] = [
    { key: 'carbs', label: 'Carbs', ...carbs, color: 'var(--macro-carbs)' },
    { key: 'fat', label: 'Fat', ...fat, color: 'var(--macro-fat)' },
    { key: 'protein', label: 'Protein', ...protein, color: 'var(--macro-protein)' },
  ];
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
