'use client';

import React, { useMemo, useState } from 'react';
import { useBurnedCalories } from '@/hooks/use-burned-calories';
import { entriesToDraftItems } from '@/lib/meals/recheck';
import { BurnedDrawer } from '@/components/today/burned-drawer';
import { useUiStyle } from '@/components/theme/ui-style';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db/opencalory-db';
import { getTodayIsoDate, useLoggerStore } from '@/stores/logger-store';
import { DEFAULT_RDA_MICROS, resolveGoalsForDate } from '@/lib/nutrition/goals';
import { aggregateDailySummary } from '@/lib/nutrition/daily-summary';
import { AppShell } from '@/components/shell/app-shell';
import { PageStagger, StaggerItem } from '@/components/motion/motion-primitives';
import { TodayHeader } from '@/components/today/today-header';
import { WeekStrip, loggingStreak } from '@/components/today/week-strip';
import { CaloriesCard } from '@/components/today/calories-card';
import { MacrosCard } from '@/components/today/macros-card';
import { MealCard } from '@/components/today/meal-card';
import { PartnerDayCard } from '@/components/household/partner-day-card';
import { MeasurementsDueCard } from '@/components/measurements/measurements-due-card';
import { GuidePromptCard } from '@/components/guide/guide-prompt-card';
import { MEAL_SLOTS, groupByMeal, type MealSlotId } from '@/lib/meals/meals';
import { relogEntries } from '@/lib/meals/relog';
import { addDaysIso } from '@/lib/measurements/measurements';
import { tr, uiLocale } from '@/lib/i18n';
import { ChevronRight, Sparkles } from 'lucide-react';
import type { FoodLogEntry, UserGoals } from '@/types/nutrition';

const FALLBACK_GOALS: UserGoals = {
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
};

