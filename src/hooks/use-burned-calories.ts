'use client';

import { useEffect, useState } from 'react';
import { isCloudSyncEnabled, syncRequestHeaders } from '@/lib/db/cloud-sync';
import { profileScopedKey } from '@/lib/household/active-profile';

export interface BurnedCalories {
  activeKcal: number;
  restingKcal: number | null;
}

const cacheKey = (date: string) => profileScopedKey(`forkcast-burned-${date}`);

function readCache(date: string): BurnedCalories | null {
  try {
    const raw = localStorage.getItem(cacheKey(date));
    return raw ? (JSON.parse(raw) as BurnedCalories) : null;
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

/**
 * Calories burned on a day, as sent from Apple Health by the iPhone Shortcut.
 * Shows the last known value right away (works offline) and refreshes when the
 * app comes back to the foreground. null when nothing was sent for that day.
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
        const data = (await res.json()) as { day?: BurnedCalories | null };
        const next = data.day ? { activeKcal: data.day.activeKcal, restingKcal: data.day.restingKcal } : null;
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
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      controller.abort();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [date]);

  return burned;
}
