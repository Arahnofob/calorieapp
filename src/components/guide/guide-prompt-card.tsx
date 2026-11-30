'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BookOpen, ChevronRight, X } from 'lucide-react';
import { tr } from '@/lib/i18n';
import { GUIDE_SEEN_KEY } from '@/lib/guide/content';

function readSeen(): boolean {
  try {
    return window.localStorage.getItem(GUIDE_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

/** "New here?" card on the dashboard until the guide is opened or dismissed. */
export function GuidePromptCard() {
  const [hidden, setHidden] = useState(() => readSeen());
  if (hidden) return null;
  return (
    <div data-testid="guide-prompt-card" className="relative bg-card border border-border rounded-2xl">
      <Link href="/guide" className="flex items-center gap-3 p-4 pr-12">
        <span className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
          <BookOpen className="w-5 h-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-foreground">{tr('New here? Read the 2-minute guide')}</span>
          <span className="block text-xs text-primary font-semibold mt-0.5 inline-flex items-center gap-1">
            {tr('Open guide')} <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </span>
      </Link>
      <button
        type="button"
        aria-label={tr('Dismiss')}
        onClick={() => {
          try {
            window.localStorage.setItem(GUIDE_SEEN_KEY, '1');
          } catch {
            // ignore
          }
          setHidden(true);
        }}
        className="absolute top-2 right-2 w-10 h-10 flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}

/** Always-available link to the guide (Settings). */
export function GuideLinkCard() {
  return (
    <Link
      href="/guide"
      data-testid="guide-link-card"
      className="flex items-center gap-3 bg-card border border-border/50 rounded-2xl p-4"
    >
      <span className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
        <BookOpen className="w-4 h-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-foreground">{tr('Quick guide')}</span>
        <span className="block text-xs text-muted-foreground">{tr('How to use Forkcast')}</span>
      </span>
      <ChevronRight className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}
