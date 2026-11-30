import type { AiDraftItem } from '@/stores/logger-store';
import type { FoodLogEntry } from '@/types/nutrition';

/** Grams for a logged entry when known: "g"/"ml", or a unit like "slice (35g)". */
export function entryGrams(entry: FoodLogEntry): number | null {
  const unit = (entry.unit || '').trim().toLowerCase();
  if ((unit === 'g' || unit === 'ml') && entry.amount > 0) return entry.amount;
  const match = /\((\d+(?:[.,]\d+)?)\s*(?:g|ml)\)/.exec(unit);
  if (match && entry.amount > 0) return entry.amount * Number(match[1].replace(',', '.'));
  return null;
}

/**
 * Turns already-logged foods back into AI draft items so the AI can update
 * them (for example from a label photo taken later). Foods logged in other
 * units become one "100 g" portion whose values are the whole entry, with the
 * original amount kept in the name so the AI knows what it was.
 */
export function entriesToDraftItems(entries: FoodLogEntry[]): AiDraftItem[] {
  return entries.map((entry) => {
    const snap = entry.nutritionSnapshot;
    const grams = entryGrams(entry);
    const basis = grams && grams > 0 ? grams : 100;
    const per = (v: number | undefined) => Math.round(((v ?? 0) * 100 * 100) / basis) / 100;
    const micros: Record<string, number> = {};
    for (const [key, value] of Object.entries(snap?.micros ?? {})) {
      if (typeof value === 'number' && value > 0) micros[key] = Math.round((value * 100 * 100) / basis) / 100;
    }
    return {
      id: entry.id,
      name: grams ? entry.name : `${entry.name} (${Math.round(entry.amount * 10) / 10} ${entry.unit})`,
      grams: Math.round(basis * 10) / 10,
      per100g: {
        calories: per(snap?.calories),
        protein: per(snap?.protein),
        carbs: per(snap?.carbs),
        fat: per(snap?.fat),
        fiber: per(snap?.fiber),
      },
      microsPer100g: micros,
      verifiedSource: entry.source === 'ai_scan' ? null : entry.source,
      verifiedFoodId: entry.source === 'ai_scan' ? undefined : entry.foodId,
    };
  });
}
