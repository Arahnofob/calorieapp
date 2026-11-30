import type { FoodLogEntry } from '@/types/nutrition';

export type MealSlotId = 'breakfast' | 'lunch' | 'dinner' | 'snacks';

export interface MealSlotInfo {
  id: MealSlotId;
  /** English label; translated with tr() in the UI. */
  label: string;
}

export const MEAL_SLOTS: MealSlotInfo[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snacks', label: 'Snacks' },
];

const SLOT_IDS = new Set<string>(MEAL_SLOTS.map((s) => s.id));

export function isMealSlotId(value: unknown): value is MealSlotId {
  return typeof value === 'string' && SLOT_IDS.has(value);
}

/** The meal that matches a time of day: before 11 breakfast, before 16 lunch, before 21 dinner, else snacks. */
export function mealSlotForTime(date: Date = new Date()): MealSlotId {
  const hour = date.getHours();
  if (hour >= 4 && hour < 11) return 'breakfast';
  if (hour >= 11 && hour < 16) return 'lunch';
  if (hour >= 16 && hour < 21) return 'dinner';
  return 'snacks';
}

/** Which meal an entry belongs to. Entries logged without a meal use the time they were logged. */
export function mealSlotOfEntry(entry: Pick<FoodLogEntry, 'mealSlot' | 'createdAt'>): MealSlotId {
  if (isMealSlotId(entry.mealSlot)) return entry.mealSlot;
  if (entry.mealSlot === 'snack') return 'snacks';
  return mealSlotForTime(new Date(entry.createdAt));
}

export function groupByMeal<T extends Pick<FoodLogEntry, 'mealSlot' | 'createdAt'>>(
  entries: T[]
): Record<MealSlotId, T[]> {
  const groups: Record<MealSlotId, T[]> = { breakfast: [], lunch: [], dinner: [], snacks: [] };
  for (const entry of entries) groups[mealSlotOfEntry(entry)].push(entry);
  return groups;
}
