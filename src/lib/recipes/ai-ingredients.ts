import { scaleNutrition } from '@/lib/nutrition/scaling';
import type { CustomRecipeIngredient, MacroNutrients, Micronutrients } from '@/types/nutrition';

export interface AiIngredientItem {
  id?: string;
  name: string;
  grams: number;
  per100g: MacroNutrients;
  microsPer100g?: Micronutrients;
  verifiedFoodId?: string;
}

/** AI items (grams + values per 100 g) as recipe ingredients, in grams. */
export function aiItemsToRecipeIngredients(items: AiIngredientItem[], makeId: () => string): CustomRecipeIngredient[] {
  return items.map((item) => {
    const grams = typeof item.grams === 'number' && Number.isFinite(item.grams) && item.grams > 0 ? item.grams : 100;
    const scaled = scaleNutrition(item.per100g, item.microsPer100g ?? {}, 'per100g', grams);
    return {
      foodId: item.verifiedFoodId || item.id || `ai:${makeId()}`,
      name: item.name,
      amount: grams,
      unit: 'g',
      gramWeight: grams,
      gramsPerUnit: 1,
      baseBasis: 'per100g',
      baseNutrients: { ...item.per100g },
      baseMicros: { ...(item.microsPer100g ?? {}) },
      nutritionSnapshot: { ...scaled.macros, micros: scaled.micros },
    };
  });
}
