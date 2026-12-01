'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { tr } from '@/lib/i18n';
import { profileScopedKey } from '@/lib/household/active-profile';
import { isTestEnvironment, triggerHaptic } from '@/lib/motion';
import { useAchievements } from './use-achievements';
import { AchievementIcon } from './achievement-icon';
import type { AchievementState } from '@/lib/achievements/achievements';

const SEEN_KEY = 'achievements_seen';
const QUIET_PERIOD_MS = 20_000;

function readSeen(): Set<string> | null {
  try {
    const raw = window.localStorage.getItem(profileScopedKey(SEEN_KEY));
    return raw ? new Set(JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
}

function writeSeen(ids: Iterable<string>): void {
  try {
    window.localStorage.setItem(profileScopedKey(SEEN_KEY), JSON.stringify([...ids]));
  } catch {
    // ignore storage errors
  }
}

/**
 * Celebrates newly earned achievements with a small banner at the top.
 * The first time it runs it records what is already earned without a banner,
 * so existing data doesn't trigger a burst of celebrations.
 */
export function AchievementToast() {
  const achievements = useAchievements();
  const [queue, setQueue] = useState<AchievementState[]>([]);
  // On a device that has never recorded achievements (new phone, reinstall),
  // the person's history arrives with the first sync a few seconds after
  // opening. Record everything quietly for a short while so old badges don't
  // all pop up as "new".
  const quietUntil = useRef<number | null>(null);

  useEffect(() => {
    if (!achievements) return;
    const earned = achievements.filter((a) => a.earned);
    const seen = readSeen();
    if (quietUntil.current === null) {
      quietUntil.current = seen === null ? Date.now() + QUIET_PERIOD_MS : 0;
    }
    if (seen === null || Date.now() < quietUntil.current) {
      writeSeen(earned.map((a) => a.id));
      return;
    }
    const fresh = earned.filter((a) => !seen.has(a.id));
    if (fresh.length === 0) return;
    writeSeen([...seen, ...fresh.map((a) => a.id)]);
    triggerHaptic(15);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- queueing a celebration for data that just changed
    setQueue((q) => [...q, ...fresh]);
  }, [achievements]);

  const current = queue[0];
  useEffect(() => {
    if (!current) return;
    const t = setTimeout(() => setQueue((q) => q.slice(1)), 4500);
    return () => clearTimeout(t);
  }, [current]);

  const isTest = isTestEnvironment();
  return (
    <div className="fixed top-0 inset-x-0 z-[70] pointer-events-none flex justify-center pt-[max(0.75rem,env(safe-area-inset-top))] px-4">
      <AnimatePresence>
        {current && (
          <motion.div
            key={current.id}
            initial={isTest ? false : { opacity: 0, y: -24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={isTest ? undefined : { opacity: 0, y: -16 }}
            className="pointer-events-auto w-full max-w-sm"
          >
            <Link
              href="/settings#achievements"
              data-testid="achievement-toast"
              onClick={() => setQueue((q) => q.slice(1))}
              className="flex items-center gap-3 rounded-2xl bg-card border border-border px-4 py-3"
              style={{ boxShadow: 'var(--shadow-flat-lg)' }}
            >
              <span className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                <AchievementIcon name={current.icon} className="w-5 h-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold text-primary">{tr('Achievement unlocked')}</span>
                <span className="block text-sm font-bold text-foreground truncate">{tr(current.title)}</span>
                <span className="block text-xs text-muted-foreground truncate">{tr(current.description)}</span>
              </span>
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
