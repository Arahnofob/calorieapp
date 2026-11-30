import { describe, expect, it } from 'vitest';
import { computeAchievementStats, evaluateAchievements, ACHIEVEMENTS } from '../achievements';
import type { FoodLogEntry, UserGoals, WeightLogEntry } from '@/types/nutrition';

const goals: UserGoals = {
  id: 'active', dailyCalories: 2000, proteinG: 120, carbsG: 200, fatG: 60, fiberG: 30,
  micronutrientTargets: {}, goalDeltaKcal: -500, updatedAt: 1,
};

const log = (date: string, kcal: number, extra: Partial<FoodLogEntry> = {}): FoodLogEntry => ({
  id: `${date}-${kcal}-${Math.random()}`, date, mealSlot: 'lunch', foodId: 'f', name: 'Food', source: 'staple',
  amount: 1, unit: 'g', nutritionSnapshot: { calories: kcal, protein: 40, carbs: 0, fat: 0, fiber: 0, micros: {} },
  createdAt: Date.parse(`${date}T12:00:00Z`), ...extra,
});

const weight = (date: string, kg: number): WeightLogEntry => ({
  id: date, date, weightKg: kg, source: 'manual', recordedAt: `${date}T07:00:00Z`, createdAt: 1, updatedAt: 1,
});

describe('achievements', () => {
  it('starts with nothing earned', () => {
    const states = evaluateAchievements(
      computeAchievementStats({ foodLogs: [], weightLogs: [], measurements: [], goals, todayIso: '2026-11-30' })
    );
    expect(states).toHaveLength(ACHIEVEMENTS.length);
    expect(states.every((s) => !s.earned)).toBe(true);
  });

  it('earns logging, streak, method and target badges from real data', () => {
    const foodLogs = [
      log('2026-11-24', 1950, { mealSlot: 'breakfast' }),
      log('2026-11-24', 50, { mealSlot: 'dinner', source: 'ai_scan' }),
      log('2026-11-24', 0, { mealSlot: 'lunch', source: 'recipe' }),
      log('2026-11-25', 2100),
      log('2026-11-26', 1900),
      log('2026-11-27', 3000, { source: 'off' }),
      log('2026-11-30', 2000), // today: does not count for target badges
    ];
    const stats = computeAchievementStats({
      foodLogs,
      weightLogs: [weight('2026-11-01', 84), weight('2026-11-15', 82.5), weight('2026-11-22', 82), weight('2026-11-29', 81.5)],
      measurements: [
        { id: 'm1', date: '2026-09-01', sites: { waist: 90 }, createdAt: 1, updatedAt: 1 },
        { id: 'm2', date: '2026-11-01', sites: { waist: 86.5 }, createdAt: 2, updatedAt: 2 },
      ],
      goals,
      todayIso: '2026-11-30',
    });
    expect(stats.loggedDays).toBe(5);
    expect(stats.bestStreak).toBe(4);
    expect(stats.fullDays).toBe(1);
    expect(stats.onTargetDays).toBe(3); // 24th (2000), 25th (2100), 26th (1900); not the 27th or today
    expect(stats.proteinDays).toBe(1); // 24th: 3 foods x 40 g = 120 g = target
    expect(stats.kgTowardGoal).toBeCloseTo(84 - 82, 5);
    expect(stats.waistDownCm).toBeCloseTo(3.5, 5);

    const earned = new Set(evaluateAchievements(stats).filter((s) => s.earned).map((s) => s.id));
    for (const id of ['first_log', 'streak_3', 'full_day', 'ai_scan', 'recipe', 'on_target', 'first_weigh', 'weigh_4', 'kg_2', 'measure_1', 'waist_3']) {
      expect(earned.has(id), id).toBe(true);
    }
    for (const id of ['streak_7', 'kg_5', 'barcode', 'steady_week', 'measure_3']) {
      expect(earned.has(id), id).toBe(false);
    }
  });

  it('counts weight gained when the goal is a surplus', () => {
    const stats = computeAchievementStats({
      foodLogs: [],
      weightLogs: [weight('2026-11-01', 60), weight('2026-11-29', 62.5)],
      measurements: [],
      goals: { ...goals, goalDeltaKcal: 300 },
      todayIso: '2026-11-30',
    });
    expect(stats.kgTowardGoal).toBeCloseTo(2.5, 5);
  });
});
