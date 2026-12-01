'use client';

import React from 'react';
import { Check } from 'lucide-react';
import { tr } from '@/lib/i18n';
import { triggerHaptic } from '@/lib/motion';
import { UI_STYLES, setUiStyle, useUiStyle, type UiStyle } from './ui-style';

/** Tiny drawing of each style so the choice is visual, not just a name. */
function Preview({ style }: { style: UiStyle }) {
  if (style === 'paper') {
    return (
      <span className="flex h-16 flex-col justify-center gap-1.5 rounded-xl bg-white border border-black/5 px-2.5">
        <span className="h-3 w-12 rounded-sm bg-neutral-900" />
        <span className="h-px w-full bg-neutral-200" />
        <span className="flex justify-between"><span className="h-1.5 w-8 rounded-full bg-neutral-300" /><span className="h-3 w-3 rounded-full border border-emerald-600" /></span>
        <span className="h-px w-full bg-neutral-200" />
      </span>
    );
  }
  if (style === 'mono') {
    return (
      <span className="flex h-16 flex-col justify-center gap-1.5 rounded-xl bg-neutral-50 border border-black/5 px-2.5">
        <span className="h-4 w-14 rounded-sm bg-neutral-950" />
        <span className="flex gap-0.5">{[1, 1, 1, 0, 0, 0].map((f, i) => <span key={i} className={`h-1.5 flex-1 rounded-[1px] ${f ? 'bg-neutral-950' : 'bg-neutral-200'}`} />)}</span>
        <span className="h-3 w-full rounded-full bg-neutral-950" />
      </span>
    );
  }
  return (
    <span className="flex h-16 flex-col justify-center gap-1.5 rounded-xl bg-slate-100 border border-black/5 p-1.5">
      <span className="flex flex-1 items-center gap-1 rounded-lg bg-white px-1.5"><span className="h-2 w-8 rounded-full bg-blue-600" /></span>
      <span className="flex flex-1 items-center gap-1 rounded-lg bg-white px-1.5"><span className="h-2 w-5 rounded-full bg-slate-300" /></span>
    </span>
  );
}

/** Classic / Paper / Mono: the overall look of the app on this phone. */
export function StylePicker() {
  const current = useUiStyle();
  return (
    <div role="radiogroup" aria-label={tr('App style')} className="grid grid-cols-3 gap-2" data-testid="style-picker">
      {UI_STYLES.map((s) => {
        const selected = s.id === current;
        return (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={selected}
            data-testid={`style-${s.id}`}
            onClick={() => {
              triggerHaptic(6);
              setUiStyle(s.id);
            }}
            className={`relative text-left rounded-2xl p-1.5 border transition-colors ${
              selected ? 'border-primary ring-2 ring-primary/40' : 'border-border/60'
            }`}
          >
            <Preview style={s.id} />
            <span className="mt-1.5 flex items-center justify-between gap-1 px-0.5">
              <span className="text-xs font-semibold text-foreground">{tr(s.label)}</span>
              {selected && <Check className="w-3.5 h-3.5 text-primary" aria-hidden="true" />}
            </span>
            <span className="block px-0.5 text-[10px] leading-tight text-muted-foreground">{tr(s.description)}</span>
          </button>
        );
      })}
    </div>
  );
}
