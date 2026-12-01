'use client';

import { MeasurementsSection } from '@/components/measurements/measurements-section';
import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown } from 'lucide-react';
import { tr } from '@/lib/i18n';
import { db } from '@/lib/db/opencalory-db';
import { DEFAULT_RDA_MICROS, resolveGoalsForDate } from '@/lib/nutrition/goals';
import { aggregateDailySummary } from '@/lib/nutrition/daily-summary';
import {
  buildWeeklyCheckInProposal,
  computeAdaptiveTdee,
  toLocalIsoDate,
  type AdaptiveTdeeResult,
} from '@/lib/nutrition/adaptive-tdee';
import { computeRangeAnalytics, type RangeDays } from '@/lib/nutrition/analytics';
import { AppShell } from '@/components/shell/app-shell';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { WeightTrendChart } from '@/components/trends/weight-trend-chart';
import { TdeeChart } from '@/components/trends/tdee-chart';
import { IntakeTrendChart } from '@/components/trends/intake-trend-chart';
import { WeeklyCheckInCard } from '@/components/trends/weekly-checkin-card';
import { WeightHistoryList } from '@/components/trends/weight-history-list';
import { formatInt, formatWeight } from '@/components/trends/chart-utils';
import { MicronutrientPanel } from '@/components/dashboard/micronutrient-panel';
import { PageStagger, StaggerItem } from '@/components/motion/motion-primitives';
import { useLoggerStore } from '@/stores/logger-store';
import { triggerHaptic } from '@/lib/motion';
import type { FoodLogEntry, UserGoals, WeightLogEntry } from '@/types/nutrition';

const RANGE_OPTIONS = [
  { value: '7', label: '7D' },
  { value: '30', label: '30D' },
  { value: '90', label: '90D' },
] as const;

const INTAKE_MODE_OPTIONS = [
  { value: 'calories', label: 'Calories' },
  { value: 'macros', label: 'Macros' },
] as const;

function offsetIsoDate(iso: string, dayOffset: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + dayOffset);
  const nextY = date.getFullYear();
  const nextM = String(date.getMonth() + 1).padStart(2, '0');
  const nextD = String(date.getDate()).padStart(2, '0');
  return `${nextY}-${nextM}-${nextD}`;
}

function computeRollingWeeklySummary(logs: FoodLogEntry[], goals: UserGoals) {
  const loggedDays = new Set(logs.map((l) => l.date)).size;
  if (loggedDays <= 1) {
    return aggregateDailySummary(logs, goals);
  }
  const factor = 1 / loggedDays;
  const scaled: FoodLogEntry[] = logs.map((l) => {
    const snap = l.nutritionSnapshot;
    const scaledMicros: Record<string, number> = {};
    if (snap?.micros) {
      for (const [k, v] of Object.entries(snap.micros)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          scaledMicros[k] = v * factor;
        }
      }
    }
    return {
      ...l,
      nutritionSnapshot: {
        calories: (snap?.calories ?? 0) * factor,
        protein: (snap?.protein ?? 0) * factor,
        carbs: (snap?.carbs ?? 0) * factor,
        fat: (snap?.fat ?? 0) * factor,
        fiber: (snap?.fiber ?? 0) * factor,
        micros: scaledMicros,
      },
    };
  });
  return aggregateDailySummary(scaled, goals);
}

