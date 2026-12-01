'use client';

import { useEffect, useState } from 'react';
import { isCloudSyncEnabled, syncRequestHeaders } from '@/lib/db/cloud-sync';
import { profileScopedKey } from '@/lib/household/active-profile';

export interface BurnedCalories {
  /** From Apple Health via the iPhone Shortcut; null when not sent for that day. */
  activeKcal: number | null;
  restingKcal: number | null;
  /** Typed in the app (a workout the watch missed, etc.); 0 when none. */
  manualKcal: number;
}

const CHANGED_EVENT = 'forkcast-burned-changed';
const cacheKey = (date: string) => profileScopedKey(`forkcast-burned-${date}`);

/** Total burned for the day: Apple Health (active + resting) plus anything typed in. */
export function totalBurned(b: BurnedCalories): number {
  return (b.activeKcal ?? 0) + (b.restingKcal ?? 0) + b.manualKcal;
}

function readCache(date: string): BurnedCalories | null {
  try {
    const raw = localStorage.getItem(cacheKey(date));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BurnedCalories>;
    return {
      activeKcal: parsed.activeKcal ?? null,
      restingKcal: parsed.restingKcal ?? null,
      manualKcal: parsed.manualKcal ?? 0,
    };
  } catch {
    return null;
  }
}

function writeCache(date: string, value: BurnedCalories | null): void {
  try {
    if (value) localStorage.setItem(cacheKey(date), JSON.stringify(value));
    else localStorage.removeItem(cacheKey(date));
  } catch {
    // Storage unavailable (private mode): the number just isn't cached.
  }
}

/** Saves calories burned typed in by hand for a day (0 clears it). Needs a connection. */
export async function saveManualBurned(date: string, kcal: number): Promise<void> {
  const res = await fetch('/api/activity', {
    method: 'PUT',
    headers: syncRequestHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ date, manualKcal: Math.max(0, Math.round(kcal)) }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || `Could not save (${res.status})`);
  }
  window.dispatchEvent(new CustomEvent(CHANGED_EVENT, { detail: { date } }));
}

/**
 * Calories burned on a day: from Apple Health (sent by the iPhone Shortcut)
 * and/or typed in by hand. Shows the last known value right away (works
 * offline) and refreshes when the app comes back to the foreground or after a
 * manual change. null when there is nothing for that day.
 */
export function useBurnedCalories(date: string): BurnedCalories | null {
  const [burned, setBurned] = useState<BurnedCalories | null>(null);

  useEffect(() => {
    if (!isCloudSyncEnabled()) return;
    const controller = new AbortController();
    // Show the last known value first (works offline), then ask the server.
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) setBurned(readCache(date));
    });
    const load = async () => {
      try {
        const res = await fetch(`/api/activity?date=${encodeURIComponent(date)}`, {
          cache: 'no-store',
          headers: syncRequestHeaders(),
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          day?: { activeKcal: number; restingKcal: number | null } | null;
          manualKcal?: number;
        };
        const manualKcal = data.manualKcal ?? 0;
        const next: BurnedCalories | null =
          data.day || manualKcal > 0
            ? {
                activeKcal: data.day?.activeKcal ?? null,
                restingKcal: data.day?.restingKcal ?? null,
                manualKcal,
              }
            : null;
        if (controller.signal.aborted) return;
        writeCache(date, next);
        setBurned(next);
      } catch {
        // Offline or aborted: keep the cached value.
      }
    };
    void load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    const onChanged = (e: Event) => {
      if ((e as CustomEvent<{ date: string }>).detail?.date === date) void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener(CHANGED_EVENT, onChanged);
    return () => {
      controller.abort();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(CHANGED_EVENT, onChanged);
    };
  }, [date]);

  return burned;
}
