'use client';

import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db/opencalory-db';
import { getTodayIsoDate } from '@/stores/logger-store';
import {
  computeAchievementStats,
  evaluateAchievements,
  type AchievementState,
} from '@/lib/achievements/achievements';

/** Live achievement states for the person on this device (null while loading). */
export function useAchievements(): AchievementState[] | null {
  const data = useLiveQuery(async () => {
    const [foodLogs, weightLogs, measurements, goals] = await Promise.all([
      db.foodLogs.toArray(),
      db.weightLogs.toArray(),
      db.bodyMeasurements.toArray(),
      db.userGoals.get('active'),
    ]);
    return { foodLogs, weightLogs, measurements, goals };
  }, []);
  return useMemo(() => {
    if (!data) return null;
    return evaluateAchievements(computeAchievementStats({ ...data, todayIso: getTodayIsoDate() }));
  }, [data]);
}