export default function HomePage() {
  const activeDate = useLoggerStore((s) => s.activeDate);
  const setActiveDate = useLoggerStore((s) => s.setActiveDate);
  const openDock = useLoggerStore((s) => s.openDock);
  const setEditingEntry = useLoggerStore((s) => s.setEditingEntry);
  const openSheet = useLoggerStore((s) => s.openSheet);
  const startAiRecheck = useLoggerStore((s) => s.startAiRecheck);
  const todayIso = getTodayIsoDate();

  // 60 days of logs: enough for the week strip and the streak.
  const windowStart = addDaysIso(todayIso < activeDate ? activeDate : todayIso, -60);
  const windowEnd = todayIso > activeDate ? todayIso : addDaysIso(activeDate, 7);
  const logs = useLiveQuery(
    () => db.foodLogs.where('date').between(windowStart, windowEnd, true, true).toArray(),
    [windowStart, windowEnd]
  );
  // null = no saved goals yet; undefined = still loading from IndexedDB.
  const storedGoals = useLiveQuery(async () => (await db.userGoals.get('active')) ?? null, []);
  const goals = storedGoals ?? FALLBACK_GOALS;
  // Keep the numbers hidden for the first few hundred ms instead of flashing
  // "0 kcal / 2,000" before the real data loads.
  const loading = logs === undefined || storedGoals === undefined;
  const hideWhileLoading = loading ? 'invisible' : undefined;

  const showUndoToast = useLoggerStore((s) => s.showUndoToast);
  const burned = useBurnedCalories(activeDate);
  const uiStyle = useUiStyle();
  const [burnedOpen, setBurnedOpen] = useState(false);
  const yesterdayIso = addDaysIso(activeDate, -1);
  const { dayLogs, yesterdayLogs, caloriesByDate, loggedDates } = useMemo(() => {
    const all = logs ?? [];
    const byDate = new Map<string, number>();
    for (const log of all) {
      byDate.set(log.date, (byDate.get(log.date) ?? 0) + (log.nutritionSnapshot?.calories ?? 0));
    }
    return {
      dayLogs: all
        .filter((l: FoodLogEntry) => l.date === activeDate)
        .sort((a, b) => a.createdAt - b.createdAt),
      yesterdayLogs: all
        .filter((l: FoodLogEntry) => l.date === yesterdayIso)
        .sort((a, b) => a.createdAt - b.createdAt),
      caloriesByDate: byDate,
      loggedDates: new Set(byDate.keys()),
    };
  }, [logs, activeDate, yesterdayIso]);

  const dayGoals = resolveGoalsForDate(goals, activeDate);
  const summary = aggregateDailySummary(dayLogs, dayGoals);
  const meals = groupByMeal(dayLogs);
  const yesterdayMeals = groupByMeal(yesterdayLogs);

  const copyYesterday = async (slot: MealSlotId) => {
    const ids = await relogEntries(yesterdayMeals[slot], activeDate, slot);
    showUndoToast({
      message: `${tr('Copied')}: ${ids.length}`,
      onUndo: async () => {
        await db.foodLogs.bulkDelete(ids);
      },
    });
  };
  const streak = loggingStreak(loggedDates, todayIso);

  const selectDate = (iso: string) => {
    if (iso !== activeDate) setActiveDate(iso);
  };

  const renderMealCard = (slot: (typeof MEAL_SLOTS)[number]) => (
    <MealCard
      slot={slot.id}
      label={slot.label}
      entries={meals[slot.id]}
      onLog={() => openDock(slot.id)}
      onEdit={(entry) => setEditingEntry(entry)}
      yesterdayCount={yesterdayMeals[slot.id].length}
      onCopyYesterday={() => void copyYesterday(slot.id)}
      onRecheck={() =>
        startAiRecheck({
          imageDataUrl: null,
          contextPrompt: '',
          items: entriesToDraftItems(meals[slot.id]),
          recheck: { entryIds: meals[slot.id].map((e) => e.id), date: activeDate, mealSlot: slot.id },
        })
      }
    />
  );

  return (
    <AppShell>
      <PageStagger className="flex flex-col gap-4 px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-6 max-w-2xl w-full mx-auto">
        <StaggerItem>
          <TodayHeader activeDate={activeDate} todayIso={todayIso} onSelectDate={selectDate} />
        </StaggerItem>

        <StaggerItem className={hideWhileLoading}>
          <WeekStrip
            activeDate={activeDate}
            todayIso={todayIso}
            caloriesByDate={caloriesByDate}
            targetForDate={(iso) => resolveGoalsForDate(goals, iso).dailyCalories}
            streak={streak}
            onSelect={selectDate}
          />
        </StaggerItem>

        <StaggerItem className={hideWhileLoading}>
          <CaloriesCard
            consumed={summary.calories.consumed}
            target={summary.calories.target}
            burned={burned}
            onEditBurned={() => setBurnedOpen(true)}
          />
        </StaggerItem>

        <StaggerItem className={hideWhileLoading}>
          <MacrosCard
            carbs={{ consumed: summary.carbs.consumed, target: summary.carbs.target }}
            fat={{ consumed: summary.fat.consumed, target: summary.fat.target }}
            protein={{ consumed: summary.protein.consumed, target: summary.protein.target }}
          />
        </StaggerItem>

        <StaggerItem className="empty:hidden">
          <GuidePromptCard />
        </StaggerItem>

        {/* Wait until food has been logged on two days before asking for measurements,
            so a brand-new user isn't greeted by several prompts at once. */}
        {loggedDates.size >= 2 && (
          <StaggerItem className="empty:hidden">
            <MeasurementsDueCard />
          </StaggerItem>
        )}

        <StaggerItem>
          <h2 className="pt-2 px-1 text-[22px] font-bold tracking-tight text-foreground">{tr('Meals')}</h2>
        </StaggerItem>

        {uiStyle === 'classic' ? (
          MEAL_SLOTS.map((slot) => (
            <StaggerItem key={slot.id} className={hideWhileLoading}>
              {renderMealCard(slot)}
            </StaggerItem>
          ))
        ) : (
          // Paper and Mono: the meals form one continuous list.
          <StaggerItem className={hideWhileLoading}>
            <div>
              {MEAL_SLOTS.map((slot) => (
                <React.Fragment key={slot.id}>
                  {renderMealCard(slot)}
                </React.Fragment>
              ))}
            </div>
          </StaggerItem>
        )}

        {!loading && summary.calories.target - summary.calories.consumed > 150 && (
          <StaggerItem>
            <button
              type="button"
              data-testid="meal-ideas-row"
              onClick={() => openSheet('meal-ideas')}
              className="w-full flex items-center gap-3 bg-card border border-border rounded-3xl px-5 py-4 text-left"
            >
              <Sparkles className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 text-[15px] font-medium text-foreground">
                {tr('Ideas for your remaining')}{' '}
                <span className="tabular-nums">
                  {Math.round(summary.calories.target - summary.calories.consumed).toLocaleString(uiLocale())}
                </span>{' '}
                {tr('kcal')}
              </span>
              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
            </button>
          </StaggerItem>
        )}

        <StaggerItem className="empty:hidden">
          <PartnerDayCard date={activeDate} />
        </StaggerItem>
      </PageStagger>
      {burnedOpen && <BurnedDrawer date={activeDate} burned={burned} onClose={() => setBurnedOpen(false)} />}
    </AppShell>
  );
}
