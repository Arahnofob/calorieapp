import type { AiDraft } from '@/stores/logger-store';
import type { FoodLogEntry, Micronutrients } from '@/types/nutrition';

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Name for a combined meal when the user didn't type one: the AI's dish name, else the first foods. */
export function defaultOneMealName(draft: Pick<AiDraft, 'mealName' | 'items'> | null | undefined): string {
  const fromAi = draft?.mealName?.trim();
  if (fromAi) return fromAi;
  const names = (draft?.items ?? []).map((i) => i.name.trim()).filter(Boolean);
  if (names.length === 0) return 'Meal';
  return names.length <= 2 ? names.join(' + ') : `${names.slice(0, 2).join(' + ')} +${names.length - 2}`;
}

/**
 * Merges the AI's foods into one diary entry: calories, macros and micros are
 * summed, the weight is the total, and the ingredients are kept in the note so
 * nothing is lost.
 */
export function combineIntoOneMeal(entries: FoodLogEntry[], name: string): FoodLogEntry {
  const first = entries[0];
  const micros: Micronutrients = {};
  let calories = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  let fiber = 0;
  let grams = 0;
  for (const e of entries) {
    const s = e.nutritionSnapshot;
    calories += s.calories ?? 0;
    protein += s.protein ?? 0;
    carbs += s.carbs ?? 0;
    fat += s.fat ?? 0;
    fiber += s.fiber ?? 0;
    grams += e.unit === 'g' || e.unit === 'ml' ? e.amount : 0;
    for (const [key, value] of Object.entries(s.micros ?? {})) {
      if (typeof value === 'number') {
        const k = key as keyof Micronutrients;
        micros[k] = round1(((micros[k] as number | undefined) ?? 0) + value);
      }
    }
  }
  const note = entries
    .map((e) => `${e.name} ${Math.round(e.amount)} ${e.unit}`)
    .join(', ');
  return {
    id: first.id,
    date: first.date,
    mealSlot: first.mealSlot,
    foodId: `meal:${first.id}`,
    name,
    source: 'ai_scan',
    amount: grams > 0 ? Math.round(grams) : 1,
    unit: grams > 0 ? 'g' : 'serving',
    nutritionSnapshot: {
      calories: Math.round(calories),
      protein: round1(protein),
      carbs: round1(carbs),
      fat: round1(fat),
      fiber: round1(fiber),
      micros,
    },
    note: note.length > 240 ? `${note.slice(0, 237)}...` : note,
    createdAt: first.createdAt,
  };
}