export default function TrendsPage() {
  const [today, setToday] = useState<string>(() => toLocalIsoDate(Date.now()));
  const [nowMs, setNowMs] = useState<number>(0);

  // Read the clock after hydration (the server render has no "now").
  React.useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const current = Date.now();
      setNowMs(current);
      setToday(toLocalIsoDate(current));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const queryStartDate = useMemo(() => offsetIsoDate(today, -89), [today]);

  const [rangeStr, setRangeStr] = useState<'7' | '14' | '30' | '90'>('30');
  const [intakeMode, setIntakeMode] = useState<'calories' | 'macros'>('calories');
  const openSheet = useLoggerStore((s) => s.openSheet);
  const setEditingWeight = useLoggerStore((s) => s.setEditingWeight);

  const rangeDays = Number(rangeStr) as RangeDays;
  const rangeStartDate = useMemo(
    () => offsetIsoDate(today, -(rangeDays - 1)),
    [today, rangeDays],
  );
  const weekStartDate = useMemo(() => offsetIsoDate(today, -6), [today]);

  const foodLogs = useLiveQuery(
    () =>
      db.foodLogs
        .where('date')
        .between(queryStartDate, today, true, true)
        .toArray(),
    [queryStartDate, today],
  );

  const weightLogs = useLiveQuery(() => db.weightLogs.toArray(), []);
  const userGoals = useLiveQuery(() => db.userGoals.get('active'), []);

  const fallbackGoals: UserGoals = useMemo(
    () => ({
      id: 'active',
      dailyCalories: 2000,
      proteinG: 150,
      carbsG: 200,
      fatG: 65,
      fiberG: 30,
      micronutrientTargets: { ...DEFAULT_RDA_MICROS },
      mealSlots: [],
      weightUnit: 'kg',
      updatedAt: 0,
    }),
    [],
  );

  const activeGoals = userGoals ?? fallbackGoals;
  const weightUnit: 'kg' | 'lb' = activeGoals.weightUnit === 'lb' ? 'lb' : 'kg';

  const safeFoodLogs = useMemo(() => foodLogs ?? [], [foodLogs]);
  const safeWeightLogs = useMemo(() => weightLogs ?? [], [weightLogs]);

  const adaptive = useMemo(
    () =>
      computeAdaptiveTdee({
        weights: safeWeightLogs,
        foodLogs: safeFoodLogs,
        goals: activeGoals,
        today,
      }),
    [safeWeightLogs, safeFoodLogs, activeGoals, today],
  );

  const proposal = useMemo(
    () => buildWeeklyCheckInProposal(activeGoals, adaptive, nowMs),
    [activeGoals, adaptive, nowMs],
  );

  const analytics = useMemo(
    () =>
      computeRangeAnalytics(
        safeFoodLogs,
        activeGoals,
        today,
        rangeDays,
        adaptive.latestTrendKg,
      ),
    [safeFoodLogs, activeGoals, today, rangeDays, adaptive.latestTrendKg],
  );

  const visibleWeightPoints = useMemo(
    () =>
      adaptive.weightSeries.filter(
        (p) => p.date >= rangeStartDate && p.date <= today,
      ),
    [adaptive.weightSeries, rangeStartDate, today],
  );

  const rangedAdaptive: AdaptiveTdeeResult = useMemo(() => {
    if (adaptive.status !== 'ready') return adaptive;
    const filtered = adaptive.tdeeSeries.filter(
      (p) => p.date >= rangeStartDate && p.date <= today,
    );
    return {
      ...adaptive,
      tdeeSeries: filtered.length > 0 ? filtered : adaptive.tdeeSeries,
    };
  }, [adaptive, rangeStartDate, today]);

  const todayLogs = useMemo(
    () => safeFoodLogs.filter((l) => l.date === today),
    [safeFoodLogs, today],
  );

  const weeklyLogs = useMemo(
    () => safeFoodLogs.filter((l) => l.date >= weekStartDate && l.date <= today),
    [safeFoodLogs, weekStartDate, today],
  );

  const todaySummary = useMemo(
    () => aggregateDailySummary(todayLogs, resolveGoalsForDate(activeGoals, today)),
    [todayLogs, activeGoals, today],
  );

  const weeklyMicroSummary = useMemo(
    () => computeRollingWeeklySummary(weeklyLogs, activeGoals),
    [weeklyLogs, activeGoals],
  );

  const openNewWeighIn = () => {
    triggerHaptic(8);
    setEditingWeight(null);
    openSheet('weight');
  };

  const openEditWeighIn = (entry: WeightLogEntry) => {
    triggerHaptic(8);
    setEditingWeight(entry);
    openSheet('weight');
  };

  // Change in the smoothed weight over the selected period.
  const weightChange =
    visibleWeightPoints.length >= 2
      ? visibleWeightPoints[visibleWeightPoints.length - 1].trendKg - visibleWeightPoints[0].trendKg
      : null;
  const losing = (activeGoals.goalDeltaKcal ?? -1) <= 0;
  const changeIsGood = weightChange !== null && (losing ? weightChange <= 0 : weightChange >= 0);

  return (
    <AppShell>
      <PageStagger className="flex flex-col gap-4 px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-8 max-w-2xl w-full mx-auto">
        <StaggerItem>
          <header className="flex items-center justify-between gap-3">
            <h1 className="text-[28px] sm:text-3xl font-bold tracking-tight text-foreground">
              {tr('Progress')}
            </h1>
            <SegmentedControl
              role="group"
              ariaLabel="Analytics time range"
              value={rangeStr}
              onChange={(next) => {
                triggerHaptic(6);
                setRangeStr(next);
              }}
              className="bg-card border border-border/50 p-0.5"
              buttonClassName="px-3 py-1.5 text-xs"
              options={RANGE_OPTIONS}
            />
          </header>
        </StaggerItem>

        {/* Weekly check-in (only when there is a suggestion to act on) */}
        {proposal?.eligible && (
          <StaggerItem>
            <WeeklyCheckInCard goals={activeGoals} proposal={proposal} unit={weightUnit} />
          </StaggerItem>
        )}

        {/* Weight: the number, the change over the period, and the trend */}
        <StaggerItem>
          <section
            data-testid="progress-weight"
            aria-label={tr('Weight')}
            className="bg-card border border-border rounded-3xl px-5 py-5 space-y-3"
          >
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[15px] font-medium text-foreground">{tr('Weight')}</h2>
                {adaptive.latestTrendKg !== null && (
                  <p className="mt-1 text-[28px] leading-none font-bold tracking-tight text-foreground tabular-nums">
                    {formatWeight(adaptive.latestTrendKg, weightUnit)}
                  </p>
                )}
              </div>
              {weightChange !== null && (
                <p className="text-right leading-tight shrink-0">
                  <span
                    className="block text-base font-bold tabular-nums"
                    style={{ color: changeIsGood ? 'var(--macro-carbs)' : 'var(--muted-foreground)' }}
                  >
                    {weightChange > 0 ? '+' : weightChange < 0 ? '−' : ''}
                    {formatWeight(Math.abs(weightChange), weightUnit)}
                  </span>
                  <span className="text-xs text-muted-foreground">{tr(`over ${rangeDays} days`)}</span>
                </p>
              )}
            </div>
            <WeightTrendChart points={visibleWeightPoints} unit={weightUnit} onLogFirst={openNewWeighIn} />
          </section>
        </StaggerItem>

        <StaggerItem>
          <MeasurementsSection />
        </StaggerItem>

        {/* Everything else stays one tap away instead of filling the page */}
        <StaggerItem>
          <details data-testid="nutrition-details" className="group bg-card border border-border rounded-3xl">
            <summary className="cursor-pointer select-none list-none flex items-center justify-between gap-3 px-5 py-4">
              <span className="min-w-0">
                <span className="block text-[15px] font-medium text-foreground">{tr('Nutrition details')}</span>
                <span className="block text-xs text-muted-foreground">
                  {tr('Calories by day, your real expenditure, vitamins and minerals')}
                </span>
              </span>
              <ChevronDown
                className="w-4 h-4 text-muted-foreground shrink-0 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="px-4 pb-4 space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-1">
                  <h3 className="text-sm font-semibold text-foreground">{tr('Calories by day')}</h3>
                  <SegmentedControl
                    role="group"
                    ariaLabel="Intake chart display mode"
                    value={intakeMode}
                    onChange={(next) => {
                      triggerHaptic(6);
                      setIntakeMode(next);
                    }}
                    className="bg-surface-sub p-0.5"
                    buttonClassName="px-2.5 py-1 text-[11px]"
                    options={INTAKE_MODE_OPTIONS}
                  />
                </div>
                <IntakeTrendChart days={analytics.days} mode={intakeMode} />
              </div>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-1">
                  <h3 className="text-sm font-semibold text-foreground">{tr('Your real expenditure')}</h3>
                  {adaptive.status === 'ready' && adaptive.observedTdee !== null && (
                    <span className="text-sm font-semibold text-foreground tabular-nums">
                      ≈ {formatInt(adaptive.observedTdee)} {tr('kcal')}
                    </span>
                  )}
                </div>
                <TdeeChart result={rangedAdaptive} />
              </div>
              <MicronutrientPanel
                defaultWindow="7d"
                columns={1}
                micros={todaySummary.micros}
                weeklyMicros={weeklyMicroSummary.micros}
                netCarbsG={todaySummary.netCarbsG}
                weeklyNetCarbsG={weeklyMicroSummary.netCarbsG}
                potassiumSodiumRatio={todaySummary.potassiumSodiumRatio}
                weeklyPotassiumSodiumRatio={weeklyMicroSummary.potassiumSodiumRatio}
                todayLogs={todayLogs}
                weeklyLogs={weeklyLogs}
              />
            </div>
          </details>
        </StaggerItem>

        <StaggerItem>
          <WeightHistoryList
            entries={safeWeightLogs}
            weightSeries={adaptive.weightSeries}
            unit={weightUnit}
            onEdit={openEditWeighIn}
            onLogFirst={openNewWeighIn}
          />
        </StaggerItem>
      </PageStagger>
    </AppShell>
  );
}
