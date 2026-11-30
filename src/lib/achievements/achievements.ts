import type { BodyMeasurementEntry, FoodLogEntry, UserGoals, WeightLogEntry } from '@/types/nutrition';
import { resolveGoalsForDate } from '@/lib/nutrition/goals';
import { mealSlotOfEntry } from '@/lib/meals/meals';
import { addDaysIso } from '@/lib/measurements/measurements';

export type AchievementIcon =
  | 'utensils'
  | 'flame'
  | 'calendar'
  | 'plate'
  | 'sparkles'
  | 'barcode'
  | 'chef'
  | 'target'
  | 'trophy'
  | 'beef'
  | 'scale'
  | 'trending'
  | 'ruler';

export interface AchievementDef {
  id: string;
  icon: AchievementIcon;
  /** English title and description; translated with tr() in the UI. */
  title: string;
  description: string;
  /** Returns [current, goal]; earned when current >= goal. */
  progress: (s: AchievementStats) => [number, number];
}

export interface AchievementStats {
  loggedDays: number;
  bestStreak: number;
  fullDays: number;
  aiLogs: number;
  barcodeLogs: number;
  recipeLogs: number;
  onTargetDays: number;
  bestOnTargetWeek: number;
  proteinDays: number;
  weighIns: number;
  weighInWeeks: number;
  /** Kilograms moved toward the goal direction (down when losing, up when gaining). */
  kgTowardGoal: number;
  measurementMonths: number;
  waistDownCm: number;
}

export interface AchievementState extends AchievementDef {
  current: number;
  goal: number;
  earned: boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_log', icon: 'utensils', title: 'First bite', description: 'Log your first food.', progress: (s) => [s.loggedDays, 1] },
  { id: 'streak_3', icon: 'flame', title: 'Warming up', description: 'Log 3 days in a row.', progress: (s) => [s.bestStreak, 3] },
  { id: 'streak_7', icon: 'flame', title: 'One week strong', description: 'Log 7 days in a row.', progress: (s) => [s.bestStreak, 7] },
  { id: 'streak_30', icon: 'flame', title: 'Habit formed', description: 'Log 30 days in a row.', progress: (s) => [s.bestStreak, 30] },
  { id: 'days_100', icon: 'calendar', title: 'Century', description: 'Log food on 100 different days.', progress: (s) => [s.loggedDays, 100] },
  { id: 'full_day', icon: 'plate', title: 'Full plate', description: 'Log breakfast, lunch and dinner on the same day.', progress: (s) => [s.fullDays, 1] },
  { id: 'ai_scan', icon: 'sparkles', title: 'Picture perfect', description: 'Log a meal with the AI scan.', progress: (s) => [s.aiLogs, 1] },
  { id: 'barcode', icon: 'barcode', title: 'Scanner', description: 'Log 10 packaged foods.', progress: (s) => [s.barcodeLogs, 10] },
  { id: 'recipe', icon: 'chef', title: 'Home chef', description: 'Log a portion of one of your recipes.', progress: (s) => [s.recipeLogs, 1] },
  { id: 'on_target', icon: 'target', title: 'Bullseye', description: 'Finish a day within 10% of your calorie target.', progress: (s) => [s.onTargetDays, 1] },
  { id: 'steady_week', icon: 'trophy', title: 'Steady week', description: 'Stay within 10% of your target on 5 days of one week.', progress: (s) => [s.bestOnTargetWeek, 5] },
  { id: 'protein_5', icon: 'beef', title: 'Protein pro', description: 'Reach your protein target on 5 days.', progress: (s) => [s.proteinDays, 5] },
  { id: 'first_weigh', icon: 'scale', title: 'On the scale', description: 'Log your first weigh-in.', progress: (s) => [s.weighIns, 1] },
  { id: 'weigh_4', icon: 'scale', title: 'Weekly weigher', description: 'Weigh in during 4 different weeks.', progress: (s) => [s.weighInWeeks, 4] },
  { id: 'kg_2', icon: 'trending', title: 'First 2 kg', description: 'Move 2 kg toward your goal.', progress: (s) => [Math.floor(s.kgTowardGoal * 10) / 10, 2] },
  { id: 'kg_5', icon: 'trending', title: 'Five down', description: 'Move 5 kg toward your goal.', progress: (s) => [Math.floor(s.kgTowardGoal * 10) / 10, 5] },
  { id: 'measure_1', icon: 'ruler', title: 'Tape measure', description: 'Log your first body measurements.', progress: (s) => [s.measurementMonths, 1] },
  { id: 'measure_3', icon: 'ruler', title: 'Three months of tape', description: 'Log measurements in 3 different months.', progress: (s) => [s.measurementMonths, 3] },
  { id: 'waist_3', icon: 'ruler', title: 'Belt notch', description: 'Waist down 3 cm since your first measurement.', progress: (s) => [Math.floor(s.waistDownCm * 10) / 10, 3] },
];

