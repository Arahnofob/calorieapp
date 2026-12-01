'use client';

import React, { useEffect, useRef } from 'react';
import { ChevronDown, Trophy } from 'lucide-react';
import { tr } from '@/lib/i18n';
import { useAchievements } from './use-achievements';
import { AchievementIcon } from './achievement-icon';

/**
 * Every badge, earned ones in colour, locked ones with progress. Shown folded
 * in Settings (tap the header to open); opens by itself when linked to with
 * #achievements, e.g. from the "new achievement" message.
 */
export function AchievementsSection({ collapsible = false }: { collapsible?: boolean }) {
  const achievements = useAchievements();
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const ready = achievements !== undefined && achievements !== null;
  useEffect(() => {
    if (ready && detailsRef.current && window.location.hash === '#achievements') {
      detailsRef.current.open = true;
      detailsRef.current.scrollIntoView({ block: 'start' });
    }
  }, [ready]);
  if (!achievements) return null;
  const earned = achievements.filter((a) => a.earned).length;
  // Earned first, then the closest to being earned.
  const ordered = [...achievements].sort(
    (a, b) => Number(b.earned) - Number(a.earned) || b.current / b.goal - a.current / a.goal
  );

  const header = (
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-[var(--macro-fat)]/15 text-[var(--macro-fat)] flex items-center justify-center">
            <Trophy className="w-4 h-4" aria-hidden="true" />
          </span>
          <h2 className="text-base font-bold text-foreground tracking-tight">{tr('Achievements')}</h2>
        </div>
        <span className="text-sm font-semibold text-muted-foreground tabular-nums" data-testid="achievements-count">
          {earned} / {achievements.length}
          {collapsible && (
            <ChevronDown className="inline-block ml-1.5 w-4 h-4 align-[-3px] transition-transform group-open:rotate-180" aria-hidden="true" />
          )}
        </span>
      </div>
  );
  const list = (
      <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {ordered.map((a) => (
          <li
            key={a.id}
            data-testid={`achievement-${a.id}`}
            data-earned={a.earned ? 'true' : 'false'}
            className={`rounded-2xl border p-3 ${a.earned ? 'border-primary/30 bg-primary/5' : 'border-border bg-surface-sub/60'}`}
          >
            <span
              className={`w-9 h-9 rounded-full flex items-center justify-center ${
                a.earned ? 'bg-primary text-primary-foreground' : 'bg-card text-muted-foreground'
              }`}
            >
              <AchievementIcon name={a.icon} className="w-[18px] h-[18px]" />
            </span>
            <p className={`mt-2 text-sm font-bold leading-tight ${a.earned ? 'text-foreground' : 'text-muted-foreground'}`}>
              {tr(a.title)}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{tr(a.description)}</p>
            {!a.earned && a.goal > 1 && (
              <div className="mt-2">
                <div className="h-1.5 rounded-full bg-card overflow-hidden">
                  <div className="h-full rounded-full bg-primary/60" style={{ width: `${(a.current / a.goal) * 100}%` }} />
                </div>
                <p className="mt-1 text-[10px] text-muted-foreground tabular-nums">
                  {a.current} / {a.goal}
                </p>
              </div>
            )}
          </li>
        ))}
      </ul>
  );

  if (collapsible) {
    return (
      <details
        ref={detailsRef}
        id="achievements"
        data-testid="achievements-section"
        className="group bg-card border border-border rounded-2xl p-4 sm:p-5 scroll-mt-6"
      >
        <summary className="cursor-pointer select-none list-none">{header}</summary>
        <div className="mt-4">{list}</div>
      </details>
    );
  }

  return (
    <section id="achievements" data-testid="achievements-section" className="bg-card border border-border rounded-2xl p-4 sm:p-5 space-y-4 scroll-mt-6">
      {header}
      {list}
    </section>
  );
}