function weekKey(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dow = (date.getUTCDay() + 6) % 7; // Monday = 0
  return addDaysIso(iso, -dow);
}

export function computeAchievementStats(input: {
  foodLogs: FoodLogEntry[];
  weightLogs: WeightLogEntry[];
  measurements: BodyMeasurementEntry[];
  goals: UserGoals | null | undefined;
  /** Target-based badges only count finished days (before today). */
  todayIso: string;
}): AchievementStats {
  const { foodLogs, weightLogs, measurements, goals, todayIso } = input;

  // Per-day totals and which meals were logged.
  const days = new Map<string, { kcal: number; protein: number; meals: Set<string> }>();
  let aiLogs = 0;
  let barcodeLogs = 0;
  let recipeLogs = 0;
  for (const log of foodLogs) {
    const day = days.get(log.date) ?? { kcal: 0, protein: 0, meals: new Set<string>() };
    day.kcal += log.nutritionSnapshot?.calories ?? 0;
    day.protein += log.nutritionSnapshot?.protein ?? 0;
    day.meals.add(mealSlotOfEntry(log));
    days.set(log.date, day);
    if (log.source === 'ai_scan') aiLogs++;
    if (log.source === 'off' || log.source === 'custom_barcode') barcodeLogs++;
    if (log.source === 'recipe') recipeLogs++;
  }

  const sortedDays = [...days.keys()].sort();
  let bestStreak = 0;
  let run = 0;
  let prev: string | null = null;
  for (const day of sortedDays) {
    run = prev && addDaysIso(prev, 1) === day ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
    prev = day;
  }

  let fullDays = 0;
  let onTargetDays = 0;
  let proteinDays = 0;
  const onTargetByWeek = new Map<string, number>();
  for (const [date, day] of days) {
    if (day.meals.has('breakfast') && day.meals.has('lunch') && day.meals.has('dinner')) fullDays++;
    if (goals && date < todayIso) {
      const target = resolveGoalsForDate(goals, date);
      if (target.dailyCalories > 0 && Math.abs(day.kcal - target.dailyCalories) <= target.dailyCalories * 0.1) {
        onTargetDays++;
        const wk = weekKey(date);
        onTargetByWeek.set(wk, (onTargetByWeek.get(wk) ?? 0) + 1);
      }
      if (target.proteinG > 0 && day.protein >= target.proteinG) proteinDays++;
    }
  }

  const weights = [...weightLogs].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
  const weighInWeeks = new Set(weights.map((w) => weekKey(w.date))).size;
  let kgTowardGoal = 0;
  if (weights.length >= 2) {
    const first = weights[0].weightKg;
    // Average up to the last three weigh-ins (never the starting one) so one
    // heavy morning doesn't flip a badge.
    const recent = weights.slice(Math.max(1, weights.length - 3));
    const latest = recent.reduce((s, w) => s + w.weightKg, 0) / recent.length;
    const gaining = (goals?.goalDeltaKcal ?? -1) > 0;
    kgTowardGoal = Math.max(0, gaining ? latest - first : first - latest);
  }

  const measurementMonths = new Set(measurements.map((m) => m.date.slice(0, 7))).size;
  const waists = [...measurements]
    .filter((m) => typeof m.sites.waist === 'number')
    .sort((a, b) => a.date.localeCompare(b.date));
  const waistDownCm =
    waists.length >= 2 ? Math.max(0, (waists[0].sites.waist as number) - (waists[waists.length - 1].sites.waist as number)) : 0;

  return {
    loggedDays: days.size,
    bestStreak,
    fullDays,
    aiLogs,
    barcodeLogs,
    recipeLogs,
    onTargetDays,
    bestOnTargetWeek: Math.max(0, ...onTargetByWeek.values()),
    proteinDays,
    weighIns: weights.length,
    weighInWeeks,
    kgTowardGoal,
    measurementMonths,
    waistDownCm,
  };
}

export function evaluateAchievements(stats: AchievementStats): AchievementState[] {
  return ACHIEVEMENTS.map((def) => {
    const [current, goal] = def.progress(stats);
    return { ...def, current: Math.min(current, goal), goal, earned: current >= goal };
  });
}
